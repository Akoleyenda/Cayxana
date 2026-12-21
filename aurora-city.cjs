'use strict';
const KEY=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const valid=(ok,msg,status=400)=>{if(!ok)throw Object.assign(new Error(msg),{status})};
const hidden=(u,t)=>['hide','private'].some(k=>{const x=u?.premium?.[k];return x?.value&&(x.until===0||x.until>t)});
const LIMIT=24,TTL=22000;
async function handleCity({action,body:b,db,uid,user,val}){
 const now=Date.now(),path='auroraCity/presence/'+uid;
 if(action==='city:leave'){await db.ref(path).remove();return {ok:true}}
 valid(action==='city:move','Naməlum əməliyyat');
 valid(typeof b.x==='number'&&typeof b.z==='number'&&Number.isFinite(b.x)&&Number.isFinite(b.z)&&Math.abs(b.x)<=LIMIT&&Math.abs(b.z)<=LIMIT,'Mövqe düzgün deyil');
 if(hidden(user,now)){await db.ref(path).remove();return {people:[],private:true}}
 const next={x:Math.round(b.x*10)/10,z:Math.round(b.z*10)/10,nick:String(user.nick||'İştirakçı').slice(0,40),at:now};
 const t=await db.ref(path).transaction(v=>v&&now-v.at<2000?undefined:next);
 valid(t.committed,'Bir az gözlə',429);
 const all=(await db.ref('auroraCity/presence').orderByChild('at').limitToLast(80).get()).val()||{};
 const ignore=await val('ignore/'+uid)||{};
 const candidates=Object.entries(all).filter(([id,p])=>KEY(id)&&id!==uid&&!ignore[id]&&p?.at>now-TTL&&Number.isFinite(p.x)&&Number.isFinite(p.z));
 const people=(await Promise.all(candidates.map(async([id,p])=>{const [blocked,premium,banned]=await Promise.all([val('ignore/'+id+'/'+uid),val('users/'+id+'/premium'),val('users/'+id+'/banned')]);if(blocked||banned||hidden({premium},now))return null;return {id,x:p.x,z:p.z,nick:String(p.nick||'İştirakçı').slice(0,40)}}))).filter(Boolean);
 return {people,private:false};
}
module.exports={handleCity,hidden,TTL};
