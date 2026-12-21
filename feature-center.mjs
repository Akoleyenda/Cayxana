// Shared allowlist used by the admin, router, UI and server. No arbitrary setting paths.
import {CATALOG} from './premium-catalog.mjs';
const f=(id,label,group,parent='',note='',storage='')=>({id,label,group,parent,note,storage});
const G={
 social:'Söhbət və sosial',music:'Musiqi və səs',profile:'Profil və görünüş',games:'Oyunlar',world:'Virtual dünya və yaradıcılıq',tools:'Şəxsi alətlər və gündəlik',finance:'Balans və mağaza',bots:'Virtual iştirakçılar',system:'Sayt və bildirişlər',premium:'Premium xidmətlər'
};
const gameNames={xo:'X-O',dama:'Dama',word:'Söz tapma',quiz:'Bilik yarışı',mafia:'Mafiya',pool:'Bilyard',pong:'Ping-pong',stack:'Qüllə',golf:'Mini qolf',race:'Maneəli yarış',bubbles:'Rəngli toplar',tangram:'Tangram',target:'Hədəf idmanı',crossword:'Krossvord',reflex:'Reaksiya',slide:'Sürüşən pazl',domino:'Domino',nard:'Uzun nərd',bura:'Bura'};
export const PLACES={street:'Virtual küçə',terrace:'Terras',beach:'Çimərlik',boutique:'Butik',cinema:'Virtual kino',exhibition:'Sərgi',studio:'Musiqi studiyası',picnic:'Piknik',gallery:'Yaradıcılıq qalereyası',library:'Kitabxana'};
const genres={pop:'Pop',rap:'Rep',rock:'Rok',jazz:'Caz',mugham:'Muğam',electronic:'Elektron',classic:'Klassik'};
const features=[
 f('online','Onlayn istifadəçi siyahısı','social'),f('msgs','Şəxsi mesajlar','social'),f('dm_voice','Səsli mesaj yazmaq','social','msgs'),f('dm_react','Mesaj reaksiyaları və cavab','social','msgs'),f('dm_fx','Mesaj animasiyaları','social','msgs'),f('dm_once','Birdəfəlik mesajlar','social','msgs'),f('dm_pin','Mesaj sancaq etmək','social','msgs'),f('dm_edit','Mesajı redaktə etmək','social','msgs'),f('saved','Mesajı saxla','social','msgs'),f('planmsg','Planlı mesajlar','social','msgs'),f('friends','Dostlar','social'),f('meet','Tanışlıq','social'),f('nearby','Eyni şəhərdə tanışlıq','social'),f('search','Nick axtarışı','social'),
 f('rooms','Musiqi otaqları','music','','Mövcud otaqlar silinmir.','legacy:rooms'),f('room_create','Musiqi otağı yaratmaq','music','rooms'),f('room_chat','Otaqda mətn söhbəti','music','rooms'),f('room_voice','Otaqda mikrofon','music','rooms'),f('room_music','Otaqda mahnı axtarma və əlavə etmə','music','rooms'),f('room_react','Otaq reaksiyaları və səsvermə','music','rooms'),f('room_fav','Sevimli mahnılar','music','rooms'),f('room_plugins','Otaq əlavələri','music','rooms'),f('musicplus','Ortaq playlist','music','rooms'),f('radio','Radio şou planı','music','musicplus'),f('concert','Konsert tədbirləri','music','musicplus'),f('vrooms','Səsli otaqlar','music'),f('vroom_create','Səsli otaq yaratmaq','music','vrooms'),
 f('appearance','Profil effektləri','profile'),f('stickers','Animasiya stikerləri mağazası və istifadəsi','profile','appearance'),f('profile_photo','Profil şəkli yükləmək','profile'),f('profile_avatar','Avatar redaktoru','profile'),f('profile_song','Profil mahnısı','profile'),f('profile_mood','Profil əhvalı','profile'),f('profile_cover','Profil örtüyünü dəyişmək','profile'),f('profileplus','Musiqi profil kartı','profile'),f('album','Profil fotoalbomu','profile'),f('pairalbum','Ortaq fotoalbom','profile','friends'),f('collection','Kosmetik kolleksiya','profile'),f('collection_trade','Kosmetik əşya mübadiləsi','profile','collection'),f('collection_codes','Kosmetik hədiyyə kodu qəbul etmək','profile','collection'),f('gesture','Kamera jesti','profile'),f('mystats','Aktivlik və nailiyyətlər','profile'),
 f('games','Oyunlar bölməsi','games'),f('arcade','Tək oyunlar','games','games'),f('tables','Çoxnəfərlik masalar','games','games'),f('table_create','Oyun masası açmaq','games','tables'),f('table_bot','Masaya avtomatik rəqib əlavə etmək','games','tables'),f('table_chat','Masa söhbəti','games','tables'),f('table_voice','Masada mikrofon','games','tables'),f('table_music','Masada musiqi','games','tables'),f('creator','Viktorina yaradıcısı','games','games'),f('groups','Komandalar','games','games'),
 ...Object.entries(gameNames).map(([id,label])=>f('game_'+id,label,'games',['domino','nard','bura'].includes(id)?'tables':'arcade')),
 f('world','Virtual məkanlar','world'),f('city','3D şəhər','world','world'),f('community','İcma müzakirələri','world','world'),...Object.entries(PLACES).map(([id,label])=>f('place_'+id,label,'world','world')),...Object.entries(genres).map(([id,label])=>f('place_'+id,label+' icması','world','community')),f('studio','Yaradıcılıq studiyası','world'),f('media','Şəxsi media mərkəzi','world'),f('shorts','Qısa videolar','world'),
 f('helper','Virtual köməkçi','tools'),f('remind','Server xatırlatmaları','tools'),f('diagnostics','Xəta köməkçisi','tools'),f('dashboard','Fərdi idarə paneli','tools'),f('extras','Şəxsi mərkəz','tools'),f('watch','Kiçik ekran / saat görünüşü','tools'),f('fal','Fal, taro və bürclər','tools'),f('wheel','Bəxt çarxı','tools'),
 f('bank','Virtual bal bankı və köçürmə','finance'),f('bank_deposit','Banka bal qoymaq','finance','bank'),f('bank_transfer','Bal köçürmək','finance','bank'),f('topup','Yeni AZN artırma sorğusu','finance','','Gözləyən ödənişləri admin yenə təsdiqləyə bilər.'),f('shop','Premium mağaza','finance','','Mövcud alınmış xidmətlər saxlanılır.'),f('classicshop','Klassik mağaza','finance','shop'),f('classic_gifts','Profil hədiyyələri','finance'),f('gift_cards','Yeni bal/AZN hədiyyə kartı','finance','','Ödənilmiş kodlar qəbul edilə bilər.'),f('gift_vip','Yeni VIP hədiyyəsi','finance'),f('bundles','Məhdud premium paket alışı','finance','shop'),f('promo','Promokod aktivləşdirmək','finance'),f('clubvip','Klub VIP paket alışı','finance','shop'),f('campaign','Kampaniya elanları və günlük endirim','finance'),f('top','Top 10 reytinq','finance'),f('bonus','Saatlıq bonus','finance','','','legacy:bonusOn'),
 f('virtual','Virtual iştirakçılar','bots'),f('bot_active','Virtual iştirakçı simulyasiyası','bots','virtual','','bot:enabled'),f('bot_chat','Virtual bot ilə söhbət','bots','bot_active','','bot:chat'),f('bot_rooms','Otaqlarda virtual iştirakçılar','bots','bot_active','','bot:rooms'),f('bot_rotate','Virtual iştirakçıların rotasiyası','bots','bot_active','','bot:rotate'),f('welcome','Xoş gəldin botu','bots','msgs'),
 f('word_filter','Söyüş filtri','system','','Mövcud mətn filtrini açıb-bağlayır.','legacy:filterOn'),f('registration','Yeni qeydiyyat','system','','Mövcud hesablar giriş edə bilər.','legacy:regOpen'),f('tour','İlk giriş bələdçisi','system'),f('install','Tətbiq kimi quraşdırma düyməsi','system'),f('season','Mövsüm dekorasiyası','system'),f('announcements','Dəhliz elanları','system'),f('notices','Admin bildiriş banneri','system'),f('ideas','Yeni təklif göndərmək','system'),
 ...Object.entries(CATALOG).filter(([,x])=>x.kind!=='safe').map(([id,x])=>f('premium_'+id,x.name,'premium','shop','Yalnız yeni alış və müraciət.','premium:'+id))
];
export const GROUPS=G;
export const FEATURES=Object.freeze(Object.fromEntries(features.map(x=>[x.id,Object.freeze(x)])));
export const FEATURE_IDS=Object.freeze(Object.keys(FEATURES));
export const LOCKED=['Giriş və çıxış','Admin idarəetmə paneli','Əsas profil və hesab ayarları','Bloklama və şikayət','Balans və ödəniş tarixçəsi','Alınmış hədiyyəni qəbul etmək','Ödəniş təsdiqi və bankdan vəsait çıxarma','Məlumat silmək və razılığı geri götürmək'];
export function configured(s={},id){
 const x=FEATURES[id];if(!x)return true;
 if(x.storage==='legacy:rooms')return s.meyOn!==false&&s.clubFeatures?.rooms!==false;
 if(x.storage.startsWith('legacy:'))return s[x.storage.slice(7)]!==false;
 if(x.storage.startsWith('bot:'))return s.virtualBots?.[x.storage.slice(4)]!==false;
 if(x.storage.startsWith('premium:'))return s.premiumCatalog?.[x.storage.slice(8)]?.enabled!==false;
 return s.clubFeatures?.[id]!==false;
}
export function enabled(s,id){const d=FEATURES[id];if(!d)return true;return configured(s,id)&&(!d.parent||enabled(s,d.parent))}
export function currentValues(s={}){return Object.fromEntries(FEATURE_IDS.map(id=>[id,configured(s,id)]))}
export function valuesEnabled(values,id){const d=FEATURES[id];return !d||values[id]!==false&&(!d.parent||valuesEnabled(values,d.parent))}
export function tokenFor(s={}){return String(s.featureControl?.revision||0)+':'+FEATURE_IDS.map(id=>configured(s,id)?'1':'0').join('')}
export function validChanges(changes){return !!changes&&typeof changes==='object'&&!Array.isArray(changes)&&Object.keys(changes).length>0&&Object.keys(changes).length<=FEATURE_IDS.length&&Object.entries(changes).every(([id,v])=>Object.hasOwn(FEATURES,id)&&typeof v==='boolean')}
export function patchSettings(s,changes,at=Date.now()){
 if(!validChanges(changes))throw Error('Naməlum funksiya və ya ayar');
 const out={...s,clubFeatures:{...s?.clubFeatures},virtualBots:{...s?.virtualBots},premiumCatalog:{...s?.premiumCatalog}};
 const previous={};
 for(const [id,on] of Object.entries(changes)){
  if(configured(s,id)===on)continue;previous[id]=configured(s,id);const storage=FEATURES[id].storage;
  if(storage==='legacy:rooms'){out.meyOn=on;out.clubFeatures.rooms=on}
  else if(storage.startsWith('legacy:'))out[storage.slice(7)]=on;
  else if(storage.startsWith('bot:'))out.virtualBots[storage.slice(4)]=on;
  else if(storage.startsWith('premium:')){const k=storage.slice(8);out.premiumCatalog[k]={...out.premiumCatalog[k],enabled:on}}
  else out.clubFeatures[id]=on;
 }
 if(!Object.keys(previous).length)return null;
 out.featureControl={revision:(Number.isSafeInteger(s?.featureControl?.revision)?s.featureControl.revision:0)+1,at,previous};return out;
}
export function snapshot(s={}){return{values:currentValues(s),token:tokenFor(s),revision:s.featureControl?.revision||0,at:s.featureControl?.at||0,canUndo:!!Object.keys(s.featureControl?.previous||{}).length}}
const ROUTES={online:'online',msgs:'msgs',chat:'msgs',friends:'friends',search:'search',meet:'meet',nearby:'nearby',rooms:'rooms',room:'rooms',vrooms:'vrooms',vroom:'vrooms',musicplus:'musicplus',radioplan:'radio',concert:'concert',plugins:'room_plugins',appearance:'appearance',profileplus:'profileplus',album:'album',pairalbum:'pairalbum',collection:'collection',gesture:'gesture',mystats:'mystats',games:'games',table:'tables',creator:'creator',groups:'groups',city:'city',world:'world',community:'community',studio:'studio',media:'media',shorts:'shorts',helper:'helper',remind:'remind',diagnostics:'diagnostics',dashboard:'dashboard',extras:'extras',watch:'watch',fal:'fal',wheel:'wheel',bank:'bank',topup:'topup',shop:'shop',classicshop:'classicshop',promo:'promo',campaign:'campaign',top:'top',vbot:'bot_chat',vprofile:'bot_active',planmsg:'planmsg',localplan:'planmsg',saved:'saved',ideas:'ideas'};
export function routeFeatures(name,arg){if(name==='arcade')return ['arcade',...(Object.hasOwn(gameNames,arg)?['game_'+arg]:[])];if(name==='world'||name==='community')return [ROUTES[name],...(Object.hasOwn(PLACES,arg)||Object.hasOwn(genres,arg)?['place_'+arg]:[])];if(name==='bank'||name==='giftspro')return []; // claim/history stays accessible
 return ROUTES[name]?[ROUTES[name]]:[]}
