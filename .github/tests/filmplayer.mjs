import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const read=p=>readFileSync(p,'utf8');
const {controller}=await import(pathToFileURL(process.cwd()+'/film-role.mjs'));
const {position}=await import(pathToFileURL(process.cwd()+'/sync.mjs'));
const {source}=await import(pathToFileURL(process.cwd()+'/sync.mjs'));
const extract=p=>read(p).replace(/^import .*$/gm,'').replaceAll('export function','function');
const {directVideo,movieUrl}=new Function('source','S','window',extract('webcinema.mjs')+';return {directVideo,movieUrl}')(source,{uid:'a'},{CayCast:true,CayCinema:true});
const page='https://cayxana-beta.vercel.app/kino-sinaq.mp4';
for(const url of [page,'https://example.org/movie.m3u8','https://example.org/a.WebM'])assert.equal(directVideo(url),url);
for(const url of ['http://example.org/a.mp4','https://name:sec@example.org/a.m3u8','https://example.org/movie.mp4?key=secret','https://example.org/movie.html','https://localhost/a.mp4','https://192.168.2.2/a.mp4','https://filmmakinesi.to/film/eternal-return-2025/'])assert(!directVideo(url));
assert.equal(movieUrl({mode:'file',page}),page);for(const mode of ['beam','live','clock'])assert.equal(movieUrl({mode,page}),'');assert.equal(movieUrl({mode:'file',page:'personal'}),'');
console.log('PASS direct links, rejected private links, app routing')
let t=100000000,updates=0,commands=0;
const r={owner:'a',members:{a:{t:1},c:{t:3},b:{t:2}},cinema:{page,title:'test',mode:'file',paused:true,pos:0,dur:0,startAt:t}};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
class El{
 constructor(){this.children=new Map();this.classList={toggle(){},remove(){}};this.paused=true;this.readyState=4;this.duration=120;this.currentTime=0}
 querySelector(q){if(!this.children.has(q))this.children.set(q,new El);return this.children.get(q)}
 setAttribute(k,v){this[k]=v} getAttribute(k){return this[k]} removeAttribute(k){delete this[k]}
 before(el){this.slider=el} prepend(v){this.video=v} load(){} remove(){} replaceChildren(){}
 async play(){if(this.block)throw Error('autoplay');this.paused=false} pause(){this.paused=true}
 canPlayType(){return 'probably'}
}
const mk=uid=>{
 const box=new El,slot=new El,line=new El,X={r,rid:'demo'};
 let sync,online;const document={createElement:()=>new El,addEventListener(){},removeEventListener(){}};
 const player=new Function('S','api','at','onValue','update','now','mmss','ic','toast','controller','position','document','setInterval','clearInterval',extract('filmplayer.mjs')+';return mountPlayer')({uid},
 async(path,o)=>{assert.equal(path,'/api/film-control');commands++;Object.assign(r.cinema,{pos:o.pos,startAt:t-o.pos*1000,paused:o.paused,dur:o.dur,revision:o.revision+1})},
 x=>x,(x,f)=>{online=v=>f({val:()=>v});online(true);return ()=>{}},
 async(path,p)=>{assert.equal(uid,'a');updates++;Object.assign(r.cinema,p)},()=>t,String,x=>x,console.log,controller,position,document,fn=>{sync=fn},()=>{});
 const close=player(X,slot,line,box,r.cinema.page),button=slot.querySelector('.filmopen').querySelector('button');
 return {slot,line,sync,online,close,button,get v(){return slot.video},open(){button.onclick();slot.video.onloadedmetadata()},click(k){return line.querySelector('[data-'+k+']').onclick()}}
};
let a=mk('a');a.open();await tick();assert.equal(updates,1);assert(!r.cinema.paused);
t+=22000;let b=mk('b');b.open();await tick();assert.equal(b.v.currentTime,22);assert(!b.v.paused);
await a.click('toggle');b.sync();assert(b.v.paused);
await a.click('ahead');b.sync();assert.equal(b.v.currentTime,32);
await a.click('toggle');b.sync();await tick();assert(!b.v.paused);
console.log('PASS late join at 22s, pause, skip 10, resume');
a.online(false);a.v.pause();delete r.members.a;t+=24000;b.sync();assert.equal(b.v.currentTime,56);assert(!b.v.paused);assert.equal(controller(r),'b');
await b.click('toggle');assert.equal(commands,1);assert.equal(updates,4);r.members.a={t:4};a.online(true);a.sync();assert.equal(controller(r),'a');assert(a.v.paused);assert.equal(a.v.currentTime,56);
await b.click('toggle');assert.equal(commands,1);a.close();b.close();assert.equal(updates,4);
console.log('PASS loss of connection, delegated control, reconnect and cleanup');
r.cinema.page='https://example.org/test.m3u8'; r.cinema.paused=false;
let c=mk('c');c.button.onclick();assert.equal(c.v.src,r.cinema.page);c.v.duration=Infinity;c.v.onloadedmetadata();assert.match(c.button.textContent,/Yenidən/);c.close();
console.log('PASS native HLS routing and live playlist rejection');
r.cinema.page=page;
const d=mk('c');
d.button.onclick();
d.v.pause();await tick();d.v.block=true;
d.v.onloadedmetadata();
await tick();
assert.match(d.button.textContent,/Videonu başlat/);
d.v.block=false;
d.button.onclick();
await tick();
assert.equal(d.v.paused,false);
d.close();
console.log('PASS manual tap after autoplay rejection');
