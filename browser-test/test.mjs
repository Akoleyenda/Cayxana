import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const probe=readFileSync('assets/probe.js','utf8');
const doc=(videos=[],frames=[])=>({querySelectorAll:type=>type==='video'?videos:frames});
const run=(document,action='status',protocol='https:')=>vm.runInNewContext(probe+'('+JSON.stringify(action)+')',{document,location:{protocol}});
const rect={width:360,height:196};
const v={clientWidth:360,clientHeight:196,paused:true,readyState:4,currentTime:3,duration:20,
 seekable:{length:1,end:()=>20},getBoundingClientRect:()=>rect,
 pause(){this.paused=true},play(){this.paused=false;return Promise.resolve()}};
assert.equal(run(doc()).state,'none');
assert.equal(run(doc([v]),'toggle','file:').state,'none');
const frame={getBoundingClientRect:()=>rect,contentDocument:null};
assert.equal(run(doc([],[frame])).state,'frame');
frame.contentDocument=doc([v]);
assert.equal(run(doc([],[frame])).state,'paused');
assert.equal(run(doc([v]),'toggle').state,'playing');
assert.equal(run(doc([v]),'forward').time,8);
assert.equal(run(doc([v]),'toggle').state,'paused');
v.currentTime=18;
assert.equal(run(doc([v]),'forward').time,20);
v.duration=Infinity;
assert.equal(run(doc([v])).seek,false);
v.error=true;
assert.equal(run(doc([v])).state,'error');
console.log('Playback checks passed');
assert.equal(run(doc([],[frame])).state,'error');
v.error=false; v.duration=20; v.currentTime=1;
assert.equal(run(doc([],[frame])).embedded,true);
const frames=readFileSync('assets/frames.js','utf8');
const hooks={},top={},child={};
const origin='https://trial.invalid';
let t;
const ctx={window:top,top,self:top,location:{protocol:'https:'},document:doc([],[{...frame,contentDocument:null}]),addEventListener:(k,f)=>hooks[k]=f};
vm.runInNewContext(frames+'('+probe+')',ctx);
top.postMessage=(data,url,ports)=>{assert.equal(url,origin);hooks.message({data,origin:'https://frame.invalid',ports,source:child})};
class Channel{
 constructor(){
 this.port1={postMessage:data=>this.port2.onmessage({data})};
 this.port2={postMessage:data=>this.port1.onmessage({data})};
 }
}
vm.runInNewContext(frames+'('+probe+')',{window:child,top,self:child,document:doc([v]),location:{protocol:'https:',ancestorOrigins:[origin]},MessageChannel:Channel,addEventListener(){},setInterval:f=>{t=f}});
t();
const read=top.__cxTrial2;
assert.equal(read('status').embedded,true);
read('forward');assert.equal(read('status').time,6);
read('toggle');assert.equal(read('status').state,'playing');
read('toggle');assert.equal(read('status').state,'paused');
v.mediaKeys={};t();assert.equal(read('status').state,'protected');
console.log('Frame controls passed');
