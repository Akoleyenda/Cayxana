// The only shared data are the public page, clip length and host timeline.
export function source(url) {
  if(url==='demo')return url;
  try {
    const u=new URL(url);
    if(u.protocol!=='https:'||u.port||u.username||u.password||u.pathname.length>220)return '';
    const fm=/^(www\.)?filmmakinesi\.to$/.test(u.hostname)&&/^\/film\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname);
    const hd=/^(www\.)?hdfilmcehennemi\.is$/.test(u.hostname)&&/^\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname);
    return fm||hd?u.origin+u.pathname:'';
  }catch{return '';}
}
export const position=(movie,ms)=>Math.min(movie.dur,Math.max(0,movie.paused?movie.pos:(ms-movie.startAt)/1000));
export function snapshot(sample,ms){
  return {paused:sample.state!=='playing',pos:sample.time,startAt:Math.round(ms-1000*sample.time)};
}
export function reconcile(movie,s,ms,host){
  if(!s||!['paused','playing','ended','buffer'].includes(s.state))return {hint:'Videonu səhifədə başlat'};
  if(!s.duration||Math.abs(s.duration-movie.dur)>2)return {hint:'Müddət fərqlidir. Eyni pleyeri seç.'};
  const goal=position(movie,ms), drift=Math.abs(goal-s.time);
  if(host){
    const next=snapshot(s,ms);
    if(next.paused!==movie.paused||drift>1.35)return {write:next,hint:'Vaxt paylaşılır'};
    return {hint:'Sən idarə edirsən'};
  }
  if(s.state==='buffer')return {hint:'Video yüklənir…'};
  const paused=movie.paused||goal>=movie.dur;
  if(drift>1.35&&!s.seek)return {hint:'İrəli keçid gözlənilir'};
  if(drift>1.35||paused!==(s.state!=='playing'))return {command:{paused,at:goal},hint:'Vaxt uyğunlaşdırılır'};
  return {hint:'Sinxron'};
}
