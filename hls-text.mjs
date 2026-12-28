export function checkTextPlaylist(text, url) {
  const bad=()=>{throw Error('Açıq HLS film siyahısı tapılmadı.')};
  if(typeof text!=='string'||text.length>1048576)bad();
  const lines=text.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(lines.shift()!=='#EXTM3U')bad();
  let master=false, duration=false, end=false, paths=0;
  function checkPath(path){
    if(!path||/[\\#\s]/.test(path)||path.includes('?'))bad();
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
  if([401,403].includes(r.status))throw Error('Mənbə girişi rədd etdi (HTTP '+r.status+').');
  if(!r.ok||!r.body)throw Error('Video açılmadı (HTTP '+r.status+').');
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
  text+=decoder.decode();
  checkTextPlaylist(text,url);
}

// Validate every child playlist before HLS.js can use its URLs.
export function textOptions(Hls,page){
  const origin=new URL(page).origin;
  class PublicLoader extends Hls.DefaultConfig.loader {
    load(context, config, callbacks){
      const u=new URL(context.url);
      const reject=()=>callbacks.onError({code:422,text:'Unsupported playlist'},context,null,this.stats);
      if(u.origin!==origin||u.search||u.hash||u.username||u.password||context.type==='key')return reject();
      super.load(context,config,{...callbacks,onSuccess:(res,...rest)=>{
        if(res.url!==u.href)return reject();
        if(typeof res.data==='string'){
          try{checkTextPlaylist(res.data,u.href);}catch{return reject();}
        }
        callbacks.onSuccess(res,...rest);
      }});
    }
  }
  return {loader:PublicLoader,emeEnabled:false};
}
