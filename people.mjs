// Dostlar, rastlaşdıqların, bloklananlar, şəxsi yazışma, profil pəncərəsi, qalereya.
import { S, on, emit, now, at, get, set, update, push, remove, onValue, serverTimestamp, query, limitToLast, increment, $, $$, esc, clean, ago, toast, fail, prefs, setPref, ic, av, picTag, getUser, api, shrink, isImg, pickFile, sheet, go, ask, errText, thumb, isVid, A, auth, token, fly } from './core.mjs';
import { currentRoom, mayJoin, members, posOf } from './room.mjs';

const MON = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const when = (t) => { const d = new Date(t), h = d.toTimeString().slice(0, 5); return d.toDateString() === new Date().toDateString() ? 'Bu gün ' + h : `${d.getDate()} ${MON[d.getMonth()]}, ${h}`; };
const cidOf = (o) => [S.uid, o].sort().join('_');
export const friendIds = () => Object.keys(S.friends).filter((f) => S.friends[f] === 'ok');
S.fr = {};
const info = (u) => S.online[u] || S.fr[u] || { nick: S.inbox[u]?.nick || S.met[u]?.nick || (typeof S.ignore[u] === 'string' ? S.ignore[u] : '…'), ph: S.met[u]?.ph };
export function need(ids) { ids.forEach((u) => { if (S.fr[u] === undefined) { S.fr[u] = null; getUser(u).then((x) => { S.fr[u] = x || undefined; if (x) emit('people'); }); } }); }

/* ---------- dostluq ---------- */
export async function addFriend(u) { try { if (S.friends[u] === 'got') return acceptFriend(u); await update(at('/'), { [`friends/${S.uid}/${u}`]: 'sent', [`friends/${u}/${S.uid}`]: 'got' }); toast('Dostluq təklifi göndərildi'); } catch (e) { fail(e); } }
async function acceptFriend(u) { try { await update(at('/'), { [`friends/${S.uid}/${u}`]: 'ok', [`friends/${u}/${S.uid}`]: 'ok' }); toast('Artıq dostsunuz'); } catch (e) { fail(e); } }
async function dropFriend(u) { try { await update(at('/'), { [`friends/${S.uid}/${u}`]: null, [`friends/${u}/${S.uid}`]: null }); } catch (e) { fail(e); } }
async function block(u, nick) { if (!(await ask(`${nick} bloklansın?`, 'Sənə yaza bilməyəcək, mesajlarını və otaqlarını görməyəcəksən.', 'Blokla', true))) return; try { await set(at(`ignore/${S.uid}/${u}`), nick || true); await dropFriend(u); toast('Bloklandı'); } catch (e) { fail(e); } }
const unblock = (u) => set(at(`ignore/${S.uid}/${u}`), null).then(() => toast('Blokdan çıxarıldı')).catch(fail);
async function report(u, nick) { const s = sheet(`<h2>Şikayət et</h2><p class="hint">${esc(nick)} haqqında nə baş verib? Adminə göndəriləcək.</p><form class="col"><textarea name="t" rows="3" maxlength="300" required aria-label="Şikayət"></textarea><button class="btn wide">Göndər</button></form>`, { label: 'Şikayət' }); $('form', s.el).onsubmit = async (e) => { e.preventDefault(); try { await push(at('reports'), { from: S.uid, fromNick: S.me.nick, uid: u, nick, text: clean(e.target.t.value), room: currentRoom(), ts: serverTimestamp() }); s.close(); toast('Şikayət göndərildi'); } catch (x) { fail(x); } }; }

/* ---------- mesaj və dəvət ---------- */
async function sendDm(o, text, x = {}, prev = text) {
  await push(at(`dm/${cidOf(o)}/msgs`), { from: S.uid, text, ts: serverTimestamp(), ...x });
  const nick = (await getUser(o))?.nick || '?';
  update(at('/'), { [`inbox/${S.uid}/${o}/nick`]: nick, [`inbox/${S.uid}/${o}/last`]: 'Sən: ' + prev, [`inbox/${S.uid}/${o}/ts`]: serverTimestamp(), [`inbox/${S.uid}/${o}/unread`]: 0,
    [`inbox/${o}/${S.uid}/nick`]: S.me.nick, [`inbox/${o}/${S.uid}/last`]: prev, [`inbox/${o}/${S.uid}/ts`]: serverTimestamp(), [`inbox/${o}/${S.uid}/unread`]: increment(1), ...(x.inv ? { [`inbox/${o}/${S.uid}/inv`]: { ...x.inv, ts: serverTimestamp() } } : {}) }).catch((e) => console.warn(e));
}
export async function invite(u, rid, n) {
  try { await sendDm(u, 'Otağa dəvət: ' + (n?.title || 'birlikdə dinləyək').slice(0, 120), { inv: { rid, title: (n?.title || '').slice(0, 120), vid: n?.vid || null } }, 'Səni otağa dəvət edir'); toast('Dəvət göndərildi'); return true; }
  catch (e) { toast(/icazə/i.test(errText(e)) ? 'Dəvət çatmadı: bu adam səni bloklamış ola bilər' : errText(e)); return false; }
}

