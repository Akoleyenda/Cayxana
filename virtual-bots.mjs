// Deterministic, explicitly labelled virtual participants. No network or AI calls.
const MEN = ['Tural','Murad','Elvin','Orxan','Rəşad','Elnur','Səbuhi','Nicat','Fərid','Kənan','Ramin','Emil','Vüsal','Anar','Samir','Rauf','Araz','Cavid','Nurlan','Emin','Tofiq','Elşən','Rüfət','Mətin','İlkin'];
const WOMEN = ['Aysu','Nərmin','Leyla','Aylin','Günel','Sevinc','Nigar','Lalə','Aydan','Fidan','Zəhra','Dəniz','Nəzrin','Aytac','Səbinə','Xədicə','Səma','Nuranə','Fatimə','Nuray','Aysel','Gülay','Mələk','İlahə','İnci'];
const suffix = ['',' ☕',' 🎧',' ✨',' 🌙',' 🍃'];
export const MAX_BOTS = 150;
export function botConfig(raw,timestamp=Date.now()) {
  const x = raw && typeof raw === 'object' ? raw : {};
  const cap = Number.isInteger(x.cap) ? Math.max(0, Math.min(MAX_BOTS,x.cap)) : MAX_BOTS;
  const s=x.schedule, hour=new Date(timestamp+4*3600000).getUTCHours();
  const valid=s?.enabled===true&&Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start>=0&&s.start<24&&s.end>=0&&s.end<=24&&s.start!==s.end;
  const allowed=!valid||(s.start<s.end?hour>=s.start&&hour<s.end:hour>=s.start||hour<s.end);
  return {enabled:x.enabled !== false&&allowed,configuredEnabled:x.enabled!==false,cap,rotate:x.rotate !== false,chat:x.chat !== false,rooms:x.rooms !== false};
}
function hash(x) {
  let h = 2166136261;
  for (const c of String(x)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export const PROFILES = Object.freeze(Array.from({length:MAX_BOTS},(_,i)=>{
  const sex=i%2?'Q':'K', names=sex==='Q'?WOMEN:MEN, n=Math.floor(i/2);
  return Object.freeze({id:'virtual-'+(i+1),nick:names[n%25]+suffix[Math.floor(n/25)],sex,
    ava:[i%8,(i*3)%6,(i*7)%8,(i*5)%8,(i*3)%5,i%4,(i*7)%8].join('.'),
    interest:['Musiqi','Oyunlar','Söhbət','Çay və istirahət'][i%4]});
}));
function customize(p,raw){
  if(!p)return undefined;const o=raw?.profiles?.[p.id];if(!o||typeof o!=='object')return p;
  return {...p,nick:typeof o.nick==='string'&&o.nick.trim()?o.nick.slice(0,30):p.nick,interest:typeof o.interest==='string'&&o.interest.trim()?o.interest.slice(0,50):p.interest,ava:typeof o.ava==='string'&&/^\d{1,2}(\.\d{1,2}){6}$/.test(o.ava)?o.ava:p.ava,reply:typeof o.reply==='string'?o.reply.slice(0,160):'',rules:Array.isArray(o.rules)?o.rules.filter(r=>typeof r?.keyword==='string'&&typeof r?.reply==='string').slice(0,5):[]};
}
export function getBot(id,raw) { return customize(PROFILES.find(p=>p.id===id),raw); }
export function activeBots(raw, timestamp=Date.now()) {
  const cfg=botConfig(raw,timestamp);
  if(!cfg.enabled || !cfg.cap) return [];
  const step=cfg.rotate?Math.floor(timestamp/300000):0;
  const floor=Math.min(100,cfg.cap);
  const count=cfg.rotate?floor+(hash('count:'+step)%(cfg.cap-floor+1)):cfg.cap;
  const start=cfg.rotate?(step*7%MAX_BOTS+MAX_BOTS)%MAX_BOTS:0;
  return Array.from({length:count},(_,i)=>customize(PROFILES[(start+i)%MAX_BOTS],raw));
}
export function roomBots(raw, timestamp, roomId, publicIds) {
  if(!botConfig(raw).rooms) return [];
  const ids=[...new Set(publicIds)].sort();
  if(!ids.includes(roomId)) return [];
  return activeBots(raw,timestamp).filter((b,i)=>i%3===0 && ids[hash(b.id)%ids.length]===roomId);
}
const replies=[
  [/salam|sabahın xeyir|axşamın xeyir/i,['Salam! Xoş gəldin ☕','Salam, xoş söhbətlər!','Salam! Necəsən?']],
  [/necəsən|necesen|nə var|ne var/i,['Yaxşıyam, sağ ol! Sən necəsən?','Hər şey qaydasındadır 🙂','Çay hazır, söhbətə hazıram!']],
  [/musiqi|mahnı|mahni|playlist|rep/i,['Musiqi otaqlarına baxa bilərsən 🎧','Hansı musiqi janrını sevirsən?','Sakit musiqilər yaxşı seçimdir.']],
  [/oyun|domino|nərd|nerd|bura/i,['Oyunlar bölməsində botla məşq edə bilərsən.','Nərd, domino, yoxsa Bura?','Oyunlar üçün Dəhlizə keçə bilərsən.']],
  [/bot|robot|kimsən|kimsen/i,['Mən əvvəlcədən yazılmış cavabları olan virtual botam.','Real insan deyiləm, avtomatik söhbət iştirakçısıyam.']],
  [/sağ ol|sag ol|hələlik|helelik|görüşərik/i,['Hələlik! ☕','Sənə də təşəkkürlər!','Yenə görüşərik!']],
  [/telefon|nömrə|nomre|whatsapp|şəkil|sekil|ünvan|unvan/i,['Mən virtual botam; şəxsi əlaqə məlumatım yoxdur.']]
];
export function botReply(input, id, turn=0, interest='',rules=[]) {
  const t=String(input).toLocaleLowerCase('az');
  const rule=rules.find(r=>r.keyword.trim()&&t.includes(r.keyword.toLocaleLowerCase('az')));if(rule)return rule.reply.slice(0,160);
  const style=String(interest).toLocaleLowerCase('az');
  const themed=style.includes('musiqi')?['Virtual musiqi köməkçisiyəm. Playlistə baxa bilərsən 🎧','Bir janr seç: Pop, Rep və ya Caz?']:style.includes('oyun')?['Oyun ssenari botuyam. Viktorina və ya nərd seçək?','Oyun yaradıcısında öz viktorinanı sına!']:style.includes('söhbət')?['Mən virtual söhbət botuyam. Hansı mövzunu seçirsən?','Mövzulu icmalarda yazılanları müzakirə edə bilərsən.']:['Virtual çayxana köməkçisiyəm ☕','Terras və çimərlik icmalarına baxa bilərsən.'];
  const options=replies.find(([re])=>re.test(t))?.[1] || themed || ['Bu mövzunu tam başa düşmədim. Musiqi və ya oyunlardan danışaq?','Mən sadə ssenari botuyam. Sualını başqa cür yaza bilərsən?','Çayxanada musiqi və oyun bölmələrinə də baxa bilərsən.'];
  return options[hash(id+':'+turn+':'+t)%options.length];
}
