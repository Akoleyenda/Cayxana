// Original 7-piece tangram, intersecting Azerbaijani crossword and abstract target game.
export const TANGRAM=[
 [[0,0],[4,0],[2,2]],[[0,0],[2,2],[0,4]],[[4,4],[4,2],[2,4]],[[2,2],[3,1],[4,2],[3,3]],[[0,4],[1,3],[3,3],[2,4]],[[4,0],[3,1],[4,2]],[[1,3],[2,2],[3,3]]
];
export const CROSSWORDS=[{clue:'Meyvə',word:'ALMA',offset:0},{clue:'Göydə su damcılarından yaranır',word:'BULUD',offset:1},{clue:'Yaxın insan',word:'DOST',offset:0},{clue:'Öyrənməklə əldə olunur',word:'BİLİK',offset:1},{clue:'Ədalətli hüquq',word:'HAQQ',offset:0},{clue:'Birinci şəxsin cəmi',word:'BİZ',offset:1}];
export function mountCrossword(board,tip,add,finish){
 tip.textContent='Üfüqi sözləri tap. Bənövşəyi xanalarda şaquli bir söz yaranır.';
 const form=document.createElement('form');form.className='club-form';board.append(form);const grid=document.createElement('div');grid.className='aur-cross-grid';form.append(grid);const inputs=[];
 for(const [r,{word,offset}] of CROSSWORDS.entries())for(let c=0;c<6;c++){if(c<offset||c>=offset+word.length){const e=document.createElement('span');e.className='cross-empty';grid.append(e);continue}const i=document.createElement('input');i.maxLength=1;i.autocomplete='off';i.setAttribute('aria-label','Sətir '+(r+1)+', hərf '+(c-offset+1));if(c===2)i.className='cross-main';grid.append(i);inputs.push({i,answer:word[c-offset],r,c});i.oninput=()=>{i.value=i.value.toLocaleUpperCase('az').slice(-1);if(i.value)inputs.find(x=>x.r===r&&x.c===c+1)?.i.focus()}}
 const clues=document.createElement('ol');for(const w of CROSSWORDS){const li=document.createElement('li');li.textContent=w.clue;clues.append(li)}form.append(clues);const b=document.createElement('button');b.className='btn gold';b.textContent='Yoxla';form.append(b);
 form.onsubmit=e=>{e.preventDefault();const bad=inputs.filter(x=>x.i.value.toLocaleUpperCase('az')!==x.answer);if(bad.length){tip.textContent=bad.length+' xana hələ düzgün deyil.';bad[0].i.focus();return}add(100);inputs.forEach(x=>x.i.disabled=true);b.disabled=true;finish('Bütün krossvord həll edildi: '+CROSSWORDS.map(x=>x.word[2-x.offset]).join(''))};return()=>{};
}
const colors=['#b391f4','#6cd4d2','#f4af78','#ed8baf','#8ea8f4','#e2d188','#8cce93'];
export function mountTangram(board,tip,add,finish){
 tip.textContent='7 həndəsi hissəni sürüşdür və fırlat; hamısını kvadratın içində birləşdir.';
 const canvas=document.createElement('canvas');canvas.width=360;canvas.height=500;canvas.className='aur-canvas';canvas.setAttribute('aria-label','Tangram oyun sahəsi');board.append(canvas);const g=canvas.getContext('2d');let selected=0,drag=null,done=false,hint=true;
 const scale=39,ox=102,oy=23,slots=[[86,248],[267,248],[70,357],[180,350],[282,355],[103,442],[255,442]];
 const pieces=TANGRAM.map((v,i)=>{const cx=v.reduce((n,p)=>n+p[0],0)/v.length,cy=v.reduce((n,p)=>n+p[1],0)/v.length;return {v:v.map(([x,y])=>[(x-cx)*scale,(y-cy)*scale]),tx:ox+cx*scale,ty:oy+cy*scale,x:slots[i][0],y:slots[i][1],r:(i%3+1)*Math.PI/2,snapped:false,c:colors[i]}});
 const path=(p,x=p.x,y=p.y,r=p.r)=>{g.beginPath();p.v.forEach(([a,b],i)=>{const u=x+a*Math.cos(r)-b*Math.sin(r),v=y+a*Math.sin(r)+b*Math.cos(r);i?g.lineTo(u,v):g.moveTo(u,v)});g.closePath()};
 function draw(){g.fillStyle='#141a30';g.fillRect(0,0,360,500);g.fillStyle='#222b46';g.fillRect(ox,oy,4*scale,4*scale);g.strokeStyle='#9a9bb7';g.strokeRect(ox,oy,4*scale,4*scale);
 if(hint){for(const p of pieces){path(p,p.tx,p.ty,0);g.strokeStyle='#a5a5cf66';g.lineWidth=1;g.stroke()}}
 for(const i of [...pieces.keys()].sort((a,b)=>Number(a===selected)-Number(b===selected))){const p=pieces[i];path(p);g.fillStyle=p.c;g.fill();g.lineWidth=i===selected&&!p.snapped?3:1;g.strokeStyle=i===selected?'#fff':'#152035';g.stroke()}
 }
 function snap(){const p=pieces[selected],sym=selected===3?Math.PI/2:selected===4?Math.PI:2*Math.PI;const a=((p.r%sym)+sym)%sym;if(!p.snapped&&Math.hypot(p.x-p.tx,p.y-p.ty)<23&&(a<.03||sym-a<.03)){p.x=p.tx;p.y=p.ty;p.r=0;p.snapped=true;add(10);if(pieces.every(x=>x.snapped)){done=true;finish('7 hissəli tangram tamamlandı')}}draw()}
 const point=ev=>{const r=canvas.getBoundingClientRect();return [(ev.clientX-r.left)*360/r.width,(ev.clientY-r.top)*500/r.height]};
 canvas.style.touchAction='none';canvas.onpointerdown=ev=>{if(done)return;const [x,y]=point(ev);const order=[selected,...pieces.keys()].filter((v,i,a)=>a.indexOf(v)===i);for(const i of order){const p=pieces[i];if(p.snapped)continue;path(p);if(g.isPointInPath(x,y)){selected=i;drag={dx:p.x-x,dy:p.y-y};canvas.setPointerCapture(ev.pointerId);draw();break}}};
 canvas.onpointermove=ev=>{if(!drag||done)return;const [x,y]=point(ev),p=pieces[selected];p.x=Math.max(0,Math.min(360,x+drag.dx));p.y=Math.max(0,Math.min(500,y+drag.dy));draw()};
 canvas.onpointerup=canvas.onpointercancel=()=>{if(drag){drag=null;snap()}};
 const tools=document.createElement('div');tools.className='aur-tangram-tools';board.append(tools);
 const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.className='btn ghost';b.textContent=text;b.onclick=fn;tools.append(b);return b};
 button('↻ 45°',()=>{if(done||pieces[selected].snapped)return;pieces[selected].r+=Math.PI/4;snap()});button('← Növbəti hissə →',()=>{for(let j=1;j<=7;j++){const i=(selected+j)%7;if(!pieces[i].snapped){selected=i;break}}draw()});button('Kömək xətləri',()=>{hint=!hint;draw()});draw();return()=>{done=true;drag=null};
}
export function mountTarget(board,tip,add,finish){
 tip.textContent='Virtual hədəf hərəkət edir. Basıb saxla, istiqaməti seç və burax. 8 cəhd.';
 const c=document.createElement('canvas');c.width=360;c.height=440;c.className='aur-canvas';c.style.touchAction='none';c.setAttribute('aria-label','Virtual hədəf oyunu');board.append(c);const g=c.getContext('2d');let dead=false,raf,last=0,t=0,aim={x:180,y:80},begin=0,shot=null,round=0,targetX=180,origin={x:180,y:407};
 const point=e=>{const r=c.getBoundingClientRect();return {x:(e.clientX-r.left)*360/r.width,y:(e.clientY-r.top)*440/r.height}};
 c.onpointerdown=e=>{if(dead||shot||round>=8)return;aim=point(e);begin=performance.now();c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(begin)aim=point(e)};
 c.onpointerup=e=>{if(!begin||dead||shot)return;aim=point(e);const charge=Math.min(1,(performance.now()-begin)/900),dx=aim.x-origin.x,dy=Math.min(-25,aim.y-origin.y),d=Math.hypot(dx,dy),speed=450+charge*450;begin=0;round++;shot={x:origin.x,y:origin.y,vx:dx/d*speed,vy:dy/d*speed};tip.textContent=round+'/8 cəhd'};
 c.onpointercancel=()=>begin=0;
 const circle=(x,y,r,color)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill()};
 const tick=now=>{if(dead)return;const dt=Math.min(.035,(now-(last||now))/1000);last=now;t+=dt;targetX=180+125*Math.sin(t*1.35);
 if(shot){shot.vy+=260*dt;shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;const d=Math.hypot(shot.x-targetX,shot.y-78);if(d<31){add(d<10?30:d<20?20:10);shot=null}else if(shot.y<-30||shot.y>465||shot.x<-30||shot.x>390)shot=null;if(!shot&&round>=8){dead=true;finish('8 cəhd tamamlandı');return}}
 g.fillStyle='#171d34';g.fillRect(0,0,360,440);g.fillStyle='#35425b';g.fillRect(0,112,360,2);circle(targetX,78,30,'#a9a1c4');circle(targetX,78,20,'#cf779e');circle(targetX,78,10,'#f8d686');circle(origin.x,origin.y,13,'#86cfd8');
 if(begin){g.beginPath();g.moveTo(origin.x,origin.y);g.lineTo(aim.x,aim.y);g.strokeStyle='#8bdfdc';g.setLineDash([5,5]);g.stroke();g.setLineDash([]);g.fillStyle='#334259';g.fillRect(20,420,320,8);g.fillStyle='#7ee0cb';g.fillRect(20,420,320*Math.min(1,(now-begin)/900),8)}
 if(shot){circle(shot.x,shot.y,4,'#ffe9ba');g.beginPath();g.moveTo(shot.x,shot.y);g.lineTo(shot.x-shot.vx*.025,shot.y-shot.vy*.025);g.strokeStyle='#e9dbb5';g.lineWidth=3;g.stroke()}raf=requestAnimationFrame(tick);
 };raf=requestAnimationFrame(tick);return()=>{dead=true;cancelAnimationFrame(raf)};
}
