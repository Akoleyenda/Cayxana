import {textOptions,personalSource,detectMedia} from './hls-text.mjs';
import {S,api,at,onValue,update,now,mmss,ic,toast} from './core.mjs';
import {position} from './sync.mjs';
import {controller} from './film-role.mjs';

// Each participant fetches the movie locally. Only explicit playback commands
// change the room clock. Browser pauses, buffering and teardown stay local.
export function mountPlayer(X,slot,controls,box,page){
  const movie=()=>X.r.cinema;
  const personal=page==='personal';
  let localURL='',entry,probe;
  const textHls=personal||/\.txt$/i.test(page),isHls=textHls||/\.m3u8$/i.test(page);
  const host=()=>X.r.owner===S.uid;
  const canDrive=()=>online&&controller(X.r)===S.uid;
  const valid=()=>!dead&&!X.dead&&movie()?.mode==='file'&&movie().page===page;
  const target=()=>movie().dur?position(movie(),now()):0;
  const ended=()=>movie().dur>0&&target()>=movie().dur;
  let video,hls,timeout,dead=false,online=false,ready=false,loading=false;
  let started=false,playing=false,blocked=false,problem='',busy=false,dragging=false;
  slot.innerHTML='<div class="filmopen direct-open"><b></b><small></small><button class="btn sm"></button></div>';
  const panel=slot.querySelector('.filmopen'),open=panel.querySelector('button');
  panel.querySelector('b').textContent=movie().title;
  const info=panel.querySelector('small');
  if(personal){
    entry=document.createElement('input');
    entry.type='url';entry.autocomplete='off';entry.spellcheck=false;entry.maxLength=4096;
    entry.placeholder='Şəxsi video linkini yapışdır';
    entry.setAttribute('aria-label',entry.placeholder);
    entry.style.cssText='width:min(90%,340px);padding:9px;border-radius:10px;background:#231821;color:white;font-size:16px';
    entry.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();open.click();}};
    panel.insertBefore(entry,open);
  }
  controls.innerHTML=`<div class="nt" data-r="max"><strong></strong><small></small></div>
    <button class="ib" data-back aria-label="10 saniyə geri">−10</button>
    <button class="ib" data-toggle></button>
    <button class="ib" data-ahead aria-label="10 saniyə irəli">+10</button>
    <button class="ib" data-volume>${ic('sound')}</button>
    <button class="ib onlymin" data-r="exit" aria-label="Otaqdan çıx">×</button>`;
  const find=q=>controls.querySelector(q);
  const title=find('strong'),note=find('small'),back=find('[data-back]'),toggle=find('[data-toggle]'),
    ahead=find('[data-ahead]'),volume=find('[data-volume]');
  const slider=document.createElement('input');
  slider.type='range';slider.className='filmseek';slider.min=0;slider.step=0.1;
  slider.setAttribute('aria-label','Filmin vaxtı');
  controls.before(slider);
  const off=onValue(at('.info/connected'),s=>{online=s.val()===true;draw();});

  function draw(){
    if(!valid())return;
    const m=movie(),drive=canDrive(),paused=m.paused||ended();
    const showing=ready&&!problem;
    const duration=m.dur||(showing?video.duration:0);
    const playLabel=paused?'Başlat':'Dayandır';
    title.textContent=duration?mmss(dragging?slider.value:target())+' / '+mmss(duration):m.title;
    panel.hidden=showing&&!blocked;
    open.disabled=loading;
    open.textContent=problem?'Yenidən yoxla':loading?'Yüklənir…':blocked?'Videonu başlat':
      drive&&paused&&(!m.dur||host())?'Filmi başlat':'İzləməyə qoşul';
    if(personal){
      entry.hidden=loading||ready;
      if(!loading&&!ready)open.textContent=problem?'Yeni linki yoxla':'Linki aç';
      info.textContent=problem||(loading?'Yoxlanır…':blocked?'Davam etmək üçün toxun':'Link yalnız bu cihazda istifadə olunur.');
    }else info.textContent=problem||(blocked?'Davam etmək üçün toxun':new URL(page).hostname);
    note.textContent=problem?'Mənbəni yoxla':!online?'Bağlantı kəsildi':!showing?'Ekran paylaşılmır':
      blocked?'Videonu başlat':busy?'Vaxt yenilənir…':ended()?'Film bitdi':
      drive?(host()?'Sən idarə edirsən':'Müvəqqəti sən idarə edirsən'):
      paused?'Otaqda dayandırılıb':video.readyState<3?'Video yüklənir…':'Otaqla sinxron';
    back.hidden=toggle.hidden=ahead.hidden=!showing||!drive;
    back.disabled=toggle.disabled=ahead.disabled=busy;
    volume.hidden=!showing;
    volume.classList.toggle('silent',!!video?.muted);
    volume.setAttribute('aria-label',video?.muted?'Səsi aç':'Səsi bağla');
    if(toggle.getAttribute('aria-label')!==playLabel){
      toggle.setAttribute('aria-label',playLabel);toggle.innerHTML=ic(paused?'play':'pause');
    }
    slider.hidden=!showing;
    slider.disabled=!drive||busy;
    if(!dragging){slider.max=duration||1;slider.value=target();}
  }
  function play(){
    if(playing||blocked||!video||!video.paused)return;
    const v=video;
    playing=true;
    v.play().catch(err=>{
      if(video===v&&valid()&&err.name!=='AbortError')blocked=true;
    }).finally(()=>{if(video===v){playing=false;draw();}});
  }
  function sync(){
    if(!valid())return;
    if(ready&&!problem&&!busy&&!document.hidden){
      const m=movie(),t=target();
      if(!video.seeking&&Math.abs(t-video.currentTime)>(personal && m.paused ? 0.12 : 1.2))video.currentTime=t;
      if(m.paused||ended()){
        if(!video.paused)video.pause();
        blocked=false;
      }else play();
    }
    draw();
  }
  async function command(pos,paused){
    if(!valid()||!ready||!canDrive()||busy)return;
    const m=movie(),dur=m.dur||video.duration,revision=m.revision||0;
    pos=Math.max(0,Math.min(dur,pos));
    if(pos>=dur)paused=true;
    if(Math.abs(video.currentTime-pos)>.25)video.currentTime=pos;
    blocked=false;
    if(paused)video.pause();else play();
    busy=true;
    draw();
    try{
      if(host()){
        await update(at('rooms/'+X.rid+'/cinema'),{pos,paused,dur,revision:revision+1,startAt:Math.round(now()-pos*1000)});
      }else{
        await api('/api/film-control',{rid:X.rid,owner:X.r.owner,pos,paused,dur,revision});
      }
    }catch{if(valid())toast('Vaxtı dəyişmək alınmadı. Yenidən yoxla.');}
    finally{busy=false;sync();}
  }
  function release(){
    clearTimeout(timeout);
    probe?.abort();probe=null;
    const old=video;
    video=null;ready=loading=playing=blocked=false;
    hls?.destroy();hls=null;
    if(old){old.pause();old.removeAttribute('src');old.load();old.remove();}
  }
  function problemAt(v,message){
    if(!valid()||video!==v)return;
    release();localURL='';problem=message;draw();
  }
  async function load(){
    if(!valid()||loading)return;
    release();
    problem='';loading=true;
    const v=video=document.createElement('video');
    v.playsInline=true;v.preload='auto';v.disablePictureInPicture=true;
    slot.prepend(v);
    const start=canDrive()&&movie().paused&&!started&&(!movie().dur||host());
    const fail=()=>problemAt(v,personal?'Açılmadı. Linkin müddətini və saytın giriş icazəsini yoxla.':isHls?'HLS açılmadı. Mənbə başqa saytdan izləməyə icazə verməlidir.':'Video açılmadı. Linki və formatı yoxla.');
    timeout=setTimeout(()=>problemAt(v,'Video yüklənmədi. Bağlantını yoxla.'),25000);
    v.onerror=fail;
    v.onloadedmetadata=()=>{
      if(!valid()||v!==video||ready)return;
      if(!Number.isFinite(v.duration)||v.duration<=0||v.duration>86400)
        return problemAt(v,'Yalnız müddəti məlum olan videolar dəstəklənir.');
      if(movie().dur&&Math.abs(v.duration-movie().dur)>1)
        return problemAt(v,'Bu video otaqdakı filmlə uyğun gəlmir.');
      clearTimeout(timeout);ready=true;loading=false;started=true;
      if(target()>0&&!ended())v.currentTime=target();
      if(start&&canDrive()&&movie().paused)command(v.currentTime,false);
      else sync();
    };
    draw();
    try{
      const media=personal?localURL:page;
      let detected;
      if(personal){
        probe=new AbortController();
        try{detected=await detectMedia(media,probe.signal);}
        catch(e){
          return problemAt(v,e.name==='Error'?e.message:'Linkə qoşulmaq alınmadı. Mənbənin icazəsini və bağlantını yoxla.');
        }
        if(!valid()||v!==video)return;
      }
      if(personal?detected.kind!=='HLS':(!isHls||!textHls&&v.canPlayType('application/vnd.apple.mpegurl'))){
        if(personal)v.crossOrigin='anonymous';
        v.src=media;
        if(start||!movie().paused)play();
      }else{
        const {default:Hls}=await import('https://cdn.jsdelivr.net/npm/hls.js@1.6.18/dist/hls.mjs');
        if(!valid()||v!==video)return;
        if(!Hls.isSupported())return problemAt(v,'Bu brauzerdə HLS siyahısı dəstəklənmir.');
        hls=new Hls({maxBufferLength:25,...(textHls?textOptions(Hls,media,personal,detected?.text):{})});
        hls.on(Hls.Events.ERROR,(_,e)=>{if(!e.fatal)return;
          if(personal&&e.response?.code===422)return problemAt(v,'Bu yayımın siyahısı dəstəklənmir.');
          if(personal&&[401,403].includes(e.response?.code))return problemAt(v,'Mənbə girişi rədd etdi. Öz etibarlı linkini daxil et.');
          fail();});
        hls.on(Hls.Events.LEVEL_LOADED,(_,e)=>{
          if(e.details.live)problemAt(v,'Canlı yayım əvəzinə film linki seç.');
        });
        hls.loadSource(media);hls.attachMedia(v);
      }
    }catch{fail();}
  }
  open.onclick=()=>{
    if(personal&&!ready&&!loading){
      localURL=personalSource(entry.value.trim());
      if(!localURL){problem='Birbaşa HTTPS video linki daxil et.';draw();return;}
      entry.value='';
    }
    if(!ready)return load();
    blocked=false;play();draw();
  };
  volume.onclick=()=>{if(video){video.muted=!video.muted;draw();}};
  toggle.onclick=()=>command(ended()?0:target(),!movie().paused&&!ended());
  back.onclick=()=>command(target()-10,movie().paused);
  ahead.onclick=()=>command(target()+10,movie().paused);
  slider.oninput=()=>{dragging=true;draw();};
  slider.onchange=()=>{dragging=false;command(Number(slider.value),movie().paused);};
  slider.onpointercancel=slider.onblur=()=>{dragging=false;};
  document.addEventListener('visibilitychange',sync);
  const timer=setInterval(sync,500);
  draw();
  return ()=>{
    dead=true;localURL='';if(entry)entry.value='';off();clearInterval(timer);document.removeEventListener('visibilitychange',sync);
    release();slider.remove();slot.replaceChildren();box.classList.remove('film','webfilm','filmwide');
  };
}
