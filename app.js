import { firebaseConfig, YOUTUBE_API_KEY, BAD_WORDS } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, deleteUser } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, get, set, update, push, remove, onValue, onDisconnect, serverTimestamp, runTransaction, query, orderByChild, limitToLast, limitToFirst, increment, onChildAdded } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = getDatabase(fb);
const $app = document.getElementById('app');

/* ---------- state ---------- */
let me = null;            // own user record + uid
let isAdmin = false;
let settings = {};
let shop = {};
let serverOffset = 0;
let unreadTotal = 0;
let frReq = 0;
let onlineCount = 0;
let where = 'Dəhliz';
let pageSubs = [];        // cleaned on every route change
let sessionSubs = [];     // cleaned on logout
let registering = false;

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nowMs = () => Date.now() + serverOffset;
const azn = (q) => ((q || 0) / 100).toFixed(2);
const fmtBal = (n) => (n || 0).toLocaleString('az-AZ').replace(/,/g, ' ');
const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const PAL = ['#3b6ea5', '#2f7d61', '#8a6d2a', '#6a45c4', '#a3406f', '#9a6a1f', '#2f5f73', '#7a3b5e', '#4b6a2f', '#5a4fa3'];
const avColor = (s) => PAL[[...String(s || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % PAL.length];
const nickColor = (u) => (u && isHex(u.perks?.color)) ? u.perks.color : (u?.sex === 'Q' ? 'var(--q)' : 'var(--k)');
const RANKS = { vip: 'VIP', moder: 'Moder' };
function nickHtml(u, uid, link = true) {
  const name = `<span class="nick" style="color:${nickColor(u)}">${esc(u?.nick || '?')}</span>`;
  const tags = (u?.xp ? lvTag(u.xp) : '') + (u?.perks?.gold ? '<span class="tag gold">Gold</span>' : '') + (RANKS[u?.rank] ? `<span class="tag rank">${RANKS[u.rank]}</span>` : '');
  return (link && uid ? `<a href="#profile/${uid}">${name}</a>` : name) + tags;
}
function avatar(u, cls = '', dot = false) {
  return `<div class="av ${cls} ${u?.perks?.gold ? 'goldr' : ''}" style="background:${avColor(u?.nick)}">${esc([...(u?.nick || '?')][0])}${dot ? '<span class="dot"></span>' : ''}</div>`;
}
function clean(t) {
  t = String(t || '').trim().slice(0, 500);
  if (settings.filterOn !== false) for (const w of BAD_WORDS) if (w) t = t.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '***');
  return t;
}
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2600);
}
function watch(r, cb, list = pageSubs) { const off = onValue(r, cb); list.push(off); return off; }
function cleanup() { pageSubs.forEach((f) => { try { f(); } catch (e) {} }); pageSubs = []; }
const tm = (ts) => { if (!ts) return ''; const d = new Date(ts); const n = new Date(); return d.toDateString() === n.toDateString() ? d.toTimeString().slice(0, 5) : d.toLocaleDateString('az-AZ', { day: '2-digit', month: '2-digit' }); };
const nickEmail = (nick) => 'n' + [...new TextEncoder().encode(nick.toLowerCase())].map((b) => b.toString(16).padStart(2, '0')).join('') + '@cayxana.app';
const dayKey = () => new Date(nowMs()).toISOString().slice(0, 10);
const errText = (e) => (typeof e === 'string' ? e : e?.code === 'auth/email-already-in-use' ? 'Bu nick artıq tutulub' : e?.code === 'auth/weak-password' ? 'Şifrə ən azı 6 simvol olmalıdır' : e?.code === 'auth/network-request-failed' ? 'İnternet bağlantısını yoxla' : (e?.code === 'auth/invalid-credential' || e?.code === 'auth/wrong-password' || e?.code === 'auth/user-not-found') ? 'Nick və ya şifrə səhvdir' : e?.code === 'PERMISSION_DENIED' || /permission/i.test(e?.message) ? 'İcazə yoxdur' : (e?.message || 'Xəta baş verdi'));

