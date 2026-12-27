// Only a local playback snapshot. Never read media URLs, cookies or the page's text.
(function (action) {
  if (location.protocol !== 'https:') return {state:'none'};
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
    if (action === 'toggle') {
      if (active(v)) v.pause();
      else v.play().catch(()=>{});
    } else if (action === 'forward' && seekable) {
      const end = Math.min(v.duration,range.end(range.length - 1));
      if (end > v.currentTime) v.currentTime = Math.min(end,v.currentTime + 5);
    }
  } catch (_) { return {state:'error'}; }
  return {state:v.ended?'ended':v.paused?'paused':v.readyState<3?'buffer':'playing',
          time:Math.floor(v.currentTime || 0), duration:Number.isFinite(v.duration)?Math.floor(v.duration):0,
          embedded:nested.has(v), seek:seekable};
})
