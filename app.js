import {choose,cinemaRoom} from './cinema.mjs';
// Çayxana: giriş, sessiya, ana səhifə, yönləndirmə.
import { S, on, emit, now, at, get, set, update, push, remove, onValue, onDisconnect, serverTimestamp, runTransaction, auth, A, $, $$, esc, thumb, isVid, toast, fail, errText, prefs, store, ic, LOGO, GLASS, av, sheet, go, sheetOpen, closeSheet, mmss, clean, notify, ytId, country, swipe, slideIn, named } from './core.mjs';
import { initPush, enablePush, disablePush, pushState, takeLater } from './push.mjs';
import { ACC, accOf, members, posOf, mayJoin, currentRoom, createRoom, enterRoom, exitRoom, minimize, wipe } from './room.mjs';
import { openPicker } from './picker.mjs';
import { STATIONS, isStation, stationNow, withStation, ensureStations } from './radio.mjs';
import { openMe, openProfile, friendsPage, friendIds, need, findNick, newViewers } from './people.mjs';

const root = $('#app');
let subs = [], session = [], registering = false, linked = false, putOnline = () => {};
const sub = (f) => subs.push(f);
const clear = (l) => l.splice(0).forEach((f) => { try { f(); } catch (e) { console.warn(e); } });
const nickEmail = (n) => 'n' + [...new TextEncoder().encode(n.toLowerCase())].map((b) => b.toString(16).padStart(2, '0')).join('') + '@cayxana.app';

