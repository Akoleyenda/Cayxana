// Dostlar, rastlaşdıqların, bloklananlar, şəxsi yazışma, profil pəncərəsi, qalereya.
import { S, on, emit, now, at, get, set, update, push, remove, onValue, serverTimestamp, query, limitToLast, increment, $, $$, esc, clean, ago, toast, fail, prefs, setPref, ic, av, hues, pic, picTag, getUser, api, shrink, isImg, pickFile, sheet, go, ask, errText, thumb, isVid, A, auth, token, fly, store, flag, country, lastSeen, mmss, swipe, slideIn, users } from './core.mjs';
import { sendPush, pushState, enablePush, disablePush } from './push.mjs';
import { currentRoom, createRoom, canInvite, mayJoin, members, posOf } from './room.mjs';

const MON = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const when = (t) => { const d = new Date(t), h = d.toTimeString().slice(0, 5); return d.toDateString() === new Date().toDateString() ? 'Bu gün ' + h : `${d.getDate()} ${MON[d.getMonth()]}, ${h}`; };
const cidOf = (o) => [S.uid, o].sort().join('_');
export const friendIds = () => Object.keys(S.friends).filter((f) => S.friends[f] === 'ok');
S.fr = {};
const info = (u) => S.online[u] || S.fr[u] || { nick: S.inbox[u]?.nick || S.met[u]?.nick || (typeof S.ignore[u] === 'string' ? S.ignore[u] : '…'), ph: S.met[u]?.ph };
export function need(ids) { ids.forEach((u) => { if (S.fr[u] === undefined) { S.fr[u] = null; getUser(u).then((x) => { S.fr[u] = x || undefined; if (x) emit('people'); }); } }); }

/* ---------- dostluq ---------- */
export async function addFriend(u) { try { if (S.friends[u] === 'got') return acceptFriend(u); await update(at('/'), { [`friends/${S.uid}/${u}`]: 'sent', [`friends/${u}/${S.uid}`]: 'got' }); toast('Dostluq təklifi göndərildi'); sendPush(u, 'fr'); } catch (e) { fail(e); } }
async function acceptFriend(u) { try { await update(at('/'), { [`friends/${S.uid}/${u}`]: 'ok', [`friends/${u}/${S.uid}`]: 'ok' }); toast('Artıq dostsunuz'); sendPush(u, 'fok'); } catch (e) { fail(e); } }
async function dropFriend(u) { try { await update(at('/'), { [`friends/${S.uid}/${u}`]: null, [`friends/${u}/${S.uid}`]: null }); } catch (e) { fail(e); } }
async function block(u, nick) { if (!(await ask(`${nick} bloklansın?`, 'Sənə yaza bilməyəcək, mesajlarını və otaqlarını görməyəcəksən.', 'Blokla', true))) return; try { await set(at(`ignore/${S.uid}/${u}`), nick || true); await dropFriend(u); toast('Bloklandı'); } catch (e) { fail(e); } }
const unblock = (u) => set(at(`ignore/${S.uid}/${u}`), null).then(() => toast('Blokdan çıxarıldı')).catch(fail);
async function report(u, nick) { const s = sheet(`<h2>Şikayət et</h2><p class="hint">${esc(nick)} haqqında nə baş verib? Adminə göndəriləcək.</p><form class="col"><textarea name="t" rows="3" maxlength="300" required aria-label="Şikayət"></textarea><button class="btn wide">Göndər</button></form>`, { label: 'Şikayət' }); $('form', s.el).onsubmit = async (e) => { e.preventDefault(); try { await push(at('reports'), { from: S.uid, fromNick: S.me.nick, uid: u, nick, text: clean(e.target.t.value), room: currentRoom(), ts: serverTimestamp() }); s.close(); toast('Şikayət göndərildi'); } catch (x) { fail(x); } }; }

/* ---------- mesaj və dəvət ---------- */
async function sendDm(o, text, x = {}, prev = text) {
  if (S.friends[o] !== 'ok') throw 'Yalnız dostlarına yaza bilərsən';
  const path = `dm/${cidOf(o)}/msgs`;
  const msg = { from: S.uid, text, ts: serverTimestamp(), ...x };
  if (!x.inv) await push(at(path), msg);
  const nick = (await getUser(o))?.nick || '?';
  const from = `inbox/${S.uid}/${o}`, to = `inbox/${o}/${S.uid}`;
  const changes = {
    [from + '/nick']: nick, [from + '/last']: 'Sən: ' + prev, [from + '/ts']: serverTimestamp(), [from + '/unread']: 0,
    [to + '/nick']: S.me.nick, [to + '/last']: prev, [to + '/ts']: serverTimestamp(), [to + '/unread']: increment(1),
  };
  if (x.inv) {
    const { rid } = x.inv;
    const room = S.rooms?.[rid];
    if (!rid || rid !== currentRoom() || !room?.owner) throw 'Otaq bağlanıb';
    if (room.members?.[o]) throw 'Artıq otaqdadır';
    if (!canInvite(room, o)) throw 'Bu adamı yalnız otaq sahibi geri çağıra bilər';
    changes[path + '/' + push(at(path)).key] = msg;
    changes[to + '/inv'] = { ...x.inv, ts: serverTimestamp() };
    // Dəvət və yalnız bu otaqdakı qadağanın silinməsi birlikdə təsdiqlənir.
    if (room.owner === S.uid && room.banned?.[o]) changes[`rooms/${rid}/banned/${o}`] = null;
    await update(at('/'), changes);
    sendPush(o, 'inv');
  } else {
    update(at('/'), changes).then(() => sendPush(o, 'dm')).catch((e) => console.warn(e));
  }
}
export async function invite(u, rid, n) {
  try { await sendDm(u, 'Otağa dəvət: ' + (n?.title || 'birlikdə dinləyək').slice(0, 120), { inv: { rid, title: (n?.title || '').slice(0, 120), vid: n?.vid || null } }, 'Səni otağa dəvət edir'); toast('Dəvət göndərildi'); return true; }
  catch (e) { toast(/icazə/i.test(errText(e)) ? 'Dəvət çatmadı: bu adam səni bloklamış ola bilər' : errText(e)); return false; }
}

