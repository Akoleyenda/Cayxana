const admin = require('firebase-admin');
const {handleCommunity}=require('../community-service.cjs');
const {handleExpansion}=require('../aurora-expansion.cjs');
const {requireRecent,handleSecurity}=require('../aurora-security.cjs');
const {jobs,gifts,adminAction}=require('../aurora-final.cjs');
const {handlePlaces}=require('../aurora-places.cjs');
const {handleFeature}=require('../feature-service.cjs');
const {handleCity}=require('../aurora-city.cjs');
const {randomUUID,createHash}=require('node:crypto');
const ROLES={designer:['design','features'],finance:['finance','promo','bulk','vip'],moderator:['notify','geo'],operator:['bots','health','geo']};
const CITIES=['Bakı','Sumqayıt','Gəncə','Mingəçevir','Şirvan','Naxçıvan','Lənkəran','Şəki','Quba','Qusar','Xırdalan','Şamaxı','Digər'];
const FEATURES=['games','nearby','rooms','vrooms','meet','shorts','fal','virtual','appearance'];
const APPEAR={frame:['none','glow','rainbow','fire'],cover:['none','aurora','stars','waves'],nick:['none','neon','fire','lightning'],entry:['none','sparkle','confetti','vip'],sticker:['classic','party','neon'],sound:['none','chime','beat']};
const TEXT=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const key=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const codeKey=v=>typeof v==='string'&&/^[A-Z0-9_-]{8,24}$/.test(v);
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const err=(status,msg)=>Object.assign(new Error(msg),{status});
const required=(cond,msg='Məlumat düzgün deyil')=>{if(!cond)throw err(400,msg);};
const perms=(root,role)=>root?['*']:ROLES[role]||[];
const can=(ps,p)=>ps.includes('*')||ps.includes(p);
const grant=(u,amount)=>({...u,bal:Math.max(0,Number(u.bal)||0)+amount});
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='POST')return res.status(405).end();
 const token=(req.headers.authorization||'').match(/^Bearer (.+)$/)?.[1];if(!token)return res.status(401).end();
 const started=Date.now();
 try{
  const app=admin.apps.length?admin.app():admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),databaseURL:'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app'});
  const who=await app.auth().verifyIdToken(token,true).catch(()=>null);if(!who)throw err(401,'Giriş tələb olunur');
  const db=app.database(),uid=who.uid,body=req.body||{},action=body.action;
  const val=async p=>(await db.ref(p).get()).val();
  const [user,root,role]=await Promise.all([val('users/'+uid),val('admins/'+uid),val('clubRoles/'+uid)]);
  if(!user||user.banned)throw err(403,'Hesab aktiv deyil');
  requireRecent(who,action);
  if(typeof action==='string'&&action.startsWith('feature:'))return res.json(await handleFeature({action,body,db,uid,user,root,role,val}));
  const feature=await import('../feature-center.mjs');
  const site=await val('settings')||{};feature.checkClubAction(site,action,body);
  if(typeof action==='string'&&action.startsWith('final:'))return res.json(await adminAction({action,body,db,uid,user,root,role,val}));
  if(typeof action==='string'&&action.startsWith('job:'))return res.json(await jobs({action,body,db,uid,user,root,role,val}));
  if(typeof action==='string'&&action.startsWith('gift:'))return res.json(await gifts({action,body,db,uid,user,root,role,val}));
  if(typeof action==='string'&&action.startsWith('place:'))return res.json(await handlePlaces({action,body,db,uid,user,root,role,val}));
  if(typeof action==='string'&&action.startsWith('city:'))return res.json(await handleCity({action,body,db,uid,user,root,role,val}));
  if(typeof action==='string'&&action.startsWith('security:'))return res.json(await handleSecurity({action,body,db,uid,user,root,role,val,who}));
  if(typeof action==='string'&&action.startsWith('aur:')){const out=await handleCommunity({action,body,db,uid,user,root,role,val});if(action==='aur:spaces'&&out?.spaces)out.spaces=Object.fromEntries(Object.entries(out.spaces).filter(([id])=>feature.enabled(site,'place_'+id)));return res.json(out);}
  if(typeof action==='string'&&action.startsWith('extra:'))return res.json(await handleExpansion({action,body,db,uid,user,root,role,val}));
  const ps=perms(root===true,role);
  const need=p=>{if(!can(ps,p))throw err(403,'Səlahiyyət yoxdur');};
  const audit=(kind,detail={})=>({uid,kind,detail,ts:admin.database.ServerValue.TIMESTAMP});
  const change=async(kind,detail,updates)=>{
    const id=db.ref('clubAudit').push().key;await db.ref().update({...updates,['clubAudit/'+id]:audit(kind,detail)});
  };
  if(action==='access')return res.json({permissions:ps,role:root===true?'root':role||null});
  if(action==='appearance'){
    required(await val('settings/clubFeatures/appearance')!==false,'Funksiya bağlıdır');
    const a={};for(const [k,values] of Object.entries(APPEAR)){required(values.includes(body[k]));a[k]=body[k];}
    if(a.sticker!=='classic'&&!user.clubStickerPacks?.[a.sticker])throw err(403,'Əvvəlcə stiker paketini al');
    if(a.entry==='vip'&&!(user.perks?.vip>Date.now()))throw err(403,'VIP tələb olunur');
    await db.ref('users/'+uid+'/appearance').set(a);return res.json({ok:true});
  }
  if(action==='buySticker'){
    const pack=body.pack,price=pack==='party'?100:pack==='neon'?200:0;required(price>0);
    const tx=await db.ref('users/'+uid).transaction(u=>{if(u==null)return null;if(u.banned||u.clubStickerPacks?.[pack]||(Number(u.bal)||0)<price)return;return {...u,bal:u.bal-price,clubStickerPacks:{...(u.clubStickerPacks||{}),[pack]:true}};});
    if(!tx.committed||!tx.snapshot.val()?.clubStickerPacks?.[pack])throw err(409,'Paket artıq var və ya bal çatmır');return res.json({ok:true});
  }
  if(action==='nearby'){
    if(body.enabled===false){await db.ref('clubNearby/'+uid).remove();return res.json({ok:true,people:[]});}
    if(body.enabled===true){required(CITIES.includes(body.city));await db.ref('clubNearby/'+uid).set({city:body.city});}
    const mine=await val('clubNearby/'+uid);if(!mine)return res.json({enabled:false,people:[]});
    const others=await val('clubNearby')||{};
    const on=await val('online')||{};
    return res.json({enabled:true,city:mine.city,people:Object.keys(others).filter(id=>id!==uid&&on[id]&&others[id]?.city===mine.city&&!['hide','private'].some(k=>{const p=on[id]?.premium?.[k];return p?.value&&(p.until===0||p.until>Date.now());})).slice(0,100).map(id=>({uid:id,nick:TEXT(on[id].nick,40)}))});
  }
  if(action==='redeem'){
    const code=TEXT(body.code,24).toUpperCase();required(codeKey(code));
    const promo=await val('clubPromos/'+code);required(promo&&promo.active===true&&promo.expires>Date.now()&&integer(promo.amount,1,10000),'Kod etibarsızdır və ya vaxtı bitib');
    const marker=createHash('sha256').update(code).digest('hex'); const ref=db.ref('users/'+uid);const tx=await ref.transaction(u=>{if(u==null)return null;if(u.banned||u.clubRedeemed?.[marker])return;const next=grant(u,promo.amount);next.clubRedeemed={...(u.clubRedeemed||{}),[marker]:true};return next;});
    if(!tx.committed||!tx.snapshot.val()?.clubRedeemed?.[marker])throw err(409,'Kod artıq istifadə olunub və ya hesab tapılmadı');return res.json({ok:true,amount:promo.amount});
  }
  if(action==='buyVip'){
    const pkg=await val('settings/clubVip');required(pkg&&pkg.active&&integer(pkg.days,1,365)&&integer(pkg.bal,1,1000000),'Paket aktiv deyil');
    const tx=await db.ref('users/'+uid).transaction(u=>{if(u==null)return null;if(u.banned||!Number.isFinite(u.bal)||u.bal<pkg.bal)return;return {...u,bal:u.bal-pkg.bal,perks:{...(u.perks||{}),vip:Math.max(Date.now(),u.perks?.vip||0)+pkg.days*864e5}};});
    if(!tx.committed||!tx.snapshot.val()?.perks?.vip)throw err(409,'Balans çatmır və ya hesab tapılmadı');return res.json({ok:true});
  }
  if(action==='overview'){
    if(!ps.length)throw err(403,'Səlahiyyət yoxdur');
    const out={permissions:ps,role:root===true?'root':role,settings:await val('settings')||{}};
    if(can(ps,'finance')){const p=await val('payreq')||{},users=await val('users')||{},rows=Object.values(p).flatMap(v=>Object.values(v||{}));out.finance={confirmed:rows.filter(x=>x.status==='ok').reduce((n,x)=>n+(Number(x.amt)||0),0),pending:rows.filter(x=>x.status==='pending').reduce((n,x)=>n+(Number(x.amt)||0),0),rejected:rows.filter(x=>x.status==='no').length,balances:Object.values(users).reduce((n,u)=>n+(Number(u.azn)||0),0),points:Object.values(users).reduce((n,u)=>n+(Number(u.bal)||0),0)};out.promos=await val('clubPromos')||{};}
    if(can(ps,'geo')){const opt=await val('clubNearby')||{},online=await val('online')||{},cities={};for(const [id,v] of Object.entries(opt))if(online[id])cities[v.city]=(cities[v.city]||0)+1;out.cities=Object.fromEntries(Object.entries(cities).filter(([,n])=>n>=3));}
    if(can(ps,'health')){out.health={db:'OK',latencyMs:Date.now()-started,online:Object.keys(await val('online')||{}).length,rooms:Object.keys(await val('rooms')||{}).length,checkedAt:Date.now()};}
    if(root===true){out.roles=await val('clubRoles')||{};const logs=(await db.ref('clubAudit').limitToLast(50).get()).val()||{};out.audit=Object.values(logs).reverse();}
    return res.json(out);
  }
  if(action==='role'){
    need('*');required(key(body.uid)&&body.uid!==uid&&(['none',...Object.keys(ROLES)].includes(body.role)));required(await val('users/'+body.uid),'İstifadəçi yoxdur');required(await val('admins/'+body.uid)!==true,'Baş admin rolu dəyişdirilmir');
    await change('role',{target:body.uid,role:body.role},{['clubRoles/'+body.uid]:body.role==='none'?null:body.role});return res.json({ok:true});
  }
  if(action==='design'){
    need('design');required(color(body.bg)&&color(body.card)&&color(body.accent));
    const prev=await val('settings/clubDesign');const hist=db.ref('auroraAdmin/designHistory').push().key;
    await change('design',{}, {'settings/clubDesign':{bg:body.bg,card:body.card,accent:body.accent},['auroraAdmin/designHistory/'+hist]:{previous:prev||false,at:Date.now(),by:uid}});return res.json({ok:true});
  }
  if(action==='features'){
    need('features');const f={};for(const k of FEATURES){required(typeof body[k]==='boolean');f[k]=body[k];}
    const updates=Object.fromEntries(Object.entries(f).map(([k,v])=>['settings/clubFeatures/'+k,v]));updates['settings/meyOn']=f.rooms;await change('features',f,updates);return res.json({ok:true});
  }
  if(action==='bots'){
    need('bots');required(integer(body.cap,0,150)&&['enabled','rotate','chat','rooms'].every(k=>typeof body[k]==='boolean'));
    const v={cap:body.cap,enabled:body.enabled,rotate:body.rotate,chat:body.chat,rooms:body.rooms};
    await change('bots',v,Object.fromEntries(Object.entries(v).map(([k,value])=>['settings/virtualBots/'+k,value])));return res.json({ok:true});
  }
  if(action==='botProfile'){
    need('bots');const id=body.id,nick=TEXT(body.nick,30),interest=TEXT(body.interest,50),reply=TEXT(body.reply,160),ava=TEXT(body.ava,30);
    required(/^virtual-(?:[1-9]|[1-9][0-9]|1[0-4][0-9]|150)$/.test(id)&&nick&&interest&&(!ava||/^\d{1,2}(\.\d{1,2}){6}$/.test(ava)));
    const rules=[];for(let i=1;i<=5;i++){const keyword=TEXT(body['keyword'+i],40),response=TEXT(body['response'+i],160);required((!keyword&&!response)||(keyword&&response));if(keyword)rules.push({keyword,reply:response});}
    await change('bot-profile',{id,nick},{['settings/virtualBots/profiles/'+id]:{nick,interest,reply,ava,rules}});return res.json({ok:true});
  }
  if(action==='notify'){
    need('notify');const title=TEXT(body.title,70),message=TEXT(body.message,300);required(title&&message);
    await change('notify',{title},{'settings/clubNotice':{id:randomUUID(),title,message,ts:admin.database.ServerValue.TIMESTAMP}});return res.json({ok:true});
  }
  if(action==='promo'){
    need('promo');const code=TEXT(body.code,24).toUpperCase();required(codeKey(code)&&integer(body.amount,1,10000)&&integer(body.days,1,365));
    const prior=await val('clubPromos/'+code);required(!prior,'Bu kod artıq var');
    const p={amount:body.amount,expires:Date.now()+body.days*864e5,active:true};
    await change('promo',{code,amount:p.amount},{['clubPromos/'+code]:p});return res.json({ok:true});
  }
  if(action==='disablePromo'){
    need('promo');const code=TEXT(body.code,24).toUpperCase();required(codeKey(code)&&await val('clubPromos/'+code));
    await change('promo-off',{code},{['clubPromos/'+code+'/active']:false});return res.json({ok:true});
  }
  if(action==='bulk'){
    need('bulk');required(integer(body.amount,1,1000)&&Array.isArray(body.uids)&&body.uids.length>=1&&body.uids.length<=100&&body.uids.every(key)&&key(body.operation));
    const ids=[...new Set(body.uids)];let count=0;for(const id of ids){const tx=await db.ref('users/'+id).transaction(u=>{if(u==null)return null;if(u.banned||u.clubGrants?.[body.operation])return;const next=grant(u,body.amount);next.clubGrants={...(u.clubGrants||{}),[body.operation]:true};return next;});if(tx.committed&&tx.snapshot.val()?.clubGrants?.[body.operation])count++;}
    await change('bulk',{count,amount:body.amount,operation:body.operation},{});return res.json({ok:true,count});
  }
  if(action==='vip'){
    need('vip');required(integer(body.days,1,365)&&integer(body.bal,1,1000000)&&typeof body.active==='boolean');
    await change('vip',{days:body.days,bal:body.bal},{'settings/clubVip':{days:body.days,bal:body.bal,active:body.active}});return res.json({ok:true});
  }
  throw err(400,'Naməlum əməliyyat');
 }catch(e){return res.status(e.status||503).json({error:e.status?e.message:'Server xidməti hazırda əlçatan deyil'});}
};