export function routeEnabled(s,name,arg){return routeFeatures(name,arg).every(id=>enabled(s,id))}
export function tableEnabled(s,type){return enabled(s,'tables')&&Object.hasOwn(gameNames,type)&&enabled(s,'game_'+type)}
const C={appearance:'appearance',buySticker:'stickers',nearby:'nearby',redeem:'promo',buyVip:'clubvip','city:move':'city','aur:edit':'dm_edit','aur:music':'musicplus','aur:song':'musicplus','aur:vote':'musicplus','aur:comment':'musicplus','aur:comments':'musicplus','aur:event':'radio','aur:spaces':'community','aur:profile':'profileplus','aur:suggest':'ideas','extra:stats':'mystats','extra:look':'collection','extra:moodSet':'profile_mood','extra:collection':'collection','extra:collect':'collection','extra:redeem':'collection_codes','extra:offer':'collection_trade','extra:groups':'groups','extra:groupCreate':'groups','extra:groupJoin':'groups','extra:quizList':'creator','extra:quizGet':'creator','extra:quizCreate':'creator','extra:quizPlay':'creator','extra:concert':'concert','extra:concertReact':'concert','extra:roomPlugins':'room_plugins','extra:roomSave':'room_plugins','extra:roomVote':'room_plugins','extra:campaigns':'campaign','gift:bundleBuy':'bundles','place:health':'diagnostics'};
export const jobFeature=kind=>kind==='dm'?'planmsg':kind==='reminder'?'remind':kind==='radio'?'radio':null;
export function clubActionFeatures(action,b={}){
 if(action==='nearby'&&b.enabled===false||action==='extra:groupJoin'&&b.join===false)return [];
 if(action==='job:create')return [jobFeature(b.kind)].filter(Boolean);
 if(action==='gift:send')return [b.kind==='vip'?'gift_vip':'gift_cards'];
 if(action==='extra:album'||action==='extra:addPhoto')return [b.scope==='pair'?'pairalbum':'album'];
 if(action==='aur:posts'||action==='aur:post')return ['community','place_'+b.space];
 if(['place:list','place:join','place:post','place:like','place:cinema','place:cinemaControl'].includes(action))return ['world','place_'+b.space];
 return C[action]?[C[action]]:[];
}
export function premiumActionFeatures(action,b={}){if(action==='buy'||action==='request'){const id='premium_'+b.id;return ['shop',...(FEATURES[id]?[id]:[])]}return []}
export function requireFeatures(s,ids){const id=ids.find(id=>FEATURES[id]&&!enabled(s,id));if(id)throw Object.assign(new Error(FEATURES[id].label+' · müvəqqəti bağlıdır'),{status:403,feature:id})}
export function checkClubAction(s,action,b){requireFeatures(s,clubActionFeatures(action,b))}
const ACT={install:'install',wspin:'wheel',mlike:'meet',mpass:'meet',mtab:'meet',msex:'meet',xopen:'msgs',xfx:'dm_fx',fxplay:'dm_fx',xonce:'dm_once',mpin:'dm_pin',mreact:'dm_react',mreply:'dm_react',rec:'dm_voice',avaopen:'profile_avatar',avaset:'profile_avatar',avarnd:'profile_avatar',avasave:'profile_avatar',photochoose:'profile_photo',pmood:'profile_mood',pcover:'profile_cover',psong:'profile_song',rvote:'room_react',rreact:'room_react',rfav:'room_fav',readd:'room_music',rsearch:'room_music',rvoice:'room_voice',vrjoin:'vrooms',vrhand:'vrooms',vrup:'vrooms',fradd:'friends',frok:'friends',ftab:'friends',giftpick:'classic_gifts',giftsend:'classic_gifts',bonus:'bonus',clubvip:'clubvip',buy:'classicshop',balto:'bank_transfer',tbot:'table_bot',tmon:'table_music'};
const FORM={dm:'msgs',rchat:'room_chat',tchat:'table_chat',tnew:'table_create',vrnew:'vroom_create',newroom:'room_create',txsend:'bank_transfer',bankin:'bank_deposit',payreq:'topup',nick:'search',reg:'registration'};
export function actionFeature(act,data={},page=''){if(act==='tsel'&&data.k==='type')return 'game_'+data.v;if(act==='addq')return page==='table'?'table_music':'room_music';if(act==='vjoin')return page==='table'?'table_voice':page==='room'?'room_voice':'vrooms';return ACT[act]||null}
export function formFeature(form,page=''){return form==='yts'?(page==='table'?'table_music':page==='profile'?'profile_song':'room_music'):FORM[form]||null}