/* ---------- icons ---------- */
const I = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  online: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.8"/><path d="M17 14.5c2.4 0 4 1.5 4.6 4.5"/>',
  msg: '<path d="M4 5h16v11H9l-5 4z"/>',
  mey: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1"/><rect x="17" y="14" width="4" height="6" rx="1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  admin: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
};
const svg = (p, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${p}</svg>`;
function top(active) {
  const tabs = [['home', '#home', 'Dəhliz', I.home], ['online', '#online', 'Online', I.online], ['msgs', '#msgs', 'Mesajlar', I.msg], ['rooms', '#rooms', 'Meyxana', I.mey], ['profile', '#profile/' + me.uid, 'Profil', I.user]];
  return `<div class="top"><a class="logo" href="#home">Çayxana</a>
    ${isAdmin ? `<a class="ic ${active === 'admin' ? 'on' : ''}" href="#admin" aria-label="Admin panel">${svg(I.admin)}</a>` : ''}</div>
  <nav class="tabbar">${tabs.map(([k, h, l, p]) =>
    `<a class="${k === active ? 'on' : ''}" href="${h}">${svg(p)}<span>${l}</span>${k === 'msgs' ? `<span class="badge" id="ub">${unreadTotal || ''}</span>` : ''}</a>`).join('')}</nav>`;
}
/* ---------- tətbiq kimi yüklə ---------- */
let installEvt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (live.any) live.any(); });
window.addEventListener('appinstalled', () => { installEvt = null; toast('Çayxana telefona yükləndi!'); });
async function installApp() {
  if (installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; if (live.any) live.any(); }
  else if (isIOS()) toast('Safari-də aşağıdakı “Paylaş” düyməsini bas, sonra “Ana ekrana əlavə et” seç.');
  else toast('Chrome menyusunda (⋮) “Tətbiqi quraşdır” və ya “Ana ekrana əlavə et” seç.');
}
const strip = (t, r = '') => `<div class="strip">${t}${r ? `<span>${r}</span>` : ''}</div>`;

/* ---------- auth screens ---------- */
let authTab = 'reg', regSex = 'K';
function renderLogin(msg = '') {
  $app.innerHTML = `
  <div class="top"><span class="logo">Çayxana</span></div>
  <div style="padding:34px 22px 0">
    <h1 style="margin:0;font:800 40px 'Playfair Display',Georgia,serif;color:var(--gold)">Çayxana</h1>
    <p class="muted" style="margin:8px 0 0;font-size:15px;line-height:1.5">Söhbət et, Meyxana-da dostlarınla birlikdə musiqi dinlə.</p>
  </div>
  <div class="card" style="margin:22px 18px 14px;overflow:hidden">
    <div class="tabs" style="gap:0;border-bottom:1px solid var(--line)">
      <button data-act="authTab" data-v="login" class="${authTab === 'login' ? 'on' : ''}" style="border:0;border-radius:0">Giriş</button>
      <button data-act="authTab" data-v="reg" class="${authTab === 'reg' ? 'on' : ''}" style="border:0;border-radius:0">Qeydiyyat</button>
    </div>
    ${authTab === 'login' ? `
    <form data-form="login" class="page" style="padding:20px">
      <label class="f">Nick<input class="inp" name="nick" autocomplete="username" required></label>
      <label class="f">Şifrə<input class="inp" name="pass" type="password" autocomplete="current-password" required></label>
      <div class="err" id="aerr">${esc(msg)}</div>
      <button class="btn gold full">Daxil ol</button>
    </form>` : `
    <form data-form="reg" class="page" style="padding:20px">
      <label class="f">Nick (3–15 hərf, rəqəm və ya _)<input class="inp" name="nick" maxlength="15" autocomplete="username" required></label>
      <div class="row"><label class="f grow">Şifrə<input class="inp" name="pass" type="password" minlength="6" autocomplete="new-password" required></label>
      <label class="f grow">Təkrar<input class="inp" name="pass2" type="password" minlength="6" autocomplete="new-password" required></label></div>
      <div class="row" style="align-items:flex-end">
        <div class="f grow" style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;color:#c3cad8">Cins
          <div class="tabs"><button type="button" data-act="sex" data-v="K" class="k ${regSex === 'K' ? 'on' : ''}" style="height:44px">Kişi</button><button type="button" data-act="sex" data-v="Q" class="q ${regSex === 'Q' ? 'on' : ''}" style="height:44px">Qadın</button></div>
        </div>
        <label class="f" style="width:90px">Yaş<input class="inp" name="age" type="number" min="18" max="99" required></label>
      </div>
      <label class="row small muted"><input type="checkbox" name="ok" required style="width:20px;height:20px;accent-color:var(--gold)">18 yaşım var və qaydalarla razıyam</label>
      <div class="err" id="aerr">${esc(msg)}</div>
      <button class="btn gold full">Qeydiyyatdan keç</button>
    </form>`}
  </div>
  <p class="note" style="margin:0 22px">Hörmətli ol: təhqir, spam və reklam qadağandır.</p>`;
}
async function doLogin(f) {
  const err = document.getElementById('aerr');
  try { err.textContent = 'Yoxlanılır…'; await signInWithEmailAndPassword(auth, nickEmail(f.nick.value.trim()), f.pass.value); }
  catch (e) { err.textContent = errText(e); }
}
async function doRegister(f) {
  const err = document.getElementById('aerr');
  const nick = f.nick.value.trim(), age = parseInt(f.age.value, 10);
  if (!/^[\p{L}\d_]{3,15}$/u.test(nick)) return (err.textContent = 'Nick 3–15 simvol olmalıdır: hərf, rəqəm, _');
  if (f.pass.value !== f.pass2.value) return (err.textContent = 'Şifrələr eyni deyil');
  if (!(age >= 18 && age <= 99)) return (err.textContent = 'Yaş 18–99 olmalıdır');
  err.textContent = 'Yoxlanılır…';
  try {
    const s = await get(ref(db, 'settings/regOpen'));
    if (s.val() === false) throw 'Qeydiyyat hazırda bağlıdır';
    const key = nick.toLowerCase();
    if ((await get(ref(db, 'nicks/' + key))).exists()) throw 'Bu nick artıq tutulub';
    registering = true;
    const cred = await createUserWithEmailAndPassword(auth, nickEmail(nick), f.pass.value);
    const uid = cred.user.uid;
    try { await set(ref(db, 'nicks/' + key), uid); }
    catch (e) { await deleteUser(cred.user); throw 'Bu nick artıq tutulub'; }
    const idTx = await runTransaction(ref(db, 'meta/lastId'), (v) => (v || 100000) + 1);
    const p = `users/${uid}/`;
    await update(ref(db), { [p + 'nick']: nick, [p + 'sex']: regSex, [p + 'age']: age, [p + 'id']: idTx.snapshot.val(), [p + 'bal']: 1000, [p + 'azn']: 0, [p + 'created']: serverTimestamp() });
    registering = false;
    startSession(cred.user);
  } catch (e) { registering = false; err.textContent = errText(e); }
}

/* ---------- session ---------- */
onValue(ref(db, '.info/serverTimeOffset'), (s) => { serverOffset = s.val() || 0; });
onAuthStateChanged(auth, (user) => {
  sessionSubs.forEach((f) => { try { f(); } catch (e) {} }); sessionSubs = []; cleanup();
  me = null; isAdmin = false;
  if (!user) { renderLogin(); return; }
  if (!registering) startSession(user);
});
async function startSession(user) {
  const uid = user.uid;
  isAdmin = (await get(ref(db, 'admins/' + uid))).val() === true;
  let first = true, lastXpSeen = null;
  watch(ref(db, 'users/' + uid), (s) => {
    if (!s.exists()) { if (!registering) { signOut(auth); renderLogin('Profil tapılmadı, yenidən qeydiyyatdan keç.'); } return; }
    me = { ...s.val(), uid };
    if (me.banned && !isAdmin) { signOut(auth); renderLogin('Hesabın bloklanıb. Adminlə əlaqə saxla.'); return; }
    if (first) { first = false; startPresence(); route(); } else {
      if (lastXpSeen !== (me.xp || 0)) update(ref(db, 'online/' + uid), { xp: me.xp || 0 }).catch(() => {});
      refreshLive();
    }
    lastXpSeen = me.xp || 0;
  }, sessionSubs);
  watch(ref(db, 'settings'), (s) => { settings = s.val() || {}; refreshLive(); }, sessionSubs);
  watch(ref(db, 'shop'), (s) => { shop = s.val() || {}; refreshLive(); }, sessionSubs);
  watch(ref(db, 'giftcat'), (s) => { giftcat = s.val() || {}; refreshLive(); }, sessionSubs);
  watch(ref(db, 'friends/' + uid), (s) => { frReq = 0; s.forEach((c) => { if (c.val() === 'got') frReq++; }); refreshLive(); }, sessionSubs);
  watch(ref(db, 'inbox/' + uid), (s) => {
    unreadTotal = 0; s.forEach((c) => { unreadTotal += c.val().unread || 0; });
    const b = document.getElementById('ub'); if (b) b.textContent = unreadTotal || '';
    refreshLive('inbox', s);
  }, sessionSubs);
  watch(ref(db, 'online'), (s) => { onlineCount = s.size; refreshLive('online', s); }, sessionSubs);
}
function startPresence() {
  const oRef = ref(db, 'online/' + me.uid);
  watch(ref(db, '.info/connected'), (s) => {
    if (s.val() !== true) return;
    onDisconnect(oRef).remove().then(() => set(oRef, { nick: me.nick, sex: me.sex || 'K', age: me.age || 0, where, ts: serverTimestamp(), color: isHex(me.perks?.color) ? me.perks.color : null, gold: !!me.perks?.gold, xp: me.xp || 0 }));
  }, sessionSubs);
}
function setWhere(w) { where = w; if (me) set(ref(db, `online/${me.uid}/where`), w).catch(() => {}); }
async function logout() { if (me) await remove(ref(db, 'online/' + me.uid)).catch(() => {}); signOut(auth); }

/* ---------- router ---------- */
let live = {}; // per-page refresh hooks
function refreshLive(kind, snap) { if (!me) return; if (live.any) live.any(); if (kind && live[kind]) live[kind](snap); }
function route() {
  if (!me) return;
  cleanup(); live = {};
  const [name, arg] = decodeURIComponent(location.hash.slice(1)).split('/');
  const pages = { home, online, msgs, chat, profile, rooms, room, shop: shopPage, top: topPage, search, admin, friends, games, duel, butulka, quiz, wheel, meet };
  const fn = pages[name] || home;
  if (name === 'admin' && !isAdmin) return home();
  fn(arg);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

/* ---------- Dəhliz ---------- */
function home() {
  setWhere('Dəhliz');
  const draw = () => {
    const ready = !me.lastBonus || nowMs() - me.lastBonus >= 3600000;
    const left = Math.ceil((3600000 - (nowMs() - (me.lastBonus || 0))) / 60000);
    $app.innerHTML = top('home') + strip(`Nick: ${esc(me.nick)} / ${me.id || ''}`) + `
    <div class="page">
      ${settings.announce ? `<div class="card pad" style="border-color:var(--gold-line);background:var(--gold-bg);color:#ecd294;font-size:14px;line-height:1.5;white-space:pre-wrap">${esc(settings.announce)}</div>` : ''}
      <div class="card pad" style="display:flex;flex-direction:column;gap:12px">
        <div class="grid2">
          <div class="stat"><div class="k">AZN</div><div class="v">${azn(me.azn)}</div></div>
          <div class="stat"><div class="k">Bal</div><div class="v">${fmtBal(me.bal)}</div></div>
        </div>
        ${settings.bonusOn === false ? '' : `<div class="row" style="background:#221d10;border:1px solid #4a3d1c;border-radius:10px;padding:8px 8px 8px 12px;font-size:13px;color:#ecd294">
          <span class="grow"><b>Saatlıq bonus:</b> +300 bal</span>
          ${ready ? '<button class="btn gold sm" data-act="bonus">Götür</button>' : `<b style="padding:0 6px">${left} dəq</b>`}</div>`}
      </div>
      ${dailyCard()}
      ${settings.meyOn === false && !isAdmin ? '' : `<a href="#rooms" class="row" style="background:var(--v-card);border:1px solid #33285a;border-radius:16px;padding:16px;gap:14px;color:#fff">
        <div style="width:52px;height:52px;border-radius:14px;background:var(--v-acc);display:flex;align-items:center;justify-content:center">${svg(I.mey, 'width="28" height="28" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"')}</div>
        <div class="grow"><div style="font:800 18px 'Playfair Display',Georgia,serif">Meyxana</div><div style="font-size:13px;color:var(--v-text)">Dostlarınla eyni anda musiqi dinlə</div></div>
        <b style="color:#c4b2ff;font-size:14px">Keç ›</b></a>`}
      <div class="card list" style="overflow:hidden">
        ${isStandalone() ? '' : '<button data-act="install" style="width:100%;background:none;border:0;cursor:pointer;color:var(--gold-t);font-size:15px;font-weight:700;text-align:left">Telefona tətbiq kimi yüklə <span class="r">›</span></button>'}
        <a href="#msgs">Mesajlarım ${unreadTotal ? `<span class="unread">${unreadTotal}</span>` : '<span class="r">›</span>'}</a>
        <a href="#online">Online — Kişilər / Qadınlar <span class="r">${onlineCount}</span></a>
        <a href="#games">Oyunlar — Duel, Butulka, Viktorina <span class="r">›</span></a>
        <a href="#meet">💞 Tanışlıq <span class="r">›</span></a>
        <a href="#wheel">🎡 Bəxt çarxı ${me.lastSpin === dayKey() ? '<span class="r">sabah</span>' : '<span class="unread">1</span>'}</a>
        <a href="#friends">Dostlarım ${frReq ? `<span class="unread">${frReq}</span>` : '<span class="r">›</span>'}</a>
        <a href="#shop">Mağaza <span class="r">›</span></a>
        <a href="#top">Top 10 <span class="r">›</span></a>
        <a href="#search">Nick axtar <span class="r">›</span></a>
        <a href="#profile/${me.uid}">Profilim <span class="r">›</span></a>
        ${isAdmin ? '<a href="#admin" style="color:var(--red);font-weight:700">Admin panel <span class="r">yalnız admin</span></a>' : ''}
        <button data-act="logout" style="background:none;border:0;cursor:pointer;color:var(--muted);font-size:15px;text-align:left">Çıxış</button>
      </div>
    </div>`;
  };
  draw(); live.any = draw;
  const t = setInterval(draw, 30000); pageSubs.push(() => clearInterval(t));
}
async function claimBonus() {
  try { await update(ref(db), { [`users/${me.uid}/bal`]: (me.bal || 0) + 300, [`users/${me.uid}/lastBonus`]: serverTimestamp() }); toast('+300 bal!'); }
  catch (e) { toast('Bonus hələ hazır deyil'); }
}

/* ---------- Online ---------- */
let onlineTab = 'K', onlineFilter = '';
function online() {
  setWhere('Online');
  $app.innerHTML = top('online') + strip('Online istifadəçilər', `<span id="oc">${onlineCount}</span> nəfər`) + `
  <div class="page">
    <div class="tabs"><button class="k ${onlineTab === 'K' ? 'on' : ''}" data-act="otab" data-v="K">Kişilər (<span id="nk">0</span>)</button><button class="q ${onlineTab === 'Q' ? 'on' : ''}" data-act="otab" data-v="Q">Qadınlar (<span id="nq">0</span>)</button></div>
    <label><span class="hide">Nick axtar</span><input class="inp" id="ofilter" placeholder="Nick axtar…" value="${esc(onlineFilter)}"></label>
    <div class="card" style="overflow:hidden" id="olist"></div>
  </div>`;
  let last = null;
  const draw = (s) => {
    if (s) last = s; if (!last) return;
    const all = []; last.forEach((c) => { all.push({ uid: c.key, ...c.val() }); });
    const nk = all.filter((u) => u.sex !== 'Q').length;
    document.getElementById('nk').textContent = nk; document.getElementById('nq').textContent = all.length - nk;
    document.getElementById('oc').textContent = all.length;
    const f = onlineFilter.toLowerCase();
    const list = all.filter((u) => (onlineTab === 'Q' ? u.sex === 'Q' : u.sex !== 'Q') && (!f || u.nick.toLowerCase().includes(f))).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    document.getElementById('olist').innerHTML = list.length ? list.map((u) => `
      <div class="person">${avatar({ nick: u.nick, perks: { gold: u.gold } }, '', true)}
        <div class="grow"><a href="#profile/${u.uid}" class="nick" style="color:${isHex(u.color) ? u.color : (u.sex === 'Q' ? 'var(--q)' : 'var(--k)')}">${esc(u.nick)}</a>${u.xp ? lvTag(u.xp) : ''}${u.gold ? '<span class="tag gold">Gold</span>' : ''}
        <div class="small muted">${esc(u.age)} yaş · ${esc(u.where || '')}</div></div>
        ${u.uid === me.uid ? '<span class="small muted">sən</span>' : `<a class="btn gl sm" href="#chat/${u.uid}">Yaz</a>`}
      </div>`).join('') : '<div class="empty">Hələ heç kim yoxdur</div>';
  };
  get(ref(db, 'online')).then(draw); live.online = draw;
  const inp = document.getElementById('ofilter');
  inp.addEventListener('input', () => { onlineFilter = inp.value; draw(); });
}

/* ---------- Mesajlarım ---------- */
function msgs() {
  setWhere('Mesajlar');
  $app.innerHTML = top('msgs') + strip('Mesajlarım', `<span id="un">${unreadTotal}</span> oxunmamış`) + `<div class="page"><div class="card" style="overflow:hidden" id="clist"><div class="empty">Yüklənir…</div></div></div>`;
  const draw = (s) => {
    const arr = []; s.forEach((c) => { arr.push({ uid: c.key, ...c.val() }); });
    arr.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    document.getElementById('un').textContent = unreadTotal;
    document.getElementById('clist').innerHTML = arr.length ? arr.map((c) => `
      <a class="convo" href="#chat/${c.uid}">${avatar({ nick: c.nick })}
        <div class="grow"><div class="row" style="justify-content:space-between"><b>${esc(c.nick)}</b><span class="small" style="color:var(--dim)">${tm(c.ts)}</span></div>
        <div class="row" style="justify-content:space-between;margin-top:2px"><span class="small" style="color:${c.unread ? 'var(--text)' : 'var(--muted)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.last)}</span>${c.unread ? `<span class="unread">${c.unread}</span>` : ''}</div></div>
      </a>`).join('') : '<div class="empty">Hələ mesaj yoxdur. Online siyahıdan kiməsə “Yaz” bas.</div>';
  };
  get(ref(db, 'inbox/' + me.uid)).then(draw); live.inbox = draw;
}

async function report(uid, nick) {
  const why = prompt(`${nick} haqqında şikayət: səbəbi yaz`);
  if (!why || !why.trim()) return;
  await push(ref(db, 'reports'), { from: me.uid, fromNick: me.nick, to: uid, toNick: nick, why: why.trim().slice(0, 200), ts: serverTimestamp() });
  toast('Şikayət adminə göndərildi');
}

/* ---------- Profil ---------- */
async function profile(uid) {
  uid = uid || me.uid;
  const own = uid === me.uid;
  setWhere('Profil');
  let u = null, on = null, fr = null, ign = false, gifts = [], showGifts = false, visits = [];
  recordVisit(uid);
  const draw = () => {
    if (!u) { $app.innerHTML = top('profile') + '<div class="empty">İstifadəçi tapılmadı</div>'; return; }
    const inRoom = on && on.where && on.where.startsWith('Meyxana');
    const frBtn = fr === 'ok' ? `<button class="btn ghost" data-act="frdel" data-uid="${uid}">✓ Dostsunuz</button>`
      : fr === 'sent' ? `<button class="btn ghost" data-act="frdel" data-uid="${uid}">Təklif göndərilib</button>`
      : fr === 'got' ? `<button class="btn gold" data-act="frok" data-uid="${uid}" data-nick="${esc(u.nick)}">Dostluğu qəbul et</button>`
      : `<button class="btn gl" data-act="fradd" data-uid="${uid}" data-nick="${esc(u.nick)}">+ Dost əlavə et</button>`;
    // hədiyyələri növə görə qrupla
    const byType = {};
    gifts.forEach((g) => { byType[g.type] = (byType[g.type] || 0) + 1; });
    const cat = giftCat();
    $app.innerHTML = top(own ? 'profile' : '') + strip('İnfo: ' + esc(u.nick)) + `
    <div class="page">
      <div class="card pad" style="display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center">
        ${avatar(u, 'big')}
        <h1 style="margin:0;font-size:23px">${nickHtml(u, uid, false)}</h1>
        <div class="small" style="color:${on ? 'var(--green)' : 'var(--dim)'}">${on ? '● online · ' + esc(on.where || '') : 'offline'}</div>
        ${u.status ? `<div class="muted" style="font-size:14px">Status: ${esc(u.status)}</div>` : ''}
        <div class="row small muted" style="gap:14px;margin-top:4px"><span>⭐ Səviyyə ${lvl(u.xp)}</span><span>🏆 ${u.wins || 0} qələbə</span><span>🎁 ${gifts.length} hədiyyə</span></div>
        ${badgesOf(u).length ? `<div class="row" style="gap:6px;flex-wrap:wrap;justify-content:center">${badgesOf(u).map(([ic, n]) => `<span class="tag gold" style="margin:0">${ic} ${n}</span>`).join('')}</div>` : ''}
      </div>
      ${inRoom && on.room ? `<a href="#room/${esc(on.room)}" class="row" style="background:var(--v-card);border:1px solid #33285a;border-radius:16px;padding:12px 14px;color:#fff;gap:12px">${svg(I.mey, 'width="24" height="24" fill="none" stroke="#c4b2ff" stroke-width="2" stroke-linecap="round"')}<span class="grow small" style="color:var(--v-text)">İndi Meyxanada dinləyir</span><b style="color:#c4b2ff;font-size:13px">Qoşul ›</b></a>` : ''}
      ${own ? `
      <form class="card pad" data-form="status" style="display:flex;flex-direction:column;gap:8px">
        <label class="f">Statusun<input class="inp" name="s" maxlength="60" value="${esc(u.status || '')}" placeholder="Məs. Darıxıram"></label>
        <button class="btn gold">Yadda saxla</button></form>
      <div class="grid2"><a class="btn ghost" href="#friends">Dostlarım</a><a class="btn ghost" href="#games">Oyunlar</a></div>` : `
      ${ign ? '<div class="card pad small" style="color:#f0c46a">Bu istifadəçini iqnor etmisən: sənə yaza bilmir.</div>' : ''}
      <div class="grid2"><a class="btn gold" href="#chat/${uid}">Mesaj yaz</a>${frBtn}</div>
      <div class="grid2"><button class="btn gl" data-act="duelinv" data-uid="${uid}" data-nick="${esc(u.nick)}">⚔️ Duelə dəvət</button><button class="btn gl" data-act="giftpick">🎁 Hədiyyə at</button></div>
      ${showGifts ? `<div class="card" style="overflow:hidden"><div class="ttl">Hədiyyə seç <span>balın: ${fmtBal(me.bal)}</span></div>
        ${Object.keys(cat).length ? Object.entries(cat).map(([k, g]) => `<div class="person"><span style="font-size:28px">${esc(g.icon)}</span><div class="grow"><b>${esc(g.name)}</b><div class="small muted">${fmtBal(g.bal)} bal</div></div>
          <button class="btn gold sm" data-act="giftsend" data-type="${k}" data-uid="${uid}" data-nick="${esc(u.nick)}" ${(me.bal || 0) < g.bal ? 'disabled' : ''}>Göndər</button></div>`).join('') : '<div class="empty">Hədiyyə kataloqu hələ boşdur</div>'}</div>` : ''}
      <div class="grid2"><button class="btn ghost" data-act="${ign ? 'unignore' : 'ignore'}" data-uid="${uid}" data-nick="${esc(u.nick)}">${ign ? 'İqnordan çıxar' : 'İqnor et'}</button><button class="btn ghost" data-act="report" data-uid="${uid}" data-nick="${esc(u.nick)}" style="color:var(--red)">Şikayət et</button></div>`}
      ${gifts.length ? `<div class="card" style="overflow:hidden"><div class="ttl">Hədiyyələri <span>${gifts.length}</span></div>
        <div class="row pad" style="flex-wrap:wrap;gap:10px">${Object.entries(byType).map(([t, n]) => `<div style="background:var(--card2);border-radius:12px;padding:8px 12px;display:flex;align-items:center;gap:6px"><span style="font-size:24px">${esc(cat[t]?.icon || '🎁')}</span><b>×${n}</b></div>`).join('')}</div>
        ${gifts.slice(0, 6).map((g) => `<div class="person small"><span style="font-size:20px">${esc(cat[g.type]?.icon || '🎁')}</span><span class="grow"><a href="#profile/${g.from}">${esc(g.fromNick)}</a> göndərib</span><span class="muted">${tm(g.ts)}</span></div>`).join('')}</div>` : ''}
      ${own ? visitsCard(visits) : ''}
      <div class="card list" style="overflow:hidden;font-size:14px">
        <div><span class="muted">ID</span><b>${u.id || '—'}</b></div>
        <div><span class="muted">Cins</span><b>${u.sex === 'Q' ? 'Qadın' : 'Kişi'}</b></div>
        <div><span class="muted">Yaş</span><b>${esc(u.age)}</b></div>
        ${own || isAdmin ? `<div><span class="muted">Bal</span><b>${fmtBal(u.bal)}</b></div><div><span class="muted">AZN</span><b>${azn(u.azn)}</b></div>` : ''}
        ${own ? `<div><span class="muted">UID (admin üçün)</span><span class="small" style="word-break:break-all;text-align:right">${esc(uid)}</span></div>` : ''}
      </div>
      ${own ? '<button class="btn ghost" data-act="logout">Çıxış</button>' : ''}
    </div>`;
  };
  profileCtl = { toggleGifts: () => { showGifts = !showGifts; draw(); } };
  pageSubs.push(() => { profileCtl = null; });
  live.any = () => { if (u) draw(); };
  watch(ref(db, 'users/' + uid), (s) => { u = s.val(); draw(); });
  watch(ref(db, 'online/' + uid), (s) => { on = s.val(); if (u) draw(); });
  watch(query(ref(db, 'gifts/' + uid), limitToLast(200)), (s) => { gifts = []; s.forEach((c) => { gifts.push(c.val()); }); gifts.reverse(); if (u) draw(); });
  if (own) watch(query(ref(db, 'visits/' + uid), orderByChild('ts'), limitToLast(20)), (s) => { visits = []; s.forEach((c) => { visits.push({ uid: c.key, ...c.val() }); }); visits.reverse(); if (u) draw(); });
  if (!own) {
    watch(ref(db, `friends/${me.uid}/${uid}`), (s) => { fr = s.val(); if (u) draw(); });
    watch(ref(db, `ignore/${me.uid}/${uid}`), (s) => { ign = s.exists(); if (u) draw(); });
  }
}
let profileCtl = null;

/* ---------- Hədiyyələr ---------- */
let giftcat = {};
const DEFAULT_GIFTS = {
  gul: { name: 'Gül', icon: '🌹', bal: 50 }, urek: { name: 'Ürək', icon: '❤️', bal: 100 }, sokolad: { name: 'Şokolad', icon: '🍫', bal: 200 },
  ayi: { name: 'Ayıcıq', icon: '🧸', bal: 500 }, cay: { name: 'Bir stəkan çay', icon: '🍵', bal: 30 }, masin: { name: 'Maşın', icon: '🚗', bal: 2000 }, tac: { name: 'Tac', icon: '👑', bal: 5000 },
};
const giftCat = () => giftcat;
async function sendGift(type, to, toNick) {
  const g = giftcat[type]; if (!g) return;
  if ((me.bal || 0) < g.bal) return toast('Balın çatmır');
  if (!confirm(`${toNick} adlı istifadəçiyə ${g.icon} ${g.name} göndərilsin? Qiymət: ${fmtBal(g.bal)} bal`)) return;
  const id = push(ref(db, 'gifts/' + to)).key;
  try {
    await update(ref(db), { [`users/${me.uid}/bal`]: me.bal - g.bal, [`gifts/${to}/${id}`]: { type, from: me.uid, fromNick: me.nick, ts: serverTimestamp() } });
    toast(`${g.icon} Hədiyyə göndərildi!`); addXp(5); bumpStat('gift'); progress('gift');
    const cid = [me.uid, to].sort().join('_');
    push(ref(db, `dm/${cid}/msgs`), { from: me.uid, text: `${g.icon} Sənə hədiyyə göndərdim: ${g.name}`, ts: serverTimestamp() }).catch(() => {});
    update(ref(db), { [`inbox/${to}/${me.uid}/nick`]: me.nick, [`inbox/${to}/${me.uid}/last`]: `${g.icon} Hədiyyə: ${g.name}`, [`inbox/${to}/${me.uid}/ts`]: serverTimestamp(), [`inbox/${to}/${me.uid}/unread`]: increment(1) }).catch(() => {});
    profileCtl?.toggleGifts();
  } catch (e) { toast(errText(e)); }
}

/* ---------- Dostlar və iqnor ---------- */
async function friendAdd(uid, nick) {
  try { await update(ref(db), { [`friends/${me.uid}/${uid}`]: 'sent', [`friends/${uid}/${me.uid}`]: 'got' }); toast('Dostluq təklifi göndərildi'); }
  catch (e) { toast(errText(e)); }
}
async function friendOk(uid) { await update(ref(db), { [`friends/${me.uid}/${uid}`]: 'ok', [`friends/${uid}/${me.uid}`]: 'ok' }); toast('Artıq dostsunuz!'); }
async function friendDel(uid) { if (!confirm('Dostluq silinsin / təklif ləğv olunsun?')) return; await update(ref(db), { [`friends/${me.uid}/${uid}`]: null, [`friends/${uid}/${me.uid}`]: null }); }
async function ignoreUser(uid, nick, on) {
  if (on && !confirm(`${nick} iqnor edilsin? O sənə mesaj yaza və duelə dəvət edə bilməyəcək.`)) return;
  await set(ref(db, `ignore/${me.uid}/${uid}`), on ? (nick || true) : null);
  if (on) update(ref(db), { [`friends/${me.uid}/${uid}`]: null, [`friends/${uid}/${me.uid}`]: null }).catch(() => {});
  toast(on ? 'İqnor edildi' : 'İqnordan çıxarıldı');
}
let friendsTab = 'ok';
function friends() {
  setWhere('Dostlar');
  $app.innerHTML = top('') + strip('Dostlarım') + `<div class="page">
    <div class="tabs" id="ftabs"></div>
    <div class="card" style="overflow:hidden" id="flist"><div class="empty">Yüklənir…</div></div></div>`;
  let fr = {}, ig = {}, users = {}, onl = {};
  const draw = () => {
    const ok = Object.keys(fr).filter((k) => fr[k] === 'ok'), got = Object.keys(fr).filter((k) => fr[k] === 'got'), sent = Object.keys(fr).filter((k) => fr[k] === 'sent'), ign = Object.keys(ig);
    document.getElementById('ftabs').innerHTML = [['ok', 'Dostlar', ok.length], ['got', 'Təkliflər', got.length + sent.length], ['ign', 'İqnor', ign.length]]
      .map(([k, l, n]) => `<button data-act="ftab" data-v="${k}" class="${friendsTab === k ? 'on' : ''}" style="height:44px;font-size:13px">${l} (${n})</button>`).join('');
    const row = (uid, right) => { const u = users[uid] || { nick: ig[uid] || '…' }; return `<div class="person">${avatar(u, '', !!onl[uid])}<div class="grow"><a href="#profile/${uid}">${nickHtml(u, uid, false)}</a><div class="small muted">${onl[uid] ? 'online · ' + esc(onl[uid].where || '') : 'offline'}</div></div>${right}</div>`; };
    let html = '';
    if (friendsTab === 'ok') html = ok.sort((a, b) => (onl[b] ? 1 : 0) - (onl[a] ? 1 : 0)).map((k) => row(k, `<a class="btn gl sm" href="#chat/${k}">Yaz</a>`)).join('') || '<div class="empty">Hələ dostun yoxdur. Profillərdə “+ Dost əlavə et” bas.</div>';
    if (friendsTab === 'got') html = got.map((k) => row(k, `<button class="btn gold sm" data-act="frok" data-uid="${k}">Qəbul</button><button class="btn ghost sm" data-act="frdel" data-uid="${k}">Rədd</button>`)).join('')
      + sent.map((k) => row(k, `<button class="btn ghost sm" data-act="frdel" data-uid="${k}">Ləğv et</button>`)).join('') || '<div class="empty">Təklif yoxdur</div>';
    if (friendsTab === 'ign') html = ign.map((k) => row(k, `<button class="btn ghost sm" data-act="unignore" data-uid="${k}">Çıxar</button>`)).join('') || '<div class="empty">İqnor siyahısı boşdur</div>';
    document.getElementById('flist').innerHTML = html;
  };
  const need = async (ids) => { for (const id of ids) if (!users[id]) { const s = await get(ref(db, 'users/' + id)); users[id] = s.val() || { nick: '?' }; } draw(); };
  friendsCtl = { tab: (v) => { friendsTab = v; draw(); } };
  pageSubs.push(() => { friendsCtl = null; });
  watch(ref(db, 'friends/' + me.uid), (s) => { fr = s.val() || {}; draw(); need(Object.keys(fr)); });
  watch(ref(db, 'ignore/' + me.uid), (s) => { ig = s.val() || {}; draw(); need(Object.keys(ig)); });
  watch(ref(db, 'online'), (s) => { onl = s.val() || {}; draw(); });
}
let friendsCtl = null;

/* ---------- Qələbə mükafatı (bal) ---------- */
async function claimWin(prize, extra = {}, kind = null) {
  addXp(20); progress('win'); if (kind) bumpStat(kind);
  try {
    await update(ref(db), { [`users/${me.uid}/bal`]: (me.bal || 0) + prize, [`users/${me.uid}/lastWin`]: serverTimestamp(), [`users/${me.uid}/wins`]: (me.wins || 0) + 1, ...extra });
    toast(`Qələbə! +${prize} bal`);
    return true;
  } catch (e) { toast('Qalib oldun! (Mükafat 1 dəqiqədə bir dəfə verilir)'); return false; }
}

/* ---------- Oyunlar ---------- */
function games() {
  setWhere('Oyunlar');
  $app.innerHTML = top('') + strip('Oyunlar') + `<div class="page">
    <a href="#quiz" class="card pad row" style="gap:14px;color:var(--text)"><span style="font-size:34px">🧠</span><div class="grow"><b style="font-size:16px">Viktorina</b><div class="small muted">Sualı ilk düz cavablayan +20 bal qazanır</div></div><span class="muted">›</span></a>
    <a href="#butulka" class="card pad row" style="gap:14px;color:var(--text)"><span style="font-size:34px">🍾</span><div class="grow"><b style="font-size:16px">Butulka</b><div class="small muted">Butulkanı fırlat, kimə düşsə sual ver, tapşırıq ver</div></div><span class="muted" id="bcount">›</span></a>
    <div class="card" style="overflow:hidden"><div class="ttl">⚔️ Duel — Daş · Qayçı · Kağız <span>qalibə +30 bal</span></div>
      <form class="row pad" data-form="duelnew"><label class="grow"><span class="hide">Rəqibin nicki</span><input class="inp" name="n" placeholder="Rəqibin nicki…" autocomplete="off"></label><button class="btn gold">Dəvət et</button></form>
      <div id="dlist"><div class="empty">Yüklənir…</div></div></div>
  </div>`;
  watch(ref(db, 'butulka/players'), (s) => { const el = document.getElementById('bcount'); if (el) el.textContent = s.size ? s.size + ' nəfər ›' : '›'; });
  watch(query(ref(db, 'duelIdx/' + me.uid), limitToLast(20)), async (s) => {
    const ids = []; s.forEach((c) => { ids.push(c.key); }); ids.reverse();
    const infos = await Promise.all(ids.map((id) => get(ref(db, `duels/${id}/info`)).then((x) => ({ id, ...(x.val() || {}) })).catch(() => ({ id }))));
    const el = document.getElementById('dlist'); if (!el) return;
    el.innerHTML = infos.filter((d) => d.a).map((d) => {
      const opp = d.a === me.uid ? d.bNick : d.aNick;
      const st = d.status === 'pending' ? (d.b === me.uid ? '<b style="color:var(--gold-t)">səni dəvət edir</b>' : 'cavab gözlənilir')
        : d.status === 'declined' ? 'rədd edildi' : d.winner ? (d.winner === me.uid ? '<b style="color:var(--green)">qazandın</b>' : '<span style="color:var(--red)">uduzdun</span>') : '<b style="color:var(--gold-t)">davam edir</b>';
      return `<a class="person" href="#duel/${d.id}" style="color:var(--text)"><span style="font-size:22px">⚔️</span><div class="grow"><b>${esc(opp)}</b><div class="small muted">${st} · ${tm(d.ts)}</div></div><span class="muted">›</span></a>`;
    }).join('') || '<div class="empty">Hələ duel yoxdur</div>';
  });
}
async function duelInvite(uid, nick) {
  if (uid === me.uid) return toast('Özünlə duel olmaz');
  const id = push(ref(db, 'duels')).key;
  try {
    await update(ref(db), {
      [`duels/${id}/info`]: { a: me.uid, aNick: me.nick, b: uid, bNick: nick, status: 'pending', round: 1, ts: serverTimestamp() },
      [`duelIdx/${me.uid}/${id}`]: true, [`duelIdx/${uid}/${id}`]: true,
    });
    const cid = [me.uid, uid].sort().join('_');
    push(ref(db, `dm/${cid}/msgs`), { from: me.uid, text: '⚔️ Səni duelə dəvət etdim! Oyunlar bölməsinə bax.', ts: serverTimestamp() }).catch(() => {});
    update(ref(db), { [`inbox/${uid}/${me.uid}/nick`]: me.nick, [`inbox/${uid}/${me.uid}/last`]: '⚔️ Duel dəvəti', [`inbox/${uid}/${me.uid}/ts`]: serverTimestamp(), [`inbox/${uid}/${me.uid}/unread`]: increment(1) }).catch(() => {});
    location.hash = '#duel/' + id;
  } catch (e) { toast(/permission|İcazə/i.test(errText(e)) ? 'Dəvət göndərilmədi (bu istifadəçi səni iqnor edib ola bilər)' : errText(e)); }
}
const MOVES = { r: ['✊', 'Daş'], p: ['✋', 'Kağız'], s: ['✌️', 'Qayçı'] };
const beats = (x, y) => (x === 'r' && y === 's') || (x === 's' && y === 'p') || (x === 'p' && y === 'r');
function duel(id) {
  setWhere('Oyunlar');
  let info = null, mine = null, theirs = null, poll = null;
  $app.innerHTML = top('') + strip('⚔️ Duel') + '<div class="page" id="dw"><div class="empty">Yüklənir…</div></div>';
  const draw = () => {
    const el = document.getElementById('dw'); if (!el || !info) return;
    const amA = info.a === me.uid, opp = amA ? info.bNick : info.aNick, oppUid = amA ? info.b : info.a;
    let body = '';
    if (info.status === 'pending') body = info.b === me.uid
      ? `<div class="empty"><b>${esc(info.aNick)}</b> səni duelə çağırır</div><div class="grid2"><button class="btn gold" data-act="dacc">Qəbul et</button><button class="btn ghost" data-act="ddec">Rədd et</button></div>`
      : `<div class="empty">${esc(opp)} dəvəti qəbul etməsini gözləyirik…</div>`;
    else if (info.status === 'declined') body = '<div class="empty">Dəvət rədd edildi</div>';
    else if (info.winner) body = `<div class="card pad" style="text-align:center;font-size:18px">${info.winner === me.uid ? '🏆 <b style="color:var(--green)">Sən qazandın!</b>' : `😔 <b>${esc(opp)}</b> qazandı`}</div>
      <div class="grid2"><button class="btn gold" data-act="duelinv" data-uid="${oppUid}" data-nick="${esc(opp)}">Revanş</button><a class="btn ghost" href="#games">Oyunlar</a></div>`;
    else if (!mine) body = `<div class="small muted" style="text-align:center">Raund ${info.round}: seçimini et (rəqib görmür)</div>
      <div class="row" style="justify-content:center;gap:12px">${Object.entries(MOVES).map(([k, [ic, l]]) => `<button class="btn ghost" data-act="dmove" data-m="${k}" style="height:96px;width:96px;flex-direction:column;font-size:36px">${ic}<span style="font-size:13px">${l}</span></button>`).join('')}</div>`;
    else if (!theirs) body = `<div class="empty">Sən ${MOVES[mine][0]} seçdin. ${esc(opp)} seçim edir…</div>`;
    else {
      const res = mine === theirs ? 'draw' : beats(mine, theirs) ? 'win' : 'lose';
      body = `<div class="row" style="justify-content:center;gap:28px;font-size:56px"><span>${MOVES[mine][0]}</span><span style="font-size:20px;color:var(--muted)">vs</span><span>${MOVES[theirs][0]}</span></div>
        <div class="empty" style="font-size:16px">${res === 'draw' ? 'Bərabərə! Yeni raund başlayır…' : res === 'win' ? '<b style="color:var(--green)">Bu raundu qazandın!</b>' : `<b style="color:var(--red)">${esc(opp)} qazandı</b>`}</div>`;
    }
    el.innerHTML = `<div class="card pad row" style="justify-content:space-around;text-align:center">
      <div>${avatar({ nick: info.aNick })}<div class="small" style="margin-top:4px">${esc(info.aNick)}</div></div><b style="font-size:22px;color:var(--gold)">VS</b>
      <div>${avatar({ nick: info.bNick })}<div class="small" style="margin-top:4px">${esc(info.bNick)}</div></div></div>${body}`;
  };
  const checkResult = async () => {
    if (!info || info.winner || !mine || !theirs) return;
    if (mine === theirs) {
      const r = info.round;
      setTimeout(() => runTransaction(ref(db, `duels/${id}/info/round`), (v) => (v === r ? r + 1 : undefined)).catch(() => {}), 2000);
      return;
    }
    const oppUid = info.a === me.uid ? info.b : info.a;
    const winner = beats(mine, theirs) ? me.uid : oppUid;
    const tx = await runTransaction(ref(db, `duels/${id}/info/winner`), (v) => (v ? undefined : winner)).catch(() => null);
    if (winner === me.uid && (tx?.committed || info.winner === me.uid)) claimWin(30, {}, 'duel');
  };
  const startPoll = () => {
    clearInterval(poll);
    poll = setInterval(async () => {
      if (!info || !mine || theirs) return;
      const oppUid = info.a === me.uid ? info.b : info.a;
      try { const s = await get(ref(db, `duels/${id}/moves/${info.round}/${oppUid}`)); if (s.exists()) { theirs = s.val(); draw(); checkResult(); } } catch (e) {}
    }, 1500);
  };
  pageSubs.push(() => clearInterval(poll));
  duelCtl = {
    accept: () => update(ref(db, `duels/${id}/info`), { status: 'active' }),
    decline: () => update(ref(db, `duels/${id}/info`), { status: 'declined' }),
    move: async (m) => { try { await set(ref(db, `duels/${id}/moves/${info.round}/${me.uid}`), m); mine = m; draw(); startPoll(); } catch (e) { toast(errText(e)); } },
  };
  pageSubs.push(() => { duelCtl = null; });
  let lastRound = null;
  watch(ref(db, `duels/${id}/info`), async (s) => {
    info = s.val(); if (!info) { $app.querySelector('#dw').innerHTML = '<div class="empty">Duel tapılmadı</div>'; return; }
    if (info.round !== lastRound) { lastRound = info.round; mine = null; theirs = null;
      try { const ms = await get(ref(db, `duels/${id}/moves/${info.round}/${me.uid}`)); if (ms.exists()) { mine = ms.val(); startPoll(); } } catch (e) {} }
    draw();
  });
}
let duelCtl = null;

/* ---------- Butulka ---------- */
const TASKS = ['sual ver 🤔', 'tapşırıq ver 😄', 'kompliment de 🌹', 'bir mahnı tövsiyə et 🎵', 'hədiyyə at 🎁', 'özün haqqında bir sirr soruş 🤫'];
function butulka() {
  setWhere('Butulka');
  const pRef = ref(db, 'butulka/players/' + me.uid);
  onDisconnect(pRef).remove(); set(pRef, { nick: me.nick, sex: me.sex || 'K', ts: serverTimestamp() });
  pageSubs.push(() => { remove(pRef).catch(() => {}); onDisconnect(pRef).cancel(); });
  $app.innerHTML = top('') + strip('🍾 Butulka', '<span id="bpc">0</span> nəfər') + `<div class="page">
    <div class="card" style="position:relative;aspect-ratio:1/1;overflow:hidden;background:radial-gradient(circle,#1d2a22 0%,#121a16 70%)" id="btable">
      <div id="bseats"></div>
      <div id="bottle" style="position:absolute;left:50%;top:50%;width:40px;height:150px;margin:-75px 0 0 -20px;transition:transform 3.2s cubic-bezier(.17,.67,.2,1);font-size:0">
        <svg viewBox="0 0 40 150" width="40" height="150" aria-hidden="true"><rect x="15" y="0" width="10" height="40" rx="4" fill="#3f7d4f"/><path d="M15 38c-12 14-13 24-13 40v62c0 6 4 10 10 10h16c6 0 10-4 10-10V78c0-16-1-26-13-40z" fill="#2f6b40"/><rect x="6" y="80" width="28" height="30" rx="3" fill="#d9b25f"/><rect x="15" y="0" width="10" height="6" rx="2" fill="#d9b25f"/></svg></div>
    </div>
    <div class="card pad" id="bres" style="text-align:center;min-height:52px">Masaya xoş gəldin! Ən azı 2 nəfər olanda butulkanı fırlat.</div>
    <button class="btn gold full" data-act="bspin" id="bspin">Butulkanı fırlat</button>
    <div class="card"><div class="ttl">Masa chat-ı</div><div class="rchat" id="bch" style="max-height:220px"></div>
      <form class="row" data-form="bchat" style="padding:10px;border-top:1px solid var(--line)"><label class="grow"><span class="hide">Mesaj</span><input class="inp" name="t" maxlength="300" placeholder="Mesaj yaz…" autocomplete="off"></label><button class="btn gold" data-keep>Göndər</button></form></div>
  </div>`;
  let players = [], last = null, angle = 0, shownTs = 0;
  const order = () => players.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0) || a.uid.localeCompare(b.uid));
  const drawSeats = () => {
    const ps = order(), n = ps.length;
    document.getElementById('bpc').textContent = n;
    document.getElementById('bseats').innerHTML = ps.map((p, i) => {
      const a = (i / Math.max(n, 1)) * 2 * Math.PI - Math.PI / 2, x = 50 + 40 * Math.cos(a), y = 50 + 40 * Math.sin(a);
      return `<div style="position:absolute;left:${x}%;top:${y}%;transform:translate(-50%,-50%);text-align:center;width:72px">${avatar({ nick: p.nick }, p.uid === me.uid ? 'goldr' : '')}<div class="small" style="margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${p.sex === 'Q' ? 'var(--q)' : 'var(--k)'}">${esc(p.nick)}</div></div>`;
    }).join('');
    const btn = document.getElementById('bspin'); if (btn) btn.disabled = n < 2 || (last && nowMs() - last.ts < 6000);
  };
  const showSpin = () => {
    if (!last || last.ts === shownTs) return;
    shownTs = last.ts;
    const ps = order(), idx = ps.findIndex((p) => p.uid === last.to), n = ps.length;
    const target = idx >= 0 ? (idx / n) * 360 : Math.random() * 360; // 0° = yuxarı
    angle = angle - (angle % 360) + 360 * 4 + target;
    const fresh = nowMs() - last.ts < 4000;
    const b = document.getElementById('bottle'); if (!b) return;
    if (!fresh) { b.style.transition = 'none'; }
    b.style.transform = `rotate(${angle}deg)`;
    if (!fresh) requestAnimationFrame(() => { b.style.transition = ''; });
    const res = document.getElementById('bres');
    if (fresh) res.textContent = `${last.byNick} butulkanı fırlatdı…`;
    setTimeout(() => { if (document.getElementById('bres')) document.getElementById('bres').innerHTML = `🍾 <b>${esc(last.toNick)}</b>, sənə düşdü!<br><span class="muted">${esc(last.byNick)} sənə ${esc(last.task)}</span>`; drawSeats(); }, fresh ? 3300 : 0);
  };
  watch(ref(db, 'butulka/players'), (s) => { players = []; s.forEach((c) => { players.push({ uid: c.key, ...c.val() }); }); drawSeats(); });
  watch(ref(db, 'butulka/last'), (s) => { last = s.val(); drawSeats(); showSpin(); });
  watch(query(ref(db, 'butulka/chat'), limitToLast(40)), (s) => {
    const el = document.getElementById('bch'); if (!el) return;
    const arr = []; s.forEach((c) => { arr.push(c.val()); });
    el.innerHTML = arr.map((m) => `<div><b style="color:${isHex(m.color) ? m.color : 'var(--gold-t)'}">${esc(m.nick)}:</b> ${esc(m.text)}</div>`).join('') || '<div class="muted">Hələ mesaj yoxdur</div>';
    el.scrollTop = el.scrollHeight;
  });
  const t = setInterval(drawSeats, 2000); pageSubs.push(() => clearInterval(t));
  butulkaCtl = {
    spin: async () => {
      const others = players.filter((p) => p.uid !== me.uid);
      if (!others.length) return toast('Masada başqa adam yoxdur');
      const to = others[Math.floor(Math.random() * others.length)];
      const tx = await runTransaction(ref(db, 'butulka/last'), (cur) => {
        if (cur && nowMs() - cur.ts < 6000) return; // başqası artıq fırladır
        return { by: me.uid, byNick: me.nick, to: to.uid, toNick: to.nick, task: TASKS[Math.floor(Math.random() * TASKS.length)], ts: nowMs() };
      }).catch(() => null);
      if (!tx?.committed) toast('Bir az gözlə, butulka hələ fırlanır');
    },
  };
  pageSubs.push(() => { butulkaCtl = null; });
}
let butulkaCtl = null;

/* ---------- Viktorina ---------- */
const fold = (s) => String(s || '').toLocaleLowerCase('az').replace(/i̇/g, 'i').replace(/[əä]/g, 'e').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ğ/g, 'g').replace(/ş/g, 's').replace(/ç/g, 'c')
  .replace(/[^a-z0-9а-яё ]/gi, ' ').replace(/\s+/g, ' ').trim();
async function ansHash(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cayxana:' + fold(s)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
const DEFAULT_QUIZ = [
  ['Azərbaycanın paytaxtı hansı şəhərdir?', 'Bakı'], ['“Arşın mal alan” operettasının müəllifi kimdir?', 'Üzeyir Hacıbəyov / Üzeyir Hacıbəyli / Hacıbəyov / Hacıbəyli / Üzeyir'],
  ['Azərbaycanın milli valyutası necə adlanır?', 'manat'], ['Bir ildə neçə ay var?', '12 / on iki'], ['Günəş sistemində ən böyük planet hansıdır?', 'Yupiter'],
  ['Suyun kimyəvi formulu nədir?', 'H2O'], ['Azərbaycan bayrağında neçə rəng var?', '3 / üç'], ['Novruz bayramı hansı ayda qeyd olunur?', 'mart'],
  ['Dünyanın ən hündür dağı hansıdır?', 'Everest / Comolunqma / Cumolunqma'], ['Azərbaycanın ən hündür zirvəsi hansıdır?', 'Bazardüzü'],
  ['Bir saatda neçə dəqiqə var?', '60 / altmış'], ['“Xəmsə”nin müəllifi kimdir?', 'Nizami / Nizami Gəncəvi'], ['Füzulinin məşhur poeması: “Leyli və …”?', 'Məcnun'],
  ['Qırmızı və sarı rəng qarışanda hansı rəng alınır?', 'narıncı'], ['Böyük insanın neçə dişi olur?', '32 / otuz iki'], ['Bir həftədə neçə gün var?', '7 / yeddi'],
  ['Yerin təbii peyki nədir?', 'Ay'], ['Hansı heyvana “səhra gəmisi” deyilir?', 'dəvə'], ['Azərbaycan Xalq Cümhuriyyəti hansı ildə qurulub?', '1918'],
  ['Futbol komandasında meydanda neçə oyunçu olur?', '11 / on bir'], ['Şahmat taxtasında neçə xana var?', '64 / altmış dörd'], ['Dünyanın ən böyük okeanı hansıdır?', 'Sakit okean / Sakit'],
  ['Fransanın paytaxtı hansı şəhərdir?', 'Paris'], ['Türkiyənin paytaxtı hansı şəhərdir?', 'Ankara'], ['Gürcüstanın paytaxtı hansı şəhərdir?', 'Tbilisi'],
  ['Göy qurşağında neçə rəng var?', '7 / yeddi'], ['Mingəçevir su anbarı hansı çayın üzərindədir?', 'Kür'], ['Qız qalası hansı şəhərdədir?', 'Bakı'],
  ['Xan sarayı ilə məşhur olan Azərbaycan şəhəri hansıdır?', 'Şəki'], ['Üçbucağın daxili bucaqlarının cəmi neçə dərəcədir?', '180'], ['7 vurulsun 8 neçə edir?', '56 / əlli altı'],
  ['Azərbaycan himninin musiqisini kim bəstələyib?', 'Üzeyir Hacıbəyov / Üzeyir Hacıbəyli / Hacıbəyov / Hacıbəyli / Üzeyir'], ['İspaniyanın paytaxtı hansı şəhərdir?', 'Madrid'],
  ['Ən sürətli quru heyvanı hansıdır?', 'gepard'], ['Bir sutkada neçə saat var?', '24 / iyirmi dörd'], ['Pandanın vətəni hansı ölkədir?', 'Çin'],
];
async function buildQuestion(q, answers) {
  const alts = String(answers).split('/').map((x) => x.trim()).filter(Boolean);
  const h = await Promise.all(alts.map(ansHash));
  return { q: String(q).trim().slice(0, 200), h, n: [...alts[0]].length };
}
function quiz() {
  setWhere('Viktorina');
  $app.innerHTML = top('') + strip('🧠 Viktorina', 'düz cavab +20 bal') + `<div class="page">
    <div class="card pad" style="text-align:center;display:flex;flex-direction:column;gap:10px" id="qbox"><div class="empty">Yüklənir…</div></div>
    <div class="card"><div class="ttl">Cavablar</div><div class="rchat" id="qch" style="max-height:260px"></div>
      <form class="row" data-form="qans" style="padding:10px;border-top:1px solid var(--line)"><label class="grow"><span class="hide">Cavab</span><input class="inp" name="t" maxlength="100" placeholder="Cavabını yaz…" autocomplete="off"></label><button class="btn gold" data-keep>Göndər</button></form></div>
  </div>`;
  let qs = [], cur = null;
  const advance = async () => {
    if (!qs.length) return;
    await runTransaction(ref(db, 'quiz/current'), (c) => {
      const t = nowMs();
      if (c && !(c.win && t - c.win.ts > 5000) && t - c.ts < 60000) return; // hələ vaxt var
      let i = Math.floor(Math.random() * qs.length); if (c && qs.length > 1 && i === c.i) i = (i + 1) % qs.length;
      return { i, q: qs[i].q, h: qs[i].h, n: qs[i].n, ts: t, win: null };
    }).catch(() => {});
  };
  const draw = () => {
    const el = document.getElementById('qbox'); if (!el) return;
    if (!qs.length) { el.innerHTML = '<div class="empty">Hələ sual yoxdur. Admin sual əlavə etməlidir.</div>'; return; }
    if (!cur) { el.innerHTML = '<div class="empty">Sual hazırlanır…</div>'; return; }
    const left = Math.max(0, Math.ceil((60000 - (nowMs() - cur.ts)) / 1000));
    el.innerHTML = `<div class="small muted">Sual · ${cur.win ? 'cavablandı' : left + ' san qalıb'}</div>
      <div style="font-size:19px;font-weight:700;line-height:1.4">${esc(cur.q)}</div>
      <div class="small muted" style="letter-spacing:3px">${'_ '.repeat(Math.min(cur.n || 0, 30))}</div>
      ${cur.win ? `<div style="color:var(--green);font-weight:700">🏆 ${esc(cur.win.nick)} düz cavab verdi: “${esc(cur.win.ans)}”</div>` : ''}`;
  };
  get(ref(db, 'quiz/questions')).then((s) => { qs = []; s.forEach((c) => { const v = c.val(); if (v?.q && v?.h) qs.push(v); }); draw(); if (!cur || nowMs() - cur.ts > 60000) advance(); }).catch(() => draw());
  watch(ref(db, 'quiz/current'), (s) => { cur = s.val(); draw(); });
  watch(query(ref(db, 'quiz/chat'), limitToLast(40)), (s) => {
    const el = document.getElementById('qch'); if (!el) return;
    const arr = []; s.forEach((c) => { arr.push(c.val()); });
    el.innerHTML = arr.map((m) => `<div><b style="color:${m.ok ? 'var(--green)' : 'var(--gold-t)'}">${esc(m.nick)}:</b> ${esc(m.text)}${m.ok ? ' ✅' : ''}</div>`).join('') || '<div class="muted">Hələ cavab yoxdur</div>';
    el.scrollTop = el.scrollHeight;
  });
  const t = setInterval(() => { draw(); if (cur && ((cur.win && nowMs() - cur.win.ts > 5000) || nowMs() - cur.ts > 60000)) advance(); }, 1000);
  pageSubs.push(() => clearInterval(t));
  quizCtl = {
    answer: async (f) => {
      const text = clean(f.t.value); if (!text) return; f.t.value = ''; f.t.focus();
      const c = cur; let ok = false;
      const hs = c && (Array.isArray(c.h) ? c.h : Object.values(c.h || {}));
      if (c && !c.win && hs.length) { const h = await ansHash(text); ok = hs.includes(h); }
      if (ok) {
        const tx = await runTransaction(ref(db, 'quiz/current/win'), (w) => (w ? undefined : { uid: me.uid, nick: me.nick, ans: text, ts: nowMs() })).catch(() => null);
        ok = !!tx?.committed;
        if (ok) claimWin(20, {}, 'quiz');
      }
      push(ref(db, 'quiz/chat'), { uid: me.uid, nick: me.nick, text, ok, ts: serverTimestamp() }).catch((e) => toast(errText(e)));
    },
  };
  pageSubs.push(() => { quizCtl = null; });
}
let quizCtl = null;

/* ---------- Səviyyə (XP), nişanlar, statistika ---------- */
const lvl = (xp) => Math.floor(Math.sqrt((xp || 0) / 5)) + 1;
const lvlXp = (L) => 5 * (L - 1) * (L - 1); // bu səviyyənin başlanğıcı
let xpPending = 0, xpTimer = null, xpLast = 0;
function addXp(n) {
  if (!me) return;
  xpPending += n;
  const flush = async () => {
    xpTimer = null;
    if (!me || !xpPending) return;
    if (Date.now() - xpLast < 3200) { xpTimer = setTimeout(flush, 3300 - (Date.now() - xpLast)); return; }
    const add = Math.min(xpPending, 25); xpPending -= add; xpLast = Date.now();
    const before = lvl(me.xp);
    try {
      await update(ref(db), { [`users/${me.uid}/xp`]: (me.xp || 0) + add, [`users/${me.uid}/lastXp`]: serverTimestamp() });
      const after = lvl((me.xp || 0) + add);
      if (after > before) toast(`⭐ Təbriklər! Səviyyə ${after}`);
    } catch (e) { xpPending += add; }
    if (xpPending) xpTimer = setTimeout(flush, 3300);
  };
  if (!xpTimer) xpTimer = setTimeout(flush, 50);
}
function bumpStat(k) { if (me) set(ref(db, `users/${me.uid}/stats/${k}`), (me.stats?.[k] || 0) + 1).catch(() => {}); }
const BADGES = [
  ['msg', 100, '💬', 'Söhbətcil'], ['duel', 10, '⚔️', 'Döyüşçü'], ['quiz', 10, '🧠', 'Bilici'],
  ['gift', 10, '🎁', 'Səxavətli'], ['song', 20, '🎧', 'Meyxana DJ'], ['spin', 7, '🎡', 'Bəxtəvər'],
];
function badgesOf(u) {
  const b = BADGES.filter(([k, n]) => (u?.stats?.[k] || 0) >= n).map(([, , ic, name]) => [ic, name]);
  const L = lvl(u?.xp);
  if (L >= 25) b.unshift(['👑', 'Əfsanə']); else if (L >= 10) b.unshift(['⭐', 'Təcrübəli']);
  return b;
}
const lvTag = (xp) => `<span class="tag lv">Lv ${lvl(xp)}</span>`;

/* ---------- Gündəlik tapşırıqlar ---------- */
const DAILY = [
  { k: 'msg', t: '5 mesaj yaz', n: 5, r: 50 },
  { k: 'win', t: '1 oyun qazan (duel və ya viktorina)', n: 1, r: 50 },
  { k: 'song', t: 'Meyxanada 1 mahnı əlavə et', n: 1, r: 30 },
  { k: 'gift', t: '1 hədiyyə göndər', n: 1, r: 30 },
];
const daily = () => (me?.daily?.d === dayKey() ? me.daily : { d: dayKey() });
function progress(k) {
  if (!me) return;
  const d = daily();
  if (d[k] >= (DAILY.find((x) => x.k === k)?.n || 99)) return;
  const p = `users/${me.uid}/daily`;
  const upd = me.daily?.d === dayKey() ? { [`${p}/${k}`]: (d[k] || 0) + 1 } : { [p]: { d: dayKey(), [k]: 1 } };
  update(ref(db), upd).catch(() => {});
}
async function claimReward(amount, extra = {}) {
  try { await update(ref(db), { [`users/${me.uid}/bal`]: (me.bal || 0) + amount, [`users/${me.uid}/lastWin`]: serverTimestamp(), ...extra }); toast(`+${amount} bal`); return true; }
  catch (e) { toast('Mükafatı 1 dəqiqədən sonra götür (dəqiqədə 1 mükafat)'); return false; }
}
async function claimDaily(k) {
  const t = DAILY.find((x) => x.k === k), d = daily();
  if (!t || (d[k] || 0) < t.n || d.done?.[k]) return;
  await claimReward(t.r, { [`users/${me.uid}/daily/done/${k}`]: true });
}
function dailyCard() {
  const d = daily();
  const L = lvl(me.xp), cur = (me.xp || 0) - lvlXp(L), need = lvlXp(L + 1) - lvlXp(L);
  return `<div class="card pad" style="display:flex;flex-direction:column;gap:10px">
    <div class="row"><b style="font-size:16px" class="grow">⭐ Səviyyə ${L}</b><span class="small muted">${me.xp || 0} XP · növbəti: ${lvlXp(L + 1)}</span></div>
    <div class="bar"><i style="width:${Math.min(100, (cur / need) * 100)}%"></i></div>
    <div class="row" style="margin-top:4px"><b class="grow">📋 Gündəlik tapşırıqlar</b><a href="#wheel" class="btn gl sm">🎡 Bəxt çarxı${me.lastSpin === dayKey() ? '' : ' <span class="unread" style="margin-left:4px">1</span>'}</a></div>
    ${DAILY.map((t) => { const v = Math.min(d[t.k] || 0, t.n), ok = v >= t.n, done = d.done?.[t.k];
      return `<div class="row small" style="gap:10px"><span style="width:18px">${done ? '✅' : ok ? '🎁' : '⬜'}</span><span class="grow">${t.t} <span class="muted">(${v}/${t.n})</span></span>
        ${done ? '<span class="muted">alındı</span>' : ok ? `<button class="btn gold sm" data-act="dclaim" data-k="${t.k}">+${t.r} bal</button>` : `<span class="muted">+${t.r}</span>`}</div>`; }).join('')}
  </div>`;
}

/* ---------- Bəxt çarxı ---------- */
const WHEEL = [{ t: '+10 bal', v: 10 }, { t: 'Boş', v: 0 }, { t: '+30 bal', v: 30 }, { t: '+20 XP', xp: 20 }, { t: '+20 bal', v: 20 }, { t: 'Boş', v: 0 }, { t: '+50 bal', v: 50 }, { t: '+15 XP', xp: 15 }];
const WHEEL_W = [16, 14, 12, 12, 14, 14, 6, 12]; // ehtimal çəkiləri
function wheel() {
  setWhere('Bəxt çarxı');
  const n = WHEEL.length, seg = 360 / n;
  const cols = ['#2a2414', '#17122a', '#14233a', '#2e1522'];
  const grad = WHEEL.map((_, i) => `${cols[i % cols.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  const used = me.lastSpin === dayKey();
  $app.innerHTML = top('') + strip('🎡 Bəxt çarxı', 'gündə 1 dəfə pulsuz') + `<div class="page" style="align-items:center">
    <div style="position:relative;width:300px;height:300px;margin:10px auto">
      <div style="position:absolute;left:50%;top:-6px;transform:translateX(-50%);z-index:2;width:0;height:0;border-left:14px solid transparent;border-right:14px solid transparent;border-top:24px solid var(--gold)"></div>
      <div id="wh" style="width:300px;height:300px;border-radius:50%;border:6px solid var(--gold);background:conic-gradient(${grad});position:relative;transition:transform 4.5s cubic-bezier(.12,.7,.15,1)">
        ${WHEEL.map((w, i) => `<div style="position:absolute;left:50%;top:50%;transform:rotate(${i * seg + seg / 2}deg) translateY(-110px) rotate(90deg);transform-origin:0 0;font-weight:800;font-size:13px;color:${w.v || w.xp ? '#ecd294' : '#8b94a7'};white-space:nowrap;margin-left:-26px">${w.t}</div>`).join('')}
        <div style="position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:var(--gold);display:flex;align-items:center;justify-content:center;font-size:26px">🍵</div>
      </div></div>
    <div class="card pad" id="wres" style="text-align:center;width:100%">${used ? 'Bu gün artıq fırlatmısan. Sabah yenə gəl!' : 'Fırlat və bəxtini yoxla!'}</div>
    <button class="btn gold full" data-act="wspin" ${used ? 'disabled' : ''}>Fırlat</button>
  </div>`;
}
let wheelBusy = false;
async function wheelSpin() {
  if (wheelBusy || me.lastSpin === dayKey()) return;
  wheelBusy = true;
  const total = WHEEL_W.reduce((a, b) => a + b, 0); let r = Math.random() * total, i = 0;
  while (r >= WHEEL_W[i]) { r -= WHEEL_W[i]; i++; }
  const seg = 360 / WHEEL.length, target = 360 * 6 + (360 - (i * seg + seg / 2));
  try { await set(ref(db, `users/${me.uid}/lastSpin`), dayKey()); } catch (e) { wheelBusy = false; return toast(errText(e)); }
  bumpStat('spin');
  const wh = document.getElementById('wh'); if (wh) wh.style.transform = `rotate(${target}deg)`;
  setTimeout(async () => {
    wheelBusy = false;
    const w = WHEEL[i], res = document.getElementById('wres');
    if (w.v) { const ok = await claimReward(w.v); if (res) res.innerHTML = ok ? `🎉 <b>${w.t}</b> qazandın!` : `🎉 ${w.t}! (1 dəqiqə sonra yenidən cəhd et)`; }
    else if (w.xp) { addXp(w.xp); if (res) res.innerHTML = `⭐ <b>${w.t}</b> qazandın!`; }
    else if (res) res.textContent = 'Bu dəfə boş düşdü 😅 Sabah yenə cəhd et!';
  }, 4700);
}

/* ---------- Profilimə kim baxıb ---------- */
function recordVisit(uid) {
  if (!me || uid === me.uid) return;
  set(ref(db, `visits/${uid}/${me.uid}`), { nick: me.nick, sex: me.sex || 'K', ts: serverTimestamp() }).catch(() => {});
}
function visitsCard(list) {
  if (!list.length) return '<div class="card pad small muted">Hələ profilinə baxan olmayıb.</div>';
  return `<div class="card" style="overflow:hidden"><div class="ttl">👣 Profilimə baxanlar <span>${list.length}</span></div>
    ${list.slice(0, 20).map((v) => `<a class="person" href="#profile/${v.uid}" style="color:var(--text)">${avatar({ nick: v.nick })}<span class="grow nick" style="color:${v.sex === 'Q' ? 'var(--q)' : 'var(--k)'}">${esc(v.nick)}</span><span class="small muted">${tm(v.ts)}</span></a>`).join('')}</div>`;
}

/* ---------- Tanışlıq (kartlar) ---------- */
let meetTab = 'cards', meetSex = null;
function meet() {
  setWhere('Tanışlıq');
  if (!meetSex) meetSex = me.sex === 'Q' ? 'K' : 'Q';
  $app.innerHTML = top('') + strip('💞 Tanışlıq') + `<div class="page">
    <div class="tabs"><button data-act="mtab" data-v="cards" class="${meetTab === 'cards' ? 'on' : ''}">Kartlar</button><button data-act="mtab" data-v="match" class="${meetTab === 'match' ? 'on' : ''}">Uyğunluqlar (<span id="mmc">0</span>)</button></div>
    <div id="mbody"><div class="empty">Yüklənir…</div></div></div>`;
  let users = [], mine = {}, matches = {}, onl = {}, idx = 0;
  const queue = () => users.filter((u) => u.uid !== me.uid && !u.banned && !(u.uid in mine) && (meetSex === 'all' || (meetSex === 'Q' ? u.sex === 'Q' : u.sex !== 'Q')))
    .sort((a, b) => (onl[b.uid] ? 1 : 0) - (onl[a.uid] ? 1 : 0) || (b.xp || 0) - (a.xp || 0));
  const draw = () => {
    const el = document.getElementById('mbody'); if (!el) return;
    document.getElementById('mmc').textContent = Object.keys(matches).length;
    if (meetTab === 'match') {
      const ids = Object.keys(matches).sort((a, b) => (matches[b] || 0) - (matches[a] || 0));
      el.innerHTML = `<div class="card" style="overflow:hidden">${ids.map((id) => { const u = users.find((x) => x.uid === id) || { nick: '?' };
        return `<div class="person">${avatar(u, '', !!onl[id])}<div class="grow">${nickHtml(u, id)}<div class="small muted">${esc(u.age || '')} yaş · uyğunluq ${tm(matches[id])}</div></div><a class="btn gold sm" href="#chat/${id}">Yaz</a></div>`; }).join('') || '<div class="empty">Hələ uyğunluq yoxdur. Kartlarda ❤️ bas!</div>'}</div>`;
      return;
    }
    const q = queue(), u = q[0];
    el.innerHTML = `<div class="tabs" style="margin-bottom:10px">${[['Q', 'Qadınlar'], ['K', 'Kişilər'], ['all', 'Hamısı']].map(([k, l]) => `<button data-act="msex" data-v="${k}" class="${meetSex === k ? 'on' : ''}" style="height:38px;font-size:13px">${l}</button>`).join('')}</div>` +
      (!u ? '<div class="card empty">Hələlik başqa kart yoxdur. Sonra yenə bax!</div>' : `
      <div class="card meetcard" id="mcard">
        <div class="mc-top" style="background:${avColor(u.nick)}"><span>${esc([...u.nick][0])}</span>${onl[u.uid] ? '<i class="mc-on">● online</i>' : ''}</div>
        <div class="pad" style="display:flex;flex-direction:column;gap:6px">
          <div style="font-size:22px">${nickHtml(u, u.uid, false)}</div>
          <div class="muted">${u.sex === 'Q' ? 'Qadın' : 'Kişi'}, ${esc(u.age)} yaş</div>
          ${u.status ? `<div style="font-size:15px">“${esc(u.status)}”</div>` : ''}
          <div class="row" style="gap:6px;flex-wrap:wrap">${badgesOf(u).map(([ic, n]) => `<span class="tag gold" style="margin:0">${ic} ${n}</span>`).join('')}</div>
        </div></div>
      <div class="row" style="justify-content:center;gap:28px;margin-top:12px">
        <button class="mbtn" data-act="mpass" data-uid="${u.uid}" aria-label="Keç">✕</button>
        <a class="mbtn" href="#profile/${u.uid}" aria-label="Profil" style="font-size:22px">👤</a>
        <button class="mbtn like" data-act="mlike" data-uid="${u.uid}" data-nick="${esc(u.nick)}" aria-label="Bəyən">❤</button>
      </div><div class="note" style="margin-top:8px">Sağa sürüşdür: bəyən · sola: keç. İkiniz də bəyənsəniz, yazışa bilərsiniz.</div>`);
    const card = document.getElementById('mcard'); if (!card) return;
    let sx = null, dx = 0;
    card.addEventListener('pointerdown', (e) => { sx = e.clientX; dx = 0; card.setPointerCapture(e.pointerId); card.style.transition = 'none'; });
    card.addEventListener('pointermove', (e) => { if (sx === null) return; dx = e.clientX - sx; card.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`; });
    card.addEventListener('pointerup', () => { card.style.transition = ''; if (dx > 100) meetCtl.like(u.uid, u.nick); else if (dx < -100) meetCtl.pass(u.uid); else card.style.transform = ''; sx = null; });
  };
  meetCtl = {
    tab: (v) => { meetTab = v; draw(); }, sex: (v) => { meetSex = v; draw(); },
    pass: async (uid) => { mine[uid] = false; draw(); set(ref(db, `likes/${me.uid}/${uid}`), false).catch(() => {}); },
    like: async (uid, nick) => {
      mine[uid] = true; draw();
      try {
        await set(ref(db, `likes/${me.uid}/${uid}`), true);
        const back = await get(ref(db, `likes/${uid}/${me.uid}`));
        if (back.val() === true) {
          await update(ref(db), { [`matches/${me.uid}/${uid}`]: serverTimestamp(), [`matches/${uid}/${me.uid}`]: serverTimestamp() });
          toast(`💞 ${nick} ilə uyğunluq! İndi yaza bilərsiniz.`);
          const cid = [me.uid, uid].sort().join('_');
          push(ref(db, `dm/${cid}/msgs`), { from: me.uid, text: '💞 Tanışlıqda bir-birimizi bəyəndik!', ts: serverTimestamp() }).catch(() => {});
          update(ref(db), { [`inbox/${uid}/${me.uid}/nick`]: me.nick, [`inbox/${uid}/${me.uid}/last`]: '💞 Uyğunluq!', [`inbox/${uid}/${me.uid}/ts`]: serverTimestamp(), [`inbox/${uid}/${me.uid}/unread`]: increment(1) }).catch(() => {});
        } else toast('❤️ Bəyəndin');
        addXp(1);
      } catch (e) { toast(errText(e)); }
    },
  };
  pageSubs.push(() => { meetCtl = null; });
  get(ref(db, 'users')).then((s) => { users = []; s.forEach((c) => { users.push({ uid: c.key, ...c.val() }); }); draw(); });
  get(ref(db, 'likes/' + me.uid)).then((s) => { mine = s.val() || {}; draw(); }).catch(() => {});
  watch(ref(db, 'matches/' + me.uid), (s) => { matches = s.val() || {}; draw(); });
  watch(ref(db, 'online'), (s) => { onl = s.val() || {}; });
}
let meetCtl = null;

/* ---------- Şəxsi yazışma (səsli mesaj, reaksiya, cavab, yazır…, oxundu) ---------- */
const REACTS = ['❤️', '😂', '👍', '😮', '😢', '🔥'];
async function chat(other) {
  if (!other || other === me.uid) return home();
  setWhere('Mesajlar');
  const os = await get(ref(db, 'users/' + other));
  if (!os.exists()) { toast('İstifadəçi tapılmadı'); return msgs(); }
  const o = os.val();
  const cid = [me.uid, other].sort().join('_');
  let list = [], seenOther = 0, typingOther = 0, sel = null, replyTo = null, rec = null;
  $app.innerHTML = top('msgs') + `
  <div class="thread">
    <div class="head"><a href="#msgs" class="btn ghost sm" aria-label="Geri" style="width:40px;padding:0">‹</a>${avatar(o)}
      <div class="grow">${nickHtml(o, other)}<div class="small" id="ost" style="color:var(--dim)">…</div></div>
      <button class="btn ghost sm" data-act="report" data-uid="${other}" data-nick="${esc(o.nick)}">Şikayət</button></div>
    <div class="body" id="tb"><div class="empty">Yüklənir…</div></div>
    <div id="rbarq"></div>
    ${me.muted ? '<div class="composer"><span class="muted small">Sən susdurulmusan, mesaj yaza bilməzsən.</span></div>' : `
    <form class="composer" data-form="dm" data-other="${other}" data-cid="${cid}" data-onick="${esc(o.nick)}">
      <button type="button" class="btn ghost" data-act="rec" data-keep aria-label="Səsli mesaj" id="recb" style="width:44px;padding:0;font-size:18px">🎤</button>
      <label class="grow"><span class="hide">Mesaj</span><input class="inp" name="t" placeholder="Mesaj yaz…" maxlength="500" autocomplete="off" id="dmi"></label>
      <button class="btn gold" data-keep>Göndər</button></form>`}
  </div>`;
  const status = () => {
    const el = document.getElementById('ost'); if (!el) return;
    if (nowMs() - typingOther < 4000) { el.textContent = 'yazır…'; el.style.color = 'var(--gold-t)'; return; }
    el.textContent = el.dataset.on === '1' ? 'online' : 'offline'; el.style.color = el.dataset.on === '1' ? 'var(--green)' : 'var(--dim)';
  };
  const drawQuote = () => {
    const el = document.getElementById('rbarq'); if (!el) return;
    el.innerHTML = replyTo ? `<div class="replybar"><div class="grow"><b>${replyTo.from === me.uid ? 'Özünə' : esc(o.nick)}</b> mesajına cavab<div class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(replyTo.text)}</div></div><button class="btn ghost sm" data-act="replyx" aria-label="Ləğv">✕</button></div>` : '';
  };
  const draw = () => {
    const tb = document.getElementById('tb'); if (!tb) return;
    const atBottom = tb.scrollHeight - tb.scrollTop - tb.clientHeight < 80;
    const lastMine = [...list].reverse().find((m) => m.from === me.uid);
    tb.innerHTML = list.length ? list.map((m) => {
      const mine = m.from === me.uid;
      const rx = Object.values(m.r || {}); const rc = {}; rx.forEach((e) => { rc[e] = (rc[e] || 0) + 1; });
      return `<div class="bwrap ${mine ? 'me' : 'them'}"><div class="bub ${mine ? 'me' : 'them'}" data-act="msgtap" data-id="${m.id}">`
        + (m.re ? `<div class="quote">${esc(m.re.text)}</div>` : '')
        + (m.voice && /^data:audio\//.test(m.voice) ? `<audio controls preload="none" src="${esc(m.voice)}" style="max-width:220px;height:36px"></audio>` : `<span class="tx">${esc(m.text)}</span>`)
        + `<div class="t">${tm(m.ts)}${mine && m === lastMine ? (seenOther >= (m.ts || 0) ? ' <b style="color:#3b6ea5">✓✓</b>' : ' ✓') : ''}</div></div>`
        + (Object.keys(rc).length ? `<div class="rx">${Object.entries(rc).map(([e, n]) => `${e}${n > 1 ? n : ''}`).join(' ')}</div>` : '')
        + (sel === m.id ? `<div class="mbar">${REACTS.map((e) => `<button data-act="mreact" data-id="${m.id}" data-e="${e}">${e}</button>`).join('')}<button data-act="mreply" data-id="${m.id}" style="font-size:13px;font-weight:700">↩ Cavab</button></div>` : '')
        + '</div>'; }).join('') : '<div class="empty">İlk mesajı sən yaz</div>';
    if (atBottom || !draw.done) tb.scrollTop = tb.scrollHeight;
    draw.done = true;
  };
  watch(ref(db, 'online/' + other), (s) => { const el = document.getElementById('ost'); if (el) { el.dataset.on = s.exists() ? '1' : '0'; status(); } });
  watch(ref(db, `dm/${cid}/typing/${other}`), (s) => { typingOther = s.val() || 0; status(); });
  watch(ref(db, `dm/${cid}/seen/${other}`), (s) => { seenOther = s.val() || 0; draw(); });
  const t = setInterval(status, 1500); pageSubs.push(() => clearInterval(t));
  let seenT = 0;
  watch(query(ref(db, `dm/${cid}/msgs`), limitToLast(100)), (s) => {
    list = []; s.forEach((c) => { list.push({ id: c.key, ...c.val() }); });
    draw();
    update(ref(db, `inbox/${me.uid}/${other}`), { unread: 0 }).catch(() => {});
    if (Date.now() - seenT > 1500) { seenT = Date.now(); set(ref(db, `dm/${cid}/seen/${me.uid}`), serverTimestamp()).catch(() => {}); }
  });
  let typT = 0;
  document.getElementById('dmi')?.addEventListener('input', () => { if (Date.now() - typT > 2500) { typT = Date.now(); set(ref(db, `dm/${cid}/typing/${me.uid}`), serverTimestamp()).catch(() => {}); } });
  chatCtl = {
    cid, other,
    tap: (id) => { sel = sel === id ? null : id; draw(); },
    react: (id, e) => { const m = list.find((x) => x.id === id); const cur = m?.r?.[me.uid]; sel = null; set(ref(db, `dm/${cid}/msgs/${id}/r/${me.uid}`), cur === e ? null : e).catch((x) => toast(errText(x))); },
    reply: (id) => { const m = list.find((x) => x.id === id); if (!m) return; replyTo = { id, from: m.from, text: (m.voice ? '🎤 Səsli mesaj' : m.text).slice(0, 80) }; sel = null; draw(); drawQuote(); document.getElementById('dmi')?.focus(); },
    replyClear: () => { replyTo = null; drawQuote(); },
    takeReply: () => { const r = replyTo; replyTo = null; drawQuote(); return r; },
    rec: async () => {
      const btn = document.getElementById('recb');
      if (rec) { rec.stop(); return; }
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return toast('Bu cihaz səs yazmağı dəstəkləmir');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((x) => MediaRecorder.isTypeSupported?.(x)) || '';
        const mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
        const chunks = []; const started = Date.now();
        mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        mr.onstop = () => {
          stream.getTracks().forEach((x) => x.stop()); clearInterval(tick); rec = null;
          if (btn) { btn.textContent = '🎤'; btn.classList.remove('recon'); }
          if (Date.now() - started < 800) return toast('Çox qısa oldu');
          const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
          const fr = new FileReader();
          fr.onload = () => sendVoice(cid, other, o.nick, fr.result, Math.round((Date.now() - started) / 1000));
          fr.readAsDataURL(blob);
        };
        mr.start(); rec = mr;
        const tick = setInterval(() => { const sec = Math.round((Date.now() - started) / 1000); if (btn) btn.textContent = `⏹ ${sec}`; if (sec >= 30) mr.stop(); }, 500);
        if (btn) { btn.classList.add('recon'); btn.textContent = '⏹ 0'; }
        toast('Yazılır… dayandırmaq üçün yenə bas (maks. 30 san)');
      } catch (e) { toast('Mikrofona icazə verilmədi'); }
    },
  };
  pageSubs.push(() => { if (rec) try { rec.stop(); } catch (e) {} chatCtl = null; });
}
let chatCtl = null;
async function dmInbox(other, onick, last) {
  try {
    await update(ref(db), {
      [`inbox/${me.uid}/${other}/nick`]: onick, [`inbox/${me.uid}/${other}/last`]: 'Sən: ' + last, [`inbox/${me.uid}/${other}/ts`]: serverTimestamp(), [`inbox/${me.uid}/${other}/unread`]: 0,
      [`inbox/${other}/${me.uid}/nick`]: me.nick, [`inbox/${other}/${me.uid}/last`]: last, [`inbox/${other}/${me.uid}/ts`]: serverTimestamp(), [`inbox/${other}/${me.uid}/unread`]: increment(1),
    });
  } catch (e) { console.warn('inbox', e); }
}
async function sendDm(f) {
  if (f.dataset.busy) return;
  const raw = f.t.value, text = clean(raw); if (!text) return;
  const other = f.dataset.other, cid = f.dataset.cid;
  f.dataset.busy = '1'; f.t.value = ''; f.t.focus();
  const re = chatCtl?.takeReply() || null;
  try {
    await push(ref(db, `dm/${cid}/msgs`), { from: me.uid, text, ts: serverTimestamp(), ...(re ? { re } : {}) });
  } catch (e) { f.t.value = raw; delete f.dataset.busy; toast(/permission|İcazə/i.test(errText(e)) ? 'Mesaj getmədi (bu istifadəçi səni iqnor edib ola bilər)' : 'Mesaj getmədi: ' + errText(e)); return; }
  delete f.dataset.busy;
  set(ref(db, `dm/${cid}/typing/${me.uid}`), null).catch(() => {});
  dmInbox(other, f.dataset.onick, text);
  addXp(2); bumpStat('msg'); progress('msg');
}
async function sendVoice(cid, other, onick, dataUrl, sec) {
  if (!dataUrl || dataUrl.length > 480000) return toast('Səsli mesaj çox böyükdür (maks. 30 san)');
  try {
    await push(ref(db, `dm/${cid}/msgs`), { from: me.uid, text: `🎤 Səsli mesaj (${sec} san)`, voice: dataUrl, ts: serverTimestamp() });
    dmInbox(other, onick, '🎤 Səsli mesaj'); addXp(2); bumpStat('msg'); progress('msg');
  } catch (e) { toast('Səsli mesaj getmədi: ' + errText(e)); }
}

/* ---------- Meyxana: səsli söhbət (WebRTC) ---------- */
function voiceRoom(rid, onState = () => {}) {
  const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
  let stream = null, pcs = {}, pend = {}, joined = false, muted = false, peers = {}, offs = [];
  const draw = () => {
    const el = document.getElementById('vbox'); if (!el) return;
    const ids = Object.keys(peers);
    el.innerHTML = `<div class="row" style="flex-wrap:wrap;gap:10px;padding:12px 14px">${ids.length ? ids.map((id) => { const p = peers[id], st = pcs[id]?.connectionState;
      return `<div style="text-align:center;width:64px">${avatar({ nick: p.nick }, id === me.uid ? 'goldr' : '')}<div class="small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.nick)}</div><div class="small" style="color:var(--v-dim)">${p.muted ? '🔇' : '🎙'}${id !== me.uid && joined ? (st === 'connected' ? '' : ' …') : ''}</div></div>`; }).join('') : '<span class="small" style="color:var(--v-dim)">Hələ heç kim danışmır</span>'}</div>
      <div class="row" style="padding:0 14px 12px;gap:8px">${joined
        ? `<button class="btn ${muted ? 'gold' : 'ghost'} sm" data-act="vmute">${muted ? '🔇 Səsi aç' : '🎙 Səsimi bağla'}</button><button class="btn red sm" data-act="vleave">Çıx</button>`
        : `<button class="btn vio sm" data-act="vjoin">🎤 Səsli söhbətə qoşul</button><span class="small" style="color:var(--v-dim)">maks. 6 nəfər</span>`}</div>`;
  };
  const send = (to, type, data) => push(ref(db, `voice/${rid}/sig/${to}`), { from: me.uid, type, data: JSON.parse(JSON.stringify(data)), ts: serverTimestamp() }).catch(() => {});
  const drop = (id) => { try { pcs[id]?.close(); } catch (e) {} delete pcs[id]; document.getElementById('va_' + id)?.remove(); };
  const pcFor = (id) => {
    if (pcs[id]) return pcs[id];
    const pc = new RTCPeerConnection(ICE);
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    pc.onicecandidate = (e) => { if (e.candidate) send(id, 'ice', e.candidate.toJSON()); };
    pc.ontrack = (e) => {
      let a = document.getElementById('va_' + id);
      if (!a) { a = document.createElement('audio'); a.id = 'va_' + id; a.autoplay = true; a.setAttribute('playsinline', ''); document.getElementById('vaud')?.appendChild(a); }
      a.srcObject = e.streams[0]; a.play().catch(() => {});
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') drop(id); draw(); };
    pcs[id] = pc; return pc;
  };
  const flush = (id) => { (pend[id] || []).forEach((c) => pcs[id]?.addIceCandidate(c).catch(() => {})); pend[id] = []; };
  const onSig = async (m) => {
    if (!joined || !m || m.from === me.uid) return;
    try {
      const pc = pcFor(m.from);
      if (m.type === 'offer') { await pc.setRemoteDescription(m.data); const a = await pc.createAnswer(); await pc.setLocalDescription(a); send(m.from, 'answer', { type: a.type, sdp: a.sdp }); flush(m.from); }
      else if (m.type === 'answer') { await pc.setRemoteDescription(m.data); flush(m.from); }
      else if (m.type === 'ice') { if (pc.remoteDescription) pc.addIceCandidate(m.data).catch(() => {}); else (pend[m.from] ||= []).push(m.data); }
    } catch (e) { console.warn('voice', e); }
  };
  const leave = async () => {
    joined = false;
    offs.forEach((f) => f()); offs = [];
    Object.keys(pcs).forEach(drop);
    stream?.getTracks().forEach((t) => t.stop()); stream = null;
    await remove(ref(db, `voice/${rid}/peers/${me.uid}`)).catch(() => {});
    remove(ref(db, `voice/${rid}/sig/${me.uid}`)).catch(() => {});
    onState(false); draw();
  };
  const ctl = {
    join: async () => {
      if (Object.keys(peers).length >= 6) return toast('Səsli söhbət doludur (6 nəfər)');
      if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') return toast('Bu cihaz səsli söhbəti dəstəkləmir');
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch (e) { return toast('Mikrofona icazə verilmədi'); }
      joined = true; muted = false;
      await remove(ref(db, `voice/${rid}/sig/${me.uid}`)).catch(() => {});
      const pRef = ref(db, `voice/${rid}/peers/${me.uid}`);
      onDisconnect(pRef).remove(); onDisconnect(ref(db, `voice/${rid}/sig/${me.uid}`)).remove();
      offs.push(onChildAdded(ref(db, `voice/${rid}/sig/${me.uid}`), (s) => { onSig(s.val()); remove(s.ref).catch(() => {}); }));
      const existing = (await get(ref(db, `voice/${rid}/peers`))).val() || {};
      await set(pRef, { nick: me.nick, muted: false, ts: serverTimestamp() });
      for (const id of Object.keys(existing)) if (id !== me.uid) {
        const pc = pcFor(id); const of = await pc.createOffer(); await pc.setLocalDescription(of); send(id, 'offer', { type: of.type, sdp: of.sdp });
      }
      onState(true); toast('Səsli söhbətə qoşuldun 🎙 Musiqinin səsi azaldıldı'); draw();
    },
    leave,
    mute: () => { muted = !muted; stream?.getAudioTracks().forEach((t) => { t.enabled = !muted; }); set(ref(db, `voice/${rid}/peers/${me.uid}/muted`), muted).catch(() => {}); draw(); },
  };
  watch(ref(db, `voice/${rid}/peers`), (s) => { peers = s.val() || {}; Object.keys(pcs).forEach((id) => { if (!peers[id]) drop(id); }); draw(); });
  pageSubs.push(() => { if (joined) leave(); });
  draw();
  return ctl;
}

/* ---------- Meyxana: səs, reaksiya, tarixçə, sevimlilər ---------- */
function roomExtras(rid, getNow, getMembers, advance, addSong) {
  let votes = {}, favs = {}, seen = {}; const t0 = Date.now();
  const drawBar = () => {
    const now = getNow(), v = (now && votes[now.vid]) || {};
    const up = Object.values(v).filter((x) => x === 'up').length, sk = Object.values(v).filter((x) => x === 'skip').length;
    const need = Math.max(2, Math.ceil(Object.keys(getMembers()).length / 2));
    const el = document.getElementById('rbar'); if (!el) return;
    el.innerHTML = now ? `<button class="chip ${v[me.uid] === 'up' ? 'on' : ''}" data-act="rvote" data-v="up">👍 ${up}</button>
      <button class="chip ${v[me.uid] === 'skip' ? 'on' : ''}" data-act="rvote" data-v="skip">⏭ ${sk}/${need}</button>
      <button class="chip ${favs[now.vid] ? 'on' : ''}" data-act="rfav">${favs[now.vid] ? '❤️' : '🤍'}</button>
      <span class="grow"></span>${['🔥', '😂', '❤️', '👏', '💃'].map((e) => `<button class="chip" data-act="rreact" data-e="${e}">${e}</button>`).join('')}` : '';
    if (now && sk >= need && Object.keys(getMembers()).length >= 2) advance(now.vid);
  };
  watch(ref(db, `roomlive/${rid}/votes`), (s) => { votes = s.val() || {}; drawBar(); });
  watch(ref(db, `roomlive/${rid}/react`), (s) => {
    const all = s.val() || {};
    for (const [uid, r] of Object.entries(all)) {
      if (!r?.ts || r.ts < t0 - 2000 || seen[uid] === r.ts) continue;
      seen[uid] = r.ts;
      const box = document.getElementById('rfl'); if (!box) continue;
      const el = document.createElement('div'); el.className = 'fly'; el.textContent = r.e; el.style.left = (10 + Math.random() * 75) + '%';
      box.appendChild(el); setTimeout(() => el.remove(), 2600);
    }
  });
  watch(query(ref(db, `roomhist/${rid}`), limitToLast(15)), (s) => {
    const arr = []; s.forEach((c) => { arr.push(c.val()); }); arr.reverse();
    const el = document.getElementById('rhist'); if (!el) return;
    el.innerHTML = arr.length ? arr.map((h) => `<div class="vrow" style="font-size:14px;gap:10px"><span class="grow" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(h.title)}</span><span class="small" style="color:var(--v-dim)">${esc(h.by)}</span><button class="chip" data-act="readd" data-vid="${esc(h.vid)}" data-title="${esc(h.title)}" aria-label="Yenidən əlavə et">+</button></div>`).join('') : '<div class="empty" style="color:var(--v-dim)">Hələ heç nə çalınmayıb</div>';
  });
  watch(ref(db, `favs/${me.uid}`), (s) => {
    favs = s.val() || {}; drawBar();
    const el = document.getElementById('rfavs'); if (!el) return;
    const arr = Object.entries(favs).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
    el.innerHTML = arr.length ? arr.map(([vid, f]) => `<div class="vrow" style="font-size:14px;gap:10px"><span class="grow" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">❤️ ${esc(f.title)}</span><button class="chip" data-act="readd" data-vid="${esc(vid)}" data-title="${esc(f.title)}" aria-label="Növbəyə əlavə et">+</button></div>`).join('') : '<div class="empty" style="color:var(--v-dim)">Bəyəndiyin mahnılarda 🤍 bas, burada qalsın</div>';
  });
  return {
    drawBar,
    vote: (v) => { const now = getNow(); if (!now) return; const cur = votes[now.vid]?.[me.uid]; set(ref(db, `roomlive/${rid}/votes/${now.vid}/${me.uid}`), cur === v ? null : v).catch(() => {}); },
    fav: () => { const now = getNow(); if (!now) return; const was = !!favs[now.vid]; set(ref(db, `favs/${me.uid}/${now.vid}`), was ? null : { title: now.title, ts: serverTimestamp() }).then(() => toast(was ? 'Sevimlilərdən çıxarıldı' : '❤️ Sevimlilərə əlavə olundu')).catch(() => {}); },
    react: (e) => { set(ref(db, `roomlive/${rid}/react/${me.uid}`), { e, ts: serverTimestamp() }).catch(() => {}); },
    readd: (vid, title) => addSong({ vid, title }),
  };
}

/* ---------- Top 10 & axtarış ---------- */
async function topPage() {
  setWhere('Top 10');
  $app.innerHTML = top('') + strip('Top 10', 'ən çox bal') + '<div class="page"><div class="card" id="tl" style="overflow:hidden"><div class="empty">Yüklənir…</div></div></div>';
  const s = await get(query(ref(db, 'users'), orderByChild('bal'), limitToLast(10)));
  const arr = []; s.forEach((c) => { arr.push({ uid: c.key, ...c.val() }); }); arr.reverse();
  document.getElementById('tl').innerHTML = arr.map((u, i) => `<div class="person"><b style="width:22px;color:var(--gold)">${i + 1}</b>${avatar(u)}<div class="grow">${nickHtml(u, u.uid)}</div><b>${fmtBal(u.bal)}</b></div>`).join('') || '<div class="empty">Boşdur</div>';
}
function search() {
  setWhere('Nick axtar');
  $app.innerHTML = top('') + strip('Nick axtar') + `<form class="page" data-form="nick"><label><span class="hide">Nick</span><input class="inp" name="n" placeholder="Dəqiq nick yaz…" autocomplete="off"></label><button class="btn gold">Axtar</button><div class="err" id="serr"></div></form>`;
}

/* ---------- Mağaza ---------- */
const ITEMS = {
  color: ['Rəngli nick', 'Nickin seçdiyin rəngdə görünür'],
  gold: ['Gold User', 'Qızılı nişan və avatar çərçivəsi'],
  room: ['Şəxsi Meyxana otağı', 'Siyahıda görünməyən, linklə girilən otaq'],
};
const COLORS = ['#ff8fb1', '#7fb2ff', '#e3c27a', '#4fd1a1', '#c4b2ff', '#ff9f6b', '#5fd0e0', '#f06b9a'];
let shopCur = 'bal';
function shopPage() {
  setWhere('Mağaza');
  const draw = () => {
    const keys = Object.keys(ITEMS).filter((k) => shop[k]);
    $app.innerHTML = top('') + strip('Mağaza') + `
    <div class="page">
      <div class="card pad row"><div class="grow row" style="gap:18px"><div><div class="small muted">AZN</div><b style="font-size:20px">${azn(me.azn)}</b></div><div><div class="small muted">Bal</div><b style="font-size:20px">${fmtBal(me.bal)}</b></div></div></div>
      <div class="tabs"><button data-act="cur" data-v="azn" class="${shopCur === 'azn' ? 'on' : ''}">AZN ilə</button><button data-act="cur" data-v="bal" class="${shopCur === 'bal' ? 'on' : ''}">Bal ilə</button></div>
      <div class="card" style="overflow:hidden">${keys.length ? keys.map((k) => {
        const price = shop[k][shopCur]; const has = me.perks?.[k];
        const pTxt = price == null ? '—' : shopCur === 'azn' ? azn(price) + ' AZN' : fmtBal(price) + ' Bal';
        const canBuy = price != null && (me[shopCur] || 0) >= price;
        return `<div style="border-bottom:1px solid #1f2533"><div class="person" style="border:0">
          <div class="grow"><b>${ITEMS[k][0]}</b>${has && k !== 'color' ? ' <span class="tag gold">var</span>' : ''}<div class="small muted">${ITEMS[k][1]}</div></div>
          <b style="color:var(--gold-t);font-size:14px">${pTxt}</b>
          ${k === 'color' ? '' : `<button class="btn gl sm" data-act="buy" data-item="${k}" ${!canBuy || (has && k !== 'color') ? 'disabled' : ''}>Al</button>`}</div>
          ${k === 'color' && price != null ? `<div class="swatches">${COLORS.map((c) => `<button aria-label="Bu rəngi al" data-act="buy" data-item="color" data-color="${c}" style="background:${c}" ${canBuy ? '' : 'disabled'}></button>`).join('')}</div>` : ''}
        </div>`;
      }).join('') : '<div class="empty">Mağaza hələ hazırlanmayıb</div>'}</div>
      <div class="note">Balans artırmaq üçün adminə yaz. Mağazada yalnız görünüş satılır.</div>
    </div>`;
  };
  draw(); live.any = draw;
}
async function buy(item, color) {
  const price = shop[item]?.[shopCur];
  if (price == null) return;
  if ((me[shopCur] || 0) < price) return toast('Balans çatmır');
  if (!confirm(`${ITEMS[item][0]} alınsın? Qiymət: ${shopCur === 'azn' ? azn(price) + ' AZN' : fmtBal(price) + ' Bal'}`)) return;
  try {
    await update(ref(db), { [`users/${me.uid}/${shopCur}`]: me[shopCur] - price, [`users/${me.uid}/perks/${item}`]: item === 'color' ? color : true });
    if (item === 'color' || item === 'gold') update(ref(db, 'online/' + me.uid), item === 'color' ? { color } : { gold: true }).catch(() => {});
    toast('Alındı!');
  } catch (e) { toast(errText(e)); }
}

/* ---------- Meyxana: otaqlar ---------- */
const THEMES = {
  gece: { n: 'Gecə', ic: '🌙', c: '#3b2a7a' }, klassika: { n: 'Klassika', ic: '🎻', c: '#6b4a1f' }, toy: { n: 'Toy', ic: '💃', c: '#7a2a4a' },
  rep: { n: 'Rep', ic: '🎤', c: '#333344' }, pop: { n: 'Pop', ic: '⭐', c: '#2a4a7a' }, sakit: { n: 'Sakit', ic: '🍃', c: '#2a5a4a' }, radio: { n: 'Radio', ic: '📻', c: '#7a5a1f' },
};
const theme = (r) => THEMES[r?.theme] || THEMES.gece;
let newRoomTheme = 'gece';
function rooms() {
  setWhere('Meyxana');
  if (settings.meyOn === false && !isAdmin) { $app.innerHTML = top('rooms') + '<div class="mey"><div class="empty">Meyxana müvəqqəti bağlıdır</div></div>'; return; }
  $app.innerHTML = top('rooms') + `
  <div class="mey"><div class="page">
    <div class="row" style="justify-content:space-between;align-items:flex-end"><div><div class="small" style="color:var(--v-dim);font-weight:600;letter-spacing:.8px">MEYXANA</div><h1 style="margin:2px 0 0;font:800 26px 'Playfair Display',Georgia,serif;color:#f1eefc">Otaqlar</h1></div><span class="small" style="color:var(--v-dim)" id="rc"></span></div>
    <form class="vcard pad" data-form="newroom" style="display:flex;flex-direction:column;gap:10px">
      <label><span class="hide">Otağın adı</span><input class="vinp" name="n" maxlength="30" placeholder="Yeni otağın adı…" required></label>
      <div class="row" style="gap:6px;flex-wrap:wrap" id="thm">${Object.entries(THEMES).filter(([k]) => k !== 'radio').map(([k, t]) => `<button type="button" class="chip ${newRoomTheme === k ? 'on' : ''}" data-act="rtheme" data-v="${k}">${t.ic} ${t.n}</button>`).join('')}</div>
      ${me.perks?.room || isAdmin ? '<label class="row small" style="color:var(--v-text)"><input type="checkbox" name="p" style="width:18px;height:18px;accent-color:var(--gold)">Şəxsi otaq (yalnız linklə)</label>' : ''}
      ${isAdmin ? '<label class="row small" style="color:var(--gold-t)"><input type="checkbox" name="radio" style="width:18px;height:18px;accent-color:var(--gold)">📻 Rəsmi radio otağı (həmişə musiqi çalır)</label>' : ''}
      <button class="btn gold">+ Otaq yarat</button></form>
    <div id="rl" style="display:flex;flex-direction:column;gap:10px"><div class="empty">Yüklənir…</div></div>
  </div></div>`;
  watch(ref(db, 'rooms'), (s) => {
    const arr = []; s.forEach((c) => { const v = c.val(); if (!v.private || v.owner === me.uid || isAdmin) arr.push({ id: c.key, ...v }); });
    const cnt = (r) => Object.keys(r.members || {}).length;
    arr.sort((a, b) => (b.radio ? 1 : 0) - (a.radio ? 1 : 0) || cnt(b) - cnt(a) || (b.created || 0) - (a.created || 0));
    document.getElementById('rc').textContent = `${arr.length} otaq · ${arr.reduce((a, r) => a + cnt(r), 0)} nəfər`;
    document.getElementById('rl').innerHTML = arr.length ? arr.map((r) => `
      <div class="vcard room" style="${r.radio ? 'border-color:var(--gold-line)' : ''}"><div class="ico" style="background:${theme(r).c};font-size:26px">${theme(r).ic}</div>
        <div class="grow"><b style="font-size:15px">${esc(r.name)}</b>${r.radio ? ' <span class="tag gold">RƏSMİ</span>' : ''}${r.private ? ' <span class="tag gold">şəxsi</span>' : ''}
          <div class="small" style="color:var(--v-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${r.now?.title ? 'İndi: ' + esc(r.now.title) : 'Mahnı yoxdur'}</div>
          <div class="small" style="color:var(--v-dim)">${esc(r.ownerNick)} · ${cnt(r)} nəfər</div></div>
        <a class="btn vio sm" href="#room/${r.id}">Qoşul</a></div>`).join('') : '<div class="empty">Hələ otaq yoxdur. İlk otağı sən yarat!</div>';
  });
}
async function newRoom(f) {
  const name = clean(f.n.value).slice(0, 30); if (!name) return;
  try {
    const radio = !!f.radio?.checked && isAdmin;
    const r = await push(ref(db, 'rooms'), { name, owner: me.uid, ownerNick: me.nick, private: !!f.p?.checked, created: serverTimestamp(), theme: radio ? 'radio' : newRoomTheme, ...(radio ? { radio: true, cfg: { ctl: 'owner', add: 'all', auto: true } } : { cfg: { ctl: 'all', add: 'all', auto: true, dj: false } }) });
    location.hash = '#room/' + r.key;
  } catch (e) { toast(errText(e)); }
}

/* ---------- Meyxana: otaq ---------- */
let ytApi = null;
function loadYT() {
  if (ytApi) return ytApi;
  ytApi = new Promise((res) => { window.onYouTubeIframeAPIReady = () => res(); const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s); });
  return ytApi;
}
const PLAY = '<svg viewBox="0 0 24 24" fill="#1a1405"><path d="M7 4l13 8-13 8z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" fill="#1a1405"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
async function room(rid) {
  const rs = await get(ref(db, 'rooms/' + rid));
  if (!rs.exists()) { toast('Otaq tapılmadı'); location.hash = '#rooms'; return; }
  let R = rs.val();
  where = 'Meyxana: ' + R.name;
  update(ref(db, 'online/' + me.uid), { where, room: rid }).catch(() => {});
  pageSubs.push(() => update(ref(db, 'online/' + me.uid), { room: null }).catch(() => {}));
  $app.innerHTML = top('rooms') + `
  <div class="mey"><div class="page" style="padding:12px">
    <div class="row" style="justify-content:space-between;padding:0 2px"><div class="row" style="align-items:baseline"><h1 style="margin:0;font:800 22px 'Playfair Display',Georgia,serif;color:#f1eefc">${theme(R).ic} ${esc(R.name)}</h1><span class="small" style="color:var(--v-dim)" id="mc"></span></div><span class="small" style="color:var(--green);font-weight:600">● canlı</span></div>
    <div class="vcard">
      <div class="video"><div id="yt"></div><div class="idle" id="idle">${svg('<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>', 'width="40" height="40" fill="none" stroke="#8f86b3" stroke-width="1.6"')}<span>Mahnı yoxdur. Aşağıdan axtar və əlavə et.</span></div>
        <div class="tap" id="tap" style="display:none"><button class="btn gold" data-act="unmute">Səsi aç və qoşul</button></div><div class="floats" id="rfl"></div></div>
      <div class="prog"><i id="pg"></i></div>
      <div class="ctrl">
        <button class="cb" data-act="rnext" aria-label="Növbəti" id="bn"><svg viewBox="0 0 24 24" fill="none" stroke="#e0d6ff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l10 7-10 7z"/><path d="M19 5v14"/></svg></button>
        <button class="cb play" data-act="rplay" aria-label="Oxut / dayandır" id="bp">${PAUSE}</button>
        <div class="grow" style="padding-left:4px"><div id="nt" style="font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">—</div><div class="small" style="color:var(--v-dim)" id="ni"></div></div>
        <button class="cb" data-act="rmini" aria-label="Kiçik ekran / yalnız səs" title="Kiçik ekran" style="font-size:15px">🎧</button>
      </div>
    </div>
    <form class="vcard pad" data-form="yts" style="display:flex;flex-direction:column;gap:10px">
      <div class="row"><label class="grow"><span class="hide">Mahnı axtar</span><input class="vinp" name="q" placeholder="🔍 Mahnı axtar və ya YouTube linki…" autocomplete="off"></label><button class="btn vio">Axtar</button></div>
      <div id="yr" style="display:flex;flex-direction:column;gap:10px"></div>
    </form>
    <div class="vcard">
      <div class="ttl">Otaq chat-ı <span id="mc2"></span></div>
      <div class="rchat" id="rch" style="max-height:340px;min-height:160px"></div>
      ${me.muted ? '<div class="small muted" style="padding:10px 14px;border-top:1px solid var(--v-line)">Sən susdurulmusan.</div>' : `
      <form class="row" data-form="rchat" data-rid="${rid}" style="padding:10px;border-top:1px solid var(--v-line)"><label class="grow"><span class="hide">Mesaj</span><input class="vinp" name="t" maxlength="300" placeholder="Mesaj yaz…" autocomplete="off"></label><button class="btn gold" data-keep>Göndər</button></form>`}
    </div>
    <button class="vcard" data-act="rmore" id="rmoreb" style="width:100%;padding:12px;color:#c4b2ff;font:700 14px Inter,sans-serif;cursor:pointer">⋯ Daha çox (növbə, reaksiya, səsli söhbət, sevimlilər)</button>
    <div id="rmore" style="display:none;flex-direction:column;gap:12px">
      <div class="vcard"><div class="ttl">Reaksiya və səs</div><div class="row" id="rbar" style="padding:10px;gap:6px;flex-wrap:wrap"></div>
        <label class="row small" style="padding:0 14px 12px;gap:10px;color:var(--v-text)">🔊 Musiqi səsi<input type="range" min="0" max="100" id="rvol" style="flex:1;accent-color:var(--gold)"></label></div>
      <div class="vcard" id="rset"></div>
      <div class="vcard"><div class="ttl">Növbə <span id="qc"></span></div><div id="ql"></div></div>
      <div class="vcard"><div class="ttl">🎤 Səsli söhbət</div><div id="vbox"></div><div id="vaud" style="display:none"></div></div>
      <div class="vcard"><div class="ttl">🕘 Son çalınanlar</div><div id="rhist"></div></div>
      <div class="vcard"><div class="ttl">❤️ Sevimlilərim</div><div id="rfavs"></div></div>
      <div class="vcard">
        <button class="vrow" data-act="share" style="width:100%;background:none;border:0;border-bottom:1px solid #241d42;cursor:pointer;font-size:15px">Linki paylaş <span class="small" style="color:var(--v-dim)">›</span></button>
        ${R.owner === me.uid || isAdmin ? `<button class="vrow" data-act="delroom" data-rid="${rid}" style="width:100%;background:none;border:0;border-bottom:1px solid #241d42;cursor:pointer;font-size:15px;color:var(--red)">Otağı bağla <span class="small">›</span></button>` : ''}
        <a class="vrow" href="#rooms">Bütün otaqlar <span class="small" style="color:var(--v-dim)">›</span></a>
      </div>
    </div>
  </div></div>`;

  // membership
  const mRef = ref(db, `rooms/${rid}/members/${me.uid}`);
  onDisconnect(mRef).remove(); set(mRef, me.nick);
  pageSubs.push(() => { remove(mRef).catch(() => {}); onDisconnect(mRef).cancel(); });

  let now = null, queue = [], members = {}, player = null, ready = false, loaded = null, unlocked = false, cfg = R.cfg || {}, isFriendOfOwner = false, hist = [];
  const isOwner = () => R.owner === me.uid || isAdmin;
  const canCtl = () => cfg.ctl !== 'owner' || isOwner();
  const canAdd = () => isOwner() || cfg.add === 'all' || !cfg.add || (cfg.add === 'friends' && isFriendOfOwner);
  let vol = 100; try { vol = +localStorage.getItem('cx_vol') || 100; } catch (e) {}
  let voiceOn = false;
  const applyVol = () => { try { player?.setVolume(voiceOn ? Math.min(vol, 30) : vol); } catch (e) {} };
  let mini = false; try { mini = localStorage.getItem('cx_mini') === '1'; } catch (e) {}
  const applyMini = () => { document.querySelector('.mey .video')?.classList.toggle('mini', mini); };
  applyMini();
  const rv = document.getElementById('rvol'); if (rv) { rv.value = vol; rv.addEventListener('input', () => { vol = +rv.value; try { localStorage.setItem('cx_vol', vol); } catch (e) {} applyVol(); }); }
  const drawSet = () => {
    const el = document.getElementById('rset'); if (!el) return;
    const ms = Object.entries(members).filter(([id]) => id !== me.uid);
    const opt = (k, v, l) => `<button class="chip ${((cfg[k] || (k === 'add' || k === 'ctl' ? 'all' : '')) === v) ? 'on' : ''}" data-act="rcfg" data-k="${k}" data-v="${v}" ${isOwner() ? '' : 'disabled'}>${l}</button>`;
    const tog = (k, l, def) => { const on = cfg[k] === undefined ? def : !!cfg[k]; return `<div class="vrow" style="font-size:14px"><span>${l}</span><button class="sw ${on ? 'on' : ''}" data-act="rcfg" data-k="${k}" data-v="${on ? '0' : '1'}" ${isOwner() ? '' : 'disabled'} aria-label="${l}"><i></i></button></div>`; };
    el.innerHTML = `<div class="ttl">⚙️ Otaq qaydaları <span>${isOwner() ? 'sən idarə edirsən' : 'yalnız sahibi dəyişir'}</span></div>
      <div class="pad" style="display:flex;flex-direction:column;gap:8px;padding-bottom:4px">
        <div class="small" style="color:var(--v-dim)">Mahnı əlavə etmək</div><div class="row" style="gap:6px;flex-wrap:wrap">${opt('add', 'all', 'Hamı')}${opt('add', 'friends', 'Sahibin dostları')}${opt('add', 'owner', 'Yalnız sahibi')}</div>
        <div class="small" style="color:var(--v-dim)">Dayandırmaq / keçmək</div><div class="row" style="gap:6px;flex-wrap:wrap">${opt('ctl', 'all', 'Hamı')}${opt('ctl', 'owner', 'Yalnız sahibi')}</div></div>
      ${tog('dj', '🎧 DJ növbəsi (hər kəs növbə ilə)', false)}${tog('auto', '🔁 Avto-pleylist (növbə boşalanda)', true)}
      ${isOwner() && ms.length ? `<div class="small pad" style="color:var(--v-dim);padding-bottom:0">Otaqdakılar</div>${ms.map(([id, nick]) => `<div class="vrow" style="font-size:14px"><a href="#profile/${id}" style="color:#f1eefc">${esc(nick)}</a><button class="chip" data-act="rkick" data-uid="${id}" data-nick="${esc(nick)}" style="color:var(--red)">Çıxar</button></div>`).join('')}` : ''}`;
  };
  watch(ref(db, `rooms/${rid}/cfg`), (s) => { cfg = s.val() || {}; drawSet(); drawNow(); });
  watch(ref(db, `rooms/${rid}/banned/${me.uid}`), (s) => { if (s.val() === true && !isAdmin) { toast('Səni bu otaqdan çıxarıblar'); location.hash = '#rooms'; } });
  if (R.owner !== me.uid) watch(ref(db, `friends/${R.owner}/${me.uid}`), (s) => { isFriendOfOwner = s.val() === 'ok'; });
  watch(query(ref(db, `roomhist/${rid}`), limitToLast(40)), (s) => { hist = []; s.forEach((c) => { hist.push(c.val()); }); });
  let quietUntil = 0; const quiet = () => { quietUntil = Date.now() + 2000; };
  const pos = () => !now ? 0 : now.paused ? (now.pos || 0) : Math.max(0, (nowMs() - now.startAt) / 1000);

  watch(ref(db, `rooms/${rid}/owner`), (s) => { if (!s.exists()) { toast('Otaq bağlandı'); location.hash = '#rooms'; } else R = { ...R, owner: s.val() }; });
  watch(ref(db, `rooms/${rid}/members`), (s) => {
    members = s.val() || {}; const n = Object.keys(members).length; drawSet();
    document.getElementById('mc').textContent = n + ' nəfər'; document.getElementById('mc2').textContent = n + ' nəfər';
    drawNow();
  });
  watch(ref(db, `rooms/${rid}/now`), (s) => { now = s.val(); drawNow(); sync(); });
  watch(query(ref(db, `rooms/${rid}/queue`), orderByChild('ts')), (s) => {
    queue = []; s.forEach((c) => { queue.push({ key: c.key, ...c.val() }); });
    document.getElementById('qc').textContent = queue.length;
    document.getElementById('ql').innerHTML = queue.length ? queue.map((q, i) => `<div class="vrow" style="font-size:14px;gap:10px"><b style="width:18px;color:var(--v-dim)">${i + 1}</b><span class="grow" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(q.title)}</span><span class="small" style="color:var(--v-dim)">${esc(q.by)}</span></div>`).join('') : '<div class="empty" style="color:var(--v-dim)">Növbə boşdur</div>';
  });
  watch(query(ref(db, `roomchat/${rid}`), limitToLast(60)), (s) => {
    const el = document.getElementById('rch'); if (!el) return;
    const arr = []; s.forEach((c) => { arr.push(c.val()); });
    el.innerHTML = arr.length ? arr.map((m) => `<div><b style="color:${m.color && isHex(m.color) ? m.color : '#c4b2ff'}">${esc(m.nick)}:</b> ${esc(m.text)}</div>`).join('') : '<div style="color:var(--v-dim)">Hələ mesaj yoxdur</div>';
    el.scrollTop = el.scrollHeight;
  });

  function drawNow() {
    const nt = document.getElementById('nt'); if (!nt) return;
    nt.textContent = now?.title || '—';
    document.getElementById('ni').textContent = now ? `${now.paused ? 'dayandırılıb' : 'çalır'} · ${now.by || ''} əlavə edib` : 'Mahnı yoxdur';
    document.getElementById('idle').style.display = now ? 'none' : 'flex';
    document.getElementById('tap').style.display = now && ready && !unlocked ? 'flex' : 'none';
    document.getElementById('bp').innerHTML = now && !now.paused ? PAUSE : PLAY;
    document.getElementById('bp').disabled = !canCtl() || !now;
    document.getElementById('bn').disabled = !canCtl() || !now;
    const sf = document.querySelector('form[data-form=yts]'); if (sf) sf.style.display = canAdd() ? '' : 'none';
    roomCtl?.extras?.drawBar();
  }
  function sync() {
    if (!ready || !player) return;
    if (!now || !now.vid) { if (loaded) { player.stopVideo(); loaded = null; } return; }
    if (loaded !== now.vid) { loaded = now.vid; quiet(); player.loadVideoById({ videoId: now.vid, startSeconds: pos() }); if (now.paused) setTimeout(() => { quiet(); player.pauseVideo(); }, 800); return; }
    const st = player.getPlayerState();
    if (now.paused) {
      if (st === 1 || st === 3) { quiet(); player.pauseVideo(); }
      if (Math.abs(player.getCurrentTime() - pos()) > 2) { quiet(); player.seekTo(pos(), true); player.pauseVideo(); }
      return;
    }
    if (Math.abs(player.getCurrentTime() - pos()) > 3) { quiet(); player.seekTo(pos(), true); }
    if (st !== 1 && st !== 3 && unlocked) { quiet(); player.playVideo(); }
  }
  async function pickAuto() {
    if (cfg.auto === false && !R.radio) return null;
    const recent = new Set(hist.slice(-8).map((h) => h.vid)); if (now) recent.add(now.vid);
    const pool = [...new Map(hist.filter((h) => !recent.has(h.vid)).map((h) => [h.vid, h])).values()];
    if (pool.length >= 3) { const h = pool[Math.floor(Math.random() * pool.length)]; return { vid: h.vid, title: h.title, by: '🔁 Avto', byUid: null, auto: true }; }
    try {
      const base = (now?.title || hist[hist.length - 1]?.title || '').replace(/\(.*?\)|\[.*?\]|official|video|lyrics|klip/gi, '').split(/\s+/).filter(Boolean).slice(0, 3).join(' ');
      if (!base) return null;
      const res = (await ytSearch(base)).filter((r) => !recent.has(r.vid));
      if (!res.length) return null;
      const r = res[Math.floor(Math.random() * Math.min(res.length, 5))];
      return { vid: r.vid, title: r.title, by: '🔁 Avto', byUid: null, auto: true };
    } catch (e) { return null; }
  }
  async function advance(fromVid) {
    let nxt = (cfg.dj && now?.byUid ? queue.find((q) => q.byUid !== now.byUid) : null) || queue[0] || null;
    if (!nxt) nxt = await pickAuto();
    const tx = await runTransaction(ref(db, `rooms/${rid}/now`), (cur) => {
      if ((cur?.vid || null) !== (fromVid || null)) return; // başqası artıq keçirib
      return nxt ? { vid: nxt.vid, title: nxt.title, by: nxt.by, byUid: nxt.byUid || null, startAt: nowMs() + 1500, paused: false } : null;
    });
    if (tx.committed && nxt) {
      if (nxt.key) remove(ref(db, `rooms/${rid}/queue/${nxt.key}`)).catch(() => {});
      push(ref(db, `roomhist/${rid}`), { vid: nxt.vid, title: nxt.title, by: nxt.by, ts: serverTimestamp() }).catch(() => {});
      if (fromVid) remove(ref(db, `roomlive/${rid}/votes/${fromVid}`)).catch(() => {});
    }
  }
  // controls exposed to the click handler
  roomCtl = {
    rid,
    play: () => {
      if (!now || !canCtl()) return;
      if (now.paused) { unlocked = true; update(ref(db, `rooms/${rid}/now`), { paused: false, startAt: nowMs() - (now.pos || 0) * 1000 }); }
      else update(ref(db, `rooms/${rid}/now`), { paused: true, pos: pos() });
    },
    next: () => { if (now && canCtl()) advance(now.vid); },
    add: async (item) => {
      if (!canAdd()) return toast(cfg.add === 'friends' ? 'Bu otaqda yalnız sahibin dostları mahnı əlavə edə bilər' : 'Bu otaqda yalnız sahibi mahnı əlavə edir');
      if (cfg.dj && !isOwner() && queue.filter((q) => q.byUid === me.uid).length >= 2) return toast('DJ növbəsi: növbədə ən çox 2 mahnın ola bilər');
      try {
        const fresh = (await get(ref(db, `rooms/${rid}/now`))).val();
        if (!fresh || fresh.auto) {
          await set(ref(db, `rooms/${rid}/now`), { vid: item.vid, title: item.title, by: me.nick, byUid: me.uid, startAt: nowMs() + 1500, paused: false });
          push(ref(db, `roomhist/${rid}`), { vid: item.vid, title: item.title, by: me.nick, ts: serverTimestamp() }).catch(() => {});
        } else await push(ref(db, `rooms/${rid}/queue`), { vid: item.vid, title: item.title, by: me.nick, byUid: me.uid, ts: serverTimestamp() });
        toast('Növbəyə əlavə olundu'); addXp(3); bumpStat('song'); progress('song');
      } catch (e) { toast(errText(e)); }
    },
    setCfg: (k, v) => { if (!isOwner()) return; const val = v === '1' ? true : v === '0' ? false : v; set(ref(db, `rooms/${rid}/cfg/${k}`), val).catch((e) => toast(errText(e))); },
    kick: async (uid, nick) => { if (!isOwner() || !confirm(`${nick} otaqdan çıxarılsın?`)) return; try { await update(ref(db), { [`rooms/${rid}/banned/${uid}`]: true, [`rooms/${rid}/members/${uid}`]: null }); toast(`${nick} çıxarıldı`); } catch (e) { toast(errText(e)); } },
    mini: () => { mini = !mini; try { localStorage.setItem('cx_mini', mini ? '1' : '0'); } catch (e) {} applyMini(); toast(mini ? '🎧 Kiçik ekran: video kiçildi, musiqi davam edir' : 'Böyük ekran'); },
    unlock: () => { unlocked = true; document.getElementById('tap').style.display = 'none'; if (player && ready) { quiet(); player.unMute(); if (!now?.paused) player.playVideo(); sync(); } },
  };
  roomCtl.extras = roomExtras(rid, () => now, () => members, advance, roomCtl.add);
  roomCtl.voice = voiceRoom(rid, (on) => { voiceOn = on; applyVol(); });
  pageSubs.push(() => { roomCtl = null; });

  // player
  await loadYT();
  if (!document.getElementById('yt')) return; // user already left
  player = new YT.Player('yt', {
    playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
    events: {
      onReady: () => { ready = true; applyVol(); drawNow(); sync(); },
      onStateChange: (e) => {
        if (e.data === 0 && now) { advance(now.vid); return; }
        // YouTube-un öz düyməsi ilə dayandırıb/oxudanda hamıya göndər
        if (!now || Date.now() < quietUntil || document.visibilityState !== 'visible' || loaded !== now.vid) return;
        if (e.data === 2 && !now.paused) update(ref(db, `rooms/${rid}/now`), { paused: true, pos: player.getCurrentTime() });
        else if (e.data === 1 && now.paused) { unlocked = true; update(ref(db, `rooms/${rid}/now`), { paused: false, startAt: nowMs() - player.getCurrentTime() * 1000 }); }
      },
      onError: () => { if (now) setTimeout(() => advance(now.vid), 1500); },
    },
  });
  pageSubs.push(() => { try { player.destroy(); } catch (e) {} });
  const t = setInterval(() => {
    sync();
    const pg = document.getElementById('pg');
    if (pg && player?.getDuration) { const d = player.getDuration() || 0; pg.style.width = d ? Math.min(100, pos() / d * 100) + '%' : '0'; }
  }, 2000);
  pageSubs.push(() => clearInterval(t));
}
let roomCtl = null;
async function sendRoomChat(f) {
  if (f.dataset.busy) return;
  const raw = f.t.value, text = clean(raw); if (!text) return;
  f.dataset.busy = '1'; f.t.value = ''; f.t.focus();
  try { await push(ref(db, `roomchat/${f.dataset.rid}`), { uid: me.uid, nick: me.nick, color: isHex(me.perks?.color) ? me.perks.color : null, text, ts: serverTimestamp() }); addXp(1); bumpStat('msg'); progress('msg'); }
  catch (e) { f.t.value = raw; toast('Mesaj getmədi: ' + errText(e)); }
  delete f.dataset.busy;
}
// Göndər basanda klaviatura bağlanıb düymə yerindən qaçmasın: fokusu inputda saxla
document.addEventListener('mousedown', (e) => { if (e.target.closest('[data-keep]')) e.preventDefault(); });

