// Original 3D-coordinate city with perspective rendering and opt-in shared presence.
const places=[
 {id:'street',name:'Küçə',x:-16,z:-16,c:'#665fa2',h:5},{id:'terrace',name:'Terras',x:-8,z:-16,c:'#b17792',h:3},{id:'beach',name:'Çimərlik',x:0,z:-16,c:'#3c9da8',h:2},{id:'boutique',name:'Butik',x:8,z:-16,c:'#9275bf',h:4},{id:'cinema',name:'Kino',x:16,z:-16,c:'#7089ca',h:5},
 {id:'exhibition',name:'Sərgi',x:-16,z:8,c:'#6379b3',h:4},{id:'studio',name:'Studiya',x:-8,z:8,c:'#aa6c85',h:5},{id:'picnic',name:'Piknik',x:0,z:8,c:'#6b9d80',h:2},{id:'gallery',name:'Qalereya',x:8,z:8,c:'#c28c66',h:4},{id:'library',name:'Kitabxana',x:16,z:8,c:'#518caa',h:5}
];
export function mountCity(root,api,toast){
 let dead=false,raf=0,timer=0,busy=false,joined=false,people=[],px=0,pz=-2,last=0,near=null,keys=new Set(),hits=[];
 const e=(tag,t,p=root,cls)=>{const x=document.createElement(tag);if(t!==null&&t!==undefined)x.textContent=t;if(cls)x.className=cls;p.append(x);return x};
 const card=e('section',null,root,'card pad club-stack');e('h3','Aurora · 3D şəhər',card);e('p','İstiqamət düymələri ilə gəz. Yaxın binanın girişindən icmaya keç. Paylaşılan şəhərə qoşulanda digər iştirakçılar mövqeyini və nickini görə bilər.',card,'small muted');
 const status=e('p','Şəxsi gəzinti',card,'small muted'),enter=e('button','Paylaşılan şəhərə qoşul',card,'btn gold');enter.type='button';
 const canvas=e('canvas',null,card,'aur-city-canvas');canvas.width=640;canvas.height=480;canvas.tabIndex=0;canvas.setAttribute('aria-label','3D şəhər xəritəsi');const g=canvas.getContext('2d');
 if(!g){status.textContent='Canvas dəstəklənmir';return()=>{}}
 const controls=e('div',null,card,'aur-city-controls'),dir=[['ArrowUp','↑'],['ArrowLeft','←'],['ArrowDown','↓'],['ArrowRight','→']];
 for(const [key,label] of dir){const b=e('button',label,controls,'btn ghost');b.type='button';b.setAttribute('aria-label',key);b.onpointerdown=ev=>{ev.preventDefault();b.setPointerCapture(ev.pointerId);keys.add(key)};const clear=()=>keys.delete(key);b.onpointerup=b.onpointercancel=b.onlostpointercapture=clear}
 const go=e('button','Binaya daxil ol',card,'btn ghost');go.type='button';go.disabled=true;go.onclick=()=>{if(near)location.hash='#world/'+near.id};
 const quick=e('div',null,card,'aur-world-grid');for(const p of places){const b=e('button',p.name,quick,'btn ghost');b.type='button';b.onclick=()=>location.hash='#world/'+p.id}
 async function sync(){if(dead||!joined||busy||document.hidden)return;busy=true;try{const d=await api('city:move',{x:px,z:pz});if(dead||!joined)return;const prior=new Map(people.map(p=>[p.id,p]));people=(d.people||[]).map(p=>({...p,drawX:prior.get(p.id)?.drawX??p.x,drawZ:prior.get(p.id)?.drawZ??p.z}));status.textContent=d.private?'Məxfi rejim · mövqeyin paylaşılmır':'Şəhərdə '+(people.length+1)+' iştirakçı · mövqelər 3 saniyədə yenilənir'}catch(x){if(!dead&&joined)status.textContent='Bağlantı alınmadı; şəxsi gəzinti davam edir'}finally{busy=false}}
 const leave=()=>{joined=false;people=[];api('city:leave').catch(()=>{});status.textContent='Şəxsi gəzinti';enter.textContent='Paylaşılan şəhərə qoşul'};
 enter.onclick=()=>{if(joined)return leave();joined=true;enter.textContent='Paylaşımdan çıx';sync()};
 timer=setInterval(sync,3000);
 const keydown=ev=>{const k=({w:'ArrowUp',a:'ArrowLeft',s:'ArrowDown',d:'ArrowRight'})[ev.key]||ev.key;if(dir.some(x=>x[0]===k)){ev.preventDefault();keys.add(k)}};
 const keyup=ev=>{keys.delete(({w:'ArrowUp',a:'ArrowLeft',s:'ArrowDown',d:'ArrowRight'})[ev.key]||ev.key)};canvas.addEventListener('keydown',keydown);canvas.addEventListener('keyup',keyup);canvas.addEventListener('blur',()=>keys.clear());
 const project=(x,y,z)=>{const dx=x-px,dz=z-pz-14,dy=y-11;const zz=-dz*.88-dy*.48,yy=dy*.88-dz*.48;if(zz<=.15)return null;const f=440/zz;return {x:320+dx*f,y:230-yy*f,depth:zz}};
 const poly=(points,color)=>{if(points.some(x=>!x))return false;g.beginPath();points.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();g.fillStyle=color;g.fill();g.strokeStyle='#14182788';g.lineWidth=1;g.stroke();return true};
 const floor=(x,z,w,d,c)=>poly([project(x,0,z),project(x+w,0,z),project(x+w,0,z+d),project(x,0,z+d)],c);
 const box=b=>{const x=b.x-2.6,z=b.z-2.6,w=5.2,h=b.h,vs=[[x,0,z],[x+w,0,z],[x+w,0,z+w],[x,0,z+w],[x,h,z],[x+w,h,z],[x+w,h,z+w],[x,h,z+w]].map(v=>project(...v));const faces=[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]].map((ids,i)=>({p:ids.map(j=>vs[j]),c:i===4?b.c:i%2?'#414f75':'#303954'})).filter(f=>f.p.every(Boolean)).sort((a,b)=>b.p.reduce((n,p)=>n+p.depth,0)-a.p.reduce((n,p)=>n+p.depth,0));for(const f of faces)poly(f.p,f.c);
 const label=project(b.x,h+.6,b.z);if(label&&label.x>0&&label.x<640&&label.y>0&&label.y<480){g.font='bold 16px sans-serif';g.textAlign='center';g.fillStyle='#10182cdd';const width=g.measureText(b.name).width+14;g.fillRect(label.x-width/2,label.y-19,width,24);g.fillStyle='#f2efff';g.fillText(b.name,label.x,label.y-2);hits.push({p:b,x:label.x,y:label.y,w:width})}};
 const avatar=(x,z,nick,own)=>{const p=project(x,1.1,z),base=project(x,0,z);if(!p||!base)return;const radius=Math.max(4,Math.min(16,120/p.depth));g.fillStyle=own?'#79f2df':'#f9a8d4';g.beginPath();g.arc(p.x,p.y-radius,radius,0,Math.PI*2);g.fill();g.fillStyle=own?'#3dc3ba':'#a566a8';g.fillRect(p.x-radius*.75,p.y,radius*1.5,base.y-p.y);g.fillStyle='#fff';g.textAlign='center';g.font='12px sans-serif';g.fillText(nick,p.x,p.y-radius-6)};
 const collide=(x,z)=>places.some(p=>Math.abs(x-p.x)<3.05&&Math.abs(z-p.z)<3.05);
 function tick(t){if(dead)return;const dt=Math.min(.05,(t-(last||t))/1000);last=t;const dx=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')),dz=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));const speed=6*dt/Math.max(1,Math.hypot(dx,dz)),nx=Math.min(23,Math.max(-23,px+dx*speed)),nz=Math.min(23,Math.max(-23,pz+dz*speed));if(!collide(nx,pz))px=nx;if(!collide(px,nz))pz=nz;
 const sky=g.createLinearGradient(0,0,0,480);sky.addColorStop(0,'#11152d');sky.addColorStop(.55,'#655c95');sky.addColorStop(1,'#1c2941');g.fillStyle=sky;g.fillRect(0,0,640,480);hits=[];
 for(let z=-28;z<28;z+=4)for(let x=-28;x<28;x+=4)floor(x,z,4,4,(x+z)%8===0?'#263b46':'#2c4452');
 for(const p of people){p.drawX+=(p.x-p.drawX)*Math.min(1,dt*5);p.drawZ+=(p.z-p.drawZ)*Math.min(1,dt*5)}
 const entities=[...places.map(p=>({z:p.z,draw:()=>box(p)})),...people.map(p=>({z:p.drawZ,draw:()=>avatar(p.drawX,p.drawZ,p.nick,false)})),{z:pz,draw:()=>avatar(px,pz,'Sən',true)}].sort((a,b)=>a.z-b.z);entities.forEach(x=>x.draw());
 near=places.map(p=>({p,d:Math.hypot(p.x-px,p.z-pz)})).sort((a,b)=>a.d-b.d)[0];near=near?.d<5.6?near.p:null;go.disabled=!near;go.textContent=near?near.name+' · daxil ol':'Binaya yaxınlaş';raf=requestAnimationFrame(tick)
 }
 canvas.addEventListener('click',ev=>{const r=canvas.getBoundingClientRect(),x=(ev.clientX-r.left)*640/r.width,y=(ev.clientY-r.top)*480/r.height;const h=hits.find(h=>Math.abs(x-h.x)<h.w/2&&Math.abs(y-h.y)<18);if(h){near=h.p;location.hash='#world/'+h.p.id}});raf=requestAnimationFrame(tick);
 return()=>{dead=true;cancelAnimationFrame(raf);clearInterval(timer);keys.clear();if(joined)api('city:leave').catch(()=>{})};
}