/* ---------- giriş ---------- */
let authTab = 'login', sex = 'K';
function login(msg = '') {
  clear(subs); if (S.settings.regOpen === false) authTab = 'login';
  const reg = authTab === 'reg';
  root.innerHTML = `<div class="login"><div class="hero">${LOGO}<p>Dostlarınla eyni anda mahnı dinlə, danış, domino oyna.</p></div>
    <div class="lbox"><div class="seg"><button class="seg-b ${reg ? '' : 'on'}" data-l="login">Giriş</button>${S.settings.regOpen === false ? '' : `<button class="seg-b ${reg ? 'on' : ''}" data-l="reg">Qeydiyyat</button>`}</div>
    <form class="col" id="lf"><label>${reg ? 'Nick' : 'Nick və ya @etiket'}<input name="nick" maxlength="${reg ? 15 : 21}" autocomplete="username" autocapitalize="off" required></label>
      <label>Şifrə<input name="pass" type="password" ${reg ? 'minlength="6" autocomplete="new-password"' : 'autocomplete="current-password"'} required></label>
      ${reg ? `<label>Şifrə, təkrar<input name="pass2" type="password" minlength="6" autocomplete="new-password" required></label><div class="two"><div class="fld"><span>Cins</span><div class="seg"><button type="button" class="seg-b ${sex === 'K' ? 'on' : ''}" data-l="K">Kişi</button><button type="button" class="seg-b ${sex === 'Q' ? 'on' : ''}" data-l="Q">Qadın</button></div></div><label>Yaş<input name="age" type="number" inputmode="numeric" min="18" max="99" required></label></div><label class="chk"><input type="checkbox" name="ok" required><span>18 yaşım var. Təhqir, spam və reklam yazmayacağam.</span></label>` : ''}
      <p class="err" role="alert">${esc(msg)}</p><button class="btn wide">${reg ? 'Hesab yarat' : 'Daxil ol'}</button>${reg ? '' : '<button type="button" class="link" data-l="forgot">Şifrəni unutmusan?</button>'}</form></div></div>`;
  root.onclick = (e) => { const b = e.target.closest('[data-l]'); if (!b) return; const v = b.dataset.l; if (v === 'forgot') return forgot(); if (v === 'K' || v === 'Q') { sex = v; $$('[data-l=K],[data-l=Q]', root).forEach((x) => x.classList.toggle('on', x.dataset.l === v)); return; } authTab = v; login(); };
  $('#lf').onsubmit = (e) => { e.preventDefault(); (reg ? doReg : doLogin)(e.target); };
}
// Girişdə nick və ya etiket yazıla bilər; "@" ilə başlayırsa, yalnız etiketdir
const tagNick = async (t) => { t = t.toLowerCase(); if (!/^[a-z][a-z0-9_]{2,19}$/.test(t)) return null; const r = await fetch('/api/name?login=' + t, { cache: 'no-store' }); if (!r.ok) throw 'Hazırda alınmadı, bir az sonra yoxla'; return (await r.json()).nick || null; };
async function loginNick(v) {
  v = v.trim(); if (v[0] === '@') { const n = await tagNick(v.slice(1).trim()); if (!n) throw 'Bu etiket tapılmadı'; return n; }
  if (/[.#$[\]/]/.test(v) || !v || (await get(at('nicks/' + v.toLowerCase()))).exists()) return v;
  return await tagNick(v).catch(() => null) || v;
}
async function doLogin(f) { const er = $('.err', f), b = $('.btn', f); b.disabled = true; er.textContent = ''; try { await A.signInWithEmailAndPassword(auth, nickEmail(await loginNick(f.nick.value)), f.pass.value); } catch (e) { er.textContent = errText(e); b.disabled = false; } }
async function doReg(f) {
  const er = $('.err', f), b = $('.btn', f), nick = f.nick.value.trim(), age = parseInt(f.age.value, 10);
  if (!/^[\p{L}\d_]{3,15}$/u.test(nick)) return (er.textContent = 'Nick 3–15 simvol olsun: hərf, rəqəm və ya _');
  if (f.pass.value !== f.pass2.value) return (er.textContent = 'Şifrələr eyni deyil');
  b.disabled = true; er.textContent = '';
  try {
    const key = nick.toLowerCase(); if ((await get(at('nicks/' + key))).exists() || await tagNick(nick)) throw 'Bu nick artıq tutulub';
    registering = true; const { user } = await A.createUserWithEmailAndPassword(auth, nickEmail(nick), f.pass.value);
    try { await set(at('nicks/' + key), user.uid); } catch (e) { await A.deleteUser(user); throw 'Bu nick artıq tutulub'; }
    const id = await runTransaction(at('meta/lastId'), (v) => (v || 100000) + 1), p = `users/${user.uid}/`;
    await update(at('/'), { [p + 'nick']: nick, [p + 'sex']: sex, [p + 'age']: age, [p + 'id']: id.snapshot.val(), [p + 'bal']: 1000, [p + 'azn']: 0, [p + 'created']: serverTimestamp() });
    registering = false; start(user);
  } catch (e) { registering = false; er.textContent = errText(e); b.disabled = false; }
}
function forgot() {
  const s = sheet(`<h2>Şifrəni bərpa et</h2><p class="hint">Nickini və ya etiketini və əlaqə nömrəni yaz. Admin yoxlayıb sənə yeni şifrə verəcək.</p><form class="col"><label>Nick və ya @etiket<input name="n" maxlength="21" minlength="3" required></label><label>Əlaqə<input name="c" maxlength="60" placeholder="WhatsApp nömrən" required></label><button class="btn wide">Adminə göndər</button></form>`, { label: 'Şifrəni bərpa et' });
  $('form', s.el).onsubmit = async (e) => { e.preventDefault(); let n; try { n = await loginNick(e.target.n.value); } catch (x) { return toast(errText(x)); } try { await set(at('resetreq/' + n.toLowerCase()), { nick: n, c: e.target.c.value.trim(), ts: serverTimestamp() }); s.close(); toast('Göndərildi. Admin səninlə əlaqə saxlayacaq.'); } catch (x) { toast(/permission/i.test(x?.code + x?.message) ? 'Bu nick üçün istək artıq göndərilib. Bir az gözlə.' : errText(x)); } };
}

/* ---------- sessiya ---------- */
onValue(at('.info/serverTimeOffset'), (s) => { S.off = s.val() || 0; });
onValue(at('settings/regOpen'), (s) => { if (S.me) return; const o = S.settings.regOpen; S.settings.regOpen = s.val() ?? true; if (o !== S.settings.regOpen && $('.login')) login(); }, () => {});
A.onAuthStateChanged(auth, async (u) => {
  clear(session); clear(subs); await exitRoom(); while (sheetOpen()) closeSheet();
  Object.assign(S, { me: null, uid: null, admin: false, online: {}, friends: {}, ignore: {}, inbox: {}, rooms: null, met: {}, favs: {}, friendsReady: false, metReady: false, chatWith: null });
  if (!u) return login(); if (!registering) start(u);
});
on('logout', async () => { linked = false; await exitRoom(); await disablePush(true); while (sheetOpen()) closeSheet(); await seen(); await remove(at('online/' + S.uid)).catch(() => {}); A.signOut(auth); });
const seen = () => set(at(`users/${S.uid}/daily/seen`), prefs.hideWhere ? null : serverTimestamp()).catch(() => {});

async function start(u) {
  const uid = S.uid = u.uid, w = (p, cb) => session.push(onValue(at(p), (s) => cb(s.val()), (e) => console.warn(p, e.code || e)));
  S.admin = (await get(at('admins/' + uid)).catch(() => null))?.val() === true;
  if (S.uid !== uid) return; let first = true;
  w('users/' + uid, (v) => {
    if (!v?.nick) { if (!registering) { A.signOut(auth); setTimeout(() => login('Profil tapılmadı. Yenidən qeydiyyatdan keç.'), 300); } return; }
    if (v.banned && !S.admin) { linked = false; exitRoom(); remove(at('online/' + uid)).catch(() => {}); S.me = null; root.innerHTML = `<div class="login"><div class="hero">${LOGO}<h2>Hesabın bağlanıb</h2><p>Səhv olduğunu düşünürsənsə, adminlə əlaqə saxla.</p><button class="btn" id="bo">Çıxış</button></div></div>`; $('#bo').onclick = () => A.signOut(auth); return; }
    const back = !S.me && !first; S.me = named({ ...v, uid }); emit('me'); if (back) { root.onclick = null; linked = true; putOnline(); route(); } if (first) { first = false; ready(uid, w); }
  });
}
function ready(uid, w) {
  root.onclick = null;
  linked = false; let putAt = 0;
  putOnline = async () => { putAt = Date.now(); const o = at('online/' + uid); await onDisconnect(o).remove().catch(() => {}); const ls = onDisconnect(at(`users/${uid}/daily/seen`)); (prefs.hideWhere ? ls.remove() : ls.set(serverTimestamp())).catch(() => {}); set(o, { nick: S.me.nick, sex: S.me.sex || 'K', photoId: S.me.photoId || null, ts: serverTimestamp(), room: prefs.hideWhere ? null : currentRoom(), c: prefs.hideWhere ? null : country() }).catch(() => {}); };
  w('.info/connected', (v) => { linked = v === true; if (linked) putOnline(); });
  w('settings', (v) => { const f = !S.settings.loaded; S.settings = { ...v, loaded: true }; restation(); emit('home'); if (f && S.admin) setTimeout(() => ensureStations(), 1500); });
  w('rooms', (v) => { const f = !S.rooms; S.rooms = v || {}; Object.values(S.rooms).forEach(cinemaRoom); restation(); if (f) sweep(); emit('home'); });
  w('online', (v) => { S.online = v || {}; if (linked && S.me && !S.online[uid] && Date.now() - putAt > 5000) putOnline(); // başqa cihazda bağlananda silinibsə
    emit('people'); emit('home'); });
  w('friends/' + uid, (v) => { const old = S.friends; S.friends = v || {}; if (S.friendsReady) for (const k in S.friends) if (S.friends[k] === 'got' && !old[k]) toast('Yeni dostluq təklifi gəldi'); S.friendsReady = true; friendDates(); need(friendIds()); emit('people'); emit('home'); });
  w('ignore/' + uid, (v) => { S.ignore = v || {}; emit('people'); emit('home'); });
  w('visits/' + uid, (v) => { S.met = v || {}; S.metReady = true; friendDates(); emit('people'); });
  w('favs/' + uid, (v) => { S.favs = v || {}; emit('favs'); });
  let t0 = null; w('inbox/' + uid, (v) => {
    const old = S.inbox; S.inbox = v || {};
    if (t0) for (const [k, x] of Object.entries(S.inbox)) {
      if (S.ignore[k] || !okInv(k)) continue;
      if (x.inv?.ts > (old[k]?.inv?.ts || t0) && okInv(k)) { invBanner(k, x); notify(x.nick + ' səni çağırır', x.inv.title || 'Birlikdə dinləyək', 'room/' + x.inv.rid); }
      else if ((x.unread || 0) > (old[k]?.unread || 0) && S.chatWith !== k) { if (!currentRoom()) toast(`${x.nick}: ${String(x.last || '').slice(0, 60)}`); notify(x.nick, x.last, 'chat/' + k); }
    }
    t0 ||= now(); emit('people'); emit('home');
  });
  const h = takeLater(); if (h) location.hash = '#' + h; else route();
  initPush();
}
// Dostluq tarixləri visits/{mən}/{mən}/fs altındadır, yalnız özüm görürəm. Bu yenilikdən əvvəlki dostlar üçün tarix məlum deyil (0).
function friendDates() {
  if (!S.friendsReady || !S.metReady) return; const fs = S.met[S.uid]?.fs, ch = {}, p = `visits/${S.uid}/${S.uid}/fs`;
  if (!fs) ch._ = 1; for (const k of friendIds()) if (fs?.[k] === undefined) ch[k] = fs ? serverTimestamp() : 0;
  for (const k in fs || {}) if (k !== '_' && S.friends[k] !== 'ok') ch[k] = null;
  if (Object.keys(ch).length) update(at(p), ch).catch(() => {});
}
on('prefs', (k) => { if (k === 'hideWhere' && S.uid) { const ls = onDisconnect(at(`users/${S.uid}/daily/seen`)); (prefs.hideWhere ? ls.remove() : ls.set(serverTimestamp())).catch(() => {}); if (prefs.hideWhere) seen(); } if (k === 'hideWhere' && S.uid) update(at('online/' + S.uid), { c: prefs.hideWhere ? null : country() }).catch(() => {}); });
// sahibi internetdən qəfil düşmüş boş otaqları yığışdır
const restation = () => { for (const id in STATIONS) withStation(id, S.rooms?.[id]); };
function sweep() { for (const [id, r] of Object.entries(S.rooms)) if (r?.v === 2 && !isStation(id) && !Object.keys(r.members || {}).length && now() - (r.created || 0) > 120e3 && id !== currentRoom() && location.hash !== '#room/' + id && (r.owner === S.uid || S.admin)) wipe(id).catch(() => {}); }
const okInv = (k) => S.friends[k] === 'ok'; // dəvət və mesaj yalnız dostlardan
let bt; function invBanner(k, x) {
  $('.invb')?.remove(); const e = document.createElement('div'); e.className = 'invb'; e.setAttribute('role', 'alert');
  e.innerHTML = `${isVid(x.inv.vid) ? `<img src="${thumb(x.inv.vid)}" alt="">` : ''}<div><b>${esc(x.nick)} səni otağa çağırır</b><small class="cut">${esc(x.inv.title)}</small></div><button class="btn sm">Qoşul</button><button class="ib" aria-label="Bağla">${ic('x')}</button>`;
  $('.btn', e).onclick = () => { e.remove(); go('room/' + x.inv.rid); }; $('.ib', e).onclick = () => e.remove(); document.body.append(e); clearTimeout(bt); bt = setTimeout(() => e.remove(), 12000);
}

/* ---------- yönləndirmə ---------- */
export function route() {
  if (!S.me) return; let hs = location.hash.slice(1); try { hs = decodeURIComponent(hs); } catch (e) {} const [p, a] = hs.split('/');
  if (/[.#$[\]]/.test(a || '')) return go('home');
  if (p === 'room' && a) { if (!root.dataset.p || root.dataset.p === 'login') show('home'); return enterRoom(a); }
  if (p === 'chat' && a) { // yazışma pəncərədə açılır, otaq arxada qalır
    const inRoom = currentRoom() && !$('#room').classList.contains('min'); history.replaceState(null, '', inRoom ? '#room/' + currentRoom() : '#friends');
    if (!inRoom) { minimize(); show('friends'); } return openProfile(a, 'msg');
  }
  minimize(); show(['friends', 'admin'].includes(p) ? p : 'home', a);
}
function show(p, a) {
  clear(subs); root.onclick = null; root.dataset.p = p; root.innerHTML = ''; root.className = 'p-' + p; scrollTo(0, 0);
  if (p === 'friends') friendsPage(root, sub, a); else if (p === 'admin') import('./admin.mjs').then((m) => S.admin ? m.adminPage(root, sub) : go('home')); else home();
}
// Profil ‹ Ana səhifə › Dostlar › Rastlaşdıqların › Bloklananlar
const PAGES = ['home', 'friends/ok', 'friends/met', 'friends/block'];
swipe(document, (d, e) => { // bütün ekran, boş yerlər də daxil
  if (!S.me || sheetOpen() || document.body.classList.contains('inroom') || e.target.closest?.('#sheets,#room')) return; const p = root.dataset.p, h = location.hash.slice(1); if (p !== 'home' && p !== 'friends') return;
  const i = p === 'home' ? 0 : Math.max(1, PAGES.indexOf(h)), n = i + d; if (n < 0) return openMe(); if (n >= PAGES.length) return;
  history.replaceState(null, '', '#' + PAGES[n]); route(); slideIn(root.firstElementChild, d);
});
addEventListener('hashchange', route); on('route', route);
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.hash && S.me) go(e.data.hash); });

/* ---------- ana səhifə ---------- */
function home() {
  let q = '', found = null, ft;
  root.innerHTML = `<div class="page home"><header class="hhead"><button class="avb" data-h="me" aria-label="Profilim" id="hme"></button>${LOGO}<a class="ib" href="#friends" aria-label="Dostlar və mesajlar">${ic('people')}<b class="bdg" id="hun"></b></a></header>
    <div class="findbar"><label class="find">${ic('search')}<input type="search" placeholder="Otaq, nick və ya mahnı axtar" autocomplete="off" enterkeyhint="search" aria-label="Axtar"></label><button class="ib rnd" data-h="rnd" aria-label="Təsadüfi otağa qoşul" title="Təsadüfi otaq">${ic('dice')}</button></div>
    <div id="hl"></div></div><button class="fab" data-h="new" aria-label="Yeni otaq aç">${ic('plus')}</button>`;
  const inp = $('input', root), hl = $('#hl', root);
  const cardHtml = (id, r, inv) => {
    const ms = members(r), n = r.now, more = ms.length - 5;
    return `<div class="rc" data-h="open" data-id="${esc(id)}" role="button" tabindex="0" aria-label="${esc(n?.title || r.name)}, ${ms.length} nəfər"><div class="rth">${isVid(n?.vid) ? `<img src="${thumb(n.vid)}" alt="" loading="lazy">` : ic('play')}<span class="cntr">${n && !n.paused ? '<span class="eq"><i></i><i></i><i></i></span>' : ic('pause')}${ms.length}</span>${accOf(r) !== 'all' ? `<span class="lk">${ic(ACC[accOf(r)][0])}</span>` : ''}</div>
      <div class="rb"><b class="t2">${esc(n?.title || r.name || 'Otaq')}</b><div class="avs">${ms.slice(0, 5).map((m) => av(m, 's')).join('')}${more > 0 ? `<span class="more">+${more}</span>` : ''}</div><i class="pr" data-id="${esc(id)}"></i></div>${inv ? `<button class="ib nox" data-h="noinv" data-id="${esc(inv)}" aria-label="Dəvəti gizlət">${ic('x')}</button>` : ''}</div>`;
  };
  const stationHtml = (id) => { const c = STATIONS[id], r = S.rooms[id], ms = members(r), n = r.now; return `<button class="stn" data-h="open" data-id="${id}" aria-label="${esc(c.n)}, ${ms.length} nəfər"><span class="sth">${n ? `<img src="${thumb(n.vid)}" alt="" loading="lazy">` : ''}<span class="eq"><i></i><i></i><i></i></span></span><span class="stt"><b>${esc(c.n)}</b><small>${n ? esc(n.title) : c.d}</small></span>${ms.length ? `<span class="stk">${ms.slice(0, 3).map((m) => av(m, 'xs')).join('')}</span><em>${ms.length}</em>` : ic('next')}</button>`; };
  function draw() {
    if (!S.me) return; const nv = newViewers(); $('#hme').innerHTML = av(S.me, 'ring') + (nv ? `<b class="bdg">${nv > 99 ? '99+' : nv}</b>` : '');
    const un = Object.entries(S.inbox).reduce((a, [k, x]) => a + (S.ignore[k] || !okInv(k) ? 0 : x.unread || 0), 0) + Object.values(S.friends).filter((x) => x === 'got').length; $('#hun').textContent = un > 99 ? '99+' : un || '';
    let h = '';
    if (!S.rooms) h = '<div class="skel rcsk"></div>'.repeat(4);
    else {
      const vis = Object.entries(S.rooms).filter(([id, r]) => r?.owner && !isStation(id) && r.now !== undefined && Object.keys(r.members || {}).length && !S.ignore[r.owner] && !r.banned?.[S.uid] && id !== currentRoom());
      const byN = (a, b) => members(b[1]).length - members(a[1]).length || (b[1].created || 0) - (a[1].created || 0);
      const inv = Object.entries(S.inbox).filter(([k, x]) => x.inv?.rid && !S.ignore[k] && okInv(k) && now() - x.inv.ts < 864e5).map(([k, x]) => [x.inv.rid, vis.find((r) => r[0] === x.inv.rid)?.[1], k]).filter((x, i, a) => x[1] && a.findIndex((y) => y[0] === x[0]) === i);
      const ids = new Set(inv.map((x) => x[0])), rest = vis.filter(([id, r]) => !ids.has(id) && accOf(r) !== 'invite' && mayJoin(id, r)).sort(byN);
      const fr = new Set(friendIds()), isF = ([, r]) => members(r).some((m) => fr.has(m.uid)), m = (r) => !q || [r.now?.title, r.name, r.ownerNick, ...members(r).map((x) => x.n)].some((x) => String(x || '').toLocaleLowerCase('az').includes(q));
      const F = rest.filter((x) => isF(x) && m(x[1])), P = rest.filter((x) => !isF(x) && m(x[1])), I2 = inv.filter((x) => m(x[1]));
      if (q) {
        h += `<button class="ytq" data-h="yt">${ic('play')}<span><b>“${esc(inp.value.trim())}”</b><small>YouTube-da tap və otaq aç</small></span>${ic('next')}</button>`;
        const us = [...new Set([...(found && found !== S.uid ? [found] : []), ...Object.keys(S.online).filter((u) => u !== S.uid && String(S.online[u].nick || '').toLocaleLowerCase('az').includes(q))])].slice(0, 6); if (us.length) h += `<h3>İstifadəçilər</h3><div class="ulist">${us.map((u) => `<button data-h="prof" data-id="${esc(u)}">${av(S.online[u] || S.fr[u] || {}, '', S.online[u] ? 'on' : '')}<span>${esc((S.online[u] || S.fr[u])?.nick || '…')}</span></button>`).join('')}</div>`;
      } else if (pushState() === 'ask' && !store.get('cx_nonotif2', 0)) h += `<div class="note">${ic('bell')}<button data-h="notif"><b>Bildirişləri aç</b><small>Tətbiq bağlı olanda da dostun çağırsa bilərsən</small></button><button class="ib" data-h="nonotif" aria-label="Gizlət">${ic('x')}</button></div>`;
      const ST = Object.keys(STATIONS).filter((id) => S.rooms[id]?.owner && !S.rooms[id].banned?.[S.uid] && id !== currentRoom() && (m(S.rooms[id]) || STATIONS[id].n.toLocaleLowerCase('az').includes(q)));
      if (I2.length) h += `<h3>Dəvətlər</h3>` + I2.map(([id, r, k]) => cardHtml(id, r, k)).join('');
      if (F.length) h += `<h3>Dostların burada</h3>` + F.map(([id, r]) => cardHtml(id, r)).join('');
      if (P.length) h += `<h3>Hamıya açıq</h3>` + P.map(([id, r]) => cardHtml(id, r)).join('');
      if (ST.length) h += `<h3>Daimi otaqlar</h3><div class="stns">${ST.map(stationHtml).join('')}</div>`;
      if (!I2.length && !F.length && !P.length && !ST.length && !q) h += `<div class="blank first">${GLASS}<h2>Çay dəmlənib, mahnı səndən</h2><p>${currentRoom() ? 'Səninkindən başqa açıq otaq yoxdur. Dostlarını öz otağına çağır.' : 'Hazırda açıq otaq yoxdur. Bir mahnı seç, otağın dərhal açılsın və dostlarını çağır.'}</p><button class="btn" data-h="new">Otaq aç</button></div>`;
    }
    if (hl._h !== h) { hl.innerHTML = hl._h = h; bars(); }
  }
  function bars() { if (Object.keys(STATIONS).some((id) => S.rooms?.[id] && S.rooms[id].now?.vid !== stationNow(id)?.vid)) { restation(); later(); } $$('.pr', hl).forEach((e) => { const n = S.rooms?.[e.dataset.id]?.now; e.style.width = n?.dur ? Math.min(100, posOf(n) / n.dur * 100) + '%' : '0'; }); }
  const t = setInterval(bars, 2000); sub(() => clearInterval(t)); let raf = 0; const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => root.dataset.p === 'home' && draw()); };
  ['home', 'people', 'me'].forEach((e) => sub(on(e, later)));
  inp.oninput = () => { q = inp.value.trim().toLocaleLowerCase('az'); found = null; draw(); clearTimeout(ft); if (q.length > 2 && !/[.#$[\]/]/.test(q)) ft = setTimeout(async () => { const v = q, u = await findNick(inp.value); if (u && v === q) { found = u; need([u]); draw(); } }, 400); };
  const fresh = (x) => { const p = openPicker({ title: 'Nə dinləyirik?', q: x, onPick: (v) => createRoom(v) }); return p; };
  inp.onkeydown = (e) => { if (e.key === 'Enter' && inp.value.trim()) { inp.blur(); fresh(inp.value.trim()); } };
  const H = {
    me: () => openMe(), new: () => choose(() => fresh(''), createRoom), yt: () => fresh(inp.value.trim()), prof: openProfile, open: (id) => (isStation(id) ? go('room/' + id) : preview(id)),
    rnd: () => { const a = Object.entries(S.rooms || {}).filter(([id, r]) => r?.now && Object.keys(r.members || {}).length && accOf(r) === 'all' && mayJoin(id, r) && !S.ignore[r.owner] && id !== currentRoom()); if (!a.length) a.push(...Object.entries(S.rooms || {}).filter(([id, r]) => isStation(id) && r.now && id !== currentRoom())); if (!a.length) return toast('Hazırda açıq otaq yoxdur. Özün aç!'); go('room/' + a[Math.floor(Math.random() * a.length)][0]); },
    noinv: (k) => remove(at(`inbox/${S.uid}/${k}/inv`)).catch(fail), notif: () => enablePush().then(draw), nonotif: () => { store.set('cx_nonotif2', 1); draw(); },
  };
  root.onclick = (e) => { const b = e.target.closest('[data-h]'); if (b) H[b.dataset.h]?.(b.dataset.id); };
  root.onkeydown = (e) => { if (e.key === 'Enter' && e.target.classList?.contains('rc')) H.open(e.target.dataset.id); };
  draw();
}
function preview(id) {
  const s = sheet('', { cls: 'pv', label: 'Otaq' });
  const draw = () => { const r = S.rooms?.[id], ms = members(r); if (!r?.owner || !ms.length) { s.body.innerHTML = '<p class="empty">Bu otaq bağlandı.</p>'; return; } const n = r.now, a = accOf(r);
    const h = `<div class="pvth">${isVid(n?.vid) ? `<img src="${thumb(n.vid, 'hqdefault')}" alt="">` : ''}</div><h2 class="t2">${esc(n?.title || r.name)}</h2><p class="hint">${r.cinema ? esc(n.page==='demo'?'Sınaq videosu':n.page) : esc(n?.ch || '')}</p><p class="hint" ><span id="pvt"></span> · ${ACC[a][1]}</p><button class="btn wide" data-v="join">Otağa qoşul</button><h3>Otaqdakılar <em>${ms.length}</em></h3><div class="rows">${ms.map((m) => `<div class="row"><button class="rowb" data-v="prof" data-id="${esc(m.uid)}">${av(m)}<div><b>${esc(m.n)}${m.uid === r.owner ? ic('crown', 'own') : ''}</b>${S.friends[m.uid] === 'ok' ? '<small>Dostun</small>' : ''}</div></button></div>`).join('')}</div><button class="link" data-v="rep">${ic('flag')}Otaqdan şikayət et</button>`;
    if (s.h !== h) s.body.innerHTML = s.h = h; tick(); };
  const tick = () => { const n = S.rooms?.[id]?.now, e = $('#pvt', s.el); if (e) e.textContent = !n ? 'Mahnı yoxdur' : (n.paused ? 'Dayandırılıb' : 'Oxunur') + ' ' + mmss(n.dur ? Math.min(n.dur, posOf(n)) : posOf(n)) + (n.dur ? ' / ' + mmss(n.dur) : ''); };
  const t = setInterval(tick, 1000); s.sub(() => clearInterval(t)); s.sub(on('home', draw)); draw();
  s.body.onclick = async (e) => { const b = e.target.closest('[data-v]'); if (!b) return; if (b.dataset.v === 'join') go('room/' + id); if (b.dataset.v === 'prof') openProfile(b.dataset.id); if (b.dataset.v === 'rep') { const r = S.rooms?.[id]; try { await push(at('reports'), { from: S.uid, fromNick: S.me.nick, uid: r.owner, nick: r.ownerNick || '', room: id, text: 'Otaq: ' + (r.now?.title || r.name || ''), ts: serverTimestamp() }); toast('Şikayət adminə göndərildi'); } catch (x) { fail(x); } } };
}

/* ---------- ümumi ---------- */
// Fon: kiçik kətan (CSS-lə böyüdülür). Böyük animasiyalı qatlar bəzi telefonlarda parçalanırdı.
{
  const c = $('#sky'), g = c.getContext('2d', { alpha: false }), calm = matchMedia('(prefers-reduced-motion: reduce)'); let W, H, t0 = 0;
  const blob = (x, y, r, rgb, a, b) => { const q = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * H); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.45, `rgba(${rgb},${b})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(0, 0, W, H); };
  const line = (st) => { const q = g.createLinearGradient(0, 0, 0, H); st.forEach(([p, k]) => q.addColorStop(p, k)); g.fillStyle = q; g.fillRect(0, 0, W, H); };
  const paint = () => {
    const s = (p, k) => Math.sin(t0 / p + k);
    line([[0, '#1c0b1c'], [0.26, '#4a1130'], [0.6, '#54213a'], [1, '#160a14']]);
    blob(-0.04 + s(9, 0) * 0.07, 0.44 + s(11, 1) * 0.06, 0.47, '205,28,68', 0.86, 0.5); blob(1.05 + s(10, 2) * 0.06, 0.47 + s(12, 0) * 0.07, 0.45, '15,152,151', 0.86, 0.46); blob(0.5 + s(8, 3) * 0.07, 0.6 + s(9, 2) * 0.06, 0.26, '240,140,52', 0.68, 0.34);
    line([[0, 'rgba(22,10,20,.82)'], [0.26, 'rgba(22,10,20,0)'], [0.66, 'rgba(22,10,20,0)'], [1, 'rgba(22,10,20,.9)']]);
  };
  const size = () => { const k = Math.min(1, 220 / Math.max(innerWidth, innerHeight)); W = c.width = Math.max(40, Math.round(innerWidth * k)); H = c.height = Math.max(40, Math.round(innerHeight * k)); paint(); };
  addEventListener('resize', size); size();
  setInterval(() => { if (document.hidden || !prefs.motion || calm.matches || document.body.classList.contains('inroom')) return; t0 += 0.1; paint(); }, 100);
  const still = () => document.body.classList.toggle('still', !prefs.motion); on('prefs', still); still();
}
{ const d = new Date(), m = d.getMonth(), n = d.getDate(); if ((m === 11 && n >= 15) || (m === 0 && n <= 10)) { document.body.classList.add('snow'); const w = document.createElement('div'); w.className = 'flakes'; w.setAttribute('aria-hidden', 'true'); w.innerHTML = Array.from({ length: 16 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;--s:${(2 + Math.random() * 4).toFixed(1)}px;--d:${(9 + Math.random() * 10).toFixed(1)}s;--w:-${(Math.random() * 18).toFixed(1)}s;--x:${(Math.random() * 60 - 30).toFixed(0)}px"></i>`).join(''); $('#sky').after(w); } }
document.addEventListener('click', (e) => { if (e.target.closest('.sheet [data-a=close]')) { closeSheet(); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetOpen()) closeSheet(); });
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
