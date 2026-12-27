// Runs as a browser content script. Only visible, ordinary HTML video controls.
// No native bridge, no access to media URLs or protected playback.
(function (inspect) {
  if (location.protocol !== 'https:' || window.__cxTrial2) return;
  const id = '__CX_SESSION__';
  if (self !== top) {
    const parents = location.ancestorOrigins;
    const target = parents && parents[parents.length-1];
    if (!target || !target.startsWith('https://')) return;
    const pair = new MessageChannel();
    let last = '';
    const send = action => {
      const s = inspect(action);
      if (s.state === 'none' || s.state === 'frame') {
        if (!last) return;
        last = '';
      } else last = s.state;
      pair.port1.postMessage(s);
    };
    pair.port1.onmessage = e => {
      if (typeof e.data==='string' && /^(toggle|forward|pause|sync:[0-9.]+:[01])$/.test(e.data)) send(e.data);
    };
    top.postMessage({cxTrial:id}, target, [pair.port2]);
    const timer = setInterval(()=>send('status'), 540);
    addEventListener('pagehide',()=>{clearInterval(timer);pair.port1.close();},{once:true});
    return;
  }
  const sources = new Map();
  addEventListener('message', e => {
    if (e.data?.cxTrial !== id || !e.origin.startsWith('https://') || !e.ports.length || e.source === self) return;
    const port=e.ports[0];
    port.onmessage = event => {
      const s=event.data;
      if (!s || !['playing','paused','buffer','ended','error','protected'].includes(s.state)) {sources.delete(port);return;}
      if (sources.size<32 || sources.has(port)) sources.set(port,{s,owner:e.source,stamp:Date.now()});
    };
  });
  const score=s=>({playing:8,buffer:6,paused:4,ended:2,error:1,protected:1}[s.state]||0);
  window.__cxTrial2 = action => {
    let best=inspect('status'), selected=null;
    for(const [port,entry] of sources){
      if(Date.now()-entry.stamp>2300){sources.delete(port);continue;}
      if(score(entry.s)>score(best) || (score(entry.s)===score(best) && entry.s.duration>best.duration)){
        selected=port;best=entry.s;
      }
    }
    if(!selected) return action==='status'?best:inspect(action);
    if(action==='fit'||action==='unfit')return inspect(action,sources.get(selected).owner);
    if(typeof action==='string' && /^(toggle|forward|pause|sync:[0-9.]+:[01])$/.test(action)) selected.postMessage(action);
    return {...best,embedded:true};
  };
})
