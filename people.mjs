// Dostlar, rastlaşdıqların, bloklananlar, şəxsi yazışma, profil pəncərəsi, qalereya.
import { S, on, emit, now, at, get, set, update, push, remove, onValue, serverTimestamp, query, limitToLast, increment, $, $$, esc, clean, ago, toast, fail, prefs, setPref, ic, av, hues, pic, picTag, getUser, api, shrink, isImg, pickFile, sheet, go, ask, errText, thumb, isVid, A, auth, token, fly, store, flag, country } from './core.mjs';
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
    <form class="cform"><button type="button" class="ib" data-h="img" aria-label="Şəkil göndər">${ic('img')}</button><input name="t" maxlength="500" placeholder="Mesaj yaz" autocomplete="off" enterkeyhint="send" aria-label="Mesaj"><button class="ib sendb on" aria-label="Göndər" data-keep>${ic('send')}</button></form><div class="lockd" id="clk" hidden></div></div>`;
  const L = $('#dml', root), f = $('form', root);
  const st = () => { const x = S.online[o], r = x?.room && S.rooms?.[x.room]; $('#cst', root).textContent = now() - typing < 4000 ? 'yazır…' : x ? (r ? 'Otaqdadır: ' + (r.now?.title || '').slice(0, 40) : 'Onlayn') : 'Oflayn'; $('#cjo', root).hidden = !(r && mayJoin(x.room, r) && x.room !== currentRoom()); };
  const lock = () => { // yalnız dostlar yazışa bilər
    const f = S.friends[o], el = $('#clk', root), form = $('.cform', root); form.hidden = f !== 'ok'; el.hidden = f === 'ok';
    if (f !== 'ok') el.innerHTML = `<p>${f === 'sent' ? 'Təklifin göndərilib. Qəbul edəndən sonra yazışa bilərsiniz.' : f === 'got' ? 'Səninlə dost olmaq istəyir. Qəbul etsən, yazışa bilərsiniz.' : 'Yazışmaq üçün əvvəl dost olmalısınız.'}</p>${f === 'sent' ? '' : `<button class="btn wide" data-h="add">${ic(f === 'got' ? 'check' : 'addu')}${f === 'got' ? 'Dostluğu qəbul et' : 'Dost əlavə et'}</button>`}`;
  };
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
    }).join('') || `<div class="blank">${av(u, 'xl')}<h2>${esc(u.nick)}</h2><p>${S.friends[o] === 'ok' ? 'İlk mesajı sən yaz.' : ''}</p></div>`;
    if (stick) L.scrollTop = L.scrollHeight;
  }
  sub(onValue(query(at(`dm/${cid}/msgs`), limitToLast(60)), (s) => { list = []; s.forEach((c) => { list.push({ id: c.key, ...c.val() }); }); draw(); if (list.length) first = false; read(); }, () => toast('Yazışma açılmadı')));
  const read = () => { if (document.hidden) return; if (S.inbox[o]?.unread) update(at(`inbox/${S.uid}/${o}`), { unread: 0 }).catch(() => {}); if (list.at(-1) && list.at(-1).from !== S.uid && (list.at(-1).ts || 0) > mySeen) { mySeen = list.at(-1).ts; set(at(`dm/${cid}/seen/${S.uid}`), serverTimestamp()).catch(() => {}); } }; let mySeen = 0;
  sub(onValue(at(`dm/${cid}/typing/${o}`), (s) => { typing = s.val() || 0; st(); }, () => {})); sub(onValue(at(`dm/${cid}/seen/${o}`), (s) => { seen = s.val() || 0; draw(); }, () => {}));
  const t = setInterval(st, 1500); sub(() => clearInterval(t)); sub(on('people', () => { st(); lock(); read(); })); sub(on('home', () => { st(); }));
  let ty = 0; f.t.oninput = () => { if (Date.now() - ty > 2500) { ty = Date.now(); set(at(`dm/${cid}/typing/${S.uid}`), serverTimestamp()).catch(() => {}); } };
  const send = async (text, x, p) => { try { first = true; await sendDm(o, text, x, p); } catch (e) { toast(S.ignore[o] ? 'Bu adamı bloklamısan' : /icazə/i.test(errText(e)) ? 'Mesaj getmədi: yazmağa icazən yoxdur' : errText(e)); throw e; } };
  f.onsubmit = async (e) => { e.preventDefault(); const raw = f.t.value, text = clean(raw, 500); if (!text) return; f.t.value = ''; f.t.focus(); try { await send(text); } catch (x) { f.t.value = raw; } };
  f.onmousedown = (e) => { if (e.target.closest('[data-keep]')) e.preventDefault(); };
  const H = { back: () => go('friends'), add: () => addFriend(o), prof: () => openProfile(o), img: () => pickFile(async (x) => { try { const img = await shrink(x, 640); await send('Şəkil', { img }, 'Şəkil göndərdi'); } catch (e) { if (typeof e === 'string') toast(e); } }), join: () => go('room/' + S.online[o]?.room), room: (id) => go('room/' + id), view: (_, el) => sheet(`<img class="full" src="${el.src}" alt="Şəkil">`, { cls: 'viewer', label: 'Şəkil' }),
    once: (id) => { const m = list.find((x) => x.id === id); if (m) sheet(`<h2>Gizli mesaj</h2><p class="secret">${esc(m.text)}</p><p class="hint">Bağlayanda həmişəlik silinəcək.</p>`, { label: 'Gizli mesaj', onClose: () => remove(at(`dm/${cid}/msgs/${id}`)).catch(() => {}) }); } };
  let lt = 0, lid = '', hold;
  const click = (e) => { const b = e.target.closest('[data-h]'); if (b) return H[b.dataset.h]?.(b.dataset.u, b); const m = e.target.closest('[data-m]'); if (!m || e.target.closest('a,audio')) return; if (lid === m.dataset.m && Date.now() - lt < 320) { const x = list.find((k) => k.id === lid), c = x?.r?.[S.uid]; if (!c) fly(prefs.react, 2); set(at(`dm/${cid}/msgs/${lid}/r/${S.uid}`), c ? null : prefs.react).catch(fail); lt = 0; } else { lid = m.dataset.m; lt = Date.now(); } };
  const menu = async (id) => { const x = list.find((k) => k.id === id); if (x?.from === S.uid && await ask('Mesaj silinsin?', 'Hər iki tərəfdən silinəcək.', 'Sil', true)) remove(at(`dm/${cid}/msgs/${id}`)).catch(fail); };
  root.addEventListener('click', click); sub(() => root.removeEventListener('click', click));
  L.addEventListener('contextmenu', (e) => { const m = e.target.closest('.mine[data-m]'); if (m) { e.preventDefault(); menu(m.dataset.m); } });
  st(); lock(); draw();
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
function blurInto(e, x) {
  const mk = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; return [c, g]; };
  const paint = (f) => { const [a, ga] = mk(14), [b, gb] = mk(56); f(ga, 14); gb.drawImage(a, 0, 0, 56, 56); e.replaceChildren(b); };
  const h = hues(x); paint((g, n) => { const l = g.createLinearGradient(0, 0, n, n); l.addColorStop(0, `hsl(${h[0]} 72% 50%)`); l.addColorStop(1, `hsl(${h[1]} 70% 30%)`); g.fillStyle = l; g.fillRect(0, 0, n, n); });
  const ph = photoOf(x); if (ph) pic('p:' + ph, '/api/photo?id=' + encodeURIComponent(ph)).then((u) => { const i = new Image(); i.onload = () => paint((g, n) => g.drawImage(i, 0, 0, n, n)); i.src = u; }).catch(() => {});
}
const head = (x, c, live, own) => `<div class="phead">${own ? `<button class="avb ph" data-p="photo" aria-label="Profil şəklini dəyiş">${av(x, 'xl ring')}<span class="pen">${ic('plus')}</span></button>` : photoOf(x) ? `<button class="avb" data-p="face" aria-label="Şəkli böyüt">${av(x, 'xl ring')}</button>` : av(x, 'xl ring')}<div><h2>${esc(x.nick)}</h2><small>@${esc(x.id || '')}${flag(c)}${x.city ? `<span>${esc(x.city)}</span>` : ''}</small><p class="${live ? 'on' : ''}"><i></i>${live || 'Oflayn'}</p></div></div>`;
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

/* ---------- başqasının profili ---------- */
export function openProfile(u) {
  if (u === S.uid) return openMe();
  const s = sheet('<div class="skel big"></div>', { cls: 'prof', label: 'Profil' }); let x = null, ph = [], fr = null;
  const draw = () => {
    if (!x) return; const o = S.online[u], f = S.friends[u], r = o?.room && S.rooms?.[o.room], mine = currentRoom(); backdrop(s, x);
    s.body.innerHTML = `${head(x, o?.c, o ? 'Onlayn' : '')}<div class="pact">${f === 'ok' ? `<button class="btn" data-p="chat">${ic('chat')}Yaz</button>` : f === 'sent' ? `<button class="btn ghost" data-p="cancel">${ic('wait')}Təklifi geri götür</button>` : f === 'got' ? `<button class="btn" data-p="yes">${ic('check')}Dostluğu qəbul et</button>` : `<button class="btn" data-p="add">${ic('addu')}Dost əlavə et</button>`}
      ${f === 'ok' && mine && canInvite(S.rooms?.[mine], u) ? `<button class="btn ghost" data-p="inv">${ic('play')}Otağa çağır</button>` : ''}</div>
      ${r && o.room !== mine && mayJoin(o.room, r) ? `<button class="nowc" data-p="room"><img src="${thumb(r.now?.vid)}" alt=""><div><small>İndi dinləyir</small><b class="t2">${esc(r.now?.title || 'Otaqdadır')}</b></div><span class="btn sm">Qoşul</span></button>` : ''}
      ${sections(x, u, ph, fr, { all: true })}
      <div class="card list"><button class="li" data-p="rep"><span><b>Şikayət et</b></span>${ic('flag')}</button>${f === 'ok' ? `<button class="li" data-p="unf"><span><b>Dostluqdan çıxar</b></span>${ic('x')}</button>` : ''}<button class="li red" data-p="${S.ignore[u] ? 'unblock' : 'block'}"><span><b>${S.ignore[u] ? 'Blokdan çıxar' : 'Blokla'}</b></span>${ic('block')}</button></div>`;
  };
  getUser(u, true).then((v) => { if (!v) { s.body.innerHTML = '<p class="empty">Bu profil silinib.</p>'; return; } x = v; draw(); recordView(u); });
  album(u).then((p) => { ph = p; draw(); }).catch(() => {});
  get(at('friends/' + u)).then((v) => { const m = new Set(friendIds()); fr = Object.entries(v.val() || {}).filter(([k, t]) => t === 'ok' && k !== S.uid && !S.ignore[k]).map(([k]) => k).sort((a, b) => m.has(b) - m.has(a) || !!S.online[b] - !!S.online[a]); draw(); }).catch(() => {});
  s.sub(on('people', draw));
  s.body.onclick = async (e) => { const b = e.target.closest('[data-p]'); if (!b) return; ({ chat: () => go('chat/' + u), add: () => addFriend(u), yes: () => acceptFriend(u), cancel: () => dropFriend(u), unf: async () => { if (await ask(`${x.nick} dostluqdan çıxarılsın?`, '', 'Çıxar', true)) dropFriend(u); }, inv: () => invite(u, currentRoom(), S.rooms[currentRoom()]?.now), room: () => go('room/' + S.online[u]?.room), rep: () => report(u, x.nick), block: () => block(u, x.nick), unblock: () => unblock(u), face: () => face(x), pal: () => openProfile(b.dataset.u), play: () => playSong(x.song), pic: () => { const q = ph.find((y) => y.id === b.dataset.id); if (q) viewPic(u, q); } })[b.dataset.p]?.(); };
}
const playSong = (v) => (currentRoom() ? emit('addsong', v) : createRoom({ vid: v.vid, title: v.title }));

/* ---------- öz profilim ---------- */
export function openMe(tab = 'prof') {
  const s = sheet('', { cls: 'prof me', label: 'Profilim' }); let ph = null, as = null, ftab = 'near', html = '';
  const load = () => album(S.uid).then((p) => { ph = p; draw(); }).catch(() => { ph = []; draw(); });
  const sw = (k, t, d) => `<label class="li"><span><b>${t}</b><small>${d}</small></span><input type="checkbox" class="sw" data-k="${k}" ${prefs[k] ? 'checked' : ''}></label>`;
  function draw() {
    const m = S.me; if (!m || $('.ps.drag', s.el)) return; backdrop(s, m); let h;
    if (as) h = `<div class="asbar">${ic('eye')}<span>${as === 'dost' ? 'Dostların səni belə görür' : 'Yad adamlar səni belə görür'}</span><button class="btn sm ghost" data-p="asoff">Bağla</button></div>${head(m, country(), 'Onlayn')}${sections(m, S.uid, ph, friendIds(), { all: as === 'dost' })}`;
    else {
      const T = [['set', 'gear', 'Ayarlar'], ['gal', 'img', 'Qalereya'], ['prof', 'user', 'Profil']], vs = viewers(), nv = newViewers(), ps = pushState();
      if (tab === 'prof') need(vs.slice(0, 4).map((v) => v.u));
      h = `${head(m, prefs.hideWhere ? null : country(), 'Onlayn', true)}<div class="seg tabs3">${T.map(([k, i, l]) => `<button class="seg-b ${tab === k ? 'on' : ''}" data-p="tab" data-v="${k}" aria-pressed="${tab === k}">${k === 'gal' && ph?.length ? `<i class="cnt">${ph.length}</i>` : ic(i)}${l}</button>`).join('')}</div>`
      + (tab === 'prof' ? `<div class="card list"><button class="li" data-p="views">${ic('eye')}<span><b>Profilinə baxanlar</b><small>${prefs.ghost ? 'Gizli baxış açıqdır' : vs.length ? (nv ? `${nv} yeni baxış` : 'Son baxan: ' + ago(vs[0].at) + (vs[0].at > now() - 6e4 ? '' : ' əvvəl')) : 'Hələ heç kim baxmayıb'}</small></span>${vs.length ? `<span class="stk">${vs.slice(0, 4).map((v) => av(info(v.u), 'xs')).join('')}</span>` : ''}${nv ? `<b class="un">${nv}</b>` : ic('next')}</button></div>
        <h3 class="up">${ic('eye')}Profilinə kənardan bax</h3><div class="card list"><button class="li" data-p="as" data-v="dost">${ic('user')}<span><b>Dost kimi bax</b></span>${ic('next')}</button><button class="li" data-p="as" data-v="yad">${ic('eye')}<span><b>Yad adam kimi bax</b></span>${ic('next')}</button></div>
        ${sections(m, S.uid, ph, null, { own: true, ftab })}<p class="hint mid">Gözə bassan, bölmə gizlənir. İki xətdən tutub yerini dəyişə bilərsən.</p>`
      : tab === 'gal' ? `<p class="hint">Gözə bassan, şəkli yalnız dostların görəcək.</p><div class="gal"><button class="addp" data-p="addpic" aria-label="Şəkil əlavə et">${ic('plus')}</button>${(ph || []).map((p, i) => `<div class="gp"><button data-p="pic" data-id="${esc(p.id)}" aria-label="Şəkli böyüt">${galPic(S.uid, p)}</button><button class="gi l ${p.fr ? 'on' : ''}" data-p="vis" data-i="${i}" aria-label="${p.fr ? 'Hamıya göstər' : 'Yalnız dostlara göstər'}">${ic(p.fr ? 'eyeoff' : 'eye')}</button><button class="gi" data-p="delpic" data-i="${i}" aria-label="Şəkli sil">${ic('trash')}</button></div>`).join('')}</div>${ph === null ? '<div class="skel"></div>' : ''}`
      : `<h3 class="up">${ic('user')}Hesabım</h3><div class="card list"><div class="li"><span><b>${esc(m.nick)}</b><small>Nick dəyişdirilmir</small></span>${ic('check')}</div><button class="li" data-p="bio"><span><b>Haqqında və şəhər</b><small>${esc(m.city || 'Şəhərini yaz')}</small></span>${ic('next')}</button><button class="li" data-p="pass"><span><b>Şifrəni dəyiş</b></span>${ic('key')}</button>${m.photoId ? `<button class="li" data-p="nophoto"><span><b>Profil şəklini sil</b></span>${ic('trash')}</button>` : ''}</div>
        ${ps === 'none' ? '' : `<h3 class="up">${ic('bell')}Bildirişlər</h3><div class="card list">${ps === 'denied' ? `<div class="li"><span><b>Bildirişlər bağlıdır</b><small>Telefonun ayarlarından Çayxanaya icazə ver</small></span>${ic('bell')}</div>` : `<label class="li"><span><b>Telefona bildiriş gəlsin</b><small>Dəvət, mesaj və dostluq təklifi</small></span><input type="checkbox" class="sw" data-push ${ps === 'on' ? 'checked' : ''}></label>`}</div>`}
        <h3 class="up">${ic('spark')}Seçimlər</h3><div class="card list"><button class="li" data-p="emo"><span><b>Sürətli reaksiya</b><small>Söhbətə iki dəfə toxunanda uçur</small></span><i class="emo">${esc(prefs.react)}</i></button>${sw('sfx', 'Domino səsləri', 'Daş və qarışdırma səsi')}${sw('motion', 'Canlı fon', 'Söndürsən, batareyaya qənaət edir')}</div>
        <h3 class="up">${ic('lock')}Məxfilik</h3><div class="card list">${sw('hideWhere', 'Harada olduğumu gizlət', 'Otağın və bayrağın görünmür')}${sw('ghost', 'Profillərə gizli bax', 'Açıq olsa, sən də baxanları görmürsən')}</div>
        <div class="card list"><a class="li" href="https://github.com/Akoleyenda/Cayxana/releases/latest/download/Cayxana.apk"><span><b>${window.Capacitor?.isNativePlatform?.() ? 'Tətbiqi yenilə' : 'Android tətbiqini yüklə'}</b></span>${ic('phone')}</a>${S.admin ? `<button class="li" data-p="admin"><span><b>Admin paneli</b></span>${ic('shield')}</button>` : ''}<button class="li red" data-p="out"><span><b>Hesabdan çıx</b></span>${ic('out')}</button></div>`);
    }
    if (h === html) return; const y = s.body.scrollTop, sx = $('.strip', s.body)?.scrollLeft; s.body.innerHTML = html = h; s.body.scrollTop = y; if (sx) $('.strip', s.body).scrollLeft = sx;
  }
  s.body.onchange = async (e) => { const k = e.target.dataset.k; if (k) { setPref(k, e.target.checked); draw(); } if (e.target.dataset.push !== undefined) { if (e.target.checked) await enablePush(); else await disablePush(); html = ''; draw(); } };
  for (const ev of ['me', 'people']) s.sub(on(ev, draw));
  const saveCover = (o, hid) => set(at(`users/${S.uid}/cover`), '~' + o.join('') + (hid.size ? '-' + [...hid].join('') : '')).catch(fail);
  sortable(s.body, (o) => { const p = plan(S.me); for (const k of p.o) if (!o.includes(k)) o.push(k); html = ''; saveCover(o, p.h); });
  const H = {
    tab: (d) => { tab = d.v; draw(); s.body.scrollTop = 0; }, ftab: (d) => { ftab = d.v; draw(); }, as: (d) => { as = d.v; draw(); s.body.scrollTop = 0; }, asoff: () => { as = null; draw(); s.body.scrollTop = 0; },
    views: viewersSheet, eye: (d) => { const p = plan(S.me); if (p.h.has(d.v)) p.h.delete(d.v); else p.h.add(d.v); toast(SECS[d.v][1] + (p.h.has(d.v) ? ': gizlədildi' : ': görünür')); return saveCover(p.o, p.h); },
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
  s.body.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) H[b.dataset.p]?.(b.dataset); };
  draw(); load();
}
async function square(file) { // profil şəkli: ortadan kvadrat kəsilir
  const d = await shrink(file, 1200, 0.9, 3e6), img = new Image(); img.src = d; await img.decode();
  const c = document.createElement('canvas'), n = Math.min(img.width, img.height); c.width = c.height = 384; c.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) / 2.6, n, n, 0, 0, 384, 384); return c.toDataURL('image/jpeg', 0.87);
}
