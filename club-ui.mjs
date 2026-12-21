export const FEATURES={games:'Oyunlar',nearby:'Yaxınlıqdakı istifadəçilər',rooms:'Musiqi otaqları',vrooms:'Səsli otaqlar',meet:'Tanışlıq',shorts:'Shorts',fal:'Fal',virtual:'Virtual iştirakçılar',appearance:'Profil effektləri'};
export const CITIES=['Bakı','Sumqayıt','Gəncə','Mingəçevir','Şirvan','Naxçıvan','Lənkəran','Şəki','Quba','Qusar','Xırdalan','Şamaxı','Digər'];
export const APPEAR={frame:{none:'Sadə',glow:'Parıltı',rainbow:'Göy qurşağı',fire:'Alov'},cover:{none:'Sadə',aurora:'Aurora',stars:'Ulduzlar',waves:'Dalğalar'},nick:{none:'Sadə',neon:'Neon',fire:'Alov',lightning:'Şimşək'},entry:{none:'Söndür',sparkle:'Ulduz',confetti:'Konfeti',vip:'VIP səhnəsi'},sticker:{classic:'Klassik',party:'Şənlik',neon:'Neon'},sound:{none:'Səssiz',chime:'Zəng',beat:'Ritm'}};
export const appearanceClass=(u,k)=>Object.hasOwn(APPEAR[k]||{},u?.appearance?.[k])?'club-'+k+'-'+u.appearance[k]:'';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inp=(name,label,type='text',value='',extra='')=>`<label>${label}<input class="inp" name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const check=(name,label,on)=>`<label class="club-check"><input type="checkbox" name="${name}" ${on?'checked':''}>${label}</label>`;
const card=(action,title,contents,button='Yadda saxla')=>`<form class="card pad club-form" data-club-action="${action}"><h3>${title}</h3>${contents}<button class="btn gold">${button}</button></form>`;
const table=(rows)=>`<div class="card list">${rows.map(([k,v])=>`<div><span class="muted">${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
const money=n=>(Number(n||0)/100).toFixed(2)+' ₼';
export async function mountAdmin(root,api,toast){
 let alive=true,data;
 const draw=()=>{
   if(!alive||!root.isConnected)return;
   const ps=data.permissions||[],can=p=>ps.includes('*')||ps.includes(p),s=data.settings||{},v=s.virtualBots||{},d=s.clubDesign||{},f=s.clubFeatures||{},vip=s.clubVip||{};
   root.innerHTML=`<div class="card pad"><strong>Admin PRO</strong><div class="small muted">Rol: ${esc(data.role)} · yeni əməliyyatlar server tərəfindən yoxlanır</div></div>
   ${can('health')?table([['Firebase',data.health?.db||'—'],['Cavab müddəti',data.health?.latencyMs+' ms'],['Real onlayn',data.health?.online],['Musiqi otaqları',data.health?.rooms]]):''}
   ${can('finance')?'<h3>Maliyyə · təsdiqlənmiş m10 sorğuları</h3>'+table([['Təsdiqlənən',money(data.finance?.confirmed)],['Gözləyən',money(data.finance?.pending)],['Rədd edilmiş',data.finance?.rejected],['İstifadəçi AZN balansı',money(data.finance?.balances)],['Virtual bal dövriyyəsi',data.finance?.points]]):''}
   ${can('geo')?'<h3>Şəhər üzrə razılıqlı real onlayn</h3>'+(Object.entries(data.cities||{}).length?'<div class="card pad club-stack">'+Object.entries(data.cities).sort((a,b)=>b[1]-a[1]).map(([city,n])=>'<div>'+esc(city)+' · '+esc(n)+'<div class="club-nearby-bar" style="width:'+Math.round(100*n/Math.max(...Object.values(data.cities)))+'%"></div></div>').join('')+'</div>':table([['Məlumat','3-dən az razılıqlı iştirakçı olan şəhərlər gizlədilir']])):''}
   ${can('bots')?card('bots','Virtual bot mərkəzi',check('enabled','Aktiv',v.enabled!==false)+inp('cap','Maksimum say','number',v.cap??150,'min="0" max="150" required')+check('rotate','Say dəyişsin',v.rotate!==false)+check('chat','Hazır söhbət',v.chat!==false)+check('rooms','Musiqi otaqları',v.rooms!==false))+card('botProfile','Fərdi bot profili',inp('id','Bot ID: virtual-1 … virtual-150','text','virtual-1','required')+inp('nick','Ləqəb','text','','required maxlength="30"')+inp('interest','Maraq','text','','required maxlength="50"')+inp('ava','Avatar kodu (istəyə görə)','text','','placeholder="7.0.4.5.4.6.0"')+inp('reply','Standart hazır cavab (istəyə görə)','text','','maxlength="160"')+[1,2,3,4,5].map(i=>inp('keyword'+i,'Ssenari '+i+' · açar söz','text','','maxlength="40"')+inp('response'+i,'Ssenari '+i+' · cavab','text','','maxlength="160"')).join('')):''}
   ${can('design')?card('design','Canlı dizayn',inp('bg','Fon','color',d.bg||'#0b0d12')+inp('card','Kartlar','color',d.card||'#141821')+inp('accent','Vurğu','color',d.accent||'#d9b25f')+'<div class="aur-design-preview" aria-label="Dizayn önizləməsi"><div><b>Çayxana</b><p>Bu nümunə yalnız burada dəyişir.</p><span>Əsas düymə</span></div></div>'):''}
   ${can('*')?'<a class="btn gold" href="#featureadmin">Bütün funksiyaların idarəsi</a>':can('features')?card('features','Əsas bölmələri idarə et',Object.entries(FEATURES).map(([k,n])=>check(k,n,f[k]!==false)).join('')):''}
   ${can('notify')?card('notify','Bütün istifadəçilərə bildiriş',inp('title','Başlıq','text','','required maxlength="70"')+'<label>Mətn<textarea class="inp" name="message" required maxlength="300"></textarea></label>','Yayımla'):''}
   ${can('promo')?card('promo','Promokod',inp('code','Kod (8–24 simvol)','text','','required minlength="8" maxlength="24"')+inp('amount','Hədiyyə balı','number',100,'required min="1" max="10000"')+inp('days','Etibarlılıq (gün)','number',7,'required min="1" max="365"'))+table(Object.entries(data.promos||{}).map(([k,v])=>[k,v.amount+' bal · '+(v.active?'aktiv':'bağlı')]))+card('disablePromo','Promo bağla',inp('code','Kod','text','','required'),'Bağla'):''}
   ${can('bulk')?card('bulk','Kütləvi bal hədiyyəsi','<label>İstifadəçi UID-ləri (hər sətirdə bir, maksimum 100)<textarea class="inp" name="uids" required></textarea></label>'+inp('amount','Hər istifadəçiyə bal','number',100,'min="1" max="1000" required'),'Təsdiqlə və göndər'):''}
   ${can('vip')?card('vip','VIP paket redaktoru',check('active','Satış aktiv',!!vip.active)+inp('days','Gün','number',vip.days||30,'required min="1" max="365"')+inp('bal','Bal qiyməti','number',vip.bal||1000,'required min="1" max="1000000"')):''}
   ${can('*')?card('role','Admin rolları',inp('uid','İstifadəçi UID','text','','required')+'<label>Rol<select name="role" class="inp"><option value="none">Səlahiyyəti sil</option><option value="designer">Dizayner</option><option value="finance">Maliyyə</option><option value="moderator">Moderator</option><option value="operator">Operator</option></select></label>')+table(Object.entries(data.roles||{}))+'<h3>PRO əməliyyat tarixçəsi</h3>'+table((data.audit||[]).map(a=>[new Date(a.ts).toLocaleString('az')+' · '+a.kind,a.uid])):''}
   <button class="btn ghost" data-club-refresh>Yenilə</button>`;
   const preview=root.querySelector('.aur-design-preview'),form=preview?.closest('form');if(preview&&form){const paint=()=>{preview.style.setProperty('--prev-bg',form.elements.bg.value);preview.style.setProperty('--prev-card',form.elements.card.value);preview.style.setProperty('--prev-accent',form.elements.accent.value)};form.addEventListener('input',paint);paint();}
 };
 async function load(){try{data=await api('overview');draw();}catch(e){if(alive&&root.isConnected)root.textContent=e.message;}}
 root.addEventListener('submit',async e=>{
  const form=e.target.closest('[data-club-action]');if(!form)return;e.preventDefault();const action=form.dataset.clubAction,body={};
  for(const input of form.elements){if(!input.name)continue;body[input.name]=input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value;}
  if(action==='bulk'){body.uids=body.uids.trim().split(/\s+/);const signature=JSON.stringify([body.uids,body.amount]);if(form.dataset.bulkSignature!==signature){form.dataset.bulkSignature=signature;form.dataset.bulkOperation=crypto.randomUUID();}body.operation=form.dataset.bulkOperation;if(!confirm(body.uids.length+' hesaba '+body.amount+' bal göndərilsin?'))return;}
  if(['role','promo','disablePromo','notify','vip'].includes(action)&&!confirm('Əməliyyatı təsdiqləyirsən?'))return;
  const b=form.querySelector('button');b.disabled=true;try{const r=await api(action,body);toast(r.count!==undefined?r.count+' hesaba göndərildi':'Yadda saxlandı');await load();}catch(e){toast(e.message);}finally{b.disabled=false;}
 });
 root.addEventListener('click',e=>{if(e.target.closest('[data-club-refresh]'))load();});await load();return ()=>{alive=false;};
}
export function mountAppearance(root,user,api,toast){
 const settings=user.appearance||{};root.innerHTML=card('appearance','Profil görünüşü',Object.entries(APPEAR).map(([k,opts])=>`<label>${({frame:'Animasiya çərçivəsi',cover:'Canlı örtük',nick:'Nick effekti',entry:'Otağa giriş səhnəsi',sticker:'Animasiya stiker paketi',sound:'Otağa giriş melodiyası'})[k]}<select class="inp" name="${k}">${Object.entries(opts).map(([v,n])=>`<option value="${v}" ${(settings[k]||Object.keys(opts)[0])===v?'selected':''}>${n}</option>`).join('')}</select></label>`).join('')+'<div class="small muted">VIP səhnəsi yalnız aktiv VIP hesablar üçün. Stiker paketi söhbətə əlavə olunur.</div>');
 root.insertAdjacentHTML('beforeend','<div class="card pad club-form"><h3>Stiker mağazası</h3>'+['party','neon'].map(p=>`<button class="btn ghost" data-pack="${p}" ${user.clubStickerPacks?.[p]?'disabled':''}>${APPEAR.sticker[p]} · ${user.clubStickerPacks?.[p]?'Alınıb':(p==='party'?100:200)+' bal'}</button>`).join('')+'<button class="btn ghost" data-preview-sound>Giriş melodiyasını dinlə</button></div>');
 root.addEventListener('click',async e=>{const b=e.target.closest('[data-pack]');if(e.target.closest('[data-preview-sound]')){playEntrySound(root.querySelector('[name=sound]').value);return;}if(!b||!confirm('Stiker paketi alınsın?'))return;b.disabled=true;try{await api('buySticker',{pack:b.dataset.pack});b.textContent='Alındı';toast('Paket alındı');}catch(e){toast(e.message);b.disabled=false;}});
 root.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;try{await api('appearance',Object.fromEntries(new FormData(f)));toast('Profil effektləri saxlandı');}catch(e){toast(e.message);}finally{b.disabled=false;}});
}
export async function mountNearby(root,api,toast){
 const draw=r=>{
  if(!root.isConnected)return;
  root.innerHTML=`<div class="card pad club-form"><h3>Şəhərinə görə tanışlıq</h3><p class="small muted">Yalnız seçdiyin şəhər paylaşılır. Dəqiq mövqe toplanmır. Digər razılıq vermiş onlayn iştirakçılar səni görə bilər.</p><label>Şəhər<select class="inp" id="club-city">${CITIES.map(c=>`<option ${r.city===c?'selected':''}>${c}</option>`).join('')}</select></label><button class="btn gold" id="club-geo-on">${r.enabled?'Şəhəri yenilə':'Razıyam və qoşul'}</button>${r.enabled?'<button class="btn ghost" id="club-geo-off">Razılığı geri götür</button>':''}</div><div class="card pad"><h3>${r.enabled?'Eyni şəhərdə onlayn':'Qoşulmaq üçün razılıq ver'}</h3>${(r.people||[]).map(p=>`<a class="person" href="#profile/${esc(p.uid)}">${esc(p.nick)} <span class="small muted">Onlayn</span></a>`).join('')||'<div class="empty">Hələ uyğun iştirakçı yoxdur.</div>'}</div>`;
  root.querySelector('#club-geo-on').onclick=()=>call({enabled:true,city:root.querySelector('#club-city').value});const off=root.querySelector('#club-geo-off');if(off)off.onclick=()=>call({enabled:false});
 };
 async function call(p={}){try{draw(await api('nearby',p));}catch(e){toast(e.message);}}await call();
}
export function mountPromo(root,api,toast){root.innerHTML=card('redeem','Promo kod',inp('code','Kod','text','','required maxlength="24"'),'Aktivləşdir');root.addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const r=await api('redeem',{code:e.target.elements.code.value});toast('+'+r.amount+' bal');e.target.reset();}catch(e){toast(e.message);}finally{b.disabled=false;}});}
export function effect(text,type='sparkle'){
 if(type==='none'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const el=document.createElement('div');el.className='club-scene club-scene-'+(['sparkle','confetti','vip','gift'].includes(type)?type:'sparkle');el.setAttribute('aria-live','polite');el.textContent=text;document.body.append(el);setTimeout(()=>el.remove(),1900);
}
export const STICKERS={classic:['☕','😂','❤️','🎉'],party:['🎉','🥳','💃','🎊'],neon:['⚡','🔥','💎','🌈']};
export function stickerBar(form,pack='classic'){
 if(!form||form.querySelector('.club-stickers'))return;
 const wrap=document.createElement('div');wrap.className='club-stickers';
 for(const icon of STICKERS[pack]||STICKERS.classic){const b=document.createElement('button');b.type='button';b.textContent=icon;b.className='club-sticker';b.setAttribute('aria-label','Stiker '+icon);b.onclick=()=>{const t=form.querySelector('input[name=t],textarea[name=t]');if(t){t.value+=icon;t.focus();}};wrap.append(b);}
 form.append(wrap);
}

export function playEntrySound(type){if(type==='none'||!type)return;try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=new C();c.resume().catch(()=>{});const notes=type==='beat'?[220,330,220,440]:[523.25,659.25,783.99];notes.forEach((f,i)=>{const o=c.createOscillator(),g=c.createGain(),t=c.currentTime+i*.12;o.frequency.value=f;o.type='sine';g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.09,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.19);o.connect(g);g.connect(c.destination);o.start(t);o.stop(t+.2);});setTimeout(()=>c.close().catch(()=>{}),1200);}catch{}}
export const stickerMarkup=text=>/^(☕|😂|❤️|🎉|🥳|💃|🎊|⚡|🔥|💎|🌈)$/.test(String(text))?'<span class="club-sticker-bounce">'+esc(text)+'</span>':esc(text);
