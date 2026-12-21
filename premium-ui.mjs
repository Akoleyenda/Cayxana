import {readLocal,writeLocal} from './aurora-tools.mjs';
import {CATALOG,configFor,active,validColor,dailyOffer} from './premium-catalog.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const price=(v,c)=>v===null?'—':c==='azn'?(v/100).toFixed(2)+' ₼':v.toLocaleString('az')+' bal';
const labels={serif:'Klassik',italic:'İtalik',bold:'Qalın',aurora:'Aurora',ocean:'Xəzər',rose:'Gül',night:'Gecə'};
const btn=(text,action)=>`<button class="btn gold" data-premium="${action}">${text}</button>`;
const input=(name,label,type='text',extra='')=>`<label class="f">${label}<input class="inp" name="${name}" type="${type}" ${extra}></label>`;
function buyForm(id,c,currency){
 let f='';
 if(c.kind==='text')f=input('value',c.field==='status'?'Status':'Görünən ləqəb','text','required maxlength="60"');
 if(c.kind==='select')f=`<label class="f">Seçim<select class="inp" name="value">${c.options.map(v=>`<option value="${esc(v)}">${esc(labels[v]||v)}</option>`).join('')}</select></label>`;
 if(c.kind==='color'||c.kind==='colors')f=input('value','Rəng','color','value="#d9b25f"')+(c.kind==='colors'?input('second','İkinci rəng','color','value="#8c7bff"'):'');
 if(c.kind==='request'){
  if(c.field==='announcement'||c.field==='moder')f=`<label class="f">${c.field==='announcement'?'Təbrik mətni':'Müraciət səbəbi'}<textarea class="inp" name="message" required maxlength="${c.field==='announcement'?150:300}"></textarea></label>`;
  if(c.field==='marriage'||c.field==='transfer')f=input('target','Qarşı tərəfin giriş nicki','text','required maxlength="15"');
  if(c.field==='transfer')f+=input('amount','Daxili AZN kredit məbləği','number','min="0.01" max="500" step="0.01" required');
 }
 return `<form data-premium-buy="${id}" class="club-form"><h3>${esc(c.name)}</h3><p class="small muted">${esc(c.desc)}</p>${f}${!['safe','request','lock'].includes(c.kind)?'<div class="aur-preview aur-full-preview" aria-label="Canlı önizləmə"><small>Profil nümunəsi</small><div class="aur-preview-avatar">☕</div><b data-preview-name></b><p data-preview-status>Bu görünüş yalnız nümunədir.</p><span data-preview-message>Salam! Necəsən?</span></div>':''}<div class="small">Qiymət: ${price(c[currency],currency)}${c.days?' · '+c.days+' gün':''}</div><button class="btn gold">${c.kind==='request'?'Müraciət göndər':'Təsdiqlə və al'}</button><button type="button" class="btn ghost" data-close-premium>Bağla</button></form>`;
}
export async function mountPremiumShop(root,api,toast,getUser,getSettings){
 let currency='bal',filter='',selected=null,config={},requests={},busy=false,onlyFavorites=false,baseConfig={},discount=null,offerId=null,offerPercent=0;
 const uid=getUser().uid;let favorites=readLocal(uid,'shop-favorites',[]);
 const load=async()=>{try{const [r,q]=await Promise.all([api('catalog'),api('listRequests')]);config=r.overrides||{};baseConfig=r.baseOverrides||config;discount=r.discount||null;offerId=r.offer?.id||null;offerPercent=r.offer?.percent||0;requests=q;draw();}catch(e){if(root.isConnected)root.innerHTML='<div class="card pad">'+esc(e.message)+'</div>';}};
 function draw(){
 if(!root.isConnected)return;
 const u=getUser(),all=Object.entries(CATALOG).filter(([id])=>configFor(id,config).enabled);
 root.innerHTML=`<div class="premium-wallet"><div><small>Bal</small><strong>${Number(u.bal||0).toLocaleString('az')}</strong></div><div><small>AZN hesabı</small><strong>${price(u.azn||0,'azn')}</strong></div><a href="#topup" class="btn gold sm">Artır</a></div>
 <div class="tabs premium-currencies"><button class="${currency==='bal'?'on':''}" data-currency="bal">Bal ilə</button><button class="${currency==='azn'?'on':''}" data-currency="azn">AZN ilə</button></div>
 <input class="inp" id="premium-search" placeholder="Xidmət axtar" value="${esc(filter)}" aria-label="Xidmət axtar">
 <button type="button" class="btn ghost sm" data-favorites>${onlyFavorites?'Hamısı':'★ Sevimlilər'}</button><div class="premium-service-list">${all.filter(([id,c])=>(!onlyFavorites||favorites.includes(id))&&(!filter||c.name.toLocaleLowerCase('az').includes(filter.toLocaleLowerCase('az')))).map(([id])=>{
 const c=configFor(id,config),v=c[currency],owned=c.field&&active(u,c.field);
 const special=['safe','request'].includes(c.kind),label=c.kind==='safe'?'Aç':c.kind==='request'?'Müraciət':'Al';
 return `<div class="premium-service"><span class="premium-icon">${esc(c.icon)}</span><div class="grow"><b>${esc(c.name)}</b><div class="small muted">${esc(c.desc)}</div>${id===offerId?`<span class="premium-owned">Günün təklifi −${offerPercent}%</span>`:''}${owned?'<span class="premium-owned">Aktiv</span>':''}</div><button type="button" class="aur-favorite" data-favorite="${id}" aria-label="Sevimli xidmət" aria-pressed="${favorites.includes(id)}">${favorites.includes(id)?'★':'☆'}</button><div class="premium-service-price"><strong>${special&&c.field!=='announcement'?'Pulsuz':price(v,currency)}</strong><button class="btn gl sm" data-item="${id}" ${v===null&&(!special||c.field==='announcement')?'disabled':''}>${label}</button></div></div>`;
 }).join('')||'<div class="empty">Xidmət tapılmadı</div>'}</div>
 <div id="premium-detail" class="card pad" ${selected?'':'hidden'}>${selected?buyForm(selected,configFor(selected,config),currency):''}</div>
 ${requests.partner?`<div class="card pad"><b>💍 Cütlük: ${esc(requests.partner.nick)}</b><button class="btn ghost" data-premium="leave">Ayrıl</button></div>`:''}
 ${Object.entries(requests.incoming||{}).map(([id,r])=>`<div class="card pad"><b>💍 ${esc(r.nick)} cütlük təklifi göndərib</b><div class="grid2"><button class="btn gold" data-respond="yes" data-from="${esc(id)}" data-id="${esc(r.id)}">Qəbul et</button><button class="btn ghost" data-respond="no" data-from="${esc(id)}" data-id="${esc(r.id)}">Rədd et</button></div></div>`).join('')}
 ${Object.keys(requests.own||{}).length?`<div class="card pad"><b>Müraciətlərim</b>${Object.entries(requests.own).map(([id,r])=>`<div class="person"><span class="grow">${esc(id)}</span><span class="small">${({pending:'Gözləyir',accepted:'Qəbul edildi',rejected:'Rədd edildi'})[r.status]||esc(r.status)}</span></div>`).join('')}</div>`:''}
 <button class="btn ghost" data-premium="clearPrivacy">Məxfi görünüşü söndür</button><a class="btn ghost" href="#classicshop">Əvvəlki mağaza</a><a class="btn ghost" href="#promo">Promokod</a>`;
 }
 function paintPreview(){const form=root.querySelector('[data-premium-buy]'),preview=form?.querySelector('.aur-full-preview');if(!preview)return;const c=configFor(form.dataset.premiumBuy,config),name=preview.querySelector('[data-preview-name]'),status=preview.querySelector('[data-preview-status]'),msg=preview.querySelector('[data-preview-message]'),u=getUser();const value=form.elements.value?.value||c.options?.[0]||'',second=form.elements.second?.value;preview.className='aur-preview aur-full-preview';name.className='';name.removeAttribute('style');status.removeAttribute('style');msg.removeAttribute('style');name.textContent=u.nick||'Nümunə';status.textContent='Bu görünüş yalnız nümunədir.';msg.textContent='Salam! Necəsən?';
 if(['display','decorated'].includes(c.field)&&value)name.textContent=value;if(c.field==='decorated')name.classList.add('premium-nick-mega');
 if(c.field==='nick'&&['mega','super','exclusive'].includes(value))name.classList.add('premium-nick-'+value);
 if(c.field==='font'&&['serif','italic','bold'].includes(value))name.classList.add('premium-font-'+value);
 if(c.field==='profileBg'&&['aurora','ocean','rose','night'].includes(value))preview.classList.add('premium-profileBg-'+value);
 if(c.field==='nickColor'&&validColor(value))name.style.color=value;if(c.field==='gradient'&&validColor(value)&&validColor(second)){name.style.background='linear-gradient(90deg,'+value+','+second+')';name.style.backgroundClip='text';name.style.color='transparent'}
 if(c.field==='messageColor'&&validColor(value))msg.style.color=value;if(c.field==='infoColor'&&validColor(value))status.style.color=value;if(c.field==='status')status.textContent=value||'Nümunə status';if(c.field==='sign')name.textContent+=' '+value;if(c.field==='gold'||c.kind==='vip'){name.textContent='👑 '+name.textContent;name.style.color='#ffdd80'}if(['hide','private'].includes(c.field))status.textContent='Məxfi görünüş aktiv olduqda onlayn göstəricin gizlənir.';
 }
 root.addEventListener('input',e=>{if(e.target.id!=='premium-search'){paintPreview();return;}filter=e.target.value;draw();const i=root.querySelector('#premium-search');i.focus();i.setSelectionRange(filter.length,filter.length);});
 root.addEventListener('click',async e=>{
 const fav=e.target.closest('[data-favorite]');if(fav){const id=fav.dataset.favorite;const next=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];if(writeLocal(uid,'shop-favorites',next)){favorites=next;draw()}else toast('Yadda saxlamaq olmadı');return;}if(e.target.closest('[data-favorites]')){onlyFavorites=!onlyFavorites;draw();return;}
 const c=e.target.closest('[data-currency]');if(c){currency=c.dataset.currency;selected=null;draw();return;}
 const item=e.target.closest('[data-item]');if(item){const id=item.dataset.item,s=configFor(id,config);if(!s?.enabled)return;if(s.kind==='safe'){
  if(s.field==='controls'){location.hash='#friends';return;}if(s.field==='room'){location.hash='#rooms';return;}
  if(s.field==='clearIgnore'){if(confirm('Öz iqnor siyahındakı bütün blokları silmək istəyirsən?')){try{await api('clearIgnore',{confirm:true});toast('Öz blok siyahın təmizləndi');}catch(x){toast(x.message);}}return;}
  if(s.field==='appeal'){const message=prompt('Adminə müraciətini yaz');if(message?.trim()){try{await api('appeal',{message});toast('Müraciət göndərildi');await load();}catch(x){toast(x.message);}}return;}
 }else if(s[currency]!==null||(s.kind==='request'&&s.field!=='announcement')){selected=id;draw();paintPreview();root.querySelector('#premium-detail')?.scrollIntoView({behavior:'smooth',block:'center'});}return;}
 if(e.target.closest('[data-close-premium]')){selected=null;draw();return;}
 const response=e.target.closest('[data-respond]');if(response){if(busy)return;busy=true;try{await api('marriageRespond',{from:response.dataset.from,id:response.dataset.id,accept:response.dataset.respond==='yes'});toast('Cavab saxlandı');await load();}catch(x){toast(x.message);}finally{busy=false;}return;}
 const act=e.target.closest('[data-premium]')?.dataset.premium;if(act==='leave'||act==='clearPrivacy'){if(!confirm(act==='leave'?'Cütlüyü ləğv et?':'Məxfi görünüş söndürülsün?'))return;try{await api(act==='leave'?'marriageLeave':'clearPrivacy');toast('Yadda saxlandı');await load();}catch(x){toast(x.message);}}
 });
 root.addEventListener('submit',async e=>{const f=e.target.closest('[data-premium-buy]');if(!f)return;e.preventDefault();if(busy)return;const id=f.dataset.premiumBuy,c=configFor(id,config),d=Object.fromEntries(new FormData(f));if(!c?.enabled)return;
 const payload={id,currency,quote:c[currency],days:c.days,value:c.kind==='colors'?[d.value,d.second]:d.value,operation:f.dataset.operation||crypto.randomUUID(),message:d.message,target:d.target,amount:d.amount?Math.round(Number(d.amount)*100):undefined};f.dataset.operation=payload.operation;
 if(!confirm(c.kind==='request'?'Müraciət göndərilsin?':c.name+' — '+price(c[currency],currency)+'?'))return;busy=true;f.querySelector('button').disabled=true;try{await api(c.kind==='request'?'request':'buy',payload);toast(c.kind==='request'?'Müraciət göndərildi':'Xidmət aktivləşdi');selected=null;await load();}catch(x){toast(x.message);f.querySelector('button').disabled=false;}finally{busy=false;}
 });
 await load();
 return {refresh:()=>{if(!busy&&!selected){const settings=getSettings()||{};baseConfig=settings.premiumCatalog||baseConfig;discount=Object.hasOwn(settings,'premiumDiscount')?settings.premiumDiscount:discount;const o=dailyOffer(baseConfig,discount);config=o.overrides;offerId=o.id;offerPercent=o.percent;draw();}}};
}
export async function mountPremiumAdmin(root,api,toast){
 let data,selected='mega';const load=async()=>{try{data=await api('adminList');draw();}catch(e){if(root.isConnected)root.textContent=e.message;}};
 function draw(){if(!root.isConnected)return;const c=configFor(selected,data.overrides),free=c.kind==='safe'||(c.kind==='request'&&c.field!=='announcement');
 root.innerHTML=`<div class="card pad club-form"><h3>Premium xidmətlər · ${Object.keys(CATALOG).length}</h3><p class="small muted">Bal və AZN qiymətləri ayrı-ayrılıqda dəyişir. Boş qiymət = həmin valyutada satış yoxdur. Təhlükəsizlik və moderasiya müraciətləri pulsuz qalır.</p><label class="f">Xidmət<select id="premium-item-select" class="inp">${Object.entries(CATALOG).map(([k,v])=>`<option value="${k}" ${k===selected?'selected':''}>${esc(v.name)}</option>`).join('')}</select></label>
 <form class="club-form" id="premium-admin-form"><div class="small muted">${esc(c.desc)}</div>${input('bal','Bal qiyməti','number',`value="${c.bal??''}" min="0" max="100000000" ${free?'disabled':''}`)}${input('azn','AZN qiyməti','number',`value="${c.azn===null?'':(c.azn/100).toFixed(2)}" min="0" max="100000" step="0.01" ${free?'disabled':''}`)}${input('days','Müddət, gün (0 = müddətsiz)','number',`value="${c.days}" min="0" max="365" required`)}<label class="club-check"><input type="checkbox" name="enabled" ${c.enabled?'checked':''}> Aktiv</label><button class="btn gold">Yadda saxla</button></form></div>
 <div class="card pad"><h3>Müraciətlər</h3>${(data.requests||[]).map(r=>`<div class="premium-review"><b>${esc(r.nick)} · ${esc(r.kind)}</b><div class="small muted">${esc(r.message||'')}${r.amount?' · '+price(r.amount,'azn'):''}${r.target?' · UID: '+esc(r.target):''}${r.price!=null?' · '+price(r.price,r.currency):''}</div><div class="grid2"><button class="btn gold sm" data-review="accept" data-owner="${esc(r.owner)}" data-kind="${esc(r.kind)}" data-id="${esc(r.id)}">Qəbul</button><button class="btn ghost sm" data-review="reject" data-owner="${esc(r.owner)}" data-kind="${esc(r.kind)}" data-id="${esc(r.id)}">Rədd et</button></div></div>`).join('')||'<div class="empty">Gözləyən müraciət yoxdur</div>'}<p class="small muted">Təbrik qəbul ediləndə qiymət balansdan çıxılır. Digər müraciətlər avtomatik rütbə, ban açma və ya AZN köçürməsi etmir.</p></div><button class="btn ghost" data-refresh-premium>Yenilə</button>`;
 }
 root.addEventListener('change',e=>{if(e.target.id==='premium-item-select'){selected=e.target.value;draw();}});
 root.addEventListener('submit',async e=>{if(e.target.id!=='premium-admin-form')return;e.preventDefault();const f=e.target,read=k=>f.elements[k].value===''?null:Number(f.elements[k].value),b=f.querySelector('button');b.disabled=true;try{await api('adminSave',{id:selected,bal:read('bal'),azn:read('azn')===null?null:Math.round(read('azn')*100),days:Number(f.elements.days.value),enabled:f.elements.enabled.checked});toast('Qiymət yadda saxlandı');await load();}catch(x){toast(x.message);}finally{b.disabled=false;}});
 root.addEventListener('click',async e=>{if(e.target.closest('[data-refresh-premium]'))return load();const b=e.target.closest('[data-review]');if(!b||!confirm('Müraciətə qərar verilsin?'))return;b.disabled=true;try{await api('review',{owner:b.dataset.owner,kind:b.dataset.kind,id:b.dataset.id,decision:b.dataset.review});toast('Qərar saxlandı');await load();}catch(x){toast(x.message);}finally{b.disabled=false;}});
 await load();
}
