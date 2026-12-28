const admin = require('firebase-admin');
const { randomBytes } = require('node:crypto');
const databaseURL = 'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app';
const endpoint = 'https://engine.hyperbeam.com/v0/vm';
const nonce = () => randomBytes(24).toString('hex');
const id = /^[\w-]{1,128}$/;
const film = /^https:\/\/(?:www\.)?(?:filmmakinesi\.to\/film|hdfilmcehennemi\.is)\/[a-zA-Z0-9_-]{1,200}\/?$/;
const api = (key,path='',body) => fetch(endpoint+path,{
  method: body?'POST':'GET',signal:AbortSignal.timeout(12000),
  headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined
});
// Read-only readiness check. Never return session metadata to the caller.
let probe, nextCheck=0;
function ready(key) {
  if(!key)return false;
  if(!probe || Date.now()>=nextCheck){
    nextCheck=Date.now()+300000;
    probe=api(key).then(async r=>{
      await r.body?.cancel();
      return r.ok;
    }).catch(()=>false);
  }
  return probe;
}
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','private, no-store');
  const error=(n,msg)=>res.status(n).json({error:msg});
  const key=process.env.HYPERBEAM_API_KEY?.trim();
  if(req.method==='GET' && req.query?.health==='1'){
    return res.json({ready:await ready(key)});
  }
  if(req.method!=='POST')return error(405,'POST tələb olunur');
  if(!key)return res.json({enabled:false});
  try {
    const app=admin.apps.length?admin.app():admin.initializeApp({
      credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),databaseURL
    });
    const db=app.database(),read=async p=>(await db.ref(p).get()).val();
    const b=req.body||{}, callback=req.query?.callback==='1';
    const rid=callback?req.query.room:b.rid;
    const auth=req.headers.authorization||'';
    let uid,session,root;
    if(!callback){
      const me=auth.startsWith('Bearer ')&&await app.auth().verifyIdToken(auth.slice(7)).catch(()=>null);
      if(!me||!id.test(me.uid))return error(401,'Yenidən daxil ol');
      uid=me.uid;
      if(b.action==='status')return res.json({enabled:await read('admins/'+uid)===true});
    }
    if(typeof rid!=='string'||!id.test(rid))return error(400,'Otaq tapılmadı');
    root=db.ref('serverKeys/hyperbeam/'+rid);
    session=(await root.get()).val();
    const lastId=session?.sid;
    if(callback){
      const t=b.userdata?.ticket;
      if(!session?.sid||auth!=='Bearer '+session.secret||typeof t!=='string'||!/^[a-f0-9]{48}$/.test(t))
        return res.json({authorized:false});
      const access=session.tickets?.[t];
      if(!access||access.until<Date.now()||session.until<Date.now())return res.json({authorized:false});
      uid=access.uid;
    }
    const [room,banned]=await Promise.all([read('rooms/'+rid),read('users/'+uid+'/banned')]);
    const page=room?.cinema?.page;
    const deny=()=>callback?res.json({authorized:false}):error(403,'Otağa giriş yoxdur');
    if(banned||!room?.members?.[uid]||room.banned?.[uid]||room.cinema?.mode!=='beam'||
       typeof page!=='string'||!film.test(page))return deny();
    const owner=room.owner===uid;
    if(!owner && room.cfg?.acc==='friends' && await read('friends/'+uid+'/'+room.owner)!=='ok' &&
       await read('admins/'+uid)!==true){
      const inbox=await read('inbox/'+uid);
      if(!Object.values(inbox||{}).some(v=>v?.inv?.rid===rid))return deny();
    }
    if(callback){
      if(session.page!==page||session.owner!==room.owner)return deny();
      // Bind the controller to the provider's authenticated callback, never a client-supplied ID.
      if(owner && typeof b.user_id==='string' && id.test(b.user_id)){
        const ticket=b.userdata.ticket;
        const linked=await root.transaction(old=>{
          if(!old)return null;
          if(old.sid!==session.sid||old.tickets?.[ticket]?.uid!==uid)return;
          old.tickets[ticket].peer=b.user_id;
          return old;
        });
        if(!linked.committed||!linked.snapshot.val())return deny();
      }
      return res.json({authorized:true,permissions:{control_disabled:!owner}});
    }
    if(b.action==='control'){
      if(!owner || !session?.sid || session.owner!==uid || session.page!==page ||
          session.until<Date.now() || typeof b.ticket!=='string' || !/^[a-f0-9]{48}$/.test(b.ticket))return deny();
      const access=session.tickets?.[b.ticket];
      if(access?.uid!==uid || access.until<Date.now())return deny();
      if(!access.peer)return res.json({pending:true});
      const info=await api(key,'/'+encodeURIComponent(session.sid));
      if(!info.ok)throw Error();
      const vm=await info.json();
      if(vm.session_id!==session.sid || vm.termination_date || !vm.admin_token)throw Error();
      const url=new URL(session.url);
      if(url.protocol!=='https:' || !url.hostname.endsWith('.hyperbeam.com'))throw Error();
      url.search='';url.hash='';
      url.pathname=url.pathname.replace(/\/$/,'')+'/addRoles';
      const grant=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+vm.admin_token,'Content-Type':'application/json'},
        body:JSON.stringify([[access.peer],['control'],false])});
      if(!grant.ok)throw Error();
      return res.json({control:true});
    }
    // The pilot can only be started by an admin who owns this room.
    if(session?.sid && session.until>Date.now() && session.page===page && session.owner===room.owner){
      const check=await api(key,'/'+encodeURIComponent(session.sid));
      if(!check.ok && check.status!==404)throw Error();
      if(check.status===404||(await check.json()).termination_date)session=null;
    }else session=null;
    const restart=b.action==='restart';
    if(restart && (!owner||await read('admins/'+uid)!==true))return deny();
    const previous=restart?session:null;
    if(restart)session=null;
    if(!session){
      if(!owner)return error(409,'Əvvəl otaq sahibi filmi açmalıdır');
      if(await read('admins/'+uid)!==true)return deny();
      const secret=nonce(), ts=Date.now();
      const lock=await root.transaction(old=>old?.pending>ts||old?.sid && old.sid!==lastId?undefined:
          {pending:ts+25000,secret});
      if(!lock.committed)return error(409,'Brauzer hazırlanır. Bir az sonra yenidən yoxla.');
      try{
        if(previous){
          const ended=await fetch(endpoint+'/'+encodeURIComponent(previous.sid),{
            method:'DELETE',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)
          });
          if(!ended.ok && ended.status!==404)throw Error();
        }
        const r=await api(key,'',{start_url:page,region:'EU',kiosk:true,width:1280,height:720,fps:30,
          default_roles:[],control_disable_default:true,timeout:{absolute:10800,offline:90},
          auth:{type:'webhook',value:{url:'https://cayxana-beta.vercel.app/api/hyperbeam?callback=1&room='+rid,bearer:secret}}});
        if(!r.ok)throw Error();
        const vm=await r.json();
        if(!vm.session_id||!/^https:\/\/[a-z0-9.-]+\.hyperbeam\.com\//i.test(vm.embed_url))throw Error();
        session={sid:vm.session_id,url:vm.embed_url,owner:uid,page,secret,until:ts+10800000};
        const saved=await root.transaction(old=>!old?null:old.secret===secret?session:undefined);
        if(!saved.committed||!saved.snapshot.val())throw Error();
      }catch(e){
        await root.transaction(old=>!old||old.secret===secret?previous:undefined);
        throw e;
      }
    }
    const ticket=nonce(),ts=Date.now();
    const saved=await root.transaction(old=>{
      if(!old)return null;
      if(old.sid!==session.sid)return;
      const tickets=old.tickets||{};
      for(const k in tickets)if(tickets[k].until<ts||tickets[k].uid===uid)delete tickets[k];
      tickets[ticket]={uid,until:ts+120000};
      return {...old,tickets};
    });
    if(!saved.committed||!saved.snapshot.val())return deny();
    return res.json({enabled:true,url:session.url,ticket});
  }catch{return error(502,'Virtual brauzerə qoşulmaq alınmadı.');}
};
