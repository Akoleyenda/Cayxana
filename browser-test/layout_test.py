from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run
import shutil

chrome = shutil.which('google-chrome')
if not chrome:
    print('Chrome unavailable, skipping layout test')
    raise SystemExit()
probe = Path('assets/probe.js').read_text()
fixture = """<!doctype html><body>
<header style="position:fixed;inset:0 0 auto;height:125px;background:red;z-index:2147483647">Menu</header>
<section style="position:relative;z-index:1;transform:translateY(20px);overflow:hidden;height:180px;contain:paint">
<iframe id="movie" srcdoc="player" style="width:300px;height:160px"></iframe></section>
<iframe style="width:900px;height:600px"></iframe>
<script>
const inspect = (location => PROBE)({protocol:'https:'});
const frame = document.getElementById('movie'), original = frame.contentWindow;
function check(el){
  const r=el.getBoundingClientRect();
  if(r.x || r.y || r.width!==innerWidth || r.height!==innerHeight)throw Error(JSON.stringify(r));
  for(const x of [1,innerWidth-2])for(const y of [1,innerHeight-2]){
    if(document.elementFromPoint(x,y)!==el)throw Error('covered');
  }
}
for(let i=0;i<2;i++){
  inspect('fit',original);
  check(frame);
  inspect('unfit');
  if(document.elementFromPoint(1,1).tagName!=='HEADER'||frame.contentWindow!==original)throw Error('restore');
}
document.querySelectorAll('iframe').forEach(e=>e.remove());
const v=document.createElement('video');
v.style.objectFit='cover';
document.body.append(v);
inspect('fit');
check(v);
if(getComputedStyle(v).objectFit==='contain')document.body.dataset.result='pass';
</script>""".replace('PROBE',probe)
with TemporaryDirectory() as tmp:
    page = Path(tmp)/'test.html'
    page.write_text(fixture)
    for size in ['709,425','1000,355']:
        result = run([chrome,'--headless','--disable-gpu','--no-first-run','--user-data-dir='+tmp+'/profile','--window-size='+size,'--dump-dom',page.as_uri()],capture_output=True,text=True,timeout=30,check=True)
        assert 'data-result="pass"' in result.stdout, result.stderr[-800:]
        print('Player layout passed',size)
