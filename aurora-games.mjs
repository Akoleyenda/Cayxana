// Original, offline solo arcade. Records are device-local, not currency or rankings.
export const AURORA_GAMES={pong:'Ping-pong',stack:'Qüllə',golf:'Mini qolf',race:'Maneəli yarış',bubbles:'Rəngli toplar',tangram:'Tangram',target:'Hədəf idmanı',crossword:'Krossvord',reflex:'Reaksiya',slide:'Sürüşən pazl'};
export const GAME_ICONS={pong:'🏓',stack:'🏗',golf:'⛳',race:'🏎',bubbles:'🫧',tangram:'🔶',target:'🎯',crossword:'📝',reflex:'⚡',slide:'🧩'};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const rand=(a,b)=>a+Math.random()*(b-a);
export function records(uid){try{return JSON.parse(localStorage.getItem('cx-arcade:'+uid)||'{}')||{}}catch{return {}}}
function record(uid,id,score){const r=records(uid),old=r[id]||{};r[id]={best:Math.max(old.best||0,score),plays:(old.plays||0)+1,xp:(old.xp||0)+score};try{localStorage.setItem('cx-arcade:'+uid,JSON.stringify(r))}catch{}return r[id]}
export function shuffleSlide(){let a=Array.from({length:16},(_,i)=>(i+1)%16),z=15,prev=-1;for(let i=0;i<120;i++){const n=a.map((_,j)=>j).filter(j=>j!==prev&&(Math.abs(j-z)===4||Math.floor(j/4)===Math.floor(z/4)&&Math.abs(j-z)===1));const k=n[Math.floor(Math.random()*n.length)];[a[z],a[k]]=[a[k],a[z]];prev=z;z=k}return a}
export function mountAuroraGame(root,id,uid){
 let stop=()=>{},dead=false,score=0;
 root.innerHTML='<div class="card pad aur-game"><div class="aur-score"><b id="aur-score">0 xal</b><span id="aur-best"></span></div><p class="small" id="aur-tip"></p><div id="aur-board"></div><button type="button" class="btn gold" id="aur-restart">Yenidən başla</button></div>';
 const board=root.querySelector('#aur-board'),tip=root.querySelector('#aur-tip'),out=root.querySelector('#aur-score'),best=root.querySelector('#aur-best');
 const update=()=>{out.textContent=score+' xal';const r=records(uid)[id]||{};best.textContent='Rekord: '+(r.best||0)+' · səviyyə '+(1+Math.floor((r.xp||0)/30))};
 function start(){stop();score=0;let done=false;board.replaceChildren();board.className='';update();
 const add=n=>{score+=n;update()};
 const finish=(message)=>{if(done||dead)return;done=true;stop();record(uid,id,score);update();tip.textContent=message+' · Nəticə yadda saxlanıldı.';};
 const button=(label,fn,parent=board)=>{const b=document.createElement('button');b.type='button';b.className='aur-cell';b.textContent=label;b.onclick=()=>{if(!done&&!dead)fn(b)};parent.append(b);return b};
 const grid=n=>{board.className='aur-puzzle';board.style.setProperty('--cols',n)};
 if(id==='slide'){tip.textContent='Boş yerə qonşu daşı sürüşdür, 1–15 ardıcıllığını düzəlt.';let a=shuffleSlide(),moves=0;grid(4);function draw(){board.replaceChildren();a.forEach((v,i)=>{const b=button(v||' ',()=>{const z=a.indexOf(0);if(Math.abs(i-z)===4||Math.floor(i/4)===Math.floor(z/4)&&Math.abs(i-z)===1){[a[i],a[z]]=[a[z],a[i]];moves++;draw();if(a.every((v,i)=>v===(i+1)%16)){add(Math.max(10,200-moves));finish('Pazl tamamlandı')}}});b.disabled=!v})}draw();stop=()=>{};return}
 if(id==='crossword'){tip.textContent='Verilən ipuclarına uyğun sözləri yaz.';const rows=[['Səslə ifa edilən sənət','MUSİQİ'],['İsti içki','ÇAY'],['Azərbaycanın paytaxtı','BAKI'],['Qarlı fəsil','QIŞ'],['Dostunla danışdığın yer','ÇAT']];let solved=0;rows.forEach(([q,a])=>{const line=document.createElement('form');line.className='aur-cross';const l=document.createElement('label');l.textContent=q;const i=document.createElement('input');i.className='inp';i.maxLength=a.length;i.placeholder=a.length+' hərf';l.append(i);line.append(l);const b=document.createElement('button');b.className='btn ghost sm';b.textContent='Yoxla';line.append(b);board.append(line);line.onsubmit=e=>{e.preventDefault();if(done||i.disabled)return;if(i.value.trim().toLocaleUpperCase('az')===a){i.disabled=b.disabled=true;add(10);if(++solved===rows.length)finish('Bütün sözlər tapıldı')}else i.setCustomValidity('Yenidən cəhd et');i.reportValidity()};i.oninput=()=>i.setCustomValidity('')});stop=()=>{};return}
 if(id==='tangram'){tip.textContent='Rəngli hissələri fırlat və konturdakı istiqamətlə uyğunlaşdır.';grid(2);const shapes=['◢','◣','◤','◥'],targets=Array.from({length:4},()=>Math.floor(rand(0,4))),cur=targets.map(n=>(n+1+Math.floor(rand(0,3)))%4);function draw(){board.replaceChildren();cur.forEach((v,i)=>button(shapes[v]+' → '+shapes[targets[i]],()=>{cur[i]=(cur[i]+1)%4;draw();if(cur.every((n,j)=>n===targets[j])){add(40);finish('Fiqurlar tamamlandı')}}))}draw();stop=()=>{};return}
 if(id==='bubbles'){tip.textContent='Eyni rəngdən bitişik qrupları partlat. 20 gedişin var.';grid(6);const colors=['🔴','🟡','🔵','🟢'];let a=Array.from({length:36},()=>Math.floor(rand(0,4))),moves=20;function draw(){board.replaceChildren();a.forEach((v,i)=>button(colors[v],()=>{const group=new Set([i]);for(const j of group)for(const k of [j-6,j+6,j-1,j+1])if(k>=0&&k<36&&a[k]===v&&(Math.abs(k-j)===6||Math.floor(k/6)===Math.floor(j/6)))group.add(k);if(group.size<2)return;group.forEach(k=>a[k]=Math.floor(rand(0,4)));add(group.size);draw();if(--moves<=0)finish('Gedişlər bitdi');else tip.textContent=moves+' gediş qalıb'}))}draw();stop=()=>{};return}
 if(id==='reflex'){tip.textContent='Yaşıl işığı gözlə və dərhal toxun. 5 raund.';let timer,ready=0,round=0;const b=button('Gözlə…',()=>{if(!ready){clearTimeout(timer);tip.textContent='Tez toxundun! Yenidən gözlə.';arm();return}add(Math.max(1,Math.round(50-(performance.now()-ready)/25)));if(++round===5)finish('5 raund bitdi');else arm()});b.className='aur-reflex';function arm(){ready=0;b.textContent='Gözlə…';b.style.background='#613c75';timer=setTimeout(()=>{ready=performance.now();b.textContent='İNDİ!';b.style.background='#26795a'},rand(900,3000))}arm();stop=()=>clearTimeout(timer);return}
 const c=document.createElement('canvas');c.width=320;c.height=400;c.className='aur-canvas';c.tabIndex=0;c.setAttribute('aria-label',AURORA_GAMES[id]+' oyun sahəsi');board.append(c);const ctx=c.getContext('2d');let raf,frame=0,last=0,acc=0,px=160,py=350,x=160,y=180,vx=2.4,vy=3.5,blocks=[],width=105,tx=160,ty=100,tries=0,balls=0,dir=1,started=false,ended=false;
 const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)},circle=(x,y,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()};
 const point=e=>{const r=c.getBoundingClientRect();return [(e.clientX-r.left)*320/r.width,(e.clientY-r.top)*400/r.height]};
 const move=e=>{[px,py]=point(e);px=clamp(px,20,300)};const click=e=>{move(e);act()};
 let act=()=>{};
 if(id==='pong'){tip.textContent='Raketkanı barmaqla sağa-sola apar. Topu qaytar.';}
 if(id==='stack'){tip.textContent='Hərəkət edən bloku altındakı ilə üst-üstə salmaq üçün toxun.';blocks=[{x:110,y:365,w:100}];width=100;x=0;act=()=>{const b=blocks.at(-1),l=Math.max(x,b.x),r=Math.min(x+width,b.x+b.w);if(r-l<6){ended=true;finish('Qüllə dağıldı');return}blocks.push({x:l,y:365-blocks.length*22,w:r-l});width=r-l;add(5);x=0;if(blocks.length===15){ended=true;finish('Qüllə tamamlandı')}}}
 if(id==='golf'){tip.textContent='Topu hədəfə vurmaq üçün sahədə istiqamət seç və toxun. 8 zərbə.';x=45;y=350;tx=265;ty=55;vx=vy=0;act=()=>{if(Math.hypot(vx,vy)>0.15)return;const dx=px-x,dy=py-y,d=Math.hypot(dx,dy);if(d<5)return;tries++;vx=dx/d*Math.min(9,d/22);vy=dy/d*Math.min(9,d/22)}}
 if(id==='race'){tip.textContent='Maşını barmağınla idarə et, maneələrdən yayın.';x=160;y=355;blocks=[]}
 if(id==='target'){tip.textContent='Hərəkət edən rəngli hədəfə toxun. 20 saniyə.';x=160;y=180;act=()=>{if(Math.hypot(px-x,py-y)<30){add(5);x=rand(30,290);y=rand(40,360)}}}
 function tick(t){if(dead||ended)return;if(!last)last=t;acc+=Math.min(50,t-last);last=t;while(acc>=16){acc-=16;frame++;
 if(id==='pong'){x+=vx;y+=vy;if(x<8||x>312){vx=-vx;x=clamp(x,8,312)}if(y<8){vy=Math.abs(vy);y=8}if(vy>0&&y>=352&&y<=366&&Math.abs(x-px)<50){vy=-Math.min(8,Math.abs(vy)+.2);vx=clamp((x-px)/11,-5,5);add(3)}if(y>410){ended=true;finish('Oyun bitdi')}}
 if(id==='stack'){x+=dir*(2.2+blocks.length*.2);if(x<0||x+width>320){dir=-dir;x=clamp(x,0,320-width)}}
 if(id==='golf'){x+=vx;y+=vy;if(x<9||x>311){x=clamp(x,9,311);vx=-vx*.8}if(y<9||y>391){y=clamp(y,9,391);vy=-vy*.8}vx*=.985;vy*=.985;if(Math.hypot(x-tx,y-ty)<16){add(Math.max(10,90-tries*10));ended=true;finish('Top dəliyə düşdü')}else if(tries>=8&&Math.hypot(vx,vy)<.15){ended=true;finish('Zərbələr bitdi')}}
 if(id==='race'){x+=(px-x)*.18;if(frame%45===0)blocks.push({x:rand(15,265),y:-35});for(const b of blocks){b.y+=3+score*.04;if(Math.abs(b.x+20-x)<34&&Math.abs(b.y+15-y)<35){ended=true;finish('Maneəyə dəydin');break}}blocks=blocks.filter(b=>b.y<435);if(frame%60===0&&!ended)add(1)}
 if(id==='target'){if(frame%65===0){x=rand(30,290);y=rand(40,360)}if(frame>=1250){ended=true;finish('Vaxt bitdi')}}
 if(ended)break}
 rect(0,0,320,400,'#11172d');for(let i=0;i<400;i+=40)rect(0,i,320,1,'#273052');
 if(id==='pong'){rect(px-45,360,90,10,'#a995ff');circle(x,y,8,'#78e5e2')}
 if(id==='stack'){blocks.forEach((b,i)=>rect(b.x,b.y,b.w,20,i%2?'#72cbea':'#a995ff'));rect(x,365-blocks.length*22,width,20,'#ffbcdd')}
 if(id==='golf'){circle(tx,ty,19,'#528b74');circle(tx,ty,10,'#070b16');circle(x,y,8,'#eeeaff')}
 if(id==='race'){rect(12,0,3,400,'#c8b7ff');rect(305,0,3,400,'#c8b7ff');rect(x-15,y-21,30,42,'#72cbea');blocks.forEach(b=>rect(b.x,b.y,40,30,'#f18dbb'))}
 if(id==='target'){circle(x,y,28,'#a995ff');circle(x,y,19,'#543d9b');circle(x,y,9,'#f7ccee')}
 if(!ended)raf=requestAnimationFrame(tick)}
 c.addEventListener('pointermove',move);c.addEventListener('pointerdown',click);c.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();px=clamp(px+(e.key==='ArrowLeft'?-20:20),20,300)}else if(e.key===' '){e.preventDefault();act()}});stop=()=>{cancelAnimationFrame(raf);c.removeEventListener('pointermove',move);c.removeEventListener('pointerdown',click)};raf=requestAnimationFrame(tick)
 }
 root.querySelector('#aur-restart').onclick=start;start();return()=>{dead=true;stop()}
}
