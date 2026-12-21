'use strict';
const {key,str,need,int,rows,last,tx,limited,active,nick,vid}=require('./aurora-final.cjs');
const {validPhoto}=require('./aurora-expansion.cjs');
const {randomUUID}=require('node:crypto');
const PLACES={street:'Virtual küçə',terrace:'Terras',beach:'Çimərlik',boutique:'Butik',cinema:'Kino',exhibition:'Sərgi',studio:'Musiqi studiyası',picnic:'Piknik',gallery:'Yaradıcılıq qalereyası',library:'Kitabxana'};
const THEMES={street:['Gəzinti','Söhbət','Yeni tanışlıq'],terrace:['Çay','Qəhvə','Musiqi'],beach:['Dalğa','Günəş','Musiqi'],boutique:['Klassik','Rəngli','Gecə'],studio:['Ritm','Vokal','Melodiya'],picnic:['Oyun','Musiqi','Söhbət']};
function safeLink(x){try{const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=500?u.href:''}catch{return''}}
function placeItem(space,b,uid,user,now){
 const title=str(b.title,80),text=str(b.text,500);need(title&&text);
 const item={title,text,by:uid,nick:nick(user),at:now};
 if(['gallery','exhibition'].includes(space)){need(b.rights===true&&validPhoto(b.photo),'Yalnız paylaşma hüququ olan JPEG şəkli');item.photo=b.photo}
 if(space==='library'){need(b.rights===true,'Paylaşma hüququnu təsdiqlə');item.link=b.link?safeLink(b.link):'';need(!b.link||item.link,'HTTPS linki lazımdır');}
 if(THEMES[space]){need(THEMES[space].includes(b.theme));item.theme=b.theme}
 return item;
}
async function handlePlaces({action,body:b,db,uid,user,root,role,val}){
 const now=Date.now(),mod=root===true||role==='moderator',space=b.space;
 const {enabled}=await import('./feature-center.mjs');const settings=await val('settings')||{};
 if(action==='place:health')return {ok:true,time:now,rooms:enabled(settings,'rooms'),virtual:enabled(settings,'world')};
 need(Object.hasOwn(PLACES,space),'Məkan yoxdur');if(!['place:leave','place:remove','place:cinemaStop'].includes(action))need(enabled(settings,'place_'+space),'Virtual məkan bağlıdır',403);
 const path='auroraPlaces/'+space;
 if(action==='place:list'){
  const [items,presence,session]=await Promise.all([last(db,path+'/items',20),db.ref(path+'/presence').orderByChild('at').limitToLast(80).get().then(s=>s.val()||{}),space==='cinema'?val(path+'/session'):null]);
  const ignore=await val('ignore/'+uid)||{};
  const visible=async x=>x.by===uid||(!ignore[x.by]&&!await val('ignore/'+x.by+'/'+uid)&&!(await val('users/'+x.by+'/banned')));
  const out=(await Promise.all(rows(items).map(async x=>await visible(x)?{...x,likes:Object.keys(x.likes||{}).length,liked:!!x.likes?.[uid],mine:x.by===uid}:null))).filter(Boolean).sort((a,b)=>b.at-a.at);
  const visitors=(await Promise.all(Object.entries(presence).filter(([id,p])=>id!==uid&&p.at>now-30000&&!ignore[id]).map(async([id,p])=>{const [u,blocked]=await Promise.all([val('users/'+id),val('ignore/'+id+'/'+uid)]);if(!u||u.banned||blocked||['hide','private'].some(k=>u.premium?.[k]?.value&&(u.premium[k].until===0||u.premium[k].until>now)))return null;return nick(u)}))).filter(Boolean);
  return {items:out,visitors,session:session&&session.at>now-6*3600000&&await visible(session)?{...session,mine:session.by===uid}:null,moderator:mod};
 }
 need(active(user),'Hesab aktiv deyil',403);
 if(action==='place:leave'){await db.ref(path+'/presence/'+uid).remove();return {ok:true}}
 if(action==='place:join'){
  const hidden=['hide','private'].some(k=>user.premium?.[k]?.value&&(user.premium[k].until===0||user.premium[k].until>now));
  if(hidden){await db.ref(path+'/presence/'+uid).remove();return{ok:true,hidden:true}}await limited(db,uid,'visit'+space,now,5000);await db.ref(path+'/presence/'+uid).set({at:now});return{ok:true};
 }
 if(action==='place:post'){
  need(space!=='cinema','Kino üçün seans yarat');const item=placeItem(space,b,uid,user,now);
  await limited(db,uid,'placePost'+space,now,15000);
  const id=db.ref(path+'/items').push().key;await db.ref(path+'/items/'+id).set(item);return {ok:true,id};
 }
 if(action==='place:remove'){
  need(key(b.id));const item=await val(path+'/items/'+b.id);need(item&&(mod||item.by===uid),'Səlahiyyət yoxdur',403);await db.ref(path+'/items/'+b.id).remove();return {ok:true};
 }
 if(action==='place:like'){
  need(key(b.id));await limited(db,uid,'placeLike',now,1000);
  const item=await val(path+'/items/'+b.id);need(item&&!await val('ignore/'+uid+'/'+item.by)&&!await val('ignore/'+item.by+'/'+uid),'Paylaşım yoxdur',404);
  await tx(db,path+'/items/'+b.id,v=>{if(!v)return;const likes={...(v.likes||{})};if(likes[uid])delete likes[uid];else likes[uid]=now;return{...v,likes}});return{ok:true};
 }
 if(action==='place:cinema'){
  need(space==='cinema'&&b.rights===true&&vid(b.video)&&str(b.title,80));await limited(db,uid,'cinema',now,3000);
  await tx(db,path+'/session',v=>v&&v.by!==uid&&!mod&&v.at>now-6*3600000?undefined:{id:randomUUID(),by:uid,nick:nick(user),video:b.video,title:str(b.title,80),at:now,position:0,playing:true});return{ok:true};
 }
 if(action==='place:cinemaControl'){
  need(space==='cinema'&&typeof b.playing==='boolean'&&int(b.position,0,43200));await limited(db,uid,'cinema',now,2000);
  await tx(db,path+'/session',v=>v&&(v.by===uid||mod)?{...v,playing:b.playing,position:b.position,at:now}:undefined);return{ok:true};
 }
 if(action==='place:cinemaStop'){need(space==='cinema');await tx(db,path+'/session',v=>v&&(v.by===uid||mod)?null:undefined);return{ok:true}}
 need(false);
}
module.exports={handlePlaces,PLACES,THEMES,safeLink,placeItem};