/* ---------- YouTube axtarış ---------- */
let lastResults = [];
function closeSearch() { lastResults = []; const yr = document.getElementById('yr'); if (yr) yr.innerHTML = ''; const q = document.querySelector('form[data-form=yts] input'); if (q) { q.value = ''; q.blur(); } }
const ytId = (s) => { const m = String(s).match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/); return m ? m[1] : (/^[\w-]{11}$/.test(s.trim()) ? s.trim() : null); };
const decodeHtml = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
async function ytSearch(q) {
  const id = ytId(q);
  if (id) {
    let title = 'YouTube video';
    try { const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json`); if (r.ok) title = (await r.json()).title || title; } catch (e) {}
    return [{ vid: id, title, ch: '', th: `https://i.ytimg.com/vi/${id}/default.jpg` }];
  }
  const YT_KEY = settings.ytKey || YOUTUBE_API_KEY;
  if (!YT_KEY) throw 'Axtarış hələ qoşulmayıb. YouTube linkini yapışdır.';
  const key = q.toLowerCase().replace(/[.#$[\]/]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!key) return [];
  const c = await get(ref(db, 'ytcache/' + key));
  if (c.exists() && nowMs() - (c.val().ts || 0) < 7 * 864e5) return c.val().items || [];
  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=8&videoEmbeddable=true&q=${encodeURIComponent(q)}&key=${YT_KEY}`;
  const j = await (await fetch(url)).json();
  if (j.error) { if (/quota/i.test(JSON.stringify(j.error))) throw 'Bu günün axtarış limiti bitdi. YouTube linkini yapışdır.'; throw j.error.message || 'Axtarış xətası'; }
  const items = (j.items || []).filter((it) => it.id?.videoId).map((it) => ({ vid: it.id.videoId, title: decodeHtml(it.snippet.title), ch: decodeHtml(it.snippet.channelTitle || ''), th: it.snippet.thumbnails?.default?.url || '' }));
  set(ref(db, 'ytcache/' + key), { items, ts: serverTimestamp() }).catch(() => {});
  runTransaction(ref(db, 'stats/yt/' + dayKey()), (v) => (v || 0) + 1).catch(() => {});
  return items;
}
async function doYtSearch(f) {
  const q = f.q.value.trim(); if (!q) return;
  const box = document.getElementById('yr'); box.innerHTML = '<div class="small" style="color:var(--v-dim)">Axtarılır…</div>';
  try {
    lastResults = await ytSearch(q);
    box.innerHTML = (lastResults.length ? '<div class="row" style="justify-content:space-between"><span class="small" style="color:var(--v-dim)">Seç, növbəyə düşsün</span><button type="button" class="chip" data-act="yclose">✕ Bağla</button></div>' : '') + (lastResults.length ? lastResults.map((r, i) => `<div class="res">${r.th && /^https:\/\/i\.ytimg\.com\//.test(r.th) ? `<img src="${esc(r.th)}" alt="">` : '<div class="th"></div>'}
      <div class="grow"><div style="font-size:13px;font-weight:600">${esc(r.title)}</div><div class="small" style="color:var(--v-dim)">${esc(r.ch)}</div></div>
      <button type="button" class="btn gl sm" data-act="addq" data-i="${i}" aria-label="Növbəyə əlavə et" style="width:36px;padding:0;font-size:18px">+</button></div>`).join('') : '<div class="small" style="color:var(--v-dim)">Heç nə tapılmadı</div>');
  } catch (e) { box.innerHTML = `<div class="small" style="color:var(--red)">${esc(errText(e))}</div>`; }
}

/* ---------- Admin ---------- */
const SET_LABELS = { regOpen: 'Qeydiyyat açıqdır', bonusOn: 'Saatlıq bonus', filterOn: 'Söyüş filtri', meyOn: 'Meyxana aktiv' };
let adminUser = null;
function admin() {
  setWhere('Dəhliz');
  $app.innerHTML = top('admin') + strip('Admin panel', esc(me.nick)) + `
  <div class="page">
    <div class="grid2" id="ast"></div>
    <div class="card"><div class="ttl">İstifadəçi</div>
      <form class="row pad" data-form="afind"><label class="grow"><span class="hide">Nick</span><input class="inp" name="n" placeholder="Dəqiq nick…" autocomplete="off"></label><button class="btn gold">Tap</button></form>
      <div id="au"></div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">Bütün istifadəçilər <span id="aulc"></span></div>
      <div class="row pad" style="padding-bottom:6px"><label class="grow"><span class="hide">Süz</span><input class="inp" id="auf" placeholder="Nick və ya ID ilə süz…" autocomplete="off"></label><button class="btn ghost" data-act="aureload" aria-label="Yenilə">⟳</button></div>
      <div class="tabs pad" style="padding-top:0;padding-bottom:8px" id="aut"></div>
      <div id="aul"><div class="empty">Yüklənir…</div></div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">Şikayətlər <span id="arc"></span></div><div id="ar"></div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">Meyxana otaqları</div><div id="arm"></div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">Mağaza qiymətləri <span>AZN manatla</span></div><form data-form="prices" id="apr"></form></div>
    <form class="card pad" data-form="announce" style="display:flex;flex-direction:column;gap:8px"><b>Elan (Dəhlizdə görünür)</b>
      <label><span class="hide">Elan</span><textarea class="inp" name="a" maxlength="300">${esc(settings.announce || '')}</textarea></label>
      <div class="grid2"><button class="btn gold">Göstər</button><button type="button" class="btn ghost" data-act="clearann">Sil</button></div></form>
    <div class="card" style="overflow:hidden"><div class="ttl">🧠 Viktorina sualları <span id="aqc">…</span></div>
      <form class="pad" data-form="qadd" style="display:flex;flex-direction:column;gap:8px">
        <div class="small muted">Hər sətirdə: <b>Sual | Cavab</b>. Bir neçə düz cavab varsa “/” ilə ayır: <i>Bakı | Bakı / Baku</i></div>
        <label><span class="hide">Suallar</span><textarea class="inp" name="q" style="height:110px" placeholder="Azərbaycanın paytaxtı? | Bakı"></textarea></label>
        <button class="btn gold">Sualları əlavə et</button>
        <div class="grid2"><button type="button" class="btn ghost" data-act="qseed">Hazır 36 sual yaz</button><button type="button" class="btn red" data-act="qclear">Hamısını sil</button></div></form></div>
    <div class="card" style="overflow:hidden"><div class="ttl">🎁 Hədiyyə qiymətləri <span>bal ilə</span></div><form data-form="gifts" id="agf"></form></div>
    <form class="card pad" data-form="ytkey" style="display:flex;flex-direction:column;gap:8px"><b>YouTube API açarı</b>
      <div class="small muted">Meyxanada mahnı axtarışı üçün. Açarı dəyişəndə saytı yeniləmək lazım deyil.</div>
      <label><span class="hide">YouTube açarı</span><input class="inp" name="k" placeholder="AIza…" value="${esc(settings.ytKey || '')}" autocomplete="off"></label>
      <button class="btn gold">Açarı yadda saxla</button></form>
    <div class="card" style="overflow:hidden"><div class="ttl">Sayt ayarları</div><div class="list" id="aset"></div></div>
  </div>`;
  const drawSet = () => {
    const el = document.getElementById('aset'); if (!el) return;
    el.innerHTML = Object.entries(SET_LABELS).map(([k, l]) => { const on = settings[k] !== false; return `<div><span>${l}</span><button class="sw ${on ? 'on' : ''}" data-act="aset" data-k="${k}" aria-pressed="${on}" aria-label="${l}"><i></i></button></div>`; }).join('');
    const p = document.getElementById('apr');
    p.innerHTML = Object.keys(ITEMS).map((k) => `<div class="person"><span class="grow">${ITEMS[k][0]}</span>
      <label><span class="hide">${ITEMS[k][0]} bal</span><input class="inp" name="${k}_bal" type="number" min="0" value="${shop[k]?.bal ?? ''}" placeholder="Bal" style="width:92px;height:36px"></label>
      <label><span class="hide">${ITEMS[k][0]} AZN</span><input class="inp" name="${k}_azn" type="number" min="0" step="0.01" value="${shop[k]?.azn != null ? azn(shop[k].azn) : ''}" placeholder="AZN" style="width:72px;height:36px"></label></div>`).join('') +
      '<div class="pad"><button class="btn gold" style="width:100%">Qiymətləri yadda saxla</button></div>';
  };
  const drawGifts = () => { const el = document.getElementById('agf'); if (!el) return;
    const keys = Object.keys(giftcat);
    el.innerHTML = keys.length ? keys.map((k) => `<div class="person"><span style="font-size:24px">${esc(giftcat[k].icon)}</span><span class="grow">${esc(giftcat[k].name)}</span><label><span class="hide">${esc(giftcat[k].name)} qiyməti</span><input class="inp" name="g_${k}" type="number" min="1" value="${giftcat[k].bal}" style="width:100px;height:36px"></label></div>`).join('') + '<div class="pad"><button class="btn gold" style="width:100%">Qiymətləri yadda saxla</button></div>'
      : '<div class="pad"><button type="button" class="btn gold" style="width:100%" data-act="gseed">Standart hədiyyələri yarat (gül, ürək, maşın…)</button></div>'; };
  live.any = () => { drawSet(); drawGifts(); }; drawSet(); drawGifts(); adminQuizCount();
  const stats = { online: 0, users: '…', today: '…', rooms: 0, reports: 0, yt: 0 };
  const drawStats = () => { const el = document.getElementById('ast'); if (el) el.innerHTML = [['Online indi', stats.online], ['Qeydiyyatlı', stats.users], ['Bu gün qeydiyyat', stats.today], ['Meyxana otağı', stats.rooms], ['Yeni şikayət', stats.reports], ['Bu gün YouTube', stats.yt + ' / 100']].map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join(''); };
  // bütün istifadəçilər siyahısı
  let allUsers = [], onlineSet = {}, auTab = 'all', auShow = 30;
  const drawUsers = () => {
    const box = document.getElementById('aul'); if (!box) return;
    const f = (document.getElementById('auf')?.value || '').trim().toLowerCase();
    const tabs = [['all', 'Hamısı', allUsers.length], ['on', 'Online', allUsers.filter((u) => onlineSet[u.uid]).length], ['ban', 'Ban / susdurulan', allUsers.filter((u) => u.banned || u.muted).length]];
    document.getElementById('aut').innerHTML = tabs.map(([k, l, n]) => `<button data-act="autab" data-v="${k}" class="${auTab === k ? 'on' : ''}" style="height:40px;font-size:13px">${l} (${n})</button>`).join('');
    let list = allUsers.filter((u) => auTab === 'all' || (auTab === 'on' ? onlineSet[u.uid] : (u.banned || u.muted)));
    if (f) list = list.filter((u) => (u.nick || '').toLowerCase().includes(f) || String(u.id || '').includes(f));
    document.getElementById('aulc').textContent = allUsers.length + ' nəfər';
    box.innerHTML = list.length ? list.slice(0, auShow).map((u) => `
      <button class="person" data-act="auser" data-uid="${u.uid}" style="width:100%;background:none;border:0;border-bottom:1px solid #1f2533;cursor:pointer;text-align:left;color:var(--text);font-family:inherit">
        ${avatar(u, '', !!onlineSet[u.uid])}
        <div class="grow"><span class="nick" style="color:${nickColor(u)}">${esc(u.nick)}</span> <span class="small muted">#${u.id || ''}</span>${u.banned ? ' <span class="tag adm">ban</span>' : ''}${u.muted ? ' <span class="tag gold">susdurulub</span>' : ''}
          <div class="small muted">${u.sex === 'Q' ? 'Qadın' : 'Kişi'}, ${esc(u.age)} · qeydiyyat ${tm(u.created)} · Bal ${fmtBal(u.bal)} · AZN ${azn(u.azn)}</div></div>
        <span class="small muted">›</span></button>`).join('') + (list.length > auShow ? `<div class="pad"><button class="btn ghost" style="width:100%" data-act="aumore">Daha çox (${list.length - auShow})</button></div>` : '')
      : '<div class="empty">Heç kim tapılmadı</div>';
  };
  const loadUsers = async () => {
    const s = await get(ref(db, 'users'));
    allUsers = []; s.forEach((c) => { allUsers.push({ uid: c.key, ...c.val() }); });
    allUsers.sort((a, b) => (b.created || 0) - (a.created || 0));
    const start = new Date(); start.setHours(0, 0, 0, 0);
    stats.users = allUsers.length; stats.today = allUsers.filter((u) => (u.created || 0) >= start.getTime()).length;
    drawStats(); drawUsers();
  };
  adminUsersCtl = { reload: loadUsers, tab: (v) => { auTab = v; auShow = 30; drawUsers(); }, more: () => { auShow += 30; drawUsers(); } };
  pageSubs.push(() => { adminUsersCtl = null; });
  document.getElementById('auf').addEventListener('input', drawUsers);
  loadUsers();
  watch(ref(db, 'online'), (s) => { stats.online = s.size; onlineSet = {}; s.forEach((c) => { onlineSet[c.key] = true; }); drawStats(); drawUsers(); });
  watch(ref(db, 'stats/yt/' + dayKey()), (s) => { stats.yt = s.val() || 0; drawStats(); });
  watch(ref(db, 'reports'), (s) => {
    stats.reports = s.size; drawStats(); document.getElementById('arc').textContent = s.size;
    const arr = []; s.forEach((c) => { arr.push({ id: c.key, ...c.val() }); }); arr.reverse();
    document.getElementById('ar').innerHTML = arr.length ? arr.map((r) => `<div class="person"><div class="grow small"><a href="#profile/${r.from}">${esc(r.fromNick)}</a> → <a href="#profile/${r.to}">${esc(r.toNick)}</a><div class="muted">${esc(r.why)} · ${tm(r.ts)}</div></div>
      <button class="btn gold sm" data-act="afindnick" data-n="${esc(r.toNick)}">Bax</button><button class="btn ghost sm" data-act="delrep" data-id="${r.id}">Sil</button></div>`).join('') : '<div class="empty">Şikayət yoxdur</div>';
  });
  watch(ref(db, 'rooms'), (s) => {
    stats.rooms = s.size; drawStats();
    const arr = []; s.forEach((c) => { arr.push({ id: c.key, ...c.val() }); });
    document.getElementById('arm').innerHTML = arr.length ? arr.map((r) => `<div class="person"><div class="grow small"><b>${esc(r.name)}</b><div class="muted">${esc(r.ownerNick)} · ${Object.keys(r.members || {}).length} nəfər</div></div><a class="btn ghost sm" href="#room/${r.id}">Gir</a><button class="btn red sm" data-act="delroom" data-rid="${r.id}">Bağla</button></div>`).join('') : '<div class="empty">Otaq yoxdur</div>';
  });
  if (adminUser) drawAdminUser(adminUser.uid);
}
async function adminFind(nick) {
  const s = await get(ref(db, 'nicks/' + nick.trim().toLowerCase()));
  if (!s.exists()) { document.getElementById('au').innerHTML = '<div class="empty">Tapılmadı</div>'; return; }
  drawAdminUser(s.val());
}
let adminUsersCtl = null, adminUserOff = null;
async function adminQuizCount() { const s = await get(ref(db, 'quiz/questions')).catch(() => null); const el = document.getElementById('aqc'); if (el) el.textContent = (s ? s.size : 0) + ' sual'; }
async function adminQuizSeed() {
  const upd = {}; for (const [q, a] of DEFAULT_QUIZ) upd['quiz/questions/' + push(ref(db, 'quiz/questions')).key] = await buildQuestion(q, a);
  await update(ref(db), upd); toast(DEFAULT_QUIZ.length + ' sual yazıldı'); adminQuizCount();
}
function drawAdminUser(uid) {
  if (adminUserOff) { try { adminUserOff(); } catch (e) {} }
  document.getElementById('au')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  adminUserOff = watch(ref(db, 'users/' + uid), (s) => {
    const u = s.val(); const el = document.getElementById('au'); if (!el || !u) return;
    adminUser = { uid, ...u };
    el.innerHTML = `<div class="person" style="border-top:1px solid var(--line)">${avatar(u)}<div class="grow">${nickHtml(u, uid)} <span class="small muted">#${u.id}</span>
      <div class="small muted">Bal ${fmtBal(u.bal)} · AZN ${azn(u.azn)} · ${RANKS[u.rank] || 'İstifadəçi'}${u.muted ? ' · <b style="color:#f0c46a">susdurulub</b>' : ''}${u.banned ? ' · <b style="color:var(--red)">ban</b>' : ''}</div>
      <div class="small muted">${u.sex === 'Q' ? 'Qadın' : 'Kişi'}, ${esc(u.age)} yaş · qeydiyyat ${u.created ? new Date(u.created).toLocaleString('az-AZ') : '—'}${u.status ? ' · ' + esc(u.status) : ''}</div></div></div>
      <div class="row pad" style="flex-wrap:wrap;padding-top:0">
        <a class="btn ghost sm" href="#profile/${uid}">Profil</a>
        <a class="btn ghost sm" href="#chat/${uid}">Mesaj yaz</a>
        <button class="btn gl sm" data-act="agive" data-k="bal">Bal ver</button>
        <button class="btn gl sm" data-act="agive" data-k="azn">AZN ver</button>
        <button class="btn ghost sm" data-act="arank">Rütbə</button>
        <button class="btn ghost sm" data-act="atog" data-k="muted" style="color:#f0c46a">${u.muted ? 'Səsini aç' : 'Susdur'}</button>
        <button class="btn red sm" data-act="atog" data-k="banned">${u.banned ? 'Bandan çıxar' : 'Ban'}</button>
      </div>`;
  });
}

/* ---------- clicks & forms ---------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, d = el.dataset;
  if (a === 'authTab') { authTab = d.v; renderLogin(); }
  else if (a === 'sex') { regSex = d.v; el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)); }
  else if (a === 'logout') logout();
  else if (a === 'install') installApp();
  else if (a === 'dclaim') claimDaily(d.k);
  else if (a === 'wspin') wheelSpin();
  else if (a === 'mtab') meetCtl?.tab(d.v);
  else if (a === 'msex') meetCtl?.sex(d.v);
  else if (a === 'mpass') meetCtl?.pass(d.uid);
  else if (a === 'mlike') meetCtl?.like(d.uid, d.nick);
  else if (a === 'msgtap') { if (!e.target.closest('audio')) chatCtl?.tap(d.id); }
  else if (a === 'mreact') chatCtl?.react(d.id, d.e);
  else if (a === 'mreply') chatCtl?.reply(d.id);
  else if (a === 'replyx') chatCtl?.replyClear();
  else if (a === 'rec') chatCtl?.rec();
  else if (a === 'rvote') roomCtl?.extras?.vote(d.v);
  else if (a === 'rfav') roomCtl?.extras?.fav();
  else if (a === 'rreact') roomCtl?.extras?.react(d.e);
  else if (a === 'readd') roomCtl?.extras?.readd(d.vid, d.title);
  else if (a === 'vjoin') roomCtl?.voice?.join();
  else if (a === 'vleave') roomCtl?.voice?.leave();
  else if (a === 'vmute') roomCtl?.voice?.mute();
  else if (a === 'fradd') friendAdd(d.uid, d.nick);
  else if (a === 'frok') friendOk(d.uid);
  else if (a === 'frdel') friendDel(d.uid);
  else if (a === 'ignore') ignoreUser(d.uid, d.nick, true);
  else if (a === 'unignore') ignoreUser(d.uid, d.nick, false);
  else if (a === 'ftab') friendsCtl?.tab(d.v);
  else if (a === 'giftpick') profileCtl?.toggleGifts();
  else if (a === 'giftsend') sendGift(d.type, d.uid, d.nick);
  else if (a === 'duelinv') duelInvite(d.uid, d.nick);
  else if (a === 'dacc') duelCtl?.accept();
  else if (a === 'ddec') duelCtl?.decline();
  else if (a === 'dmove') duelCtl?.move(d.m);
  else if (a === 'bspin') butulkaCtl?.spin();
  else if (a === 'qseed') adminQuizSeed();
  else if (a === 'qclear') { if (confirm('Bütün suallar silinsin?')) set(ref(db, 'quiz/questions'), null).then(() => toast('Silindi')); }
  else if (a === 'gseed') set(ref(db, 'giftcat'), DEFAULT_GIFTS).then(() => toast('Standart hədiyyələr yazıldı'));
  else if (a === 'bonus') claimBonus();
  else if (a === 'otab') { onlineTab = d.v; online(); }
  else if (a === 'report') report(d.uid, d.nick);
  else if (a === 'cur') { shopCur = d.v; shopPage(); }
  else if (a === 'buy') buy(d.item, d.color);
  else if (a === 'rplay') roomCtl?.play();
  else if (a === 'rnext') roomCtl?.next();
  else if (a === 'unmute') roomCtl?.unlock();
  else if (a === 'addq') { const it = lastResults[+d.i]; if (it) { roomCtl?.add(it); closeSearch(); } }
  else if (a === 'yclose') closeSearch();
  else if (a === 'rtheme') { newRoomTheme = d.v; document.querySelectorAll('#thm .chip').forEach((b) => b.classList.toggle('on', b === el)); }
  else if (a === 'rcfg') roomCtl?.setCfg(d.k, d.v);
  else if (a === 'rkick') roomCtl?.kick(d.uid, d.nick);
  else if (a === 'rmini') roomCtl?.mini();
  else if (a === 'rmore') { const m = document.getElementById('rmore'), open = m.style.display === 'none'; m.style.display = open ? 'flex' : 'none'; el.textContent = open ? '▴ Gizlət' : '⋯ Daha çox (növbə, reaksiya, səsli söhbət, sevimlilər)'; }
  else if (a === 'share') { const url = location.href; try { if (navigator.share) await navigator.share({ title: 'Çayxana · Meyxana', url }); else { await navigator.clipboard.writeText(url); toast('Link kopyalandı'); } } catch (x) {} }
  else if (a === 'delroom') { if (confirm('Otaq bağlansın?')) { try { await remove(ref(db, 'roomchat/' + d.rid)); await remove(ref(db, 'rooms/' + d.rid)); } catch (x) { toast(errText(x)); } } }
  // admin
  else if (a === 'aset') set(ref(db, 'settings/' + d.k), settings[d.k] === false);
  else if (a === 'clearann') set(ref(db, 'settings/announce'), null);
  else if (a === 'delrep') remove(ref(db, 'reports/' + d.id));
  else if (a === 'afindnick') adminFind(d.n);
  else if (a === 'auser') drawAdminUser(d.uid);
  else if (a === 'aureload') adminUsersCtl?.reload();
  else if (a === 'autab') adminUsersCtl?.tab(d.v);
  else if (a === 'aumore') adminUsersCtl?.more();
  else if (a === 'agive' && adminUser) {
    const v = prompt(d.k === 'azn' ? 'Neçə AZN əlavə olunsun? (çıxmaq üçün mənfi yaz, məs. -1.50)' : 'Neçə bal əlavə olunsun? (çıxmaq üçün mənfi yaz)');
    const n = parseFloat(String(v).replace(',', '.')); if (!isFinite(n)) return;
    const add = d.k === 'azn' ? Math.round(n * 100) : Math.round(n);
    await runTransaction(ref(db, `users/${adminUser.uid}/${d.k}`), (cur) => Math.max(0, (cur || 0) + add)); toast('Yeniləndi');
  }
  else if (a === 'arank' && adminUser) {
    const v = prompt('Rütbə: user, vip və ya moder', adminUser.rank || 'user'); if (!v) return;
    const r = v.trim().toLowerCase(); if (!['user', 'vip', 'moder'].includes(r)) return toast('Yalnız: user, vip, moder');
    await set(ref(db, `users/${adminUser.uid}/rank`), r === 'user' ? null : r); toast('Rütbə verildi');
  }
  else if (a === 'atog' && adminUser) {
    await set(ref(db, `users/${adminUser.uid}/${d.k}`), adminUser[d.k] ? null : true);
    if (d.k === 'banned' && !adminUser.banned) remove(ref(db, 'online/' + adminUser.uid)).catch(() => {});
  }
});
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  const k = f.dataset.form;
  if (k === 'login') doLogin(f);
  else if (k === 'reg') doRegister(f);
  else if (k === 'dm') sendDm(f);
  else if (k === 'rchat') sendRoomChat(f);
  else if (k === 'yts') doYtSearch(f);
  else if (k === 'newroom') newRoom(f);
  else if (k === 'status') { await set(ref(db, `users/${me.uid}/status`), clean(f.s.value).slice(0, 60)); toast('Yadda saxlandı'); }
  else if (k === 'nick') {
    const s = await get(ref(db, 'nicks/' + f.n.value.trim().toLowerCase()));
    if (s.exists()) location.hash = '#profile/' + s.val(); else document.getElementById('serr').textContent = 'Belə nick tapılmadı';
  }
  else if (k === 'afind') adminFind(f.n.value);
  else if (k === 'duelnew') { const s = await get(ref(db, 'nicks/' + f.n.value.trim().toLowerCase())); if (!s.exists()) return toast('Belə nick yoxdur'); duelInvite(s.val(), f.n.value.trim()); }
  else if (k === 'bchat') { const text = clean(f.t.value); if (!text) return; f.t.value = ''; f.t.focus(); push(ref(db, 'butulka/chat'), { uid: me.uid, nick: me.nick, color: isHex(me.perks?.color) ? me.perks.color : null, text, ts: serverTimestamp() }).catch((x) => toast(errText(x))); }
  else if (k === 'qans') quizCtl?.answer(f);
  else if (k === 'qadd') {
    const lines = f.q.value.split('\n').map((l) => l.split('|')).filter((x) => x.length >= 2 && x[0].trim() && x[1].trim());
    if (!lines.length) return toast('Format: Sual | Cavab (hər sətirdə bir sual)');
    const upd = {}; for (const [q, ...ans] of lines) upd['quiz/questions/' + push(ref(db, 'quiz/questions')).key] = await buildQuestion(q, ans.join('|'));
    await update(ref(db), upd); f.q.value = ''; toast(lines.length + ' sual əlavə olundu'); adminQuizCount();
  }
  else if (k === 'gifts') {
    const upd = {};
    for (const key of Object.keys(giftcat)) { const v = f['g_' + key]?.value; if (v !== undefined && v !== '') upd[`giftcat/${key}/bal`] = Math.max(1, Math.round(+v)); }
    await update(ref(db), upd); toast('Hədiyyə qiymətləri yadda saxlandı');
  }
  else if (k === 'ytkey') { await set(ref(db, 'settings/ytKey'), f.k.value.trim() || null); toast('Açar yadda saxlandı'); }
  else if (k === 'announce') { await set(ref(db, 'settings/announce'), f.a.value.trim() || null); toast('Elan yeniləndi'); }
  else if (k === 'prices') {
    const upd = {};
    for (const it of Object.keys(ITEMS)) {
      const b = f[it + '_bal'].value, z = f[it + '_azn'].value;
      upd[it] = { bal: b === '' ? null : Math.round(+b), azn: z === '' ? null : Math.round(parseFloat(z.replace(',', '.')) * 100) };
      if (upd[it].bal == null && upd[it].azn == null) upd[it] = null;
    }
    await set(ref(db, 'shop'), upd); toast('Qiymətlər yadda saxlandı');
  }
});
