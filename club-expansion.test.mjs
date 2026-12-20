import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {activeBots,getBot} from './virtual-bots.mjs';
import {mountGame} from './club-games.mjs';
import {appearanceClass,stickerMarkup} from './club-ui.mjs';
assert.equal(activeBots({enabled:false}).length,0);
assert.equal(getBot('virtual-1',{profiles:{'virtual-1':{nick:'Test',interest:'Musiqi',reply:'Salam'}}}).nick,'Test');
assert.equal(appearanceClass({appearance:{nick:'evil"'}},'nick'),'');
assert.match(stickerMarkup('🔥'),/club-sticker-bounce/);assert.equal(stickerMarkup('<script>'),'&lt;script&gt;');
class Node {constructor(t){this.tag=t;this.children=[];this.className='';this.textContent='';this.style={};this.disabled=false;}append(...a){this.children.push(...a);}replaceChildren(...a){this.children=a;}setAttribute(){}getContext(){return new Proxy({},{get:(o,k)=>()=>{}});}getBoundingClientRect(){return {left:0,top:0,width:640,height:320};}}
global.document={createElement:t=>new Node(t)};global.requestAnimationFrame=()=>1;global.cancelAnimationFrame=()=>{};
for(const id of ['xo','dama','word','quiz','mafia','pool']){const root=new Node('div');const stop=mountGame(root,id);assert.equal(root.children.length,3);assert(root.children[1].children.length>0);if(id==='xo'){root.children[1].children[0].children[0].onclick();assert.match(root.children[1].children[0].children[0].textContent,/X/);}root.children[2].onclick();assert(root.children[1].children.length>0);stop();}
const state={admins:{root:true},clubRoles:{designer:'designer',fin:'finance'},users:{root:{bal:1000},designer:{bal:1000},fin:{bal:1000},user:{bal:1000},other:{bal:1000}},settings:{},online:{},rooms:{},clubPromos:{}};
let count=0;const read=p=>p?p.split('/').filter(Boolean).reduce((o,k)=>o?.[k],state):state;
function write(p,v){const a=p.split('/').filter(Boolean);let x=state;for(const k of a.slice(0,-1)){x[k]??={};x=x[k];}if(v===null)delete x[a.at(-1)];else x[a.at(-1)]=v;}
function ref(p=''){return {get:async()=>({val:()=>read(p)}),set:async v=>write(p,v),remove:async()=>write(p,null),push:()=>({key:'log'+(++count)}),limitToLast:()=>ref(p),update:async o=>{for(const [k,v] of Object.entries(o))write(k,v);},transaction:async fn=>{const snap=()=>({val:()=>structuredClone(read(p))});const initial=fn(null);if(initial===undefined)return {committed:false,snapshot:snap()};const n=fn(structuredClone(read(p)??null));if(n===undefined)return {committed:false,snapshot:snap()};write(p,n);return {committed:true,snapshot:snap()};}};}
const firebase={apps:[{}],app:()=>({auth:()=>({verifyIdToken:async token=>state.users[token]?({uid:token}):null}),database:()=>({ref})}),database:{ServerValue:{TIMESTAMP:Date.now()}}};
const context={require:name=>name==='firebase-admin'?firebase:name==='node:crypto'?{randomUUID:()=> 'uuid-123',createHash:()=>({update:()=>({digest:()=> 'safe-marker'})})}:null,module:{exports:{}},Date,console,process:{env:{}},Object,Number,Array,Error,Math};
vm.createContext(context);vm.runInContext(fs.readFileSync('api/club.js','utf8'),context);const handler=context.module.exports;
async function call(uid,action,body={}){let out={status:200};const res={setHeader(){},status(n){out.status=n;return this;},end(){},json(v){out.value=v;return this;}};await handler({method:'POST',headers:{authorization:'Bearer '+uid},body:{...body,action}},res);return out;}
assert.equal((await call('user','design',{bg:'#000000',card:'#111111',accent:'#bbbbbb'})).status,403);
assert.equal((await call('designer','design',{bg:'#000000',card:'#111111',accent:'#bbbbbb'})).status,200);
assert.equal((await call('designer','bulk',{uids:['user'],amount:100,operation:'op'})).status,403);
assert.equal((await call('fin','promo',{code:'PROMO1234',amount:50,days:3})).status,200);
assert.equal((await call('user','redeem',{code:'PROMO1234'})).status,200);
assert.equal(state.users.user.bal,1050);
assert.equal((await call('user','redeem',{code:'PROMO1234'})).status,409);
assert.equal((await call('fin','bulk',{uids:['user','other'],amount:10,operation:'op1'})).status,200);
assert.equal(state.users.user.bal,1060);assert.equal(state.users.other.bal,1010);
assert.equal((await call('fin','bulk',{uids:['user','other'],amount:10,operation:'op1'})).value.count,0);
assert.equal((await call('fin','vip',{days:30,bal:25,active:true})).status,200);
assert.equal((await call('user','buyVip')).status,200);
assert.equal(state.users.user.bal,1035);assert(state.users.user.perks.vip>Date.now());
assert.equal((await call('root','role',{uid:'other',role:'moderator'})).status,200);
assert.equal((await call('other','notify',{title:'Test',message:'Hello'})).status,200);
assert.equal((await call('other','vip',{days:30,bal:25,active:true})).status,403);
assert.equal((await call('user','nearby',{enabled:true,city:'Bakı'})).status,200);
assert.equal((await call('user','nearby',{enabled:false})).status,200);
console.log('Game mount/restart, styles, permissions, promo, bulk, VIP, roles and consent tests passed.');
