// Premium catalog: cosmetic services and consent-preserving alternatives.
const item=(name,icon,desc,bal,azn,days=30,kind='effect',field='',options=[])=>({name,icon,desc,bal,azn,days,kind,field,options});
export const CATALOG=Object.freeze({
 nickSecure:item('Nickini təhlükəsiz et','🔐','Görünən ləqəbin növbəti dəyişmələrində təzə giriş tələb olunsun.',300,null,0,'lock'),
 mega:item('Mega Nick','💎','Parlaq neon ləqəb.',250,50,30,'effect','nick',['mega']),
 super:item('Super Nick','⚡','Şimşək effektli ləqəb.',250,50,30,'effect','nick',['super']),
 readyLong:item('Hazır uzun nicklər','✒️','Hazır bəzəkli görünən ləqəb seç.',500,100,30,'select','display',['☕ Gecənin Səsi','✦ Xəzər Ulduzu','🌙 Bakı Gecəsi','♡ Musiqi Ruhum','★ Çayxana Ulduzu']),
 longNick:item('Uzun Nick al','🖋️','Görünən ləqəb: 3–45 simvol. Giriş adı dəyişmir.',1000,200,30,'text','display'),
 fancyFont:item('Fərqli yazı','𝓐','Profil və ləqəb üçün fərqli şrift.',350,100,30,'select','font',['serif','italic','bold']),
 announce:item('Təbrik elanı yerləşdir','🎉','Admin təsdiqindən sonra Dəhlizdə görünəcək təbrik.',1500,300,1,'request','announcement'),
 clearIgnore:item('Hərkəsi iqnordan çıxart','🔓','Yalnız öz blok siyahını təmizlə.',0,0,0,'safe','clearIgnore'),
 antiIgnore:item('Anti-iqnor sistemi','🛡️','Blok siyahısı və ünsiyyətə nəzarət. Başqasının blokunu keçmir.',0,0,0,'safe','controls'),
 gold:item('Gold User','👑','Qızılı ad və nişan.',1000,200,30,'effect','gold'),
 nickColor:item('Rəngli Nick düzəlt','🌈','İstədiyin rəngi seç.',400,100,30,'color','nickColor'),
 nickOrder:item('Rəngli Nick sifariş et','🎨','İki rəngli animasiya.',700,150,30,'colors','gradient'),
 username:item('İstifadəçi adını dəyiş','👤','Görünən adı dəyiş; təhlükəsizlik üçün giriş nicki qalır.',500,100,0,'text','display'),
 status:item('Statusu dəyiş','💬','Fərqli, vurğulu premium status.',250,50,30,'text','status'),
 vip:item('VIP rütbə al','👑','VIP üstünlükləri və nişanı.',2500,500,30,'vip'),
 moder:item('Moder rütbə','🛡️','Moderator olmaq üçün adminə müraciət. Səlahiyyət satılmır.',0,0,0,'request','moder'),
 invisible:item('Nicki görünməz et','👻','Onlayn siyahısında görünüşü gizlət; admin nəzarəti qalır.',600,100,30,'effect','hide'),
 immunity:item('Tam toxunulmazlıq','🧘','İqnor və şəxsi məxfilik ayarları. Ban və moderasiyadan immunitet vermir.',0,0,0,'safe','controls'),
 messageColor:item('Rəngli yazı','📝','Şəxsi söhbətdə emoji olmayan mesajların rəngli görünüşü.',350,100,30,'color','messageColor'),
 marriage:item('Çatdan evlənmək','💍','Razılıqlı cütlük təklifi; qarşı tərəf qəbul etməlidir.',0,0,0,'request','marriage'),
 unban:item('Ban edilmiş ləqəbə baxış','📋','Adminə pulsuz ban apellyasiyası. Ban avtomatik açılmır.',0,0,0,'safe','appeal'),
 privateUser:item('Tam məxfi istifadəçi','🌙','Onlayn görünüşü və profildə şəhər/yaş göstəricisini gizlət.',800,150,30,'effect','private'),
 decorated:item('Bəzəkli Nick dəyişdirmək','✨','Bəzəkli görünən ləqəb və neon effekt.',700,200,30,'text','decorated'),
 infoColor:item('İnfonu rəngarəng bəzə','🎨','Profil məlumatlarının vurğu rəngi.',450,150,30,'color','infoColor'),
 personalSign:item('Şəxsi nişan al','🏅','Profilində seçilmiş nişanı göstər.',350,50,30,'select','sign',['☕','🌟','🎧','💎','🦋','🎮','🌙']),
 infoBackground:item('Şəxsi info fon al','🌌','Profil məlumatlarına fərdi fon.',400,50,30,'select','profileBg',['aurora','ocean','rose','night']),
 clearInfoIgnore:item('Hərkəsi info iqnordan çıxart','🔓','Öz blok siyahını idarə et; heç kimin blokunu dəyişmir.',0,0,0,'safe','clearIgnore'),
 infoAntiIgnore:item('İnfo anti-iqnor sistemi','🛡️','Öz profil məxfilik ayarları və blok siyahısı.',0,0,0,'safe','controls'),
 exclusive:item('Eksklüziv Nick','👑','Eksklüziv qızılı animasiya.',900,350,30,'effect','nick',['exclusive']),
 transfer:item('Dostuna AZN göndər','🎁','Daxili AZN krediti köçürmək üçün adminə müraciət; müraciət zamanı balans çıxılmır.',0,0,0,'request','transfer'),
 removeChat:item('Çatdan xaric et','🚪','Yalnız öz otağında mövcud moderator qaydaları ilə iştirakçını çıxart.',0,0,0,'safe','room')
});
export const safeKinds=['safe','request'];
export function configFor(id,overrides={}){const x=CATALOG[id];if(!x)return null;const o=overrides?.[id]||{};const price=(v,f)=>v===null?null:Number.isSafeInteger(v)&&v>=0?v:f;const editable=x.kind!=='safe';const bal=editable?price(o.bal,x.bal):0,azn=editable?price(o.azn,x.azn):0;return {...x,bal,azn,days:Number.isInteger(o.days)&&o.days>=0&&o.days<=365?o.days:x.days,enabled:o.enabled!==false};}
export function active(u,field,t=Date.now()){const p=u?.premium?.[field];return p&&typeof p==='object'&&(p.until===0||p.until>t)?p.value:null;}
export function visibleName(u,t=Date.now()){return active(u,'display',t)||u?.nick||'?';}
export function isHidden(u,t=Date.now()){return !!(active(u,'hide',t)||active(u,'private',t));}
export const STYLE_VALUES={nick:['mega','super','exclusive'],font:['serif','italic','bold'],profileBg:['aurora','ocean','rose','night']};
export function styleClass(u,field,t=Date.now()){const v=active(u,field,t);return STYLE_VALUES[field]?.includes(v)?'premium-'+field+'-'+v:'';}
export const validColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);

// Admin-configured daily cosmetic offer. Server and client share exact integer pricing.
export function dailyOffer(overrides={},schedule,now=Date.now()){
 const d=schedule;if(!d||d.enabled!==true||!Number.isSafeInteger(d.start)||!Number.isSafeInteger(d.end)||now<d.start||now>=d.end||!Number.isInteger(d.percent)||d.percent<5||d.percent>50||!Array.isArray(d.items))return {overrides:overrides||{},id:null,percent:0};
 const ids=[...new Set(d.items)].filter(id=>Object.hasOwn(CATALOG,id)&&!['safe','request','lock'].includes(CATALOG[id].kind)&&configFor(id,overrides).enabled);if(!ids.length)return {overrides:overrides||{},id:null,percent:0};
 const day=Math.floor((now+4*3600000)/86400000)-Math.floor((d.start+4*3600000)/86400000),id=ids[Math.max(0,day)%ids.length],base=configFor(id,overrides);const discounted=v=>v===null||v===0?v:Math.max(1,Math.floor(v*(100-d.percent)/100));return {id,percent:d.percent,overrides:{...(overrides||{}),[id]:{...(overrides?.[id]||{}),bal:discounted(base.bal),azn:discounted(base.azn)}}};
}
