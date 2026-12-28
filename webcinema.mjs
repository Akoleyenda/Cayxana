import {readTextPlaylist} from './hls-text.mjs';
import {mountBeam} from './beam.mjs';
import {api,S,$,sheet,ic,esc,copy,at,update,now,mmss,fail} from './core.mjs';
import {mountPlayer} from './filmplayer.mjs';
import {source} from './sync.mjs';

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
  if(c?.mode==='file'&&c.page==='personal')return 'personal';
  return c?.mode==='file'?directVideo(c.page):source(c?.page);
}
export function webMode(c){
  if(c.mode==='live')return c.sender!==S.uid||!window.CayCast;
  return c.mode==='beam'||!window.CayCinema||c.mode==='file'||c.mode==='clock';
}
export function browse(create){
  const s=sheet(`<h2>Brauzer</h2><form class="filmform">
    <label class="find">${ic('globe')}<input type="url" inputmode="url" aria-label="Video linki" placeholder="Video linkini yapışdır" required maxlength="4096" autocomplete="off"></label>
    <p class="hint">MP4, WebM və ya HLS (.m3u8, .txt) film linki ilə otaqda birlikdə izlə. Yalnız açıq link paylaş.</p>
    ${S.admin?'<p class="hint">FilmMakinesi və HDFilmCehennemi səhifələri ortaq brauzerdə sınaqdan keçirilir. Sayt girişi məhdudlaşdıra bilər.</p>':''}
    <p role="alert" hidden></p><button type="submit" class="btn wide">Davam et</button>
    <button type="button" class="btn wide ghost" data-personal>Şəxsi video otağı yarat</button>
    <p class="hint">Uzantısız, /m3u/ və /hls/ linkləri üçün şəxsi otaq seç. Hər kəs öz icazəli linkini otaqda daxil edir.</p>
    <button type="button" class="btn wide ghost" data-sample>Sınaq videosu · 2 dəq</button>
    </form>`,{label:'Brauzer'});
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
  s.body.querySelector('[data-personal]').onclick=()=>{
    input.value='';
    start('personal','Kino · Şəxsi video','file');
  };
  s.body.querySelector('[data-sample]').onclick=()=>start(new URL('/kino-sinaq.mp4',location.origin).href,'Kino · Sınaq videosu','file');
  s.body.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    if(next.disabled)return;
    const value=input.value.trim(),file=directVideo(value),page=file||source(value);
    if(!file&&!page&&/^https:\/\//i.test(value))
      return warn('“Şəxsi video otağı yarat” seç, sonra birbaşa linki otaqda daxil et.');
    if(!page||page==='demo')return warn('Açıq HTTPS video linki yaz. Şəxsi açarlı linklər qəbul edilmir.');
    const name=new URL(page).pathname.split('/').filter(Boolean).pop();
    const title='Kino · '+name.replace(/\.(mp4|webm|m3u8|txt)$/i,'').replace(/[-_]/g,' ').slice(0,96);
    if(file&&/\.txt$/i.test(file)){
      next.disabled=true;
      err.hidden=false;err.textContent='HLS siyahısı yoxlanır…';
      stop=new AbortController();
      const timer=setTimeout(()=>stop.abort(),10000);
      try{await readTextPlaylist(file,stop.signal);}
      catch(e){return warn(e.name==='Error'?e.message:'Siyahı açılmadı. Açıq HLS linki seç.');}
      finally{clearTimeout(timer);}
    }
    if(file)return start(page,title,'file');
    if(!S.admin)return warn('Bu, film səhifəsidir. Ortaq brauzeri yalnız admin sınaqdan keçirə bilər. Açıq video linki seç.');
    next.disabled=true;
    try{
      const info=await api('/api/hyperbeam',{action:'status'});
      if(!info.enabled)return warn('Ortaq brauzer bağlıdır. Birbaşa video linki seç.');
      start(page,title,'beam');
    }catch{warn('Ortaq brauzeri yoxlamaq alınmadı.');}
  };
}

