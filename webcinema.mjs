import {readTextPlaylist} from './hls-text.mjs';
import {$,sheet,ic,now} from './core.mjs';
import {mountPlayer} from './filmplayer.mjs';
export function directVideo(value){
  try {
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.href.length>1024||
       !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname)||
       /\.(localhost|local|internal)$/i.test(u.hostname)||!/[.](mp4|webm|m3u8|txt)$/i.test(u.pathname))return '';
    return u.origin+u.pathname;
  }catch{return '';}
}
export function movieUrl(c){
  return c?.mode==='file'?directVideo(c.page):'';
}
export function browse(create){
  const s=sheet(`<h2>Video linki</h2><form class="filmform">
    <label class="find">${ic('globe')}<input type="url" inputmode="url" aria-label="Video linki" placeholder="Video linkini yapışdır" required maxlength="1024" autocomplete="off"></label>
    <p class="hint">MP4, WebM və ya HLS (.m3u8, .txt) film linki ilə otaqda birlikdə izlə. Yalnız açıq link paylaş.</p>
    <p role="alert" hidden></p><button type="submit" class="btn wide">Davam et</button>
    </form>`,{label:'Video linki'});
  const input=s.body.querySelector('input'),next=s.body.querySelector('[type=submit]');
  const err=s.body.querySelector('[role=alert]');
  const warn=message=>{next.disabled=false;err.hidden=false;err.textContent=message;};
  let closed=false;
  let stop;
  s.sub(()=>{closed=true;stop?.abort();});
  function start(page,title,mode){
    if(closed)return;
    s.close();
    create({title,movie:{page,title,mode,dur:0,paused:true,pos:0,startAt:now()}});
  }
  s.body.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    if(next.disabled)return;
    const page=directVideo(input.value.trim());
    if(!page)return warn('Birbaşa, açıq HTTPS video linki yaz. Şəxsi açarlı linklər qəbul edilmir.');
    const name=new URL(page).pathname.split('/').filter(Boolean).pop();
    const title='Kino · '+name.replace(/\.(mp4|webm|m3u8|txt)$/i,'').replace(/[-_]/g,' ').slice(0,96);
    if(/\.txt$/i.test(page)){
      next.disabled=true;
      err.hidden=false;err.textContent='HLS siyahısı yoxlanır…';
      stop=new AbortController();
      const timer=setTimeout(()=>stop.abort(),10000);
      try{await readTextPlaylist(page,stop.signal);}
      catch(e){return warn(e.name==='Error'?e.message:'Siyahı açılmadı. Açıq HLS linki seç.');}
      finally{clearTimeout(timer);}
    }
    start(page,title,'file');
  };
}

export function mountWeb(X){
  const box=$('#room'),slot=box.querySelector('.vid'),controls=box.querySelector('.nowline');
  const page=movieUrl(X.r.cinema);
  box.classList.add('film','webfilm');
  slot.innerHTML='';
  const expand=box.querySelector('.rhead [data-r="queue"]'),external=box.querySelector('.rhead [data-r="song"]');
  expand.removeAttribute('data-r');external.removeAttribute('data-r');
  expand.textContent='⛶';expand.setAttribute('aria-label','Görüntünü böyüt və ya kiçilt');
  expand.onclick=()=>box.classList.toggle('filmwide');
  external.hidden=true;
  return mountPlayer(X,slot,controls,box,page);
}
