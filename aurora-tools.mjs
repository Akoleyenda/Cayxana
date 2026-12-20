import { AURORA_GAMES, records } from './aurora-games.mjs';
// All these preferences are private to this browser/account. Never award server balances.
export const readLocal=(uid,key,fallback)=>{try{return JSON.parse(localStorage.getItem('cx-a:'+uid+':'+key)||'null')??fallback}catch{return fallback}};
export const writeLocal=(uid,key,value)=>{try{localStorage.setItem('cx-a:'+uid+':'+key,JSON.stringify(value));return true}catch{return false}};
export function saveMessage(uid,cid,m,nick){if(m.once||m.voice)return false;const all=readLocal(uid,'saved',[]).filter(x=>x.id!==m.id||x.cid!==cid);return writeLocal(uid,'saved',[{cid,id:m.id,text:String(m.text).slice(0,500),nick,ts:m.ts},...all].slice(0,150))}
export const alias=(uid,other,nick)=>readLocal(uid,'alias:'+other,'')||nick;
export function themeFor(uid){const v=readLocal(uid,'theme','aurora');return ['aurora','ocean','rose','classic'].includes(v)?v:'aurora'}
export function mountTools(root,uid,notify,mode='all'){
 const node=(tag,text,parent=root)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el};
 const card=(title)=>{const c=node('section');c.className='card pad club-stack';node('h3',title,c);return c};
 const btn=(p,label,fn)=>{const b=node('button',label,p);b.type='button';b.className='btn ghost';b.onclick=fn;return b};
 function draw(){root.replaceChildren();
 if(mode==='all'){const c=card('Görünüş');node('p','Rəng palitrası yalnız bu cihazda dəyişir. Profilin mövcud Music Soul görünüşü qorunur.',c).className='small muted';for(const [k,n] of [['aurora','Aurora'],['ocean','Okean'],['rose','Gün batımı'],['classic','Əvvəlki dizayn']])btn(c,n+(themeFor(uid)===k?' ✓':''),()=>{if(writeLocal(uid,'theme',k)){document.body.dataset.aurora=themeFor(uid);draw()}else notify('Yadda saxlamaq olmadı')});
 const r=card('Oyun rekordlarım');const data=records(uid);for(const [id,n] of Object.entries(AURORA_GAMES)){const a=node('a',n+' · '+(data[id]?.best||0)+' xal · səviyyə '+(1+Math.floor((data[id]?.xp||0)/30)),r);a.href='#arcade/'+id;a.className='btn ghost'}node('p','Rekordlar bu cihazda saxlanılır; ümumi reytinqə və bala təsir etmir.',r).className='small muted';
 const badges=card('100 oyun nişanı');let unlocked=0;for(const id of Object.keys(AURORA_GAMES))unlocked+=Math.min(10,Math.floor((data[id]?.xp||0)/30));node('b',unlocked+' / 100 açılıb',badges);const details=node('details',null,badges);node('summary','Bütün nişanlar',details);for(const [id,n] of Object.entries(AURORA_GAMES)){const line=node('div',null,details);line.className='aur-post';node('b',n,line);const grid=node('div',null,line);grid.className='aur-badges';for(let i=1;i<=10;i++){const earned=(data[id]?.xp||0)>=30*i;const b=node('span',(earned?'🏅':'🔒')+' '+i,grid);b.title=n+' · '+30*i+' təcrübə xalı';b.className=earned?'earned':'locked'}}node('p','Nişanlar şəxsi oyun nəticələrinə bağlıdır. Server mükafatı deyil.',badges).className='small muted';
 const music=card('Sevdiyim ifaçılar');const list=readLocal(uid,'artists',[]);for(const name of list){btn(music,name+' ×',()=>{writeLocal(uid,'artists',list.filter(x=>x!==name));draw()})}const f=node('form','',music);f.className='club-form';const inp=node('input','',f);inp.className='inp';inp.placeholder='İfaçının adı';inp.maxLength=80;const add=node('button','Əlavə et',f);add.className='btn gold';f.onsubmit=e=>{e.preventDefault();const n=inp.value.trim();if(n&&list.length<50&&!list.includes(n)){if(writeLocal(uid,'artists',[...list,n]))draw();else notify('Yadda saxlamaq olmadı')}};
 const p=card('Şəxsi musiqi zövqü');const sel=node('select','',p);sel.className='inp';for(const n of ['Seçilməyib','Pop','Rep','Rok','Caz','Muğam','Elektron','Klassik','Qarışıq']){const o=node('option',n,sel);o.value=n}sel.value=readLocal(uid,'genre','Seçilməyib');sel.onchange=()=>{if(!writeLocal(uid,'genre',sel.value))notify('Yadda saxlamaq olmadı')};
 }
 const c=card('Saxladığım mesajlar');const messages=readLocal(uid,'saved',[]);if(!messages.length)node('p','Mesaja toxun və Saxla seç.',c).className='muted';for(const m of messages){const row=node('div','',c);row.className='aur-saved';node('b',m.nick,row);node('p',m.text,row);btn(row,'Sil',()=>{writeLocal(uid,'saved',messages.filter(x=>x.id!==m.id||x.cid!==m.cid));draw()})}
 }
 draw();
}
