// Only a local playback snapshot. Never read media URLs, cookies or the page's text.
(function (action) {
  if (location.protocol !== 'https:') return {state:'none'};
  if(action==='unfit'||action==='fit'){
    const old=document.querySelector('style[data-cx-focus]');
    if(old)old.remove();
    if(action==='fit'){
      const area=e=>e.clientWidth*e.clientHeight;
      const el=[...document.querySelectorAll('iframe,video')].sort((a,b)=>area(b)-area(a))[0];
      if(el&&area(el)>9000){
        for(const e of document.querySelectorAll('[data-cx-main]'))e.removeAttribute('data-cx-main');
        el.setAttribute('data-cx-main','');
        const css=document.createElement('style');css.setAttribute('data-cx-focus','');
        css.textContent='html,body{margin:0!important;overflow:hidden!important;background:black!important} *:has([data-cx-main]){transform:none!important;overflow:visible!important;contain:none!important;filter:none!important} [data-cx-main]{position:fixed!important;inset:0!important;margin:0!important;width:100vw!important;height:100vh!important;max-height:none!important;max-width:none!important;z-index:2147483646!important;object-fit:contain!important;background:black!important}';
        document.documentElement.appendChild(css);
      }
    }
    return {state:'layout'};
  }
  const videos = [], nested = new Set();
  let embedded = false;
  function scan(doc, depth) {
    for (const v of doc.querySelectorAll('video')) {
      const rect = v.getBoundingClientRect();
      if (rect.width >= 100 && rect.height >= 56) {
        videos.push(v);
        if(depth) nested.add(v);
      }
    }
    if (depth >= 2) return;
    for (const frame of doc.querySelectorAll('iframe')) {
      const rect = frame.getBoundingClientRect();
      if (rect.width < 160 || rect.height < 90) continue;
      // A cross-origin player is outside the test's scope.
      try {
        const child = frame.contentDocument;
        if (child) scan(child, depth + 1);
        else embedded = true;
      } catch (_) { embedded = true; }
    }
  }
  scan(document, 0);
  const area = v => v.clientWidth * v.clientHeight;
  const active = v => !v.paused && !v.ended;
  videos.sort((a,b) => Number(active(b)) - Number(active(a)) || area(b) - area(a));
  const v = videos[0];
  if (!v) return {state:embedded ? 'frame' : 'none'};
  if (v.mediaKeys) return {state:'protected'};
  if (v.error) return {state:'error'};
  const range = v.seekable;
  const seekable = Number.isFinite(v.duration) && range.length > 0;
  try {
    if(action==='pause')v.pause();
    else if(typeof action==='string' && action.startsWith('sync:')){
      const [,pos,hold]=action.split(':');
      const target=Number(pos);
      if(!Number.isFinite(target)||target<0||target>86400)return {state:'error'};
      if(seekable&&Math.abs(v.currentTime-target)>0.55)v.currentTime=Math.min(v.duration,target);
      if(hold==='1'&&active(v))v.pause();
      if(hold==='0'&&!active(v))v.play().catch(()=>{});
    } else if (action === 'toggle') {
      if (active(v)) v.pause();
      else v.play().catch(()=>{});
    } else if (action === 'forward' && seekable) {
      const end = Math.min(v.duration,range.end(range.length - 1));
      if (end > v.currentTime) v.currentTime = Math.min(end,v.currentTime + 5);
    }
  } catch (_) { return {state:'error'}; }
  return {state:v.ended?'ended':v.paused?'paused':v.readyState<3?'buffer':'playing',
          time:Math.round((v.currentTime || 0)*100)/100, duration:Number.isFinite(v.duration)?Math.floor(v.duration):0,
          embedded:nested.has(v), seek:seekable};
})
