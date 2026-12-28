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

const {personalSource}=await import('../../hls-text.mjs');
const local=url+'?s=local-only&e=12345';
assert.equal(personalSource(local),local);
for(const invalid of ['http://video.example.org/m.txt','https://user:pass@video.example.org/m.txt','https://127.0.0.1/m.txt','https://my.internal/m.m3u8','https://example.org/a.html'])assert.equal(personalSource(invalid),'');
checkTextPlaylist(master.replace('stream.txt','stream.txt?s=local-only'),local,true);
assert.throws(()=>checkTextPlaylist(master.replace('stream.txt','https://other.example.org/stream.txt?s=local-only'),local,true));
assert.throws(()=>checkTextPlaylist(text('#EXT-X-KEY:METHOD=AES-128,URI="k"\n'+vod),local,true));
elements.input.value=local;
elements['[data-personal]'].onclick();
assert.equal(elements.input.value,'');
assert.equal(created.movie.page,'personal');
assert(!JSON.stringify(created).includes('local-only'));
console.log('PASS private room payload and signed playlist isolation');

const {detectMedia}=await import('../../hls-text.mjs');
const opaque='https://media.example.org/m3u/sample==?s=local-only';
assert.equal(directVideo(opaque),'');
assert.equal(personalSource(opaque),opaque);
const original=globalThis.fetch;
let reply;
try{
  globalThis.fetch=async (address,options)=>{
    assert.equal(address,opaque);
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.cache,'no-store');
    return reply;
  };
  reply=new Response(master);
  assert.deepEqual(await detectMedia(opaque),{kind:'HLS',text:master});
  reply=new Response(null,{status:403});
  await assert.rejects(detectMedia(opaque),/403/);
  for(const invalid of ['<html>Film</html>','ftyp',text('#EXT-X-KEY:METHOD=AES-128,URI="k"\n'+vod),master.replace('stream.txt','//other.example.org/a'),'x'.repeat(1048577)]){
    reply=new Response(invalid);
    await assert.rejects(detectMedia(opaque));
  }
  for(const [kind,header] of [['MP4',[0,0,0,24,102,116,121,112]],['WebM',[26,69,223,163]]]){
    const bytes=new Uint8Array(16);
    bytes.set(header);
    let stopped=false;
    reply=new Response(new ReadableStream({
      start(c){c.enqueue(bytes.slice(0,3));c.enqueue(bytes.slice(3))},
      cancel(){stopped=true}
    }));
    assert.deepEqual(await detectMedia(opaque),{kind});
    assert(stopped);
  }
}finally{globalThis.fetch=original}
console.log('PASS extensionless media, private requests, bounded reads and source errors');
