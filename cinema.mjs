import {publishMovie,watchMovie} from './live.mjs';
import {browse,webMode,mountWeb} from './webcinema.mjs';
import {S,$,sheet,ic,esc,toast,at,update,now,mmss,fail} from './core.mjs';
import {reconcile,source,snapshot} from './sync.mjs';
const send=(type,extra={})=>window.CayCinema?.postMessage(JSON.stringify({type,...extra}));
let select=null, active=null;
export function choose(yt,create){
  const s=sheet(`<h2>Yeni otaq</h2><div class="card list"><button class="li" data-source="yt">${ic('play')}<span><b>YouTube</b><small>Mahnı və video seç</small></span></button><button class="li" data-source="film">${ic('globe')}<span><b>Brauzer</b><small>Linklə izlə · Ekran paylaşmadan</small></span></button>
    ${window.CayCinema?'<button class="li" data-source="phone">'+ic('play')+'<span><b>Telefon brauzeri</b><small>Əvvəlki rejim · Telefondan yayım</small></span></button>':''}</div>`,{label:'Yeni otaq'});
  s.body.onclick=e=>{
    const key=e.target.closest('[data-source]')?.dataset.source;
    if(!key)return;
    if(key==='yt'){s.close();yt();return;}
    if(active)return toast('Əvvəl hazırkı kino otağından çıx');
    if(key==='film'||!window.CayCinema){s.close();return browse(create);}
    s.close();select=create;send('browse');
  };
}
window.cxSample=s=>{
  if(s.state==='cancel'){select=null;return;}
  if(select && s.state==='selected'){
    const create=select;select=null;
    const page=source(s.page);
    if(!page||!s.duration){send('close');return toast('Bu film linki dəstəklənmir');}
    const title=page==='demo'?'Sınaq videosu':new URL(page).pathname.split('/').filter(Boolean).pop().replaceAll('-',' ');
    create({title:'Kino · '+title,movie:{...(window.CayCast?{mode:'live',sender:S.uid}:{}),page,dur:s.duration,title:'Kino · '+title,...snapshot({...s,state:'paused'},now())}});
    return;
  }
  active?.sample(s);
};
export function abandon(){if(!active)send('close');}
export function cinemaRoom(r){if(r?.cinema)r.now=r.cinema;return r;}
export function mountCinema(X){
  if(webMode(X.r.cinema)){active={sample:()=>{}};const stop=X.r.cinema.mode==='live'?watchMovie(X):mountWeb(X);return ()=>{active=null;stop();};}
  const page=source(X.r.cinema.page);
  const box=$('#room');box.classList.add('film');
  const controls=box.querySelector('.nowline');
  controls.innerHTML='<div class="nt" data-r="max"><strong id="rt"></strong><small id="rs"></small></div><button class="ib" data-mv="-10">−10</button><button class="ib" data-mv="toggle"></button><button class="ib" data-mv="10">+10</button><button class="ib" data-mv="sync" aria-label="Yenidən uyğunlaşdır">↻</button><button class="ib onlymin" data-r="exit">×</button>';
  const stopLive=X.r.cinema.mode==='live'?publishMovie(X,controls):null;
  const buttons=controls.querySelectorAll('[data-mv]');
  let current=null,waiting=0,lastCommand=0,writing=false,lastRole=null;
  const host=()=>X.r.owner===S.uid;
  const draw=hint=>{
    const c=X.r.cinema;
    if(!c||X.dead)return;
    $('#rt').textContent=mmss(current?.time||0)+' / '+mmss(c.dur);
    $('#rs').textContent=hint;
    buttons.forEach(b=>{b.hidden=b.dataset.mv==='sync'?host():!host();if(b.dataset.mv==='toggle')b.innerHTML=ic(current?.state==='playing'?'pause':'play');});
  };
  const act=cmd=>{waiting=Date.now()+1100;send('control',cmd);};
  controls.addEventListener('click',e=>{
    const action=e.target.closest('[data-mv]')?.dataset.mv;
    if(!action)return;
    if(!host()){waiting=0;lastCommand=0;send('expand');return;}
    if(!current)return toast('Əvvəl videonu başlat');
    if(action==='toggle')act({toggle:true});
    else act({at:Math.max(0,Math.min(current.duration,current.time+Number(action))),paused:current.state!=='playing'});
  });
  let startOwner=X.r.owner===S.uid && now()-X.r.created<10000;
  const sample=s=>{
    if(X.dead||!X.r.cinema||s.rid!==X.rid)return;
    if(!s.duration){draw(s.state==='protected'?'Qorunan video':s.state==='error'?'Pleyer xətası':'Saytda Play bas');return;}
    current=s;
    const c=X.r.cinema,t=Date.now();
    if(lastRole!==host()){lastRole=host();send('role',{host:host()});}
    if(startOwner&&s.state==='paused'&&Math.abs(s.duration-c.dur)<=2){
      startOwner=false;act({at:c.pos,paused:false});return;
    }
    if(s.state==='playing')startOwner=false;
    if(t<waiting){draw('Gözlə…');return;}
    const a=reconcile(c,s,now(),host());
    draw(a.hint);
    if(a.write&&!writing){
      writing=true;
      update(at('rooms/'+X.rid+'/cinema'),a.write).catch(fail).finally(()=>{writing=false;});
    }
    if(a.command&&t-lastCommand>1100){lastCommand=t;act(a.command);}
  };
  active={sample};draw('Saytda Play bas');
  send('join',{page,rid:X.rid,host:host(),dur:X.r.cinema.dur});
  return ()=>{stopLive?.();active=null;send('close');box.classList.remove('film');};
}
