import {browse,mountWeb} from './webcinema.mjs';
import {sheet,ic,toast} from './core.mjs';

let active=false;
export function choose(yt,create){
  const s=sheet(`<h2>Yeni otaq</h2><div class="card list">
    <button class="li" data-source="yt">${ic('play')}<span><b>YouTube</b><small>Mahnı və video seç</small></span></button>
    <button class="li" data-source="film">${ic('globe')}<span><b>Video linki</b><small>Birbaşa linklə birlikdə izlə</small></span></button>
  </div>`,{label:'Yeni otaq'});
  s.body.onclick=e=>{
    const key=e.target.closest('[data-source]')?.dataset.source;
    if(key==='yt'){s.close();return yt();}
    if(key!=='film')return;
    if(active)return toast('Əvvəl hazırkı kino otağından çıx');
    s.close();
    browse(create);
  };
}
export function cinemaRoom(r){if(r?.cinema)r.now=r.cinema;return r;}
export function mountCinema(X){
  const stop=mountWeb(X);
  active=true;
  return ()=>{active=false;stop();};
}