/* ---------- dostlar səhifəsi ---------- */
export function friendsPage(root, sub, tab = 'ok') {
  if (!['ok', 'met', 'block'].includes(tab)) tab = 'ok'; let q = '';
  root.innerHTML = `<div class="page fpage"><div class="findbar"><button class="ib" data-h="back" aria-label="Geri">${ic('back')}</button><label class="find">${ic('search')}<input type="search" placeholder="Nick ilə axtar" autocomplete="off" aria-label="Nick ilə axtar"></label></div><div id="fl"></div></div>
    <nav class="pill">${[['ok', 'user', 'Dostlar'], ['met', 'clock', 'Rastlaşdıqların'], ['block', 'block', 'Bloklananlar']].map(([k, i, l]) => `<a href="#friends/${k}" class="${k === tab ? 'on' : ''}" ${k === tab ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span></a>`).join('')}</nav>`;
  let found = null, ft; const hit = (u) => !q || String(info(u).nick).toLocaleLowerCase('az').includes(q);
  const state = (u) => { const o = S.online[u]; return o ? (o.room && S.rooms?.[o.room] ? `<span class="eq" aria-label="Otaqdadır"><i></i><i></i><i></i></span>` : '<span class="st on" aria-label="Onlayn"></span>') : '<span class="st" aria-label="Oflayn"></span>'; };
  const row = (u, sub2, right = '', act = 'prof') => `<div class="row fr"><button class="avb" data-h="prof" data-u="${esc(u)}" aria-label="Profil">${av(info(u), S.friends[u] === 'ok' ? 'ring' : '')}</button><button class="rowb" data-h="${act}" data-u="${esc(u)}"><div><b>${state(u)}${esc(info(u).nick)}</b><small>${sub2}</small></div></button>${right}</div>`;
  const addBtn = (u) => (u === S.uid || S.friends[u] === 'ok' ? '' : S.friends[u] === 'sent' ? `<button class="ib" data-h="cancel" data-u="${esc(u)}" aria-label="Təklifi geri götür">${ic('wait')}</button>` : `<button class="ib" data-h="add" data-u="${esc(u)}" aria-label="Dost əlavə et">${ic('addu')}</button>`);
  function draw() {
    let h = '';
    if (tab === 'ok') {
      const got = Object.keys(S.friends).filter((u) => S.friends[u] === 'got' && !S.ignore[u]), ok = friendIds(), ix = (u) => S.inbox[u];
      const other = Object.keys(S.inbox).filter((u) => !ok.includes(u) && !S.ignore[u] && ix(u).last && u !== 'cxbot' && u !== S.uid && !u.startsWith('bot'));
      need([...got, ...ok, ...other]);
      const last = (u) => { const x = ix(u); return x?.last ? `${x.unread ? `<b class="un">${x.unread}</b>` : ''}<span class="cut">${esc(x.last)}</span> <i>${ago(x.ts)}</i>` : S.online[u] ? 'Onlayn' : 'Hələ yazışmamısınız'; };
      const by = (a, b) => (ix(b)?.unread ? 1 : 0) - (ix(a)?.unread ? 1 : 0) || (S.online[b] ? 1 : 0) - (S.online[a] ? 1 : 0) || (ix(b)?.ts || 0) - (ix(a)?.ts || 0);
      const G = got.filter(hit), O = ok.filter(hit).sort(by), M = other.filter(hit).sort(by).slice(0, 40);
      if (G.length) h += `<h3>Dostluq təklifləri</h3>` + G.map((u) => row(u, 'Səninlə dost olmaq istəyir', `<button class="btn sm" data-h="yes" data-u="${esc(u)}">Qəbul et</button><button class="ib" data-h="no" data-u="${esc(u)}" aria-label="Rədd et">${ic('x')}</button>`)).join('');
      h += O.map((u) => row(u, last(u), '', 'chat')).join('');
      if (M.length) h += `<h3>Digər mesajlar</h3>` + M.map((u) => row(u, last(u), addBtn(u), 'chat')).join('');
      if (!h && !q) h = `<div class="blank">${ic('people')}<h2>Hələ dostun yoxdur</h2><p>Yuxarıda nick ilə axtar və ya otaqda rastlaşdığın adamları əlavə et.</p><a class="btn" href="#friends/met">Rastlaşdıqlarına bax</a></div>`;
    } else if (tab === 'met') {
      const m = Object.entries(S.met).filter(([u, x]) => x?.m && !S.ignore[u]).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0)).map(([u]) => u).slice(0, 60);
      h = m.filter(hit).map((u) => row(u, ago(S.met[u].ts) + ' · eyni otaqda idiniz', addBtn(u))).join('') || (q ? '' : `<div class="blank">${ic('clock')}<h2>Siyahı boşdur</h2><p>Eyni otaqda olduğun adamlar burada görünəcək.</p><a class="btn" href="#home">Otaqlara bax</a></div>`);
    } else {
      const b = Object.keys(S.ignore); need(b);
      h = b.filter(hit).map((u) => row(u, 'Sənə yaza bilməz', `<button class="btn sm ghost" data-h="unblock" data-u="${esc(u)}">Blokdan çıxar</button>`)).join('') || (q ? '' : `<div class="blank">${ic('block')}<h2>Heç kimi bloklamamısan</h2></div>`);
    }
    if (q) { const on = Object.keys(S.online).filter((u) => u !== S.uid && S.friends[u] !== 'ok' && String(S.online[u].nick || '').toLocaleLowerCase('az').includes(q)).slice(0, 15), all = [...new Set([...(found ? [found] : []), ...on])].filter((u) => u !== S.uid && S.friends[u] !== 'ok'); if (tab !== 'block' && all.length) h += '<h3>İstifadəçilər</h3>' + all.map((u) => row(u, S.online[u] ? 'Onlayn' : 'Oflayn', addBtn(u))).join(''); h ||= '<p class="empty">Bu nick tapılmadı.</p>'; }
    const el = $('#fl', root); if (el && el._h !== h) el.innerHTML = el._h = h;
  }
  $('input', root).oninput = (e) => { q = e.target.value.trim().toLocaleLowerCase('az'); found = null; draw(); clearTimeout(ft); if (q.length > 2 && !/[.#$[\]/]/.test(q)) ft = setTimeout(async () => { const u = await findNick(q); if (u) { found = u; need([u]); draw(); } }, 400); };
  const H = { back: () => go('home'), prof: (u) => openProfile(u), chat: (u) => go('chat/' + u), add: addFriend, yes: acceptFriend, no: dropFriend, cancel: dropFriend, unblock };
  const click = (e) => { const b = e.target.closest('[data-h]'); if (b) H[b.dataset.h]?.(b.dataset.u); }; root.addEventListener('click', click); sub(() => root.removeEventListener('click', click));
  sub(on('people', draw)); const t = setInterval(draw, 30000); sub(() => clearInterval(t)); draw();
}
export const findNick = async (n) => { try { return (await get(at('nicks/' + n.toLowerCase()))).val() || null; } catch (e) { return null; } };

/* ---------- şəxsi yazışma ---------- */
export async function chatPage(root, sub, o) {
  if (!o || o === S.uid || !/^[\w-]{4,128}$/.test(o)) return go('friends');
  const cid = cidOf(o); let u = await getUser(o), list = [], typing = 0, seen = 0, first = true;
  if (location.hash !== '#chat/' + o) return; if (!u) { toast('Bu istifadəçi tapılmadı'); return go('friends'); }
  root.innerHTML = `<div class="page cpage"><header class="chead"><button class="ib" data-h="back" aria-label="Geri">${ic('back')}</button><button class="rowb" data-h="prof">${av(u, 'm')}<div><b>${esc(u.nick)}</b><small id="cst"></small></div></button><button class="ib" data-h="join" id="cjo" hidden aria-label="Olduğu otağa qoşul">${ic('play')}</button></header><div class="dml" id="dml"></div>
    <form class="cform"><button type="button" class="ib" data-h="img" aria-label="Şəkil göndər">${ic('img')}</button><input name="t" maxlength="500" placeholder="Mesaj yaz" autocomplete="off" enterkeyhint="send" aria-label="Mesaj"><button class="ib sendb on" aria-label="Göndər" data-keep>${ic('send')}</button></form></div>`;
  const L = $('#dml', root), f = $('form', root);
  const st = () => { const x = S.online[o], r = x?.room && S.rooms?.[x.room]; $('#cst', root).textContent = now() - typing < 4000 ? 'yazır…' : x ? (r ? 'Otaqdadır: ' + (r.now?.title || '').slice(0, 40) : 'Onlayn') : 'Oflayn'; $('#cjo', root).hidden = !(r && mayJoin(x.room, r) && x.room !== currentRoom()); };
  const link = (t) => esc(t).replace(/https?:\/\/[^\s<]+/g, (x) => `<a href="${x}" target="_blank" rel="noopener noreferrer nofollow">${x}</a>`);
  function draw() {
    const stick = first || L.scrollHeight - L.scrollTop - L.clientHeight < 90; let prev = 0;
    const lm = list.findLast?.((m) => m.from === S.uid)?.id;
    L.innerHTML = list.map((m) => {
      const mine = m.from === S.uid, gap = m.ts - prev > 3600e3; prev = m.ts || prev; const rx = [...new Set(Object.values(m.r || {}))].filter((x) => typeof x === 'string').map(esc).join('');
      const r = m.inv && S.rooms?.[m.inv.rid], live = r && Object.keys(r.members || {}).length;
      const body = m.inv ? `<div class="invc">${isVid(m.inv.vid) ? `<img src="${thumb(m.inv.vid)}" alt="">` : ''}<b>${mine ? 'Otağa dəvət etdin' : 'Səni otağa dəvət edir'}</b><span class="t2">${esc(m.inv.title)}</span>${live ? `<button class="btn sm" data-h="room" data-u="${esc(m.inv.rid)}">Qoşul</button>` : '<small>Otaq bağlanıb</small>'}</div>`
        : m.once && !mine ? `<button class="btn sm ghost" data-h="once" data-u="${esc(m.id)}">${ic('lock')}Gizli mesajı aç</button>` : isImg(m.img) ? `<img class="pimg" src="${m.img}" alt="Şəkil" data-h="view">` : m.voice?.startsWith?.('data:audio/') ? `<audio controls src="${esc(m.voice)}"></audio>` : `<p>${link(m.text)}</p>`;
      return `${gap ? `<time>${when(m.ts || now())}</time>` : ''}<div class="msg ${mine ? 'mine' : ''}" data-m="${esc(m.id)}"><div class="bub">${body}${rx ? `<span class="rx">${rx}</span>` : ''}</div></div>${m.id === lm && seen >= (m.ts || Infinity) ? '<small class="seen">Oxundu</small>' : ''}`;
    }).join('') || `<div class="blank">${av(u, 'xl')}<h2>${esc(u.nick)}</h2><p>İlk mesajı sən yaz.</p></div>`;
    if (stick) L.scrollTop = L.scrollHeight;
  }
  sub(onValue(query(at(`dm/${cid}/msgs`), limitToLast(60)), (s) => { list = []; s.forEach((c) => { list.push({ id: c.key, ...c.val() }); }); draw(); if (list.length) first = false; read(); }, () => toast('Yazışma açılmadı')));
  const read = () => { if (document.hidden) return; if (S.inbox[o]?.unread) update(at(`inbox/${S.uid}/${o}`), { unread: 0 }).catch(() => {}); if (list.at(-1) && list.at(-1).from !== S.uid && (list.at(-1).ts || 0) > mySeen) { mySeen = list.at(-1).ts; set(at(`dm/${cid}/seen/${S.uid}`), serverTimestamp()).catch(() => {}); } }; let mySeen = 0;
  sub(onValue(at(`dm/${cid}/typing/${o}`), (s) => { typing = s.val() || 0; st(); }, () => {})); sub(onValue(at(`dm/${cid}/seen/${o}`), (s) => { seen = s.val() || 0; draw(); }, () => {}));
  const t = setInterval(st, 1500); sub(() => clearInterval(t)); sub(on('people', () => { st(); read(); })); sub(on('home', () => { st(); }));
  let ty = 0; f.t.oninput = () => { if (Date.now() - ty > 2500) { ty = Date.now(); set(at(`dm/${cid}/typing/${S.uid}`), serverTimestamp()).catch(() => {}); } };
  const send = async (text, x, p) => { try { first = true; await sendDm(o, text, x, p); } catch (e) { toast(S.ignore[o] ? 'Bu adamı bloklamısan' : /icazə/i.test(errText(e)) ? 'Mesaj getmədi: yazmağa icazən yoxdur' : errText(e)); throw e; } };
  f.onsubmit = async (e) => { e.preventDefault(); const raw = f.t.value, text = clean(raw, 500); if (!text) return; f.t.value = ''; f.t.focus(); try { await send(text); } catch (x) { f.t.value = raw; } };
  f.onmousedown = (e) => { if (e.target.closest('[data-keep]')) e.preventDefault(); };
  const H = { back: () => go('friends'), prof: () => openProfile(o), img: () => pickFile(async (x) => { try { const img = await shrink(x, 640); await send('Şəkil', { img }, 'Şəkil göndərdi'); } catch (e) { if (typeof e === 'string') toast(e); } }), join: () => go('room/' + S.online[o]?.room), room: (id) => go('room/' + id), view: (_, el) => sheet(`<img class="full" src="${el.src}" alt="Şəkil">`, { cls: 'viewer', label: 'Şəkil' }),
    once: (id) => { const m = list.find((x) => x.id === id); if (m) sheet(`<h2>Gizli mesaj</h2><p class="secret">${esc(m.text)}</p><p class="hint">Bağlayanda həmişəlik silinəcək.</p>`, { label: 'Gizli mesaj', onClose: () => remove(at(`dm/${cid}/msgs/${id}`)).catch(() => {}) }); } };
  let lt = 0, lid = '', hold;
  const click = (e) => { const b = e.target.closest('[data-h]'); if (b) return H[b.dataset.h]?.(b.dataset.u, b); const m = e.target.closest('[data-m]'); if (!m || e.target.closest('a,audio')) return; if (lid === m.dataset.m && Date.now() - lt < 320) { const x = list.find((k) => k.id === lid), c = x?.r?.[S.uid]; if (!c) fly(prefs.react, 2); set(at(`dm/${cid}/msgs/${lid}/r/${S.uid}`), c ? null : prefs.react).catch(fail); lt = 0; } else { lid = m.dataset.m; lt = Date.now(); } };
  const menu = async (id) => { const x = list.find((k) => k.id === id); if (x?.from === S.uid && await ask('Mesaj silinsin?', 'Hər iki tərəfdən silinəcək.', 'Sil', true)) remove(at(`dm/${cid}/msgs/${id}`)).catch(fail); };
  root.addEventListener('click', click); sub(() => root.removeEventListener('click', click));
  L.addEventListener('contextmenu', (e) => { const m = e.target.closest('.mine[data-m]'); if (m) { e.preventDefault(); menu(m.dataset.m); } });
  st(); draw();
}

/* ---------- qalereya ---------- */
const galPic = (o, p) => picTag('g:' + p.id, `/api/album?owner=${encodeURIComponent(o)}&id=${encodeURIComponent(p.id)}`);
const album = async (o) => { const r = await fetch('/api/album?owner=' + encodeURIComponent(o), { headers: { Authorization: 'Bearer ' + await token() }, cache: 'no-store' }); if (!r.ok) throw new Error('Qalereya açılmadı'); return (await r.json()).photos || []; };
const viewPic = (o, p) => sheet(`<div class="full">${galPic(o, p)}</div>`, { cls: 'viewer', label: 'Şəkil' });

/* ---------- başqasının profili ---------- */
export function openProfile(u) {
  if (u === S.uid) return openMe();
  const s = sheet('<div class="skel big"></div>', { cls: 'prof', label: 'Profil' }); let x = null, ph = [];
  const draw = () => {
    if (!x) return; const o = S.online[u], f = S.friends[u], r = o?.room && S.rooms?.[o.room], mine = currentRoom();
    s.body.innerHTML = `${card(x, u, o)}<div class="pact">${f === 'ok' ? `<button class="btn" data-p="chat">${ic('chat')}Yaz</button>` : f === 'sent' ? `<button class="btn ghost" data-p="cancel">${ic('wait')}Təklifi geri götür</button>` : f === 'got' ? `<button class="btn" data-p="yes">${ic('check')}Dostluğu qəbul et</button>` : `<button class="btn" data-p="add">${ic('addu')}Dost əlavə et</button>`}
      ${f === 'ok' ? '' : `<button class="btn ghost" data-p="chat">${ic('chat')}Yaz</button>`}${mine && S.rooms?.[mine] && !S.rooms[mine].members?.[u] ? `<button class="btn ghost" data-p="inv">${ic('play')}Otağa çağır</button>` : ''}</div>
      ${r && o.room !== mine && mayJoin(o.room, r) ? `<button class="nowc" data-p="room"><img src="${thumb(r.now?.vid)}" alt=""><div><small>İndi dinləyir</small><b class="t2">${esc(r.now?.title || 'Otaqdadır')}</b></div><span class="btn sm">Qoşul</span></button>` : ''}
      ${about(x)}${ph.length ? `<h3>Qalereya</h3><div class="gal">${ph.map((p, i) => `<button data-p="pic" data-i="${i}" aria-label="Şəkli böyüt">${galPic(u, p)}</button>`).join('')}</div>` : ''}
      <div class="card list"><button class="li" data-p="rep"><span><b>Şikayət et</b></span>${ic('flag')}</button>${f === 'ok' ? `<button class="li" data-p="unf"><span><b>Dostluqdan çıxar</b></span>${ic('x')}</button>` : ''}<button class="li red" data-p="${S.ignore[u] ? 'unblock' : 'block'}"><span><b>${S.ignore[u] ? 'Blokdan çıxar' : 'Blokla'}</b></span>${ic('block')}</button></div>`;
  };
  getUser(u, true).then((v) => { if (!v) { s.body.innerHTML = '<p class="empty">Bu profil silinib.</p>'; return; } x = v; draw(); });
  album(u).then((p) => { ph = p; draw(); }).catch(() => {});
  s.sub(on('people', draw));
  s.body.onclick = async (e) => { const b = e.target.closest('[data-p]'); if (!b) return; ({ chat: () => go('chat/' + u), add: () => addFriend(u), yes: () => acceptFriend(u), cancel: () => dropFriend(u), unf: async () => { if (await ask(`${x.nick} dostluqdan çıxarılsın?`, '', 'Çıxar', true)) dropFriend(u); }, inv: () => invite(u, currentRoom(), S.rooms[currentRoom()]?.now), room: () => go('room/' + S.online[u]?.room), rep: () => report(u, x.nick), block: () => block(u, x.nick), unblock: () => unblock(u), pic: () => viewPic(u, ph[b.dataset.i]) })[b.dataset.p]?.(); };
}
const card = (x, u, o) => `<div class="phead">${av(x, 'xl ring')}<div><h2>${esc(x.nick)}</h2><small>@${esc(x.id || '')}${x.city ? ' · ' + esc(x.city) : ''}</small><p class="${o ? 'on' : ''}"><i></i>${o ? 'Onlayn' : 'Oflayn'}</p></div></div>`;
const about = (x) => `${x.bio ? `<h3>Haqqında</h3><p class="bio">${esc(x.bio)}</p>` : ''}${isVid(x.song?.vid) ? `<h3>Sevimli mahnı</h3><div class="row"><img class="th" src="${thumb(x.song.vid)}" alt=""><div><b class="t2">${esc(x.song.title)}</b></div></div>` : ''}${x.wins ? `<p class="hint">${ic('tile')}Dominoda ${+x.wins} qələbə</p>` : ''}`;

/* ---------- öz profilim ---------- */
export function openMe(tab = 'prof') {
  const s = sheet('', { cls: 'prof', label: 'Profilim' }); let ph = null, as = null;
  const load = () => album(S.uid).then((p) => { ph = p; draw(); }).catch(() => { ph = []; draw(); });
  const sw = (k, t, d) => `<label class="li"><span><b>${t}</b><small>${d}</small></span><input type="checkbox" class="sw" data-k="${k}" ${prefs[k] ? 'checked' : ''}></label>`;
  function draw() {
    const m = S.me; if (!m) return; const vis = (ph || []).filter((p) => as !== 'yad' || !p.fr);
    if (as) { s.body.innerHTML = `<div class="asbar">${ic('eye')}<span>${as === 'dost' ? 'Dostların səni belə görür' : 'Yad adamlar səni belə görür'}</span><button class="btn sm ghost" data-p="asoff">Bağla</button></div>${card(m, S.uid, true)}${about(m)}${vis.length ? `<h3>Qalereya</h3><div class="gal">${vis.map((p) => `<button data-p="pic" data-i="${ph.indexOf(p)}" aria-label="Şəkli böyüt">${galPic(S.uid, p)}</button>`).join('')}</div>` : '<p class="empty">Görünən şəkil yoxdur.</p>'}`; return; }
    const T = [['set', 'gear', 'Ayarlar'], ['gal', 'img', 'Qalereya'], ['prof', 'user', 'Profil']];
    s.body.innerHTML = `<div class="phead"><button class="avb ph" data-p="photo" aria-label="Profil şəklini dəyiş">${av(m, 'xl ring')}<span class="pen">${ic('plus')}</span></button><div><h2>${esc(m.nick)}</h2><small>@${esc(m.id || '')}${m.city ? ' · ' + esc(m.city) : ''}</small><p class="on"><i></i>Onlayn</p></div></div>
      <div class="seg tabs3">${T.map(([k, i, l]) => `<button class="seg-b ${tab === k ? 'on' : ''}" data-p="tab" data-v="${k}" aria-pressed="${tab === k}">${ic(i)}${l}${k === 'gal' && ph?.length ? ` <em>${ph.length}</em>` : ''}</button>`).join('')}</div>
      ${tab === 'prof' ? `<form class="col" id="pf"><label>Haqqında<textarea name="bio" rows="2" maxlength="160" placeholder="Özün haqqında bir-iki söz">${esc(m.bio || '')}</textarea></label><label>Şəhər<input name="city" maxlength="30" value="${esc(m.city || '')}" placeholder="Məsələn, Sumqayıt"></label><button class="btn wide">Yadda saxla</button></form>
        <h3>Profilin necə görünür?</h3><div class="card list"><button class="li" data-p="as" data-v="dost"><span><b>Dost kimi bax</b></span>${ic('next')}</button><button class="li" data-p="as" data-v="yad"><span><b>Yad adam kimi bax</b></span>${ic('next')}</button></div>
        <h3>Sevimli mahnı</h3><div class="card list"><button class="li" data-p="song"><span><b class="t2">${esc(m.song?.title || 'Mahnı seç')}</b><small>Profilində görünəcək</small></span>${ic('next')}</button></div>${m.photoId ? '<button class="btn ghost wide" data-p="nophoto">Profil şəklini sil</button>' : ''}`
      : tab === 'gal' ? `<p class="hint">Gözə bassan, şəkli yalnız dostların görəcək.</p><div class="gal"><button class="addp" data-p="addpic" aria-label="Şəkil əlavə et">${ic('plus')}</button>${(ph || []).map((p, i) => `<div class="gp"><button data-p="pic" data-i="${i}" aria-label="Şəkli böyüt">${galPic(S.uid, p)}</button><button class="gi l ${p.fr ? 'on' : ''}" data-p="vis" data-i="${i}" aria-label="${p.fr ? 'Hamıya göstər' : 'Yalnız dostlara göstər'}">${ic(p.fr ? 'eyeoff' : 'eye')}</button><button class="gi" data-p="delpic" data-i="${i}" aria-label="Şəkli sil">${ic('trash')}</button></div>`).join('')}</div>${ph === null ? '<div class="skel"></div>' : ''}`
      : `<h3>Hesabım</h3><div class="card list"><div class="li"><span><b>${esc(m.nick)}</b><small>Nick dəyişdirilmir</small></span>${ic('check')}</div><button class="li" data-p="pass"><span><b>Şifrəni dəyiş</b></span>${ic('key')}</button></div>
        <h3>Seçimlər</h3><div class="card list"><button class="li" data-p="emo"><span><b>Sürətli reaksiya</b><small>Söhbətə iki dəfə toxunanda uçur</small></span><i class="emo">${esc(prefs.react)}</i></button>${sw('sfx', 'Domino səsləri', 'Daş və qarışdırma səsi')}${sw('motion', 'Canlı fon', 'Söndürsən, batareyaya qənaət edir')}</div>
        <h3>Məxfilik</h3><div class="card list">${sw('onlyFriends', 'Yalnız dostlar dəvət etsin', 'Başqalarının otaq dəvəti gizlənir')}${sw('hideWhere', 'Hansı otaqda olduğumu gizlət', 'Dostlar siyahısında görünməsin')}</div>
        <div class="card list">${'Notification' in window && Notification.permission === 'default' ? `<button class="li" data-p="notif"><span><b>Bildirişləri aç</b><small>Dəvət və mesaj gələndə xəbər ver</small></span>${ic('bell')}</button>` : ''}<a class="li" href="https://github.com/Akoleyenda/Cayxana/releases/latest/download/Cayxana.apk"><span><b>Android tətbiqini yüklə</b></span>${ic('phone')}</a>${S.admin ? `<button class="li" data-p="admin"><span><b>Admin paneli</b></span>${ic('shield')}</button>` : ''}<button class="li red" data-p="out"><span><b>Hesabdan çıx</b></span>${ic('out')}</button></div>`}`;
    const pf = $('#pf', s.el); if (pf) pf.onsubmit = async (e) => { e.preventDefault(); try { await update(at('users/' + S.uid), { bio: clean(pf.bio.value, 160), city: clean(pf.city.value, 30) }); toast('Yadda saxlanıldı'); } catch (x) { fail(x); } };
  }
  s.body.onchange = (e) => { const k = e.target.dataset.k; if (k) setPref(k, e.target.checked); };
  s.sub(on('me', () => { if (!s.body.contains(document.activeElement) || !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) draw(); }));
  const H = {
    tab: (d) => { tab = d.v; draw(); }, as: (d) => { as = d.v; draw(); s.el.querySelector('.pbody').scrollTop = 0; }, asoff: () => { as = null; draw(); },
    photo: () => pickFile(async (f) => { try { toast('Şəkil yüklənir…'); const img = await square(f); await api('/api/photo', { image: img.split(',')[1] }); const id = (await get(at(`users/${S.uid}/photoId`))).val(); update(at('online/' + S.uid), { photoId: id }).catch(() => {}); if (currentRoom()) update(at(`rooms/${currentRoom()}/members/${S.uid}`), { p: id }).catch(() => {}); toast('Profil şəkli yeniləndi'); } catch (e) { fail(e); } }),
    nophoto: async () => { try { await api('/api/photo', null, 'DELETE'); update(at('online/' + S.uid), { photoId: null }).catch(() => {}); toast('Şəkil silindi'); } catch (e) { fail(e); } },
    addpic: () => pickFile(async (f) => { try { toast('Şəkil yüklənir…'); await api('/api/album', { photo: await shrink(f, 900, 0.72, 105000) }); await load(); toast('Qalereyaya əlavə olundu'); } catch (e) { fail(e); } }),
    vis: async (d) => { const p = ph[d.i]; p.fr = !p.fr; draw(); try { await api('/api/album', { id: p.id, fr: p.fr }, 'PATCH'); toast(p.fr ? 'Yalnız dostların görəcək' : 'Hamı görəcək'); } catch (e) { p.fr = !p.fr; draw(); fail(e); } },
    delpic: async (d) => { const p = ph[d.i]; if (!(await ask('Şəkil silinsin?', '', 'Sil', true))) return; try { await api('/api/album', { id: p.id }, 'DELETE'); ph = ph.filter((x) => x !== p); draw(); } catch (e) { fail(e); } },
    pic: (d) => viewPic(S.uid, ph[d.i]),
    song: async () => { const { openPicker } = await import('./picker.mjs'); const p = openPicker({ title: 'Sevimli mahnını seç', onPick: async (v) => { try { await set(at(`users/${S.uid}/song`), { vid: v.vid, title: v.title.slice(0, 120) }); p.close(); toast('Yadda saxlanıldı'); } catch (e) { fail(e); } } }); },
    emo: () => { const L = ['❤️', '😂', '🔥', '👏', '😍', '😮', '😢', '💃', '🎉', '☕', '👍', '🌹'], q = sheet(`<h2>Sürətli reaksiyanı seç</h2><div class="emos">${L.map((x) => `<button data-e="${x}">${x}</button>`).join('')}</div>`, { label: 'Reaksiya' }); q.body.onclick = (e) => { const b = e.target.closest('[data-e]'); if (b) { setPref('react', b.dataset.e); q.close(); draw(); } }; },
    pass: () => { const q = sheet(`<h2>Şifrəni dəyiş</h2><form class="col"><label>Hazırkı şifrə<input name="a" type="password" autocomplete="current-password" required></label><label>Yeni şifrə<input name="b" type="password" minlength="6" autocomplete="new-password" required></label><p class="err" role="alert"></p><button class="btn wide">Dəyiş</button></form>`, { label: 'Şifrə' }); $('form', q.el).onsubmit = async (e) => { e.preventDefault(); const f = e.target, er = $('.err', q.el); try { const us = auth.currentUser; await A.reauthenticateWithCredential(us, A.EmailAuthProvider.credential(us.email, f.a.value)); await A.updatePassword(us, f.b.value); q.close(); toast('Şifrə dəyişdirildi'); } catch (x) { er.textContent = /credential|wrong/.test(x?.code || '') ? 'Hazırkı şifrə səhvdir' : errText(x); } }; },
    notif: async () => { await Notification.requestPermission(); draw(); emit('home'); }, admin: () => go('admin'), out: async () => { if (await ask('Hesabdan çıxırsan?', '', 'Çıx')) emit('logout'); },
  };
  s.body.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) H[b.dataset.p]?.(b.dataset); };
  draw(); load();
}
async function square(file) { // profil şəkli: ortadan kvadrat kəsilir
  const d = await shrink(file, 1200, 0.9, 3e6), img = new Image(); img.src = d; await img.decode();
  const c = document.createElement('canvas'), n = Math.min(img.width, img.height); c.width = c.height = 384; c.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) / 2.6, n, n, 0, 0, 384, 384); return c.toDataURL('image/jpeg', 0.87);
}
