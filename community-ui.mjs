// Account-backed Aurora community center; UI never writes shared data directly.
const GENRES={pop:'Pop',rap:'Rep',rock:'Rok',jazz:'Caz',mugham:'Muğam',electronic:'Elektron',classic:'Klassik',other:'Digər'};
const PLACES={street:'🌆',terrace:'🌙',beach:'🌊',boutique:'🛍',cinema:'🎬',exhibition:'🖼',studio:'🎙',picnic:'🌿',gallery:'🎨',library:'📚',pop:'🎵',rap:'🎤',rock:'🎸',jazz:'🎷',mugham:'🎶',electronic:'🎛',classic:'🎻'};
const texts={street:'Gündəlik söhbət',terrace:'Axşam söhbəti',beach:'Sakit musiqi və istirahət',boutique:'Stil ideyaları',cinema:'İcazəli video və film tövsiyələri',exhibition:'Sərgi müzakirələri',studio:'Mahnı və səs ideyaları',picnic:'Dostlarla söhbət',gallery:'Orijinal yaradıcılıq paylaşımı',library:'Kitab tövsiyələri'};
const stamp=t=>Number.isFinite(t)?new Date(t).toLocaleString('az-AZ',{dateStyle:'short',timeStyle:'short'}):'—';
const vidOk=v=>/^[\w-]{11}$/.test(v);
const price=(p,c)=>p==null?'Qiymət qeydə alınmayıb':c==='azn'?(p/100).toFixed(2)+' ₼':p+' bal';
export function parseVideo(v){v=String(v||'').trim();if(vidOk(v))return v;try{const u=new URL(v);if(u.protocol!=='https:')return '';let id='';if(u.hostname==='youtu.be')id=u.pathname.split('/')[1];else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)){id=u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|embed)\/([\w-]{11})$/)?.[1]}return vidOk(id||'')?id:''}catch{return ''}}
export function mountCommunity(root,api,toast,user,mode,initial){
 let dead=false,busy=false,serial=0,active=initial||'',tab='list',genre='all';
 const call=(action,body={})=>api('aur:'+action,body);
 const el=(tag,content,parent=root,cls)=>{const n=document.createElement(tag);if(content!==null&&content!==undefined)n.textContent=content;if(cls)n.className=cls;parent.append(n);return n};
 const card=(title,p=root)=>{const c=el('section',null,p,'card pad club-stack');if(title)el('h3',title,c);return c};
 const small=(p,t)=>el('p',t,p,'small muted');
 const button=(p,t,fn,kind='ghost')=>{const b=el('button',t,p,'btn '+kind);b.type='button';b.onclick=fn;return b};
 const field=(p,label,name,type='text',max=120)=>{const l=el('label',label,p,'f aur-field');const i=el(type==='textarea'?'textarea':'input',null,l,'inp');if(type!=='textarea')i.type=type;i.name=name;i.required=true;if(type==='text'||type==='textarea')i.maxLength=max;return i};
 const select=(p,label,opts)=>{const l=el('label',label,p,'f aur-field');const s=el('select',null,l,'inp');for(const [k,v] of Object.entries(opts)){const o=el('option',v,s);o.value=k}return s};
 const form=(p,t,fn)=>{const f=el('form',null,p,'club-form');f.onsubmit=e=>{e.preventDefault();act(()=>fn(f),t,f)};return f};
 const submit=(f,t)=>{const b=el('button',t,f,'btn gold');b.type='submit';return b};
 const link=(p,label,href)=>{const a=el('a',label,p,'btn ghost sm');a.href=href;return a};
 const video=(p,id,sec=0)=>{if(vidOk(id)){const a=link(p,'▶ YouTube-da aç', 'https://www.youtube.com/watch?v='+id+(sec?'&t='+sec+'s':''));a.target='_blank';a.rel='noopener noreferrer'}};
 async function act(fn,msg,form){if(busy||dead)return;busy=true;const b=form?.querySelector('button[type=submit]');if(b)b.disabled=true;try{await fn();if(dead)return;toast(msg||'Yadda saxlanıldı');await draw()}catch(e){if(!dead)toast(e.message)}finally{busy=false;if(b)b.disabled=false}}
 const remove=(p,action,body)=>button(p,'Sil',()=>{if(confirm('Bu paylaşım silinsin?'))act(()=>call(action,body),'Silindi')});
 async function draw(){
 const seq=++serial;if(dead||!root.isConnected)return;
 const old=root.querySelector('.aur-load-error');old?.remove();if(!root.children.length)el('div','Yüklənir…',root,'muted');
 try{
 if(mode==='music'){
 const d=await call('music');if(dead||seq!==serial||!root.isConnected)return;root.replaceChildren();
 const nav=el('div',null,root,'aur-tabs');for(const [id,label] of [['list','Playlist'],['top','Gündəlik Top 20'],['events','Radio təqvimi']]){const b=button(nav,label,()=>{tab=id;draw()},tab===id?'gold':'ghost');if(id==='events'&&b)b.dataset.featureKey='radio';}
 if(tab==='events'){
 const c=card('Radio şou planı');small(c,'Tədbir elanı və öz açıq musiqi/səsli otağına keçid. Avtomatik mahnı üçün DJ radio planından istifadə et.');const f=form(c,'Tədbir yaradıldı',f=>call('event',{title:f.title_.value,text:f.desc.value,when:new Date(f.when.value).getTime(),room:f.room_.value.trim(),voice:f.voice_.value.trim()}));field(f,'Tədbirin adı','title_','text',80);field(f,'Vaxt','when','datetime-local');field(f,'Proqram','desc','textarea',300);field(f,'Musiqi otağı ID-si (istəyə bağlı)','room_','text',128).required=false;field(f,'Səsli otaq ID-si (istəyə bağlı)','voice_','text',128).required=false;submit(f,'Tədbir elan et');
 for(const e of d.events||[]){const r=card(e.title);el('b',stamp(e.when),r);small(r,e.nick+' · '+e.text);if(e.mine||user.moderator)remove(r,'removeMusic',{type:'events',id:e.id});}return;
 }
 if(tab==='list'){
 const c=card('Ortaq playlist');small(c,'Mahnının YouTube linkini əlavə et. Adı və həsr etdiyin mətn hamıya görünəcək.');
 const f=form(c,'Mahnı əlavə edildi',f=>{const vid=parseVideo(f.url.value);if(!vid)throw Error('YouTube linki düzgün deyil');return call('song',{vid,title:f.title_.value,genre:f.querySelector('select').value,dedication:f.dedication.value})});
 field(f,'Mahnı linki','url');field(f,'Mahnının adı','title_');select(f,'Janr',GENRES);const de=field(f,'Həsr et (istəyə bağlı)','dedication');de.required=false;submit(f,'Playlistə əlavə et');
 }
 const sel=select(root,'Janr',{all:'Hamısı',...GENRES});sel.value=genre;sel.onchange=()=>{genre=sel.value;draw()};
 const songs=(d.songs||[]).filter(s=>genre==='all'||s.genre===genre);const list=tab==='top'?[...songs].sort((a,b)=>b.votes-a.votes||b.at-a.at).slice(0,20):songs;
 if(!list.length)small(root,'Hələ mahnı əlavə edilməyib.');
 for(const [i,s] of list.entries()){const r=card((tab==='top'?(i+1)+'. ':'')+s.title);small(r,(GENRES[s.genre]||'Digər')+' · '+s.nick+' · '+s.votes+' son 24 saat səsi');if(s.dedication)el('p','💌 '+s.dedication,r);const line=el('div',null,r,'aur-tabs');video(line,s.id);button(line,(s.mine?'♥':'♡')+' '+s.votes,()=>act(()=>call('vote',{vid:s.id}),'Səs yeniləndi'));button(line,'Şərhlər',()=>{active=active===s.id?'':s.id;draw()});if(s.by===user.uid||user.moderator)remove(line,'removeMusic',{type:'songs',id:s.id});
 if(active===s.id){const comm=el('div',null,r,'club-stack');small(comm,'Şərh üçün mahnının saniyəsini yaz.');const f=form(comm,'Şərh göndərildi',f=>call('comment',{vid:s.id,text:f.text_.value,second:Number(f.second.value)}));const sec=field(f,'Saniyə','second','number');sec.min=0;sec.max=86400;sec.value=0;field(f,'Şərh','text_','textarea',250);submit(f,'Göndər');call('comments',{vid:s.id}).then(res=>{if(!comm.isConnected||dead)return;for(const m of res.comments||[]){const row=el('div',null,comm,'aur-post');el('b',m.nick+' · '+Math.floor(m.second/60)+':'+String(m.second%60).padStart(2,'0'),row);el('p',m.text,row);video(row,s.id,m.second);if(m.mine||user.moderator)remove(row,'removeMusic',{type:'comments',id:m.id,vid:s.id})}}).catch(e=>{if(comm.isConnected)small(comm,e.message)});}
 }
 }else if(mode==='world'){
 const conf=await call('spaces');if(dead||seq!==serial||!root.isConnected)return;
 const spaces=conf.spaces||{};if(active&&!Object.hasOwn(spaces,active))active='';
 root.replaceChildren();if(!active){small(root,'Mövzulu ictimai icmalar: paylaşım et, musiqi və ideya müzakirə et.');const grid=el('div',null,root,'aur-world-grid');for(const [id,name] of Object.entries(spaces)){const b=el('button',null,grid,'card aur-place');b.type='button';el('span',PLACES[id]||'🎵',b,'aur-place-icon');el('b',name,b);if(texts[id])el('small',texts[id],b);b.onclick=()=>{active=id;draw()}}return;}
 const info=card((PLACES[active]||'🎵')+' '+spaces[active]);button(info,'‹ Bütün icmalar',()=>{active='';draw()});small(info,'Yazdıqların və nickin bu icmada görünəcək. Yalnız paylaşmağa icazən olan məzmunu yerləşdir.');
 const f=form(info,'Paylaşım əlavə edildi',f=>{const raw=f.video_.value.trim(),vid=raw?parseVideo(raw):'';if(raw&&!vid)throw Error('YouTube linki düzgün deyil');return call('post',{space:active,text:f.text_.value,vid})});field(f,'Paylaşım','text_','textarea',500);field(f,'YouTube linki (istəyə bağlı)','video_').required=false;submit(f,'Paylaş');
 const d=await call('posts',{space:active});if(dead||seq!==serial||!root.isConnected)return;
 for(const p of [...d.posts||[]].reverse()){const row=card(null);el('b',p.nick,row);small(row,stamp(p.at));el('p',p.text,row,'aur-plain');if(p.vid)video(row,p.vid);if(p.mine||user.moderator)remove(row,'removePost',{space:active,id:p.id})}if(!d.posts?.length)small(root,'İlk paylaşımı sən et.');
 }else if(mode==='profile'){
 const d=await call('profile');if(dead||seq!==serial||!root.isConnected)return;root.replaceChildren();const c=card('Profilin musiqi kartı');small(c,'Bu sahələr profilində ictimai görünəcək. Boş saxlayıb silə bilərsən.');
 const f=form(c,'Profil kartı yadda saxlanıldı',f=>call('profile',{save:true,greeting:f.greeting.value,genre:f.querySelector('select').value,artists:f.artists.value}));const greeting=field(f,'Ziyarətçilərə salam','greeting','text',120);greeting.required=false;greeting.value=d.profile?.greeting||'';const g=select(f,'Musiqi janrı',{'':'Seçilməyib',...GENRES});g.value=d.profile?.genre||'';const art=field(f,'Sevdiyin ifaçılar','artists','text',120);art.required=false;art.value=d.profile?.artists||'';submit(f,'Profilimdə göstər');
 }else if(mode==='mine'){
 const d=await call('mine');if(dead||seq!==serial||!root.isConnected)return;root.replaceChildren();
 const c=card('Təklif göndər');small(c,'Təklifini yalnız idarəçilər görür.');const f=form(c,'Təklif göndərildi',f=>call('suggest',{text:f.text_.value}));field(f,'Təklifin','text_','textarea',500).minLength=5;submit(f,'Adminə göndər');
 const sc=card('Təkliflərim');for(const x of [...d.suggestions||[]].reverse()){el('p',x.text,sc,'aur-plain');small(sc,stamp(x.at)+' · '+({pending:'Gözləyir',accepted:'Qəbul edildi',rejected:'Rədd edildi'}[x.status]||x.status))}if(!d.suggestions?.length)small(sc,'Təklif yoxdur.');
 const p=card('Premium alış tarixçəm');for(const r of d.purchases||[]){const item=el('div',null,p,'aur-post');el('b',(user.catalog?.[r.service]?.name||r.service),item);small(item,stamp(r.at)+' · '+price(r.price,r.currency))}if(!d.purchases?.length)small(p,'Alış qeydə alınmayıb.');
 }else if(mode==='admin'){
 const d=await call('admin');if(dead||seq!==serial||!root.isConnected)return;root.replaceChildren();
 if(d.admin){const c=card('Admin tapşırıqları');const f=form(c,'Tapşırıq əlavə edildi',f=>call('task',{text:f.text_.value}));field(f,'Yeni tapşırıq','text_','text',220);submit(f,'Əlavə et');for(const t of d.tasks||[]){const row=el('div',null,c,'aur-post');el('b',t.text,row);button(row,t.done?'✓ Tamamlandı':'Tamamla',()=>act(()=>call('taskDone',{id:t.id,done:!t.done}),'Tapşırıq yeniləndi'))}const des=card('Dizayn tarixçəsi');small(des,'Admin PRO-da saxlanan son rəng dəyişikliyini geri qaytarır.');button(des,'Əvvəlki dizaynı qaytar',()=>{if(confirm('Son admin dizayn dəyişikliyi geri qaytarılsın?')&&confirm('Bütün istifadəçilər üçün təsdiqlə'))act(()=>call('designRestore',{confirm:true}),'Dizayn geri qaytarıldı')});}
 if(d.moderator){const c=card('İstifadəçi təklifləri');for(const s of d.suggestions||[]){const r=el('div',null,c,'aur-post');el('p',s.text,r,'aur-plain');small(r,s.owner+' · '+stamp(s.at)+' · '+s.status);for(const [k,t] of [['accepted','Qəbul et'],['rejected','Rədd et']])button(r,t,()=>act(()=>call('suggestStatus',{owner:s.owner,id:s.id,status:k})));}if(!d.suggestions?.length)small(c,'Təklif yoxdur.');}
 if(d.operator){const c=card('Virtual bot aktivlik cədvəli');small(c,'Bakı vaxtı (UTC+4). Virtual iştirakçılar yalnız seçilmiş saat aralığında aktiv görünəcək. Gecəni keçən aralıq mümkündür.');const f=form(c,'Cədvəl saxlandı',f=>call('botSchedule',{enabled:f.enabled.checked,start:Number(f.start.value),end:Number(f.end.value)}));const label=el('label',null,f,'aur-field');const check=el('input',null,label);check.type='checkbox';check.name='enabled';check.checked=!!d.botSchedule?.enabled;el('span','Cədvəli aktivləşdir',label);const start=field(f,'Başlanğıc saatı (0–23)','start','number');start.min=0;start.max=23;start.value=d.botSchedule?.start??0;const end=field(f,'Son saat (0–24)','end','number');end.min=0;end.max=24;end.value=d.botSchedule?.end??24;submit(f,'Yadda saxla');}
 if(d.finance){const c=card('Qiymət dəyişikliklərinin tarixçəsi');for(const p of d.prices||[]){const r=el('div',null,c,'aur-post');el('b',p.detail?.id||'Xidmət',r);small(r,stamp(p.ts)+' · '+p.uid);el('p',JSON.stringify(p.detail),r,'aur-plain small');}if(!d.prices?.length)small(c,'Qeyd yoxdur.');const a=card('Mövcud maliyyə audit qeydləri');small(a,'Son audit qeydləri; bütün balans əməliyyatlarını əhatə etmir.');for(const l of d.audit||[]){el('b',l.kind,a);small(a,stamp(l.ts)+' · '+JSON.stringify(l.detail||{}));}}
 }
 }catch(e){if(!dead&&seq===serial&&root.isConnected){root.replaceChildren();const c=card('Məlumat yüklənmədi');small(c,e.message);button(c,'Yenidən yoxla',draw)}}}
 draw();return()=>{dead=true;serial++};
}
