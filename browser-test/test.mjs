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