/* ---------- dostlar səhifəsi ---------- */
export function friendsPage(root, sub, tab = 'ok') {
  if (!['ok', 'met', 'block'].includes(tab)) tab = 'ok'; let q = '';
  root.innerHTML = `<div class="page fpage"><div class="findbar"><button class="ib" data-h="back" aria-label="Geri">${ic('back')}</button><label class="find">${ic('search')}<input type="search" placeholder="Ad və ya @etiket axtar" autocomplete="off" aria-label="Nick ilə axtar"></label></div><div id="fl"></div></div>
    <nav class="pill">${[['ok', 'user', 'Dostlar'], ['met', 'clock', 'Rastlaşdıqların'], ['block', 'block', 'Bloklananlar']].map(([k, i, l]) => `<a href="#friends/${k}" class="${k === tab ? 'on' : ''}" ${k === tab ? 'aria-current="page"' : ''}>${ic(i)}<span>${l}</span></a>`).join('')}</nav>`;
  let found = null, ft; const hit = (u) => !q || u === found || q.startsWith('@') && !!info(u).tag?.startsWith(q.slice(1)) || String(info(u).nick).toLocaleLowerCase('az').includes(q);
  const state = (u) => { const o = S.online[u]; return o ? (o.room && S.rooms?.[o.room] ? `<span class="eq" aria-label="Otaqdadır"><i></i><i></i><i></i></span>` : '<span class="st on" aria-label="Onlayn"></span>') : '<span class="st" aria-label="Oflayn"></span>'; };
  const row = (u, sub2, right = '', act = 'prof') => `<div class="row fr"><button class="avb" data-h="prof" data-u="${esc(u)}" aria-label="Profil">${av(info(u), S.friends[u] === 'ok' ? 'ring' : '')}</button><button class="rowb" data-h="${act}" data-u="${esc(u)}"><div><b>${state(u)}${esc(info(u).nick)}</b><small>${sub2}</small></div></button>${right}</div>`;
  const addBtn = (u) => (u === S.uid || S.friends[u] === 'ok' ? '' : S.friends[u] === 'sent' ? `<button class="ib" data-h="cancel" data-u="${esc(u)}" aria-label="Təklifi geri götür">${ic('wait')}</button>` : `<button class="ib" data-h="add" data-u="${esc(u)}" aria-label="Dost əlavə et">${ic('addu')}</button>`);
  function draw() {
    let h = '';
    if (tab === 'ok') {
      const got = Object.keys(S.friends).filter((u) => S.friends[u] === 'got' && !S.ignore[u]), ok = friendIds(), ix = (u) => S.inbox[u];
      need([...got, ...ok]);
      const last = (u) => { const x = ix(u); return x?.last ? `${x.unread ? `<b class="un">${x.unread}</b>` : ''}<span class="cut">${esc(x.last)}</span> <i>${ago(x.ts)}</i>` : S.online[u] ? 'Onlayn' : 'Hələ yazışmamısınız'; };
      const by = (a, b) => (ix(b)?.unread ? 1 : 0) - (ix(a)?.unread ? 1 : 0) || (S.online[b] ? 1 : 0) - (S.online[a] ? 1 : 0) || (ix(b)?.ts || 0) - (ix(a)?.ts || 0);
      const G = got.filter(hit), O = ok.filter(hit).sort(by);
      if (G.length) h += `<h3>Dostluq təklifləri</h3>` + G.map((u) => row(u, 'Səninlə dost olmaq istəyir', `<button class="btn sm" data-h="yes" data-u="${esc(u)}">Qəbul et</button><button class="ib" data-h="no" data-u="${esc(u)}" aria-label="Rədd et">${ic('x')}</button>`)).join('');
      h += O.map((u) => row(u, last(u), '', 'chat')).join('');
      if (!h && !q) h = `<div class="blank">${ic('people')}<h2>Hələ dostun yoxdur</h2><p>Yuxarıda nick ilə axtar və ya otaqda rastlaşdığın adamları əlavə et.</p><a class="btn" href="#friends/met">Rastlaşdıqlarına bax</a></div>`;
    } else if (tab === 'met') {
      const m = Object.entries(S.met).filter(([u, x]) => x?.m && !S.ignore[u]).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0)).map(([u]) => u).slice(0, 60);
      h = m.filter(hit).map((u) => row(u, ago(S.met[u].ts) + ' · eyni otaqda idiniz', addBtn(u))).join('') || (q ? '' : `<div class="blank">${ic('clock')}<h2>Siyahı boşdur</h2><p>Eyni otaqda olduğun adamlar burada görünəcək.</p><a class="btn" href="#home">Otaqlara bax</a></div>`);
    } else {
      const b = Object.keys(S.ignore); need(b);
      h = b.filter(hit).map((u) => row(u, 'Sənə yaza bilməz', `<button class="btn sm ghost" data-h="unblock" data-u="${esc(u)}">Blokdan çıxar</button>`)).join('') || (q ? '' : `<div class="blank">${ic('block')}<h2>Heç kimi bloklamamısan</h2></div>`);
    }
    if (q) { const on = Object.keys(S.online).filter((u) => u !== S.uid && S.friends[u] !== 'ok' && String(S.online[u].nick || '').toLocaleLowerCase('az').includes(q)).slice(0, 15), all = [...new Set([...(found ? [found] : []), ...on])].filter((u) => u !== S.uid && S.friends[u] !== 'ok'); if (tab !== 'block' && all.length) h += '<h3>İstifadəçilər</h3>' + all.map((u) => row(u, S.online[u] ? 'Onlayn' : 'Oflayn', addBtn(u))).join(''); h ||= '<p class="empty">Belə adam tapılmadı.</p>'; }
    const el = $('#fl', root); if (el && el._h !== h) el.innerHTML = el._h = h;
  }
  $('input', root).oninput = (e) => { q = e.target.value.trim().toLocaleLowerCase('az'); found = null; draw(); clearTimeout(ft); if (q.length > 2 && !/[.#$[\]/]/.test(q)) ft = setTimeout(async () => { const v = q, u = await findNick(e.target.value); if (u && v === q) { found = u; need([u]); draw(); } }, 400); };
  const H = { back: () => go('home'), prof: (u) => openProfile(u), chat: (u) => openProfile(u, 'msg'), add: addFriend, yes: acceptFriend, no: dropFriend, cancel: dropFriend, unblock };
  const click = (e) => { const b = e.target.closest('[data-h]'); if (b) H[b.dataset.h]?.(b.dataset.u); }; root.addEventListener('click', click); sub(() => root.removeEventListener('click', click));
  sub(on('people', draw)); const t = setInterval(draw, 30000); sub(() => clearInterval(t)); draw();
}
// "@etiket" yalnız etiketdə, adi yazı əvvəl giriş nickində, sonra etiketdə axtarılır
export const findNick = async (n) => {
  const q = n.trim().toLowerCase(), t = q.replace(/^@/, ''); if (!t) return null;
  try { if (q === t && !/[.#$[\]/]/.test(t)) { const u = (await get(at('nicks/' + t))).val(); if (u) return u; } } catch (e) {}
  try { return /^[a-z][a-z0-9_]{2,19}$/.test(t) ? (await api('/api/name?tag=' + t, null, 'GET')).uid || null : null; } catch (e) { return null; }
};


/* ---------- şəxsi yazışma (profil pəncərəsinin "Mesajlar" bölməsi) ---------- */
const TICK = (ok) => ic(ok ? 'ticks' : 'tick', 'tk');
const dayOf = (t) => { const d = new Date(t), n = new Date(now()); return d.toDateString() === n.toDateString() ? 'Bu gün' : new Date(n - 864e5).toDateString() === d.toDateString() ? 'Dünən' : `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() === n.getFullYear() ? '' : ' ' + d.getFullYear()}`; };
function mountChat(root, sub, o, u) {
  const cid = cidOf(o); let list = [], typing = 0, seen = 0, first = true, html = '', mySeen = 0; S.chatWith = o; sub(() => { if (S.chatWith === o) S.chatWith = null; });
  root.innerHTML = `<div class="dml rv" id="dml"></div><p class="typ" id="typ" hidden>${esc(u.nick)} yazır…</p>
    <form class="cform rv"><input name="t" maxlength="500" placeholder="Mesaj…" autocomplete="off" enterkeyhint="send" aria-label="Mesaj"><button type="button" class="ib" data-h="img" aria-label="Şəkil göndər">${ic('img')}</button><button type="button" class="ib" data-h="rec" aria-label="Səsli mesaj yaz">${ic('wave')}</button><button class="ib sendb on" aria-label="Göndər" data-keep>${ic('send')}</button></form>
    <div class="cform rec" id="rec" hidden><button class="ib" data-h="recx" aria-label="Səsli mesajı ləğv et">${ic('trash')}</button><i class="rd"></i><b id="rect">0:00</b><span class="hint">Danış, sonra göndər</span><button class="ib sendb on" data-h="recok" aria-label="Səsli mesajı göndər">${ic('send')}</button></div><div class="lockd" id="clk" hidden></div>`;
  const L = $('#dml', root), f = $('form', root);
  const st = () => { $('#typ', root).hidden = !(now() - typing < 4000); };
  const lock = () => { // yalnız dostlar yazışa bilər
    const x = S.friends[o], el = $('#clk', root); f.hidden = x !== 'ok' || !!rec; el.hidden = x === 'ok'; if (x === 'ok') return;
    const h = `<p>${x === 'sent' ? 'Təklifin göndərilib. Qəbul edəndən sonra yazışa bilərsiniz.' : x === 'got' ? 'Səninlə dost olmaq istəyir. Qəbul etsən, yazışa bilərsiniz.' : 'Yazışmaq üçün əvvəl dost olmalısınız.'}</p>${x === 'sent' ? '' : `<button class="btn wide" data-h="add">${ic(x === 'got' ? 'check' : 'addu')}${x === 'got' ? 'Dostluğu qəbul et' : 'Dost əlavə et'}</button>`}`; if (el._h !== h) el.innerHTML = el._h = h;
  };
  const link = (t) => esc(t).replace(/https?:\/\/[^\s<]+/g, (x) => `<a href="${x}" target="_blank" rel="noopener noreferrer nofollow">${x}</a>`);
  function draw() {
    const stick = first || L.scrollHeight - L.scrollTop - L.clientHeight < 90; let day = '', prev = null;
    const h = list.map((m) => {
      const mine = m.from === S.uid, ts = m.ts || now(), d = dayOf(ts), nd = d !== day, same = !nd && prev?.from === m.from && ts - (prev.ts || 0) < 300e3; day = d; prev = m;
      const rx = [...new Set(Object.values(m.r || {}))].filter((x) => typeof x === 'string').map(esc).join(''), r = m.inv && S.rooms?.[m.inv.rid], live = r && Object.keys(r.members || {}).length;
      const body = m.inv ? `<div class="invc">${isVid(m.inv.vid) ? `<img src="${thumb(m.inv.vid)}" alt="">` : ''}<b>${mine ? 'Otağa dəvət etdin' : 'Səni otağa dəvət edir'}</b><span class="t2">${esc(m.inv.title)}</span>${live ? `<button class="btn sm" data-h="room" data-u="${esc(m.inv.rid)}">Qoşul</button>` : '<small>Otaq bağlanıb</small>'}</div>`
        : m.once && !mine ? `<button class="btn sm ghost" data-h="once" data-u="${esc(m.id)}">${ic('lock')}Gizli mesajı aç</button>` : isImg(m.img) ? `<img class="pimg" src="${m.img}" alt="Şəkil" data-h="view">` : m.voice?.startsWith?.('data:audio/') ? `<button class="vm" data-h="vplay" data-u="${esc(m.id)}" aria-label="Səsli mesajı dinlə">${ic('play')}<i><u></u></i><small>${+m.d ? mmss(+m.d) : ''}</small></button>` : `<p>${link(m.text)}</p>`;
      return `${nd ? `<time>${d}</time>` : ''}<div class="msg ${mine ? 'mine' : ''} ${same ? 'same' : ''}" data-m="${esc(m.id)}">${same ? '<span class="gap"></span>' : av(mine ? S.me : u, 'm ring')}<div class="bub">${body}<small class="tm">${new Date(ts).toTimeString().slice(0, 5)}${mine ? TICK(seen >= ts) : ''}</small>${rx ? `<span class="rx">${rx}</span>` : ''}</div></div>`;
    }).join('') || `<div class="blank">${av(u, 'xl ring')}<h2>${esc(u.nick)}</h2><p>${S.friends[o] === 'ok' ? 'İlk mesajı sən yaz.' : ''}</p></div>`;
    if (h !== html) { const y = L.scrollTop; L.innerHTML = html = h; L.scrollTop = stick ? L.scrollHeight : y; paintV(); }
  }
  const read = () => { if (document.hidden) return; if (S.inbox[o]?.unread) update(at(`inbox/${S.uid}/${o}`), { unread: 0 }).catch(() => {}); if (list.at(-1) && list.at(-1).from !== S.uid && (list.at(-1).ts || 0) > mySeen) { mySeen = list.at(-1).ts; set(at(`dm/${cid}/seen/${S.uid}`), serverTimestamp()).catch(() => {}); } };

  /* səsli mesaj: yazmaq */
  let rec = null;
  const stopRec = () => { const r = rec; rec = null; if (!r) return null; clearInterval(r.t); $('#rec', root).hidden = true; lock(); return r; };
  const dropRec = () => { const r = stopRec(); if (!r) return; r.mr.onstop = null; try { r.mr.stop(); } catch (e) {} r.stream.getTracks().forEach((t) => t.stop()); };
  sub(dropRec);
  async function startRec() {
    if (rec) return; if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return toast('Bu telefonda səsli mesaj yazılmır');
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { return toast('Mikrofona icazə ver, sonra yenidən bas'); }
    if (!root.isConnected || S.chatWith !== o || rec) return stream.getTracks().forEach((t) => t.stop());
    const parts = [], mr = new MediaRecorder(stream, { audioBitsPerSecond: 24000 }); mr.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const t0 = Date.now(); rec = { mr, stream, parts, t0, t: setInterval(() => { const s = (Date.now() - t0) / 1000; $('#rect', root).textContent = mmss(s); if (s >= 60) sendRec(); }, 250) };
    $('#rect', root).textContent = '0:00'; $('#rec', root).hidden = false; f.hidden = true; mr.start(1000);
  }
  async function sendRec() {
    const r = stopRec(); if (!r) return; const d = Math.round((Date.now() - r.t0) / 1000);
    await new Promise((ok) => { r.mr.onstop = ok; try { r.mr.stop(); } catch (e) { ok(); } }); r.stream.getTracks().forEach((t) => t.stop());
    if (d < 1) return toast('Səs çox qısadır');
    const blob = new Blob(r.parts, { type: (r.mr.mimeType || 'audio/webm').split(';')[0] });
    const voice = await new Promise((ok) => { const x = new FileReader(); x.onload = () => ok(x.result); x.onerror = () => ok(''); x.readAsDataURL(blob); });
    if (!voice.startsWith('data:audio/')) return toast('Səs yazılmadı, yenidən yoxla'); if (voice.length > 490000) return toast('Səsli mesaj çox uzundur, qısa yaz');
    try { await send('Səsli mesaj', { voice, d }, 'Səsli mesaj göndərdi'); } catch (e) {}
  }
  /* səsli mesaj: dinləmək */
  let au = null, auId = ''; sub(() => au?.pause());
  function paintV() { if (!auId) return; const b = $$('.vm', L).find((x) => x.dataset.u === auId), m = list.find((x) => x.id === auId); if (!b) return; const d = Number.isFinite(au.duration) && au.duration > 0 ? au.duration : +m?.d || 1; const on = !au.paused && !au.ended; if (b._on !== on) { b._on = on; $('.ic', b).outerHTML = ic(on ? 'pause' : 'play'); } $('u', b).style.width = au.ended ? '0' : Math.min(100, au.currentTime / d * 100) + '%'; $('small', b).textContent = mmss(on || au.currentTime && !au.ended ? au.currentTime : +m?.d || 0); }
  function vplay(id) {
    if (auId === id && au) { if (au.paused) au.play().catch(() => toast('Səs açılmadı')); else au.pause(); return; }
    au?.pause(); const old = auId; auId = id; if (old) { const b = $$('.vm', L).find((x) => x.dataset.u === old); if (b) { b._on = false; $('.ic', b).outerHTML = ic('play'); $('u', b).style.width = '0'; } }
    au = new Audio(list.find((x) => x.id === id).voice); for (const e of ['timeupdate', 'play', 'pause', 'ended']) au.addEventListener(e, paintV); au.play().catch(() => toast('Səs açılmadı'));
  }

  sub(onValue(query(at(`dm/${cid}/msgs`), limitToLast(60)), (s) => { list = []; s.forEach((c) => { list.push({ id: c.key, ...c.val() }); }); draw(); if (list.length) first = false; read(); }, () => toast('Yazışma açılmadı')));
  sub(onValue(at(`dm/${cid}/typing/${o}`), (s) => { typing = s.val() || 0; st(); }, () => {})); sub(onValue(at(`dm/${cid}/seen/${o}`), (s) => { seen = s.val() || 0; draw(); }, () => {}));
  const t = setInterval(st, 1500); sub(() => clearInterval(t)); sub(on('people', () => { lock(); read(); })); sub(on('home', draw));
  const vis = () => read(); document.addEventListener('visibilitychange', vis); sub(() => document.removeEventListener('visibilitychange', vis));
  { let H0 = 0; const ro = new ResizeObserver(() => { if (H0 && L.scrollHeight - L.scrollTop - H0 < 90) L.scrollTop = L.scrollHeight; H0 = L.clientHeight; }); ro.observe(L); sub(() => ro.disconnect()); }
  let ty = 0; f.t.oninput = () => { f.classList.toggle('has', !!f.t.value.trim()); if (Date.now() - ty > 2500) { ty = Date.now(); set(at(`dm/${cid}/typing/${S.uid}`), serverTimestamp()).catch(() => {}); } };
  const send = async (text, x, p) => { try { first = true; await sendDm(o, text, x, p); } catch (e) { toast(S.ignore[o] ? 'Bu adamı bloklamısan' : /icazə/i.test(errText(e)) ? 'Mesaj getmədi: yazmağa icazən yoxdur' : errText(e)); throw e; } };
  f.onsubmit = async (e) => { e.preventDefault(); const raw = f.t.value, text = clean(raw, 500); if (!text) return; f.t.value = ''; f.classList.remove('has'); f.t.focus(); try { await send(text); } catch (x) { f.t.value = raw; f.classList.add('has'); } };
  f.onmousedown = (e) => { if (e.target.closest('[data-keep]')) e.preventDefault(); };
  const H = { add: () => addFriend(o), rec: startRec, recx: dropRec, recok: sendRec, vplay, img: () => pickFile(async (x) => { try { const img = await shrink(x, 640); await send('Şəkil', { img }, 'Şəkil göndərdi'); } catch (e) { if (typeof e === 'string') toast(e); } }), room: (id) => go('room/' + id), view: (_, el) => sheet(`<img class="full" src="${el.src}" alt="Şəkil">`, { cls: 'viewer', label: 'Şəkil' }),
    once: (id) => { const m = list.find((x) => x.id === id); if (m) sheet(`<h2>Gizli mesaj</h2><p class="secret">${esc(m.text)}</p><p class="hint">Bağlayanda həmişəlik silinəcək.</p>`, { label: 'Gizli mesaj', onClose: () => remove(at(`dm/${cid}/msgs/${id}`)).catch(() => {}) }); } };
  let lt = 0, lid = '';
  root.onclick = (e) => { const b = e.target.closest('[data-h]'); if (b) return H[b.dataset.h]?.(b.dataset.u, b); const m = e.target.closest('[data-m]'); if (!m || e.target.closest('a')) return; if (lid === m.dataset.m && Date.now() - lt < 320) { const x = list.find((k) => k.id === lid), c = x?.r?.[S.uid]; if (!c) fly(prefs.react, 2); set(at(`dm/${cid}/msgs/${lid}/r/${S.uid}`), c ? null : prefs.react).catch(fail); lt = 0; } else { lid = m.dataset.m; lt = Date.now(); } };
  const menu = async (id) => { const x = list.find((k) => k.id === id); if (x?.from === S.uid && await ask('Mesaj silinsin?', 'Hər iki tərəfdən silinəcək.', 'Sil', true)) remove(at(`dm/${cid}/msgs/${id}`)).catch(fail); };
  L.addEventListener('contextmenu', (e) => { const m = e.target.closest('.mine[data-m]'); if (m) { e.preventDefault(); menu(m.dataset.m); } });
  sub(() => { root.onclick = null; }); st(); lock(); draw();
}

/* ---------- qalereya ---------- */
const galPic = (o, p) => picTag('g:' + p.id, `/api/album?owner=${encodeURIComponent(o)}&id=${encodeURIComponent(p.id)}`);
const album = async (o) => { const r = await fetch('/api/album?owner=' + encodeURIComponent(o), { headers: { Authorization: 'Bearer ' + await token() }, cache: 'no-store' }); if (!r.ok) throw new Error('Qalereya açılmadı'); return (await r.json()).photos || []; };
const viewPic = (o, p) => sheet(`<div class="full">${galPic(o, p)}</div>`, { cls: 'viewer', label: 'Şəkil' });

/* ---------- profilə baxanlar ---------- */
let lastView = {};
function recordView(u) { // "Gizli bax" açıqdırsa iz qalmır (əvəzində özün də baxanları görmürsən)
  if (prefs.ghost || u === S.uid || S.ignore[u] || Date.now() - (lastView[u] || 0) < 600e3) return; lastView[u] = Date.now();
  update(at(`visits/${u}/${S.uid}`), { nick: S.me.nick, ph: S.me.photoId || null, seen: serverTimestamp(), n: increment(1) }).catch(() => {});
}
const seenAt = (x) => x?.seen || (!x?.m && x?.ts) || 0; // köhnə qeydlərdə yalnız ts var
const viewers = () => (prefs.ghost ? [] : Object.entries(S.met).filter(([u, x]) => seenAt(x) && !S.ignore[u] && u !== S.uid).map(([u, x]) => ({ u, at: seenAt(x), n: x.n || 1 })).sort((a, b) => b.at - a.at).slice(0, 100));
export const newViewers = () => { const t = store.get('cx_vseen', 0); return viewers().filter((v) => v.at > t).length; };
function viewersSheet() {
  const t0 = store.get('cx_vseen', 0), s = sheet('', { label: 'Profilinə baxanlar' });
  const draw = () => { const l = viewers(); need(l.slice(0, 40).map((v) => v.u)); s.body.innerHTML = `<h2>Profilinə baxanlar <em>${l.length || ''}</em></h2><div class="rows">${l.map((v) => `<div class="row"><button class="rowb" data-u="${esc(v.u)}">${av(info(v.u), '', S.online[v.u] ? 'on' : '')}<div><b>${esc(info(v.u).nick)}${v.at > t0 ? '<i class="newt">yeni</i>' : ''}</b><small>${ago(v.at)}${v.at > now() - 6e4 ? '' : ' əvvəl'}${v.n > 1 ? ` · ${v.n} dəfə baxıb` : ''}</small></div></button>${S.friends[v.u] ? '' : `<button class="ib" data-add="${esc(v.u)}" aria-label="Dost əlavə et">${ic('addu')}</button>`}</div>`).join('') || `<p class="empty">${prefs.ghost ? 'Gizli baxış açıqdır, ona görə siyahı görünmür. Ayarlardan söndürə bilərsən.' : 'Hələ heç kim baxmayıb. Kimsə profilini açanda burada görünəcək.'}</p>`}</div>`; };
  s.sub(on('people', draw)); draw(); store.set('cx_vseen', now()); emit('people');
  s.body.onclick = (e) => { const b = e.target.closest('[data-u]'), d = e.target.closest('[data-add]'); if (d) return addFriend(d.dataset.add); if (b) openProfile(b.dataset.u); };
}

/* ---------- profil görünüşü ---------- */
// bölmələrin sırası və gizlədilənlər users/{uid}/cover sahəsində saxlanır: "~bgfsd-s"
const SECS = { b: ['quote', 'Haqqında'], g: ['img', 'Qalereya'], f: ['people', 'Dostlar'], s: ['note', 'Sevimli mahnı'], d: ['tile', 'Domino'] };
function plan(x) { const m = /^~([bgfsd]{1,5})(?:-([bgfsd]{0,5}))?$/.exec(x?.cover || ''), o = [...new Set(m ? m[1] : '')]; for (const k of 'bgfsd') if (!o.includes(k)) o.push(k); return { o, h: new Set(m?.[2] || '') }; }
const photoOf = (x) => x?.photoId || x?.ph;
function backdrop(s, x) { let e = $('.pbg', s.el); if (!e) { e = document.createElement('div'); e.className = 'pbg'; e.setAttribute('aria-hidden', 'true'); $('.panel', s.el).prepend(e); } const k = photoOf(x) || x.nick; if (e.dataset.k === k) return; e.dataset.k = k; blurInto(e, x); }
// bulanıq fon kiçik kətanda çəkilib böyüdülür: ağır CSS bulanıqlığı bəzi telefonlarda fonu parçalayır
export function blurInto(e, x) {
  const mk = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; return [c, g]; };
  const paint = (f) => { const [a, ga] = mk(14), [b, gb] = mk(56); f(ga, 14); gb.drawImage(a, 0, 0, 56, 56); e.replaceChildren(b); };
  const h = hues(x); paint((g, n) => { const l = g.createLinearGradient(0, 0, n, n); l.addColorStop(0, `hsl(${h[0]} 72% 50%)`); l.addColorStop(1, `hsl(${h[1]} 70% 30%)`); g.fillStyle = l; g.fillRect(0, 0, n, n); });
  const ph = photoOf(x); if (ph) pic('p:' + ph, '/api/photo?id=' + encodeURIComponent(ph)).then((u) => { const i = new Image(); i.onload = () => paint((g, n) => g.drawImage(i, 0, 0, n, n)); i.src = u; }).catch(() => {});
}
const head = (x, c, live, own, off = 'Oflayn') => `<div class="phead">${own ? `<button class="avb ph" data-p="photo" aria-label="Profil şəklini dəyiş">${av(x, 'xl ring')}<span class="pen">${ic('plus')}</span></button>` : photoOf(x) ? `<button class="avb" data-p="face" aria-label="Şəkli böyüt">${av(x, 'xl ring')}</button>` : av(x, 'xl ring')}<div><h2>${own ? `<button class="edb" data-p="ed" data-v="name" aria-label="Adını dəyiş">${esc(x.nick)}${ic('pencil')}</button>` : esc(x.nick)}</h2><small>${own ? `<button class="edb" data-p="ed" data-v="tag" aria-label="Etiketini dəyiş">@${esc(x.tag || x.id || '')}${ic('pencil')}</button>` : `@${esc(x.tag || x.id || '')}`}${flag(c)}${x.city ? `<span>${esc(x.city)}</span>` : ''}</small><p class="${live ? 'on' : ''}"><i></i>${live || off}</p></div></div>`;
const face = (x) => sheet(`<div class="full">${picTag('p:' + photoOf(x), '/api/photo?id=' + encodeURIComponent(photoOf(x)))}</div>`, { cls: 'viewer', label: 'Şəkil' });
const pals = (l) => `<div class="pals">${l.map((u) => `<button data-p="pal" data-u="${esc(u)}">${av(info(u), 'l', S.online[u] ? 'on' : '')}<span>${esc(info(u).nick)}</span></button>`).join('')}</div>`;
// own: redaktə görünüşü (göz və tutacaqla); başqa halda gizli və boş bölmələr göstərilmir
function sections(x, u, ph, fr, { own = false, all = false, ftab = 'near' } = {}) {
  const p = plan(x);
  return `<div class="secs">${p.o.map((k) => {
    const hid = p.h.has(k); if (hid && !own) return ''; let body = '', extra = '', n = '';
    if (k === 'b') body = x.bio ? `<${own ? 'button data-p="bio"' : 'p'} class="biot">“${esc(x.bio)}”</${own ? 'button' : 'p'}>` : own ? '<button class="biot dim" data-p="bio">Özün haqqında bir-iki söz yaz</button>' : '';
    if (k === 'g') { const l = own || all ? ph || [] : (ph || []).filter((q) => !q.fr); n = l.length || ''; if (l.length || own) body = `<div class="strip">${own ? `<button class="addp" data-p="addpic" aria-label="Şəkil əlavə et">${ic('plus')}</button>` : ''}${l.map((q) => `<button data-p="pic" data-id="${esc(q.id)}" aria-label="Şəkli böyüt">${galPic(u, q)}${own && q.fr ? `<i class="gh">${ic('eyeoff')}</i>` : ''}</button>`).join('')}</div>`; if (own) extra = `<button class="ib" data-p="tab" data-v="gal" aria-label="Qalereyanı düzəlt">${ic('gear')}</button>`; }
    if (k === 'f') { n = own ? friendIds().length || '' : fr?.length || ''; const l = own ? friendIds().filter((f) => ftab !== 'on' || S.online[f]).sort((a, b) => (S.inbox[b]?.ts || 0) - (S.inbox[a]?.ts || 0)).slice(0, 20) : (fr || []).slice(0, 20); need(l); if (own) extra = `<div class="seg mini"><button class="seg-b ${ftab === 'near' ? 'on' : ''}" data-p="ftab" data-v="near">Yaxınlar</button><button class="seg-b ${ftab === 'on' ? 'on' : ''}" data-p="ftab" data-v="on">Onlayn</button></div>`; body = l.length ? pals(l) : own ? `<p class="dimt">${ftab === 'on' ? 'Hazırda onlayn dostun yoxdur.' : 'Dostların burada görünəcək.'}</p>` : ''; }
    if (k === 's') { const ok = isVid(x.song?.vid), r = ok ? `<img src="${thumb(x.song.vid)}" alt=""><b class="t2">${esc(x.song.title)}</b>` : `<span class="noth">${ic('plus')}</span><b>Sevimli mahnını seç</b>`; if (ok || own) body = `<button class="songc" data-p="${own ? 'song' : 'play'}">${r}${own ? '' : `<span class="btn sm">Dinlə</span>`}</button>`; }
    if (k === 'd' && (x.wins || own)) body = `<p class="winl"><b>${+x.wins || 0}</b> qələbə</p>`;
    if (!body) return '';
    return `<section class="ps ${hid ? 'hid' : ''}" data-s="${k}"><header>${ic(SECS[k][0])}<h4>${SECS[k][1]}${n ? ` (${n})` : ''}</h4>${extra}${own ? `<button class="ib" data-p="eye" data-v="${k}" aria-pressed="${!hid}" aria-label="${SECS[k][1]}: ${hid ? 'göstər' : 'gizlət'}">${ic(hid ? 'eyeoff' : 'eye')}</button><button class="ib hd" aria-label="${SECS[k][1]} bölməsinin yerini dəyiş">${ic('grip')}</button>` : ''}</header>${body}</section>`;
  }).join('')}</div>`;
}
// bölməni tutacaqdan tutub yuxarı-aşağı aparmaq
function sortable(body, done) {
  body.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.hd'); if (!h) return; e.preventDefault(); const el = h.closest('.ps'), box = el.parentElement; let y0 = e.clientY, moved = false;
    h.setPointerCapture(e.pointerId); el.classList.add('drag');
    const mv = (v) => {
      const p = el.previousElementSibling, n = el.nextElementSibling, y = v.clientY; const swap = (f) => { const t = el.offsetTop; f(); y0 += el.offsetTop - t; moved = true; navigator.vibrate?.(8); };
      if (p && y < p.getBoundingClientRect().top + p.offsetHeight / 2) swap(() => box.insertBefore(p, el.nextSibling)); else if (n && y > n.getBoundingClientRect().top + n.offsetHeight / 2) swap(() => box.insertBefore(n, el));
      el.style.transform = `translateY(${y - y0}px)`;
    };
    const end = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', end); h.removeEventListener('pointercancel', end); el.classList.remove('drag'); el.style.transform = ''; if (moved) done($$('.ps', box).map((q) => q.dataset.s)); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
  });
}

/* ---------- ana ekrana quraşdırmaq (brauzerin öz quraşdırması) ---------- */
export const isApp = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
async function askInstall() { // brauzerin öz quraşdırma pəncərəsi
  const e = window.__install; if (!e) return false; window.__install = null;
  try { await e.prompt(); if ((await e.userChoice).outcome === 'accepted') toast('Çayxana quraşdırılır'); return true; } catch (x) { return false; }
}
async function install() {
  if (await askInstall()) return;
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), inapp = !ios && /; wv\)|FBAN|FBAV|Instagram|TikTok|musical_ly/.test(ua), can = 'onbeforeinstallprompt' in window;
  const steps = (l) => `<ol class="ins">${l.map((x) => `<li><span>${x}</span></li>`).join('')}</ol>`;
  const manual = ios ? steps(['Səhifəni Safari ilə aç', 'Aşağıdakı <b>Paylaş</b> düyməsinə bas', '<b>Ana ekrana əlavə et</b> seç']) : /SamsungBrowser/.test(ua) ? steps(['Aşağıda sağdakı <b>☰</b> menyusunu aç', '<b>Səhifəni əlavə et</b> seç', '<b>Ana ekran</b> seç, sonra <b>Əlavə et</b>']) : steps(['Brauzerin yuxarı sağındakı <b>⋮</b> menyusunu aç', '<b>Tətbiqi quraşdır</b> və ya <b>Ana ekrana əlavə et</b> seç', '<b>Quraşdır</b> düyməsinə bas']);
  if (inapp) return sheet(`<h2>Quraşdır</h2><p>Bu pəncərədən quraşdırmaq olmur. Çayxananı Chrome ilə aç, sonra yenə <b>Quraşdır</b> bas.</p><a class="btn wide" href="intent://${location.host}/#Intent;scheme=https;package=com.android.chrome;end">Chrome ilə aç</a>`, { label: 'Quraşdır' });
  if (ios || !can) return sheet(`<h2>Quraşdır</h2>${ios ? '<p class="hint">iPhone düymə ilə quraşdırmağa icazə vermir, bunu özün etməlisən.</p>' : ''}${manual}`, { label: 'Quraşdır' });
  const done = await Promise.resolve(navigator.getInstalledRelatedApps?.()).catch(() => null);
  if (done?.length) return sheet('<h2>Artıq quraşdırılıb</h2><p>Telefonun ana ekranında və ya tətbiqlər siyahısında <b>Çayxana</b> ikonunu tap.</p>', { label: 'Quraşdır' });
  // icazə hələ gəlməyib: gələn kimi düymə açılır
  const s = sheet(`<h2>Quraşdır</h2><button class="btn wide" data-go disabled>Hazırlanır…</button><p class="hint" data-t>Brauzer icazə verən kimi düymə açılacaq, yarım dəqiqə çəkə bilər.</p><div data-m></div>`, { label: 'Quraşdır' }), b = $('[data-go]', s.el);
  const ready = () => { if (!window.__install) return; b.disabled = false; b.textContent = 'Quraşdır'; $('[data-t]', s.el).textContent = 'Hazırdır, düyməyə bas.'; $('[data-m]', s.el).innerHTML = ''; };
  const t = setTimeout(() => { if (window.__install) return; $('[data-t]', s.el).textContent = 'Brauzer hələ icazə vermir. Çayxana artıq quraşdırılıbsa, ikonu ana ekrandadır. Deyilsə, belə et:'; $('[data-m]', s.el).innerHTML = manual; }, 40e3);
  addEventListener('installready', ready); s.sub(() => { clearTimeout(t); removeEventListener('installready', ready); }); ready();
  b.onclick = async () => { b.disabled = true; await askInstall(); s.close(); };
}

