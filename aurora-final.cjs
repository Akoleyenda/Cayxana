'use strict';
const {randomUUID,createHash}=require('node:crypto');
const DAY=86400000;
const key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
const op=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const str=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
const need=(x,msg='Məlumat düzgün deyil',status=400)=>{if(!x)throw Object.assign(new Error(msg),{status})};
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
const rows=x=>Object.entries(x||{}).map(([id,v])=>({...v,id}));
const last=async(db,p,n=50)=>(await db.ref(p).limitToLast(n).get()).val()||{};
const tx=async(db,p,fn)=>{const t=await db.ref(p).transaction(v=>{const n=fn(v);return v==null&&n===undefined?null:n});need(t.committed,'Əməliyyat mümkün deyil və ya artıq işlənir',409);return t.snapshot.val()};
const limited=async(db,uid,kind,now,ms=3000)=>tx(db,'auroraRate/'+uid+'/'+kind,v=>v>now-ms?undefined:now);
const active=u=>u&&!u.banned&&!u.muted;
const nick=u=>str(u?.nick,40)||'İstifadəçi';
const giftPath=(id)=>'auroraGifts/'+id;
const jobPath=(id)=>'auroraJobs/queue/'+id;
const histPath=(uid,id)=>'auroraJobs/history/'+uid+'/'+id;
async function canContact(val,from,to){if(!key(from)||!key(to)||from===to||to==='cxbot')return false;const [a,b,c,d]=await Promise.all([val('users/'+from),val('users/'+to),val('ignore/'+from+'/'+to),val('ignore/'+to+'/'+from)]);return active(a)&&b&&!b.banned&&!c&&!d?{a,b}:false}
const vid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{11}$/.test(x);
function makeJob(b,uid,now){need(['dm','reminder','radio'].includes(b.kind)&&op(b.operation)&&int(b.at,now+1000,now+30*DAY));const text=str(b.text,500);need(text);if(b.kind==='dm')need(key(b.target)&&b.target!==uid&&b.target!=='cxbot');if(b.kind==='radio')need(key(b.target)&&vid(b.video));return {uid,kind:b.kind,target:b.kind==='reminder'?'':b.target,text,video:b.kind==='radio'?b.video:'',at:b.at,created:now,status:'pending'}}
async function tickJobs(db,val,now=Date.now()){
 const gate=await db.ref('auroraJobs/tickGate').transaction(v=>v>now-5000?undefined:now);if(!gate.committed)return {ok:true,processed:0};
 const due=(await db.ref('auroraJobs/queue').orderByChild('at').endAt(now).limitToFirst(12).get()).val()||{};
 let processed=0;
 for(const [id,j] of Object.entries(due)){if(!op(id)||!key(j?.uid))continue;if(j.status==='cancelled'){await db.ref().update({[jobPath(id)]:null,[histPath(j.uid,id)]:{...j,lease:null,leaseUntil:null,completed:now}});continue;}
  const lease=randomUUID();const claim=await db.ref(jobPath(id)).transaction(x=>x==null?null:x.at<=now&&x.status!=='cancelled'&&(!x.leaseUntil||x.leaseUntil<now)?{...x,lease,leaseUntil:now+120000}:undefined);
  if(!claim.committed||claim.snapshot.val()?.lease!==lease)continue;const m=claim.snapshot.val();let status='sent',updates={};
  try{
   const fc=await import('./feature-center.mjs');const site=await val('settings')||{};
   if(!fc.enabled(site,fc.jobFeature(m.kind)))status='blocked';
   else if(m.kind==='dm'){
    const c=await canContact(val,m.uid,m.target);
    if(!c)status='blocked';else{
     const cid=[m.uid,m.target].sort().join('_'),p='dm/'+cid+'/msgs/scheduled_'+id;
     const old=await val(p);
     if(old&&old.from!==m.uid)status='blocked';
     else if(!old){
      updates[p]={from:m.uid,text:m.text,ts:now};
      const a='inbox/'+m.uid+'/'+m.target+'/',b='inbox/'+m.target+'/'+m.uid+'/';
      // Don't erase an existing unread count belonging to the sender.
      Object.assign(updates,{[a+'nick']:nick(c.b),[a+'last']:'Sən: '+m.text,[a+'ts']:now,[b+'nick']:nick(c.a),[b+'last']:m.text,[b+'ts']:now,[b+'unread']:{'.sv':{increment:1}}});
     }
    }
   }else if(m.kind==='radio'){
    const r=await val('rooms/'+m.target),u=await val('users/'+m.uid);
    if(!active(u)||!r||r.owner!==m.uid||r.private||!r.radio||!vid(m.video)||await val('settings/meyOn')===false)status='blocked';
    else updates['rooms/'+m.target+'/now']={vid:m.video,title:m.text,by:'Virtual DJ',byUid:m.uid,startAt:now,paused:false};
   }else if(m.kind==='reminder'){status=active(await val('users/'+m.uid))?'ready':'blocked'}else status='blocked';
   updates[histPath(m.uid,id)]={...m,status,completed:now,lease:null,leaseUntil:null};updates[jobPath(id)]=null;
   await db.ref().update(updates);processed++;
  }catch(e){/* lease expires; retry without losing the scheduled job */}
 }
 return {ok:true,processed};
}
async function jobs({action,body:b,db,uid,user,val}){
 const now=Date.now();
 if(action==='job:tick'){await limited(db,uid,'jobTick',now,15000);return tickJobs(db,val,now)}
 if(action==='job:list')return {jobs:rows((await db.ref('auroraJobs/history/'+uid).orderByChild('created').limitToLast(100).get()).val()||{}).sort((a,b)=>b.at-a.at)};
 if(action==='job:create'){
  need(active(user),'Hesab aktiv deyil',403);const j=makeJob(b,uid,now);
  if(j.kind==='dm')need(await canContact(val,uid,j.target),'Mesaj göndərmək mümkün deyil',403);
  if(j.kind==='radio'){const r=await val('rooms/'+j.target);need(r?.owner===uid&&r.radio&&!r.private,'Yalnız öz açıq radio otağın',403)}
  await limited(db,uid,'jobCreate',now,5000);
  const id=b.operation;
  // Queue is authoritative. A completed ID cannot be re-created.
  const existing=await val(histPath(uid,id));if(existing){need(existing.uid===uid&&existing.kind===j.kind&&existing.at===j.at&&existing.text===j.text&&existing.target===j.target&&existing.video===j.video,'Bu əməliyyat artıq yaradılıb',409);return {ok:true,id};}
  const pending=(await db.ref('auroraJobs/history/'+uid).orderByChild('status').equalTo('pending').limitToFirst(31).get()).val()||{};need(Object.keys(pending).length<30,'Maksimum 30 gözləyən iş',409);
  await tx(db,jobPath(id),x=>x==null?j:x.uid===uid&&x.kind===j.kind&&x.at===j.at&&x.target===j.target&&x.text===j.text&&x.video===j.video?x:undefined);
  // Never overwrite a completion created by a concurrent scheduler.
  await db.ref(histPath(uid,id)).transaction(x=>x==null?j:x);
  return {ok:true,id};
 }
 if(action==='job:cancel'){
  need(op(b.id));const j=await tx(db,jobPath(b.id),x=>x?.uid===uid&&(!x.lease||x.status==='cancelled')?{...x,status:'cancelled',lease:'cancelled',leaseUntil:now+DAY}:undefined);need(j?.uid===uid&&j.status==='cancelled','Plan tapılmadı və ya icra olunur',409);
  await db.ref().update({[jobPath(b.id)]:null,[histPath(uid,b.id)]:{...j,lease:null,leaseUntil:null,completed:now}});return {ok:true};
 }
 if(action==='job:seen'){need(op(b.id));await tx(db,histPath(uid,b.id),x=>x?.status==='ready'?{...x,status:'seen'}:undefined);return{ok:true}}
 need(false);
}
// Gift value lives in a private intent; account-side receipts prevent double debits and credits.
function giftSpec(b,uid,now,vip){
 need(op(b.operation)&&key(b.to)&&b.to!==uid&&b.confirm===true&&['bal','azn','vip'].includes(b.kind));
 if(b.kind==='vip'){need(vip&&vip.enabled&&int(vip.days,1,365)&&['bal','azn'].includes(b.currency)&&int(vip[b.currency],1,100000000)&&b.amount===vip[b.currency]&&b.days===vip.days,'VIP qiyməti dəyişib');return {from:uid,to:b.to,kind:'vip',currency:b.currency,amount:b.amount,days:vip.days,at:now}}
 need(int(b.amount,1,b.kind==='azn'?100000:1000000));return {from:uid,to:b.to,kind:b.kind,currency:b.kind,amount:b.amount,days:0,at:now};
}
const digest=g=>createHash('sha256').update(JSON.stringify([g.from,g.to,g.kind,g.currency,g.amount,g.days])).digest('hex');
const sameGift=(x,y)=>['from','to','kind','currency','amount','days'].every(k=>x?.[k]===y[k]);
function debit(u,id,g){if(!active(u))return;const old=u.auroraGiftDebits?.[id];if(old)return old.hash===digest(g)?u:undefined;
 const balance=u[g.currency];if(!int(balance,g.amount,Number.MAX_SAFE_INTEGER))return;
 return {...u,[g.currency]:balance-g.amount,auroraGiftDebits:{...(u.auroraGiftDebits||{}),[id]:{hash:digest(g),at:g.at}}};
}
function credit(u,id,g,now){if(!u||u.banned)return;if(u.auroraGiftCredits?.[id])return u;const marker={amount:g.amount,currency:g.currency,kind:g.kind,at:now};const next={...u,auroraGiftCredits:{...(u.auroraGiftCredits||{}),[id]:marker}};
 if(g.kind==='vip')next.perks={...(u.perks||{}),vip:Math.max(now,Number(u.perks?.vip)||0)+g.days*DAY};else{const prior=u[g.currency]??0;if(!int(prior,0,Number.MAX_SAFE_INTEGER-g.amount))return;next[g.currency]=prior+g.amount}return next;
}
async function priceVip(val){const {configFor,dailyOffer}=await import('./premium-catalog.mjs');const {enabled}=await import('./feature-center.mjs');const s=await val('settings')||{};return configFor('vip',dailyOffer(s.premiumCatalog||{},enabled(s,'campaign')?s.premiumDiscount:null).overrides)}
async function gifts({action,body:b,db,uid,user,val,root,role}){
 const now=Date.now();
 if(action==='gift:quote'){const [vip,bundle]=await Promise.all([priceVip(val),val('auroraBundles/current')]);if(bundle?.id){const edition=await val('auroraBundles/editions/'+bundle.id);bundle.remaining=Math.max(0,bundle.stock-(edition?.used||0))}return{vip,bundle}}
 if(action==='gift:list'){
  const g=Object.entries(user.auroraGiftDebits||{}).slice(-70);
  const outgoing=(await Promise.all(g.map(async([id])=>{const v=await val(giftPath(id));return v?.from===uid?{...v,id}:null}))).filter(Boolean);
  return {outgoing,received:rows(user.auroraGiftCredits).sort((a,b)=>b.at-a.at).slice(0,70),bundles:rows(user.auroraBundleReceipts).slice(-70)};
 }
 if(action==='gift:send'){
  need(active(user),'Hesab aktiv deyil',403);need(op(b.operation));const id=b.operation;
  const saved=await val(giftPath(id));const g=giftSpec(b,uid,now,saved?.from===uid&&saved.kind==='vip'?{enabled:true,days:saved.days,[saved.currency]:saved.amount}:await priceVip(val));
  need(!saved||sameGift(saved,g),'Əməliyyat ID-si uyğun deyil',409);need(await canContact(val,uid,g.to),'İstifadəçi ilə əlaqə mümkün deyil',403);
  await limited(db,uid,'giftSend',now,3000);
  const intent=await tx(db,giftPath(id),x=>x==null?g:sameGift(x,g)?x:undefined);
  const acct=await tx(db,'users/'+uid,x=>debit(x,id,intent));need(acct?.auroraGiftDebits?.[id],'Balans çatmır',409);
  await db.ref(giftPath(id)).transaction(x=>sameGift(x,g)?{...x,funded:true}:undefined);
  return {ok:true,code:id};
 }
 if(action==='gift:claim'){
  need(op(b.code));const g=await val(giftPath(b.code));need(g&&g.to===uid,'Kod sənə aid deyil və ya mövcud deyil',404);
  const s=await val('users/'+g.from+'/auroraGiftDebits/'+b.code);
  need(s?.hash===digest(g),'Hədiyyə ödənilməyib',409);
  await limited(db,uid,'giftClaim',now,2000);
  const a=await tx(db,'users/'+uid,x=>credit(x,b.code,g,now));need(a?.auroraGiftCredits?.[b.code],'Hədiyyə alınmadı',409);
  await db.ref(giftPath(b.code)).transaction(x=>x?.to===uid?{...x,funded:true,claimed:true,claimedAt:x.claimedAt||now}:undefined);return {ok:true,kind:g.kind};
 }
 if(action==='gift:bundleSave'){
  need((root===true||role==='finance')&&b.confirm===true,'Maliyyə səlahiyyəti tələb olunur',403);
  need(typeof b.enabled==='boolean'&&int(b.amount,1,1000000)&&int(b.days,1,365)&&int(b.stock,1,500)&&['bal','azn'].includes(b.currency));
  const v={id:randomUUID(),enabled:b.enabled,amount:b.amount,days:b.days,stock:b.stock,currency:b.currency,at:now,used:0};
  // Archive immutable offer definitions; reservations live under each edition.
  await db.ref().update({'auroraBundles/current':v,['auroraBundles/editions/'+v.id]:v});await db.ref('clubAudit').push({uid,kind:'bundle-save',detail:v,ts:now});return{ok:true};
 }
 if(action==='gift:bundleBuy'){
  need(active(user)&&op(b.operation)&&op(b.edition)&&b.confirm===true);
  const path='auroraBundles/editions/'+b.edition,offer=await val(path),cur=await val('auroraBundles/current');need(offer&&offer.amount===b.amount&&offer.currency===b.currency&&offer.days===b.days,'Qiymət dəyişib',409);
  await limited(db,uid,'bundleBuy',now,3000);
  let reserved=await tx(db,path,x=>{
   if(!x)return;const r=x.reservations?.[b.operation];if(r)return r.uid===uid?x:undefined;
   if(!x.enabled||cur?.id!==x.id||!cur.enabled||x.used>=x.stock||Object.values(x.reservations||{}).some(r=>r.uid===uid&&r.state!=='failed'))return;
   return {...x,used:(x.used||0)+1,reservations:{...(x.reservations||{}),[b.operation]:{uid,state:'reserved',at:now}}};
  });
  need(reserved?.reservations?.[b.operation],'Paket mövcud deyil',409);const r=reserved.reservations[b.operation];need(r.state!=='failed','Bu cəhd bitib',409);
  const account=await tx(db,'users/'+uid,x=>{
   if(!active(x))return;const existing=x.auroraBundleReceipts?.[b.operation];if(existing)return existing.edition===offer.id?x:undefined;
   if(!int(x[offer.currency],offer.amount,Number.MAX_SAFE_INTEGER))return {...x,auroraBundleReceipts:{...(x.auroraBundleReceipts||{}),[b.operation]:{edition:offer.id,state:'failed',at:now}}};
   const until=now+offer.days*DAY,p={...(x.premium||{})};
   for(const [k,value] of [['gold',true],['nick','mega']])p[k]={value,until:Math.max(until,p[k]?.value===value?Number(p[k].until)||0:0)};
   return {...x,[offer.currency]:x[offer.currency]-offer.amount,premium:p,perks:{...(x.perks||{}),vip:Math.max(now,Number(x.perks?.vip)||0)+offer.days*DAY},auroraBundleReceipts:{...(x.auroraBundleReceipts||{}),[b.operation]:{edition:offer.id,state:'paid',amount:offer.amount,currency:offer.currency,days:offer.days,at:now}}};
  });
  const paid=account?.auroraBundleReceipts?.[b.operation]?.state==='paid';
  await tx(db,path,x=>{const r=x?.reservations?.[b.operation];if(r?.uid!==uid)return;if(r.state!=='reserved')return x;return {...x,used:x.used-(paid?0:1),reservations:{...x.reservations,[b.operation]:{...r,state:paid?'paid':'failed'}}}});
  need(paid,'Balans çatmır',409);return {ok:true};
 }
 need(false);
}

