'use strict';
// Server-only ledger for NEW premium purchases. Legacy records are clearly distinguished.
const KEY=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&!['__proto__','prototype','constructor'].includes(v);
const fail=(ok,message,status=400)=>{if(!ok)throw Object.assign(new Error(message),{status})};
const rows=o=>Object.entries(o||{}).map(([id,x])=>({...x,id}));
function recentAuth(who,now=Date.now()){const age=now-Number(who?.auth_time)*1000;return Number.isFinite(age)&&age>=-60000&&age<=5*60000}
const CLUB_SENSITIVE=new Set(['role','bulk','promo','disablePromo','vip','design','features','bots','botProfile','notify','aur:designRestore','aur:botSchedule','extra:discountSave','extra:vipGift','extra:codeCreate','extra:campaignSave','gift:bundleSave','final:adjust','final:rank','final:toggle','final:pay','feature:save','feature:undo']);
function requireRecent(who,action,kind='club'){if((kind==='club'?CLUB_SENSITIVE.has(action):['adminSave','review'].includes(action))&&!recentAuth(who))throw Object.assign(new Error('Təhlükəsizlik üçün yenidən giriş təsdiqi tələb olunur'),{status:428})}
const ledgerPath=(uid,op)=>'auroraFinance/premium/'+uid+'/'+op;
async function preparePurchase(db,uid,op,quote,now=Date.now()){
 fail(KEY(uid)&&KEY(op)&&KEY(quote.service)&&['bal','azn'].includes(quote.currency)&&Number.isSafeInteger(quote.amount)&&quote.amount>=0,'Qiymət məlumatı düzgün deyil');
 const data={service:quote.service,currency:quote.currency,amount:quote.amount,days:quote.days??0,at:now,status:'pending'};
 const match=v=>v?.service===data.service&&v.currency===data.currency&&v.amount===data.amount&&v.days===data.days;
 const result=await db.ref(ledgerPath(uid,op)).transaction(v=>v==null?data:match(v)?v:undefined);
 fail(result.committed&&match(result.snapshot.val()),'Əməliyyat ID-si başqa qiymət üçün istifadə olunub. Yeni alış başlat.',409);
 return result.snapshot.val();
}
async function confirmPurchase(db,uid,op,receipt){
 if(!receipt?.id||!Number.isSafeInteger(receipt.at))return false;
 const r=await db.ref(ledgerPath(uid,op)).transaction(v=>v==null?null:v.service===receipt.id?{...v,status:'confirmed',receiptAt:receipt.at}:undefined);
 return r.committed&&r.snapshot.val()?.status==='confirmed';
}
function ledgerSummary(ledger,receipts,now=Date.now()){
 const out=[],flags=[];
 for(const [op,row] of Object.entries(ledger||{})){
  if(!row||!KEY(op))continue;
  const matches=receipts?.[op]?.id===row.service;
  const state=matches?'confirmed':row.status==='confirmed'?'inconsistent':'unconfirmed';
  out.push({operation:op,source:'server-premium',service:row.service,currency:row.currency,amount:row.amount,status:state,at:row.at});
  if(state==='inconsistent'||state==='unconfirmed'&&now-row.at>600000)flags.push({operation:op,reason:state==='inconsistent'?'Qəbz uyğun gəlmir':'Bitməmiş alış cəhdi; ödəniş sübutu deyil',at:row.at});
 }
 for(const [op,r] of Object.entries(receipts||{}))if(!ledger?.[op]&&r?.id)out.push({operation:op,source:'legacy-premium',service:r.id,currency:null,amount:null,status:'confirmed-legacy',at:r.at});
 return {rows:out.sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,150),flags:flags.sort((a,b)=>b.at-a.at).slice(0,50)};
}
async function handleSecurity({action,body:b,db,uid,user,root,role,val,who}){
 const finance=root===true||role==='finance',now=Date.now();
 if(action==='security:statement'){
  const target=b.target||uid;fail(KEY(target),'İstifadəçi ID-si düzgün deyil');fail(target===uid||finance,'Səlahiyyət yoxdur',403);
  if(target!==uid)fail(recentAuth(who),'Yenidən giriş təsdiqi tələb olunur',428);
  const account=target===uid?user:await val('users/'+target);fail(account,'İstifadəçi tapılmadı',404);
  const [ledger,transfers,payments]=await Promise.all([db.ref('auroraFinance/premium/'+target).orderByChild('at').limitToLast(150).get().then(s=>s.val()||{}),db.ref('txlog/'+target).limitToLast(50).get().then(s=>s.val()||{}),db.ref('payreq/'+target).limitToLast(50).get().then(s=>s.val()||{})]);
  const receipts=Object.fromEntries(Object.entries(account.premiumReceipts||{}).sort((a,b)=>(b[1]?.at||0)-(a[1]?.at||0)).slice(0,100));
  await Promise.all(Object.keys(receipts).filter(op=>KEY(op)&&!ledger[op]).map(async op=>{const r=await val(ledgerPath(target,op));if(r)ledger[op]=r}));
  const summary=ledgerSummary(ledger,{...Object.fromEntries(Object.keys(ledger).filter(op=>account.premiumReceipts?.[op]).map(op=>[op,account.premiumReceipts[op]])),...receipts},now);
  const giftRows=[],giftFlags=[];
  for(const [id,r] of Object.entries(account.auroraGiftDebits||{}).slice(-100)){
   if(!KEY(id))continue;const g=await val('auroraGifts/'+id);
   if(!g||g.from!==target){giftFlags.push({operation:id,reason:'Hədiyyə qəbzi ilə niyyət uyğun deyil',at:r.at});continue}
   giftRows.push({operation:id,source:'server-gift',service:'gift-'+g.kind,currency:g.currency,amount:g.amount,status:g.claimed?'claimed':'funded',at:g.at});
   if(g.claimed&&!await val('users/'+g.to+'/auroraGiftCredits/'+id))giftFlags.push({operation:id,reason:'Hədiyyə qəbul qəbzi tapılmadı',at:g.at});
  }
  for(const [id,r] of Object.entries(account.auroraGiftCredits||{}).slice(-100)){giftRows.push({operation:id,source:'server-gift-credit',service:'received-'+r.kind,currency:r.currency,amount:r.amount,status:'confirmed',at:r.at});}
  for(const [id,r] of Object.entries(account.auroraBundleReceipts||{}).slice(-100)){giftRows.push({operation:id,source:'server-bundle',service:'premium-bundle',currency:r.currency||null,amount:r.amount??null,status:r.state,at:r.at});}
  for(const [id,r] of Object.entries(account.auroraAdminReceipts||{}).slice(-100))giftRows.push({operation:id,source:'server-admin',service:'adjustment',currency:r.currency,amount:r.delta,status:'confirmed',at:r.at});
  for(const [id,r] of Object.entries(account.auroraPaymentReceipts||{}).slice(-100)){giftRows.push({operation:id,source:'server-topup',service:'top-up',currency:'azn',amount:r.amount,status:'confirmed',at:r.at});const pay=await val('payreq/'+target+'/'+id);if(pay?.status!=='ok'||pay.amt!==r.amount)giftFlags.push({operation:id,reason:'Ödəniş statusu ilə qəbz uyğun deyil',at:r.at});}
  summary.rows=[...summary.rows,...giftRows].sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,180);summary.flags=[...summary.flags,...giftFlags].slice(0,80);
  return {...summary,target,nick:account.nick,balances:{bal:account.bal??0,azn:account.azn??0},finance,transfers:rows(transfers).map(r=>({id:r.id,amt:Number(r.amt)||0,in:r.in===true,at:r.ts,nick:String(r.nick||'').slice(0,40),source:'legacy-client'})).sort((a,b)=>b.at-a.at),payments:rows(payments).map(r=>({id:r.id,amount:Number(r.amt)||0,status:r.status,at:r.ts})).sort((a,b)=>b.at-a.at)};
 }
 fail(false,'Naməlum əməliyyat');
}
module.exports={recentAuth,requireRecent,preparePurchase,confirmPurchase,ledgerSummary,handleSecurity};