/* ---------- statistika ---------- */
// users/{uid}/stats/rmin: otaqlarda keçən dəqiqələr; visits/{mən}/{dost}/t: birlikdə keçən dəqiqələr; visits/{mən}/{mən}/fs: dostluq tarixləri
const dur = (m) => (m < 60 ? `<b>${m}</b> dəq` : `<b>${Math.floor(m / 60).toLocaleString('en-US')}</b> saat`);
function stats(x, u) {
  const card = (i, l, v) => `<div class="stc">${ic(i)}<div><small>${l}</small><p>${v}</p></div></div>`, fs = u && S.met[S.uid]?.fs?.[u], d = fs && new Date(fs);
  return `<section class="ps"><header>${ic('stat')}<h4>Statistika</h4></header><div class="stg">${card('utime', 'Otaqlarda vaxt', dur(+x.stats?.rmin || 0))}${u && S.friends[u] === 'ok' ? card('cal', 'Birlikdə keçən vaxt', dur(+S.met[u]?.t || 0)) : ''}${d ? card('clock', 'Dostluq tarixi', `<b class="sm">${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}</b>`) : ''}</div></section>`;
}

// statistika "Haqqında"dan sonra, o yoxdursa ən yuxarıda
const withStats = (sec, st) => { const i = /^<div class="secs"><section class="ps [^"]*" data-s="b"/.test(sec) ? sec.indexOf('</section>') + 10 : 18; return sec.slice(0, i) + st + sec.slice(i); };

