from pathlib import Path
import shutil
root=Path('..')
out=Path('build/trialAssets/shell')
out.mkdir(exist_ok=True,parents=True)
for name in ['core.mjs','people.mjs','domino.mjs','dboard.mjs','voice.mjs','push.mjs','admin.mjs','picker.mjs','config.js','style.css']:
    shutil.copyfile(root/name,out/name)
for name in ['sync.mjs','cinema.mjs']:shutil.copyfile(Path('assets')/name,out/name)
html=(root/'index.html').read_text().replace('src="/app.js"','src="./app.js"').replace('href="/style.css"','href="./style.css"')
(out/'index.html').write_text(html)
def edit(s,a,b):
    assert a in s,a
    return s.replace(a,b,1)
app=(root/'app.js').read_text()
app=edit(app,"new: () => fresh('')","new: () => choose(() => fresh(''), createRoom)")
app=edit(app,'S.rooms = v || {};','S.rooms = v || {}; Object.values(S.rooms).forEach(cinemaRoom);')
app=edit(app,"if ('serviceWorker' in navigator) addEventListener('load'", "if (false) addEventListener('load'")
app=edit(app,"<p class=\"hint\">${esc(n?.ch || '')}",'''<p class="hint">${r.cinema ? esc(n.page==='demo'?'Sınaq videosu':n.page) : esc(n?.ch || '')}''')
(out/'app.js').write_text("import {choose,cinemaRoom} from './cinema.mjs';\n"+app)
r=(root/'room.mjs').read_text()
r=edit(r,"const s = sheet(`<h2>${title}","let created=false; const s = sheet(`<h2>${title}")
r=edit(r,'${esc(v.title)}</p>','${esc(v.title)}</p>${v.movie ? `<p class="hint">Səhifə ünvanı otaqda paylaşılacaq. ${esc(v.movie.page)}</p>` : ""}')
r=edit(r,'{ label: title });','{ label: title, onClose:()=>{if(v.movie&&!created)abandon();} });')
r=edit(r,'now: track(v), members:',"...(v.movie ? {cinema:v.movie} : {now:track(v)}), members:")
r=edit(r,"go('room/' + r.key);","created=true; go('room/' + r.key);")
r=edit(r,'  open(rid, r);',"""  if(r.cinema && (!window.CayCinema || !source(r.cinema.page))) {toast('Film səhifəsi uyğun deyil');return go('home');}
  open(rid, cinemaRoom(r));""")
r=edit(r,'const v = s.val();','const v = cinemaRoom(s.val());')
r=edit(r,'  function head() {','''  function head() {
    if(first.cinema){$('#rn').textContent=members(X.r).length;return;}''')
r=edit(r,'  loadYT().then','  if (!first.cinema) loadYT().then')
r=edit(r,'  const tick = setInterval','  if(first.cinema)sub(mountCinema(X));\n  const tick = setInterval')
r=edit(r,'const canAdd = () => owner() || X.r.cfg?.add !== \'owner\' || !here();',"const canAdd = () => !first.cinema && (owner() || X.r.cfg?.add !== 'owner' || !here());")
r=edit(r,"  box.onclick = async", """  if(first.cinema){
    const slot=box.querySelector('.vid'); slot.hidden=true;
    for(const k of ['song','queue']){const b=box.querySelector('.rhead [data-r="'+k+'"]');b.dataset.r=k==='song'?'browser':'focus';b.innerHTML=ic(k==='song'?'globe':'play');b.setAttribute('aria-label',k==='song'?'Saytı göstər':'Videonu göstər');}
    H.browser=()=>window.CayCinema.postMessage('{"type":"expand"}');
    H.focus=()=>window.CayCinema.postMessage('{"type":"fit"}');
  }
  box.onclick = async""")
(out/'room.mjs').write_text("import {abandon,mountCinema,cinemaRoom} from './cinema.mjs';\nimport {source} from './sync.mjs';\n"+r)
with (out/'style.css').open('a') as f:f.write("""
#room.film .vid,#room.film .nxl,#room.film .bar{display:none!important}
#room.film .nowline .ib{font-size:15px;width:40px}
#room.film .rhead{height:42px}
#room.film .nowline .nt{min-width:0;flex:1}
#room.film .nt small{font-size:12px;white-space:normal}
#room.film .nowline{padding-top:0}
#room.film .nowline .ib[hidden]{display:none!important}
""")
