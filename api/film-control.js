// RTDB only allows the owner to write cinema. Authorize a temporary controller
// against the current membership on every command, including transaction retries.
const admin=require('firebase-admin');
const databaseURL='https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app';
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const error=(status,msg)=>res.status(status).json({error:msg});
  if(req.method!=='POST')return error(405,'POST tələb olunur');
  const {rid,owner,paused,pos,dur,revision}=req.body||{};
  if(typeof rid!=='string'||!/^[-\w]{1,128}$/.test(rid)||typeof owner!=='string'||!/^[-\w]{1,128}$/.test(owner)||
    typeof paused!=='boolean'||!Number.isFinite(dur)||dur<=0||dur>86400||
    !Number.isFinite(pos)||pos<0||pos>dur||!Number.isSafeInteger(revision)||revision<0)
    return error(400,'Film vaxtı düzgün deyil');
  try{
    const app=admin.apps.length?admin.app():admin.initializeApp({
      credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),databaseURL
    });
    const auth=req.headers.authorization||'';
    const me=auth.startsWith('Bearer ')&&await app.auth().verifyIdToken(auth.slice(7)).catch(()=>null);
    if(!me||!/^[-\w]{1,128}$/.test(me.uid))return error(401,'Yenidən daxil ol');
    const uid=me.uid, db=app.database(), read=async p=>(await db.ref(p).get()).val();
    const {controller}=await import('../film-role.mjs');
    const ref=db.ref('rooms/'+rid);
    const room=(await ref.get()).val();
    const eligible=r=>r?.cinema?.mode==='file'&&r.owner===owner&&!r.members?.[owner]&&
      !!r.members?.[uid]&&!r.banned?.[uid]&&controller(r)===uid;
    if(!eligible(room)||await read('users/'+uid+'/banned'))return error(403,'İdarəetmə dəyişdi');
    if(room.cfg?.acc==='friends'&&await read('friends/'+uid+'/'+owner)!=='ok'&&
       await read('admins/'+uid)!==true&&!Object.values(await read('inbox/'+uid)||{}).some(x=>x?.inv?.rid===rid))
      return error(403,'Otağa giriş yoxdur');
    const result=await ref.transaction(r=>{
      if(!r)return null;
      if(!eligible(r)||r.created!==room.created||r.cfg?.acc!==room.cfg?.acc||
         r.cinema.page!==room.cinema.page||(r.cinema.revision||0)!==revision||
         (r.cinema.dur&&Math.abs(r.cinema.dur-dur)>1))return;
      r.cinema={...r.cinema,dur,paused,pos,startAt:Math.round(Date.now()-pos*1000),revision:revision+1};
      return r;
    });
    if(!result.committed||!result.snapshot.exists())return error(409,'Otaq dəyişdi. Yenidən yoxla.');
    return res.json({ok:true});
  }catch{return error(503,'İdarəetmə müvəqqəti əlçatan deyil');}
};
