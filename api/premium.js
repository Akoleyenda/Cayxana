const admin=require('firebase-admin');
const {randomUUID}=require('node:crypto');
const {requireRecent,preparePurchase,confirmPurchase}=require('../aurora-security.cjs');
const text=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const validKey=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const fail=(status,message)=>Object.assign(new Error(message),{status});
const reqd=(ok,msg='Məlumat düzgün deyil')=>{if(!ok)throw fail(400,msg);};
const num=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const DAY=86400000;
// Existing balances are integer credits (AZN is in qəpik). Accept legacy digit-only strings, never round or create money.
const balance=v=>{if(v==null)return 0;if(typeof v==='string'&&/^\d+$/.test(v))v=Number(v);return Number.isSafeInteger(v)&&v>=0?v:null;};
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST')return res.status(405).end();
 const token=(req.headers.authorization||'').match(/^Bearer (.+)$/)?.[1];if(!token)return res.status(401).end();
 try{
 const {CATALOG,configFor,active,validColor,dailyOffer}=await import('../premium-catalog.mjs');
 const app=admin.apps.length?admin.app():admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),databaseURL:'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app'});
 const who=await app.auth().verifyIdToken(token,true).catch(()=>null);if(!who)throw fail(401,'Yenidən daxil ol');
 const db=app.database(),uid=who.uid,b=req.body||{},action=b.action,now=Date.now(),read=async path=>(await db.ref(path).get()).val();
 const [u,isRoot,role,overrides,discount]=await Promise.all([read('users/'+uid),read('admins/'+uid),read('clubRoles/'+uid),read('settings/premiumCatalog'),read('settings/premiumDiscount')]);
 const feature=await import('../feature-center.mjs');const site=await read('settings')||{};const offer=dailyOffer(overrides,feature.enabled(site,'campaign')?discount:null,now);
 if(!u)throw fail(403,'Hesab mövcud deyil');
 const isAdmin=isRoot===true||role==='finance';
 if(u.banned&&action!=='appeal')throw fail(403,'Hesab bloklanıb');
 requireRecent(who,action,'premium');
 feature.requireFeatures(site,feature.premiumActionFeatures(action,b));
 const assertAdmin=()=>{if(!isAdmin)throw fail(403,'Səlahiyyət yoxdur');};
 const audit=async(kind,detail)=>{await db.ref('clubAudit').push({uid,kind,detail,ts:admin.database.ServerValue.TIMESTAMP});};
 const config=id=>Object.hasOwn(CATALOG,id)?configFor(id,action==='buy'?offer.overrides:overrides):null;
 const fresh=()=>Number(who.auth_time)*1000>now-5*60*1000;
 const partner=async raw=>{const n=text(raw,128);const id=await read('nicks/'+n.toLowerCase());const target=typeof id==='string'?id:null;if(!validKey(target)||target===uid)throw fail(400,'Mövcud başqa istifadəçinin giriş nickini yaz');const v=await read('users/'+target);if(!v||v.banned)throw fail(400,'İstifadəçi aktiv deyil');return target;};
 if(action==='catalog')return res.json({overrides:offer.overrides,baseOverrides:overrides||{},discount:discount||null,offer:{id:offer.id,percent:offer.percent},premium:u.premium||{},partner:u.premiumPartner||null});
 if(action==='adminList'){assertAdmin();const requests=await read('premiumRequests')||{};return res.json({overrides:overrides||{},requests:Object.entries(requests).flatMap(([owner,rows])=>Object.entries(rows||{}).filter(([k,r])=>k!=='marriage'&&r?.status==='pending').map(([kind,r])=>({owner,kind,...r}))).slice(0,100)});}
 if(action==='adminSave'){
  assertAdmin();const id=b.id,c=config(id);reqd(c&&typeof b.enabled==='boolean'&&num(b.days,0,365));
  reqd((b.bal===null||num(b.bal,0,100000000))&&(b.azn===null||num(b.azn,0,10000000)));
  if(c.kind==='safe'||(c.kind==='request'&&c.field!=='announcement')){b.bal=0;b.azn=0;}
  const item={bal:b.bal,azn:b.azn,days:b.days,enabled:b.enabled};
  const log=db.ref('clubAudit').push().key;await db.ref().update({['settings/premiumCatalog/'+id]:item,['clubAudit/'+log]:{uid,kind:'premium-price',detail:{id,...item},ts:admin.database.ServerValue.TIMESTAMP}});return res.json({ok:true});
 }
 if(action==='listRequests'){
  const own=await read('premiumRequests/'+uid)||{},incoming=await read('premiumMarriageInbox/'+uid)||{};
  return res.json({own,incoming,partner:u.premiumPartner||null});
 }
 if(action==='clearIgnore'){
  if(b.confirm!==true)throw fail(400,'Təsdiq tələb olunur');await db.ref('ignore/'+uid).remove();return res.json({ok:true});
 }
 if(action==='appeal'){
  const msg=text(b.message,300);reqd(msg.length>=5);await db.ref('premiumRequests/'+uid+'/appeal').set({id:randomUUID(),message:msg,nick:u.nick,status:'pending',ts:now});return res.json({ok:true});
 }
 if(action==='request'){
  const id=b.id,c=config(id);reqd(c?.kind==='request'&&c.enabled);
  const field=c.field;
  const r={id:randomUUID(),status:'pending',nick:u.nick,ts:now};
  if(field==='announcement'){
   const curr=b.currency;reqd(['bal','azn'].includes(curr)&&c[curr]!==null&&b.quote===c[curr],'Qiymət dəyişib');
   r.message=text(b.message,150);reqd(r.message.length>=3&&!/[<>]/.test(r.message));r.currency=curr;r.price=c[curr];r.days=Math.max(1,c.days);
  }else if(field==='marriage'){
   if(u.premiumPartner)throw fail(409,'Artıq cütlük var');r.target=await partner(b.target);
   const [blocked,reverse]=await Promise.all([read('ignore/'+uid+'/'+r.target),read('ignore/'+r.target+'/'+uid)]);if(blocked||reverse)throw fail(403,'Təklif göndərmək mümkün deyil');
  }else if(field==='transfer'){r.target=await partner(b.target);reqd(num(b.amount,1,50000));r.amount=b.amount;if((u.azn||0)<r.amount)throw fail(409,'AZN balansı çatmır');}
  else if(field==='moder'){r.message=text(b.message,300);reqd(r.message.length>=3);}
  else throw fail(400,'Naməlum müraciət');
  const rr=db.ref('premiumRequests/'+uid+'/'+field);const tx=await rr.transaction(old=>['pending','reviewing'].includes(old?.status)?undefined:r);
  if(!tx.committed)throw fail(409,'Artıq gözləyən müraciətin var');
  if(field==='marriage')await db.ref('premiumMarriageInbox/'+r.target+'/'+uid).set({id:r.id,nick:u.nick,ts:now});
  return res.json({ok:true});
 }
 if(action==='marriageRespond'){
  const from=b.from;reqd(validKey(from)&&from!==uid&&typeof b.accept==='boolean');
  const r=await read('premiumRequests/'+from+'/marriage');reqd(r?.status==='pending'&&r.target===uid&&r.id===b.id,'Təklif tapılmadı');
  if(b.accept){
   const [other,blocked,reverse]=await Promise.all([read('users/'+from),read('ignore/'+uid+'/'+from),read('ignore/'+from+'/'+uid)]);reqd(other&&!other.banned&&!blocked&&!reverse,'Qəbul mümkün deyil');
   const tx=await db.ref('premiumCouples').transaction(x=>{x=x||{};if(x[uid]||x[from])return;return {...x,[uid]:from,[from]:uid};});if(!tx.committed)throw fail(409,'Artıq cütlük mövcuddur');
  }
  const updates={['premiumRequests/'+from+'/marriage/status']:b.accept?'accepted':'rejected',['premiumMarriageInbox/'+uid+'/'+from]:null};
  if(b.accept){updates['users/'+uid+'/premiumPartner']={uid:from,nick:r.nick};updates['users/'+from+'/premiumPartner']={uid,nick:u.nick};}
  await db.ref().update(updates);return res.json({ok:true});
 }
 if(action==='marriageLeave'){
  const other=await read('premiumCouples/'+uid);if(!validKey(other))throw fail(409,'Cütlük yoxdur');
  await db.ref('premiumCouples').transaction(x=>{if(x==null)return null;if(x?.[uid]!==other)return;delete x[uid];if(x[other]===uid)delete x[other];return x;});
  await db.ref().update({['users/'+uid+'/premiumPartner']:null,['users/'+other+'/premiumPartner']:null});return res.json({ok:true});
 }
 if(action==='review'){
  assertAdmin();const owner=b.owner,kind=b.kind;reqd(validKey(owner)&&['announcement','moder','transfer','appeal'].includes(kind)&&['accept','reject'].includes(b.decision));
  const path='premiumRequests/'+owner+'/'+kind;const claimed=await db.ref(path).transaction(v=>v==null?null:v.status==='pending'&&v.id===b.id?{...v,status:'reviewing'}:undefined);if(!claimed.committed||claimed.snapshot.val()?.status!=='reviewing')throw fail(409,'Müraciət artıq işlənir');const r=await read(path);try{
  if(b.decision==='accept'&&kind==='announcement'){
   // Charge exactly once for the submitted quote, only after review. A retry is idempotent.
   const cur=r.currency,price=r.price;reqd(['bal','azn'].includes(cur)&&num(price,0,100000000));
   if(!await read('users/'+owner+'/premiumReceipts/'+r.id))await preparePurchase(db,owner,r.id,{service:'announce',currency:cur,amount:price,days:r.days||1},now);
   const tx=await db.ref('users/'+owner).transaction(v=>{if(v==null)return null;if(v.banned)return;if(v.premiumReceipts?.[r.id])return v;const available=balance(v[cur]);if(available===null||available<price)return;return {...v,[cur]:available-price,premiumReceipts:{...(v.premiumReceipts||{}),[r.id]:{id:'announce',at:now}}};});
   if(!tx.committed||tx.snapshot.val()?.premiumReceipts?.[r.id]?.id!=='announce')throw fail(409,'İstifadəçinin balansı çatmır və ya hesab aktiv deyil');
   await confirmPurchase(db,owner,r.id,tx.snapshot.val().premiumReceipts[r.id]).catch(()=>{});
   await db.ref('settings/premiumAnnouncement').set({text:r.message,nick:r.nick,until:now+Math.min(365,r.days||1)*DAY});
  }
  // Other requests are routed to an administrator, not automatic privilege changes or AZN movement.
  await db.ref(path+'/status').set(b.decision==='accept'?'accepted':'rejected');await audit('premium-review',{owner,kind,decision:b.decision});return res.json({ok:true});
  }catch(e){await db.ref(path).transaction(v=>v==null?null:v.status==='reviewing'&&v.id===b.id?{...v,status:'pending'}:undefined).catch(()=>{});throw e;}
 }
 if(action==='buy'){
  const id=b.id,c=config(id),curr=b.currency,op=b.operation;
  if(validKey(op)&&u.premiumReceipts?.[op]){reqd(u.premiumReceipts[op].id===id,'Əməliyyat başqa xidmətə aiddir');await confirmPurchase(db,uid,op,u.premiumReceipts[op]).catch(()=>{});return res.json({ok:true});}
  reqd(c?.enabled&&!['safe','request'].includes(c.kind)&&['bal','azn'].includes(curr)&&validKey(op));
  const price=c[curr];reqd(price!==null&&price===b.quote&&c.days===b.days,'Qiymət dəyişib. Mağazanı yenilə');
  const field=c.field,raw=b.value;let value=true;
  if(c.kind==='effect')value=c.options[0]||true;
  if(c.kind==='text'){value=text(raw,field==='status'?60:id==='username'?30:45);reqd(value.length>=3&&!/[<>\u0000-\u001f]/.test(value));}
  if(c.kind==='select'){reqd(c.options.includes(raw));value=raw;}
  if(c.kind==='color'){reqd(validColor(raw));value=raw;}
  if(c.kind==='colors'){reqd(Array.isArray(raw)&&raw.length===2&&raw.every(validColor));value=raw;}
  if(c.kind==='lock')value=true;
  const changing=['display','decorated','nickColor','gradient','nick'].includes(field)||c.kind==='lock';if(changing&&active(u,'lock',now)&&!fresh())throw fail(403,'Nick qorunur. Yenidən giriş et');
  await preparePurchase(db,uid,op,{service:id,currency:curr,amount:price,days:c.days},now);
  let rejection='Əməliyyat mümkün deyil. Yenidən cəhd et.';
  const result=await db.ref('users/'+uid).transaction(v=>{
   // An uncached RTDB transaction may first receive null although the account exists on the server.
   // Returning null lets the server reconcile the hash and retry; it never fabricates a user.
   if(v==null){rejection='Hesab tapılmadı';return null;}
   if(v.banned){rejection='Hesab bloklanıb';return;}
   if(v.premiumReceipts?.[op]){rejection='Bu əməliyyat başqa xidmət üçün istifadə olunub';return v.premiumReceipts[op].id===id?v:undefined;}
   const available=balance(v[curr]);
   if(available===null){rejection='Balans formatı düzgün deyil. Adminə müraciət et.';return;}
   if(available<price){rejection=curr==='azn'?`AZN balansı çatmır: ${(available/100).toFixed(2)} ₼ var, ${(price/100).toFixed(2)} ₼ tələb olunur.`:`Bal çatmır: ${available} bal var, ${price} bal tələb olunur.`;return;}
   if(changing&&active(v,'lock',now)&&!fresh()){rejection='Nick qorunur. Yenidən giriş et';return;}
   const p={...(v.premium||{})},perks={...(v.perks||{})},until=c.days?now+c.days*DAY:0;
   if(c.kind==='vip'){perks.vip=Math.max(now,Number(perks.vip)||0)+Math.max(1,c.days)*DAY;}
   else if(c.kind==='lock'){p.lock={value:true,until};}
   else if(field==='decorated'){p.display={value,until};p.nick={value:'mega',until};}
   else{p[field]={value,until};}
   return {...v,[curr]:available-price,premium:p,perks,premiumReceipts:{...(v.premiumReceipts||{}),[op]:{id,at:now}}};
  });
  if(!result.committed||result.snapshot.val()?.premiumReceipts?.[op]?.id!==id)throw fail(409,rejection);
  await confirmPurchase(db,uid,op,result.snapshot.val().premiumReceipts[op]).catch(()=>{});
  return res.json({ok:true});
 }
 if(action==='clearPrivacy'){await db.ref('users/'+uid+'/premium').update({hide:null,private:null});return res.json({ok:true});}
 throw fail(400,'Naməlum əməliyyat');
 }catch(e){return res.status(e.status||503).json({error:e.status?e.message:'Xidmət hazırda əlçatan deyil'});}
};