/* ---------- başqasının profili: Profil | Mesajlar ---------- */
export function openProfile(u, tab = 'prof') {
  if (u === S.uid) return openMe();
  if (!/^[\w-]{4,128}$/.test(u || '')) return;
  const s = sheet('<div class="ptop"><div class="skel big"></div></div><div class="pmain"></div>', { cls: 'prof two', label: 'Profil' }); let x = null, ph = [], fr = null, shown = '', cs = [];
  const top = $('.ptop', s.el), main = $('.pmain', s.el), put = (e, h) => { if (e._h !== h) { const y = e.scrollTop; e.innerHTML = e._h = h; e.scrollTop = y; } };
  const endChat = () => cs.splice(0).forEach((f) => { try { f(); } catch (e) {} }); s.sub(endChat);
  const draw = () => {
    if (!x || !s.el.isConnected) return; const o = S.online[u], f = S.friends[u], r = o?.room && S.rooms?.[o.room], mine = currentRoom(), un = S.inbox[u]?.unread; backdrop(s, x);
    put(top, `<div class="ph1">${head(x, o?.c, o ? 'Onlayn' : '', false, lastSeen(x))}<button class="ib" data-p="menu" aria-label="Digər seçimlər">${ic('dots')}</button></div><div class="seg tabs2" role="tablist">${[['prof', 'user', 'Profil'], ['msg', 'chat', 'Mesajlar']].map(([k, i, l]) => `<button class="seg-b ${tab === k ? 'on' : ''}" role="tab" data-p="tab" data-v="${k}" aria-selected="${tab === k}">${ic(i)}${l}${k === 'msg' && un && tab !== 'msg' ? `<b class="un">${un}</b>` : ''}</button>`).join('')}</div>`);
    s.el.classList.toggle('msgs', tab === 'msg');
    if (tab === 'msg') { if (shown !== 'msg') { shown = 'msg'; main._h = null; mountChat(main, (f2) => cs.push(f2), u, x); } return; }
    if (shown === 'msg') { endChat(); main._h = null; } shown = 'prof';
    const inv = f === 'ok' && mine && canInvite(S.rooms?.[mine], u), act = f === 'ok' ? '' : f === 'sent' ? `<button class="btn ghost" data-p="cancel">${ic('wait')}Təklifi geri götür</button>` : f === 'got' ? `<button class="btn" data-p="yes">${ic('check')}Dostluğu qəbul et</button>` : `<button class="btn" data-p="add">${ic('addu')}Dost əlavə et</button>`;
    const sec = withStats(sections(x, u, ph, fr, { all: f === 'ok' }), stats(x, u));
    put(main, `${act || inv ? `<div class="pact">${act}${inv ? `<button class="btn" data-p="inv">${ic('play')}Otağa çağır</button>` : ''}</div>` : ''}
      ${r && o.room !== mine && mayJoin(o.room, r) ? `<button class="nowc" data-p="room"><img src="${thumb(r.now?.vid)}" alt=""><div><small>İndi dinləyir</small><b class="t2">${esc(r.now?.title || 'Otaqdadır')}</b></div><span class="btn sm">Qoşul</span></button>` : ''}
      ${sec}`);
  };
  const menu = () => {
    const f = S.friends[u], m = sheet(`<div class="card list">${f === 'ok' ? `<button class="li" data-p="unf"><span><b>Dostluqdan çıxar</b></span>${ic('x')}</button>` : ''}<button class="li" data-p="rep"><span><b>Şikayət et</b></span>${ic('flag')}</button><button class="li red" data-p="${S.ignore[u] ? 'unblock' : 'block'}"><span><b>${S.ignore[u] ? 'Blokdan çıxar' : 'Blokla'}</b></span>${ic('block')}</button></div>`, { label: 'Seçimlər' });
    m.body.onclick = (e) => { const b = e.target.closest('[data-p]'); if (!b) return; m.close(); ({ unf: async () => { if (await ask(`${x.nick} dostluqdan çıxarılsın?`, '', 'Çıxar', true)) dropFriend(u); }, rep: () => report(u, x.nick), block: () => block(u, x.nick), unblock: () => unblock(u) })[b.dataset.p]?.(); };
  };
  getUser(u, true).then((v) => { if (!v) { top.innerHTML = '<p class="empty">Bu profil silinib.</p>'; return; } x = v; draw(); recordView(u); });
  album(u).then((p) => { ph = p; draw(); }).catch(() => {});
  get(at('friends/' + u)).then((v) => { const m = new Set(friendIds()); fr = Object.entries(v.val() || {}).filter(([k, t]) => t === 'ok' && k !== S.uid && !S.ignore[k]).map(([k]) => k).sort((a, b) => m.has(b) - m.has(a) || !!S.online[b] - !!S.online[a]); draw(); }).catch(() => {});
  s.sub(on('people', draw)); s.sub(on('home', draw));
  const H = { tab: (d) => { if (tab === d.v) return; tab = d.v; draw(); slideIn(main, tab === 'msg' ? 1 : -1); }, menu, add: () => addFriend(u), yes: () => acceptFriend(u), cancel: () => dropFriend(u), inv: () => invite(u, currentRoom(), S.rooms[currentRoom()]?.now), room: () => go('room/' + S.online[u]?.room), face: () => face(x), pal: (d) => openProfile(d.u), play: () => playSong(x.song), pic: (d) => { const q = ph.find((y) => y.id === d.id); if (q) viewPic(u, q); } };
  s.body.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b && x) H[b.dataset.p]?.(b.dataset); };
  swipe($('.panel', s.el), (d) => x && H.tab({ v: d > 0 ? 'msg' : 'prof' }));
}