async function adminAction({action,body:b,db,uid,user,root,val}){
 need(root===true&&b.confirm===true,'Baş admin təsdiqi lazımdır',403);need(key(b.target),'İstifadəçi ID-si düzgün deyil');
 const target=b.target,now=Date.now(),p='users/'+target;need(await val(p),'İstifadəçi yoxdur',404);
 if(action==='final:adjust'){
  need(op(b.operation)&&['bal','azn'].includes(b.currency)&&int(b.delta,-10000000,10000000)&&b.delta!==0);
  const row={by:uid,currency:b.currency,delta:b.delta,at:now};
  const result=await tx(db,p,u=>{
   if(!u)return;const prior=u.auroraAdminReceipts?.[b.operation];if(prior)return prior.currency===b.currency&&prior.delta===b.delta&&prior.by===uid?u:undefined;
   const before=u[b.currency]??0;if(!int(before,0,Number.MAX_SAFE_INTEGER)||!Number.isSafeInteger(before+b.delta)||before+b.delta<0)return;
   return {...u,[b.currency]:before+b.delta,auroraAdminReceipts:{...(u.auroraAdminReceipts||{}),[b.operation]:{...row,before,after:before+b.delta}}};
  });need(result?.auroraAdminReceipts?.[b.operation],'Balans mənfi ola bilməz',409);
  await db.ref('auroraFinance/adjust/'+target+'/'+b.operation).set(result.auroraAdminReceipts[b.operation]);return {ok:true};
 }
 if(action==='final:rank'){
  need(['user','vip','moder'].includes(b.value)&&target!==uid&&await val('admins/'+target)!==true,'Rütbə dəyişdirilə bilməz',403);
  await db.ref(p+'/rank').set(b.value==='user'?null:b.value);await db.ref('clubAudit').push({uid,kind:'legacy-rank',detail:{target,rank:b.value},ts:now});return {ok:true};
 }
 if(action==='final:toggle'){
  need(['banned','muted'].includes(b.field)&&typeof b.value==='boolean'&&target!==uid&&await val('admins/'+target)!==true,'Dəyişiklik mümkün deyil',403);
  const updates={[p+'/'+b.field]:b.value?true:null};if(b.field==='banned'&&b.value)updates['online/'+target]=null;
  const id=db.ref('clubAudit').push().key;updates['clubAudit/'+id]={uid,kind:'legacy-user-state',detail:{target,field:b.field,value:b.value},ts:now};await db.ref().update(updates);return {ok:true};
 }
 if(action==='final:pay'){
  need(key(b.id)&&typeof b.approve==='boolean');const path='payreq/'+target+'/'+b.id;
  const req=await tx(db,path,x=>{
   if(!x||!int(x.amt,100,50000))return;
   if(x.status!=='pending')return x.status===(b.approve?'ok':'no')?x:undefined;
   if(x.auroraDecision&&x.auroraDecision.approve!==b.approve)return;
   return {...x,auroraDecision:x.auroraDecision||{approve:b.approve,by:uid,at:now}};
  });
  need(req,'Ödəniş sorğusu yoxdur',404);if(req.status!=='pending')return{ok:true,amount:req.amt,already:true};
  if(b.approve){
   const acct=await tx(db,p,u=>{if(!u)return;if(u.auroraPaymentReceipts?.[b.id])return u;const before=u.azn??0;if(!int(before,0,Number.MAX_SAFE_INTEGER-req.amt))return;
    return {...u,azn:before+req.amt,auroraPaymentReceipts:{...(u.auroraPaymentReceipts||{}),[b.id]:{amount:req.amt,at:now,by:uid}}};
   });need(acct?.auroraPaymentReceipts?.[b.id]?.amount===req.amt,'Ödəniş qəbzi uyğun deyil',409);
  }
  await db.ref().update({[path+'/status']:b.approve?'ok':'no',[path+'/img']:null,[path+'/done']:now,['auroraFinance/payments/'+target+'/'+b.id]:{amount:req.amt,status:b.approve?'confirmed':'rejected',by:uid,at:now}});
  return{ok:true,amount:req.amt};
 }
 need(false);
}

module.exports={adminAction,jobs,gifts,tickJobs,makeJob,giftSpec,sameGift,digest,debit,credit,canContact,key,op,str,need,int,rows,last,tx,limited,active,nick,vid};
