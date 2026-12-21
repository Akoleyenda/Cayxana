'use strict';
const fail=(ok,msg,status=400)=>{if(!ok)throw Object.assign(new Error(msg),{status})};
async function handleFeature({action,body,db,uid,root,val}){
 fail(root===true,'Yalnız baş admin',403);
 const f=await import('./feature-center.mjs');
 if(action==='feature:get')return f.snapshot(await val('settings')||{});
 fail(['feature:save','feature:undo'].includes(action)&&body.confirm===true&&typeof body.token==='string','Təsdiq tələb olunur');
 if(action==='feature:save')fail(f.validChanges(body.changes),'Naməlum funksiya və ya ayar');
 const now=Date.now();
 // Snapshot comparison also catches changes made in old admin or premium editor.
 let reason='Ayarlar başqa sessiyada dəyişib. Yenilə və təkrar yoxla.',changed=null;
 const state=db.ref('settings');
 // Transaction first reads current server data; never write unknown or protected paths.
 await state.get();
 const result=await state.transaction(s=>{
  if(!s)return null;
  if(f.tokenFor(s)!==body.token)return;
  const changes=action==='feature:undo'?s.featureControl?.previous:body.changes;
  if(!f.validChanges(changes)){reason='Geri qaytarılacaq dəyişiklik yoxdur';return}
  const next=f.patchSettings(s,changes,now);
  if(!next){reason='Dəyişiklik yoxdur';return}
  changed=Object.keys(next.featureControl.previous).map(id=>({id,from:next.featureControl.previous[id],to:f.configured(next,id)}));
  return next;
 });
 fail(result.committed&&result.snapshot.val()?.featureControl?.at===now&&changed?.length,reason,409);
 // The restoration snapshot is part of the atomic settings transaction; audit is supplementary.
 try{await db.ref('clubAudit').push({uid,kind:action,detail:{revision:result.snapshot.val().featureControl.revision,changes:changed},ts:now})}catch{}
 return f.snapshot(result.snapshot.val());
}
module.exports={handleFeature};
