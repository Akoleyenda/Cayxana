import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkTextPlaylist} from '../../hls-text.mjs';
const url='https://video.example.org/public/master.txt';
const text=body=>'#EXTM3U\n'+body;
const master=text('#EXT-X-STREAM-INF:BANDWIDTH=600000\nstream.txt');
const vod=text('#EXTINF:4,\nfirst.ts\n#EXT-X-ENDLIST');
checkTextPlaylist(master,url);
checkTextPlaylist(vod,url);
for(const input of ['<html>denied</html>',text('ordinary text'),vod.replace('#EXT-X-ENDLIST',''),
  master.replace('stream.txt','//localhost/file'),master.replace('stream.txt','stream.txt?token=private'),
  text('#EXT-X-KEY:METHOD=AES-128,URI="key"\n'+vod),text('#EXT-X-SESSION-KEY:METHOD=SAMPLE-AES\n'+master)])
  assert.throws(()=>checkTextPlaylist(input,url));
const code=readFileSync('webcinema.mjs','utf8').replace(/^import .*$/gm,'').replaceAll('export function','function');
let created,checked=0;
const elements={};
const form={querySelector:q=>elements[q]??={}};
const {browse,directVideo}=new Function('sheet','ic','S','source','readTextPlaylist','now',code+';return {browse,directVideo}')(
 ()=>({body:form,sub(){},close(){}}),()=>'',{},()=>'',async()=>{checked++},Date.now);
assert.equal(directVideo(url),url);
browse(v=>created=v);
const submit=async value=>{elements.input.value=value;await elements.form.onsubmit({preventDefault(){}})};
await submit(url+'?s=private');
assert.equal(created,undefined);assert.equal(checked,0);
await submit(url);
assert.equal(checked,1);assert.equal(created.movie.page,url);assert.equal(created.movie.mode,'file');
console.log('PASS public TXT, rejected keys/private URLs, form and file routing');

let picker,yt=0,link=0;
const menu=readFileSync('cinema.mjs','utf8').replace(/^import .*$/gm,'').replaceAll('export function','function');
const choose=new Function('sheet','ic','browse',menu+';return choose')(
 html=>picker={html,body:{},close(){}},()=>'',()=>link++);
for(const key of ['yt','film','phone']){
 choose(()=>yt++,()=>{});
 assert.deepEqual([...picker.html.matchAll(/data-source="(.*?)"/g)].map(m=>m[1]),['yt','film']);
 picker.body.onclick({target:{closest:()=>({dataset:{source:key}})}});
}
assert.equal(yt,1);assert.equal(link,1);
assert.doesNotMatch(code,/data-sample|data-personal|hyperbeam|CayCinema/);
console.log('PASS only YouTube and direct links in room picker');
