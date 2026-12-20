import assert from 'node:assert/strict';
import fs from 'node:fs';import vm from 'node:vm';import * as catalog from './premium-catalog.mjs';
import {randomUUID} from 'node:crypto';
assert.equal(Object.keys(catalog.CATALOG).length,31);
assert.equal(catalog.configFor('mega',{mega:{bal:123,azn:null,days:7,enabled:false}}).bal,123);
assert.equal(catalog.configFor('clearIgnore',{clearIgnore:{bal:999}}).bal,0);
const state={admins:{root:true},clubRoles:{fin:'finance'},users:{root:{nick:'Root',bal:10000,azn:1000},fin:{nick:'Fin',bal:1000},a:{nick:'Aaa',bal:10000,azn:1000},b:{nick:'Bbb',bal:1000,azn:0}},nicks:{aaa:'a',bbb:'b'},ignore:{a:{b:true},b:{a:true}},settings:{}};
let serial=0;const get=p=>p?p.split('/').filter(Boolean).reduce((o,k)=>o?.[k],state):state;
function put(p,v){const a=p.split('/').filter(Boolean);let x=state;for(const k of a.slice(0,-1)){x[k]??={};x=x[k];}if(v===null)delete x[a.at(-1)];else x[a.at(-1)]=v;}
function ref(p=''){return{get:async()=>({val:()=>get(p)}),set:async v=>put(p,v),remove:async()=>put(p,null),push:async v=>{const key='key'+(++serial);if(v)put(p+'/'+key,v);return {key};},update:async o=>{for(const [k,v] of Object.entries(o))put(p?p+'/'+k:k,v);},transaction:async fn=>{const snap=()=>({val:()=>structuredClone(get(p))});const initial=fn(null);if(initial===undefined)return{committed:false,snapshot:snap()};const n=fn(structuredClone(get(p)??null));if(n===undefined)return{committed:false,snapshot:snap()};put(p,n);return{committed:true,snapshot:snap()};}};}
const fake={apps:[{}],app:()=>({auth:()=>({verifyIdToken:async t=>state.users[t]?{uid:t,auth_time:Math.floor(Date.now()/1000)}:null}),database:()=>({ref})}),database:{ServerValue:{TIMESTAMP:Date.now()}}};
const ctx={require:n=>n==='firebase-admin'?fake:n==='node:crypto'?{randomUUID}:null,catalog,module:{exports:{}},Date,console,process:{env:{}},Object,Number,Array,Error,Math};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('api/premium.js','utf8').replace("await import('../premium-catalog.mjs')","catalog"),ctx);const handler=ctx.module.exports;
async function call(id,action,body={}){let out={status:200};const res={setHeader(){},status(n){out.status=n;return this;},end(){},json(v){out.value=v;return this;}};await handler({method:'POST',headers:{authorization:'Bearer '+id},body:{...body,action}},res);return out;}
assert.equal((await call('a','adminSave',{id:'mega',bal:123,azn:500,days:7,enabled:true})).status,403);
assert.equal((await call('root','adminSave',{id:'mega',bal:123,azn:500,days:7,enabled:true})).status,200);
assert.equal((await call('a','buy',{id:'mega',currency:'bal',quote:250,days:7,operation:'stale'})).status,400);
assert.equal((await call('a','buy',{id:'mega',currency:'bal',quote:123,days:7,operation:'op1'})).status,200);
assert.equal(state.users.a.bal,9877);assert.equal(catalog.active(state.users.a,'nick'),'mega');
assert.equal((await call('a','buy',{id:'mega',currency:'bal',quote:123,days:7,operation:'op1'})).status,200);assert.equal(state.users.a.bal,9877);
assert.equal((await call('a','buy',{id:'nickColor',currency:'azn',quote:100,days:30,operation:'op2',value:'#ff0000'})).status,200);assert.equal(state.users.a.azn,900);
assert.equal((await call('a','clearIgnore',{confirm:true})).status,200);assert(!state.ignore.a);assert.equal(state.ignore.b.a,true);
assert.equal((await call('a','request',{id:'marriage',target:'Bbb'})).status,403);delete state.ignore.b.a;
assert.equal((await call('a','request',{id:'marriage',target:'Bbb'})).status,200);const r=state.premiumRequests.a.marriage;
assert.equal((await call('b','marriageRespond',{from:'a',id:r.id,accept:true})).status,200);assert.equal(state.users.a.premiumPartner.uid,'b');assert.equal(state.users.b.premiumPartner.uid,'a');
assert.equal((await call('a','marriageLeave')).status,200);assert(!state.users.a.premiumPartner&&!state.users.b.premiumPartner);
assert.equal((await call('a','request',{id:'announce',currency:'bal',quote:1500,message:'Ad günün mübarək'})).status,200);const ar=state.premiumRequests.a.announcement;
assert.equal(state.users.a.bal,9877);assert.equal((await call('root','review',{owner:'a',kind:'announcement',decision:'accept',id:ar.id})).status,200);assert.equal(state.users.a.bal,8377);assert.equal(state.settings.premiumAnnouncement.text,'Ad günün mübarək');
assert.equal((await call('a','request',{id:'transfer',target:'Bbb',amount:100})).status,200);assert.equal(state.users.a.azn,900);assert.equal(state.users.b.azn,0);
assert.equal((await call('a','buy',{id:'invisible',currency:'bal',quote:600,days:30,operation:'hide1'})).status,200);assert(catalog.isHidden(state.users.a));
assert.equal((await call('a','clearPrivacy')).status,200);assert(!catalog.isHidden(state.users.a));
assert.equal((await call('a','buy',{id:'moder',currency:'bal',quote:0,days:0,operation:'hack'})).status,400);
assert.equal((await call('a','buy',{id:'vip',currency:'bal',quote:2500,days:30,operation:'vip1'})).status,200);assert(state.users.a.perks.vip>Date.now());
state.users.a.bal='1000';state.users.a.azn='800';
assert.equal((await call('a','buy',{id:'super',currency:'bal',quote:250,days:30,operation:'legacy-bal'})).status,200);assert.equal(state.users.a.bal,750);
assert.equal((await call('a','buy',{id:'super',currency:'azn',quote:50,days:30,operation:'legacy-azn'})).status,200);assert.equal(state.users.a.azn,750);
const low=await call('a','buy',{id:'vip',currency:'bal',quote:2500,days:30,operation:'too-low'});assert.equal(low.status,409);assert.match(low.value.error,/750 bal/);assert.equal(state.users.a.bal,750);
console.log('Premium catalog, admin pricing, payment idempotency, blocking, relationship consent, review and VIP tests passed');
