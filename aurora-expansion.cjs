'use strict';
// Private, bounded feature data. No operation debits/credits balances or grants paid privileges.
const {randomUUID,randomBytes}=require('node:crypto');
const KEY=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const T=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const DAY=86400000;
const fail=(ok,message='Məlumat düzgün deyil',status=400)=>{if(!ok)throw Object.assign(new Error(message),{status})};
const entries=o=>Object.entries(o||{}).map(([id,v])=>({...v,id}));
const ITEMS={star:{name:'Ulduz',icon:'⭐'},moon:{name:'Ay',icon:'🌙'},music:{name:'Musiqi',icon:'🎧'},flower:{name:'Çiçək',icon:'🌸'},crown:{name:'Tac',icon:'👑'},tea:{name:'Çay',icon:'☕'},heart:{name:'Ürək',icon:'💜'}};
const PLUGINS=['poll','topic','event','playlist'];
const PALETTES=['default','aurora','ocean','rose','night','winner'];
const validPhoto=v=>{
 if(typeof v!=='string'||v.length>110000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v))return false;
 const b=Buffer.from(v.slice(23),'base64');return b.length>=20&&b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217;
};
const monthKey=t=>new Date(t+4*3600000).toISOString().slice(0,7);
function musicStats(songs,uid,now){
 const month=monthKey(now),dj={},genres={},days={};
 for(const s of Object.values(songs||{})){if(!s||!KEY(s.by))continue;const m=monthKey(Number.isFinite(s.at)?s.at:0);if(m===month){
  const r=dj[s.by]??={uid:s.by,nick:T(s.nick,40),songs:0,votes:0};r.songs++;r.votes+=Object.values(s.votes||{}).filter(v=>Number.isFinite(v)&&monthKey(v)===month&&v<=now).length;
  if(s.by===uid){genres[s.genre]=(genres[s.genre]||0)+1;const day=new Date(s.at+4*3600000).toISOString().slice(0,10);days[day]=(days[day]||0)+1}
 }
 if(Number.isFinite(s.votes?.[uid])&&monthKey(s.votes[uid])===month)genres[s.genre]=(genres[s.genre]||0)+1;
 }
 const ranking=Object.values(dj).sort((a,b)=>b.votes-a.votes||b.songs-a.songs||a.uid.localeCompare(b.uid)).slice(0,20);
 return {month,ranking,genres,days,own:dj[uid]||{songs:0,votes:0}};
}
const quizData=b=>{
 const title=T(b.title,80);fail(title&&Array.isArray(b.questions)&&b.questions.length>=1&&b.questions.length<=5);
 const questions=b.questions.map(q=>{const question=T(q?.question,160),answers=Array.isArray(q?.answers)?q.answers.map(x=>T(x,100)):[];fail(question&&answers.length===3&&answers.every(Boolean)&&new Set(answers).size===3&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<3);return {question,answers,correct:q.correct}});
 return {title,questions};
};
async function handleExpansion({action,body:b,db,uid,user,root,role,val}){
 const admin=root===true,mod=admin||role==='moderator',finance=admin||role==='finance',now=Date.now();
 if(!admin&&['extra:concert','extra:concertReact','extra:roomPlugins','extra:roomSave','extra:roomVote','extra:stats'].includes(action)){const [enabled,mey]=await Promise.all([val('settings/clubFeatures/rooms'),val('settings/meyOn')]);if(action!=='extra:stats')fail(enabled!==false&&mey!==false,'Musiqi otaqları bağlıdır',403)}
 if(!admin&&['extra:quizList','extra:quizCreate','extra:quizGet','extra:quizPlay'].includes(action))fail(await val('settings/clubFeatures/games')!==false,'Oyunlar bağlıdır',403);
 const write=()=>fail(!user.muted&&!user.banned,'Hesab aktiv deyil',403);
 const limit=async(name,ms=4000)=>{write();const r=await db.ref('auroraRate/'+uid+'/x_'+name).transaction(v=>Number(v)>now-ms?undefined:now);fail(r.committed,'Bir az gözlə',429)};
 const readRecent=async(p,n=100)=>(await db.ref(p).limitToLast(n).get()).val()||{};
 const tx=async(p,fn,msg='Əməliyyat mümkün deyil')=>{const r=await db.ref(p).transaction(fn);fail(r.committed,msg,409);return r.snapshot.val()};
 const peer=async(other,friend=false)=>{fail(KEY(other)&&other!==uid&&other!=='cxbot');const [u,a,c,f]=await Promise.all([val('users/'+other),val('ignore/'+uid+'/'+other),val('ignore/'+other+'/'+uid),val('friends/'+uid+'/'+other)]);fail(u&&!u.banned&&!a&&!c&&(!friend||f==='ok'),'Bu əməliyyat üçün qarşılıqlı dostluq və blok olmaması tələb olunur',403);return u};
 const albumPath=async()=>{if(b.scope==='pair'){await peer(b.other,true);return 'auroraAlbums/pair/'+[uid,b.other].sort().join('_')}fail(b.scope==='profile'&&KEY(b.owner));if(b.owner!==uid)await peer(b.owner);return 'auroraAlbums/profile/'+b.owner};
 if(action==='extra:album'){
  const path=await albumPath();return {photos:entries(await val(path)).sort((a,b)=>b.at-a.at).map(p=>({...p,mine:p.by===uid}))};
 }
 if(action==='extra:addPhoto'){
  fail(validPhoto(b.photo));if(b.scope==='profile')fail(b.owner===uid,'Səlahiyyət yoxdur',403);const path=await albumPath();await limit('photo',10000);
  const id=randomUUID(),photo={photo:b.photo,caption:T(b.caption,100),by:uid,nick:T(user.nick,40),at:now};
  await tx(path,v=>Object.keys(v||{}).length>=10?undefined:{...(v||{}),[id]:photo},'Alboma maksimum 10 şəkil yerləşir');return {ok:true};
 }
 if(action==='extra:removePhoto'){
  fail(KEY(b.id));if(b.scope==='profile')fail(b.owner===uid,'Səlahiyyət yoxdur',403);const path=await albumPath();
  await tx(path,v=>{if(!v||!v[b.id])return v||null;const o={...v};delete o[b.id];return o},'Silinmədi');return {ok:true};
 }
 if(action==='extra:stats'){
  const songs=await db.ref('auroraMusic/songs').orderByChild('at').limitToLast(200).get().then(s=>s.val()||{});
  const m=musicStats(songs,uid,now),age=Math.max(0,Math.floor((now-(Number(user.created)||now))/DAY));
  const spaces=['street','terrace','beach','boutique','cinema','exhibition','studio','picnic','gallery','library','pop','rap','rock','jazz','mugham','electronic','classic'];
  const boards=await Promise.all(spaces.map(s=>readRecent('auroraSpaces/'+s,50)));const ownPosts=boards.flatMap(x=>Object.values(x)).filter(p=>p.by===uid&&p.at>now-30*DAY).length;const supported=Object.values(songs).filter(s=>s.by!==uid&&s.votes?.[uid]>now-DAY).length;const support={posts:ownPosts,votes:supported,earned:ownPosts>=5&&supported>=3};
  return {...m,support,age,anniversary:age>=365,profile:user.auroraLook||{},owned:await val('auroraCollections/items/'+uid)||{}};
 }
 if(action==='extra:moodSet'){
  fail(['','😊','😎','🥰','😴','🤔','😢','🎧','☕','🔥','❤️','🎮','🌙'].includes(b.mood));await limit('mood',1000);
  await db.ref('users/'+uid).update({mood:b.mood||null,moodExpires:b.mood?now+DAY:null});return {ok:true};
 }
 if(action==='extra:look'){
  const symbol=T(b.symbol,16),palette=b.palette,gesture=b.gesture;fail(PALETTES.includes(palette)&&['none','wave','dance','heart'].includes(gesture)&&(!symbol||Object.values(ITEMS).some(i=>i.icon===symbol)));
  if(palette==='winner'){const songs=await db.ref('auroraMusic/songs').orderByChild('at').limitToLast(200).get().then(s=>s.val()||{});const winner=musicStats(songs,uid,now).ranking[0];fail(winner?.uid===uid&&winner.votes>0,'Qalib fonu aylıq DJ lideri üçündür',403);}
  const own=await val('auroraCollections/items/'+uid)||{};fail(!symbol||Object.entries(ITEMS).some(([id,i])=>i.icon===symbol&&own[id]>0),'Əvvəl nişanı əldə et',403);
  const favorites=Array.isArray(b.games)?b.games.filter(x=>['pong','stack','golf','race','bubbles','tangram','target','crossword','reflex','slide'].includes(x)).slice(0,3):[];
  await limit('look',1000);await db.ref('users/'+uid+'/auroraLook').set({symbol,palette,gesture,games:[...new Set(favorites)],winnerMonth:palette==='winner'?monthKey(now):null});return {ok:true};
 }
 if(action==='extra:collection'){
  const [items,offers]=await Promise.all([val('auroraCollections/items/'+uid),val('auroraCollections/offers')]);return {catalog:ITEMS,items:items||{},offers:entries(offers).filter(o=>o.from===uid||o.to===uid).filter(o=>o.at>now-7*DAY).slice(-40)};
 }
 if(action==='extra:collect'){
  fail(Object.hasOwn(ITEMS,b.item));await limit('collect',1000);
  const age=Math.max(0,Math.floor((now-(Number(user.created)||now))/DAY));
  const allowed=['star','moon','tea','heart'].includes(b.item)||b.item==='music'&&Number(user.stats?.song||0)>0||b.item==='flower'&&age>=30||b.item==='crown'&&age>=365;
  fail(allowed,'Bu nişan üçün müvafiq aktivlik və ya qeydiyyat müddəti lazımdır',403);
  await tx('auroraCollections',v=>{v=v||{};const claims={...(v.claims||{})},mine={...(claims[uid]||{})};if(mine[b.item])return;mine[b.item]=now;claims[uid]=mine;const items={...(v.items||{})},own={...(items[uid]||{})};own[b.item]=(own[b.item]||0)+1;items[uid]=own;return {...v,claims,items}},'Nişan artıq bir dəfə açılıb');return {ok:true};
 }
 if(action==='extra:vipGift'){
  fail(admin&&b.confirm===true&&KEY(b.to)&&b.to!==uid&&KEY(b.operation)&&Number.isInteger(b.days)&&b.days>=1&&b.days<=30,'Baş admin təsdiqi tələb olunur',403);
  const target=await val('users/'+b.to);fail(target&&!target.banned,'İstifadəçi aktiv deyil',403);await limit('vipGift',2000);
  const gifted=await tx('users/'+b.to,v=>{if(!v||v.banned)return v==null?null:undefined;if(v.auroraVipGiftOps?.[b.operation])return v;return {...v,perks:{...(v.perks||{}),vip:Math.max(now,Number(v.perks?.vip)||0)+b.days*DAY},auroraVipGiftOps:{...(v.auroraVipGiftOps||{}),[b.operation]:true}}},'VIP hədiyyə alınmadı');fail(gifted?.auroraVipGiftOps?.[b.operation],'VIP hədiyyə alınmadı',409);
  await db.ref('clubAudit').push({uid,kind:'vip-gift',detail:{target:b.to,days:b.days},ts:now});return {ok:true};
 }
 if(action==='extra:codeCreate'){
  fail(admin&&Object.hasOwn(ITEMS,b.item)&&Number.isInteger(b.days)&&b.days>=1&&b.days<=30,'Səlahiyyət yoxdur',403);
  const code=randomBytes(10).toString('hex').toUpperCase();await db.ref('auroraCollections/codes/'+code).set({item:b.item,expires:now+b.days*DAY,by:uid});return {code};
 }
 if(action==='extra:redeem'){
  const code=T(b.code,20).toUpperCase();fail(/^[A-F0-9]{20}$/.test(code));await limit('redeem',2000);
  await tx('auroraCollections',v=>{const c=v?.codes?.[code];if(!c||c.used||c.expires<=now||!Object.hasOwn(ITEMS,c.item))return;const items={...(v.items||{})},mine={...(items[uid]||{})};mine[c.item]=(mine[c.item]||0)+1;items[uid]=mine;return {...v,items,codes:{...v.codes,[code]:{...c,used:uid,usedAt:now}}}},'Kod etibarsızdır və ya istifadə edilib');return {ok:true};
 }
 if(action==='extra:offer'){
  const to=b.to,give=b.give,want=b.want||'';await peer(to,true);fail(Object.hasOwn(ITEMS,give)&&(!want||Object.hasOwn(ITEMS,want))&&give!==want);await limit('offer',5000);
  const id=randomUUID();await tx('auroraCollections',v=>{v=v||{};if(!(v.items?.[uid]?.[give]>0))return;const offers=Object.fromEntries(Object.entries(v.offers||{}).filter(([,o])=>o.at>now-7*DAY));if(Object.values(offers).filter(o=>o.from===uid&&o.status==='pending'&&o.at>now-7*DAY).length>=10)return;return {...v,offers:{...offers,[id]:{from:uid,to,give,want,status:'pending',at:now}}}},'Əşya yoxdur və ya 10 gözləyən təklif var');return {ok:true};
 }
 if(action==='extra:offerAnswer'){
  fail(KEY(b.id)&&typeof b.accept==='boolean');const prev=await val('auroraCollections/offers/'+b.id);fail(prev?.to===uid||prev?.from===uid,'Səlahiyyət yoxdur',403);if(b.accept){fail(prev.to===uid,'Yalnız qəbul edən təsdiq edə bilər',403);await peer(prev.from,true)}await limit('offerAnswer',1000);
  await tx('auroraCollections',v=>{const o=v?.offers?.[b.id];if(!o||o.status!=='pending'||o.at<=now-7*DAY||(o.to!==uid&&o.from!==uid))return;const offers={...v.offers,[b.id]:{...o,status:b.accept?'accepted':'rejected',endedAt:now}};if(!b.accept)return {...v,offers};if(o.to!==uid)return;const items={...(v.items||{})},a={...(items[o.from]||{})},c={...(items[o.to]||{})};if(!(a[o.give]>0)||o.want&&!(c[o.want]>0))return;a[o.give]--;c[o.give]=(c[o.give]||0)+1;if(o.want){c[o.want]--;a[o.want]=(a[o.want]||0)+1}items[o.from]=a;items[o.to]=c;return {...v,items,offers}},'Təklif bitib və ya əşya çatmır');return {ok:true};
 }
 if(action==='extra:groups'){
  const groups=entries(await readRecent('auroraGroups',80));return {groups:groups.map(g=>({id:g.id,title:g.title,owner:g.owner,members:Object.keys(g.members||{}).length,mine:!!g.members?.[uid],score:Object.values(g.scores||{}).reduce((n,v)=>n+(Number(v)||0),0),weekly:Object.values(g.activity||{}).filter(v=>v.at>now-7*DAY).reduce((n,v)=>n+(Number(v.score)||0),0),activeMembers:new Set(Object.values(g.activity||{}).filter(v=>v.at>now-7*DAY&&g.members?.[v.uid]).map(v=>v.uid)).size}))};
 }
 if(action==='extra:groupCreate'){
  const title=T(b.title,50);fail(title);await limit('group',60000);const id=randomUUID();await db.ref('auroraGroups/'+id).set({title,owner:uid,at:now,members:{[uid]:true}});return {ok:true,id};
 }
 if(action==='extra:groupJoin'){
  fail(KEY(b.id)&&typeof b.join==='boolean');await limit('groupJoin',1000);await tx('auroraGroups/'+b.id,v=>{if(!v)return null;const members={...(v.members||{})};if(b.join){if(Object.keys(members).length>=50&&!members[uid])return;members[uid]=true}else delete members[uid];return {...v,members}},'Qrup doludur');return {ok:true};
 }
 if(action==='extra:quizList'){
  const quizzes=entries(await readRecent('auroraQuizMeta',80));return {quizzes:quizzes.filter(q=>!q.hidden).map(q=>({id:q.id,title:q.title,nick:q.nick,count:q.count,by:q.by,at:q.at}))};
 }
 if(action==='extra:quizCreate'){
  const q=quizData(b);await limit('quiz',60000);const id=randomUUID();await db.ref().update({['auroraQuizMeta/'+id]:{title:q.title,nick:T(user.nick,40),by:uid,count:q.questions.length,at:now},['auroraQuizzes/'+id]:q});return {ok:true,id};
 }
 if(action==='extra:quizGet'){
  fail(KEY(b.id));const [q,m,prior]=await Promise.all([val('auroraQuizzes/'+b.id),val('auroraQuizMeta/'+b.id),val('auroraQuizResults/'+b.id+'/'+uid)]);fail(q&&m&&!m.hidden,'Oyun tapılmadı',404);return {title:q.title,questions:q.questions.map(({question,answers})=>({question,answers})),prior:prior||null};
 }
 if(action==='extra:quizPlay'){
  fail(KEY(b.id)&&Array.isArray(b.answers));await limit('quizPlay',2000);const [q,m]=await Promise.all([val('auroraQuizzes/'+b.id),val('auroraQuizMeta/'+b.id)]);fail(q&&m&&!m.hidden&&q.questions.length===b.answers.length&&b.answers.every(x=>Number.isInteger(x)&&x>=0&&x<3));
  const group=b.group||'';if(group){fail(KEY(group)&&await val('auroraGroups/'+group+'/members/'+uid),'Qrupa üzv deyilsən',403)}
  const score=q.questions.filter((x,i)=>x.correct===b.answers[i]).length;const result={score,total:q.questions.length,at:now,group};
  await tx('auroraQuizResults/'+b.id+'/'+uid,v=>v?undefined:result,'Bu viktorinanı artıq bitirmisən');
  if(group)await db.ref().update({['auroraGroups/'+group+'/scores/'+b.id+'_'+uid]:score,['auroraGroups/'+group+'/activity/'+b.id+'_'+uid]:{uid,score,at:now}});
  return result;
 }
 if(action==='extra:quizRemove'){
  fail(KEY(b.id));const m=await val('auroraQuizMeta/'+b.id);fail(m&&(m.by===uid||mod),'Səlahiyyət yoxdur',403);await db.ref('auroraQuizMeta/'+b.id+'/hidden').set(true);return {ok:true};
 }
 if(action==='extra:concert'){
  const events=entries(await readRecent('auroraMusic/events',80)).filter(e=>e.when>now-DAY);return {events:events.map(e=>({id:e.id,title:e.title,text:e.text,when:e.when,nick:e.nick,room:e.room||'',voice:e.voice||'',attendees:Object.keys(e.attendees||{}).length,mine:!!e.attendees?.[uid],applause:Object.keys(e.applause||{}).length,clapped:!!e.applause?.[uid]}))};
 }
 if(action==='extra:concertReact'){
  fail(KEY(b.id)&&['attendees','applause'].includes(b.kind));await limit('concert',1000);await tx('auroraMusic/events/'+b.id,v=>{if(!v)return null;const a={...(v[b.kind]||{})};if(a[uid])delete a[uid];else a[uid]=now;return {...v,[b.kind]:a}},'Tədbir yoxdur');return {ok:true};
 }
 if(action==='extra:roomPlugins'||action==='extra:roomSave'||action==='extra:roomVote'){
  const rid=b.room;fail(KEY(rid));const r=await val('rooms/'+rid);fail(r&&(!r.banned?.[uid])&&(!r.private||r.owner===uid||admin||r.members?.[uid]),'Otağa giriş yoxdur',403);
  const path='auroraRoomPlugins/'+rid;
  if(action==='extra:roomPlugins'){const p=await val(path)||{};return {editable:r.owner===uid||admin,topic:p.topic||'',plugins:p.plugins||[],poll:p.poll?{question:p.poll.question,options:p.poll.options,counts:p.poll.options.map((_,i)=>Object.values(p.poll.votes||{}).filter(x=>x===i).length),mine:p.poll.votes?.[uid]??-1}:null}}
  if(action==='extra:roomSave'){fail(r.owner===uid||admin,'Yalnız otaq sahibi',403);const plugins=Array.isArray(b.plugins)?[...new Set(b.plugins.filter(x=>PLUGINS.includes(x)))]:[];const question=T(b.question,120),options=Array.isArray(b.options)?b.options.map(x=>T(x,50)).filter(Boolean).slice(0,3):[];fail(!question||options.length>=2);await limit('roomSave',2000);await db.ref(path).set({plugins,topic:T(b.topic,200),poll:question?{question,options,votes:{}}:null});return {ok:true}}
  fail(Number.isInteger(b.option)&&b.option>=0&&b.option<=2);await limit('roomVote',1000);await tx(path,v=>{if(!v?.plugins?.includes('poll')||!v.poll||b.option>=v.poll.options.length)return;return {...v,poll:{...v.poll,votes:{...v.poll.votes,[uid]:b.option}}}},'Sorğu yoxdur');return {ok:true}
 }
 if(action==='extra:campaigns'){
  const campaigns=entries(await readRecent('auroraCampaigns',40));const discount=await val('settings/premiumDiscount');return {campaigns:campaigns.filter(c=>admin||finance||c.start<=now&&c.end>now),editable:admin||finance,discount:admin||finance||discount?.start<=now&&discount?.end>now?discount:null};
 }
 if(action==='extra:discountSave'){
  fail(admin||finance,'Səlahiyyət yoxdur',403);const {CATALOG}=await import('./premium-catalog.mjs');
  fail(typeof b.enabled==='boolean');if(!b.enabled){await db.ref('settings/premiumDiscount').set({enabled:false});return {ok:true}}
  const items=Array.isArray(b.items)?[...new Set(b.items)]:[];const start=Number(b.start),end=Number(b.end),percent=Number(b.percent);
  fail(items.length>=1&&items.length<=20&&items.every(id=>Object.hasOwn(CATALOG,id)&&!['safe','request','lock'].includes(CATALOG[id].kind))&&Number.isInteger(percent)&&percent>=5&&percent<=50&&Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&end>now&&end>start&&end-start<=30*DAY);
  const schedule={enabled:true,items,start,end,percent};await db.ref('settings/premiumDiscount').set(schedule);await db.ref('clubAudit').push({uid,kind:'premium-discount',detail:schedule,ts:now});return {ok:true};
 }
 if(action==='extra:campaignSave'){
  fail(admin||finance,'Səlahiyyət yoxdur',403);const title=T(b.title,80),text=T(b.text,240),start=Number(b.start),end=Number(b.end);fail(title&&text&&Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&end>now&&end>start&&end-start<=90*DAY);
  await db.ref('auroraCampaigns/'+randomUUID()).set({title,text,start,end,by:uid,at:now});return {ok:true};
 }
 if(action==='extra:risk'){
  fail(admin||finance,'Səlahiyyət yoxdur',403);const logs=entries(await readRecent('clubAudit',250));const groups={};for(const x of logs){if(!KEY(x.uid))continue;const k=x.uid+'|'+x.kind;groups[k]??={uid:x.uid,kind:x.kind,count:0};groups[k].count++}return {flags:Object.values(groups).filter(x=>x.count>=10).sort((a,b)=>b.count-a.count).slice(0,30),sample:logs.length};
 }
 fail(false,'Naməlum əməliyyat');
}
module.exports={handleExpansion,validPhoto,musicStats,quizData,ITEMS};
