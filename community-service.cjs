'use strict';
// Server-backed community features. Called only after authenticated club access.
const SPACES={street:'Virtual küçə',terrace:'Terras',beach:'Çimərlik',boutique:'Butik',cinema:'Kino',exhibition:'Sərgi',studio:'Musiqi studiyası',picnic:'Piknik',gallery:'Yaradıcılıq qalereyası',library:'Kitabxana',pop:'Pop',rap:'Rep',rock:'Rok',jazz:'Caz',mugham:'Muğam',electronic:'Elektron',classic:'Klassik'};
const GENRES=['pop','rap','rock','jazz','mugham','electronic','classic','other'];
const KEY=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
const VID=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{11}$/.test(v);
const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const assert=(cond,msg='Məlumat düzgün deyil',status=400)=>{if(!cond)throw Object.assign(new Error(msg),{status})};
const rows=o=>Object.entries(o||{}).map(([id,v])=>({...v,id}));
const DAY=86400000;
const safeNick=u=>str(u.nick,40)||'İstifadəçi';
const summarizeSong=(id,s,uid,now)=>({id,title:s.title,genre:s.genre,nick:s.nick,by:s.by,at:s.at,dedication:s.dedication||'',votes:Object.values(s.votes||{}).filter(t=>Number(t)>now-DAY).length,mine:!!s.votes?.[uid]&&s.votes[uid]>now-DAY});
async function handleCommunity({action,body,db,uid,user,root,role,val}){
 if(!action.startsWith('aur:'))return null;
 const admin=root===true,finance=admin||role==='finance',moderator=admin||role==='moderator',operator=admin||role==='operator',now=Date.now();
 if(!admin&&['aur:music','aur:song','aur:vote','aur:comments','aur:comment','aur:event','aur:removeMusic'].includes(action)){
  const [enabled,mey]=await Promise.all([val('settings/clubFeatures/rooms'),val('settings/meyOn')]);assert(enabled!==false&&mey!==false,'Musiqi otaqları müvəqqəti bağlıdır',403);
 }
 const needWrite=()=>assert(!user.muted&&!user.banned,'Hesab susdurulub və ya bloklanıb',403);
 const limited=async(name,interval=5000)=>{needWrite();const t=await db.ref('auroraRate/'+uid+'/'+name).transaction(v=>Number(v)>now-interval?undefined:now);assert(t.committed,'Bir az gözlə və yenidən yoxla',429)};
 const last=async(path,n=100)=>(await db.ref(path).limitToLast(n).get()).val()||{};
 const audit=async(kind,detail)=>db.ref('clubAudit').push({uid,kind,detail,ts:now});
 const space=()=>{assert(Object.hasOwn(SPACES,body.space));return body.space};
 if(action==='aur:edit'){
  needWrite();const other=body.other,id=body.id,t=str(body.text,500);assert(KEY(other)&&KEY(id)&&other!==uid&&other!=='cxbot'&&t);
  const [u,blocked,reverse]=await Promise.all([val('users/'+other),val('ignore/'+other+'/'+uid),val('ignore/'+uid+'/'+other)]);
  assert(u&&!u.banned&&!blocked&&!reverse,'Əməliyyat mümkün deyil',403);
  const cid=[uid,other].sort().join('_');const tx=await db.ref('dm/'+cid+'/msgs/'+id).transaction(m=>{
   if(m==null)return null;
   if(m.from!==uid||m.voice||m.once||!Number.isFinite(m.ts)||now-m.ts>15*60000||m.ts>now+60000)return;
   return {...m,text:t,edited:now};
  });
  assert(tx.committed&&tx.snapshot.val()?.edited===now&&tx.snapshot.val()?.from===uid,'Yalnız öz mətn mesajını 15 dəqiqə ərzində redaktə edə bilərsən',409);return {ok:true};
 }
 if(action==='aur:music'){
  const [songs,events]=await Promise.all([db.ref('auroraMusic/songs').orderByChild('at').limitToLast(200).get().then(s=>s.val()||{}),last('auroraMusic/events',100)]);
  return {songs:rows(songs).map(s=>summarizeSong(s.id,s,uid,now)).sort((a,b)=>b.at-a.at),events:rows(events).filter(e=>e.when>now-DAY).sort((a,b)=>a.when-b.when).map(e=>({...e,mine:e.by===uid})),genres:GENRES};
 }
 if(action==='aur:song'){
  const vid=body.vid,title=str(body.title,120),genre=body.genre,dedication=str(body.dedication,120);
  assert(VID(vid)&&title&&GENRES.includes(genre));await limited('song',12000);
  const s=await db.ref('auroraMusic/songs/'+vid).transaction(v=>v?undefined:{title,genre,dedication,by:uid,nick:safeNick(user),at:now,votes:{[uid]:now}});
  assert(s.committed,'Mahnı artıq siyahıdadır; səs verə bilərsən',409);return {ok:true};
 }
 if(action==='aur:vote'){
  assert(VID(body.vid));await limited('vote',1000);
  const t=await db.ref('auroraMusic/songs/'+body.vid).transaction(s=>{if(s==null)return null;const votes={...(s.votes||{})};if(Number(votes[uid])>now-DAY)delete votes[uid];else votes[uid]=now;return {...s,votes};});
  assert(t.committed&&t.snapshot.exists(),'Mahnı tapılmadı',404);return {ok:true};
 }
 if(action==='aur:comments'){
  assert(VID(body.vid)&&await val('auroraMusic/songs/'+body.vid+'/at'),'Mahnı tapılmadı');
  return {comments:rows(await last('auroraMusic/comments/'+body.vid,80)).filter(x=>!x.hidden).map(x=>({...x,mine:x.by===uid}))};
 }
 if(action==='aur:comment'){
  const {vid,second}=body,text=str(body.text,250);assert(VID(vid)&&Number.isInteger(second)&&second>=0&&second<=86400&&text&&await val('auroraMusic/songs/'+vid+'/at'));await limited('comment');
  await db.ref('auroraMusic/comments/'+vid).push({second,text,by:uid,nick:safeNick(user),at:now});return {ok:true};
 }
 if(action==='aur:event'){
  const title=str(body.title,80),text=str(body.text,300),when=Number(body.when);
  assert(title&&text&&Number.isSafeInteger(when)&&when>now&&when<now+90*DAY);await limited('event',60000);
  const room=str(body.room,128),voice=str(body.voice,128);if(room){assert(KEY(room));const r=await val('rooms/'+room);assert(r?.owner===uid&&!r.private,'Yalnız öz açıq musiqi otağın',403)}if(voice){assert(KEY(voice));const r=await val('vrooms/'+voice);assert(r?.owner===uid&&!r.private,'Yalnız öz açıq səsli otağın',403)}
  await db.ref('auroraMusic/events').push({title,text,when,room,voice,by:uid,nick:safeNick(user),at:now});return {ok:true};
 }
 if(action==='aur:removeMusic'){
  const type=body.type,id=body.id;assert(['songs','events','comments'].includes(type)&&KEY(id));if(type==='comments')assert(VID(body.vid));const path='auroraMusic/'+type+'/'+(type==='comments'?body.vid+'/':'')+id;
  const t=await db.ref(path).transaction(v=>v==null||v.by===uid||moderator?null:undefined);assert(t.committed,'Səlahiyyət yoxdur',403);return {ok:true};
 }
 if(action==='aur:spaces')return {spaces:SPACES};
 if(action==='aur:posts'){
  const id=space(),posts=rows(await last('auroraSpaces/'+id,100));return {posts:posts.map(p=>({...p,mine:p.by===uid}))};
 }
 if(action==='aur:post'){
  const id=space(),text=str(body.text,500),vid=str(body.vid,11);assert(text&&(!vid||VID(vid)));await limited('post');
  await db.ref('auroraSpaces/'+id).push({text,vid,by:uid,nick:safeNick(user),at:now});return {ok:true};
 }
 if(action==='aur:removePost'){
  const id=space();assert(KEY(body.id));const t=await db.ref('auroraSpaces/'+id+'/'+body.id).transaction(p=>p==null||p.by===uid||moderator?null:undefined);assert(t.committed,'Səlahiyyət yoxdur',403);return {ok:true};
 }
 if(action==='aur:suggest'){
  const text=str(body.text,500);assert(text.length>=5);await limited('suggest',30000);await db.ref('auroraSuggestions/'+uid).push({text,at:now,status:'pending'});return {ok:true};
 }
 if(action==='aur:profile'){
  if(body.save!==true)return {profile:user.auroraProfile||{}};
  const greeting=str(body.greeting,120),genre=body.genre,artists=str(body.artists,120);assert(genre===''||GENRES.includes(genre));await limited('profile',3000);
  await db.ref('users/'+uid+'/auroraProfile').set(greeting||genre||artists?{greeting,genre,artists}:null);return {ok:true};
 }
 if(action==='aur:mine'){
  const suggestions=rows(await last('auroraSuggestions/'+uid,30));
  // Receipt keys are operation IDs, receipt service names are stored in value.id.
  return {suggestions,purchases:Object.entries(user.premiumReceipts||{}).map(([operation,r])=>({operation,service:r.id,at:r.at,currency:r.currency??null,price:r.price??null})).sort((a,b)=>b.at-a.at).slice(0,100)};
 }
 if(action==='aur:admin'){
  assert(admin||finance||moderator||operator,'Səlahiyyət yoxdur',403);
  const out={admin,finance,moderator,operator};
  if(operator)out.botSchedule=await val('settings/virtualBots/schedule')||{enabled:false,start:0,end:24};
  if(finance){const logs=rows(await last('clubAudit',250));out.prices=logs.filter(x=>x.kind==='premium-price').slice(-100).reverse();out.audit=logs.filter(x=>['premium-price','bulk','vip','premium-buy','premium-request'].includes(x.kind)).slice(-100).reverse();}
  if(admin){out.tasks=rows(await last('auroraAdmin/tasks',100));}
  if(moderator){const groups=await last('auroraSuggestions',100);out.suggestions=Object.entries(groups).flatMap(([owner,group])=>rows(group).map(s=>({...s,owner}))).sort((a,b)=>b.at-a.at).slice(0,100);}
  return out;
 }
 if(action==='aur:botSchedule'){
  assert(operator&&typeof body.enabled==='boolean'&&Number.isInteger(body.start)&&Number.isInteger(body.end)&&body.start>=0&&body.start<24&&body.end>=0&&body.end<=24&&body.start!==body.end,'Cədvəl düzgün deyil və ya səlahiyyət yoxdur',403);
  const schedule={enabled:body.enabled,start:body.start,end:body.end};await db.ref('settings/virtualBots/schedule').set(schedule);await audit('bot-schedule',schedule);return {ok:true};
 }
 if(action==='aur:task'){
  assert(admin,'Səlahiyyət yoxdur',403);const text=str(body.text,220);assert(text);await db.ref('auroraAdmin/tasks').push({text,by:uid,at:now,done:false});return {ok:true};
 }
 if(action==='aur:taskDone'){
  assert(admin&&KEY(body.id)&&typeof body.done==='boolean','Səlahiyyət yoxdur',403);const t=await db.ref('auroraAdmin/tasks/'+body.id).transaction(v=>v?{...v,done:body.done,updatedAt:now}:null);assert(t.committed&&t.snapshot.exists(),'Tapşırıq yoxdur');return {ok:true};
 }
 if(action==='aur:suggestStatus'){
  assert(moderator&&KEY(body.owner)&&KEY(body.id)&&['accepted','rejected','pending'].includes(body.status),'Səlahiyyət yoxdur',403);const t=await db.ref('auroraSuggestions/'+body.owner+'/'+body.id).transaction(v=>v?{...v,status:body.status,updatedAt:now}:null);assert(t.committed&&t.snapshot.exists(),'Təklif yoxdur');return {ok:true};
 }
 if(action==='aur:designRestore'){
  assert(admin&&body.confirm===true,'Təsdiq tələb olunur',403);const logs=rows(await last('auroraAdmin/designHistory',50));const prev=logs.at(-1);assert(prev,'Dizayn tarixçəsi yoxdur');await db.ref().update({'settings/clubDesign':prev.previous||null,['auroraAdmin/designHistory/'+prev.id]:null});await audit('design-restore',{});return {ok:true};
 }
 assert(false,'Naməlum əməliyyat');
}
module.exports={handleCommunity,SPACES,GENRES,summarizeSong};
