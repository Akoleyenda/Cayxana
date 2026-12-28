// Only a local playback snapshot. Never read media URLs, cookies or the page's text.
(function (action, playerWindow) {
  if (location.protocol !== 'https:') return {state:'none'};
  if(action==='unfit'||action==='fit'){
    const old=document.querySelector('style[data-cx-focus]');
    if(old)old.remove();
    for(const e of document.querySelectorAll('[data-cx-main],[data-cx-path]')){
      e.removeAttribute('data-cx-main');
      e.removeAttribute('data-cx-path');
    }
    if(action==='fit'){
      const area=e=>e.clientWidth*e.clientHeight;
      const candidates=[...document.querySelectorAll('iframe,video')].filter(e=>area(e)>9000);
      // Map a nested player's window to the outer frame without navigating it.
      let owner=playerWindow;
      try {
        for(let i=0;owner && owner.parent!==window && i<8;i++)owner=owner.parent;
      } catch(_){owner=null;}
      const el=candidates.find(e=>owner && e.contentWindow===owner) ||
        candidates.find(e=>e.tagName==='VIDEO' && !e.paused && !e.ended) ||
        candidates.sort((a,b)=>area(b)-area(a))[0];
      if(el){
        el.setAttribute('data-cx-main','');
        for(let p=el.parentElement;p;p=p.parentElement)p.setAttribute('data-cx-path','');
        const css=document.createElement('style');css.setAttribute('data-cx-focus','');
        css.textContent=`
          html[data-cx-path],body[data-cx-path]{margin:0!important;overflow:hidden!important;background:black!important}
          [data-cx-path]>:not([data-cx-path],[data-cx-main],head,style),
          [data-cx-path]::before,[data-cx-path]::after{display:none!important}
          [data-cx-path],[data-cx-main]{
            transform:none!important;translate:none!important;scale:none!important;rotate:none!important;
            filter:none!important;backdrop-filter:none!important;perspective:none!important;
            contain:none!important;will-change:auto!important;content-visibility:visible!important;
            clip-path:none!important;clip:auto!important;mask:none!important;border-radius:0!important;
            transition:none!important;animation:none!important
          }
          [data-cx-path]:not(html,body){position:static!important;overflow:visible!important}
          [data-cx-main]{
            position:fixed!important;inset:0!important;margin:0!important;padding:0!important;border:0!important;
            width:100%!important;height:100%!important;max-height:none!important;max-width:none!important;
            min-height:0!important;min-width:0!important;z-index:2147483647!important;
            object-fit:contain!important;object-position:center!important;background:black!important
          }`;
        document.documentElement.appendChild(css);
      }
    }
    return {state:'layout',focused:!!document.querySelector('[data-cx-main]')};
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