export function mountWeb(X){
  const box=$('#room'),slot=box.querySelector('.vid'),controls=box.querySelector('.nowline');
  const c=X.r.cinema,page=movieUrl(c),file=c.mode==='file',url=file?null:new URL(page);
  // FilmMakinesi rejects embedded navigation. Open it only on a user tap.
  const separate=!file && /^(www\.)?filmmakinesi\.to$/.test(url.hostname);
  const host=()=>X.r.owner===S.uid;
  const time=m=>m.paused || m.resumeAt>now()?m.pos:Math.max(0,(now()-m.startAt)/1000);
  const write=patch=>{
    if(!X.dead&&host())update(at('rooms/'+X.rid+'/cinema'),patch).catch(fail);
  };
  box.classList.add('film','webfilm');
  slot.innerHTML='';
  controls.innerHTML=`<div class="nt" data-r="max"><strong id="rt"></strong><small id="rs"></small></div>
    <button class="btn sm" data-clock></button><button class="ib onlymin" data-r="exit" aria-label="Otaqdan çıx">×</button>`;
  const clock=controls.querySelector('[data-clock]'),status=$('#rs'),title=$('#rt');
  const expand=box.querySelector('.rhead [data-r="queue"]'),external=box.querySelector('.rhead [data-r="song"]');
  expand.removeAttribute('data-r');external.removeAttribute('data-r');
  expand.textContent='⛶';expand.setAttribute('aria-label','Görüntünü böyüt və ya kiçilt');
  expand.onclick=()=>box.classList.toggle('filmwide');
  external.innerHTML=ic('globe');external.setAttribute('aria-label','Ayrıca vərəqdə aç');
  const openPage=()=>window.open(page,'_blank','noopener,noreferrer');
  external.onclick=openPage;
  if(file){
    external.hidden=true;
    return mountPlayer(X,slot,controls,box,page);
  }
  if(c.mode==='beam'){
    external.hidden=true;
    return mountBeam(X,slot,controls,box,external);
  }
  let opened=false;
  function draw(){
    const m=X.r.cinema;
    if(X.dead||!m)return;
    const left=m.paused?0:Math.ceil(((m.resumeAt||m.startAt)-now())/1000);
    title.textContent=left>0?'Başlayır · '+left:mmss(time(m))+(m.dur?' / '+mmss(m.dur):'');
    clock.hidden=!host();
    clock.textContent=m.paused?(separate?'10 san say':'3 san say'):'Vaxtı saxla';
    status.textContent=left>0?'Sıfırda videonu başlat':m.paused?'Ortaq vaxt dayanıb · Pleyer əl ilə':'Ortaq vaxt · Pleyer əl ilə';
    if(separate && left>0)status.textContent='Başlama vaxtı · '+new Date(m.resumeAt||m.startAt).toTimeString().slice(0,8);
  }
  clock.onclick=()=>{
    const m=X.r.cinema;
    if(!host()||!m)return;
    const pos=time(m);
    const resumeAt=now()+(m.paused?(separate?10000:3000):0);
    write({paused:!m.paused,pos,resumeAt,startAt:resumeAt-pos*1000});
  };
  function open(){
    if(opened)return;
    opened=true;
    slot.innerHTML='';
    const frame=document.createElement('iframe');
    frame.title=c.title;frame.referrerPolicy='no-referrer';
    frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
    frame.allow='fullscreen; picture-in-picture';frame.allowFullscreen=true;
    frame.src=page;slot.append(frame);
    draw();
  }
  if(separate){
    expand.hidden=true;
    box.classList.add('externalfilm');
    slot.innerHTML=`<div class="filmopen">
      <b>${esc(c.title || 'FilmMakinesi')}</b>
      <small>FilmMakinesi ayrıca vərəqdə açılır. Filmi hər kəs özü başladır.</small>
      <a class="btn sm" href="${esc(page)}" target="_blank" rel="noopener noreferrer">${ic('play')} Filmi aç ↗</a>
      <button class="filmlink">Linki kopyala</button>
    </div>`;
    slot.querySelector('button').onclick=()=>copy(page);
  }else{
    slot.innerHTML=`<div class="filmopen"><b>${esc(url.hostname)}</b><button class="btn sm">${ic('play')} Filmi otaqda aç</button></div>`;
    slot.querySelector('button').onclick=open;
    const link=document.createElement('button');link.className='filmlink';
    link.textContent='Səhifə açılmır? Ayrıca vərəqdə aç ↗';
    link.onclick=openPage;
    box.querySelector('.nowrap').append(link);
    if(host()&&c.mode==='clock')open();
  }
  draw();
  const timer=setInterval(draw,450);
  return ()=>{
    clearInterval(timer);
    slot.innerHTML='';box.classList.remove('film','webfilm','filmwide','externalfilm');
  };
}
