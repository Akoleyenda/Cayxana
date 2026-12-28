import {mountBeam} from './beam.mjs';
import {api,S,$,sheet,ic,esc,copy,at,update,now,mmss,fail} from './core.mjs';
import {source,snapshot} from './sync.mjs';

export function directVideo(value){
  try {
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.href.length>1024||
       !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(u.hostname)||
       /\.(localhost|local|internal)$/i.test(u.hostname)||!/[.](mp4|webm)$/i.test(u.pathname))return '';
    return u.origin+u.pathname;
  }catch{return '';}
}
export function movieUrl(c){
  return c?.mode==='file'?directVideo(c.page):source(c?.page);
}
export function webMode(c){
  if(c.mode==='live')return c.sender!==S.uid||!window.CayCast;
  return c.mode==='beam'||!window.CayCinema||c.mode==='file'||c.mode==='clock';
}
export function browse(create){
  const s=sheet(`<h2>Brauzer</h2><form class="filmform">
    <label class="find">${ic('globe')}<input type="url" inputmode="url" aria-label="Film linki" placeholder="Film linkini yapışdır" required maxlength="1024" autocomplete="off"></label>
    <p class="hint">${S.admin?'Ortaq brauzer aktivdirsə, film otaqda açılacaq.':'FilmMakinesi ayrıca vərəqdə açılır. Videonu hər kəs özü başladır.'}</p>
    <p class="hint">Avtomatik sinxron üçün açıq MP4 və ya WebM linki daxil et. Link otaqda paylaşılacaq.</p>
    <p role="alert" hidden></p><button class="btn wide">Davam et</button></form>`,{label:'Brauzer'});
  const input=s.body.querySelector('input');
  input.focus();
  let closed=false; s.sub(()=>{closed=true;});
  s.body.querySelector('form').onsubmit=async e=>{
    e.preventDefault();
    const value=input.value.trim(), file=directVideo(value);
    const page=file||source(value);
    if(!page||page==='demo'){
      const error=s.body.querySelector('[role=alert]');error.hidden=false;
      error.textContent='Dəstəklənən film səhifəsinin və ya açıq videonun tam HTTPS linkini yaz. Şəxsi açarlı linklər qəbul edilmir.';
      return;
    }
    const name=new URL(page).pathname.split('/').filter(Boolean).pop();
    const title='Kino · '+name.replace(/\.(mp4|webm)$/i,'').replace(/[-_]/g,' ').slice(0,96);
    let beam=false;
    if(!file && S.admin){
      const next=s.body.querySelector('button');
      if(next.disabled)return;
      next.disabled=true;
      try{beam=(await api('/api/hyperbeam',{action:'status'})).enabled;}
      catch{next.disabled=false;const err=s.body.querySelector('[role=alert]');err.hidden=false;err.textContent='Serveri yoxlamaq alınmadı.';return;}
      if(closed)return;
    }
    s.close();
    create({title,movie:{page,title,mode:file?'file':beam?'beam':'clock',dur:0,paused:true,pos:0,startAt:now()}});
  };
}

export function mountWeb(X){
  const box=$('#room'),slot=box.querySelector('.vid'),controls=box.querySelector('.nowline');
  const c=X.r.cinema,page=movieUrl(c),file=c.mode==='file',url=new URL(page);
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
  if(c.mode==='beam'){
    external.hidden=true;
    return mountBeam(X,slot,controls,box,external);
  }
  let video=null,blocked=false,error=false,opened=false;
  const publish=()=>{
    if(!video||!host()||!Number.isFinite(video.duration)||video.duration<=0||video.seeking)return;
    write({...snapshot({state:video.paused?'paused':'playing',time:video.currentTime},now()),dur:video.duration});
  };
  function follow(){
    const m=X.r.cinema;
    if(!video||!m||host()||video.readyState<1||video.seeking||!m.dur)return;
    const target=Math.min(time(m),video.duration);
    if(Math.abs(video.currentTime-target)>1.2)video.currentTime=target;
    if(m.paused||target>=video.duration){if(!video.paused)video.pause();}
    else if(video.paused&&!blocked){
      blocked=true;
      video.play().then(()=>{blocked=false;}).catch(()=>{});
    }
  }
  function draw(){
    const m=X.r.cinema;
    if(X.dead||!m)return;
    const left=m.paused?0:Math.ceil(((m.resumeAt||m.startAt)-now())/1000);
    title.textContent=left>0?'Başlayır · '+left:mmss(time(m))+(m.dur?' / '+mmss(m.dur):'');
    clock.hidden=file||!host();
    if(file){
      follow();
      status.textContent=error?'Video açılmadı. Linki yoxla.':!opened?'Videonu aç':blocked?'Videoda ▶ bas':host()?'Sən idarə edirsən':m.paused?'Otaqda dayandırılıb':'Otaqla sinxron';
    }else{
      clock.textContent=m.paused?(separate?'10 san say':'3 san say'):'Vaxtı saxla';
      status.textContent=left>0?'Sıfırda videonu başlat':m.paused?'Ortaq vaxt dayanıb · Pleyer əl ilə':'Ortaq vaxt · Pleyer əl ilə';
      if(separate && left>0)status.textContent='Başlama vaxtı · '+new Date(m.resumeAt||m.startAt).toTimeString().slice(0,8);
    }
  }
  clock.onclick=()=>{
    const m=X.r.cinema;
    if(!host()||file||!m)return;
    const pos=time(m);
    const resumeAt=now()+(m.paused?(separate?10000:3000):0);
    write({paused:!m.paused,pos,resumeAt,startAt:resumeAt-pos*1000});
  };
  function open(){
    if(opened)return;
    opened=true;
    slot.innerHTML='';
    if(file){
      video=document.createElement('video');
      video.controls=true;video.playsInline=true;video.preload='metadata';
      for(const event of ['loadedmetadata','playing','pause','seeked','ended'])video.addEventListener(event,publish);
      video.onloadedmetadata=follow;
      video.onplay=()=>{blocked=false;};
      video.onerror=()=>{error=true;draw();};
      video.src=page;slot.append(video);
      if(host()||!X.r.cinema.paused)video.play().catch(()=>{blocked=true;});
    }else{
      const frame=document.createElement('iframe');
      frame.title=c.title;frame.referrerPolicy='no-referrer';
      frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
      frame.allow='fullscreen; picture-in-picture';frame.allowFullscreen=true;
      frame.src=page;slot.append(frame);
    }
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
    slot.innerHTML=`<div class="filmopen"><b>${esc(url.hostname)}</b><button class="btn sm">${ic('play')} ${file?'Videonu aç':'Filmi otaqda aç'}</button></div>`;
    slot.querySelector('button').onclick=open;
    const link=document.createElement('button');link.className='filmlink';
    link.textContent=file?'Videonu ayrıca aç':'Səhifə açılmır? Ayrıca vərəqdə aç ↗';
    link.onclick=openPage;
    box.querySelector('.nowrap').append(link);
    if(!file&&host()&&c.mode==='clock')open();
  }
  draw();
  const timer=setInterval(draw,450);
  return ()=>{
    clearInterval(timer);
    if(video){video.pause();video.removeAttribute('src');video.load();}
    slot.innerHTML='';box.classList.remove('film','webfilm','filmwide','externalfilm');
  };
}
