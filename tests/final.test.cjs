const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {jobs,gifts,tickJobs,adminAction,makeJob,giftSpec,debit,credit}=require('../aurora-final.cjs');
const {handlePlaces,safeLink,placeItem}=require('../aurora-places.cjs');
const {requireRecent}=require('../aurora-security.cjs');
function fixture(){
 const tree={users:{alice:{nick:'Alice',bal:9000,azn:500},bob:{nick:'Bob',bal:200,azn:0},admin:{nick:'Admin',bal:0},carl:{nick:'Carl'}},rooms:{radio:{owner:'alice',radio:true}},settings:{},payreq:{bob:{pay:{status:'pending',amt:300,uid:'bob'}}}};
 const read=p=>p.split('/').filter(Boolean).reduce((o,k)=>o?.[k],tree)??null;
 const put=(p,v)=>{const ks=p.split('/').filter(Boolean);let n=tree;const k=ks.pop();for(const x of ks)n=n[x]??={};if(v===null)delete n[k];else if(v?.['.sv']?.increment)n[k]=(Number(n[k])||0)+v['.sv'].increment;else n[k]=structuredClone(v)};
 const snap=(p,value=read(p))=>({val:()=>structuredClone(value),exists:()=>value!==null});
 let seq=0;const ref=(p='',opts={})=>({get:async()=>{let v=read(p);if(v&&opts.order){let list=Object.entries(v).sort((a,b)=>(a[1]?.[opts.order]??0)>(b[1]?.[opts.order]??0)?1:-1);if(opts.end!=null)list=list.filter(([,x])=>x[opts.order]<=opts.end);if(opts.eq!=null)list=list.filter(([,x])=>x[opts.order]===opts.eq);if(opts.first)list=list.slice(0,opts.first);if(opts.last)list=list.slice(-opts.last);v=Object.fromEntries(list)}return snap(p,v)},orderByChild:k=>ref(p,{...opts,order:k}),endAt:end=>ref(p,{...opts,end}),equalTo:eq=>ref(p,{...opts,eq}),limitToFirst:first=>ref(p,{...opts,first}),limitToLast:last=>ref(p,{...opts,last}),set:async v=>put(p,v),remove:async()=>put(p,null),update:async x=>{for(const [k,v] of Object.entries(x))put(p?p+'/'+k:k,v)},push:async v=>{const id='p'+ ++seq;if(v)put(p+'/'+id,v);return{key:id}},transaction:async fn=>{const v=fn(structuredClone(read(p)));if(v===undefined)return {committed:false,snapshot:snap(p)};put(p,v);return {committed:true,snapshot:snap(p)}}});
 // Firebase push() is synchronous and returns a reference.
 const db={ref(p='',opts){const r=ref(p,opts);r.push=v=>{const id='p'+ ++seq;if(v)put(p+'/'+id,v);return{key:id}};return r}};
 const val=async p=>structuredClone(read(p));
 const call=(fn,uid,action,body,root=false)=>fn({action,body,db,uid,user:read('users/'+uid),root,val});
 return {db,read,put,val,call};
}
test('scheduled messages are server stored, once-only and recheck blocks',async()=>{
 const f=fixture(),id=randomUUID(),later=Date.now()+2000;
 await f.call(jobs,'alice','job:create',{operation:id,kind:'dm',target:'bob',text:'Salam',at:later});
 assert.equal(f.read('auroraJobs/queue/'+id+'/status'),'pending');
 await tickJobs(f.db,f.val,later+1000);
 assert.equal(f.read('dm/alice_bob/msgs/scheduled_'+id+'/text'),'Salam');
 assert.equal(f.read('inbox/bob/alice/unread'),1);
 await tickJobs(f.db,f.val,later+10000);
 assert.equal(f.read('inbox/bob/alice/unread'),1);
 const blocked=randomUUID();f.put('auroraJobs/queue/'+blocked,{uid:'alice',kind:'dm',target:'bob',text:'X',at:later,status:'pending'});
 f.put('ignore/bob/alice',true);await tickJobs(f.db,f.val,later+20000);
 assert.equal(f.read('auroraJobs/history/alice/'+blocked+'/status'),'blocked');assert.equal(f.read('dm/alice_bob/msgs/scheduled_'+blocked),null);
});
test('cancel ownership and reminder queue',async()=>{
 const f=fixture(),id=randomUUID(),at=Date.now()+5000;
 await f.call(jobs,'alice','job:create',{operation:id,kind:'reminder',text:'Çay',at});
 await assert.rejects(f.call(jobs,'bob','job:cancel',{id}),{status:409});
 await f.call(jobs,'alice','job:cancel',{id});assert.equal(f.read('auroraJobs/queue/'+id),null);
 await tickJobs(f.db,f.val,at+1000);assert.equal(f.read('auroraJobs/history/alice/'+id+'/status'),'cancelled');
});
test('gift code recipient binding, debit and credit once',async()=>{
 const f=fixture(),id=randomUUID(),body={operation:id,to:'bob',kind:'bal',amount:500,confirm:true};
 await f.call(gifts,'alice','gift:send',body);assert.equal(f.read('users/alice/bal'),8500);
 f.put('auroraRate/alice/giftSend',0);await f.call(gifts,'alice','gift:send',body);assert.equal(f.read('users/alice/bal'),8500);
 await assert.rejects(f.call(gifts,'carl','gift:claim',{code:id}),{status:404});
 await f.call(gifts,'bob','gift:claim',{code:id});assert.equal(f.read('users/bob/bal'),700);
 f.put('auroraRate/bob/giftClaim',0);await f.call(gifts,'bob','gift:claim',{code:id});assert.equal(f.read('users/bob/bal'),700);
 await assert.rejects(f.call(gifts,'alice','gift:send',{...body,amount:999}),{status:409});
});
test('VIP quote and balance integer guards',()=>{
 const id=randomUUID(),g=giftSpec({operation:id,to:'bob',kind:'vip',amount:500,days:30,currency:'azn',confirm:true},'alice',100,{enabled:true,days:30,azn:500});
 assert.equal(debit({azn:499},id,g),undefined);const d=debit({azn:500},id,g);assert.equal(d.azn,0);assert.equal(debit(d,id,g).azn,0);
 const c=credit({azn:0},id,g,1000);assert.equal(c.perks.vip,1000+30*86400000);assert.equal(credit(c,id,g,2000).perks.vip,c.perks.vip);
});
test('limited package stock and repeat purchase',async()=>{
 const f=fixture();await f.call(gifts,'admin','gift:bundleSave',{enabled:true,amount:300,days:30,stock:1,currency:'bal',confirm:true},true);
 const b=f.read('auroraBundles/current'),op=randomUUID(),args={edition:b.id,operation:op,amount:b.amount,currency:b.currency,days:b.days,confirm:true};
 await f.call(gifts,'alice','gift:bundleBuy',args);assert.equal(f.read('users/alice/bal'),8700);assert.equal(f.read('users/alice/premium/nick/value'),'mega');
 f.put('auroraRate/alice/bundleBuy',0);await f.call(gifts,'alice','gift:bundleBuy',args);assert.equal(f.read('users/alice/bal'),8700);
 await assert.rejects(f.call(gifts,'bob','gift:bundleBuy',{...args,operation:randomUUID()}),{status:409});
});
test('admin balance and m10 protected and idempotent',async()=>{
 const f=fixture(),op=randomUUID(),b={target:'bob',currency:'bal',delta:30,operation:op,confirm:true};
 await assert.rejects(f.call(adminAction,'alice','final:adjust',b),{status:403});
 await f.call(adminAction,'admin','final:adjust',b,true);await f.call(adminAction,'admin','final:adjust',b,true);assert.equal(f.read('users/bob/bal'),230);
 await f.call(adminAction,'admin','final:pay',{target:'bob',id:'pay',approve:true,confirm:true},true);
 await f.call(adminAction,'admin','final:pay',{target:'bob',id:'pay',approve:true,confirm:true},true);assert.equal(f.read('users/bob/azn'),300);
 assert.throws(()=>requireRecent({auth_time:1},'final:pay'),{status:428});
});
test('place metadata and safe media source',()=>{
 assert.equal(safeLink('javascript:alert(1)'),'');assert.equal(safeLink('http://example.org'),'');
 assert.throws(()=>placeItem('gallery',{title:'Foto',text:'A',photo:'x',rights:true},'alice',{nick:'Alice'},1));
 assert.throws(()=>placeItem('library',{title:'Kitab',text:'Mətn',rights:false},'alice',{nick:'Alice'},1));
 const row=placeItem('picnic',{title:'Plan',text:'Birlikdə',theme:'Oyun'},'alice',{nick:'Alice'},1);assert.equal(row.theme,'Oyun');
});
test('keyword virtual bot scenario',async()=>{const {botReply}=await import('../virtual-bots.mjs');assert.equal(botReply('Musiqi','virtual-1',0,'',[{keyword:'musiqi',reply:'Ssenari cavabı'}]),'Ssenari cavabı')});
