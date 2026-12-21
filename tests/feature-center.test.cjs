'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {handleFeature}=require('../feature-service.cjs');
const {requireRecent}=require('../aurora-security.cjs');
const f=()=>import('../feature-center.mjs');
test('all keys unique and dependencies valid, default no changes to existing site',async()=>{
 const m=await f();assert.ok(m.FEATURE_IDS.length>=145);assert.equal(new Set(m.FEATURE_IDS).size,m.FEATURE_IDS.length);
 for(const id of m.FEATURE_IDS){assert.ok(m.enabled({},id));const p=m.FEATURES[id].parent;if(p)assert.ok(m.FEATURES[p]);}
 assert.equal(m.routeEnabled({},'featureadmin'),true);assert.equal(m.validChanges({logout:false}),false);assert.equal(m.validChanges({__proto__:null,admin:false}),false);
});
test('parent switch shuts children, independent child settings restored',async()=>{
 const m=await f(),s=m.patchSettings({clubFeatures:{cryptoFuture:false}},{games:false,game_xo:false},1);
 assert.equal(m.enabled(s,'game_pong'),false);assert.equal(m.configured(s,'game_pong'),true);assert.equal(m.routeEnabled(s,'arcade','pong'),false);
 assert.equal(m.tableEnabled(s,'domino'),false);assert.equal(s.clubFeatures.cryptoFuture,false);
 const next=m.patchSettings(s,{games:true},2);assert.equal(m.routeEnabled(next,'arcade','pong'),true);assert.equal(m.routeEnabled(next,'arcade','xo'),false);
});
test('premium toggles preserve balances/prices; legacy room, bonus, registration and bot controls synchronize',async()=>{
 const m=await f(),s={meyOn:true,regOpen:true,bonusOn:true,premiumCatalog:{vip:{bal:123,azn:50,days:17,enabled:true}},virtualBots:{cap:111,schedule:{enabled:true}}};
 const d=m.patchSettings(s,{rooms:false,registration:false,bonus:false,bot_chat:false,premium_vip:false},1);
 assert.equal(d.meyOn,false);assert.equal(d.clubFeatures.rooms,false);assert.equal(d.regOpen,false);assert.equal(d.bonusOn,false);
 assert.equal(d.virtualBots.chat,false);assert.equal(d.virtualBots.cap,111);assert.equal(d.virtualBots.schedule.enabled,true);
 assert.deepEqual(d.premiumCatalog.vip,{bal:123,azn:50,days:17,enabled:false});assert.equal(m.enabled(d,'musicplus'),false);
 assert.equal(m.enabled(d,'world'),true);
});
test('server route and action guards including paid claims and privacy cleanup',async()=>{
 const m=await f(),s=m.patchSettings({}, {msgs:false,world:false,shop:false,bank:false,nearby:false,gift_cards:false,premium_vip:false,rooms:false},1);
 for(const [a,b] of [['job:create',{kind:'dm'}],['place:join',{space:'beach'}],['aur:post',{space:'pop'}],['gift:send',{kind:'bal'}],['aur:event',{}],['nearby',{enabled:true}],['gift:bundleBuy',{}]])assert.throws(()=>m.checkClubAction(s,a,b),{status:403});
 for(const [a,b] of [['gift:claim',{}],['job:cancel',{}],['place:leave',{space:'beach'}],['nearby',{enabled:false}],['extra:removePhoto',{}],['final:pay',{}],['security:statement',{}]])assert.doesNotThrow(()=>m.checkClubAction(s,a,b));
 assert.throws(()=>m.requireFeatures(s,m.premiumActionFeatures('buy',{id:'vip'})),{status:403});assert.doesNotThrow(()=>m.requireFeatures(s,m.premiumActionFeatures('appeal',{})));
 assert.equal(m.routeEnabled(s,'bank'),true);assert.equal(m.routeEnabled(s,'giftspro'),true);assert.equal(m.routeEnabled(s,'admin'),true);assert.equal(m.enabled(s,'bank_transfer'),false);
});
test('admin save, strict allowlist, stale admin session conflict and undo',async()=>{
 let data={clubFeatures:{},premiumCatalog:{vip:{bal:77}}},audit=[];const db={ref:path=>path==='settings'?{get:async()=>({val:()=>data}),transaction:async fn=>{const v=fn(structuredClone(data));if(v!==undefined)data=v;return{committed:v!==undefined,snapshot:{val:()=>data}}}}:{push:async x=>audit.push(x)}};
 const invoke=(action,body={},root=true)=>handleFeature({action,body,db,uid:'root',root,val:async()=>data});
 const old=await invoke('feature:get');await assert.rejects(invoke('feature:save',{token:old.token,confirm:true,changes:{games:false}},false),{status:403});
 await assert.rejects(invoke('feature:save',{token:old.token,confirm:true,changes:{games:'no'}}),{status:400});
 await assert.rejects(invoke('feature:save',{token:old.token,confirm:true,changes:{'foo/bar':false}}),{status:400});
 const saved=await invoke('feature:save',{token:old.token,confirm:true,changes:{games:false,premium_vip:false}});assert.equal(saved.revision,1);assert.equal(saved.values.games,false);assert.equal(data.premiumCatalog.vip.bal,77);
 await assert.rejects(invoke('feature:save',{token:old.token,confirm:true,changes:{games:true}}),{status:409});
 const undo=await invoke('feature:undo',{token:saved.token,confirm:true});assert.equal(undo.revision,2);assert.equal(undo.values.games,true);assert.equal(undo.values.premium_vip,true);assert.equal(audit.length,2);
 assert.throws(()=>requireRecent({auth_time:1},'feature:save'),{status:428});assert.throws(()=>requireRecent({auth_time:1},'feature:undo'),{status:428});
});