const playSong = (v) => (currentRoom() ? emit('addsong', v) : createRoom({ vid: v.vid, title: v.title }));

/* ---------- öz profilim ---------- */
export function openMe(tab = 'prof') {
  const s = sheet('', { cls: 'prof me', label: 'Profilim' }); let ph = null, as = null, ftab = 'near', html = '', ed = '';
  const load = () => album(S.uid).then((p) => { ph = p; draw(); }).catch(() => { ph = []; draw(); });
  const sw = (k, t, d) => `<label class="li"><span><b>${t}</b><small>${d}</small></span><input type="checkbox" class="sw" data-k="${k}" ${prefs[k] ? 'checked' : ''}></label>`;
  function draw() {
    const m = S.me; if (!m || ed || $('.ps.drag', s.el)) return; backdrop(s, m); let h;
    if (as) h = `<div class="asbar">${ic('eye')}<span>${as === 'dost' ? 'Dostların səni belə görür' : 'Yad adamlar səni belə görür'}</span><button class="btn sm ghost" data-p="asoff">Bağla</button></div>${head(m, country(), 'Onlayn')}${withStats(sections(m, S.uid, ph, friendIds(), { all: as === 'dost' }), stats(m))}`;
    else {
      const T = [['set', 'gear', 'Ayarlar'], ['gal', 'img', 'Qalereya'], ['prof', 'user', 'Profil']], vs = viewers(), nv = newViewers(), ps = pushState();
      if (tab === 'prof') need(vs.slice(0, 4).map((v) => v.u));
      h = `${head(m, prefs.hideWhere ? null : country(), 'Onlayn', true)}<div class="seg tabs3">${T.map(([k, i, l]) => `<button class="seg-b ${tab === k ? 'on' : ''}" data-p="tab" data-v="${k}" aria-pressed="${tab === k}">${k === 'gal' && ph?.length ? `<i class="cnt">${ph.length}</i>` : ic(i)}${l}</button>`).join('')}</div>`
      + (tab === 'prof' ? `<div class="card list"><button class="li" data-p="views">${ic('eye')}<span><b>Profilinə baxanlar</b><small>${prefs.ghost ? 'Gizli baxış açıqdır' : vs.length ? (nv ? `${nv} yeni baxış` : 'Son baxan: ' + ago(vs[0].at) + (vs[0].at > now() - 6e4 ? '' : ' əvvəl')) : 'Hələ heç kim baxmayıb'}</small></span>${vs.length ? `<span class="stk">${vs.slice(0, 4).map((v) => av(info(v.u), 'xs')).join('')}</span>` : ''}${nv ? `<b class="un">${nv}</b>` : ic('next')}</button></div>
        <h3 class="up">${ic('eye')}Profilinə kənardan bax</h3><div class="card list"><button class="li" data-p="as" data-v="dost">${ic('user')}<span><b>Dost kimi bax</b></span>${ic('next')}</button><button class="li" data-p="as" data-v="yad">${ic('eye')}<span><b>Yad adam kimi bax</b></span>${ic('next')}</button></div>
        ${stats(m)}${sections(m, S.uid, ph, null, { own: true, ftab })}<p class="hint mid">Gözə bassan, bölmə gizlənir. İki xətdən tutub yerini dəyişə bilərsən.</p>`
      : tab === 'gal' ? `<p class="hint">Gözə bassan, şəkli yalnız dostların görəcək.</p><div class="gal"><button class="addp" data-p="addpic" aria-label="Şəkil əlavə et">${ic('plus')}</button>${(ph || []).map((p, i) => `<div class="gp"><button data-p="pic" data-id="${esc(p.id)}" aria-label="Şəkli böyüt">${galPic(S.uid, p)}</button><button class="gi l ${p.fr ? 'on' : ''}" data-p="vis" data-i="${i}" aria-label="${p.fr ? 'Hamıya göstər' : 'Yalnız dostlara göstər'}">${ic(p.fr ? 'eyeoff' : 'eye')}</button><button class="gi" data-p="delpic" data-i="${i}" aria-label="Şəkli sil">${ic('trash')}</button></div>`).join('')}</div>${ph === null ? '<div class="skel"></div>' : ''}`
      : `<h3 class="up">${ic('user')}Hesabım</h3><div class="card list"><div class="li"><span><b>Giriş nicki: ${esc(m.login)}</b><small>Bununla və ya etiketinlə girirsən</small></span>${ic('check')}</div><button class="li" data-p="bio"><span><b>Haqqında və şəhər</b><small>${esc(m.city || 'Şəhərini yaz')}</small></span>${ic('next')}</button><button class="li" data-p="pass"><span><b>Şifrəni dəyiş</b></span>${ic('key')}</button>${m.photoId ? `<button class="li" data-p="nophoto"><span><b>Profil şəklini sil</b></span>${ic('trash')}</button>` : ''}</div>
        ${ps === 'none' ? '' : `<h3 class="up">${ic('bell')}Bildirişlər</h3><div class="card list">${ps === 'denied' ? `<div class="li"><span><b>Bildirişlər bağlıdır</b><small>Telefonun ayarlarından Çayxanaya icazə ver</small></span>${ic('bell')}</div>` : `<label class="li"><span><b>Telefona bildiriş gəlsin</b><small>Dəvət, mesaj və dostluq təklifi</small></span><input type="checkbox" class="sw" data-push ${ps === 'on' ? 'checked' : ''}></label>`}</div>`}
        <h3 class="up">${ic('spark')}Seçimlər</h3><div class="card list"><button class="li" data-p="emo"><span><b>Sürətli reaksiya</b><small>Söhbətə iki dəfə toxunanda uçur</small></span><i class="emo">${esc(prefs.react)}</i></button>${sw('sfx', 'Domino səsləri', 'Daş və qarışdırma səsi')}${sw('motion', 'Canlı fon', 'Söndürsən, batareyaya qənaət edir')}</div>
        <h3 class="up">${ic('lock')}Məxfilik</h3><div class="card list">${sw('hideWhere', 'Harada olduğumu gizlət', 'Otağın və bayrağın görünmür')}${sw('ghost', 'Profillərə gizli bax', 'Açıq olsa, sən də baxanları görmürsən')}</div>
        <div class="card list">${window.Capacitor?.isNativePlatform?.() ? `<a class="li" href="https://github.com/Akoleyenda/Cayxana/releases/latest/download/Cayxana.apk"><span><b>Tətbiqi yenilə</b></span>${ic('phone')}</a>` : isApp() ? '' : `<button class="li" data-p="install"><span><b>Quraşdır</b><small>Ana ekrana əlavə olunur, fayl yükləmək lazım deyil</small></span>${ic('phone')}</button>`}${S.admin ? `<button class="li" data-p="admin"><span><b>Admin paneli</b></span>${ic('shield')}</button>` : ''}<button class="li red" data-p="out"><span><b>Hesabdan çıx</b></span>${ic('out')}</button></div>`);
    }
    if (h === html) return; const y = s.body.scrollTop, sx = $('.strip', s.body)?.scrollLeft; s.body.innerHTML = html = h; s.body.scrollTop = y; if (sx) $('.strip', s.body).scrollLeft = sx;
  }
  s.body.onchange = async (e) => { const k = e.target.dataset.k; if (k) { setPref(k, e.target.checked); draw(); } if (e.target.dataset.push !== undefined) { if (e.target.checked) await enablePush(); else await disablePush(); html = ''; draw(); } };
  for (const ev of ['me', 'people']) s.sub(on(ev, draw));
  const saveCover = (o, hid) => set(at(`users/${S.uid}/cover`), '~' + o.join('') + (hid.size ? '-' + [...hid].join('') : '')).catch(fail);
  sortable(s.body, (o) => { const p = plan(S.me); for (const k of p.o) if (!o.includes(k)) o.push(k); html = ''; saveCover(o, p.h); });
  const H = {
    ed: (d, b) => edit(d.v, b), tab: (d) => { ed = ''; html = ''; tab = d.v; draw(); s.body.scrollTop = 0; }, ftab: (d) => { ftab = d.v; draw(); }, as: (d) => { as = d.v; draw(); s.body.scrollTop = 0; }, asoff: () => { as = null; draw(); s.body.scrollTop = 0; },
    install, views: viewersSheet, eye: (d) => { const p = plan(S.me); if (p.h.has(d.v)) p.h.delete(d.v); else p.h.add(d.v); toast(SECS[d.v][1] + (p.h.has(d.v) ? ': gizlədildi' : ': görünür')); return saveCover(p.o, p.h); },
    pal: (d) => openProfile(d.u), face: () => face(S.me), play: () => {},
    bio: () => { const q = sheet(`<h2>Haqqında</h2><form class="col"><label>Özün haqqında<textarea name="bio" rows="3" maxlength="160" placeholder="Bir-iki söz, ya da sevdiyin deyim">${esc(S.me.bio || '')}</textarea></label><label>Şəhər<input name="city" maxlength="30" value="${esc(S.me.city || '')}" placeholder="Məsələn, Sumqayıt"></label><button class="btn wide">Yadda saxla</button></form>`, { label: 'Haqqında' }); $('form', q.el).onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await update(at('users/' + S.uid), { bio: clean(f.bio.value, 160), city: clean(f.city.value, 30) }); q.close(); toast('Yadda saxlanıldı'); } catch (x) { fail(x); } }; },
    photo: () => pickFile(async (f) => { try { toast('Şəkil yüklənir…'); const img = await square(f); await api('/api/photo', { image: img.split(',')[1] }); const id = (await get(at(`users/${S.uid}/photoId`))).val(); update(at('online/' + S.uid), { photoId: id }).catch(() => {}); if (currentRoom()) update(at(`rooms/${currentRoom()}/members/${S.uid}`), { p: id }).catch(() => {}); toast('Profil şəkli yeniləndi'); } catch (e) { fail(e); } }),
    nophoto: async () => { try { await api('/api/photo', null, 'DELETE'); update(at('online/' + S.uid), { photoId: null }).catch(() => {}); toast('Şəkil silindi'); } catch (e) { fail(e); } },
    addpic: () => pickFile(async (f) => { try { toast('Şəkil yüklənir…'); await api('/api/album', { photo: await shrink(f, 900, 0.72, 105000) }); await load(); toast('Qalereyaya əlavə olundu'); } catch (e) { fail(e); } }),
    vis: async (d) => { const p = ph[d.i]; p.fr = !p.fr; draw(); try { await api('/api/album', { id: p.id, fr: p.fr }, 'PATCH'); toast(p.fr ? 'Yalnız dostların görəcək' : 'Hamı görəcək'); } catch (e) { p.fr = !p.fr; draw(); fail(e); } },
    delpic: async (d) => { const p = ph[d.i]; if (!(await ask('Şəkil silinsin?', '', 'Sil', true))) return; try { await api('/api/album', { id: p.id }, 'DELETE'); ph = ph.filter((x) => x !== p); draw(); } catch (e) { fail(e); } },
    pic: (d) => { const q = ph.find((y) => y.id === d.id); if (q) viewPic(S.uid, q); },
    song: async () => { const { openPicker } = await import('./picker.mjs'); const p = openPicker({ title: 'Sevimli mahnını seç', onPick: async (v) => { try { await set(at(`users/${S.uid}/song`), { vid: v.vid, title: v.title.slice(0, 120) }); p.close(); toast('Yadda saxlanıldı'); } catch (e) { fail(e); } } }); },
    emo: () => { const L = ['❤️', '😂', '🔥', '👏', '😍', '😮', '😢', '💃', '🎉', '☕', '👍', '🌹'], q = sheet(`<h2>Sürətli reaksiyanı seç</h2><div class="emos">${L.map((x) => `<button data-e="${x}">${x}</button>`).join('')}</div>`, { label: 'Reaksiya' }); q.body.onclick = (e) => { const b = e.target.closest('[data-e]'); if (b) { setPref('react', b.dataset.e); q.close(); draw(); } }; },
    pass: () => { const q = sheet(`<h2>Şifrəni dəyiş</h2><form class="col"><label>Hazırkı şifrə<input name="a" type="password" autocomplete="current-password" required></label><label>Yeni şifrə<input name="b" type="password" minlength="6" autocomplete="new-password" required></label><p class="err" role="alert"></p><button class="btn wide">Dəyiş</button></form>`, { label: 'Şifrə' }); $('form', q.el).onsubmit = async (e) => { e.preventDefault(); const f = e.target, er = $('.err', q.el); try { const us = auth.currentUser; await A.reauthenticateWithCredential(us, A.EmailAuthProvider.credential(us.email, f.a.value)); await A.updatePassword(us, f.b.value); q.close(); toast('Şifrə dəyişdirildi'); } catch (x) { er.textContent = /credential|wrong/.test(x?.code || '') ? 'Hazırkı şifrə səhvdir' : errText(x); } }; },
    admin: () => go('admin'), out: async () => { if (await ask('Hesabdan çıxırsan?', '', 'Çıx')) emit('logout'); },
  };
  // adın və ya etiketin üstünə vuranda yerindəcə yazı sahəsi açılır
  function edit(k, b) {
    if (ed) return; ed = k; const tag = k === 'tag', cur = tag ? S.me.tag || '' : S.me.nick, f = document.createElement('form'); f.className = 'edf ' + k;
    f.innerHTML = `${tag ? '<i>@</i>' : ''}<input maxlength="20" value="${esc(cur)}" placeholder="${tag ? 'etiket' : 'Ad'}" autocomplete="off" autocapitalize="${tag ? 'none' : 'words'}" spellcheck="false" enterkeyhint="done" aria-label="${tag ? 'Etiket' : 'Ad'}"><button class="ib" aria-label="Yadda saxla">${ic('check')}</button><button type="button" class="ib" data-no aria-label="Ləğv et">${ic('x')}</button><em role="status"></em>`;
    b.replaceWith(f); const i = $('input', f), say = $('em', f), msg = (t, c = '') => { say.textContent = t; say.className = c; }, end = () => { if (ed !== k || !f.isConnected) return; ed = ''; html = ''; draw(); }; let t = 0, busy = false;
    i.focus(); i.setSelectionRange(cur.length, cur.length); msg(tag ? 'a–z, 0–9 və _' : '2–20 simvol');
    if (tag) i.oninput = () => {
      const v = i.value.toLowerCase().replace(/[^a-z0-9_]/g, ''); if (v !== i.value) i.value = v; clearTimeout(t);
      if (!v) return msg(S.me.tag ? 'Boş qoysan, nömrən görünəcək' : 'a–z, 0–9 və _'); if (!/^[a-z]/.test(v)) return msg('Hərflə başlasın', 'bad'); if (v.length < 3) return msg('Ən azı 3 simvol', 'bad'); if (v === S.me.tag) return msg('Sənin etiketindir', 'good');
      msg('Yoxlanır…'); t = setTimeout(async () => { try { const r = await api('/api/name?tag=' + v, null, 'GET'); if (i.value === v && !busy) msg(r.free ? 'Boşdur, götürə bilərsən' : 'Bu etiket tutulub', r.free ? 'good' : 'bad'); } catch (e) { if (i.value === v) msg(''); } }, 350);
    };
    $('[data-no]', f).onclick = (e) => { e.stopPropagation(); end(); }; i.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } };
    f.addEventListener('focusout', () => setTimeout(() => { if (!busy && f.isConnected && !f.contains(document.activeElement) && i.value === cur) end(); }, 150));
    f.onsubmit = async (e) => {
      e.preventDefault(); if (busy) return; const v = i.value.trim(); if (v === cur) return end(); if (!tag && [...v].length === 1) return msg('Ən azı 2 simvol', 'bad'); clearTimeout(t); busy = true; f.classList.add('busy'); msg('Yazılır…');
      try {
        const r = await api('/api/name', { [k]: v }); users.delete(S.uid);
        S.me = tag ? { ...S.me, tag: r.tag } : { ...S.me, nick: r.name };
        if (!tag) { update(at('online/' + S.uid), { nick: r.name }).catch(() => {}); if (currentRoom()) update(at(`rooms/${currentRoom()}/members/${S.uid}`), { n: r.name }).catch(() => {}); }
        toast(tag ? (r.tag ? `Etiketin: @${r.tag}` : 'Etiket silindi') : 'Adın dəyişdi'); end(); emit('me');
      } catch (x) { busy = false; f.classList.remove('busy'); msg(errText(x), 'bad'); i.focus(); }
    };
  }
  s.body.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) H[b.dataset.p]?.(b.dataset, b); };
  swipe($('.panel', s.el), (d) => { if (as) return; const T = ['set', 'gal', 'prof'], n = T[T.indexOf(tab) + d]; if (n) { H.tab({ v: n }); slideIn($('.tabs3', s.body)?.parentElement, d); } });
  draw(); load();
}
async function square(file) { // profil şəkli: ortadan kvadrat kəsilir
  const d = await shrink(file, 1200, 0.9, 3e6), img = new Image(); img.src = d; await img.decode();
  const c = document.createElement('canvas'), n = Math.min(img.width, img.height); c.width = c.height = 384; c.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) / 2.6, n, n, 0, 0, 384, 384); return c.toDataURL('image/jpeg', 0.87);
}
