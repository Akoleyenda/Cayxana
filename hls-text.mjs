// Personal addresses are supplied locally and must never be stored in room state.
export function personalSource(value){
  try{
    if(typeof value!=='string'||value.length>4096||/[\\\s]/.test(value))return '';
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.hash||u.port||
       u.origin===globalThis.location?.origin||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||
       /\.(localhost|local|lan|internal|home|arpa|onion)$/i.test(u.hostname)||
       !/\.(txt|m3u8)$/i.test(u.pathname))return '';
    return u.href;
  }catch{return '';}
}

export function checkTextPlaylist(text, url, personal=false) {
  const bad=()=>{throw Error('Açıq HLS film siyahısı tapılmadı.')};
  if(typeof text!=='string'||text.length>1048576)bad();
  const lines=text.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(lines.shift()!=='#EXTM3U')bad();
  let master=false, duration=false, end=false, paths=0;
  function checkPath(path){
    if(!path||/[\\#\s]/.test(path)||(!personal&&path.includes('?')))bad();
    const u=new URL(path,url);
    if(u.origin!==new URL(url).origin||u.username||u.password)bad();
  }
  for(const line of lines){
    if(!line.startsWith('#')){checkPath(line);paths++;continue;}
    if(/^#EXT-X-(KEY|SESSION|DEFINE|CONTENT-STEERING|I-FRAME|PART|PRELOAD|RENDITION|SKIP)/i.test(line))bad();
    if(/URI\s*=/i.test(line)){
      const match=line.match(/\bURI="([^"]+)"/);
      if(!match||!/^#EXT-X-(MAP|MEDIA):/.test(line)||(line.match(/URI\s*=/ig)||[]).length!==1)bad();
      checkPath(match[1]);
    }
    if(line.startsWith('#EXT-X-STREAM-INF:'))master=true;
    if(line.startsWith('#EXTINF:')&&parseFloat(line.slice(8))>0)duration=true;
    if(line==='#EXT-X-ENDLIST')end=true;
  }
  if(!paths||!(master&&!duration||!master&&duration&&end))bad();
}

export async function readTextPlaylist(url,signal){
  const r=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal});
  if(!r.ok||!r.body)throw Error('Siyahı açılmadı (HTTP '+r.status+').');
  const reader=r.body.getReader(),decoder=new TextDecoder();
  let bytes=0,text='';
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>1048576)throw Error('Siyahı çox böyükdür.');
      text+=decoder.decode(value,{stream:true});
    }
  }finally{await reader.cancel().catch(()=>{});}
  checkTextPlaylist(text+decoder.decode(),url);
}

// Validate every child playlist before HLS.js can use its URLs.
export function textOptions(Hls,page,personal=false){
  const origin=new URL(page).origin;
  class PublicLoader extends Hls.DefaultConfig.loader {
    load(context, config, callbacks){
      const u=new URL(context.url);
      const reject=()=>callbacks.onError({code:403,text:'Unsupported playlist'},context,null,this.stats);
      if(u.origin!==origin||(!personal&&u.search)||u.hash||u.username||u.password||context.type==='key')return reject();
      super.load(context,config,{...callbacks,onSuccess:(res,...rest)=>{
        if(res.url!==u.href)return reject();
        if(typeof res.data==='string'){
          try{checkTextPlaylist(res.data,u.href,personal);}catch{return reject();}
        }
        callbacks.onSuccess(res,...rest);
      }});
    }
  }
  return {loader:PublicLoader,emeEnabled:false};
}
