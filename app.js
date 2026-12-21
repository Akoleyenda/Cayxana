import { FEATURES as FC, enabled as featureOn, routeEnabled, tableEnabled, actionFeature, formFeature, tokenFor } from './feature-center.mjs';
import { mountFeatureAdmin } from './feature-admin.mjs';
import { mountJobs, mountGifts, mountPlace, mountDiagnostics, mountGesture } from './aurora-final.mjs';
import { CATALOG, active as premiumActive, visibleName, isHidden as premiumHidden, styleClass as premiumClass, validColor as premiumColor } from './premium-catalog.mjs';
import { mountPremiumShop, mountPremiumAdmin } from './premium-ui.mjs';
import { mountHelper, remindersDue } from './helper-ui.mjs';
import { mountCity } from './aurora-city.mjs';
import { mountDashboard } from './aurora-dashboard.mjs';
import { mountStatement } from './aurora-admin.mjs';
import { mountExpansion } from './aurora-expansion.mjs';
import { mountStudio, mountScheduled, sendScheduled } from './aurora-studio.mjs';
import { mountCommunity } from './community-ui.mjs';
import { AURORA_GAMES, GAME_ICONS, mountAuroraGame } from './aurora-games.mjs';
import { readLocal, writeLocal, saveMessage, alias, themeFor, mountTools } from './aurora-tools.mjs';
import { GAME_NAMES, mountGame } from './club-games.mjs';
import { FEATURES, appearanceClass, mountAdmin, mountAppearance, mountNearby, mountPromo, effect, stickerBar, playEntrySound, stickerMarkup } from './club-ui.mjs';
import { botConfig, activeBots, getBot, roomBots, botReply } from './virtual-bots.mjs';
import { firebaseConfig, YOUTUBE_API_KEY, BAD_WORDS } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, deleteUser, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getDatabase, ref, get, set, update, push, remove, onValue, onDisconnect, serverTimestamp, runTransaction, query, orderByChild, limitToLast, limitToFirst, increment, onChildAdded } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = getDatabase(fb);
const $app = document.getElementById('app');

/* ---------- state ---------- */
let me = null;            // own user record + uid
let isAdmin = false;
let clubAccess = false;
let clubPermissions=[];
let lastClubNotice = '';
let settings = {};
const enabled=id=>featureOn(settings,id);
const currentRoute=()=>{try{return decodeURIComponent(location.hash.slice(1)).split('/')}catch{return ['home','']}};
const ADMIN_ROUTES=new Set(['admin','auser','clubadmin','premiumadmin','communityadmin','featureadmin']);
let featureFrame=0;
function applyFeatureVisibility(){featureFrame=0;if(!me)return;const [page]=currentRoute();if(ADMIN_ROUTES.has(page))return;for(const el of $app.querySelectorAll('a[href^="#"], [data-act], [data-form], [data-feature-key], [data-feature-any], [data-aur-save], [data-aur-edit], .club-stickers, .night-bonus, [data-view="new"], [data-filter]')){let hide=false;const d=el.dataset;if(el.matches('a[href^="#"]')){const [r,a]=el.getAttribute('href').slice(1).split('/');hide=!routeEnabled(settings,r,a)||(r==='bank'&&!enabled('bank')&&!me.bank)}if(d.act){const k=actionFeature(d.act,d,page);if(k&&!enabled(k))hide=true}if(d.form){const k=formFeature(d.form,page);if(k&&!enabled(k))hide=true}if(d.featureKey&&!enabled(d.featureKey))hide=true;if(d.featureAny&&!d.featureAny.split(',').some(enabled))hide=true;if(el.hasAttribute('data-aur-save')&&!enabled('saved'))hide=true;if(el.hasAttribute('data-aur-edit')&&!enabled('dm_edit'))hide=true;if(el.classList.contains('club-stickers')&&!enabled('stickers'))hide=true;if(el.classList.contains('night-bonus')&&!enabled('bonus'))hide=true;if(d.view==='new'&&!enabled('table_create'))hide=true;if(d.filter&&d.filter!=='all'&&FC['game_'+d.filter]&&!enabled('game_'+d.filter))hide=true;el.toggleAttribute('data-feature-hidden',hide)}}
function queueFeatureVisibility(){if(!featureFrame)featureFrame=requestAnimationFrame(applyFeatureVisibility)}
new MutationObserver(queueFeatureVisibility).observe($app,{childList:true,subtree:true});
function featureAllowed(k){if(!k||enabled(k))return true;toast((FC[k]?.label||'Funksiya')+' müvəqqəti bağlıdır');return false}
let shop = {};
let serverOffset = 0;
let unreadTotal = 0;
let frReq = 0;
let onlineCount = 0, musicCount = 0;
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
  const name = `<span class="nick ${isVip(u) ? 'vipn' : ''} ${enabled('appearance')?appearanceClass(u,'nick'):''} ${premiumClass(u,'nick',nowMs())} ${premiumClass(u,'font',nowMs())}" style="${premiumNickCss(u)}">${esc(visibleName(u,nowMs()))}</span>`;
  const tags = (isVip(u) ? '<span class="tag vip">👑 VIP</span>' : '') + (u?.perks?.gold || premiumActive(u,'gold',nowMs()) ? '<span class="tag gold">Gold</span>' : '') + (RANKS[u?.rank] ? `<span class="tag rank">${RANKS[u.rank]}</span>` : '');
  return (link && uid ? `<a href="#profile/${uid}">${name}</a>` : name) + tags;
}
const photoCache = new Map();
async function photoRequest(id, image) {
  const token = await auth.currentUser.getIdToken();
  const response = await fetch('/api/photo' + (id ? '?id=' + encodeURIComponent(id) : ''), {
    method: id ? 'GET' : image ? 'POST' : 'DELETE',
    headers: {Authorization:'Bearer ' + token, 'Content-Type':'application/json'},
    body: image ? JSON.stringify({image}) : undefined, cache:'no-store'
  });
  if (!response.ok) throw new Error('photo-' + response.status);
  if (!id) return response.json();
  if (response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg') throw new Error('photo');
  const blob = await response.blob();
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
const photoObserver = new IntersectionObserver(entries => {
  for (const {target,isIntersecting} of entries) {
    if (!isIntersecting || !target.isConnected) continue;
    photoObserver.unobserve(target);
    const id = target.dataset.photo;
    if (!photoCache.has(id)) {
      if (photoCache.size >= 80) photoCache.delete(photoCache.keys().next().value);
      photoCache.set(id, photoRequest(id));
    }
    photoCache.get(id).then(src => {
      if (!target.isConnected) return;
      const img = new Image();
      img.alt = ''; img.src = src; target.replaceChildren(img);
    }).catch(() => photoCache.delete(id));
  }
}, {rootMargin:'100px'});
customElements.define('profile-photo', class extends HTMLElement {
  connectedCallback() { photoObserver.observe(this); }
  disconnectedCallback() { photoObserver.unobserve(this); }
});
function avatar(u, cls = '', dot = false) {
  cls += ' '+(enabled('appearance')?appearanceClass(u,'frame'):'')+(premiumActive(u,'gold',nowMs())?' goldr':'');
  if (!u?.photoId) return basicAvatar(u, cls, dot);
  const ring = isVip(u) ? 'vipr' : u.perks?.gold ? 'goldr' : '';
  return `<div class="av photo-av ${cls} ${ring}" style="background:${avColor(u.nick)}">
    <profile-photo data-photo="${esc(u.photoId)}">${esc([...(u.nick || '?')][0])}</profile-photo>
    ${dot ? '<span class="dot"></span>' : ''}</div>`;
}
async function changePhoto(file) {
  const uid = me.uid;
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type) || file.size > 15*1024*1024)
    return toast('15 MB-a qədər JPG, PNG və ya WebP şəkli seç');
  const dialog = document.createElement('dialog');
  dialog.className = 'photo-editor';
  dialog.innerHTML = `<h2>Profil şəkli</h2>
    <canvas width="384" height="384"></canvas>
    <p>Şəkli sürüşdürərək kadrı seç</p>
    <label>Yaxınlaşdır <input type="range" min="1" max="3" step=".01" value="1"></label>
    <p class="photo-msg" role="status">Şəkil Çayxana istifadəçilərinə görünəcək.</p>
    <div class="row"><button class="btn ghost grow">Ləğv et</button><button class="btn gold grow" disabled>Yadda saxla</button></div>`;
  document.body.append(dialog);
  const canvas = dialog.querySelector('canvas'), ctx = canvas.getContext('2d');
  const zoom = dialog.querySelector('input'), msg = dialog.querySelector('.photo-msg');
  const [cancel,save] = dialog.querySelectorAll('button');
  const img = new Image(), url = URL.createObjectURL(file);
  let x=0, y=0, drag=null, saving=false;
  const close = () => { dialog.close(); dialog.remove(); URL.revokeObjectURL(url); };
  dialog.oncancel = e => { e.preventDefault(); if (!saving) close(); };
  cancel.onclick = close;
  pageSubs.push(() => { if (dialog.isConnected) close(); });
  dialog.showModal();
  try { img.src = url; await img.decode(); }
  catch { close(); return toast('Şəkil açılmadı. Başqa şəkil seç.'); }
  if (!dialog.isConnected) return;
  function paint() {
    const scale = 384 * Number(zoom.value) / Math.min(img.naturalWidth,img.naturalHeight);
    const w=img.naturalWidth*scale, h=img.naturalHeight*scale;
    const clamp = (value,size) => Math.min((size-384)/2, Math.max((384-size)/2,value));
    x=clamp(x,w); y=clamp(y,h);
    ctx.fillStyle='#09152d'; ctx.fillRect(0,0,384,384);
    ctx.drawImage(img,(384-w)/2+x,(384-h)/2+y,w,h);
  }
  paint(); save.disabled=false; zoom.oninput=paint;
  canvas.onpointerdown=e=>{
    if (saving) return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onpointermove=e=>{
    if (drag?.id!==e.pointerId || saving) return;
    const k=384/canvas.getBoundingClientRect().width;
    x+=(e.clientX-drag.x)*k; y+=(e.clientY-drag.y)*k;
    drag.x=e.clientX; drag.y=e.clientY; paint();
  };
  save.onclick=async()=>{
    if (uid!==me?.uid) return close();
    saving=save.disabled=cancel.disabled=zoom.disabled=true;
    msg.textContent='Yüklənir…';
    try {
      const {id}=await photoRequest(null, canvas.toDataURL('image/jpeg',.87).split(',')[1]);
      if (me?.uid===uid) {
        update(ref(db,'online/'+uid),{photoId:id}).catch(()=>{});
        toast('Profil şəkli yeniləndi');
      }
      close();
    } catch {
      msg.textContent='Şəkil yüklənmədi. Yenidən cəhd et.';
      saving=save.disabled=cancel.disabled=zoom.disabled=false;
    }
  };
}
async function clearPhoto() {
  if (!me.photoId || !confirm('Profil şəkli silinsin? Əvvəlki avatarın görünəcək.')) return;
  const uid=me.uid, id=me.photoId;
  try {
    await photoRequest(null,null);
    photoCache.delete(id);
    if (me?.uid===uid) {
      update(ref(db,'online/'+uid),{photoId:null}).catch(()=>{});
      toast('Profil şəkli silindi');
    }
  } catch { toast('Şəkil silinmədi. Yenidən cəhd et.'); }
}
function basicAvatar(u, cls = '', dot = false) {
  if (avaOk(u?.ava)) return `<div class="av ava ${cls} ${isVip(u) ? 'vipr' : u?.perks?.gold ? 'goldr' : ''}">${avaSvg(u.ava)}${dot ? '<span class="dot"></span>' : ''}</div>`;
  return `<div class="av ${cls} ${isVip(u) ? 'vipr' : u?.perks?.gold ? 'goldr' : ''}" style="background:${avColor(u?.nick)}">${esc([...(u?.nick || '?')][0])}${dot ? '<span class="dot"></span>' : ''}</div>`;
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
  const tabs = [['home', '#home', 'Dəhliz', I.home], ['online', '#online', 'Online', I.online], ['msgs', '#msgs', 'Mesajlar', I.msg], ['rooms', '#rooms', 'Musiqi', I.mey], ['profile', '#profile/' + me.uid, 'Profil', I.user]];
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
let forgotOpen = false;
async function sendForgot(f) {
  const nick = f.nick.value.trim(), c = f.c.value.trim();
  if (nick.length < 3 || !c) return toast('Nick və əlaqəni yaz');
  const key = nick.toLowerCase().replace(/[.#$[\]/]/g, '');
  try { await set(ref(db, 'resetreq/' + key), { nick: nick.slice(0, 15), c: c.slice(0, 60), ts: serverTimestamp() }); forgotOpen = false; renderLogin(); toast('✅ Göndərildi. Admin səninlə əlaqə saxlayacaq'); }
  catch (e) { toast('Bu nick üçün istək artıq göndərilib, bir az gözlə'); }
}
function renderLogin(msg = '') {
  if(!enabled('registration'))authTab='login';
  $app.innerHTML = `
  <div class="top"><span class="logo">Çayxana</span></div>
  <div style="padding:34px 22px 0">
    <h1 style="margin:0;font:800 40px 'Playfair Display',Georgia,serif;color:var(--gold)">Çayxana</h1>
    <p class="muted" style="margin:8px 0 0;font-size:14px;line-height:1.5">Söhbət et, Musiqi otağında dostlarınla birlikdə musiqi dinlə.</p>
  </div>
  <div class="card" style="margin:22px 18px 14px;overflow:hidden">
    <div class="tabs" style="gap:0;border-bottom:1px solid var(--line)">
      <button data-act="authTab" data-v="login" class="${authTab === 'login' ? 'on' : ''}" style="border:0;border-radius:0">Giriş</button>
      <button ${enabled('registration')?'':'hidden'} data-act="authTab" data-v="reg" class="${authTab === 'reg' ? 'on' : ''}" style="border:0;border-radius:0">Qeydiyyat</button>
    </div>
    ${authTab === 'login' ? `
    <form data-form="login" class="page" style="padding:20px">
      <label class="f">Nick<input class="inp" name="nick" autocomplete="username" required></label>
      <label class="f">Şifrə<input class="inp" name="pass" type="password" autocomplete="current-password" required></label>
      <div class="err" id="aerr">${esc(msg)}</div>
      <button class="btn gold full">Daxil ol</button>
      <button type="button" class="linkbtn" data-act="forgot" style="align-self:center;color:var(--gold-t)">Şifrəni unutmusan?</button>
    </form>${forgotOpen ? `
    <form data-form="forgot" class="page" style="padding:0 20px 20px;border-top:1px solid var(--line)">
      <p class="small muted" style="margin:14px 0 0;line-height:1.5">Nickini və səninlə necə əlaqə saxlanacağını yaz (WhatsApp nömrəsi və s.). Admin yoxlayıb sənə yeni şifrə verəcək.</p>
      <label class="f">Nick<input class="inp" name="nick" maxlength="15" required></label>
      <label class="f">Əlaqə<input class="inp" name="c" maxlength="60" placeholder="Məs. WhatsApp 050 123 45 67" required></label>
      <button class="btn gold full">Adminə göndər</button>
    </form>` : ''}` : `
    <form data-form="reg" class="page" style="padding:20px">
      <label class="f">Nick (3–15 hərf, rəqəm və ya _)<input class="inp" name="nick" maxlength="15" autocomplete="username" required></label>
      <div class="row"><label class="f grow">Şifrə<input class="inp" name="pass" type="password" minlength="6" autocomplete="new-password" required></label>
      <label class="f grow">Təkrar<input class="inp" name="pass2" type="password" minlength="6" autocomplete="new-password" required></label></div>
      <div class="row" style="align-items:flex-end">
        <div class="f grow" style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:600;color:#c3cad8">Cins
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
onValue(ref(db,'settings/regOpen'),s=>{if(me)return;const prev=settings.regOpen;settings={...settings,regOpen:s.val()};if(prev!==settings.regOpen&&!auth.currentUser)renderLogin(settings.regOpen===false?'Yeni qeydiyyat müvəqqəti bağlıdır':'')});
onValue(ref(db, '.info/serverTimeOffset'), (s) => { serverOffset = s.val() || 0; });
onAuthStateChanged(auth, (user) => {
  photoCache.clear();
  inboxSnapshot = presenceSnapshot = null;
  sessionSubs.forEach((f) => { try { f(); } catch (e) {} }); sessionSubs = []; cleanup();
  me = null; isAdmin = false; clubAccess=false;clubPermissions=[];lastClubNotice='';
  if (!user) { renderLogin(); return; }
  if (!registering) startSession(user);
});
function devInfo() {
  const ua = navigator.userAgent || '';
  const t = /ipad|tablet/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua)) ? 'Planşet' : /mobi|iphone|ipod|android/i.test(ua) ? 'Telefon' : 'Kompüter';
  const os = /android/i.test(ua) ? 'Android' + ((ua.match(/Android ([\d.]+)/) || [])[1] ? ' ' + ua.match(/Android ([\d.]+)/)[1] : '') : /iphone|ipad|ipod/i.test(ua) ? 'iOS' + ((ua.match(/OS (\d+)_/) || [])[1] ? ' ' + ua.match(/OS (\d+)_/)[1] : '') : /windows/i.test(ua) ? 'Windows' : /mac os/i.test(ua) ? 'Mac' : /linux/i.test(ua) ? 'Linux' : 'Digər';
  const br = /edg\//i.test(ua) ? 'Edge' : /opr\//i.test(ua) ? 'Opera' : /samsungbrowser/i.test(ua) ? 'Samsung' : /yabrowser/i.test(ua) ? 'Yandex' : /chrome|crios/i.test(ua) ? 'Chrome' : /firefox|fxios/i.test(ua) ? 'Firefox' : /safari/i.test(ua) ? 'Safari' : 'Digər';
  const app = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
  return { t, os: os.slice(0, 30), br: (br + (app ? ' · tətbiq' : '')).slice(0, 30) };
}
async function saveDev(uid) {
  const d = devInfo();
  try { const h = await navigator.userAgentData?.getHighEntropyValues?.(['model']); if (h?.model) d.md = String(h.model).slice(0, 30); } catch (e) {}
  set(ref(db, `users/${uid}/dev`), { ...d, ts: serverTimestamp() }).catch(() => {});
}
async function startSession(user) {
  const uid = user.uid;
  isAdmin = (await get(ref(db, 'admins/' + uid))).val() === true;
  settings=(await get(ref(db,'settings')).catch(()=>null))?.val()||{};
  clubAccess=isAdmin; clubApi('access').then(r=>{if(auth.currentUser?.uid===uid){clubPermissions=r.permissions||[];clubAccess=!!clubPermissions.length;refreshLive();}}).catch(()=>{});
  let first = true, lastXpSeen = null, premiumSeen=null;
  watch(ref(db, 'users/' + uid), (s) => {
    if (!s.exists()) { if (!registering) { signOut(auth); renderLogin('Profil tapılmadı, yenidən qeydiyyatdan keç.'); } return; }
    me = { ...s.val(), uid };
    if (me.banned && !isAdmin) { remove(ref(db,'online/'+uid)).catch(()=>{}); renderBanned(); return; }
    if (first) { first = false; startPresence(); saveDev(uid); route(); setTimeout(maybeTour, 900); setTimeout(welcomeBot, 2500); } else {
      if (lastXpSeen !== (me.xp || 0)) update(ref(db, 'online/' + uid), { xp: me.xp || 0 }).catch(() => {});
      const pkey=JSON.stringify([me.premium||{},me.perks?.vip||0]);if(pkey!==premiumSeen){premiumSeen=pkey;update(ref(db,'online/'+uid),{premium:publicPremium(me),vip:isVip(me)?me.perks.vip:null}).catch(()=>{});}
      refreshLive();
    }
    lastXpSeen = me.xp || 0;
  }, sessionSubs);
  watch(ref(db, 'settings'), (s) => { const prev=tokenFor(settings);settings = s.val() || {}; applySeason(); applyClubDesign(); showClubNotice();if(me&&prev!==tokenFor(settings)&&!ADMIN_ROUTES.has(currentRoute()[0]))route();else refreshLive();queueFeatureVisibility(); }, sessionSubs);
  const serverNotified=new Set();let jobBusy=false;const jobRun=async()=>{if(jobBusy||me?.uid!==uid||document.hidden||me.banned)return;jobBusy=true;try{await clubApi('job:tick');const d=await clubApi('job:list');if(me?.uid!==uid)return;for(const j of d.jobs||[])if(j.status==='ready'&&!serverNotified.has(j.id)){serverNotified.add(j.id);toast('⏰ '+j.text)}}catch{}finally{jobBusy=false}};const reminderTimer=setInterval(()=>{if(me?.uid===uid){if(enabled('remind'))remindersDue(uid,toast);if(enabled('planmsg')&&!me.muted&&!me.banned)sendScheduled(uid,m=>deliverScheduled(uid,m),toast).catch(()=>{});jobRun();}},20000);sessionSubs.push(()=>clearInterval(reminderTimer));
  watch(ref(db, 'shop'), (s) => { shop = s.val() || {}; refreshLive(); }, sessionSubs);
  watch(ref(db, 'giftcat'), (s) => { giftcat = s.val() || {}; refreshLive(); }, sessionSubs);
  let giftSeen=null;
  watch(query(ref(db,'gifts/'+uid),limitToLast(10)),s=>{
    const keys=new Set();s.forEach(c=>{keys.add(c.key);const v=c.val();if(giftSeen&&!giftSeen.has(c.key)&&nowMs()-(v.ts||0)<30000){const g=giftcat[v.type];effect((g?.icon||'🎁')+' '+v.fromNick+' hədiyyə göndərdi','gift');}});giftSeen=keys;
  },sessionSubs);
  watch(ref(db, 'friends/' + uid), (s) => { frReq = 0; s.forEach((c) => { if (c.val() === 'got') frReq++; }); refreshLive(); }, sessionSubs);
  watch(ref(db, 'inbox/' + uid), (s) => {
    inboxSnapshot = s;
    unreadTotal = 0; s.forEach((c) => { if (c.key === uid) { remove(ref(db, `inbox/${uid}/${uid}`)).catch(() => {}); return; } unreadTotal += c.val().unread || 0; });
    const b = document.getElementById('ub'); if (b) b.textContent = unreadTotal || '';
    refreshLive('inbox', s);
  }, sessionSubs);
  watch(ref(db, 'online'), (s) => { presenceSnapshot = s; onlineCount = s.size;
    musicCount = 0;
    s.forEach(c => { if (String(c.val()?.where || '').startsWith('Musiqi otağı: ')) musicCount++; });
    refreshLive('online', s); }, sessionSubs);
}
function startPresence() {
  const oRef = ref(db, 'online/' + me.uid);
  watch(ref(db, '.info/connected'), (s) => {
    if (s.val() !== true) return;
    whereSent = where; onDisconnect(oRef).remove().then(() => set(oRef, { nick: me.nick, sex: me.sex || 'K', age: me.age || 0, where, ts: serverTimestamp(), color: isHex(me.perks?.color) ? me.perks.color : null, gold: !!me.perks?.gold, vip: isVip(me) ? me.perks.vip : null, photoId: me.photoId || null, ava: avaOk(me.ava) ? me.ava : null, premium:publicPremium(me) }));
  }, sessionSubs);
}
// "harada" yazısı hər səhifə keçidində bütün online adamlara getməsin deyə: dəyişəndə və ən çox 20 saniyədə bir yazılır
let whereSent = null, whereTimer = null, whereLast = 0;
function setWhere(w) {
  where = w; if (!me || w === whereSent) return;
  clearTimeout(whereTimer);
  const go = () => { if (!me || where === whereSent) return; whereSent = where; whereLast = Date.now(); set(ref(db, `online/${me.uid}/where`), where).catch(() => {}); };
  const wait = Math.max(1500, 20000 - (Date.now() - whereLast));
  whereTimer = setTimeout(go, wait);
}
async function logout() { if (me) await remove(ref(db, 'online/' + me.uid)).catch(() => {}); signOut(auth); }

/* ---------- router ---------- */
let live = {}; // per-page refresh hooks
function refreshLive(kind, snap) { if (!me) return; if (live.any) live.any(); if (kind && live[kind]) live[kind](snap); }
function route() {
  if (!me) return;
  if(me.banned&&!isAdmin){cleanup();live={};return renderBanned();}
  cleanup(); live = {};
  const [name, arg] = currentRoute();
  document.body.dataset.aurora=themeFor(me.uid);
  const pages = { featureadmin:featureAdminPage, giftspro:giftsProPage, localplan:localPlanMessagePage, remind:reminderServerPage, radioplan:radioPlanPage, diagnostics:diagnosticsPage, gesture:gesturePage, community:communityBoard, dashboard:dashboardPage, statement:statementPage, album:albumPage, pairalbum:pairAlbumPage, planmsg:planMessagePage, collection:collectionPage, mystats:aurStatsPage, creator:creatorPage, groups:groupsPage, concert:concertPage, plugins:pluginsPage, campaign:campaignPage, city:cityPage, studio:studioPage, watch:watchPage, media:mediaPage, helper:helperPage, profileplus:communityProfile, musicplus:communityMusic, world:communityWorld, ideas:communityIdeas, communityadmin:communityAdmin, extras:auroraExtras, saved:auroraSaved, home, online, msgs, chat, clubadmin: clubAdminPage, premiumadmin: premiumAdminPage, classicshop: classicShopPage, appearance: appearancePage, nearby: nearbyPage, promo: promoPage, arcade: arcadePage, vbot: virtualChat, vprofile: virtualProfile, profile, rooms, room, shop: shopPage, top: topPage, search, admin, auser: adminUserPage, friends, games, table, vrooms, vroom, wheel, meet, bank: bankPage, topup, shorts: shortsPage, fal: falPage };
  const fn = pages[name] || home;
  if ((name === 'admin' || name === 'auser' || name==='featureadmin') && !isAdmin) return home();
  if((name==='clubadmin'||name==='premiumadmin'||name==='communityadmin')&&!clubAccess&&!isAdmin)return home();
  if(!routeEnabled(settings,name,arg)){toast('Bu bölmə müvəqqəti bağlıdır');if(location.hash!=='#home')location.hash='#home';return home();}
  fn(arg);queueFeatureVisibility();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

/* ---------- Dəhliz ---------- */
function nightHeader(onHome = true, onProfile = false, onMessages = false, onOnline = false) {
  return `
    <header class="night-head">
      <a class="night-logo" href="#home"><svg viewBox="0 0 50 62" aria-hidden="true"><g stroke="#ffcf70" stroke-width="2" fill="none"><path d="M22 19C10 12 32 10 24 1Q34 7 25 14M6 50Q-9 58 25 60T44 50"/><path fill="#9f2b0c" d="M9 22Q25 26 41 22C29 42 51 54 25 54S21 42 9 22Z"/><ellipse cx="25" cy="22" rx="16" ry="3"/><path stroke="#ff9661" d="M17 30Q19 36 16 45"/></g></svg>Çayxana</a>
      ${isAdmin ? '<a href="#admin" aria-label="Admin panel">'+svg(I.admin)+'</a>' : clubAccess?'<a href="#clubadmin" aria-label="Admin PRO">'+svg(I.admin)+'</a>':''}
      <a href="#msgs" aria-label="Mesajlar">${svg('<path d="M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0"/>')}${unreadTotal ? '<i></i>' : ''}</a>
      <a href="#profile/${me.uid}" aria-label="Profil">${avatar(me)}</a>
    </header>
    <nav class="tabbar night-nav">${[['#home','Dəhliz',I.home],['#online','Onlayn',I.online],['#msgs','Mesajlar',I.msg],['#profile/'+me.uid,'Profil',I.user]].map(([href,title,icon]) => `
      <a href="${href}" class="${(onHome && href==='#home') || (onProfile && href.startsWith('#profile/')) || (onMessages && href==='#msgs') || (onOnline && href==='#online') ? 'on':''}">${svg(icon)}<span>${title}</span>${href==='#msgs'?`<span class="badge" id="ub">${unreadTotal||''}</span>`:''}</a>`).join('')}</nav>
`;
}
function home() {
  setWhere('Dəhliz');
  const draw = () => {
    const ready = !me.lastBonus || nowMs() - me.lastBonus >= 3600000;
    const left = Math.ceil((3600000 - (nowMs() - (me.lastBonus || 0))) / 60000);
    $app.innerHTML = `
${nightHeader()}
    <div class="page night">
      <div class="night-wallet">
        <a href="#topup" aria-label="Balansı artır">${svg('<rect x="2" y="6" width="20" height="15" rx="3"/><path d="M3 7l15-5v4M22 11h-6v5h6"/>')}${azn(me.azn)} ₼</a>
        <a href="#bank">${svg('<ellipse cx="12" cy="6" rx="9" ry="4"/><path d="M3 6v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0"/>')}${fmtBal(me.bal)} bal</a>
      </div>
      ${!enabled('rooms') ? '' : `<a class="night-hero" href="#rooms">
        <strong>Musiqi otağı</strong><span>${musicCount ? musicCount+' nəfər' : 'Birlikdə dinlə'}</span><b>Qoşul</b></a>`}
      <div class="night-grid">
        <a href="#games">Oyunlar</a><a href="#vrooms">Səsli<br>otaqlar</a>
        <a href="#shorts">Shorts</a><a href="#fal">Fal və<br>bürclər</a>
      </div>
      ${!enabled('bonus') ? '' : `<div class="night-bonus"><span aria-hidden="true">🎁</span><strong>Saatlıq bonus<small>+300 bal</small></strong>
        ${ready ? '<button data-act="bonus">Götür</button>' : `<b>${left} dəq</b>`}</div>`}
      ${dailyCard()}
      ${seasonBanner()}
      ${enabled('announcements')&&settings.premiumAnnouncement?.until>nowMs()?`<div class="card pad premium-congrats"><b>🎉 ${esc(settings.premiumAnnouncement.nick)}</b><div>${esc(settings.premiumAnnouncement.text)}</div></div>`:''}
      ${enabled('notices')&&settings.clubNotice?.id?`<div class="card pad"><b>${esc(settings.clubNotice.title)}</b><div class="small" style="white-space:pre-wrap">${esc(settings.clubNotice.message)}</div></div>`:''}
      ${enabled('announcements')&&settings.announce ? `<div class="card pad" style="border-color:var(--gold-line);background:var(--gold-bg);color:#ecd294;font-size:13px;line-height:1.5;white-space:pre-wrap">${esc(settings.announce)}</div>` : ''}
      <div class="card list" style="overflow:hidden">
        ${isStandalone() ? '' : '<button data-act="install" style="width:100%;background:none;border:0;cursor:pointer;color:var(--gold-t);font-size:14px;font-weight:700;text-align:left">Telefona tətbiq kimi yüklə <span class="r">›</span></button>'}
        <a href="#musicplus">🎶 Ortaq playlist və radio <span class="r">›</span></a><a href="#world">🌍 Virtual məkanlar və icmalar <span class="r">›</span></a><a href="#helper">☕ Virtual köməkçi və xatırlatma <span class="r">›</span></a><a href="#statement">🧾 Əməliyyat tarixçəm <span class="r">›</span></a><a href="#ideas">💡 Təkliflər və alış tarixçəm <span class="r">›</span></a>
        <a href="#city">🌆 Aurora şəhəri <span class="r">›</span></a><a href="#studio">🎛 Yaradıcılıq studiyası <span class="r">›</span></a><a href="#concert">🎙 Konsertlər <span class="r">›</span></a><a href="#groups">👥 Komandalar <span class="r">›</span></a><a href="#giftspro">🎁 Hədiyyə kartları və premium paketlər <span class="r">›</span></a><a href="#remind">⏰ Server xatırlatmaları <span class="r">›</span></a><a href="#gesture">👋 Canlı kamera jesti <span class="r">›</span></a><a href="#diagnostics">🔧 Xəta köməkçisi <span class="r">›</span></a><a href="#collection">🎁 Kolleksiya və hədiyyələr <span class="r">›</span></a><a href="#mystats">📊 Aktivliyim <span class="r">›</span></a><a href="#media">🎬 Media mərkəzi <span class="r">›</span></a><a href="#campaign">📣 Kampaniyalar <span class="r">›</span></a><a href="#watch">⌚ Kiçik ekran <span class="r">›</span></a>
        <a href="#dashboard">🧩 Fərdi idarə panelim <span class="r">›</span></a><a href="#extras">✨ Şəxsi mərkəz <span class="r">›</span></a>
        <a href="#bank">🪙 Bank və bal köçürmə ${me.bank ? '<span class="r">🏦</span>' : '<span class="r">›</span>'}</a>
        <a href="#meet">💞 Tanışlıq <span class="r">›</span></a>
        <a href="#wheel">🎡 Bəxt çarxı ${me.lastSpin === dayKey() ? '<span class="r">sabah</span>' : '<span class="unread">1</span>'}</a>
        <a href="#friends">Dostlarım ${frReq ? `<span class="unread">${frReq}</span>` : '<span class="r">›</span>'}</a>
        <a href="#shop">Mağaza <span class="r">›</span></a>
        <a href="#top">Top 10 <span class="r">›</span></a>
        <a href="#search">Nick axtar <span class="r">›</span></a>
        <a href="#profile/${me.uid}">Profilim <span class="r">›</span></a>
        ${settings.clubFeatures?.nearby!==false?'<a href="#nearby">📍 Eyni şəhərdə tanışlıq <span class="r">›</span></a>':''}
        <a href="#promo">🎟 Promokod <span class="r">›</span></a>
        ${isAdmin ? '<a href="#admin" style="color:var(--red);font-weight:700">Admin panel <span class="r">yalnız admin</span></a>' : ''}
        ${clubAccess||isAdmin?'<a href="#clubadmin">⚙️ Admin PRO <span class="r">›</span></a>':''}
        <button data-act="logout" style="background:none;border:0;cursor:pointer;color:var(--muted);font-size:14px;text-align:left">Çıxış</button>
      </div>
    </div>`;
  };
  draw(); live.any = draw;
  const t = setInterval(draw, 30000); pageSubs.push(() => clearInterval(t));
}
async function claimBonus() {
  if(!featureAllowed('bonus'))return;
  try { await update(ref(db), { [`users/${me.uid}/bal`]: (me.bal || 0) + 300, [`users/${me.uid}/lastBonus`]: serverTimestamp() }); toast('+300 bal!'); }
  catch (e) { toast('Bonus hələ hazır deyil'); }
}

/* ---------- Online ---------- */
let onlineTab = 'all', onlineFilter = '';
const effectiveBots=()=>({...settings.virtualBots,enabled:enabled('virtual')&&enabled('bot_active'),chat:enabled('bot_chat')&&enabled('bot_active'),rooms:enabled('rooms')&&enabled('bot_rooms')&&enabled('bot_active'),rotate:enabled('bot_rotate')});
const virtualActive = () => activeBots(effectiveBots(), nowMs());
const virtualBadge = '<span class="tag botag">Virtual bot</span>';
function virtualRow(b) {
  const href='#vprofile/'+b.id;
  return `<div class="person virtual-person"><a class="mail-face present" href="${href}" aria-label="${esc(b.nick)} virtual profil">${avatar(b)}</a>
      <div class="grow"><a class="nick" href="${href}" style="color:${b.sex==='Q'?'var(--q)':'var(--k)'}">${esc(b.nick)}</a>
      <span class="virtual-inline-label">Virtual</span><div class="small muted">${esc(b.interest)} · Onlayn</div></div>
      ${botConfig(effectiveBots()).chat ? `<a class="btn gl sm" href="#vbot/${b.id}">Yaz</a>` : ''}</div>`;
}
function virtualProfile(id) {
  const b=getBot(id,effectiveBots());
  if(!b || !botConfig(effectiveBots()).enabled){toast('Virtual profil mövcud deyil');location.hash='#online';return;}
  setWhere('Profil');
  const draw=()=>{
    if(!botConfig(effectiveBots()).enabled){location.hash='#online';return;}
    const active=virtualActive().some(p=>p.id===id);
    $app.innerHTML=nightHeader(false,false)+`
    <div class="page profile-night music-soul" style="padding-top:0">
      <a class="virtual-back" href="#online">‹ Onlayn</a>
      <div class="pcard">
        <div class="pcover" style="background:${COVERS.gece[1]}"><div class="pcover-pat profile-baku"></div></div>
        <div class="pav">${avatar(b,'big')}</div>
        <div class="pbody">
          <h1 class="pnick">${nickHtml(b,null,false)}</h1>
          <div class="small muted">${b.sex==='Q'?'Qadın':'Kişi'} · ${esc(b.interest)}</div>
          <div class="pon ${active?'on':''}">${active?'Onlayn':'Oflayn'}</div>
          <div class="virtual-profile-note">Virtual iştirakçı · avtomatik idarə olunur</div>
        </div>
      </div>
      ${botConfig(effectiveBots()).chat?`<div class="pacts virtual-profile-actions"><a href="#vbot/${b.id}" class="pact gold"><span>💬</span>Yaz</a></div>`:''}
      <div class="card pad"><div class="small muted">Haqqında</div><div style="margin-top:6px">${esc(b.interest)} mövzusunda hazır cavablarla söhbət edən virtual iştirakçı.</div></div>
    </div>`;
  };
  draw(); live.any=draw;const t=setInterval(draw,15000);pageSubs.push(()=>clearInterval(t));
}
function virtualChat(id) {
  const b = getBot(id,effectiveBots()), cfg = botConfig(effectiveBots());
  if (!b || !cfg.enabled || !cfg.chat) { toast('Virtual söhbət aktiv deyil'); location.hash='#online'; return; }
  setWhere('Mesajlar');
  $app.innerHTML = top('msgs') + `<div class="thread"><div class="head"><a class="btn ghost sm" href="#online">‹</a>${avatar(b)}<div class="grow"><b>${esc(b.nick)}</b> ${virtualBadge}<div class="small muted">Hazır cavablar · yalnız bu cihazda</div></div></div>
    <div class="body" id="virtual-thread"></div><form class="row pad" id="virtual-send"><input class="inp grow" name="message" required maxlength="300" autocomplete="off" placeholder="Mesaj yaz" aria-label="Virtual bota mesaj"><button class="btn gold">Göndər</button></form></div>`;
  const box = document.getElementById('virtual-thread'), form = document.getElementById('virtual-send');
  let turn = 0, timer = null;
  const append = (text, own = false) => {
    const line = document.createElement('div'); line.className = 'bwrap ' + (own?'me':'them');
    const bubble=document.createElement('div'); bubble.className='bub '+(own?'me':'them');
    bubble.textContent=text; line.append(bubble); box.append(line); box.scrollTop=box.scrollHeight;
  };
  append('Salam! Mən virtual botam. Musiqi, oyun və Çayxana haqqında hazır cavablarım var.');
  form.addEventListener('submit', e=>{
    e.preventDefault(); const c=botConfig(effectiveBots());
    if(!c.enabled || !c.chat) return toast('Virtual söhbət söndürülüb');
    const input=form.elements.message, txt=clean(input.value); if(!txt || timer) return;
    append(txt,true); input.value=''; form.querySelector('button').disabled=true;
    timer=setTimeout(()=>{timer=null;if(!box.isConnected || !botConfig(effectiveBots()).enabled || !botConfig(effectiveBots()).chat)return;
      append((b.rules||[]).some(r=>r.keyword.trim()&&txt.toLocaleLowerCase('az').includes(r.keyword.toLocaleLowerCase('az')))?botReply(txt,b.id,turn++,b.interest,b.rules):b.reply||botReply(txt,b.id,turn++,b.interest,b.rules));form.querySelector('button').disabled=false;}, 700);
  });
  live.any=()=>{const c=botConfig(effectiveBots()); if(!c.enabled || !c.chat) location.hash='#online';};
  pageSubs.push(()=>clearTimeout(timer));
}

function socialHeading(title, subtitle, onlinePage = false) {
  return nightHeader(false, false, false, onlinePage) + `
    <div class="page sahil">
      <div class="sahil-head"><h1>${esc(title)}</h1><div>${subtitle}</div></div>`;
}
function online() {
  setWhere('Online');
  $app.innerHTML = socialHeading('Onlayn', `<span id="oc">${onlineCount}</span> iştirakçı <span class="virtual-count-detail">· <span id="realcount">${onlineCount}</span> real · <span id="vc">0</span> virtual</span>`, true) + `
    <div class="tabs"><button class="${onlineTab === 'all' ? 'on' : ''}" data-act="otab" data-v="all">Hamısı (<span id="na">0</span>)</button><button class="k ${onlineTab === 'K' ? 'on' : ''}" data-act="otab" data-v="K">Kişilər (<span id="nk">0</span>)</button><button class="q ${onlineTab === 'Q' ? 'on' : ''}" data-act="otab" data-v="Q">Qadınlar (<span id="nq">0</span>)</button></div>
    <label class="mail-search">${svg('<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>')}<input type="search" id="ofilter" aria-label="İstifadəçi axtar" placeholder="İstifadəçi axtar" value="${esc(onlineFilter)}"></label>
    <div class="card" style="overflow:hidden" id="olist"></div>
  </div>`;
  let last = presenceSnapshot;
  const draw = (s) => {
    if(s) last=s;
    if(!document.getElementById('olist')) return;
    const real=[];last?.forEach(c=>{const u={uid:c.key,...c.val(),virtual:false};if(u.uid===me.uid||!premiumHidden(u,nowMs()))real.push(u);});
    const bots=virtualActive();
    const all=[...real,...bots.map(b=>({...b,uid:b.id,virtual:true}))];
    const nk=all.filter(u=>u.sex!=='Q').length;
    document.getElementById('na').textContent=all.length;
    document.getElementById('nk').textContent=nk;
    document.getElementById('nq').textContent=all.length-nk;
    document.getElementById('oc').textContent=all.length;
    document.getElementById('realcount').textContent=real.length;
    document.getElementById('vc').textContent=bots.length;
    const fold=text=>String(text||'').toLocaleLowerCase('az').replaceAll('ı','i');
    const f=fold(onlineFilter.trim());
    const list=all.filter(u=>(onlineTab==='all'||(onlineTab==='Q'?u.sex==='Q':u.sex!=='Q'))&&(!f||fold(visibleName(u,nowMs())).includes(f)))
      .sort((a,b)=>(!b.virtual&&isVip(b)?1:0)-(!a.virtual&&isVip(a)?1:0)||visibleName(a,nowMs()).localeCompare(visibleName(b,nowMs()),'az')||a.uid.localeCompare(b.uid));
    document.getElementById('olist').innerHTML=list.length?list.map(u=>u.virtual?virtualRow(u):`
      <div class="person"><a class="mail-face present" href="#profile/${u.uid}" aria-label="${esc(u.nick)}">${avatar(u)}</a>
        <div class="grow"><a href="#profile/${u.uid}" class="nick ${premiumClass(u,'nick',nowMs())} ${premiumClass(u,'font',nowMs())}" style="${premiumNickCss(u)}">${esc(visibleName(u,nowMs()))}</a>${u.xp?lvTag(u.xp):''}${u.gold||premiumActive(u,'gold',nowMs())?'<span class="tag gold">Gold</span>':''}
        <div class="small muted">${esc(u.age)} yaş · ${esc(u.where||'')}</div></div>
        ${u.uid===me.uid?'<span class="small muted">sən</span>':`<a class="btn gl sm" href="#chat/${u.uid}">Yaz</a>`}
      </div>`).join(''):'<div class="empty">Hələ heç kim yoxdur</div>';
  };
  live.online=draw;live.any=()=>draw();draw();
  const vt=setInterval(()=>draw(),15000);pageSubs.push(()=>clearInterval(vt));
  const inp=document.getElementById('ofilter');inp.addEventListener('input',()=>{onlineFilter=inp.value;draw();});
}

/* ---------- Mesajlarım ---------- */
let msgEdit = false, msgsCtl = null, inboxSnapshot = null, presenceSnapshot = null;
const pencilIcon = '<path d="m4 16 12-12a3 3 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>';
const giftIcon = '<path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C1 8 5-3 12 8c7-11 11 0 0 0"/>';
const cupIcon = '<path d="M7 3h10v6a5 5 0 0 1-10 0zM7 5H2q0 7 6 7M17 5h5q0 7-6 7M12 14v7M7 21h10"/>';
const eyeIcon = '<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>';
const settingsIcon = '<path d="M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>';
async function delConvo(uid, nick) {
  if (!confirm(`${nick} ilə söhbət siyahından silinsin?\n(Yazdığın mesajlar qarşı tərəfdən də silinəcək)`)) return;
  try {
    const cid = [me.uid, uid].sort().join('_');
    const s = await get(ref(db, `dm/${cid}/msgs`));
    const upd = {}; s.forEach((c) => { if (c.val().from === me.uid) upd[`dm/${cid}/msgs/${c.key}`] = null; });
    if (Object.keys(upd).length) await update(ref(db), upd).catch(() => {});
    await remove(ref(db, `inbox/${me.uid}/${uid}`));
    toast('Söhbət silindi');
  } catch (e) { toast(errText(e)); }
}
function soundBars() {
  return '<span class="sound-bars" aria-hidden="true">'+[3,6,9,5,14,7,10,16,9,22,14,6,11,18,12,7,15,10,6,12,7,4,8,3].map(h=>`<i style="height:${h}px"></i>`).join('')+'</span>';
}
function inboxPreview(last) {
  const voice = /^(Sən: )?🎤 Səsli mesaj(?: \((\d+) san\))?$/.exec(last);
  if (!voice) return esc(last);
  return `${voice[1] || ''}${svg('<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>')}${soundBars()}${voice[2] ? '0:'+voice[2].padStart(2,'0') : 'Səsli mesaj'}`;
}
function msgs() {
  setWhere('Mesajlar');
  const trash = svg('<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>');
  $app.innerHTML = nightHeader(false,false,true) + `
    <section class="mailbox">
      <div class="mail-title"><div><h1>Mesajlarım</h1><span id="un">${unreadTotal}</span> oxunmamış</div>
        <button data-act="msged" id="msged" aria-label="Söhbətləri sil" hidden>${trash}</button>
      </div>
      <label class="mail-search">${svg('<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>')}
        <input type="search" placeholder="Söhbət axtar" aria-label="Söhbət axtar">
      </label>
      <div class="aur-tabs"><a class="btn ghost sm" href="#saved">★ Saxlanılan mesajlar</a><a class="btn ghost sm" href="#planmsg">⏰ Planlı mesajlar</a></div><div id="clist"><div class="empty">Yüklənir…</div></div>
      <a class="compose" href="#online" aria-label="Yeni mesaj üçün istifadəçi seç">${svg(pencilIcon)}</a>
    </section>`;
  const list = document.getElementById('clist'), search = $app.querySelector('.mail-search input');
  const edit = document.getElementById('msged'), photos = new Map();
  let rows = null;
  const fold = s => String(s || '').toLocaleLowerCase('az').replaceAll('ı','i');
  function render() {
    if (!list.isConnected || !rows) return;
    const q = fold(search.value.trim());
    const filtered = rows.filter(c => fold(alias(me.uid,c.uid,c.nick)).includes(q) || fold(c.nick).includes(q) || fold(c.last).includes(q));
    document.getElementById('un').textContent = unreadTotal;
    edit.hidden = !rows.length;
    edit.innerHTML = msgEdit ? 'Hazır' : trash;
    edit.setAttribute('aria-label',msgEdit?'Hazır':'Söhbətləri sil');
    list.innerHTML = filtered.map(c => {
      const bot = c.uid === CXBOT, online = presenceSnapshot?.child(c.uid).val();
      const photoId = online ? online.photoId : photos.get(c.uid);
      const face = bot ? '<span class="bot-face">☕</span>' : avatar({nick:c.nick,ava:online?.ava,photoId});
      return `<div class="convo-w">
        <a class="convo" href="#chat/${esc(c.uid)}">
          <span class="mail-face ${online?'present':''}" data-contact="${esc(c.uid)}">${face}</span>
          <span class="mail-copy">
            <span><b>${esc(alias(me.uid,c.uid,c.nick))}${bot?' <em>✓</em>':''}</b><time>${tm(c.ts)}</time></span>
            <span><span class="snippet">${inboxPreview(c.last)}</span>${c.unread ? `<span class="unread">${esc(c.unread)}</span>` : ''}</span>
          </span>
        </a>${msgEdit ? `<button class="convo-del" data-act="cdel" data-uid="${esc(c.uid)}" data-nick="${esc(c.nick)}" aria-label="${esc(c.nick)} söhbətini sil">${trash}</button>` : ''}
      </div>`;
    }).join('') || `<div class="empty">${rows.length?'Söhbət tapılmadı.':'Hələ mesaj yoxdur. Yazmaq üçün qələmə toxun.'}</div>`;
    observer.disconnect();
    list.querySelectorAll('.mail-face:not(.present)').forEach(el=>{
      if (el.dataset.contact!==CXBOT && !photos.has(el.dataset.contact)) observer.observe(el);
    });
  }
  const observer = new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      observer.unobserve(target);
      const uid = target.dataset.contact;
      if (photos.has(uid)) continue;
      photos.set(uid,null);
      get(ref(db,'users/'+uid+'/photoId')).then(s=>{
        const id=s.val(); photos.set(uid,id);
        if (!id || !list.isConnected) return;
        const el = [...list.querySelectorAll('.mail-face:not(.present)')].find(e=>e.dataset.contact===uid);
        if (el) el.innerHTML=avatar({nick:el.textContent,photoId:id});
      }).catch(()=>{});
    }
  });
  const draw = s => {
    if (!list.isConnected) return;
    rows = [];
    s.forEach(c => { if (c.key!==me.uid) rows.push({...c.val(),uid:c.key}); });
    rows.sort((a,b)=>(b.ts||0)-(a.ts||0));
    render();
  };
  search.oninput=render;
  msgsCtl={toggle:()=>{msgEdit=!msgEdit;render();}};
  pageSubs.push(()=>{observer.disconnect();msgsCtl=null;msgEdit=false;});
  live.inbox=draw;
  live.online=render;
  if (inboxSnapshot) draw(inboxSnapshot);
}
async function report(uid, nick) {
  const why = prompt(`${nick} haqqında şikayət: səbəbi yaz`);
  if (!why || !why.trim()) return;
  await push(ref(db, 'reports'), { from: me.uid, fromNick: me.nick, to: uid, toNick: nick, why: why.trim().slice(0, 200), ts: serverTimestamp() });
  toast('Şikayət adminə göndərildi');
}

/* ---------- Profil ---------- */
const COVERS = {
  gece: ['Gecə', 'linear-gradient(135deg,#1a1440,#3b2a7a 55%,#0d0a18)'],
  qizil: ['Qızıl', 'linear-gradient(135deg,#3a2a0c,#b08a3e 55%,#1a1405)'],
  benovse: ['Bənövşə', 'linear-gradient(135deg,#2a0f3d,#8a3fd1 55%,#140820)'],
  okean: ['Okean', 'linear-gradient(135deg,#06263a,#1f7fa8 55%,#051520)'],
  gul: ['Gül', 'linear-gradient(135deg,#3d0f22,#d14a7a 55%,#1e0812)'],
  mese: ['Meşə', 'linear-gradient(135deg,#0c2a1c,#2f8a5a 55%,#06140d)'],
  qurub: ['Qürub', 'linear-gradient(135deg,#3a1206,#e0703a 50%,#5a1a3a)'],
};
const MOODS = ['😊', '😎', '🥰', '😴', '🤔', '😢', '🎧', '☕', '🔥', '❤️', '🎮', '🌙'];
const daysSince = (ts) => Math.max(1, Math.floor((nowMs() - (ts || nowMs())) / 864e5) + 1);
async function profile(uid) {
  uid = uid || me.uid;
  const own = uid === me.uid;
  setWhere('Profil');
  let u = null, on = null, fr = null, ign = false, gifts = [], showGifts = false, visits = [], edit = false, favs = [], frCount = null, listeningRoom=null, listeningKey='', listeningOff=null;
  const syncListening=()=>{
    const id=u&&on?.room&&(own||isAdmin||!premiumHidden(u,nowMs()))&&/^[A-Za-z0-9_-]{1,128}$/.test(on.room)?on.room:'';
    if(id===listeningKey)return;listeningOff?.();listeningOff=null;listeningKey=id;listeningRoom=null;
    if(!id)return;listeningOff=onValue(ref(db,'rooms/'+id),s=>{if(listeningKey!==id)return;const v=s.val();listeningRoom=v&&(!v.private||own||isAdmin||v.owner===me.uid)?v:null;if(u&&!edit)draw();},()=>{listeningRoom=null;if(u&&!edit)draw();});
  };
  recordVisit(uid);
  const draw = () => {
    if (!u) { $app.innerHTML = top('profile') + '<div class="empty">İstifadəçi tapılmadı</div>'; return; }
    const visibleOn=own||isAdmin||!premiumHidden(u,nowMs())?on:null;
    const playing=visibleOn&&listeningRoom&&listeningRoom.now&&!listeningRoom.now.paused?listeningRoom.now:null;
    const songVid=musicProfileVid(u.song?.vid);
    const cat = giftCat();
    const byType = {}; gifts.forEach((g) => { byType[g.type] = (byType[g.type] || 0) + 1; });
    const cover = COVERS[u.cover] || COVERS.gece;
    const frIc = fr === 'ok' ? ['✓', 'Dostsunuz', 'frdel'] : fr === 'sent' ? ['⏳', 'Göndərilib', 'frdel'] : fr === 'got' ? ['🤝', 'Qəbul et', 'frok'] : ['➕', 'Dost ol', 'fradd'];
    const stats = [[I.online, frCount ?? '…', 'Dost'], [giftIcon,gifts.length,'Hədiyyə'], [cupIcon,u.wins||0,'Qələbə']];
    const opened = new Set([...$app.querySelectorAll('.profile-night details[open]')].map(d=>d.dataset.panel));
    const panel = (key,icon,label,html) => `<details class="profile-fold" data-panel="${key}" ${opened.has(key)?'open':''}><summary>${svg(icon)}${label}</summary><div>${html}</div></details>`;
    const privateView=!own&&!isAdmin&&premiumActive(u,'private',nowMs());
    const meta = [!privateView&&u.city ? esc(u.city) : '', !privateView&&u.age ? esc(u.age) + ' yaş' : '', u.sex === 'Q' ? 'Qadın' : 'Kişi'].filter(Boolean).join(' · ');
    $app.innerHTML = nightHeader(false, own) + `
    <div class="page profile-night music-soul" style="padding-top:0">
      <div class="pcard">
        <div class="pcover ${enabled('appearance')?appearanceClass(u,'cover'):''}" style="background:${cover[1]}"><div class="pcover-pat ${!u.cover || u.cover === 'gece' ? 'profile-baku' : ''}">${songVid?`<img class="soul-cover-art" src="https://i.ytimg.com/vi/${songVid}/hqdefault.jpg" alt="" loading="lazy">`:""}</div>${u.mood&&(!u.moodExpires||u.moodExpires>nowMs()) ? `<span class="pmood" title="Əhval">${esc(u.mood)}</span>` : ''}
        </div>
        <div class="pav">${avatar(u, 'big')}
          ${own && !edit ? `<button class="profile-camera" data-act="photochoose" aria-label="Profil şəkli seç">${svg('<path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/>')}</button>` : ''}</div>
        <div class="pbody ${premiumClass(u,'profileBg',nowMs())} aur-look" data-look="${u.auroraLook?.palette==='winner'&&u.auroraLook.winnerMonth===new Date(nowMs()+4*3600000).toISOString().slice(0,7)?'winner':['aurora','ocean','rose','night'].includes(u.auroraLook?.palette)?u.auroraLook.palette:'default'}" style="${premiumColor(premiumActive(u,'infoColor',nowMs()))?'--premium-info:'+premiumActive(u,'infoColor',nowMs()):''}">
          <h1 class="pnick">${nickHtml(u, uid, false)} ${esc(u.auroraLook?.symbol||"")} ${esc(premiumActive(u,'sign',nowMs())||'')}</h1>
          ${u.premiumPartner?`<a class="premium-partner" href="#profile/${esc(u.premiumPartner.uid)}">💍 ${esc(u.premiumPartner.nick)}</a>`:''}
          ${premiumActive(u,'status',nowMs())||u.status ? `<div class="pstatus">“${esc(premiumActive(u,'status',nowMs())||u.status)}”</div>` : ''}
          <div class="small muted">${meta}</div>${zodTag(u) ? `<div>${zodTag(u)}</div>` : ''}
          <div class="pon ${visibleOn ? 'on' : ''}">${visibleOn ? 'Onlayn' + (visibleOn.where ? ' · ' + esc(visibleOn.where) : '') : 'Oflayn'}</div>
          ${own ? `<div class="soul-own-actions"><button class="profile-edit" data-act="pedit">${svg(pencilIcon)}${edit?'Bağla':'Profili redaktə et'}</button><a class="profile-edit soul-secondary" href="#shop">Premium</a><a class="profile-edit soul-secondary" href="#profileplus">Musiqi kartı</a><a class="profile-edit soul-secondary" href="#album/${esc(uid)}">Albom</a><a class="profile-edit soul-secondary" href="#collection">Kolleksiya</a>${settings.clubFeatures?.appearance!==false?'<a href="#appearance" class="profile-edit soul-secondary">Effektlər</a>':''}</div>` : ''}
          <div class="pstats">${stats.map(([ic,v,l])=>`<div>${svg(ic)}<b>${v}</b><span>${l}</span></div>`).join('')}</div>
        </div>
      </div>
      ${visibleOn&&listeningRoom&&listeningKey ? `<a href="#room/${esc(listeningKey)}" class="soul-listening">${playing&&musicProfileVid(playing.vid)?`<img src="https://i.ytimg.com/vi/${musicProfileVid(playing.vid)}/mqdefault.jpg" alt="" loading="lazy">`:`<span class="soul-listening-icon">${svg('<path d="M3 14v-3a9 9 0 0 1 18 0v3M3 13h4v7H3zM17 13h4v7h-4z"/>')}</span>`}<div class="grow"><small>${playing?'İndi dinləyir':'Musiqi otağında'}</small><b>${esc(playing?.title||listeningRoom.name||'Musiqi otağı')}</b></div><span class="soul-join">Qoşul ›</span></a>` : ''}
      ${!own ? `
      ${ign ? '<div class="card pad small" style="color:#f0c46a">Bu istifadəçini iqnor etmisən: sənə yaza bilmir.</div>' : ''}
      <div class="aur-tabs"><a class="btn ghost sm" href="#album/${esc(uid)}">📷 Albom</a><a class="btn ghost sm" href="#collection/${esc(uid)}">🎁 Əşya hədiyyə et</a></div><div class="pacts">
        <a href="#chat/${uid}" class="pact gold"><span>💬</span>Yaz</a>
        <button class="pact" data-act="${frIc[2]}" data-uid="${uid}" data-nick="${esc(u.nick)}"><span>${frIc[0]}</span>${frIc[1]}</button>
        <button class="pact" data-act="giftpick"><span>🎁</span>Hədiyyə</button><a class="pact" href="#giftspro/${esc(uid)}"><span>💎</span>Bal / VIP</a>
        <button class="pact" data-act="balto" data-nick="${esc(u.nick)}"><span>💸</span>Bal</button>
      </div>
      ${showGifts ? `<div class="card" style="overflow:hidden"><div class="ttl">Hədiyyə seç <span>balın: ${fmtBal(me.bal)}</span></div>
        ${Object.keys(cat).length ? `<div class="gpick">${Object.entries(cat).map(([k, g]) => `<button class="gitem" data-act="giftsend" data-type="${k}" data-uid="${uid}" data-nick="${esc(u.nick)}" ${(me.bal || 0) < g.bal ? 'disabled' : ''}><span>${esc(g.icon)}</span><b>${esc(g.name)}</b><i>${fmtBal(g.bal)}</i></button>`).join('')}</div>` : '<div class="empty">Hədiyyə kataloqu hələ boşdur</div>'}</div>` : ''}` : ''}
      ${own && edit ? `
      <form class="card pad" data-form="profedit" style="display:flex;flex-direction:column;gap:12px">
        <b>✏️ Profilini bəzə</b>
        <label class="f">Status<input class="inp" name="s" maxlength="60" value="${esc(u.status || '')}" placeholder="Məs. Darıxıram"></label>
        <label class="f">Haqqımda<textarea class="inp" name="b" maxlength="160" rows="3" placeholder="Özün haqqında bir-iki söz…" style="height:auto;padding:10px;resize:none">${esc(u.bio || '')}</textarea></label>
        <label class="f">Şəhər<input class="inp" name="c" maxlength="30" value="${esc(u.city || '')}" placeholder="Məs. Bakı"></label>
        <div class="f" style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:600;color:#c3cad8">Əhval
          <div class="row" style="gap:6px;flex-wrap:wrap" id="pmoods">${['', ...MOODS].map((m) => `<button type="button" class="chip ${(u.mood || '') === m ? 'on' : ''}" data-act="pmood" data-v="${m}">${m || '✕'}</button>`).join('')}</div></div>
        <div class="f" style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:600;color:#c3cad8">Bürcün
          <div class="row" style="gap:6px;flex-wrap:wrap" id="pzods">${[[-1, '✕'], ...ZOD.map((z, i) => [i, z[1] + ' ' + z[0]])].map(([i, l]) => `<button type="button" class="chip ${(zodOk(u.zod) ? u.zod : -1) === i ? 'on' : ''}" data-act="pzod" data-v="${i}">${l}</button>`).join('')}</div></div>
        <div class="f" style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:600;color:#c3cad8">Örtük rəngi
          <div class="row" style="gap:8px;flex-wrap:wrap" id="pcovers">${Object.entries(COVERS).map(([k, [n, g]]) => `<button type="button" class="pcv ${(u.cover || 'gece') === k ? 'on' : ''}" data-act="pcover" data-v="${k}" style="background:${g}" aria-label="${n}"></button>`).join('')}</div></div>
        <button class="btn gold">Yadda saxla</button>
      </form>` : ''}
      ${u.auroraLook?.games?.length?`<div class="card pad club-stack"><b>🎮 Sevimli oyunlar</b>${u.auroraLook.games.filter(k=>Object.hasOwn(AURORA_GAMES,k)).map(k=>`<a class="btn ghost sm" href="#arcade/${k}">${esc(AURORA_GAMES[k])}</a>`).join("")}</div>`:""}${u.auroraLook?.gesture&&u.auroraLook.gesture!=="none"?`<div class="card pad aur-gesture-avatar" data-gesture="${esc(u.auroraLook.gesture)}">${u.auroraLook.gesture==="heart"?"💜":u.auroraLook.gesture==="dance"?"🎵":"👋"}</div>`:""}${u.auroraProfile&&(u.auroraProfile.greeting||u.auroraProfile.genre||u.auroraProfile.artists)?`<div class="card pad club-stack"><b>🎧 Musiqi zövqü</b>${u.auroraProfile.greeting?`<p class="aur-plain">${esc(u.auroraProfile.greeting)}</p>`:""}${u.auroraProfile.genre?`<small>${esc(({pop:'Pop',rap:'Rep',rock:'Rok',jazz:'Caz',mugham:'Muğam',electronic:'Elektron',classic:'Klassik',other:'Digər'})[u.auroraProfile.genre]||'Digər')}</small>`:""}${u.auroraProfile.artists?`<p class="aur-plain">${esc(u.auroraProfile.artists)}</p>`:""}</div>`:""}
      ${songVid ? `<div class="soul-section-title">Sevimli mahnı</div><div class="psong">
        <div class="record"><img src="https://i.ytimg.com/vi/${songVid}/mqdefault.jpg" alt="" loading="lazy"></div>
        <div class="grow" style="min-width:0"><b>${esc(u.song.title || 'Mahnı')}</b><span>YouTube · Sevimli</span></div>
        <a class="song-play" href="https://youtu.be/${songVid}" target="_blank" rel="noopener" aria-label="YouTube-da dinlə">▶</a>
        ${own ? '<button class="chip" data-act="psongx" aria-label="Sevdiyim mahnını sil">✕</button>' : ''}</div>`
        : own ? `<div class="card" style="overflow:hidden"><div class="ttl">🎵 Sevdiyin mahnı <span>sevimlilərindən seç</span></div>${favs.length ? favs.slice(0, 8).map((f) => `<button class="person" data-act="psong" data-vid="${esc(f.vid)}" data-title="${esc(f.title)}" style="width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);color:var(--text)"><span>🎵</span><span class="grow small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.title)}</span><span class="small" style="color:var(--gold-t)">Seç</span></button>`).join('') : '<div class="empty small">Musiqi otağında mahnıya ❤️ bas, burada görünəcək</div>'}</div>` : ''}
      ${u.bio ? `<div class="card pad"><div class="small muted" style="margin-bottom:4px">Haqqında</div><div style="line-height:1.5;white-space:pre-wrap">${esc(u.bio)}</div></div>` : ''}
      ${panel('gifts',giftIcon,own?'Hədiyyələrim':'Hədiyyələr',(gifts.length ? `<div class="card" style="overflow:hidden"><div class="ttl">🎁 Hədiyyə rəfi <span>${gifts.length}</span></div>
        <div class="gshelf">${Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<div class="gs"><span>${esc(cat[t]?.icon || '🎁')}</span>${n > 1 ? `<b>×${n}</b>` : ''}</div>`).join('')}</div>
        ${gifts.slice(0, 4).map((g) => `<div class="person small"><span style="font-size:18px">${esc(cat[g.type]?.icon || '🎁')}</span><span class="grow"><a href="#profile/${g.from}">${esc(g.fromNick)}</a> göndərib</span><span class="muted">${tm(g.ts)}</span></div>`).join('')}</div>` : '') || '<div class="empty">Hələ hədiyyə yoxdur.</div>')}
      ${own ? panel('visits',eyeIcon,'Profilimə baxanlar',visitsCard(visits)) : ''}
      ${panel('settings',settingsIcon,own?'Ayarlar':'Profil məlumatları',`
      ${own && !edit ? `<div class="photo-options"><button data-act="photochoose">${u.photoId ? 'Şəkli dəyiş' : 'Profil şəkli yüklə'}</button>${u.photoId ? '<button data-act="photoremove">Şəkli sil</button>' : ''}</div>` : ''}
      ${own && !u.photoId ? `<button class="card pad avbtn" data-act="avaopen">${avatar({ nick: u.nick, ava: u.ava })}<div class="grow" style="text-align:left"><b>🎨 ${avaOk(u.ava) ? 'Avatarını dəyiş' : 'Öz cizgi avatarını yarat'}</b><div class="small muted">Saç, göz, aksesuar, paltar seç</div></div><span style="color:var(--gold-t)">›</span></button><div id="avaslot"></div>` : ''}
      <div class="card list" style="overflow:hidden;font-size:13px">
        <div><span class="muted">ID</span><b>${u.id || '—'}</b></div>
        <div><span class="muted">Qoşulub</span><b>${u.created ? new Date(u.created).toLocaleDateString('az') : '—'}</b></div>
        ${own || isAdmin ? `<div><span class="muted">Bal</span><b>${fmtBal(u.bal)}</b></div><div><span class="muted">AZN</span><b>${azn(u.azn)}</b></div>` : ''}
        ${own ? `<div><span class="muted">UID (admin üçün)</span><span class="small" style="word-break:break-all;text-align:right">${esc(uid)}</span></div>` : ''}
      </div>
      ${own ? `<button class="btn ghost" data-act="mypassopen" style="width:100%">🔑 Şifrəni dəyiş</button>
      <form class="card pad" data-form="mypass" id="mypass" style="display:none;flex-direction:column;gap:10px">
        <label class="f">Köhnə şifrə<input class="inp" name="o" type="password" autocomplete="current-password" required></label>
        <label class="f">Yeni şifrə<input class="inp" name="n" type="password" minlength="6" autocomplete="new-password" required></label>
        <label class="f">Yeni şifrə (təkrar)<input class="inp" name="n2" type="password" minlength="6" autocomplete="new-password" required></label>
        <button class="btn gold">Dəyiş</button></form>
      <div class="grid2"><a class="btn ghost" href="#friends">Dostlarım</a><button class="btn ghost" data-act="logout">Çıxış</button></div>`
        : `<div class="row" style="justify-content:center;gap:18px"><button class="linkbtn" data-act="${ign ? 'unignore' : 'ignore'}" data-uid="${uid}" data-nick="${esc(u.nick)}">${ign ? 'İqnordan çıxar' : '🚫 İqnor et'}</button><button class="linkbtn" data-act="report" data-uid="${uid}" data-nick="${esc(u.nick)}" style="color:var(--red)">⚑ Şikayət et</button></div>`}
      `)}
    </div>`;
    if (avaDraft) { const sl = document.getElementById('avaslot'); if (sl) sl.innerHTML = avaBuilderHtml(); }
  };
  let pend = {};
  profileCtl = {
    toggleGifts: () => { showGifts = !showGifts; draw(); },
    edit: () => { edit = !edit; pend = {}; draw(); },
    zod: (v, el) => { pend.zod = +v; document.querySelectorAll('#pzods .chip').forEach((b) => b.classList.toggle('on', b === el)); },
    mood: (v, el) => { pend.mood = v; document.querySelectorAll('#pmoods .chip').forEach((b) => b.classList.toggle('on', b === el)); },
    cover: (v, el) => { pend.cover = v; document.querySelectorAll('#pcovers .pcv').forEach((b) => b.classList.toggle('on', b === el)); document.querySelector('.pcover').style.background = COVERS[v][1]; document.querySelector('.pcover-pat').classList.toggle('profile-baku',v==='gece'); },
    save: async (f) => {
      try {
        if('mood' in pend)await clubApi('extra:moodSet',{mood:pend.mood||''});
        await update(ref(db, 'users/' + me.uid), { status: clean(f.s.value).slice(0, 60) || null, bio: clean(f.b.value).slice(0, 160) || null, city: clean(f.c.value).slice(0, 30) || null, ...('cover' in pend ? { cover: pend.cover } : {}), ...('zod' in pend ? { zod: pend.zod >= 0 ? pend.zod : null } : {}) });
        edit = false; toast('✅ Profil yeniləndi'); draw();
      } catch (e) { toast(errText(e)); }
    },
    song: (vid, title) => set(ref(db, `users/${me.uid}/song`), { vid, title: String(title).slice(0, 120) }).then(() => toast('🎵 Sevdiyin mahnı seçildi')).catch((e) => toast(errText(e))),
    songx: () => remove(ref(db, `users/${me.uid}/song`)).catch(() => {}),
  };
  pageSubs.push(() => { listeningOff?.();listeningOff=null;listeningKey='';profileCtl = null; avaDraft = null; });
  live.any = () => { if (u && !edit) draw(); };
  watch(ref(db, 'users/' + uid), (s) => { u = s.val(); syncListening(); if (!edit) draw(); });
  watch(ref(db, 'online/' + uid), (s) => { on = s.val(); syncListening(); if (u && !edit) draw(); });
  watch(query(ref(db, 'gifts/' + uid), limitToLast(200)), (s) => { gifts = []; s.forEach((c) => { gifts.push(c.val()); }); gifts.reverse(); if (u && !edit) draw(); });
  if (own) {
    watch(query(ref(db, 'visits/' + uid), orderByChild('ts'), limitToLast(20)), (s) => { visits = []; s.forEach((c) => { visits.push({ uid: c.key, ...c.val() }); }); visits.reverse(); if (u && !edit) draw(); });
    watch(ref(db, 'favs/' + uid), (s) => { favs = []; s.forEach((c) => { favs.push({ vid: c.key, ...c.val() }); }); favs.reverse(); if (u && !edit) draw(); });
  } else {
    watch(ref(db, `friends/${me.uid}/${uid}`), (s) => { fr = s.val(); if (u) draw(); });
    watch(ref(db, `ignore/${me.uid}/${uid}`), (s) => { ign = s.exists(); if (u) draw(); });
  }
  watch(ref(db, 'friends/' + uid), (s) => { let n = 0; s.forEach((c) => { if (c.val() === 'ok') n++; }); frCount = n; if (u && !edit) draw(); });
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
    effect(g.icon+' Hədiyyə göndərildi!', 'gift'); toast(`${g.icon} Hədiyyə göndərildi!`); addXp(5); bumpStat('gift'); progress('gift');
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
  if (on && !confirm(`${nick} iqnor edilsin? O sənə mesaj yaza bilməyəcək.`)) return;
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
      .map(([k, l, n]) => `<button data-act="ftab" data-v="${k}" class="${friendsTab === k ? 'on' : ''}" style="height:44px;font-size:12px">${l} (${n})</button>`).join('');
    const row = (uid, right) => { const u = users[uid] || { nick: ig[uid] || '…' }; return `<div class="person">${avatar(u, '', !!onl[uid])}<div class="grow"><a href="#profile/${uid}">${nickHtml(u, uid, false)}</a><div class="small muted">${onl[uid] ? 'online · ' + esc(onl[uid].where || '') : 'Oflayn'}</div></div>${right}</div>`; };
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

/* ---------- Oyunlar: Domino “Telefon” və Uzun nərd ---------- */
const GT = { domino: { n: 'Domino “Telefon”', ic: '🁡' }, nard: { n: 'Uzun nərd', ic: '🎲' }, bura: { n: 'Bura', ic: '🃏' } };
let tNew = { type: 'domino', size: 2, target: 365 };
let tableCtl = null;
const gid = () => Math.random().toString(36).slice(2, 10);
const seatsOf = (T) => { const s = T?.seats || {}; return Array.from({ length: T?.size || 2 }, (_, i) => s[i] || null); };

function games() {
  setWhere('Oyunlar');
  const types = { domino: 'Domino', nard: 'Uzun nərd', bura: 'Bura' };
  const icons = { domino: ['⚂⚄','⚅⚁'], nard: ['⚄','⚂'], bura: ['A♥','K♠','Q♦'] };
  let filter = 'all', tables = [];
  $app.innerHTML = nightHeader(false) + `
    <section class="lobby">
      <h1>Oyunlar</h1>
      <div class="aur-tabs"><a class="btn ghost" href="#creator">Öz oyununu yarat</a><a class="btn ghost" href="#groups">Komandalar</a></div><div class="club-game-grid">${Object.entries({...GAME_NAMES,...AURORA_GAMES}).map(([id,n])=>`<a class="card pad" href="#arcade/${id}"><b>${({xo:'✕ ○',dama:'♛',word:'🔤',quiz:'🧠',mafia:'🕵️',pool:'🎱',...GAME_ICONS})[id]}</b><span>${esc(n)}</span><small>Solo</small></a>`).join('')}</div>
      <div class="lobby-tabs">
        <button data-view="open" aria-pressed="true">Açıq masalar</button>
        <button data-view="new" aria-pressed="false">Yeni masa</button>
      </div>
      <div class="lobby-open">
        <div class="lobby-filters">
          ${Object.entries({all:'Hamısı', ...types}).map(([key,label]) =>
            `<button data-filter="${key}" aria-pressed="${key==='all'}">${label}</button>`).join('')}
        </div>
        <div id="tl" aria-live="polite"><div class="empty">Yüklənir…</div></div>
        <button class="lobby-create" data-view="new">+ Masa aç</button>
      </div>
      <form data-form="tnew" hidden>
        <div id="topt"></div>
        <button class="lobby-create" type="submit">+ Masa aç</button>
      </form>
    </section>`;
  const lobby = $app.querySelector('.lobby');
  const list = lobby.querySelector('#tl');
  function renderTables() {
    const shown = tables.filter(t => tableEnabled(settings,t.type)&&(filter === 'all' || t.type === filter));
    list.innerHTML = shown.map(t => {
      const names = seatsOf(t).filter(Boolean).map(x => esc(x.nick)).join(', ');
      const status = t.st && t.st.phase !== 'over' ? 'Oynanılır' : t.n >= t.size ? 'Dolu' : '';
      const extra = t.type === 'domino' ? ' · '+esc(t.target)+'-ə qədər' : t.type === 'bura' ? ' · '+esc(t.target)+' raund' : '';
      return `<a class="lobby-table" href="#table/${esc(t.id)}">
        <span aria-hidden="true" class="pieces ${t.type}">${icons[t.type].map(x=>`<i>${x}</i>`).join('')}</span>
        <span class="lobby-info"><strong>${types[t.type]}</strong>
          <span>${svg(I.user)}${names || '—'}</span>
          <small>${svg(I.online)}${t.n}/${t.size}${extra}</small>
        </span>
        <b class="${status?'busy':''}">${status || 'Otur'}</b>
      </a>`;
    }).join('') || '<div class="empty">Hələ masa yoxdur. İlk masanı sən aç!</div>';
  }
  lobby.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.filter) {
      filter = btn.dataset.filter;
      lobby.querySelectorAll('[data-filter]').forEach(b => b.setAttribute('aria-pressed', b === btn));
      renderTables();
    }
    if (btn.dataset.view) {
      const creating = btn.dataset.view === 'new';
      lobby.querySelector('.lobby-open').hidden = creating;
      lobby.querySelector('form').hidden = !creating;
      lobby.querySelectorAll('.lobby-tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === btn.dataset.view));
      if (creating) {
        if (filter !== 'all' && filter !== tNew.type) tNew = {type:filter, size:2, target:filter==='bura'?5:365};
        drawTOpts();
        lobby.querySelector('form').scrollIntoView({block:'nearest'});
      }
    }
  });
  watch(query(ref(db, 'tables'), orderByChild('created'), limitToLast(40)), s => {
    tables = [];
    s.forEach(c => {
      const v = c.val();
      if (!Object.hasOwn(types, v.type)) return;
      const n = seatsOf(v).filter(Boolean).length;
      if (n || v.owner === me.uid) tables.push({...v, id:c.key, n});
    });
    tables.reverse();
    renderTables();
  });
}
function drawTOpts() {
  const available=Object.keys(GT).filter(k=>tableEnabled(settings,k));if(available.length&&!available.includes(tNew.type))tNew={type:available[0],size:2,target:available[0]==='bura'?5:365};
  const el = document.getElementById('topt'); if (!el) return;
  const ch = (k, v, l) => `<button type="button" class="chip ${tNew[k] === v ? 'on' : ''}" data-act="tsel" data-k="${k}" data-v="${v}">${l}</button>`;
  el.innerHTML = `<div class="row" style="gap:6px;flex-wrap:wrap">${ch('type', 'domino', '🁡 Domino')}${ch('type', 'nard', '🎲 Uzun nərd')}${ch('type', 'bura', '🃏 Bura')}</div>
    ${tNew.type === 'domino' ? `<div class="row" style="gap:6px;flex-wrap:wrap"><span class="small muted" style="width:70px">Oyunçu</span>${ch('size', 2, '2 nəfər')}${ch('size', 4, '4 nəfər (2-yə 2)')}</div>
    <div class="row" style="gap:6px;flex-wrap:wrap"><span class="small muted" style="width:70px">Hesab</span>${ch('target', 101, '101')}${ch('target', 165, '165')}${ch('target', 365, '365')}</div>` : tNew.type === 'bura' ? `<div class="row" style="gap:6px;flex-wrap:wrap"><span class="small muted" style="width:70px">Oyunçu</span>${ch('size', 2, '2')}${ch('size', 3, '3')}${ch('size', 4, '4 nəfər')}</div>
    <div class="row" style="gap:6px;flex-wrap:wrap"><span class="small muted" style="width:70px">Qalib</span>${ch('target', 3, '3 raund')}${ch('target', 5, '5 raund')}${ch('target', 7, '7 raund')}</div>` : '<div class="small muted">2 nəfərlik, ağ və qara daşlar</div>'}`;
}
async function newTable() {
  if(!featureAllowed('table_create')||!tableEnabled(settings,tNew.type))return toast('Bu oyun bağlıdır');
  const size = tNew.type === 'nard' ? 2 : tNew.size;
  try {
    const r = await push(ref(db, 'tables'), { type: tNew.type, size, target: tNew.type === 'nard' ? 1 : tNew.target, owner: me.uid, ownerNick: me.nick, created: serverTimestamp(), seats: { 0: { uid: me.uid, nick: me.nick } } });
    location.hash = '#table/' + r.key;
  } catch (e) { toast(errText(e)); }
}

/* ---- Domino məntiqi ---- */
const r5 = (x) => Math.round(x / 5) * 5;
const toArr = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.keys(x).sort((a, b) => a - b).map((k) => x[k]) : []);
const tiles = (x) => toArr(x).map((t) => toArr(t));
function dNorm(st) {
  st.line = tiles(st.line); st.up = tiles(st.up); st.down = tiles(st.down); st.bazar = tiles(st.bazar);
  const h = st.hands || {}; st.hands = {}; for (let i = 0; i < st.size; i++) st.hands[i] = tiles(h[i]);
  st.score = [st.score?.[0] || 0, st.score?.[1] || 0];
  if (st.sp === undefined) st.sp = -1;
  return st;
}
function dDeal(size, target, score, starter, round) {
  const d = []; for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) d.push([a, b]);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  const hands = {}; for (let i = 0; i < size; i++) hands[i] = d.splice(0, 7);
  if (starter == null) {
    starter = 0; let best = 99;
    for (let i = 0; i < size; i++) for (const t of hands[i]) if (t[0] === t[1]) { const k = t[0] === 0 ? 7 : t[0]; if (k < best) { best = k; starter = i; } }
  }
  return { g: 'domino', id: gid(), size, target, phase: 'play', hands, bazar: size === 2 ? d : [], line: [], sp: -1, up: [], down: [], turn: starter, passes: 0, score: score || [0, 0], round: round || 1, msg: 'Yeni raund başladı' };
}
function dEnds(st) {
  const L = st.line, n = L.length;
  if (!n) return [{ e: 'C' }];
  const out = [{ e: 'L', v: L[0][0] }, { e: 'R', v: L[n - 1][1] }];
  if (st.sp > 0 && st.sp < n - 1) {
    const sv = L[st.sp][0];
    out.push({ e: 'U', v: st.up.length ? st.up[st.up.length - 1][1] : sv }, { e: 'D', v: st.down.length ? st.down[st.down.length - 1][1] : sv });
  }
  return out;
}
const dFits = (t, e) => e.e === 'C' || t[0] === e.v || t[1] === e.v;
const dCanAny = (st, hand) => hand.some((t) => dEnds(st).some((e) => dFits(t, e)));
function dPlace(st, t, e) {
  const dbl = t[0] === t[1];
  if (e.e === 'C') { st.line = [[t[0], t[1]]]; st.sp = dbl ? 0 : -1; return; }
  const o = t[0] === e.v ? t[1] : t[0];
  if (e.e === 'L') { st.line.unshift([o, e.v]); if (st.sp >= 0) st.sp++; else if (dbl) st.sp = 0; }
  else if (e.e === 'R') { st.line.push([e.v, o]); if (st.sp < 0 && dbl) st.sp = st.line.length - 1; }
  else if (e.e === 'U') st.up.push([e.v, o]);
  else st.down.push([e.v, o]);
}
function dSum(st) {
  const L = st.line, n = L.length; if (!n) return 0;
  if (n === 1) return L[0][0] + L[0][1];
  const v = (t, k) => (t[0] === t[1] ? 2 * t[k] : t[k]);
  let s = v(L[0], 0) + v(L[n - 1], 1);
  if (st.up.length) s += v(st.up[st.up.length - 1], 1);
  if (st.down.length) s += v(st.down[st.down.length - 1], 1);
  return s;
}
function dEndRound(st, outSeat) {
  const pip = (i) => st.hands[i].reduce((a, t) => a + t[0] + t[1], 0);
  const tp = [0, 0]; for (let i = 0; i < st.size; i++) tp[i % 2] += pip(i);
  let w = -1, pts = 0;
  if (outSeat != null) { w = outSeat % 2; pts = r5(tp[1 - w]); st.next = outSeat; }
  else if (tp[0] !== tp[1]) {
    w = tp[0] < tp[1] ? 0 : 1; pts = r5(tp[1 - w]);
    let b = null; for (let i = 0; i < st.size; i++) if (i % 2 === w && (b === null || pip(i) < pip(b))) b = i; st.next = b;
  } else st.next = (st.turn + 1) % st.size;
  if (w >= 0) st.score[w] += pts;
  st.rw = { w, pts, blocked: outSeat == null };
  st.phase = w >= 0 && st.score[w] >= st.target ? 'over' : 'roundEnd';
  if (st.phase === 'over') st.winner = w;
}

/* ---- Uzun nərd məntiqi ---- */
const NOTHER = { w: 'b', b: 'w' };
const nAbs = (col, rel) => (col === 'w' ? rel : (rel + 12) % 24);
const nCnt = (st, col, rel) => { const v = st.b[nAbs(col, rel)] || 0; return col === 'w' ? Math.max(0, v) : Math.max(0, -v); };
function nNorm(st) { st.b = Array.from({ length: 24 }, (_, i) => (st.b && st.b[i]) || 0); st.left = toArr(st.left); if (st.dice) st.dice = toArr(st.dice); st.off = { w: st.off?.w || 0, b: st.off?.b || 0 }; st.first = { w: st.first?.w ?? 1, b: st.first?.b ?? 1 }; st.head = st.head || 0; return st; }
function nNew() { const b = Array(24).fill(0); b[0] = 15; b[12] = -15; return { g: 'nard', id: gid(), b, off: { w: 0, b: 0 }, turn: Math.random() < 0.5 ? 'w' : 'b', phase: 'roll', dice: null, left: [], head: 0, hd: 1, first: { w: 1, b: 1 }, msg: 'Oyun başladı' }; }
function nClone(st) { return { ...st, b: st.b.slice(), left: st.left.slice(), off: { ...st.off }, first: { ...st.first } }; }
function nApply(st, col, m) {
  const s = nClone(st), sg = col === 'w' ? 1 : -1;
  s.b[nAbs(col, m.from)] -= sg;
  if (m.to === 'off') s.off[col]++; else s.b[nAbs(col, m.to)] += sg;
  if (m.from === 0) s.head++;
  s.left.splice(s.left.indexOf(m.d), 1);
  return s;
}
function nPrimeBad(st, col) {
  const o = NOTHER[col], rs = [];
  for (let a = 0; a < 24; a++) { const v = st.b[a]; if ((col === 'w' && v > 0) || (col === 'b' && v < 0)) rs.push(nAbs(o, a)); }
  rs.sort((x, y) => x - y);
  let run = 1;
  for (let i = 1; i <= rs.length; i++) {
    if (i < rs.length && rs[i] === rs[i - 1] + 1) { run++; continue; }
    if (run >= 6) { const end = rs[i - 1]; let ahead = st.off[o] > 0; for (let r = end + 1; r < 24 && !ahead; r++) if (nCnt(st, o, r)) ahead = true; if (!ahead) return true; }
    run = 1;
  }
  return false;
}
function nSingles(st, col, d) {
  const out = [], o = NOTHER[col];
  let home = st.off[col]; for (let r = 18; r < 24; r++) home += nCnt(st, col, r);
  const allHome = home === 15;
  for (let r = 0; r < 24; r++) {
    if (!nCnt(st, col, r)) continue;
    if (r === 0 && st.head >= (st.hd || 1)) continue;
    const to = r + d;
    if (to < 24) { const a = nAbs(col, to); const v = st.b[a]; if ((col === 'w' && v < 0) || (col === 'b' && v > 0)) continue; out.push({ from: r, to, d }); }
    else if (allHome) {
      if (to === 24) out.push({ from: r, to: 'off', d });
      else { let behind = false; for (let q = 18; q < r; q++) if (nCnt(st, col, q)) { behind = true; break; } if (!behind) out.push({ from: r, to: 'off', d }); }
    }
  }
  return out.filter((m) => !nPrimeBad(nApply(st, col, m), col));
}
function nMaxUse(st, col, memo = new Map()) {
  if (!st.left.length) return 0;
  const key = st.b.join(',') + '|' + st.left.join('') + '|' + st.head + '|' + st.off[col];
  if (memo.has(key)) return memo.get(key);
  let best = 0;
  for (const d of [...new Set(st.left)]) {
    for (const m of nSingles(st, col, d)) { best = Math.max(best, 1 + nMaxUse(nApply(st, col, m), col, memo)); if (best === st.left.length) break; }
    if (best === st.left.length) break;
  }
  memo.set(key, best); return best;
}
function nLegal(st, col) {
  const memo = new Map(), M = nMaxUse(st, col, memo); if (!M) return [];
  let c = [];
  for (const d of [...new Set(st.left)]) for (const m of nSingles(st, col, d)) if (1 + nMaxUse(nApply(st, col, m), col, memo) === M) c.push(m);
  if (M === 1 && st.left.length === 2 && st.left[0] !== st.left[1]) { const hi = Math.max(...st.left); if (c.some((m) => m.d === hi)) c = c.filter((m) => m.d === hi); }
  return c;
}
function nEndTurn(st, col) { st.turn = NOTHER[col]; st.phase = 'roll'; st.left = []; st.first[col] = 0; st.head = 0; st.hd = 1; }

/* ---- Bura məntiqi ---- */
const BR = ['6', '7', '8', '9', 'J', 'Q', 'K', 'T', 'A']; // T = 10, A-dan sonra ən böyük
const BPTS = { A: 11, T: 10, K: 4, Q: 3, J: 2 };
const BSUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
const BRN = { T: '10', J: 'V', Q: 'D', K: 'K', A: 'T' }; // Azərbaycanca: Valet, Dama, Kral, Tuz
const bPts = (c) => BPTS[c[0]] || 0;
const bSum = (cs) => cs.reduce((a, c) => a + bPts(c), 0);
const bBeats = (x, y, tr) => (x[1] === y[1] ? BR.indexOf(x[0]) > BR.indexOf(y[0]) : x[1] === tr);
function bCovers(cards, target, tr) {
  if (cards.length !== target.length) return false;
  const perm = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perm([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
  return perm(cards).some((p) => p.every((c, i) => bBeats(c, target[i], tr)));
}
function bNorm(st) {
  st.deck = toArr(st.deck); const h = st.hands || {}, tk = st.taken || {}; st.hands = {}; st.taken = {};
  for (let i = 0; i < st.size; i++) { st.hands[i] = toArr(h[i]); st.taken[i] = toArr(tk[i]); }
  st.wins = Array.from({ length: st.size }, (_, i) => (st.wins && st.wins[i]) || 0);
  st.plays = toArr(st.plays).map((p) => ({ ...p, c: toArr(p.c) }));
  return st;
}
function bDeal(size, target, wins, leader, round) {
  const d = []; for (const s of 'shdc') for (const r of BR) d.push(r + s);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  const hands = {}; for (let i = 0; i < size; i++) hands[i] = d.splice(0, 3);
  const trumpCard = d[d.length - 1];
  return { g: 'bura', id: gid(), size, target, phase: 'play', deck: d, trump: trumpCard[1], trumpCard, hands, taken: {}, wins: wins || Array(size).fill(0), plays: [], leader: leader ?? 0, best: null, turn: leader ?? 0, round: round || 1, msg: `Kozır: ${BSUIT[trumpCard[1]]}` };
}
function bEndRound(st, w, why) {
  st.wins[w] += 1; st.rw = { w, why }; st.next = w;
  st.phase = st.wins[w] >= st.target ? 'over' : 'roundEnd'; if (st.phase === 'over') st.winner = w;
}
function bResolve(st) {
  const w = st.best; const all = st.plays.flatMap((p) => p.c);
  st.taken[w] = st.taken[w].concat(all);
  st.msg = `${st.nicks?.[w] || ''} aldı (+${bSum(all)})`;
  st.plays = []; st.best = null; st.leader = w; st.turn = w;
  for (let k = 0; k < st.size; k++) { const i = (w + k) % st.size; while (st.hands[i].length < 3 && st.deck.length) st.hands[i].push(st.deck.shift()); }
  if (!st.hands[w].length) {
    let b = 0; for (let i = 1; i < st.size; i++) if (bSum(st.taken[i]) > bSum(st.taken[b])) b = i;
    bEndRound(st, b, 'ən çox xal');
  }
}

/* ---- Domino daşı (SVG) ---- */
const PIPS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dHalf = (n) => `<svg viewBox="0 0 30 30" aria-hidden="true">${PIPS[n].map((k) => `<circle cx="${7 + (k % 3) * 8}" cy="${7 + Math.floor(k / 3) * 8}" r="3.1"/>`).join('')}</svg>`;
const dTile = (t, vert, cls = '', attrs = '') => `<span class="dt ${vert ? 'v' : ''} ${cls}" ${attrs} aria-label="${t[0]}|${t[1]}"><i>${dHalf(t[0])}</i><i>${dHalf(t[1])}</i></span>`;

/* ---- Masa səhifəsi ---- */
async function table(tid) {
  let T = (await get(ref(db, 'tables/' + tid))).val();
  if (!T) { toast('Masa tapılmadı'); location.hash = '#games'; return; }
  if(!tableEnabled(settings,T.type)){toast('Bu oyun bağlıdır');location.hash='#games';return;}
  setWhere('Oyunlar: ' + (GT[T.type]?.n || ''));
  $app.innerHTML = top('') + strip(`${GT[T.type].ic} ${GT[T.type].n}`, T.type === 'domino' ? `${T.size} nəfər · ${T.target}` : T.type === 'bura' ? `${T.size} nəfər · ${T.target} raund` : '') + `<div class="page" style="gap:10px">
    <div class="card" id="tseats"></div>
    <div class="card pad" id="tboard" style="overflow-x:auto"></div>
    <div class="card pad" id="thand"></div>
    <div class="card" style="overflow:hidden"><div class="ttl">💬 Masa söhbəti</div>
      <div id="tch" style="max-height:220px;min-height:80px;overflow-y:auto;padding:10px 14px;font-size:13px;display:flex;flex-direction:column;gap:6px"></div>
      <form class="row" data-form="tchat" data-tid="${tid}" style="padding:0 10px 10px;gap:8px"><label class="grow"><span class="hide">Mesaj</span><input class="inp" name="t" maxlength="300" placeholder="Yaz…" autocomplete="off"></label><button class="btn gold" data-keep>Göndər</button></form></div>
    <div class="card" style="overflow:hidden"><div class="ttl">🎧 Musiqi <span>hamı eyni mahnını eşidir</span></div>
      <div id="tmw" style="display:none;justify-content:center;padding-top:10px"><div id="tyt"></div></div>
      <div id="tmi" style="padding:10px 14px"></div>
      <form class="row" data-form="yts" style="padding:0 10px 10px;gap:8px"><label class="grow"><span class="hide">Mahnı axtar</span><input class="inp" name="q" placeholder="Mahnı axtar və ya YouTube linki…" autocomplete="off"></label><button class="btn gl">Axtar</button></form>
      <div id="yr" style="padding:0 10px 10px;display:flex;flex-direction:column;gap:8px"></div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">🎤 Səsli söhbət</div><div id="vbox"></div><div id="vaud" hidden></div></div>
    <div class="row" style="gap:8px"><button class="btn ghost grow" data-act="tleave">Masadan çıx</button><a class="btn ghost grow" href="#games">Bütün masalar</a><button class="btn ghost" data-act="sfx" aria-label="Oyun səsləri" style="width:48px;padding:0;font-size:18px">${sfxOn ? '🔊' : '🔇'}</button></div>
    ${T.owner === me.uid || isAdmin ? '<button class="btn red sm" data-act="tdel" style="align-self:center">Masanı bağla</button>' : ''}
  </div>`;

  let sel = null, rewarded = null;
  const mySeat = () => seatsOf(T).findIndex((s) => s && s.uid === me.uid);
  const music = tableMusic(tid);
  const voice = voiceRoom('t_' + tid, (on) => music.duck(on));

  const nickAt = (i) => seatsOf(T)[i]?.nick || '—';
  function drawSeats() {
    const el = document.getElementById('tseats'); if (!el) return;
    const st = T.st, seats = seatsOf(T), my = mySeat();
    const running = st && st.phase !== 'over';
    const seatHtml = (s, i) => {
      const turn = running && st.turn === (T.type === 'nard' ? (i === 0 ? 'w' : 'b') : i);
      const extra = T.type === 'nard' ? (i === 0 ? '⚪ Ağ' : '⚫ Qara') + (st ? ` · çıxıb ${st.off?.[i === 0 ? 'w' : 'b'] || 0}/15` : '')
        : T.type === 'bura' ? (st ? `${toArr(st.hands?.[i]).length} kart · 🏆 ${st.wins?.[i] || 0}` : '')
        : (st?.hands ? `${toArr(st.hands[i]).length} daş` : (T.size === 4 ? (i % 2 ? 'B komandası' : 'A komandası') : ''));
      return `<div class="row" style="gap:10px;padding:8px 14px;${turn ? 'background:#2a2414' : ''}">
        <span style="width:22px;text-align:center">${turn ? '👉' : i + 1}</span>
        ${s?.bot ? '<span class="grow" style="font-weight:700;color:#9fd8ff">🤖 Bot <span class="tag botag">bot</span></span>' : s ? `<a href="#profile/${s.uid}" class="grow" style="color:var(--text);font-weight:700">${esc(s.nick)}${s.uid === me.uid ? ' <span class="small muted">(sən)</span>' : ''}</a>` : '<span class="grow muted">Boş yer</span>'}
        <span class="small muted">${extra}</span>
        ${!s && my < 0 && !running ? `<button class="btn gold sm" data-act="tsit" data-i="${i}">Otur</button>` : ''}
        ${!s && my >= 0 && !running ? `<button class="btn gl sm" data-act="tbot" data-i="${i}">🤖 Bot əlavə et</button>` : ''}
        ${s?.bot && my >= 0 && !running ? `<button class="chip" data-act="tbotx" data-i="${i}" aria-label="Botu çıxar">✕</button>` : ''}</div>`;
    };
    let score = '';
    if (T.type === 'domino' && st) {
      const nm = (w) => (T.size === 4 ? `${esc(nickAt(w))} + ${esc(nickAt(w + 2))}` : esc(nickAt(w)));
      score = `<div class="row" style="padding:10px 14px;gap:10px;border-top:1px solid var(--line)"><div class="grow small"><b style="font-size:16px;color:var(--gold-t)">${st.score?.[0] || 0}</b> ${nm(0)}</div><span class="small muted">${st.round || 1}-ci raund · ${T.target}</span><div class="grow small" style="text-align:right">${nm(1)} <b style="font-size:16px;color:var(--gold-t)">${st.score?.[1] || 0}</b></div></div>`;
    }
    const full = seats.every(Boolean);
    const startBtn = my >= 0 && !running && full ? `<div class="pad" style="padding-top:0"><button class="btn gold" style="width:100%" data-act="tstart">${st ? '🔁 Yenidən oyna' : '▶ Oyunu başlat'}</button></div>` : (!running && !full ? '<div class="small muted pad" style="padding-top:0">Masa dolanda oyun başlayacaq</div>' : '');
    const botNote = seats.some((x) => x?.bot) ? '<div class="small muted" style="padding:0 14px 10px">🤖 Botla oyunda bal mükafatı verilmir.</div>' : '';
    el.innerHTML = seats.map(seatHtml).join('') + score + botNote + startBtn;
  }

  function drawDomino() {
    const bEl = document.getElementById('tboard'), hEl = document.getElementById('thand'); if (!bEl) return;
    const st = T.st ? dNorm(JSON.parse(JSON.stringify(T.st))) : null, my = mySeat();
    if (!st) { bEl.innerHTML = '<div class="empty">Oyun hələ başlamayıb</div>'; hEl.innerHTML = '<div class="small muted">“Telefon”: ilk qoşa daş telefon olur, dörd tərəfdən daş qoşmaq olar. Açıq ucların cəmi 5-ə bölünəndə xal yazılır.</div>'; return; }
    const sp = st.sp, L = st.line;
    const u = 26; // daşın əsas ölçüsü; sığmasa bütün masa kiçildilir (fitDomino)
    bEl.innerHTML = `<div class="small muted" style="margin-bottom:8px">${esc(st.msg || '')}</div>
      <div class="dfelt">${CXDECOR}${L.length ? dLayout(st, u) : '<span class="dempty">Masa boşdur — ilk daşı qoy</span>'}</div>
      <div class="row small" style="margin-top:8px;gap:12px"><span>Uclar cəmi: <b style="color:var(--gold-t)">${dSum(st)}</b></span>${st.size === 2 ? `<span class="muted">Bazar: ${st.bazar.length}</span>` : ''}</div>`;
    fitDomino();
    if (st.phase !== 'play') {
      const r = st.rw || {}, wn = r.w < 0 ? 'Heç kim' : T.size === 4 ? `${nickAt(r.w)} + ${nickAt(r.w + 2)}` : nickAt(r.w);
      const mineWon = my >= 0 && r.w === my % 2;
      hEl.innerHTML = st.phase === 'over'
        ? `<div style="text-align:center;font-size:18px;font-weight:800;color:var(--gold-t)">🏆 Qalib: ${esc(wn)}</div><div class="small muted" style="text-align:center">Hesab ${st.score[0]} : ${st.score[1]}</div>`
        : `<div style="text-align:center"><b>${r.blocked ? '🐟 Balıq! Oyun bağlandı. ' : ''}${esc(wn)}</b> ${r.pts ? `+${r.pts} xal` : ''}</div>${my >= 0 ? '<button class="btn gold" style="width:100%;margin-top:10px" data-act="dnext">Növbəti raund ›</button>' : ''}`;
      if (st.phase === 'over' && mineWon && rewarded !== st.id) { rewarded = st.id; tWin(30, 'domino'); }
      return;
    }
    if (my < 0) { hEl.innerHTML = `<div class="small muted">Tamaşaçısan · Növbə: <b>${esc(nickAt(st.turn))}</b></div>`; return; }
    const hand = st.hands[my], myTurn = st.turn === my, ends = dEnds(st), can = dCanAny(st, hand);
    if (sel !== null && (!hand[sel] || !myTurn)) sel = null;
    const selEnds = sel !== null ? ends.filter((e) => dFits(hand[sel], e)) : [];
    const EN = { L: '⬅ Sol', R: 'Sağ ➡', U: '⬆ Yuxarı', D: '⬇ Aşağı', C: 'Qoy' };
    hEl.innerHTML = `<div class="row" style="margin-bottom:10px"><b class="grow" style="color:${myTurn ? 'var(--gold-t)' : 'var(--text)'}">${myTurn ? 'Sənin növbən' : 'Növbə: ' + esc(nickAt(st.turn))}</b><span class="small muted">${hand.length} daş</span></div>
      <div class="dhand">${hand.map((t, i) => { const ok = myTurn && ends.some((e) => dFits(t, e)); return dTile(t, true, `big ${ok ? 'ok' : myTurn ? 'dim' : ''} ${sel === i ? 'sel' : ''}`, `data-act="dtile" data-i="${i}" role="button" tabindex="0"`); }).join('')}</div>
      ${selEnds.length > 1 ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:10px"><span class="small muted">Hara qoyulsun?</span>${selEnds.map((e) => `<button class="btn gold sm" data-act="dend" data-e="${e.e}">${EN[e.e]}</button>`).join('')}</div>` : ''}
      ${myTurn && !can ? (st.size === 2 && st.bazar.length ? '<button class="btn gl" style="width:100%;margin-top:10px" data-act="ddraw">Bazardan götür</button>' : '<button class="btn gl" style="width:100%;margin-top:10px" data-act="dpass">Keç (oynaya bilmirəm)</button>') : ''}`;
  }
  async function dAct(kind, i, end, seat = mySeat(), nick = me.nick) {
    const my = seat; if (my < 0) return;
    try {
      await runTransaction(ref(db, `tables/${tid}/st`), (cur) => {
        if (!cur) return;
        const st = dNorm(cur); if (st.phase !== 'play' || st.turn !== my) return;
        const hand = st.hands[my];
        if (kind === 'play') {
          const t = hand[i]; if (!t) return;
          const e = dEnds(st).find((x) => x.e === end && dFits(t, x)); if (!e) return;
          dPlace(st, t, e); hand.splice(i, 1); st.passes = 0;
          const s = dSum(st); st.msg = `${nick}: ${t[0]}|${t[1]}`;
          if (s > 0 && s % 5 === 0) { st.score[my % 2] += s; st.msg += ` · +${s} xal 🎉`; if (st.score[my % 2] >= st.target) { st.rw = { w: my % 2, pts: s }; st.phase = 'over'; st.winner = my % 2; return st; } }
          if (!hand.length) dEndRound(st, my); else st.turn = (my + 1) % st.size;
        } else if (kind === 'draw') {
          if (st.size !== 2 || !st.bazar.length || dCanAny(st, hand)) return;
          hand.push(st.bazar.shift()); st.msg = `${nick} bazardan götürdü`;
        } else if (kind === 'pass') {
          if (dCanAny(st, hand) || (st.size === 2 && st.bazar.length)) return;
          st.passes = (st.passes || 0) + 1; st.msg = `${nick}: keçdi`;
          if (st.passes >= st.size) dEndRound(st, null); else st.turn = (my + 1) % st.size;
        } else return;
        return st;
      });
    } catch (e) { toast(errText(e)); }
    if (seat === mySeat()) sel = null;
  }

  function drawNard() {
    const bEl = document.getElementById('tboard'), hEl = document.getElementById('thand'); if (!bEl) return;
    const st = T.st ? nNorm(JSON.parse(JSON.stringify(T.st))) : null, my = mySeat(), col = my === 0 ? 'w' : my === 1 ? 'b' : null;
    const view = col || 'w', oc = NOTHER[view];
    const myTurn = st && col && st.turn === col && st.phase === 'move';
    const legal = myTurn ? nLegal(st, col) : [];
    if (sel !== null && !legal.some((m) => m.from === sel)) sel = null;
    const dests = sel !== null ? legal.filter((m) => m.from === sel) : [];
    const b = st ? st.b : (() => { const x = Array(24).fill(0); x[0] = 15; x[12] = -15; return x; })();
    // ölçülər
    const W = Math.max(280, Math.min(520, bEl.clientWidth - 28));
    const pw = Math.floor((W - 12 - 10 - 30 - 6) / 12), ck = Math.min(30, pw - 1), H = ck * 5 + 4;
    const lm = st?.lm || {};
    const cell = (rel, topRow) => {
      const a = nAbs(view, rel), v = b[a], n = Math.abs(v), c = v > 0 ? 'w' : 'b';
      const src = myTurn && legal.some((m) => m.from === rel);
      const dst = dests.some((m) => m.to === rel);
      const step = n <= 5 ? ck : (H - ck) / (n - 1);
      let h = '';
      for (let k = 0; k < n; k++) {
        const last = k === n - 1;
        h += `<i class="ck ${c} ${last && src ? 'can' : ''} ${last && sel === rel ? 'lift' : ''}" style="${topRow ? 'top' : 'bottom'}:${(k * step).toFixed(1)}px">${last && n > 5 ? n : ''}</i>`;
      }
      if (dst) h += `<i class="ck ghost ${view}" style="${topRow ? 'top' : 'bottom'}:${(Math.min(n, 4) * ck).toFixed(1)}px"></i>`;
      const mark = (lm.f === a || lm.t === a) ? 'lm' : '';
      return `<div class="np ${topRow ? 't' : 'b'} ${rel % 2 ? 'c2' : 'c1'} ${mark} ${src || dst ? 'ntp' : ''}" ${src || dst ? `data-act="npt" data-r="${rel}" role="button" aria-label="Xana ${rel + 1}"` : ''}>${h}</div>`;
    };
    const topRels = Array.from({ length: 12 }, (_, i) => 11 - i); // sağ küncdə sənin başın (0)
    const botRels = Array.from({ length: 12 }, (_, i) => 12 + i);
    const half = (rels, t) => `<div class="nhalf">${rels.slice(0, 6).map((r) => cell(r, t)).join('')}<div class="nbar"></div>${rels.slice(6).map((r) => cell(r, t)).join('')}</div>`;
    const PIP = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
    const die = (d, used) => `<span class="dice ${used ? 'used' : ''}">${PIP[d].map((p) => `<i style="grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}"></i>`).join('')}</span>`;
    let diceHtml = '';
    if (st?.dice) {
      const left = st.phase === 'move' && st.turn ? st.left.slice() : [];
      const all = st.dice[0] === st.dice[1] ? [st.dice[0], st.dice[0], st.dice[0], st.dice[0]] : st.dice.slice();
      diceHtml = all.map((d) => { const i = left.indexOf(d); if (i >= 0) { left.splice(i, 1); return die(d, false); } return die(d, st.phase === 'move'); }).join('');
    }
    const canRoll = st && col && st.turn === col && st.phase === 'roll';
    const offTap = dests.some((m) => m.to === 'off');
    const tray = (cc, n, tap) => `<div class="ntray ${tap ? 'ntp' : ''}" ${tap ? 'data-act="noff" role="button" aria-label="Daşı çıxar"' : ''}>${Array.from({ length: n }, () => `<i class="${cc}"></i>`).join('')}<b>${n || ''}</b></div>`;
    bEl.innerHTML = `<div class="small muted" style="margin-bottom:8px;min-height:18px">${esc(st?.msg || 'Oyun hələ başlamayıb')}</div>
      <div class="nboard" style="--ck:${ck}px;--hh:${H}px;--pw:${pw}px">
        <div class="nplay">
          ${half(topRels, true)}
          <div class="nmid">${canRoll ? '<button class="btn gold sm" data-act="nroll">🎲 Zər at</button>' : diceHtml}</div>
          ${half(botRels, false)}
        </div>
        <div class="nside">${tray(oc, st?.off[oc] || 0, false)}${tray(view, st?.off[view] || 0, offTap)}</div>
      </div>`;
    if (!st) { hEl.innerHTML = '<div class="small muted">Uzun nərd: daş vurmaq yoxdur, rəqibin daşı olan xanaya getmək olmur. Başdan hər gedişdə 1 daş götürülür. Daşların yuxarı sağdan başlayır, sola, sonra aşağıdan sağa gedib sağda çıxır.</div>'; return; }
    const turnNick = nickAt(st.turn === 'w' ? 0 : 1);
    if (st.phase === 'over') {
      const wn = nickAt(st.winner === 'w' ? 0 : 1);
      hEl.innerHTML = `<div style="text-align:center;font-size:18px;font-weight:800;color:var(--gold-t)">🏆 Qalib: ${esc(wn)}${st.mars ? ' · MARS!' : ''}</div>`;
      if (col && st.winner === col && rewarded !== st.id) { rewarded = st.id; tWin(st.mars ? 50 : 30, 'nard'); }
      return;
    }
    const mine = col && st.turn === col;
    hEl.innerHTML = `<div class="row" style="gap:10px"><i class="ck ${st.turn}" style="position:static;width:22px;height:22px"></i><b class="grow" style="color:${mine ? 'var(--gold-t)' : 'var(--text)'}">${mine ? 'Sənin növbən' : 'Növbə: ' + esc(turnNick)}</b></div>
      <div class="small muted" style="margin-top:6px">${!col ? 'Tamaşaçısan' : canRoll ? 'Zəri atmaq üçün lövhənin ortasındakı düyməyə bas' : myTurn ? (sel === null ? 'Oynamaq istədiyin daşa toxun (qızılı parlayan)' : offTap ? 'Yaşıl yerə və ya sağdakı çıxış yerinə toxun' : 'Gedəcəyi yerə toxun (yaşıl)') : 'Rəqib oynayır…'}</div>`;
  }
  async function nAct(kind, rel, botCol = null, nick = me.nick) {
    const my = mySeat(), col = botCol || (my === 0 ? 'w' : my === 1 ? 'b' : null); if (!col) return;
    if (kind === 'pt') {
      const st = nNorm(JSON.parse(JSON.stringify(T.st))); const legal = nLegal(st, col);
      if (sel !== null) { const m = legal.find((x) => x.from === sel && x.to === rel); if (m) return nMove(col, m); }
      sel = legal.some((x) => x.from === rel) ? rel : null; drawNard(); return;
    }
    if (kind === 'off') {
      const st = nNorm(JSON.parse(JSON.stringify(T.st))); const ms = nLegal(st, col).filter((x) => (sel === null || x.from === sel) && x.to === 'off').sort((a, b) => a.d - b.d);
      if (ms[0]) nMove(col, ms[0]); return;
    }
    if (kind === 'roll') {
      try {
        await runTransaction(ref(db, `tables/${tid}/st`), (cur) => {
          if (!cur) return; const st = nNorm(cur); if (st.turn !== col || st.phase !== 'roll') return;
          const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6);
          st.dice = [a, b]; st.left = a === b ? [a, a, a, a] : [a, b]; st.head = 0; st.phase = 'move';
          st.hd = st.first[col] && a === b && [3, 4, 6].includes(a) ? 2 : 1;
          st.msg = `${nick}: ${a} və ${b}`;
          if (!nLegal(st, col).length) { st.msg += ' · gediş yoxdur'; nEndTurn(st, col); }
          return st;
        });
      } catch (e) { toast(errText(e)); }
    }
  }
  async function nMove(col, m, nick = me.nick) {
    if (nick === me.nick) sel = null;
    try {
      await runTransaction(ref(db, `tables/${tid}/st`), (cur) => {
        if (!cur) return; let st = nNorm(cur); if (st.turn !== col || st.phase !== 'move') return;
        if (!nLegal(st, col).some((x) => x.from === m.from && x.to === m.to && x.d === m.d)) return;
        const hd = st.hd; st = nApply(st, col, m); st.hd = hd; st.lm = { f: nAbs(col, m.from), t: m.to === 'off' ? -1 : nAbs(col, m.to) };
        if (st.off[col] === 15) { st.phase = 'over'; st.winner = col; st.mars = st.off[NOTHER[col]] === 0; st.msg = `${nick} qalib gəldi!`; return st; }
        if (!st.left.length || !nLegal(st, col).length) nEndTurn(st, col);
        return st;
      });
    } catch (e) { toast(errText(e)); }
  }

  function bCard(c, cls = '', attrs = '') {
    if (!c) return `<span class="pc back ${cls}" ${attrs}></span>`;
    const red = c[1] === 'h' || c[1] === 'd';
    return `<span class="pc ${red ? 'red' : ''} ${cls}" ${attrs} aria-label="${BRN[c[0]] || c[0]}${BSUIT[c[1]]}"><b>${BRN[c[0]] || c[0]}</b><i>${BSUIT[c[1]]}</i></span>`;
  }
  let bsel = [];
  function drawBura() {
    const bEl = document.getElementById('tboard'), hEl = document.getElementById('thand'); if (!bEl) return;
    const st = T.st ? bNorm(JSON.parse(JSON.stringify(T.st))) : null, my = mySeat();
    if (!st) { bEl.innerHTML = '<div class="empty">Oyun hələ başlamayıb</div>'; hEl.innerHTML = '<div class="small muted">Bura: hər kəsə 3 kart, kozır altdakı kartdır. Gələn kartları eyni sayda böyük kartla və ya kozırla vur. 31 xal yığan "Açıram" deyib qazanır. Əlində 3 kozır olsa — "Bura!"</div>'; return; }
    const lead = st.plays[0];
    bEl.innerHTML = `<div class="small muted" style="margin-bottom:8px">${esc(st.msg || '')}</div>
      <div class="row" style="gap:14px;align-items:center">
        <div class="bdeck"><div class="row" style="gap:4px">${st.deck.length > 1 ? bCard(null, 'sm') : ''}${st.deck.length ? bCard(st.trumpCard, 'sm trump') : ''}</div><div class="small muted" style="text-align:center">Kozır <b style="color:${'hd'.includes(st.trump) ? '#ff6b72' : '#fff'};font-size:14px">${BSUIT[st.trump]}</b> · ${st.deck.length}</div></div>
        <div class="grow" style="display:flex;flex-direction:column;gap:8px">${st.plays.length ? st.plays.map((p) => `<div class="row" style="gap:6px"><span class="small" style="width:64px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${st.best === p.s ? 'color:var(--gold-t);font-weight:700' : 'color:var(--dim)'}">${esc(nickAt(p.s))}</span>${p.c.map((c) => bCard(p.k === 'drop' ? null : c, 'sm')).join('')}${p.k === 'drop' ? '<span class="small muted">atdı</span>' : ''}</div>`).join('') : '<div class="small muted">Masa boşdur</div>'}</div>
      </div>`;
    if (st.phase !== 'play') {
      const r = st.rw || {};
      hEl.innerHTML = st.phase === 'over'
        ? `<div style="text-align:center;font-size:18px;font-weight:800;color:var(--gold-t)">🏆 Qalib: ${esc(nickAt(st.winner))}</div>`
        : `<div style="text-align:center"><b>${esc(nickAt(r.w))}</b> raundu qazandı <span class="muted">(${esc(r.why || '')})</span></div>${my >= 0 ? '<button class="btn gold" style="width:100%;margin-top:10px" data-act="bnext">Növbəti raund ›</button>' : ''}`;
      if (st.phase === 'over' && my === st.winner && rewarded !== st.id) { rewarded = st.id; tWin(30, 'bura'); }
      return;
    }
    if (my < 0) { hEl.innerHTML = `<div class="small muted">Tamaşaçısan · Növbə: <b>${esc(nickAt(st.turn))}</b></div>`; return; }
    const hand = st.hands[my], myTurn = st.turn === my, leading = myTurn && !st.plays.length;
    bsel = bsel.filter((i) => i < hand.length);
    const sc = bsel.map((i) => hand[i]);
    const need = lead ? Math.min(lead.c.length, hand.length) : 0;
    const bestCards = st.plays.find((p) => p.s === st.best)?.c || [];
    const canLead = leading && sc.length >= 1 && sc.every((c) => c[1] === sc[0][1]);
    const canBeat = myTurn && !leading && sc.length === need && need === lead.c.length && bCovers(sc, bestCards, st.trump);
    const canDrop = myTurn && !leading && sc.length === need;
    const pts = bSum(st.taken[my]), trumps = hand.filter((c) => c[1] === st.trump).length;
    hEl.innerHTML = `<div class="row" style="margin-bottom:10px;gap:10px"><b class="grow" style="color:${myTurn ? 'var(--gold-t)' : 'var(--text)'}">${leading ? 'Sənin gedişin — kart seç' : myTurn ? `Vur: ${need} kart seç` : 'Növbə: ' + esc(nickAt(st.turn))}</b><span class="small muted">Xalın: <b style="color:var(--gold-t)">${pts}</b></span></div>
      <div class="bhand">${hand.map((c, i) => bCard(c, `big ${bsel.includes(i) ? 'sel' : ''}`, `data-act="bpick" data-i="${i}" role="button" tabindex="0"`)).join('')}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:12px">
        ${leading ? `<button class="btn gold" data-act="blead" ${canLead ? '' : 'disabled'}>Gəl${sc.length ? ` (${sc.length})` : ''}</button>` : ''}
        ${myTurn && !leading ? `<button class="btn gold" data-act="bbeat" ${canBeat ? '' : 'disabled'}>Vur</button><button class="btn ghost" data-act="bdrop" ${canDrop ? '' : 'disabled'}>Atıram (üzü aşağı)</button>` : ''}
        ${leading ? `<button class="btn gl" data-act="bopen">Açıram (31+)</button>` : ''}
        ${leading && trumps === 3 ? '<button class="btn gold" data-act="bbura">🔥 Bura!</button>' : ''}
      </div>
      ${leading ? '<div class="small muted" style="margin-top:8px">Eyni rəngdən 1–3 kart seçib gələ bilərsən</div>' : ''}`;
  }
  async function bAct(kind, seat = mySeat(), pickArr = null, nick = me.nick) {
    const my = seat; if (my < 0) return;
    const nicks = seatsOf(T).map((x) => x?.nick || '');
    const pick = pickArr || bsel.slice();
    try {
      await runTransaction(ref(db, `tables/${tid}/st`), (cur) => {
        if (!cur) return; const st = bNorm(cur); st.nicks = nicks;
        if (kind === 'next') { if (st.phase !== 'roundEnd') return; return bDeal(st.size, st.target, st.wins, st.next ?? 0, (st.round || 1) + 1); }
        if (st.phase !== 'play' || st.turn !== my) return;
        const hand = st.hands[my], cs = pick.map((i) => hand[i]).filter(Boolean);
        const take = () => { st.hands[my] = hand.filter((_, i) => !pick.includes(i)); };
        if (kind === 'lead') {
          if (st.plays.length || !cs.length || !cs.every((c) => c[1] === cs[0][1])) return;
          take(); st.plays = [{ s: my, c: cs, k: 'lead' }]; st.best = my; st.turn = (my + 1) % st.size; st.msg = `${nick} gəldi: ${cs.length} kart`;
        } else if (kind === 'beat' || kind === 'drop') {
          const need = Math.min(st.plays[0]?.c.length || 0, hand.length); if (!st.plays.length || cs.length !== need) return;
          if (kind === 'beat') { const best = st.plays.find((p) => p.s === st.best).c; if (!bCovers(cs, best, st.trump)) return; st.best = my; st.msg = `${nick} vurdu`; }
          else st.msg = `${nick} atdı`;
          take(); st.plays.push({ s: my, c: cs, k: kind });
          const nx = (my + 1) % st.size;
          if (nx === st.leader) bResolve(st); else st.turn = nx;
        } else if (kind === 'open') {
          if (st.plays.length) return;
          const p = bSum(st.taken[my]);
          if (p >= 31) { st.msg = `${nick} açdı: ${p} xal ✅`; bEndRound(st, my, `${p} xal açdı`); }
          else { let b = (my + 1) % st.size; for (let i = 0; i < st.size; i++) if (i !== my && bSum(st.taken[i]) > bSum(st.taken[b])) b = i; st.msg = `${nick} açdı, amma ${p} xal idi ❌`; bEndRound(st, b, `${nick} səhv açdı`); }
        } else if (kind === 'bura') {
          if (st.plays.length || hand.filter((c) => c[1] === st.trump).length !== 3) return;
          st.msg = `${nick}: BURA! 🔥`; bEndRound(st, my, 'Bura — 3 kozır');
        } else return;
        delete st.nicks;
        return st;
      });
    } catch (e) { toast(errText(e)); }
    if (!pickArr) { bsel = []; drawBura(); }
  }
  /* ---- 🤖 Bot oyunçu ---- */
  const hasBot = () => seatsOf(T).some((x) => x?.bot);
  const tWin = (prize, kind) => { if (hasBot()) { toast('🏆 Qalib gəldin! (botla oyunda bal verilmir)'); bumpStat(kind); } else claimWin(prize, {}, kind); };
  const isHost = () => { const h = seatsOf(T).findIndex((x) => x && !x.bot); return h >= 0 && h === mySeat(); };
  let botT = null;
  const BOTNICK = '🤖 Bot';
  function dBot(st, b) {
    const hand = st.hands[b]; let best = null;
    hand.forEach((t, i) => dEnds(st).forEach((e) => {
      if (!dFits(t, e)) return;
      const c = JSON.parse(JSON.stringify(st)); dNorm(c); dPlace(c, t, e); const sm = dSum(c);
      const sc = (sm > 0 && sm % 5 === 0 ? sm * 10 : 0) + (t[0] === t[1] ? 8 : 0) + t[0] + t[1] + Math.random() * 3;
      if (!best || sc > best.sc) best = { sc, i, e: e.e };
    }));
    if (best) return dAct('play', best.i, best.e, b, BOTNICK);
    return dAct(st.size === 2 && st.bazar.length ? 'draw' : 'pass', null, null, b, BOTNICK);
  }
  function nBot(st, col) {
    if (st.phase === 'roll') return nAct('roll', null, col, BOTNICK);
    const legal = nLegal(st, col); if (!legal.length) return;
    let best = null;
    for (const m of legal) {
      const sc = (m.to === 'off' ? 1000 : 0) + (m.from === 0 ? 40 : 0) + (24 - m.from) * 2 + m.d + Math.random() * 4;
      if (!best || sc > best.sc) best = { sc, m };
    }
    return nMove(col, best.m, BOTNICK);
  }
  function bBot(st, b) {
    const hand = st.hands[b], tr = st.trump;
    const val = (c) => BR.indexOf(c[0]) + (c[1] === tr ? 20 : 0) + bPts(c);
    if (!st.plays.length) {
      if (hand.filter((c) => c[1] === tr).length === 3) return bAct('bura', b, [], BOTNICK);
      if (bSum(st.taken[b]) >= 31) return bAct('open', b, [], BOTNICK);
      const order = hand.map((c, i) => i).sort((x, y) => val(hand[x]) - val(hand[y]));
      return bAct('lead', b, [order[0]], BOTNICK);
    }
    const need = Math.min(st.plays[0].c.length, hand.length);
    const target = st.plays.find((p) => p.s === st.best).c;
    const combos = []; const idx = hand.map((_, i) => i);
    const rec = (start, cur) => { if (cur.length === need) { combos.push(cur.slice()); return; } for (let i = start; i < idx.length; i++) { cur.push(i); rec(i + 1, cur); cur.pop(); } };
    rec(0, []);
    const cost = (cb) => cb.reduce((a, i) => a + val(hand[i]), 0);
    const covers = combos.filter((cb) => bCovers(cb.map((i) => hand[i]), target, tr)).sort((x, y) => cost(x) - cost(y));
    const onTable = bSum(st.plays.flatMap((p) => p.c));
    if (covers.length && (onTable >= 4 || cost(covers[0]) < 30 || Math.random() < 0.5)) return bAct('beat', b, covers[0], BOTNICK);
    const cheap = combos.sort((x, y) => cost(x) - cost(y))[0];
    return bAct('drop', b, cheap, BOTNICK);
  }
  function botTick() {
    clearTimeout(botT);
    if (!isHost() || !T.st) return;
    const seats = seatsOf(T), st = JSON.parse(JSON.stringify(T.st));
    let run = null;
    if (T.type === 'domino') { dNorm(st); if (st.phase === 'play' && seats[st.turn]?.bot) run = () => dBot(st, st.turn); }
    else if (T.type === 'nard') { nNorm(st); const i = st.turn === 'w' ? 0 : 1; if ((st.phase === 'roll' || st.phase === 'move') && seats[i]?.bot) run = () => nBot(st, st.turn); }
    else { bNorm(st); if (st.phase === 'play' && seats[st.turn]?.bot) run = () => bBot(st, st.turn); }
    if (run) botT = setTimeout(() => { try { run(); } catch (e) { console.warn('bot', e); } }, 900 + Math.random() * 900);
  }
  pageSubs.push(() => clearTimeout(botT));
  const draw = () => { drawSeats(); if (T.type === 'domino') drawDomino(); else if (T.type === 'bura') drawBura(); else drawNard(); };
  tableCtl = {
    music,
    bot: async (i) => {
      if (mySeat() < 0) return;
      try { const tx = await runTransaction(ref(db, `tables/${tid}/seats/${i}`), (cur) => (cur ? undefined : { uid: 'bot' + i, nick: BOTNICK, bot: true })); if (!tx.committed) toast('Bu yer artıq tutulub'); } catch (e) { toast(errText(e)); }
    },
    botx: async (i) => { if (!seatsOf(T)[i]?.bot || (T.st && T.st.phase !== 'over')) return; try { await set(ref(db, `tables/${tid}/seats/${i}`), null); } catch (e) { toast(errText(e)); } },
    sit: async (i) => {
      if (mySeat() >= 0) return;
      try {
        const tx = await runTransaction(ref(db, `tables/${tid}/seats/${i}`), (cur) => (cur ? undefined : { uid: me.uid, nick: me.nick }));
        if (!tx.committed) toast('Bu yer artıq tutulub');
      } catch (e) { toast(errText(e)); }
    },
    start: async () => {
      if (mySeat() < 0 || !seatsOf(T).every(Boolean)) return;
      const st = T.type === 'domino' ? dDeal(T.size, T.target) : T.type === 'bura' ? bDeal(T.size, T.target) : nNew();
      try { await runTransaction(ref(db, `tables/${tid}/st`), (cur) => (cur && cur.phase !== 'over' ? undefined : st)); } catch (e) { toast(errText(e)); }
    },
    next: async () => {
      try {
        await runTransaction(ref(db, `tables/${tid}/st`), (cur) => {
          if (!cur || cur.phase !== 'roundEnd') return;
          return dDeal(T.size, T.target, [cur.score?.[0] || 0, cur.score?.[1] || 0], cur.next ?? 0, (cur.round || 1) + 1);
        });
      } catch (e) { toast(errText(e)); }
    },
    leave: async () => {
      const my = mySeat();
      if (my >= 0) {
        const running = T.st && T.st.phase !== 'over';
        if (running && !confirm('Oyun gedir. Çıxsan, oyun dayanacaq. Çıxırsan?')) return;
        const left = seatsOf(T).filter((x) => x && !x.bot).length - 1;
        try {
          if (left <= 0) await remove(ref(db, 'tables/' + tid));
          else await update(ref(db, 'tables/' + tid), { ['seats/' + my]: null, ...(running ? { st: null } : {}) });
        } catch (e) { toast(errText(e)); }
        if (running && left > 0) push(ref(db, 'tablechat/' + tid), { uid: me.uid, nick: '🔔', text: `${me.nick} masadan çıxdı, oyun dayandı`, ts: serverTimestamp() }).catch(() => {});
      }
      location.hash = '#games';
    },
    del: async () => { if (!confirm('Masa bağlansın?')) return; try { await remove(ref(db, 'tables/' + tid)); remove(ref(db, 'tablechat/' + tid)).catch(() => {}); location.hash = '#games'; } catch (e) { toast(errText(e)); } },
    bpick: (i) => { bsel = bsel.includes(i) ? bsel.filter((x) => x !== i) : [...bsel, i]; drawBura(); },
    bact: (k) => bAct(k),
    tile: (i) => {
      if (T.type !== 'domino' || !T.st) return;
      const st = dNorm(JSON.parse(JSON.stringify(T.st))), my = mySeat(); if (st.turn !== my || st.phase !== 'play') return;
      const t = st.hands[my][i]; if (!t) return;
      const es = dEnds(st).filter((e) => dFits(t, e));
      if (!es.length) return toast('Bu daş heç yerə uymur');
      if (es.length === 1) return dAct('play', i, es[0].e);
      sel = sel === i ? null : i; drawDomino();
    },
    end: (e) => { if (sel !== null) dAct('play', sel, e); },
    draw: () => dAct('draw'), pass: () => dAct('pass'),
    npt: (r) => nAct('pt', r), noff: () => nAct('off'), roll: () => nAct('roll'),
    voice,
  };
  pageSubs.push(() => { tableCtl = null; });

  watch(ref(db, 'tables/' + tid), (s) => {
    if (!s.exists()) { toast('Masa bağlandı'); location.hash = '#games'; return; }
    const prevTurn = T?.st?.turn, prevSt = T?.st; T = s.val();
    const fxKind = tableSfx(T.type, prevSt, T.st);
    const my = mySeat();
    if (T.st && T.st.phase !== 'over' && T.st.turn !== prevTurn && my >= 0 && (T.type === 'domino' ? T.st.turn === my : T.st.turn === (my === 0 ? 'w' : 'b')) && navigator.vibrate) navigator.vibrate(60);
    draw();
    botTick();
    if (fxKind === 'shuffle') dominoShuffleAnim();
    else if (fxKind === 'dice') document.querySelectorAll('.nmid .dice').forEach((d, i) => { d.style.animationDelay = i * 60 + 'ms'; d.classList.add('roll'); });
  });
  watch(query(ref(db, 'tablechat/' + tid), limitToLast(40)), (s) => {
    const el = document.getElementById('tch'); if (!el) return;
    const arr = []; s.forEach((c) => { arr.push(c.val()); });
    el.innerHTML = arr.length ? arr.map((m) => `<div><b style="color:var(--gold-t)">${esc(m.nick)}:</b> ${esc(m.text)}</div>`).join('') : '<div class="muted small">Hələ mesaj yoxdur</div>';
    el.scrollTop = el.scrollHeight;
  });
}
async function sendTableChat(f) {
  const text = clean(f.t.value.trim()).slice(0, 300); if (!text) return;
  f.t.value = '';
  try { await push(ref(db, 'tablechat/' + f.dataset.tid), { uid: me.uid, nick: me.nick, text, ts: serverTimestamp() }); } catch (e) { toast(errText(e)); }
}

/* ---- Masada birgə musiqi ---- */
function tableMusic(tid) {
  let now = null, player = null, ready = false, loaded = null, on = false, ducked = false;
  const pos = () => Math.max(0, (nowMs() - (now?.startAt || 0)) / 1000);
  const draw = () => {
    const el = document.getElementById('tmi'); if (!el) return;
    el.innerHTML = now ? `<div class="row" style="gap:10px"><div class="grow" style="min-width:0"><div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(now.title)}</div><div class="small muted">${esc(now.by)} qoydu</div></div>
      <button class="btn ${on ? 'ghost' : 'gold'} sm" data-act="tmon">${on ? '🔇 Məndə söndür' : '▶ Dinlə'}</button><button class="btn ghost sm" data-act="tmstop" aria-label="Hamı üçün dayandır">⏹</button></div>`
      : '<div class="small muted">Mahnı yoxdur. Aşağıdan axtarıb qoy, masadakı hər kəs eşidəcək.</div>';
    const w = document.getElementById('tmw'); if (w) w.style.display = now && on ? 'flex' : 'none';
  };
  const sync = () => {
    draw();
    if (!ready || !player) return;
    if (!now || !on) { if (loaded) { try { player.stopVideo(); } catch (e) {} loaded = null; } return; }
    if (loaded !== now.vid) { loaded = now.vid; player.loadVideoById({ videoId: now.vid, startSeconds: pos() }); return; }
    if (Math.abs(player.getCurrentTime() - pos()) > 4) player.seekTo(pos(), true);
    const s = player.getPlayerState(); if (s !== 1 && s !== 3) player.playVideo();
  };
  watch(ref(db, `tables/${tid}/music`), (s) => { now = s.val(); sync(); });
  loadYT().then(() => {
    if (!document.getElementById('tyt')) return;
    player = new YT.Player('tyt', {
      width: 200, height: 200, playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady: () => { ready = true; try { player.setVolume(ducked ? 30 : 100); } catch (e) {} sync(); },
        onStateChange: (e) => { if (e.data === 0 && now) { const v = now.vid; runTransaction(ref(db, `tables/${tid}/music`), (c) => (c && c.vid === v ? null : undefined)).catch(() => {}); } },
      },
    });
    pageSubs.push(() => { try { player.destroy(); } catch (e) {} });
  });
  const t = setInterval(sync, 3000); pageSubs.push(() => clearInterval(t));
  return {
    add: async (it) => { on = true; try { await set(ref(db, `tables/${tid}/music`), { vid: it.vid, title: it.title, by: me.nick, startAt: nowMs() + 1500 }); toast('🎧 Mahnı qoyuldu'); } catch (e) { toast(errText(e)); } sync(); },
    toggle: () => { on = !on; sync(); if (on && player && ready) try { player.playVideo(); } catch (e) {} },
    stop: () => remove(ref(db, `tables/${tid}/music`)).catch(() => {}),
    duck: (v) => { ducked = v; try { player?.setVolume(v ? 30 : 100); } catch (e) {} },
  };
}

/* ---------- Səviyyə (XP), nişanlar, statistika ---------- */
const lvl = (xp) => Math.floor(Math.sqrt((xp || 0) / 5)) + 1;
const lvlXp = (L) => 5 * (L - 1) * (L - 1); // bu səviyyənin başlanğıcı
let xpPending = 0, xpTimer = null, xpLast = 0;
function addXp(n) {
  return; // səviyyə sistemi söndürülüb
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
  return [];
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
  return; // gündəlik tapşırıqlar söndürülüb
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
  return '';
  const d = daily();
  const L = lvl(me.xp), cur = (me.xp || 0) - lvlXp(L), need = lvlXp(L + 1) - lvlXp(L);
  return `<div class="card pad" style="display:flex;flex-direction:column;gap:10px">
    <div class="row"><b style="font-size:15px" class="grow">⭐ Səviyyə ${L}</b><span class="small muted">${me.xp || 0} XP · növbəti: ${lvlXp(L + 1)}</span></div>
    <div class="bar"><i style="width:${Math.min(100, (cur / need) * 100)}%"></i></div>
    <div class="row" style="margin-top:4px"><b class="grow">📋 Gündəlik tapşırıqlar</b><a href="#wheel" class="btn gl sm">🎡 Bəxt çarxı${me.lastSpin === dayKey() ? '' : ' <span class="unread" style="margin-left:4px">1</span>'}</a></div>
    ${DAILY.map((t) => { const v = Math.min(d[t.k] || 0, t.n), ok = v >= t.n, done = d.done?.[t.k];
      return `<div class="row small" style="gap:10px"><span style="width:18px">${done ? '✅' : ok ? '🎁' : '⬜'}</span><span class="grow">${t.t} <span class="muted">(${v}/${t.n})</span></span>
        ${done ? '<span class="muted">alındı</span>' : ok ? `<button class="btn gold sm" data-act="dclaim" data-k="${t.k}">+${t.r} bal</button>` : `<span class="muted">+${t.r}</span>`}</div>`; }).join('')}
  </div>`;
}

/* ---------- Bəxt çarxı ---------- */
const WHEEL = [{ t: '+10 bal', v: 10 }, { t: 'Boş', v: 0 }, { t: '+30 bal', v: 30 }, { t: '+40 bal', v: 40 }, { t: '+20 bal', v: 20 }, { t: 'Boş', v: 0 }, { t: '+50 bal', v: 50 }, { t: '+15 bal', v: 15 }];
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
        ${WHEEL.map((w, i) => `<div style="position:absolute;left:50%;top:50%;transform:rotate(${i * seg + seg / 2}deg) translateY(-110px) rotate(90deg);transform-origin:0 0;font-weight:800;font-size:12px;color:${w.v || w.xp ? '#ecd294' : '#8b94a7'};white-space:nowrap;margin-left:-26px">${w.t}</div>`).join('')}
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
  set(ref(db, `visits/${uid}/${me.uid}`), { nick: me.nick, sex: me.sex || 'K', ts: serverTimestamp(), ...(avaOk(me.ava) ? { ava: me.ava } : {}) }).catch(() => {});
}
function visitsCard(list) {
  if (!list.length) return '<div class="card pad small muted">Hələ profilinə baxan olmayıb.</div>';
  const today = list.filter((v) => v.ts && new Date(v.ts).toDateString() === new Date(nowMs()).toDateString()).length;
  const head = `<div class="ttl">👣 Profilimə baxanlar <span>bu gün ${today} · cəmi ${list.length}</span></div>`;
  if (!isVip(me)) {
    return `<div class="card" style="overflow:hidden">${head}<div class="vblur">${list.slice(0, 4).map((v) => `<div class="person">${avatar({ nick: '?' })}<span class="grow nick">●●●●●●</span><span class="small muted">${tm(v.ts)}</span></div>`).join('')}</div>
      <a href="#shop" class="vlock">👑 Kimin baxdığını görmək üçün <b>VIP</b> al</a></div>`;
  }
  return `<div class="card" style="overflow:hidden">${head}
    ${list.slice(0, 20).map((v) => `<a class="person" href="#profile/${v.uid}" style="color:var(--text)">${avatar({ nick: v.nick, ava: v.ava })}<span class="grow nick" style="color:${v.sex === 'Q' ? 'var(--q)' : 'var(--k)'}">${esc(v.nick)}</span><span class="small muted">${tm(v.ts)}</span></a>`).join('')}</div>`;
}

/* ---------- Tanışlıq (kartlar) ---------- */
let meetTab = 'cards', meetSex = null;
function meet() {
  setWhere('Tanışlıq');
  if (!meetSex) meetSex = me.sex === 'Q' ? 'K' : 'Q';
  $app.innerHTML = socialHeading('Tanışlıq', 'Yeni insanlarla tanış ol') + `
    <div class="tabs"><button data-act="mtab" data-v="cards" class="${meetTab === 'cards' ? 'on' : ''}">Kartlar</button><button data-act="mtab" data-v="match" class="${meetTab === 'match' ? 'on' : ''}">Uyğunluqlar (<span id="mmc">0</span>)</button></div>
    <div id="mbody"><div class="empty">Yüklənir…</div></div></div>`;
  let users = [], mine = {}, matches = {}, onl = presenceSnapshot?.val() || {};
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
    el.innerHTML = `<div class="tabs" style="margin-bottom:10px">${[['Q', 'Qadınlar'], ['K', 'Kişilər'], ['all', 'Hamısı']].map(([k, l]) => `<button data-act="msex" data-v="${k}" class="${meetSex === k ? 'on' : ''}" style="height:42px;font-size:13px">${l}</button>`).join('')}</div>` +
      (!u ? '<div class="card empty">Hələlik başqa kart yoxdur. Sonra yenə bax!</div>' : `
      <div class="card meetcard" id="mcard">
        <div class="mc-top">${avatar(u,'big')}${onl[u.uid] ? '<i class="mc-on">● Onlayn</i>' : ''}</div>
        <div class="pad" style="display:flex;flex-direction:column;gap:6px">
          <div style="font-size:19px">${nickHtml(u, u.uid, false)}</div>
          <div class="muted">${[u.city && esc(u.city), u.age && esc(u.age)+' yaş', u.sex==='Q'?'Qadın':'Kişi'].filter(Boolean).join(' · ')}</div>
          ${u.status ? `<div style="font-size:14px">“${esc(u.status)}”</div>` : ''}
          <div class="row" style="gap:6px;flex-wrap:wrap">${badgesOf(u).map(([ic, n]) => `<span class="tag gold" style="margin:0">${ic} ${n}</span>`).join('')}</div>
        </div></div>
      <div class="row" style="justify-content:center;gap:28px;margin-top:12px">
        <button class="mbtn" data-act="mpass" data-uid="${u.uid}" aria-label="Keç">✕</button>
        <a class="mbtn" href="#profile/${u.uid}" aria-label="Profil" style="font-size:19px">👤</a>
        <button class="mbtn like" data-act="mlike" data-uid="${u.uid}" data-nick="${esc(u.nick)}" aria-label="Bəyən">❤</button>
      </div><div class="note" style="margin-top:8px">Bəyənmək üçün sağa, keçmək üçün sola sürüşdür.</div>`);
    const card = document.getElementById('mcard'); if (!card) return;
    let sx = null, dx = 0;
    card.addEventListener('pointerdown', (e) => { sx = e.clientX; dx = 0; card.setPointerCapture(e.pointerId); card.style.transition = 'none'; });
    card.addEventListener('pointermove', (e) => { if (sx === null) return; dx = e.clientX - sx; card.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`; });
    card.addEventListener('pointercancel', () => { sx=null; dx=0; card.style.transition=''; card.style.transform=''; });
    card.addEventListener('pointerup', () => { card.style.transition = ''; if (dx > 100) meetCtl.like(u.uid, u.nick); else if (dx < -100) meetCtl.pass(u.uid); else card.style.transform = ''; sx = null; });
  };
  meetCtl = {
    tab: (v) => {
      meetTab = v;
      $app.querySelectorAll('[data-act="mtab"]').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
      draw();
    }, sex: (v) => { meetSex = v; draw(); },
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
  get(query(ref(db, 'users'), orderByChild('created'), limitToLast(300))).then((s) => { users = []; s.forEach((c) => { users.push({ uid: c.key, ...c.val() }); }); draw(); });
  get(ref(db, 'likes/' + me.uid)).then((s) => { mine = s.val() || {}; draw(); }).catch(() => {});
  watch(ref(db, 'matches/' + me.uid), (s) => { matches = s.val() || {}; draw(); });
  watch(ref(db, 'online'), (s) => { onl = s.val() || {}; });
}
let meetCtl = null;

/* ---------- Şəxsi yazışma (səsli mesaj, reaksiya, cavab, yazır…, oxundu) ---------- */
const REACTS = ['❤️', '😂', '👍', '😮', '😢', '🔥'];
async function chat(other) {
  if (!other || other === me.uid) return home();
  if (other === CXBOT) return botChat();
  setWhere('Mesajlar');
  const os = await get(ref(db, 'users/' + other));
  if (!os.exists()) { toast('İstifadəçi tapılmadı'); return msgs(); }
  const o = os.val();
  const cid = [me.uid, other].sort().join('_');
  let list = [], seenOther = 0, typingOther = 0, sel = null, replyTo = null, rec = null, pin = null, nextFx = null, nextOnce = false, xOpen = false, opened = new Set(), known = null;
  $app.innerHTML = top('msgs') + `
  <div class="thread">
    <div class="head"><a href="#msgs" class="btn ghost sm" aria-label="Geri" style="width:40px;padding:0">‹</a>${avatar(o)}
      <div class="grow"><span id="aur-chatnick">${nickHtml(o, other)}</span><div class="small" id="ost" style="color:var(--dim)">…</div></div>
      <button type="button" class="btn ghost sm" id="aur-alias" aria-label="Söhbət adı">✎</button><button class="btn ghost sm" data-act="report" data-uid="${other}" data-nick="${esc(o.nick)}">Şikayət</button></div>
    <div class="aur-chatlinks"><a href="#pairalbum/${esc(other)}">📷 Albom</a><a href="#planmsg/${esc(other)}">⏰ Planlı mesaj</a></div><div id="pinbar"></div>
    <div class="body" id="tb"><div class="empty">Yüklənir…</div></div>
    <div id="typb"></div>
    <div id="rbarq"></div><div id="xbar"></div>
    ${me.muted ? '<div class="composer"><span class="muted small">Sən susdurulmusan, mesaj yaza bilməzsən.</span></div>' : `
    <form class="composer" data-form="dm" data-other="${other}" data-cid="${cid}" data-onick="${esc(o.nick)}">
      <button type="button" class="btn ghost" data-act="rec" data-keep aria-label="Səsli mesaj" id="recb" style="width:40px;padding:0;font-size:16px">🎤</button>
      <button type="button" class="btn ghost" data-feature-any="dm_fx,dm_once" data-act="xopen" data-keep aria-label="Effekt və gizli mesaj" id="xb" style="width:40px;padding:0;font-size:16px">✨</button>
      <label class="grow"><span class="hide">Mesaj</span><input class="inp" name="t" placeholder="Mesaj yaz…" maxlength="500" autocomplete="off" id="dmi"></label>
      <button class="btn gold" data-keep>Göndər</button></form>`}
  </div>`;
  if(enabled('stickers'))stickerBar($app.querySelector('form[data-form=dm]'),me.appearance?.sticker);
  const input=$app.querySelector('#dmi'), uid=me.uid, nickEl=$app.querySelector('#aur-chatnick');
  if(readLocal(uid,'alias:'+other,''))nickEl.textContent=alias(uid,other,o.nick);
  $app.querySelector('#aur-alias').onclick=()=>{const n=prompt('Yalnız sənə görünən söhbət adı',readLocal(uid,'alias:'+other,''));if(n===null)return;if(writeLocal(uid,'alias:'+other,n.trim().slice(0,40))){if(n.trim())nickEl.textContent=n.trim().slice(0,40);else nickEl.innerHTML=nickHtml(o,other);}else toast('Yadda saxlamaq olmadı');};
  if(input){input.value=readLocal(uid,'draft:'+cid,'');input.addEventListener('input',()=>writeLocal(uid,'draft:'+cid,input.value));}

  const status = () => {
    const el = document.getElementById('ost'); if (!el) return;
    const typing = nowMs() - typingOther < 4000;
    const tb = document.getElementById('typb');
    if (tb) tb.innerHTML = typing ? `<div class="typbub" aria-label="yazır">${avatar(o)}<span class="tdots"><i></i><i></i><i></i></span></div>` : '';
    if (typing) { el.innerHTML = 'yazır<span class="tdots sm"><i></i><i></i><i></i></span>'; el.style.color = 'var(--gold-t)'; return; }
    el.textContent = el.dataset.on === '1' ? 'online' : 'offline'; el.style.color = el.dataset.on === '1' ? 'var(--green)' : 'var(--dim)';
  };
  const drawQuote = () => {
    const el = document.getElementById('rbarq'); if (!el) return;
    el.innerHTML = replyTo ? `<div class="replybar"><div class="grow"><b>${replyTo.from === me.uid ? 'Özünə' : esc(o.nick)}</b> mesajına cavab<div class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(replyTo.text)}</div></div><button class="btn ghost sm" data-act="replyx" aria-label="Ləğv">✕</button></div>` : '';
  };
  const drawX = () => {
    const el = document.getElementById('xbar'); if (!el) return;
    const xb = document.getElementById('xb'); if (xb) xb.textContent = nextOnce ? '🔒' : nextFx ? FX[nextFx][0] : '✨';
    el.innerHTML = xOpen ? `<div class="xbar">${Object.entries(FX).map(([k, [ic, n]]) => `<button type="button" class="chip ${nextFx === k ? 'on' : ''}" data-act="xfx" data-v="${k}">${ic} ${n}</button>`).join('')}
        <button type="button" class="chip ${nextOnce ? 'on' : ''}" data-act="xonce">🔒 Bir dəfəlik</button></div>
        <div class="small muted" style="padding:0 14px 6px">${nextOnce ? '🔒 Növbəti mesaj bir dəfə oxunub silinəcək.' : nextFx ? `${FX[nextFx][0]} Növbəti mesaj effektlə gedəcək.` : 'Effekt seç və ya mesajı bir dəfəlik et. ||mətn|| yazaraq gizli spoiler yarat.'}</div>` : '';
  };
  const drawPin = () => {
    const el = document.getElementById('pinbar'); if (!el) return;
    el.innerHTML = pin?.text ? `<div class="pinbar"><span>📌</span><button class="grow" data-act="pingo" data-id="${esc(pin.id)}"><b>Sancaqlanıb</b><span>${esc(pin.text)}</span></button><button class="btn ghost sm" data-act="unpin" aria-label="Sancağı götür">✕</button></div>` : '';
  };
  const draw = () => {
    const tb = document.getElementById('tb'); if (!tb) return;
    const atBottom = tb.scrollHeight - tb.scrollTop - tb.clientHeight < 80;
    const lastMine = [...list].reverse().find((m) => m.from === me.uid);
    tb.innerHTML = list.length ? list.map((m) => {
      const mine = m.from === me.uid;
      const rx = Object.values(m.r || {}); const rc = {}; rx.forEach((e) => { rc[e] = (rc[e] || 0) + 1; });
      if (m.once && !mine) return `<div class="bwrap them" data-mid="${m.id}"><button class="bub them oncebub" data-act="openonce" data-id="${m.id}">🔒 <b>Gizli mesaj</b><span class="small">Açmaq üçün toxun · bir dəfə oxunur</span></button></div>`;
      return `<div class="bwrap ${mine ? 'me' : 'them'}" data-mid="${m.id}"><div class="bub ${mine ? 'me' : 'them'} ${m.once ? 'oncemine' : ''}" data-act="msgtap" data-id="${m.id}">`
        + (m.re ? `<div class="quote aur-animated-reply">${esc(m.re.text)}</div>` : '')
        + (m.once ? '<div class="small" style="opacity:.75">🔒 Gizli mesaj · hələ açılmayıb</div>' : '')
        + (m.voice && /^data:audio\//.test(m.voice) ? `<audio controls preload="none" src="${esc(m.voice)}" style="max-width:220px;height:36px"></audio><select class="aur-speed" aria-label="Səs sürəti" data-speed><option value="1">1×</option><option value="1.5">1.5×</option><option value="2">2×</option></select>` : `<span class="tx" style="${premiumMessageCss(m.from===me.uid?me:o)}">${/^\|\|[\s\S]+\|\|$/.test(m.text)?`<button type="button" class="aur-spoiler" data-spoiler>${esc(m.text.slice(2,-2))}</button>`:stickerMarkup(m.text)}</span>`)
        + (FX[m.fx] ? `<button class="fxre" data-act="fxplay" data-v="${m.fx}" aria-label="Effekti yenidən göstər">${FX[m.fx][0]}</button>` : '')
        + `<div class="t">${tm(m.ts)}${m.edited?' · redaktə edilib':''}${mine && m === lastMine ? (seenOther >= (m.ts || 0) ? ' <b style="color:#3b6ea5">✓✓</b>' : ' ✓') : ''}</div></div>`
        + (Object.keys(rc).length ? `<div class="rx">${Object.entries(rc).map(([e, n]) => `<span class="aur-react">${esc(e)}${n > 1 ? n : ''}</span>`).join(' ')}</div>` : '')
        + (sel === m.id ? `<div class="mbar">${REACTS.map((e) => `<button data-act="mreact" data-id="${m.id}" data-e="${e}">${e}</button>`).join('')}${!m.once&&!m.voice?`<button type="button" data-aur-save="${esc(m.id)}" style="font-size:12px">★ Saxla</button>`:""}<button data-act="mreply" data-id="${m.id}" style="font-size:12px;font-weight:700">↩ Cavab</button><button data-act="mpin" data-id="${m.id}" style="font-size:12px;font-weight:700">📌 ${pin?.id === m.id ? 'Götür' : 'Sancaq'}</button>${mine&&!m.voice&&!m.once&&nowMs()-m.ts<900000?`<button type="button" data-aur-edit="${esc(m.id)}" style="font-size:12px">✎ Redaktə</button>`:''}${mine ? `<button data-act="mdel" data-id="${m.id}" style="font-size:12px;font-weight:700;color:var(--red)">🗑 Sil</button>` : ''}</div>` : '')
        + '</div>'; }).join('') : '<div class="empty">İlk mesajı sən yaz</div>';
    tb.querySelectorAll('[data-aur-edit]').forEach(b=>b.onclick=async e=>{e.stopPropagation();const m=list.find(x=>x.id===b.dataset.aurEdit);if(!m||!featureAllowed('dm_edit'))return;const raw=prompt('Mesajı redaktə et (15 dəqiqə)',m.text);if(raw===null)return;const text=clean(raw);if(!text)return toast('Mesaj boş ola bilməz');try{await clubApi('aur:edit',{other,id:m.id,text});toast('Mesaj redaktə edildi');}catch(x){toast(x.message);}});
    tb.querySelectorAll('[data-aur-save]').forEach(b=>b.onclick=e=>{e.stopPropagation();const m=list.find(x=>x.id===b.dataset.aurSave);if(m&&featureAllowed('saved'))toast(saveMessage(uid,cid,m,m.from===uid?'Sən':o.nick)?'Mesaj saxlanıldı':'Saxlamaq olmadı');});
    tb.querySelectorAll('[data-speed]').forEach(b=>{b.onclick=e=>e.stopPropagation();b.onchange=()=>{b.previousElementSibling.playbackRate=Number(b.value);};});
    tb.querySelectorAll('[data-spoiler]').forEach(b=>b.onclick=e=>{e.stopPropagation();b.classList.toggle('shown');});
    if (atBottom || !draw.done) tb.scrollTop = tb.scrollHeight;
    draw.done = true;
  };
  watch(ref(db, 'online/' + other), (s) => { const el = document.getElementById('ost'); if (el) { el.dataset.on = s.exists() ? '1' : '0'; status(); } });
  watch(ref(db, `dm/${cid}/typing/${other}`), (s) => { typingOther = s.val() || 0; status(); });
  watch(ref(db, `dm/${cid}/seen/${other}`), (s) => { seenOther = s.val() || 0; draw(); });
  watch(ref(db, `dm/${cid}/pin`), (s) => { pin = s.val(); drawPin(); draw(); });
  const t = setInterval(status, 1500); pageSubs.push(() => clearInterval(t));
  let seenT = 0;
  watch(query(ref(db, `dm/${cid}/msgs`), limitToLast(50)), (s) => {
    list = []; s.forEach((c) => { list.push({ id: c.key, ...c.val() }); });
    if (known) { const fresh = list.filter((m) => !known.has(m.id) && m.from !== me.uid && FX[m.fx] && !m.once); if (fresh.length) playFx(fresh[fresh.length - 1].fx); }
    known = new Set(list.map((m) => m.id));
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
    del: (id) => { sel = null; if (!confirm('Bu mesaj hər iki tərəfdən silinsin?')) return draw(); remove(ref(db, `dm/${cid}/msgs/${id}`)).then(() => toast('Mesaj silindi')).catch((x) => toast(errText(x))); },
    replyClear: () => { replyTo = null; drawQuote(); },
    xToggle: () => { xOpen = !xOpen; drawX(); },
    xFx: (k) => { nextFx = nextFx === k ? null : k; nextOnce = false; drawX(); },
    xOnce: () => { nextOnce = !nextOnce; if (nextOnce) nextFx = null; drawX(); },
    takeOpts: () => { const r = { fx: nextFx, once: nextOnce }; nextFx = null; nextOnce = false; xOpen = false; drawX(); return r; },
    pin: async (id) => {
      sel = null; const m = list.find((x) => x.id === id); if (!m) return draw(); if (m.once) { draw(); return toast('Gizli mesajı sancaqlamaq olmaz'); }
      try { await set(ref(db, `dm/${cid}/pin`), pin?.id === id ? null : { id, text: (m.voice ? '🎤 Səsli mesaj' : m.text).slice(0, 120), by: me.uid }); } catch (e) { toast(errText(e)); }
    },
    unpin: () => set(ref(db, `dm/${cid}/pin`), null).catch((e) => toast(errText(e))),
    pinGo: (id) => { const el = document.querySelector(`[data-mid="${CSS.escape(id)}"]`); if (!el) return toast('Bu mesaj artıq köhnə mesajlar arasındadır'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400); },
    openOnce: (id) => {
      const m = list.find((x) => x.id === id); if (!m || m.from === me.uid) return;
      opened.add(id);
      const box = document.createElement('div'); box.className = 'tour'; box.id = 'oncebox';
      box.innerHTML = `<div class="tourbox" role="dialog" aria-label="Gizli mesaj"><div style="font-size:34px">🔒</div><b>${esc(o.nick)} sənə gizli mesaj yazıb</b>
        <div class="oncetext">${esc(m.text)}</div><div class="small muted">Bağlayanda mesaj həmişəlik silinəcək.</div>
        <button class="btn gold" data-act="closeonce" data-id="${m.id}" style="width:100%">Oxudum, bağla</button></div>`;
      document.body.appendChild(box);
    },
    closeOnce: (id) => { document.getElementById('oncebox')?.remove(); opened.delete(id); remove(ref(db, `dm/${cid}/msgs/${id}`)).catch(() => {}); },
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
  pageSubs.push(() => { if (rec) try { rec.stop(); } catch (e) {} document.getElementById('oncebox')?.remove(); opened.forEach((id) => remove(ref(db, `dm/${cid}/msgs/${id}`)).catch(() => {})); chatCtl = null; });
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
async function deliverScheduled(uid,m){
 if(me?.uid!==uid||auth.currentUser?.uid!==uid||me.banned||me.muted||!/^[A-Za-z0-9_-]{1,128}$/.test(m.other)||m.other===uid||m.other===CXBOT||!/^[a-f0-9-]{36}$/.test(m.id))throw Object.assign(new Error('İcazə yoxdur'),{permanent:true});
 const text=clean(m.text);if(!text)throw Object.assign(new Error('Mesaj boşdur'),{permanent:true});
 const other=await get(ref(db,'users/'+m.other));if(!other.exists()||other.val().banned)throw Object.assign(new Error('Aktiv istifadəçi yoxdur'),{permanent:true});
 const cid=[uid,m.other].sort().join('_'),r=ref(db,'dm/'+cid+'/msgs/scheduled_'+m.id);const prior=await get(r);
 if(auth.currentUser?.uid!==uid||me?.uid!==uid)throw new Error('Hesab dəyişdi');
 if(prior.exists()){if(prior.val().from===uid)return;throw Object.assign(new Error('Mesaj ID toqquşması'),{permanent:true});}
 try{await set(r,{from:uid,text,ts:serverTimestamp()});}catch(e){if(/permission/i.test(e.code||e.message||'')){const check=await get(r).catch(()=>null);if(check?.exists()&&check.val().from===uid)return;throw Object.assign(e,{permanent:true})}throw e}
 if(me?.uid===uid&&auth.currentUser?.uid===uid)await dmInbox(m.other,other.val().nick,text);
}
async function sendDm(f) {
  if(!featureAllowed('msgs'))return;
  if (f.dataset.busy) return;
  const raw = f.t.value, text = clean(raw); if (!text) return;
  const other = f.dataset.other, cid = f.dataset.cid;
  f.dataset.busy = '1'; f.t.value = ''; f.t.focus();
  const re = chatCtl?.takeReply() || null;
  const opt = chatCtl?.takeOpts() || {};
  try {
    await push(ref(db, `dm/${cid}/msgs`), { from: me.uid, text, ts: serverTimestamp(), ...(re ? { re } : {}), ...(opt.fx ? { fx: opt.fx } : {}), ...(opt.once ? { once: true } : {}) });
    if (opt.fx) playFx(opt.fx);
  } catch (e) { f.t.value = raw; writeLocal(me.uid,'draft:'+cid,raw); delete f.dataset.busy; toast(/permission|İcazə/i.test(errText(e)) ? 'Mesaj getmədi (bu istifadəçi səni iqnor edib ola bilər)' : 'Mesaj getmədi: ' + errText(e)); return; }
  delete f.dataset.busy;
  writeLocal(me.uid,'draft:'+cid,f.t.value);
  set(ref(db, `dm/${cid}/typing/${me.uid}`), null).catch(() => {});
  dmInbox(other, f.dataset.onick, opt.once ? '🔒 Gizli mesaj' : (opt.fx ? FX[opt.fx][0] + ' ' : '') + text);
  addXp(2); bumpStat('msg'); progress('msg');
}
async function sendVoice(cid, other, onick, dataUrl, sec) {
  if (!dataUrl || dataUrl.length > 480000) return toast('Səsli mesaj çox böyükdür (maks. 30 san)');
  try {
    await push(ref(db, `dm/${cid}/msgs`), { from: me.uid, text: `🎤 Səsli mesaj (${sec} san)`, voice: dataUrl, ts: serverTimestamp() });
    dmInbox(other, onick, `🎤 Səsli mesaj (${sec} san)`); addXp(2); bumpStat('msg'); progress('msg');
  } catch (e) { toast('Səsli mesaj getmədi: ' + errText(e)); }
}

/* ---------- Meyxana: səsli söhbət (WebRTC) ---------- */
// TURN/STUN serverləri: mobil internetdə birbaşa qoşulma alınmır, səs TURN ilə ötürülür.
let _ice = null, _iceAt = 0;
async function getIce() {
  if (_ice && Date.now() - _iceAt < 6 * 3600e3) return _ice;
  const fallback = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  try {
    const tok = await auth.currentUser?.getIdToken();
    const r = await fetch('/api/turn', { headers: tok ? { Authorization: 'Bearer ' + tok } : {} });
    const j = await r.json();
    if (!j.turn) console.warn('voice: TURN yoxdur', j.error || '');
    _ice = Array.isArray(j.iceServers) && j.iceServers.length ? j.iceServers : fallback;
  } catch (e) { _ice = fallback; }
  _iceAt = Date.now(); return _ice;
}
// Brauzer səsi avtomatik başlatmayanda: ekrana ilk toxunuşda bütün səsləri aç
document.addEventListener('pointerdown', () => { document.querySelectorAll('#vaud audio').forEach((a) => { if (a.paused) a.play().catch(() => {}); }); }, true);

function voiceRoom(rid, onState = () => {}, opts = {}) {
  const micAllowed=()=>enabled(rid.startsWith('t_')?'table_voice':rid.startsWith('v_')?'vrooms':'room_voice');
  const canSpeak = opts.canSpeak || (() => true), MAX = opts.max || 6;
  let ICE = { iceServers: [] };
  let stream = null, pcs = {}, pend = {}, joined = false, muted = false, peers = {}, offs = [], tries = {}, mySpk = false;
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
  const pcFor = (id, offerer = false) => {
    if (pcs[id]) return pcs[id];
    const pc = new RTCPeerConnection(ICE);
    if (stream) stream.getTracks().forEach((t) => pc.addTrack(t, stream)); else if (offerer) pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = (e) => { if (e.candidate) send(id, 'ice', e.candidate.toJSON()); };
    pc.ontrack = (e) => {
      let a = document.getElementById('va_' + id);
      if (!a) { a = document.createElement('audio'); a.id = 'va_' + id; a.autoplay = true; a.setAttribute('playsinline', ''); document.getElementById('vaud')?.appendChild(a); }
      a.srcObject = e.streams[0] || new MediaStream([e.track]); a.play().catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') tries[id] = 0;
      if (pc.connectionState === 'failed') {
        drop(id); tries[id] = (tries[id] || 0) + 1;
        if (tries[id] <= 3) setTimeout(ensure, 1500 * tries[id]);
        else toast('Səs bağlantısı alınmadı: ' + (peers[id]?.nick || ''));
      }
      draw();
    };
    pcs[id] = pc; return pc;
  };
  const flush = (id) => { (pend[id] || []).forEach((c) => pcs[id]?.addIceCandidate(c).catch(() => {})); pend[id] = []; };
  const onSig = async (m) => {
    if (!joined || !m || m.from === me.uid) return;
    try {
      if (m.type === 'offer' && pcs[m.from]) drop(m.from);
      if (m.type !== 'offer' && !pcs[m.from]) return;
      const pc = pcFor(m.from);
      if (m.type === 'offer') { await pc.setRemoteDescription(m.data); const a = await pc.createAnswer(); await pc.setLocalDescription(a); send(m.from, 'answer', { type: a.type, sdp: a.sdp }); flush(m.from); }
      else if (m.type === 'answer') { await pc.setRemoteDescription(m.data); flush(m.from); }
      else if (m.type === 'ice') { if (pc.remoteDescription) pc.addIceCandidate(m.data).catch(() => {}); else (pend[m.from] ||= []).push(m.data); }
    } catch (e) { console.warn('voice', e); }
  };
  // Kim kimə zəng edir: uid-i böyük olan təklif göndərir (eyni anda qoşulanda da işləyir)
  const ensure = async () => {
    if (!joined) return;
    for (const [id, p] of Object.entries(peers)) {
      if (id === me.uid || pcs[id] || !(id < me.uid)) continue;
      if (!mySpk && p.spk === false) continue; // iki dinləyici arasında bağlantı lazım deyil
      try { const pc = pcFor(id, true); const of = await pc.createOffer(); await pc.setLocalDescription(of); send(id, 'offer', { type: of.type, sdp: of.sdp }); }
      catch (e) { console.warn('voice offer', e); }
    }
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
      if(!micAllowed())return toast('Səsli söhbət bağlıdır');
      const spk = canSpeak();
      if (Object.keys(peers).length >= MAX) return toast(`Səsli söhbət doludur (${MAX} nəfər)`);
      if (typeof RTCPeerConnection === 'undefined' || (spk && !navigator.mediaDevices?.getUserMedia)) return toast('Bu cihaz səsli söhbəti dəstəkləmir');
      if (spk) { try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { return toast('Mikrofona icazə verilmədi'); } }
      else stream = null;
      ICE = { iceServers: await getIce() };
      if(!micAllowed()){stream?.getTracks().forEach(t=>t.stop());stream=null;return toast('Səsli söhbət bağlıdır');}
      document.querySelectorAll('#vaud audio').forEach((a) => a.remove());
      joined = true; muted = false; mySpk = !!spk; tries = {};
      await remove(ref(db, `voice/${rid}/sig/${me.uid}`)).catch(() => {});
      const pRef = ref(db, `voice/${rid}/peers/${me.uid}`);
      onDisconnect(pRef).remove(); onDisconnect(ref(db, `voice/${rid}/sig/${me.uid}`)).remove();
      offs.push(onChildAdded(ref(db, `voice/${rid}/sig/${me.uid}`), (s) => { onSig(s.val()); remove(s.ref).catch(() => {}); }));
      await set(pRef, { nick: me.nick, muted: false, spk: spk, ts: serverTimestamp(), ...(avaOk(me.ava) ? { ava: me.ava } : {}) });
      ensure();
      onState(true); toast(spk ? (opts.max ? '🎙 Səhnədəsən, danışa bilərsən' : 'Səsli söhbətə qoşuldun 🎙 Musiqinin səsi azaldıldı') : '🎧 Dinləyirsən'); draw();
    },
    leave,
    mute: () => { muted = !muted; stream?.getAudioTracks().forEach((t) => { t.enabled = !muted; }); set(ref(db, `voice/${rid}/peers/${me.uid}/muted`), muted).catch(() => {}); draw(); },
  };
  watch(ref(db, `voice/${rid}/peers`), (s) => { peers = s.val() || {}; Object.keys(pcs).forEach((id) => { if (!peers[id]) drop(id); }); ensure(); draw(); opts.onPeers?.(peers); });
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
    el.innerHTML = arr.length ? arr.map((h) => `<div class="vrow" style="font-size:13px;gap:10px"><span class="grow" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(h.title)}</span><span class="small" style="color:var(--v-dim)">${esc(h.by)}</span><button class="chip" data-act="readd" data-vid="${esc(h.vid)}" data-title="${esc(h.title)}" aria-label="Yenidən əlavə et">+</button></div>`).join('') : '<div class="empty" style="color:var(--v-dim)">Hələ heç nə çalınmayıb</div>';
  });
  watch(ref(db, `favs/${me.uid}`), (s) => {
    favs = s.val() || {}; drawBar();
    const el = document.getElementById('rfavs'); if (!el) return;
    const arr = Object.entries(favs).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
    el.innerHTML = arr.length ? arr.map(([vid, f]) => `<div class="vrow" style="font-size:13px;gap:10px"><span class="grow" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">❤️ ${esc(f.title)}</span><button class="chip" data-act="readd" data-vid="${esc(vid)}" data-title="${esc(f.title)}" aria-label="Növbəyə əlavə et">+</button></div>`).join('') : '<div class="empty" style="color:var(--v-dim)">Bəyəndiyin mahnılarda 🤍 bas, burada qalsın</div>';
  });
  return {
    drawBar,
    vote: (v) => { const now = getNow(); if (!now) return; const cur = votes[now.vid]?.[me.uid]; set(ref(db, `roomlive/${rid}/votes/${now.vid}/${me.uid}`), cur === v ? null : v).catch(() => {}); },
    fav: () => { const now = getNow(); if (!now) return; const was = !!favs[now.vid]; set(ref(db, `favs/${me.uid}/${now.vid}`), was ? null : { title: now.title, ts: serverTimestamp() }).then(() => toast(was ? 'Sevimlilərdən çıxarıldı' : '❤️ Sevimlilərə əlavə olundu')).catch(() => {}); },
    react: (e) => { set(ref(db, `roomlive/${rid}/react/${me.uid}`), { e, ts: serverTimestamp() }).catch(() => {}); },
    readd: (vid, title) => addSong({ vid, title }),
  };
}

/* ---------- Səsli otaqlar (Clubhouse kimi) ---------- */
function vrooms() {
  setWhere('Səsli otaqlar');
  $app.innerHTML = socialHeading('Səsli otaqlar','<span id="voice-count">Canlı söhbətlər</span>') + `
    <div id="vrl"><div class="empty">Yüklənir…</div></div>
    <form class="card pad voice-new" data-form="vrnew">
      <h2>Yeni otaq</h2>
      <label><span class="hide">Otağın mövzusu</span><input class="inp" name="n" maxlength="40" placeholder="Otağın mövzusu" required></label>
      <div class="note">Səhnədə 6 nəfər danışa bilər. Dinləyicilər əl qaldırıb söz istəyə bilər.</div>
      <button class="btn gold">+ Otaq aç</button>
    </form></div>`;
  watch(ref(db, 'vrooms'), (s) => {
    const arr = []; s.forEach((c) => { const v = c.val(); const n = Object.keys(v.members || {}).length; if (n || v.owner === me.uid) arr.push({ id: c.key, ...v, n }); });
    arr.sort((a, b) => b.n - a.n || (b.created || 0) - (a.created || 0));
    const el = document.getElementById('vrl'); if (!el) return;
    document.getElementById('voice-count').textContent = `${arr.length} otaq · ${arr.reduce((n,r)=>n+r.n,0)} nəfər`;
    el.innerHTML = arr.length ? arr.map(r => `
      <a class="voice-row" href="#vroom/${esc(r.id)}">
        <span class="music-art" data-theme="rep"></span>
        <div><b>${esc(r.name)}</b><span>${esc(r.ownerNick)}</span>
        <small>Səhnədə ${Object.keys(r.stage || {}).length}/6 · ${r.n} nəfər</small></div>
        <span class="btn gold">Qoşul</span>
      </a>`).join('') : '<div class="card empty">Hazırda açıq otaq yoxdur. İlk otağı sən aç!</div>';
  });
}
async function newVRoom(f) {
  if(!featureAllowed('vroom_create'))return;
  const name = clean(f.n.value).slice(0, 40); if (!name) return;
  try { const r = await push(ref(db, 'vrooms'), { name, owner: me.uid, ownerNick: me.nick, created: serverTimestamp(), stage: { [me.uid]: me.nick } }); location.hash = '#vroom/' + r.key; }
  catch (e) { toast(errText(e)); }
}
let vroomCtl = null;
async function vroom(id) {
  let R = (await get(ref(db, 'vrooms/' + id))).val();
  if (!R) { toast('Otaq tapılmadı'); location.hash = '#vrooms'; return; }
  setWhere('Səsli otaq: ' + R.name);
  $app.innerHTML = socialHeading(R.name, '<a href="#vrooms">‹ Səsli otaqlar</a>') + `
    <div class="card" style="overflow:hidden"><div class="ttl">🎤 Səhnə <span id="vsn"></span></div><div id="vstage" class="vgrid"></div></div>
    <div class="card pad" id="vme"></div>
    <div class="card" style="overflow:hidden"><div class="ttl">🎧 Dinləyənlər <span id="vln"></span></div><div id="vlis" class="vgrid"></div></div>
    <div id="vhands"></div>
    <div id="vbox" hidden></div><div id="vaud" hidden></div>
    <div class="grid2"><a class="btn ghost" href="#vrooms">Bütün otaqlar</a>${R.owner === me.uid || isAdmin ? '<button class="btn red" data-act="vrdel">Otağı bağla</button>' : '<span></span>'}</div>
  </div>`;
  const mRef = ref(db, `vrooms/${id}/members/${me.uid}`);
  onDisconnect(mRef).remove(); set(mRef, me.nick).catch(() => {});
  pageSubs.push(() => { remove(mRef).catch(() => {}); onDisconnect(mRef).cancel(); remove(ref(db, `vrooms/${id}/hands/${me.uid}`)).catch(() => {}); });
  let peers = {}, joined = false;
  const isOwn = () => R.owner === me.uid || isAdmin;
  const onStage = (uid) => !!R.stage?.[uid];
  const voice = voiceRoom('v_' + id, (on) => { joined = on; draw(); }, { canSpeak: () => onStage(me.uid), onPeers: (p) => { peers = p; draw(); }, max: 30 });
  const person = (uid, nick, extra = '') => {
    const p = peers[uid];
    const face = uid===me.uid ? me : presenceSnapshot?.child(uid).val() || {nick};
    return `<div class="vp">${avatar(face, p && !p.muted && p.spk ? 'speak' : '')}<div class="small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:72px">${uid === R.owner ? '⭐ ' : ''}${esc(nick)}</div>
      <div class="small muted">${p ? (p.spk ? (p.muted ? '🔇' : '🎙') : '🎧') : '<span style="opacity:.5">gözləyir</span>'}</div>${extra}</div>`;
  };
  function draw() {
    const st = document.getElementById('vstage'); if (!st) return;
    const stage = Object.entries(R.stage || {}), mem = Object.entries(R.members || {}).filter(([u]) => !onStage(u));
    document.getElementById('vsn').textContent = stage.length + '/6';
    document.getElementById('vln').textContent = mem.length;
    st.innerHTML = stage.map(([u, n]) => person(u, n, isOwn() && u !== me.uid ? `<button class="chip" data-act="vrdown" data-uid="${u}">Endir</button>` : '')).join('') || '<div class="empty">Səhnə boşdur</div>';
    document.getElementById('vlis').innerHTML = mem.map(([u, n]) => person(u, n, isOwn() && stage.length < 6 ? `<button class="chip" data-act="vrup" data-uid="${u}">Səhnəyə</button>` : '')).join('') || '<div class="empty">Hələ dinləyən yoxdur</div>';
    const hands = Object.entries(R.hands || {});
    document.getElementById('vhands').innerHTML = isOwn() && hands.length ? `<div class="card" style="overflow:hidden"><div class="ttl">✋ Söz istəyənlər</div>${hands.map(([u, n]) => `<div class="person"><b class="grow">${esc(n)}</b><button class="btn gold sm" data-act="vrup" data-uid="${u}">Səhnəyə çıxar</button><button class="chip" data-act="vrno" data-uid="${u}">✕</button></div>`).join('')}</div>` : '';
    const me1 = onStage(me.uid), myP = peers[me.uid];
    const needRejoin = joined && myP && !!myP.spk !== me1;
    document.getElementById('vme').innerHTML = !joined
      ? `<button class="btn ${me1 ? 'gold' : 'vio'}" style="width:100%" data-act="vrjoin">${me1 ? '🎙 Səhnəyə çıx və danış' : '🎧 Qulaq as'}</button><div class="small muted" style="margin-top:8px;text-align:center">Qulaqlıq taxsan, səs əks-səda verməz</div>`
      : needRejoin ? `<button class="btn gold" style="width:100%" data-act="vrjoin">${me1 ? '🎙 Səni səhnəyə dəvət etdilər — danış' : 'Dinləyiciyə keç'}</button>`
      : `<div class="row" style="gap:8px;flex-wrap:wrap">${me1 ? `<button class="btn ${myP?.muted ? 'gold' : 'ghost'} sm" data-act="vmute">${myP?.muted ? '🔇 Səsi aç' : '🎙 Səsimi bağla'}</button>`
        : (R.hands?.[me.uid] ? '<span class="small muted">✋ Söz istədin, gözlə…</span><button class="chip" data-act="vrhand">Geri al</button>' : '<button class="btn gold sm" data-act="vrhand">✋ Söz istə</button>')}
        ${me1 && R.owner !== me.uid ? '<button class="chip" data-act="vrleave">Səhnədən düş</button>' : ''}<button class="btn red sm" data-act="vleave" style="margin-left:auto">Çıx</button></div>`;
  }
  vroomCtl = {
    voice,
    join: async () => { if (joined) await voice.leave(); voice.join(); },
    hand: () => { const r = ref(db, `vrooms/${id}/hands/${me.uid}`); (R.hands?.[me.uid] ? remove(r) : set(r, me.nick)).catch((e) => toast(errText(e))); },
    up: (uid) => { if (!isOwn()) return; if (Object.keys(R.stage || {}).length >= 6) return toast('Səhnədə 6 nəfər var'); update(ref(db, `vrooms/${id}`), { [`stage/${uid}`]: R.members?.[uid] || R.hands?.[uid] || '?', [`hands/${uid}`]: null }).catch((e) => toast(errText(e))); },
    down: (uid) => { if (isOwn() || uid === me.uid) remove(ref(db, `vrooms/${id}/stage/${uid}`)).catch((e) => toast(errText(e))); },
    no: (uid) => remove(ref(db, `vrooms/${id}/hands/${uid}`)).catch(() => {}),
    del: async () => { if (!confirm('Otaq bağlansın?')) return; try { await remove(ref(db, 'vrooms/' + id)); remove(ref(db, 'voice/v_' + id)).catch(() => {}); location.hash = '#vrooms'; } catch (e) { toast(errText(e)); } },
  };
  pageSubs.push(() => { vroomCtl = null; });
  watch(ref(db, 'vrooms/' + id), (s) => {
    if (!s.exists()) { toast('Otaq bağlandı'); location.hash = '#vrooms'; return; }
    const was = onStage(me.uid); R = s.val();
    if (was && !onStage(me.uid) && joined) { toast('Səhnədən endirildin, indi dinləyirsən'); voice.leave().then(() => voice.join()); }
    else if (!was && onStage(me.uid) && joined) toast('🎙 Səni səhnəyə dəvət etdilər! Danışmaq üçün düyməyə bas');
    draw();
  });
}

/* ---------- Yeni gələnlər üçün tur ---------- */
const TOUR = [
  ['☕', 'Çayxanaya xoş gəldin!', 'Burada söhbət edir, musiqi dinləyir və oyun oynayırsan. 5 addımda qısa tanış olaq.', null],
  ['🏠', 'Dəhliz', 'Ana səhifə: balansın, saatlıq bonus və bütün bölmələr buradadır.', 'home'],
  ['👥', 'Online', 'Kim saytdadır — kişilər və qadınlar ayrıca. Birinə toxun, profilinə bax və ya yaz.', 'online'],
  ['💬', 'Mesajlar', 'Şəxsi yazışmaların. Səsli mesaj, reaksiya və cavab da var.', 'msgs'],
  ['🎧', 'Musiqi otağı', 'Dostlarınla eyni anda eyni mahnını dinlə. Otaq aç, mahnı axtar, növbəyə qoy.', 'rooms'],
  ['🎲', 'Oyunlar və səsli otaqlar', 'Dəhlizdən Domino, Uzun nərd və səsli otaqlara gir. Oynayarkən danışmaq və musiqi dinləmək olar. Xoş vaxt keçir!', null],
];
let tourStep = 0;
function maybeTour() { if(!enabled('tour'))return;let done = false; try { done = localStorage.getItem('cx_tour') === '1'; } catch (e) {} if (!done) { tourStep = 0; drawTour(); } }
function drawTour() {
  document.getElementById('tour')?.remove();
  document.querySelectorAll('.tabbar a.hl').forEach((a) => a.classList.remove('hl'));
  if (tourStep >= TOUR.length) { try { localStorage.setItem('cx_tour', '1'); } catch (e) {} return; }
  const [ic, t, d, tab] = TOUR[tourStep];
  if (tab) document.querySelector(`.tabbar a[href="#${tab}"]`)?.classList.add('hl');
  const el = document.createElement('div'); el.id = 'tour'; el.className = 'tour';
  el.innerHTML = `<div class="tourbox" role="dialog" aria-label="${esc(t)}"><div style="font-size:40px">${ic}</div><b style="font-size:17px">${esc(t)}</b><div class="muted" style="line-height:1.5">${esc(d)}</div>
    <div class="row" style="gap:6px;justify-content:center">${TOUR.map((_, i) => `<i class="tdot ${i === tourStep ? 'on' : ''}"></i>`).join('')}</div>
    <div class="row" style="gap:8px;width:100%"><button class="btn ghost" data-act="tourskip" style="flex:1">Keç</button><button class="btn gold" data-act="tournext" style="flex:2">${tourStep === TOUR.length - 1 ? 'Başla' : 'Davam ›'}</button></div></div>`;
  document.body.appendChild(el);
}

/* ---------- Çayxana pulu: köçürmə və bank ---------- */
const TX_FEE = 0.05, BANK_RATE = 0.01, BANK_MAX_DAYS = 30;
let bankTo = '';
const bankInterest = (b) => (b ? Math.floor(b.amt * BANK_RATE * Math.min(BANK_MAX_DAYS, Math.max(0, (nowMs() - b.ts) / 864e5))) : 0);
function bankPage() {
  setWhere('Bank');
  const draw = () => {
    const b = me.bank, int = bankInterest(b);
    $app.innerHTML = top('') + strip('🪙 Çayxana bankı') + `<div class="page">
      <div class="card pad row" style="gap:18px"><div class="grow"><div class="small muted">Balın</div><b style="font-size:21px;color:var(--gold-t)">${fmtBal(me.bal)}</b></div>
        <div style="text-align:right"><div class="small muted">Bankda</div><b style="font-size:16px">${fmtBal(b ? b.amt + int : 0)}</b></div></div>
      <form class="card pad" data-form="txsend" style="display:flex;flex-direction:column;gap:10px">
        <b>💸 Bal göndər</b>
        <div class="small muted">Dostuna bal köçür. Köçürmə haqqı ${TX_FEE * 100}% (ən azı 1 bal) — o pul yox olur, buna görə bal getdikcə qiymətli olur.</div>
        <label><span class="hide">Kimə (nick)</span><input class="inp" name="to" placeholder="Kimə — nick" value="${esc(bankTo)}" autocomplete="off" required></label>
        <label><span class="hide">Məbləğ</span><input class="inp" name="amt" type="number" inputmode="numeric" min="10" step="1" placeholder="Neçə bal? (ən azı 10)" required></label>
        <div class="small muted" id="txfee"></div>
        <button class="btn gold">Göndər</button></form>
      <div class="card pad" style="display:flex;flex-direction:column;gap:10px">
        <b>🏦 Əmanət</b>
        ${b ? `<div class="row" style="gap:10px"><div class="grow"><div>${fmtBal(b.amt)} bal qoyulub</div><div class="small muted">Gəlir: <b style="color:var(--green)">+${fmtBal(int)}</b> · gündə ${BANK_RATE * 100}% (ən çox ${BANK_MAX_DAYS} gün)</div></div><button class="btn gold sm" data-act="bankout">Götür</button></div>`
        : `<div class="small muted">Balını banka qoy, hər gün ${BANK_RATE * 100}% gəlir gətirsin (ən çox ${BANK_MAX_DAYS} gün). İstədiyin vaxt faizi ilə birlikdə götürərsən.</div>
          <form class="row" data-form="bankin" style="gap:8px"><label class="grow"><span class="hide">Məbləğ</span><input class="inp" name="amt" type="number" inputmode="numeric" min="100" step="1" placeholder="Ən azı 100 bal" required></label><button class="btn gold">Qoy</button></form>`}
      </div>
      <div class="card" style="overflow:hidden"><div class="ttl">🧾 Son köçürmələr</div><div id="txl"><div class="empty">Yüklənir…</div></div></div>
    </div>`;
    const f = document.querySelector('form[data-form=txsend]');
    f?.amt.addEventListener('input', () => { const a = Math.floor(+f.amt.value || 0); const fee = a ? Math.max(1, Math.ceil(a * TX_FEE)) : 0; document.getElementById('txfee').textContent = a >= 10 ? `Alan alacaq: ${fmtBal(a - fee)} bal · haqq: ${fee}` : ''; });
  };
  draw(); live.any = draw;
  watch(query(ref(db, 'txlog/' + me.uid), limitToLast(20)), (s) => {
    const arr = []; s.forEach((c) => { arr.push(c.val()); }); arr.reverse();
    const el = document.getElementById('txl'); if (!el) return;
    el.innerHTML = arr.length ? arr.map((t) => `<div class="person"><span style="font-size:18px">${t.in ? '📥' : '📤'}</span><div class="grow"><b>${esc(t.nick)}</b><div class="small muted">${tm(t.ts)}</div></div><b style="color:${t.in ? 'var(--green)' : 'var(--red)'}">${t.in ? '+' : '−'}${fmtBal(t.amt)}</b></div>`).join('') : '<div class="empty">Hələ köçürmə yoxdur</div>';
  });
}
async function txSend(f) {
  if(!featureAllowed('bank_transfer'))return;
  const nick = f.to.value.trim(), amt = Math.floor(+f.amt.value || 0);
  if (amt < 10) return toast('Ən azı 10 bal');
  if (amt > (me.bal || 0)) return toast('Balans çatmır');
  const s = await get(ref(db, 'nicks/' + nick.toLowerCase())); if (!s.exists()) return toast('Belə nick yoxdur');
  const to = s.val(); if (to === me.uid) return toast('Özünə göndərmək olmaz');
  const fee = Math.max(1, Math.ceil(amt * TX_FEE)), net = amt - fee;
  if (!confirm(`${nick} adlı istifadəçiyə ${fmtBal(amt)} bal göndərilsin? O ${fmtBal(net)} bal alacaq.`)) return;
  try {
    const toBal = (await get(ref(db, `users/${to}/bal`))).val() || 0;
    const id = push(ref(db, 'txlog/' + to)).key;
    await update(ref(db), {
      [`users/${me.uid}/bal`]: (me.bal || 0) - amt,
      [`users/${me.uid}/tx`]: { to, amt, net, ts: serverTimestamp() },
      [`users/${to}/bal`]: toBal + net,
      [`txlog/${to}/${id}`]: { from: me.uid, nick: me.nick, amt: net, in: true, ts: serverTimestamp() },
      [`txlog/${me.uid}/${id}`]: { from: me.uid, nick, amt, in: false, ts: serverTimestamp() },
    });
    bankTo = ''; toast(`💸 ${fmtBal(net)} bal göndərildi`);
    const cid = [me.uid, to].sort().join('_'); push(ref(db, `dm/${cid}/msgs`), { from: me.uid, text: `💸 Sənə ${fmtBal(net)} bal göndərdim`, ts: serverTimestamp() }).catch(() => {}); dmInbox(to, nick, `💸 ${fmtBal(net)} bal göndərdim`);
  } catch (e) { toast(/permission|İcazə/i.test(errText(e)) ? 'Köçürmə alınmadı, bir az sonra yenə cəhd et' : errText(e)); }
}
async function bankIn(f) {
  if(!featureAllowed('bank_deposit'))return;
  const amt = Math.floor(+f.amt.value || 0);
  if (amt < 100) return toast('Ən azı 100 bal'); if (amt > (me.bal || 0)) return toast('Balans çatmır');
  try { await update(ref(db), { [`users/${me.uid}/bal`]: (me.bal || 0) - amt, [`users/${me.uid}/bank`]: { amt, ts: serverTimestamp() } }); toast('🏦 Banka qoyuldu'); }
  catch (e) { toast(errText(e)); }
}
async function bankOut() {
  const b = me.bank; if (!b) return;
  const total = b.amt + bankInterest(b);
  try { await update(ref(db), { [`users/${me.uid}/bal`]: (me.bal || 0) + total, [`users/${me.uid}/bank`]: null }); toast(`🏦 ${fmtBal(total)} bal götürüldü`); }
  catch (e) { toast(errText(e)); }
}

/* ---------- AZN artır (m10 ilə əl ödənişi) ---------- */
const PAY_PACKS = [1, 3, 5, 10, 20];
let payAmt = 5, payImg = null;
function topup() {
  setWhere('AZN artır');
  const m10 = settings.m10 || '', name = settings.m10name || '';
  $app.innerHTML = top('') + strip('💳 AZN artır') + `<div class="page">
    <div class="card pad row"><div class="grow"><div class="small muted">Hazırkı AZN</div><b style="font-size:21px;color:var(--gold-t)">${azn(me.azn)}</b></div></div>
    ${m10 ? `<form class="card pad" data-form="payreq" style="display:flex;flex-direction:column;gap:12px">
      <div><b>1.</b> m10 tətbiqində bu nömrəyə pul köçür:</div>
      <div class="row" style="gap:10px;background:#221d10;border:1px solid #4a3d1c;border-radius:12px;padding:12px"><div class="grow"><b style="font-size:18px;letter-spacing:.5px;color:var(--gold-t)">${esc(m10)}</b>${name ? `<div class="small muted">${esc(name)}</div>` : ''}</div><button type="button" class="btn gl sm" data-act="m10copy">Kopyala</button></div>
      <div><b>2.</b> Məbləği seç:</div>
      <div class="row" style="gap:6px;flex-wrap:wrap" id="ppk">${PAY_PACKS.map((a) => `<button type="button" class="chip ${payAmt === a ? 'on' : ''}" data-act="paypk" data-v="${a}">${a} AZN</button>`).join('')}</div>
      <label class="f">Və ya başqa məbləğ (AZN)<input class="inp" name="amt" type="number" inputmode="decimal" min="1" max="500" step="0.01" value="${payAmt}"></label>
      <div><b>3.</b> Ödənişi təsdiqlə:</div>
      <label class="f">Qəbz nömrəsi və ya qeyd<input class="inp" name="ref" maxlength="80" placeholder="Məs. qəbzin nömrəsi, və ya hansı nömrədən göndərdin"></label>
      <label class="btn ghost" style="cursor:pointer">📎 Qəbzin şəklini əlavə et<input type="file" accept="image/*" name="img" hidden></label>
      <div id="pimg" class="small muted"></div>
      <button class="btn gold">Ödədim — təsdiqə göndər</button>
      <div class="small muted">Admin ödənişi yoxlayıb təsdiqləyəndə AZN balansına əlavə olunacaq. Saxta istək göndərən bloklanır.</div>
    </form>` : '<div class="card pad"><div class="empty">Ödəniş hələ qurulmayıb. Adminə yaz.</div></div>'}
    <div class="card" style="overflow:hidden"><div class="ttl">Mənim istəklərim</div><div id="pl"><div class="empty">Yüklənir…</div></div></div>
  </div>`;
  const fi = document.querySelector('form[data-form=payreq] input[name=img]');
  fi?.addEventListener('change', async () => {
    const file = fi.files?.[0]; if (!file) return;
    try { payImg = await shrinkImg(file, 900, 0.6); document.getElementById('pimg').innerHTML = `<img src="${payImg}" alt="Qəbz" style="max-width:120px;border-radius:8px"> <span>əlavə olundu ✓</span>`; }
    catch (e) { toast('Şəkil oxunmadı'); }
  });
  watch(query(ref(db, 'payreq/' + me.uid), limitToLast(15)), (s) => {
    const arr = []; s.forEach((c) => { arr.push(c.val()); }); arr.reverse();
    const el = document.getElementById('pl'); if (!el) return;
    const ST = { pending: ['⏳ Gözləyir', 'var(--gold-t)'], ok: ['✅ Təsdiqləndi', 'var(--green)'], no: ['❌ Rədd edildi', 'var(--red)'] };
    el.innerHTML = arr.length ? arr.map((p) => `<div class="person"><div class="grow"><b>${azn(p.amt)} AZN</b><div class="small muted">${tm(p.ts)}${p.ref ? ' · ' + esc(p.ref) : ''}</div></div><b class="small" style="color:${ST[p.status]?.[1]}">${ST[p.status]?.[0] || ''}</b></div>`).join('') : '<div class="empty">Hələ istək yoxdur</div>';
  });
}
function shrinkImg(file, max, q) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); let d = c.toDataURL('image/jpeg', q); if (d.length > 280000) d = c.toDataURL('image/jpeg', 0.35); d.length > 290000 ? rej('big') : res(d); };
    img.onerror = rej; img.src = url;
  });
}
async function sendPayReq(f) {
  if(!featureAllowed('topup'))return;
  const a = Math.round(parseFloat(String(f.amt.value).replace(',', '.')) * 100);
  if (!a || a < 100 || a > 50000) return toast('Məbləğ 1 ilə 500 AZN arası olmalıdır');
  const pend = (await get(query(ref(db, 'payreq/' + me.uid), limitToLast(10)))).val() || {};
  if (Object.values(pend).filter((p) => p.status === 'pending').length >= 3) return toast('Artıq 3 gözləyən istəyin var, admin baxsın');
  try {
    await push(ref(db, 'payreq/' + me.uid), { uid: me.uid, nick: me.nick, amt: a, ref: clean(f.ref.value).slice(0, 80) || null, img: payImg || null, status: 'pending', ts: serverTimestamp() });
    payImg = null; toast('✅ Göndərildi. Admin təsdiqləyəndə AZN əlavə olunacaq'); f.reset(); f.amt.value = payAmt; document.getElementById('pimg').innerHTML = '';
  } catch (e) { toast(errText(e)); }
}
async function adminPay(uid,id,ok){
 if(!isAdmin||!window.confirm(ok?'Ödənişi təsdiqləyib AZN balansına əlavə edək?':'Ödəniş rədd edilsin?'))return;
 try{const d=await clubApi('final:pay',{target:uid,id,approve:ok,confirm:true});toast(d.already?'Əməliyyat artıq icra edilib':ok?'+'+azn(d.amount)+' AZN təsdiqləndi':'Rədd edildi');if(ok&&!d.already&&uid!==me.uid){const recipient=(await get(ref(db,'users/'+uid))).val();if(recipient){const msg='✅ Ödənişin təsdiqləndi: +'+azn(d.amount)+' AZN',cid=[me.uid,uid].sort().join('_');push(ref(db,'dm/'+cid+'/msgs'),{from:me.uid,text:msg,ts:serverTimestamp()}).catch(()=>{});dmInbox(uid,recipient.nick,msg)}}}catch(x){toast(x.message)}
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
  room: ['Şəxsi musiqi otağı', 'Siyahıda görünməyən, linklə girilən otaq'],
  vip: ['👑 VIP — 30 gün', 'VIP nişanı, parlayan nick, Online siyahısında ən yuxarıda, profilinə kimin baxdığını görürsən'],
};
const isVip = (u) => (u?.perks?.vip || u?.vip || 0) > nowMs();
const COLORS = ['#ff8fb1', '#7fb2ff', '#e3c27a', '#4fd1a1', '#c4b2ff', '#ff9f6b', '#5fd0e0', '#f06b9a'];
let shopCur = 'bal';
function classicShopPage() {
  setWhere('Mağaza');
  const draw = () => {
    const keys = Object.keys(ITEMS).filter((k) => shop[k]);
    $app.innerHTML = top('') + strip('Mağaza') + `
    <div class="page">
      <div class="card pad row"><div class="grow row" style="gap:18px"><div><div class="small muted">AZN</div><b style="font-size:18px">${azn(me.azn)}</b></div><div><div class="small muted">Bal</div><b style="font-size:18px">${fmtBal(me.bal)}</b></div></div></div>
      <div class="tabs"><button data-act="cur" data-v="azn" class="${shopCur === 'azn' ? 'on' : ''}">AZN ilə</button><button data-act="cur" data-v="bal" class="${shopCur === 'bal' ? 'on' : ''}">Bal ilə</button></div>
      <div class="card" style="overflow:hidden">${keys.length ? keys.map((k) => {
        const price = shop[k][shopCur]; const has = k === 'vip' ? isVip(me) : me.perks?.[k];
        const pTxt = price == null ? '—' : shopCur === 'azn' ? azn(price) + ' AZN' : fmtBal(price) + ' Bal';
        const canBuy = price != null && (me[shopCur] || 0) >= price;
        return `<div style="border-bottom:1px solid #1f2533"><div class="person" style="border:0">
          <div class="grow"><b>${ITEMS[k][0]}</b>${has && k !== 'color' ? ` <span class="tag gold">${k === 'vip' ? 'bitir: ' + new Date(me.perks.vip).toLocaleDateString('az') : 'var'}</span>` : ''}<div class="small muted">${ITEMS[k][1]}</div></div>
          <b style="color:var(--gold-t);font-size:13px">${pTxt}</b>
          ${k === 'color' ? '' : `<button class="btn gl sm" data-act="buy" data-item="${k}" ${!canBuy || (has && k !== 'color') ? 'disabled' : ''}>Al</button>`}</div>
          ${k === 'color' && price != null ? `<div class="swatches">${COLORS.map((c) => `<button aria-label="Bu rəngi al" data-act="buy" data-item="color" data-color="${c}" style="background:${c}" ${canBuy ? '' : 'disabled'}></button>`).join('')}</div>` : ''}
        </div>`;
      }).join('') : '<div class="empty">Mağaza hələ hazırlanmayıb</div>'}</div>
      ${settings.clubVip?.active?`<div class="card pad"><b>VIP · ${esc(settings.clubVip.days)} gün</b><p>${fmtBal(settings.clubVip.bal)} bal</p><button class="btn gold" data-act="clubvip">Al</button></div>`:''}
      <a class="btn ghost" href="#promo">Promokod istifadə et</a><a class="btn gold" href="#topup">💳 AZN artır (m10)</a>
      <div class="note">AZN-i m10 ilə artırmaq olar. Mağazada yalnız görünüş satılır.</div>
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
    await update(ref(db), { [`users/${me.uid}/${shopCur}`]: me[shopCur] - price, [`users/${me.uid}/perks/${item}`]: item === 'color' ? color : item === 'vip' ? nowMs() + 30 * 864e5 : true });
    if (item === 'color' || item === 'gold' || item === 'vip') update(ref(db, 'online/' + me.uid), item === 'color' ? { color } : item === 'vip' ? { vip: nowMs() + 30 * 864e5 } : { gold: true }).catch(() => {});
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
  setWhere('Musiqi otağı');
  if (settings.meyOn === false && !isAdmin) { $app.innerHTML = top('rooms') + '<div class="mey"><div class="empty">Musiqi otağı müvəqqəti bağlıdır</div></div>'; return; }
  $app.innerHTML = nightHeader(false) + `
  <section class="music-hall">
    <div class="music-cover"><h1>Musiqi otağı</h1><span id="rc"></span></div>
    <div class="aur-tabs"><a class="btn ghost" href="#musicplus">🎶 Playlist və radio</a><a class="btn ghost" href="#world/studio">🎙 Studiya</a></div><h2>Otaqlar</h2>
    <div id="rl"><div class="empty">Yüklənir…</div></div>
    <form data-form="newroom">
      <h2>Yeni otaq</h2>
      <input aria-label="Otağın adı" name="n" maxlength="30" placeholder="Otağın adı" required>
      <div id="thm">${Object.entries(THEMES).filter(([k]) => k !== 'radio').map(([k,t]) =>
        `<button type="button" class="chip ${newRoomTheme===k?'on':''}" aria-pressed="${newRoomTheme===k}" data-act="rtheme" data-v="${k}">${t.ic} ${t.n}</button>`).join('')}</div>
      ${me.perks?.room || isAdmin ? '<label>Şəxsi otaq (yalnız linklə)<input type="checkbox" name="p"></label>' : ''}
      ${isAdmin ? '<label>Rəsmi radio otağı (həmişə musiqi çalır)<input type="checkbox" name="radio"></label>' : ''}
      <button type="submit" class="music-gold">+ Otaq yarat</button>
    </form>
  </section>`;
  let roomSnapshot=null;
  const drawRooms=(s)=>{
    if(s)roomSnapshot=s;
    if(!roomSnapshot || !document.getElementById('rl'))return;
    const arr = []; roomSnapshot.forEach((c) => { const v = c.val(); if (!v.private || v.owner === me.uid || isAdmin) arr.push({ id: c.key, ...v }); });
    const publicIds=arr.filter(r=>!r.private).map(r=>r.id);
    const vcount=r=>roomBots(effectiveBots(),nowMs(),r.id,publicIds).length;
    const cnt = (r) => Object.keys(r.members || {}).length;
    arr.sort((a, b) => (b.radio ? 1 : 0) - (a.radio ? 1 : 0) || cnt(b) - cnt(a) || (b.created || 0) - (a.created || 0));
    document.getElementById('rc').textContent = `${arr.length} otaq · ${arr.reduce((a, r) => a + cnt(r), 0)} real · ${arr.reduce((a,r)=>a+vcount(r),0)} virtual`;
    document.getElementById('rl').innerHTML = arr.length ? arr.map(r => `
      <div class="music-room">
        <span class="music-art" data-theme="${r.radio?'radio':esc(r.theme)}" aria-hidden="true"></span>
        <div>
          <strong>${esc(r.name)}</strong>
          ${r.radio ? '<small>RƏSMİ</small>' : ''}${r.private ? '<small>Şəxsi</small>' : ''}
          <span class="track">${svg('<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="17" rx="3" ry="2"/><ellipse cx="18" cy="15" rx="3" ry="2"/>')}${esc(r.now?.title || 'Mahnı yoxdur')}</span>
          <span>${svg(I.online)}${cnt(r)} real${vcount(r)?' · '+vcount(r)+' virtual':''} · ${esc(r.ownerNick)}</span>
        </div>
        <a class="music-gold" href="#room/${esc(r.id)}">Qoşul</a>
      </div>`).join('') : '<div class="empty">Hələ otaq yoxdur. İlk otağı sən yarat!</div>';
  };
  watch(ref(db,'rooms'),drawRooms);live.any=()=>drawRooms();
  const vt=setInterval(()=>drawRooms(),15000);pageSubs.push(()=>clearInterval(vt));
}
async function newRoom(f) {
  if(!featureAllowed('room_create'))return;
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
  where = 'Musiqi otağı: ' + R.name;
  const entry=settings.clubFeatures?.appearance===false?'none':me.appearance?.entry;if(entry && entry!=='none'&&(entry!=='vip'||isVip(me))){effect(me.nick+' otağa qoşuldu',entry);playEntrySound(me.appearance?.sound);}
  update(ref(db, 'online/' + me.uid), { where, room: rid }).catch(() => {});
  pageSubs.push(() => update(ref(db, 'online/' + me.uid), { room: null }).catch(() => {}));
  $app.innerHTML = top('rooms') + `
  <div class="mey rave">
    <div class="rv-head"><a href="#rooms" class="rv-ic rv-back" aria-label="Geri, otaqlara">‹</a>
      <div class="grow" style="min-width:0"><b>${theme(R).ic} ${esc(R.name)}</b><span id="mc"></span></div>
      <div class="vtop" id="vtop"></div>
      <a class="rv-ic" href="#plugins/${esc(rid)}" aria-label="Otaq əlavələri">⚙</a><button class="rv-ic rv-ppl" data-act="rside" aria-label="Otaqdakılar">☰<b id="pcount"></b></button></div>
    <div class="video"><div id="yt"></div><div class="idle" id="idle">${svg('<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>', 'width="40" height="40" fill="none" stroke="#e9b98a" stroke-width="1.6"')}<span>Mahnı yoxdur. 🔍 ilə axtar və əlavə et.</span></div>
      <div class="tap" id="tap" style="display:none"><button class="btn gold" data-act="unmute">Səsi aç və qoşul</button></div><div class="floats" id="rfl"></div></div>
    <div class="prog"><i id="pg"></i></div>
    <div class="ctrl rv-now">
      <button class="cb play" data-act="rplay" aria-label="Oxut / dayandır" id="bp">${PAUSE}</button>
      <div class="grow" style="min-width:0"><div id="nt" style="font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">—</div><div class="small" style="color:#e9c9a6" id="ni"></div></div>
      <button class="cb" data-act="rnext" aria-label="Növbəti" id="bn"><svg viewBox="0 0 24 24" fill="none" stroke="#ffe3c2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l10 7-10 7z"/><path d="M19 5v14"/></svg></button>
      <button class="cb" data-act="rmini" aria-label="Kiçik ekran / yalnız səs" title="Kiçik ekran" style="font-size:14px">🎧</button>
    </div>
    <div class="rv-stage">
      <div id="rsrchw" style="display:none;padding:0 12px 10px">
        <form class="rv-glass pad" data-form="yts" style="display:flex;flex-direction:column;gap:10px">
          <div class="row"><label class="grow"><span class="hide">Mahnı axtar</span><input class="vinp" name="q" placeholder="🔍 Mahnı axtar və ya YouTube linki…" autocomplete="off"></label><button class="btn gold">Axtar</button></div>
          <div id="yr" style="display:flex;flex-direction:column;gap:10px"></div>
        </form></div>
      <div class="rjoin" id="rjoin" aria-live="polite"></div>
      <div class="rchat rv-chat" id="rch"></div>
      <span id="mc2" class="hide"></span>
    </div>
    <div class="rv-sheet">
    <div id="rmore" style="display:none;flex-direction:column;gap:12px">
      <div class="vcard"><div class="ttl">Reaksiya və səs</div><div class="row" id="rbar" style="padding:10px;gap:6px;flex-wrap:wrap"></div>
        <label class="row small" style="padding:0 14px 12px;gap:10px;color:var(--v-text)">🔊 Musiqi səsi<input type="range" min="0" max="100" id="rvol" style="flex:1;accent-color:var(--gold)"></label></div>
      <div class="vcard" id="rset"></div><div class="vcard pad"><label class="row small"><input type="checkbox" id="aur-dj-voice" data-feature-key="radio"> Virtual DJ · mahnı elanlarını cihazda səsləndir</label>${R.owner===me.uid&&R.radio&&!R.private?`<a class="btn ghost sm" href="#radioplan/${esc(rid)}">Radio proqramını planlaşdır</a>`:""}</div>
      <div class="vcard"><div class="ttl">Növbə <span id="qc"></span></div><div id="ql"></div></div>
      <div class="vcard"><div class="ttl">🎤 Səsli söhbət</div><div id="vbox"></div><div id="vaud" style="display:none"></div></div>
      <div class="vcard"><div class="ttl">🕘 Son çalınanlar</div><div id="rhist"></div></div>
      <div class="vcard"><div class="ttl">❤️ Sevimlilərim</div><div id="rfavs"></div></div>
      <div class="vcard">
        <button class="vrow" data-act="share" style="width:100%;background:none;border:0;border-bottom:1px solid #241d42;cursor:pointer;font-size:14px">Linki paylaş <span class="small" style="color:var(--v-dim)">›</span></button>
        ${R.owner === me.uid || isAdmin ? `<button class="vrow" data-act="delroom" data-rid="${rid}" style="width:100%;background:none;border:0;border-bottom:1px solid #241d42;cursor:pointer;font-size:14px;color:var(--red)">Otağı bağla <span class="small">›</span></button>` : ''}
        <a class="vrow" href="#rooms">Bütün otaqlar <span class="small" style="color:var(--v-dim)">›</span></a>
      </div>
    </div>
    </div>
    <div class="rv-bar">
      <button class="rv-mic" data-feature-key="room_voice" data-act="rvoice" aria-label="Səsli söhbətə qoşul">🎙</button>
      ${me.muted ? '<div class="grow small" style="color:#e9c9a6;padding-left:74px">Sən susdurulmusan.</div>' : `
      <form class="grow row" data-form="rchat" data-rid="${rid}" style="gap:6px;padding-left:74px"><label class="grow"><span class="hide">Mesaj</span><input class="rv-inp" name="t" maxlength="300" placeholder="Söhbət" autocomplete="off"></label><button class="rv-ic" data-keep aria-label="Göndər">➤</button></form>`}
      <button class="rv-ic" data-act="rsearch" aria-label="Mahnı axtar">🔍</button>
      <button class="rv-ic" data-act="share" aria-label="Paylaş">↗</button>
      <button class="rv-ic" data-act="rmore2" aria-label="Daha çox">⋯</button>
    </div>
  </div>
  <div class="rv-shade" data-act="rside" aria-hidden="true"></div>
  <aside class="rv-side" id="rside" aria-label="Otaqdakılar"><div class="rvs-h"><b>Otaqdakılar</b><span id="pc2"></span></div><div id="rsl"></div><div id="virtual-room-list"></div></aside>`;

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
    const tog = (k, l, def) => { const on = cfg[k] === undefined ? def : !!cfg[k]; return `<div class="vrow" style="font-size:13px"><span>${l}</span><button class="sw ${on ? 'on' : ''}" data-act="rcfg" data-k="${k}" data-v="${on ? '0' : '1'}" ${isOwner() ? '' : 'disabled'} aria-label="${l}"><i></i></button></div>`; };
    el.innerHTML = `<div class="ttl">⚙️ Otaq qaydaları <span>${isOwner() ? 'sən idarə edirsən' : 'yalnız sahibi dəyişir'}</span></div>
      <div class="pad" style="display:flex;flex-direction:column;gap:8px;padding-bottom:4px">
        <div class="small" style="color:var(--v-dim)">Mahnı əlavə etmək</div><div class="row" style="gap:6px;flex-wrap:wrap">${opt('add', 'all', 'Hamı')}${opt('add', 'friends', 'Sahibin dostları')}${opt('add', 'owner', 'Yalnız sahibi')}</div>
        <div class="small" style="color:var(--v-dim)">Dayandırmaq / keçmək</div><div class="row" style="gap:6px;flex-wrap:wrap">${opt('ctl', 'all', 'Hamı')}${opt('ctl', 'owner', 'Yalnız sahibi')}</div></div>
      ${tog('dj', '🎧 DJ növbəsi (hər kəs növbə ilə)', false)}${tog('auto', '🔁 Avto-pleylist (növbə boşalanda)', true)}
      ${isOwner() && ms.length ? `<div class="small pad" style="color:var(--v-dim);padding-bottom:0">Otaqdakılar</div>${ms.map(([id, nick]) => `<div class="vrow" style="font-size:13px"><a href="#profile/${id}" style="color:#f1eefc">${esc(nick)}</a><button class="chip" data-act="rkick" data-uid="${id}" data-nick="${esc(nick)}" style="color:var(--red)">Çıxar</button></div>`).join('')}` : ''}`;
  };
  watch(ref(db, `rooms/${rid}/cfg`), (s) => { cfg = s.val() || {}; drawSet(); drawNow(); });
  watch(ref(db, `rooms/${rid}/banned/${me.uid}`), (s) => { if (s.val() === true && !isAdmin) { toast('Səni bu otaqdan çıxarıblar'); location.hash = '#rooms'; } });
  if (R.owner !== me.uid) watch(ref(db, `friends/${R.owner}/${me.uid}`), (s) => { isFriendOfOwner = s.val() === 'ok'; });
  watch(query(ref(db, `roomhist/${rid}`), limitToLast(40)), (s) => { hist = []; s.forEach((c) => { hist.push(c.val()); }); });
  let quietUntil = 0; const quiet = () => { quietUntil = Date.now() + 2000; };
  const pos = () => !now ? 0 : now.paused ? (now.pos || 0) : Math.max(0, (nowMs() - now.startAt) / 1000);

  watch(ref(db, `rooms/${rid}/owner`), (s) => { if (!s.exists()) { toast('Otaq bağlandı'); location.hash = '#rooms'; } else R = { ...R, owner: s.val() }; });
  let publicIds=[];
  const assigned=()=>R.private?[]:roomBots(effectiveBots(),nowMs(),rid,publicIds);
  const virtualRoomRefresh=()=>{
    const el=document.getElementById('virtual-room-list');if(!el)return;
    const bots=assigned();
    el.innerHTML=bots.length?'<div class="small pad">Virtual iştirakçılar · simulyasiya</div>'+bots.map(virtualRow).join(''):'';
    const n=Object.keys(members).length, suffix=bots.length?' · '+bots.length+' virtual':'';
    for(const id of ['mc','mc2','pc2']){const el=document.getElementById(id);if(el)el.textContent=n+' real'+suffix;}
  };
  let joinKnown = null;
  const joinNote = async (uid, nick, txt = 'qoşuldu', base = null) => {
    let u = base || { nick };
    try { const o = (await get(ref(db, 'online/' + uid))).val(); if (o) u = { ...o, nick: o.nick || nick }; } catch (e) {}
    const box = document.getElementById('rjoin'); if (!box) return;
    const el = document.createElement('div'); el.className = 'rj';
    el.innerHTML = `<span class="rjname">${esc(u.nick)}</span><span class="rjtx">${txt}</span>${avatar(u, 'rjav')}`;
    box.appendChild(el); while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 600); }, 6000);
  };
  watch(ref(db, `rooms/${rid}/members`), (s) => {
    members = s.val() || {}; const n = Object.keys(members).length; drawSet();
    if (joinKnown) Object.entries(members).forEach(([uid, nick]) => { if (!joinKnown.has(uid) && uid !== me.uid) joinNote(uid, typeof nick === 'string' ? nick : '?'); });
    joinKnown = new Set(Object.keys(members));
    const pc = document.getElementById('pcount'); if (pc) pc.textContent = n;
    try { drawSide(); } catch (e) {}
    virtualRoomRefresh();
    drawNow();
  });
  let djSpoken='',djAudio=document.getElementById('aur-dj-voice'),djSpeaking=false;const djSay=()=>{if(!djAudio?.checked||!now?.vid||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;const id=now.vid+':'+now.startAt;if(id===djSpoken)return;djSpoken=id;const u=new SpeechSynthesisUtterance('Virtual DJ. Növbəti mahnı: '+String(now.title||'').slice(0,100));u.lang='az-AZ';u.rate=.9;djSpeaking=true;u.onend=u.onerror=()=>{djSpeaking=false};speechSynthesis.speak(u)};if(djAudio)djAudio.onchange=()=>{if(djAudio.checked){djSpoken='';djSay()}else if(djSpeaking)speechSynthesis.cancel()};pageSubs.push(()=>{if(djSpeaking)window.speechSynthesis?.cancel()});watch(ref(db, `rooms/${rid}/now`), (s) => { const oldVid=now?.vid; now = s.val(); drawNow(); sync(); if(oldVid!==now?.vid)djSay(); });
  watch(query(ref(db, `rooms/${rid}/queue`), orderByChild('ts')), (s) => {
    queue = []; s.forEach((c) => { queue.push({ key: c.key, ...c.val() }); });
    document.getElementById('qc').textContent = queue.length;
    document.getElementById('ql').innerHTML = queue.length ? queue.map((q, i) => `<div class="vrow" style="font-size:13px;gap:10px"><b style="width:18px;color:var(--v-dim)">${i + 1}</b><span class="grow" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(q.title)}</span><span class="small" style="color:var(--v-dim)">${esc(q.by)}</span></div>`).join('') : '<div class="empty" style="color:var(--v-dim)">Növbə boşdur</div>';
  });
  watch(query(ref(db, `roomchat/${rid}`), limitToLast(60)), (s) => {
    const el = document.getElementById('rch'); if (!el) return;
    const arr = []; s.forEach((c) => { arr.push(c.val()); });
    el.innerHTML = arr.length ? arr.map((m) => `<div><b style="color:${m.color && isHex(m.color) ? m.color : '#c4b2ff'}">${esc(m.nick)}:</b> ${stickerMarkup(m.text)}</div>`).join('') : '<div style="color:var(--v-dim)">Hələ mesaj yoxdur</div>';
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
  let vPeers = {}, vKnown = null, myFr = {}; const pInfo = {};
  watch(ref(db, 'friends/' + me.uid), (s) => { myFr = s.val() || {}; drawSide(); });
  function drawSide() {
    const el = document.getElementById('rsl'); if (!el) return;
    const ids = Object.keys(members).sort((a, b) => (a === me.uid ? -1 : b === me.uid ? 1 : (vPeers[b] ? 1 : 0) - (vPeers[a] ? 1 : 0)));
    const pc2 = document.getElementById('pc2'); if (pc2) pc2.textContent = ids.length + ' nəfər';
    el.innerHTML = ids.map((id) => {
      const nick = typeof members[id] === 'string' ? members[id] : '?', info = pInfo[id] || {}, v = vPeers[id];
      const mic = v ? (v.muted ? '<span class="rsm off">🔇</span>' : '<span class="rsm on">🎙</span>') : '<span class="rsm" aria-label="səsdə deyil"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#e9c9a6" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16"/></svg></span>';
      const fr = id === me.uid ? '<span class="small" style="color:#e9c9a6">sən</span>' : myFr[id] === 'ok' ? '<span class="rsfr ok" title="Dostsunuz">✓</span>' : myFr[id] ? '<span class="rsfr" title="Təklif var">⏳</span>'
        : `<button class="rsfr" data-act="fradd" data-uid="${id}" data-nick="${esc(nick)}" aria-label="Dostluq təklifi göndər">👤+</button>`;
      return `<div class="rsi">${id === me.uid ? '' : `<a href="#profile/${id}" class="rsa" aria-label="${esc(nick)} profili"></a>`}<div class="rsav ${v && !v.muted ? 'talk' : ''}">${avatar({ nick, ava: info.ava || v?.ava, perks: info.vip ? { vip: info.vip } : null })}</div>
        <div class="grow" style="min-width:0"><b class="rsn" style="color:${info.sex === 'Q' ? 'var(--q)' : '#fff'}">${isVip(info) ? '💎 ' : ''}${esc(nick)}</b><div class="rss">${mic}<span>${info.age ? info.age + ' yaş' : ''}${info.city ? ' · ' + esc(info.city) : ''}</span></div></div>${fr}</div>`;
    }).join('') || '<div class="empty" style="color:#e9c9a6">Heç kim yoxdur</div>';
    virtualRoomRefresh();
    ids.forEach((id) => { if (!(id in pInfo)) { pInfo[id] = null; get(ref(db, 'online/' + id)).then((s) => { pInfo[id] = s.val() || {}; drawSide(); }).catch(() => {}); } });
  }
  watch(ref(db,'rooms'),s=>{publicIds=[];s.forEach(c=>{if(!c.val()?.private)publicIds.push(c.key);});virtualRoomRefresh();});
  live.any=virtualRoomRefresh;
  const vbTimer=setInterval(virtualRoomRefresh,15000);pageSubs.push(()=>clearInterval(vbTimer));
  document.body.classList.add('inroom');
  pageSubs.push(() => document.body.classList.remove('rvside', 'inroom', 'rvsheet'));
  const drawVTop = () => {
    const el = document.getElementById('vtop'); if (!el) return;
    const ids = Object.keys(vPeers).sort((a, b) => (a === me.uid ? -1 : b === me.uid ? 1 : (vPeers[a].ts || 0) - (vPeers[b].ts || 0)));
    const shown = ids.slice(0, 4), more = ids.length - shown.length;
    el.innerHTML = shown.map((id) => { const p = vPeers[id];
      return `<button class="vtp ${vKnown && !vKnown.has(id) ? 'new' : ''} ${p.muted ? 'mut' : ''}" ${id === me.uid ? 'data-act="vmute" aria-label="Səsimi bağla / aç"' : `aria-label="${esc(p.nick)}" tabindex="-1"`}>${avatar({ nick: p.nick, ava: p.ava })}<i>${p.muted ? '🔇' : '🎙'}</i></button>`; }).join('')
      + (more > 0 ? `<span class="vtmore">+${more}</span>` : '');
    const mic = document.querySelector('.rv-mic');
    if (mic) { mic.classList.toggle('on', voiceOn); mic.classList.toggle('mut', !!(voiceOn && vPeers[me.uid]?.muted)); mic.textContent = voiceOn && vPeers[me.uid]?.muted ? '🔇' : '🎙'; mic.setAttribute('aria-label', voiceOn ? 'Səsli söhbətdən çıx' : 'Səsli söhbətə qoşul'); }
  };
  roomCtl.voice = voiceRoom(rid, (on) => { voiceOn = on; applyVol(); drawVTop(); }, {
    onPeers: (p) => {
      vPeers = p || {};
      if (vKnown) Object.entries(vPeers).forEach(([id, v]) => { if (!vKnown.has(id) && id !== me.uid) joinNote(id, v.nick, '🎙 səsə qoşuldu', { nick: v.nick, ava: v.ava }); });
      drawVTop(); drawSide(); vKnown = new Set(Object.keys(vPeers));
    },
  });
  roomCtl.micTap = () => { if (voiceOn) roomCtl.voice.leave(); else roomCtl.voice.join(); };
  if(enabled('stickers'))stickerBar($app.querySelector('form[data-form=rchat]'),me.appearance?.sticker);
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
  if(!featureAllowed('room_chat'))return;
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
      <div class="grow"><div style="font-size:12px;font-weight:600">${esc(r.title)}</div><div class="small" style="color:var(--v-dim)">${esc(r.ch)}</div></div>
      <button type="button" class="btn gl sm" data-act="addq" data-i="${i}" aria-label="Növbəyə əlavə et" style="width:36px;padding:0;font-size:16px">+</button></div>`).join('') : '<div class="small" style="color:var(--v-dim)">Heç nə tapılmadı</div>');
  } catch (e) { box.innerHTML = `<div class="small" style="color:var(--red)">${esc(errText(e))}</div>`; }
}

/* ---------- Admin ---------- */
const SET_LABELS = { filterOn: 'Söyüş filtri' };
function admin(arg) {
  if (arg === 'users') return adminUsersPage();
  setWhere('Dəhliz');
  $app.innerHTML = top('admin') + strip('Admin panel', esc(me.nick)) + `
  <div class="page">
    <a class="fc-admin-entry card pad" href="#featureadmin"><span>⚙</span><div><b>Funksiyaların idarəetmə mərkəzi</b><small>Saytın bütün bölmələri · aç / bağla · toplu ayarlar</small></div><strong>›</strong></a>
    <a class="card pad row" href="#premiumadmin"><b class="grow">💎 Premium mağaza — qiymətlər və müraciətlər</b><span>›</span></a>
    <a class="card pad row" href="#communityadmin"><b class="grow">📋 Təkliflər, audit və tapşırıqlar</b><span>›</span></a><a class="card pad row" href="#clubadmin"><b class="grow">⚙️ Admin PRO — yeni idarəetmə mərkəzi</b><span>›</span></a>
    <div class="grid2" id="ast"></div>
    <a class="card pad row" href="#admin/users" style="color:var(--text);gap:12px"><span style="font-size:26px">👥</span><div class="grow"><b style="font-size:16px">İstifadəçilər</b><div class="small muted" id="aulc">Yüklənir…</div></div><span style="color:var(--gold-t);font-size:22px">›</span></a>
    <form class="card pad virtual-admin" data-form="virtualset"><b>Virtual iştirakçılar</b>
      <div class="small muted">Simulyasiya · real istifadəçi sayına, oyun nəticələrinə və balanslara daxil edilmir.</div>
      <label><input type="checkbox" name="enabled" ${botConfig(effectiveBots()).configuredEnabled?'checked':''}> Aktiv</label>
      <label>Maksimum say (0–150)<input class="inp" type="number" min="0" max="150" required name="cap" value="${botConfig(effectiveBots()).cap}"></label>
      <label><input type="checkbox" name="rotate" ${botConfig(effectiveBots()).rotate?'checked':''}> Hər 5 dəqiqədə say və iştirakçı dəyişsin</label>
      <label><input type="checkbox" name="chat" ${botConfig(effectiveBots()).chat?'checked':''}> Hazır cavablı şəxsi söhbət</label>
      <label><input type="checkbox" name="rooms" ${botConfig(effectiveBots()).rooms?'checked':''}> Musiqi otaqlarında virtual iştirakçılar</label>
      <div class="small muted" id="virtual-summary"></div><button class="btn gold">Yadda saxla</button>
    </form>
    <div class="card" style="overflow:hidden"><div class="ttl">🔑 Şifrə istəkləri <span id="arqc"></span></div><div id="arq"><div class="empty">Yüklənir…</div></div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">💳 Ödəniş istəkləri <span id="apc"></span></div><div id="apl"><div class="empty">Yüklənir…</div></div></div>
    <form class="card pad" data-form="m10set" style="display:flex;flex-direction:column;gap:8px"><b>m10 hesabın</b>
      <div class="small muted">İstifadəçilər “AZN artır” səhifəsində bu nömrəni görüb pul köçürəcək.</div>
      <label><span class="hide">m10 nömrəsi</span><input class="inp" name="n" placeholder="+994 50 123 45 67" value="${esc(settings.m10 || '')}" autocomplete="off"></label>
      <label><span class="hide">Ad</span><input class="inp" name="nm" placeholder="Ad Soyad (istəyə görə)" value="${esc(settings.m10name || '')}" autocomplete="off"></label>
      <button class="btn gold">Yadda saxla</button></form>
    <div class="card" style="overflow:hidden"><div class="ttl">Şikayətlər <span id="arc"></span></div><div id="ar"></div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">Musiqi otaqları</div><div id="arm"></div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">Mağaza qiymətləri <span>AZN manatla</span></div><form data-form="prices" id="apr"></form></div>
    <form class="card pad" data-form="announce" style="display:flex;flex-direction:column;gap:8px"><b>Elan (Dəhlizdə görünür)</b>
      <label><span class="hide">Elan</span><textarea class="inp" name="a" maxlength="300">${esc(settings.announce || '')}</textarea></label>
      <div class="grid2"><button class="btn gold">Göstər</button><button type="button" class="btn ghost" data-act="clearann">Sil</button></div></form>
    <div class="card" style="overflow:hidden"><div class="ttl">🎁 Hədiyyə qiymətləri <span>bal ilə</span></div><form data-form="gifts" id="agf"></form></div>
    <form class="card pad" data-form="ytkey" style="display:flex;flex-direction:column;gap:8px"><b>YouTube API açarı</b>
      <div class="small muted">Musiqi otağında mahnı axtarışı üçün. Açarı dəyişəndə saytı yeniləmək lazım deyil.</div>
      <label><span class="hide">YouTube açarı</span><input class="inp" name="k" placeholder="AIza…" value="${esc(settings.ytKey || '')}" autocomplete="off"></label>
      <button class="btn gold">Açarı yadda saxla</button></form>
    <div class="card" style="overflow:hidden"><div class="ttl">Sayt ayarları</div><div class="list" id="aset"></div></div>
  </div>`;
  const drawSet = () => {
    const el = document.getElementById('aset'); if (!el) return;
    el.innerHTML = Object.entries(SET_LABELS).map(([k, l]) => { const on = settings[k] !== false; return `<div><span>${l}</span><button class="sw ${on ? 'on' : ''}" data-act="aset" data-k="${k}" aria-pressed="${on}" aria-label="${l}"><i></i></button></div>`; }).join('') + `<div style="flex-wrap:wrap;gap:6px"><span>Mövsüm teması</span><div class="row" style="gap:6px;flex-wrap:wrap">${[['auto', 'Avtomatik'], ['off', 'Söndür'], ['yeniil', '🎄 Yeni il'], ['novruz', '🌱 Novruz'], ['sevgi', '💘 14 Fevral']].map(([k, l]) => `<button class="chip ${(settings.season || 'auto') === k ? 'on' : ''}" data-act="aseason" data-v="${k}">${l}</button>`).join('')}</div></div>`;
    const p = document.getElementById('apr');
    p.innerHTML = Object.keys(ITEMS).map((k) => `<div class="person"><span class="grow">${ITEMS[k][0]}</span>
      <label><span class="hide">${ITEMS[k][0]} bal</span><input class="inp" name="${k}_bal" type="number" min="0" value="${shop[k]?.bal ?? ''}" placeholder="Bal" style="width:92px;height:36px"></label>
      <label><span class="hide">${ITEMS[k][0]} AZN</span><input class="inp" name="${k}_azn" type="number" min="0" step="0.01" value="${shop[k]?.azn != null ? azn(shop[k].azn) : ''}" placeholder="AZN" style="width:72px;height:36px"></label></div>`).join('') +
      '<div class="pad"><button class="btn gold" style="width:100%">Qiymətləri yadda saxla</button></div>';
  };
  const drawGifts = () => { const el = document.getElementById('agf'); if (!el) return;
    const keys = Object.keys(giftcat);
    el.innerHTML = keys.length ? keys.map((k) => `<div class="person"><span style="font-size:21px">${esc(giftcat[k].icon)}</span><span class="grow">${esc(giftcat[k].name)}</span><label><span class="hide">${esc(giftcat[k].name)} qiyməti</span><input class="inp" name="g_${k}" type="number" min="1" value="${giftcat[k].bal}" style="width:100px;height:36px"></label></div>`).join('') + '<div class="pad"><button class="btn gold" style="width:100%">Qiymətləri yadda saxla</button></div>'
      : '<div class="pad"><button type="button" class="btn gold" style="width:100%" data-act="gseed">Standart hədiyyələri yarat (gül, ürək, maşın…)</button></div>'; };
  const drawVirtualAdmin=()=>{const el=document.getElementById('virtual-summary');if(el)el.textContent='Aktiv virtual bot: '+virtualActive().length;};
  live.any = () => { drawSet(); drawGifts(); drawVirtualAdmin(); }; drawSet(); drawGifts(); drawVirtualAdmin();
  const va=setInterval(drawVirtualAdmin,15000);pageSubs.push(()=>clearInterval(va));
  const stats = { online: 0, users: '…', today: '…', rooms: 0, reports: 0, yt: 0 };
  const drawStats = () => { const el = document.getElementById('ast'); if (el) el.innerHTML = [['Online indi', stats.online], ['Qeydiyyatlı', stats.users], ['Bu gün qeydiyyat', stats.today], ['Musiqi otağı', stats.rooms], ['Yeni şikayət', stats.reports], ['Ödəniş gözləyir', stats.pay || 0], ['Bu gün YouTube', stats.yt + ' / 100']].map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join(''); };
  get(ref(db, 'users')).then((us) => {
    const start = new Date(); start.setHours(0, 0, 0, 0); let today = 0;
    us.forEach((c) => { if ((c.val().created || 0) >= start.getTime()) today++; });
    stats.users = us.size; stats.today = today; drawStats();
    const el = document.getElementById('aulc'); if (el) el.textContent = `${us.size} nəfər · bu gün +${today} · siyahı, axtarış, ətraflı məlumat`;
  }).catch(() => {});
  watch(ref(db, 'online'), (s) => { stats.online = s.size; drawStats(); });
  watch(ref(db, 'stats/yt/' + dayKey()), (s) => { stats.yt = s.val() || 0; drawStats(); });
  watch(ref(db, 'payreq'), (s) => {
    const arr = []; s.forEach((u) => { u.forEach((c) => { const v = c.val(); if (v.status === 'pending') arr.push({ id: c.key, ...v }); }); });
    arr.sort((a, b) => (a.ts || 0) - (b.ts || 0));
    stats.pay = arr.length; drawStats();
    const el = document.getElementById('apl'); if (!el) return;
    document.getElementById('apc').textContent = arr.length ? arr.length + ' gözləyir' : '';
    el.innerHTML = arr.length ? arr.map((p) => `<div class="person" style="align-items:flex-start;gap:10px">
      ${p.img && /^data:image\/jpeg;base64,/.test(p.img) ? `<a href="${p.img}" target="_blank" rel="noopener"><img src="${p.img}" alt="Qəbz" style="width:56px;height:56px;object-fit:cover;border-radius:8px"></a>` : '<span style="font-size:26px">💳</span>'}
      <div class="grow"><a href="#profile/${p.uid}"><b>${esc(p.nick)}</b></a> · <b style="color:var(--gold-t)">${azn(p.amt)} AZN</b><div class="small muted">${tm(p.ts)}${p.ref ? ' · ' + esc(p.ref) : ''}</div>
        <div class="row" style="gap:6px;margin-top:6px"><button class="btn gold sm" data-act="payok" data-uid="${p.uid}" data-id="${p.id}">Təsdiqlə</button><button class="btn ghost sm" data-act="payno" data-uid="${p.uid}" data-id="${p.id}">Rədd et</button></div></div></div>`).join('')
      : '<div class="empty">Gözləyən ödəniş yoxdur</div>';
  });
  watch(ref(db, 'resetreq'), (s) => {
    const arr = []; s.forEach((c) => { arr.push({ k: c.key, ...c.val() }); }); arr.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const el = document.getElementById('arq'); if (!el) return;
    document.getElementById('arqc').textContent = arr.length ? arr.length + ' gözləyir' : '';
    el.innerHTML = arr.length ? arr.map((r) => `<div class="person" style="align-items:flex-start"><div class="grow"><b>${esc(r.nick)}</b><div class="small muted">${esc(r.c)} · ${tm(r.ts)}</div>
      <div class="row" style="gap:6px;margin-top:6px"><button class="btn gold sm" data-act="apass" data-nick="${esc(r.nick)}" data-rk="${esc(r.k)}">🔑 Yeni şifrə qoy</button><button class="btn ghost sm" data-act="arqdel" data-rk="${esc(r.k)}">Sil</button></div></div></div>`).join('') : '<div class="empty">İstək yoxdur</div>';
  });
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
}
async function adminFind(nick) {
  const s = await get(ref(db, 'nicks/' + nick.trim().toLowerCase()));
  if (!s.exists()) return toast('Bu nick tapılmadı');
  location.hash = '#auser/' + s.val();
}
async function adminSetPass(uid, nick, rk) {
  if (!uid && nick) { const s = await get(ref(db, 'nicks/' + nick.trim().toLowerCase())); if (!s.exists()) return toast('Bu nick tapılmadı'); uid = s.val(); }
  const p = prompt(`${nick || 'İstifadəçi'} üçün YENİ şifrə yaz (ən azı 6 simvol).\nSonra bu şifrəni ona özün de.`);
  if (p == null) return; const pass = p.trim();
  if (pass.length < 6) return toast('Şifrə ən azı 6 simvol olmalıdır');
  try {
    toast('Dəyişdirilir…');
    const r = await fetch('/api/setpass', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify({ uid, pass }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return toast(j.error || 'Alınmadı');
    if (rk) remove(ref(db, 'resetreq/' + rk)).catch(() => {});
    alert(`✅ Şifrə dəyişdi.\n\nNick: ${nick || ''}\nYeni şifrə: ${pass}\n\nBunu istifadəçiyə göndər. O, girəndən sonra Profil → “Şifrəni dəyiş” ilə öz şifrəsini qoya bilər.`);
  } catch (e) { toast(errText(e)); }
}
async function changeMyPass(f) {
  const o = f.o.value, n = f.n.value, n2 = f.n2.value;
  if (n.length < 6) return toast('Yeni şifrə ən azı 6 simvol olmalıdır');
  if (n !== n2) return toast('Yeni şifrələr eyni deyil');
  try {
    const u = auth.currentUser;
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, o));
    await updatePassword(u, n);
    f.reset(); toast('✅ Şifrən dəyişdi');
  } catch (e) { toast(e?.code === 'auth/invalid-credential' || e?.code === 'auth/wrong-password' ? 'Köhnə şifrə səhvdir' : errText(e)); }
}
let adminUsersCtl = null, auTab = 'all', auShow = 40, auSort = 'new';
function adminUsersPage() {
  setWhere('Dəhliz');
  $app.innerHTML = top('admin') + strip('👥 İstifadəçilər', '<a href="#admin" class="chip">‹ Admin panel</a>') + `
  <div class="page">
    <div class="row" style="gap:8px"><label class="grow"><span class="hide">Axtar</span><input class="inp" id="auf" placeholder="Nick və ya ID ilə axtar…" autocomplete="off"></label><button class="btn ghost" data-act="aureload" aria-label="Yenilə" style="width:48px;padding:0">⟳</button></div>
    <div class="tabs" id="aut"></div>
    <div class="row" style="gap:6px;flex-wrap:wrap" id="aus"></div>
    <div class="card" style="overflow:hidden"><div class="ttl">Siyahı <span id="aulc"></span></div><div id="aul"><div class="empty">Yüklənir…</div></div></div>
  </div>`;
  let allUsers = [], onlineSet = {};
  const SORTS = [['new', 'Ən yeni'], ['seen', 'Son giriş'], ['bal', 'Bal'], ['azn', 'AZN'], ['az', 'A–Z']];
  const draw = () => {
    const box = document.getElementById('aul'); if (!box) return;
    const f = (document.getElementById('auf')?.value || '').trim().toLowerCase();
    const tabs = [['all', 'Hamısı', allUsers.length], ['on', 'Online', allUsers.filter((u) => onlineSet[u.uid]).length], ['ban', 'Ban/susdurulan', allUsers.filter((u) => u.banned || u.muted).length]];
    document.getElementById('aut').innerHTML = tabs.map(([k, l, n]) => `<button data-act="autab" data-v="${k}" class="${auTab === k ? 'on' : ''}" style="height:40px;font-size:12px">${l} (${n})</button>`).join('');
    document.getElementById('aus').innerHTML = '<span class="small muted" style="align-self:center">Sırala:</span>' + SORTS.map(([k, l]) => `<button class="chip ${auSort === k ? 'on' : ''}" data-act="ausort" data-v="${k}">${l}</button>`).join('');
    let list = allUsers.filter((u) => auTab === 'all' || (auTab === 'on' ? onlineSet[u.uid] : (u.banned || u.muted)));
    if (f) list = list.filter((u) => (u.nick || '').toLowerCase().includes(f) || String(u.id || '').includes(f));
    const by = { new: (a, b) => (b.created || 0) - (a.created || 0), seen: (a, b) => (b.dev?.ts || 0) - (a.dev?.ts || 0), bal: (a, b) => (b.bal || 0) - (a.bal || 0), azn: (a, b) => (b.azn || 0) - (a.azn || 0), az: (a, b) => (a.nick || '').localeCompare(b.nick || '') };
    list.sort(by[auSort] || by.new);
    document.getElementById('aulc').textContent = list.length + ' nəfər';
    box.innerHTML = list.length ? list.slice(0, auShow).map((u) => `
      <a class="person" href="#auser/${u.uid}" style="color:var(--text);border-bottom:1px solid #1f2533">
        ${avatar(u, '', !!onlineSet[u.uid])}
        <div class="grow" style="min-width:0"><span class="nick" style="color:${nickColor(u)}">${esc(u.nick)}</span> <span class="small muted">#${u.id || ''}</span>${u.banned ? ' <span class="tag adm">ban</span>' : ''}${u.muted ? ' <span class="tag gold">susdurulub</span>' : ''}
          <div class="small muted">${u.sex === 'Q' ? 'Qadın' : 'Kişi'}, ${esc(u.age)} · ${u.dev ? (u.dev.t === 'Telefon' ? '📱' : u.dev.t === 'Planşet' ? '📲' : '💻') + ' ' + esc(u.dev.os || '') : 'cihaz —'} · ${onlineSet[u.uid] ? '<b style="color:#4caf7a">online</b>' : 'son: ' + (u.dev?.ts ? tm(u.dev.ts) : '—')}</div></div>
        <span class="small muted">›</span></a>`).join('') + (list.length > auShow ? `<div class="pad"><button class="btn ghost" style="width:100%" data-act="aumore">Daha çox (${list.length - auShow})</button></div>` : '')
      : '<div class="empty">Heç kim tapılmadı</div>';
  };
  const load = async () => {
    const s = await get(ref(db, 'users'));
    allUsers = []; s.forEach((c) => { allUsers.push({ uid: c.key, ...c.val() }); });
    draw();
  };
  adminUsersCtl = { reload: load, tab: (v) => { auTab = v; auShow = 40; draw(); }, sort: (v) => { auSort = v; draw(); }, more: () => { auShow += 40; draw(); } };
  pageSubs.push(() => { adminUsersCtl = null; });
  document.getElementById('auf').addEventListener('input', () => { auShow = 40; draw(); });
  load();
  watch(ref(db, 'online'), (s) => { onlineSet = {}; s.forEach((c) => { onlineSet[c.key] = c.val(); }); draw(); });
}
let adminUser = null;
const fullDate = (ts) => ts ? new Date(ts).toLocaleString('az-AZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
function adminUserPage(uid) {
  if (!uid) return adminUsersPage();
  setWhere('Dəhliz');
  adminUser = null;
  $app.innerHTML = top('admin') + strip('İstifadəçi məlumatı', '<a href="#admin/users" class="chip">‹ Siyahı</a>') + `<div class="page" id="aup"><div class="empty">Yüklənir…</div></div>`;
  let u = null, on = null, pays = [], fr = 0, gifts = 0;
  const row = (k, v) => `<div><span class="muted">${k}</span><b style="text-align:right;max-width:62%;overflow-wrap:anywhere">${v}</b></div>`;
  const draw = () => {
    const el = document.getElementById('aup'); if (!el) return;
    if (!u) { el.innerHTML = '<div class="empty">İstifadəçi tapılmadı</div>'; return; }
    adminUser = { uid, ...u };
    const dv = u.dev;
    el.innerHTML = `
    <div class="card pad row" style="gap:12px">${avatar(u, '', !!on)}<div class="grow">${nickHtml(u, uid)} <span class="small muted">#${u.id || ''}</span>
      <div class="small" style="margin-top:3px">${on ? `<b style="color:#4caf7a">● Online</b> · ${esc(on.where || '')}` : `<span class="muted">Offline · son giriş ${fullDate(dv?.ts)}</span>`}</div>
      ${u.banned ? '<span class="tag adm">ban</span> ' : ''}${u.muted ? '<span class="tag gold">susdurulub</span>' : ''}</div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">🔐 Giriş</div><div class="list">
      ${row('Giriş üsulu', 'Nick + şifrə')}
      ${row('Giriş nicki', esc(u.nick))}
      ${row('Şifrə', `<button class="btn gl sm" data-act="apass" data-uid="${uid}" data-nick="${esc(u.nick)}">🔑 Yeni şifrə qoy</button>`)}
      ${row('Daxili ID', `<span class="small">${esc(uid)}</span>`)}
    </div><div class="pad small muted" style="padding-top:6px">Köhnə şifrə şifrələnmiş saxlanır, görünmür. Unudubsa, “Yeni şifrə qoy” bas, yeni şifrəni ona de.</div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">📱 Cihaz (son giriş)</div><div class="list">
      ${dv ? row('Növ', `${dv.t === 'Telefon' ? '📱' : dv.t === 'Planşet' ? '📲' : '💻'} ${esc(dv.t)}`) + (dv.md ? row('Model', esc(dv.md)) : '') + row('Sistem', esc(dv.os || '—')) + row('Brauzer', esc(dv.br || '—')) + row('Vaxt', fullDate(dv.ts)) : '<div><span class="muted">Bu yeniləmədən sonra hələ girməyib</span></div>'}
    </div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">👤 Şəxsi</div><div class="list">
      ${row('Cins', u.sex === 'Q' ? 'Qadın' : 'Kişi')}
      ${row('Yaş', esc(u.age))}
      ${u.city ? row('Şəhər', esc(u.city)) : ''}
      ${u.status ? row('Status', esc(u.status)) : ''}
      ${u.bio ? row('Haqqında', esc(u.bio)) : ''}
      ${row('Qeydiyyat', fullDate(u.created))}
      ${row('Rütbə', RANKS[u.rank] || 'İstifadəçi')}
      ${row('VIP', isVip(u) ? '⭐ var' : 'yox')}
      ${row('Dostlar', fr)}
    </div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">💰 Balans</div><div class="list">
      ${row('Bal', fmtBal(u.bal))}
      ${row('AZN', azn(u.azn) + ' ₼')}
      ${u.bank ? row('Bankda', fmtBal(u.bank.amt)) : ''}
    </div></div>
    <div class="card" style="overflow:hidden"><div class="ttl">💳 Ödənişləri <span>${pays.length}</span></div>
      ${pays.length ? pays.map((p) => `<div class="person"><div class="grow"><b>${azn(p.amt)} AZN</b><div class="small muted">${fullDate(p.ts)}${p.ref ? ' · ' + esc(p.ref) : ''}</div></div><b class="small" style="color:${p.status === 'ok' ? '#4caf7a' : p.status === 'no' ? 'var(--red)' : '#f0c46a'}">${p.status === 'ok' ? 'Təsdiqləndi' : p.status === 'no' ? 'Rədd' : 'Gözləyir'}</b></div>`).join('') : '<div class="empty">Ödəniş yoxdur</div>'}</div>
    <div class="card pad" style="display:flex;flex-direction:column;gap:8px"><b>⚙️ İdarə</b>
      <div class="grid2"><a class="btn ghost sm" href="#profile/${uid}">Profil</a>${uid !== me.uid ? `<a class="btn ghost sm" href="#chat/${uid}">Mesaj yaz</a>` : '<span></span>'}
        <button class="btn gl sm" data-act="agive" data-k="bal">Bal ver / al</button><button class="btn gl sm" data-act="agive" data-k="azn">AZN ver / al</button>
        <button class="btn ghost sm" data-act="arank">Rütbə</button><button class="btn ghost sm" data-act="atog" data-k="muted" style="color:#f0c46a">${u.muted ? 'Səsini aç' : 'Susdur'}</button></div>
      ${uid !== me.uid ? `<button class="btn red" data-act="atog" data-k="banned">${u.banned ? 'Bandan çıxar' : 'Ban et'}</button>` : ''}
    </div>`;
  };
  watch(ref(db, 'users/' + uid), (s) => { u = s.val(); draw(); });
  watch(ref(db, 'online/' + uid), (s) => { on = s.val(); draw(); });
  get(ref(db, 'payreq/' + uid)).then((s) => { pays = []; s.forEach((c) => { pays.push({ id: c.key, ...c.val() }); }); pays.sort((a, b) => (b.ts || 0) - (a.ts || 0)); draw(); }).catch(() => {});
  get(ref(db, 'friends/' + uid)).then((s) => { fr = 0; s.forEach((c) => { if (c.val() === true || c.val() === 'ok') fr++; }); draw(); }).catch(() => {});
  pageSubs.push(() => { adminUser = null; });
}

/* ---------- clicks & forms ---------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, d = el.dataset;
  if(me&&!featureAllowed(actionFeature(a,d,currentRoute()[0])))return;
  if (a === 'authTab') { authTab = d.v; forgotOpen = false; renderLogin(); }
  else if (a === 'forgot') { forgotOpen = !forgotOpen; renderLogin(); }
  else if (a === 'apass') adminSetPass(d.uid, d.nick, d.rk);
  else if (a === 'arqdel') remove(ref(db, 'resetreq/' + d.rk)).catch((x) => toast(errText(x)));
  else if (a === 'mypassopen') { const el = document.getElementById('mypass'); if (el) el.style.display = el.style.display === 'none' ? 'flex' : 'none'; }
  else if (a === 'sex') { regSex = d.v; el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el)); }
  else if (a === 'logout') logout();
  else if (a === 'install') installApp();
  else if (a === 'dclaim') claimDaily(d.k);
  else if (a === 'wspin') wheelSpin();
  else if (a === 'mtab') meetCtl?.tab(d.v);
  else if (a === 'msex') meetCtl?.sex(d.v);
  else if (a === 'mpass') meetCtl?.pass(d.uid);
  else if (a === 'mlike') meetCtl?.like(d.uid, d.nick);
  else if (a === 'xopen') chatCtl?.xToggle();
  else if (a === 'xfx') chatCtl?.xFx(d.v);
  else if (a === 'xonce') chatCtl?.xOnce();
  else if (a === 'fxplay') playFx(d.v);
  else if (a === 'mpin') chatCtl?.pin(d.id);
  else if (a === 'unpin') chatCtl?.unpin();
  else if (a === 'pingo') chatCtl?.pinGo(d.id);
  else if (a === 'openonce') chatCtl?.openOnce(d.id);
  else if (a === 'closeonce') chatCtl?.closeOnce(d.id);
  else if (a === 'avaopen') avaOpen();
  else if (a === 'avaset') avaSet(d.k, d.v);
  else if (a === 'avarnd') { avaDraft = avaRandom(); const sl = document.getElementById('avaslot'); if (sl) sl.innerHTML = avaBuilderHtml(); }
  else if (a === 'avasave') avaSave(false);
  else if (a === 'avadel') avaSave(true);
  else if (a === 'avaclose') { avaDraft = null; const sl = document.getElementById('avaslot'); if (sl) sl.innerHTML = ''; }
  else if (a === 'pzod') profileCtl?.zod(d.v, el);
  else if (a === 'faltab') { falTab = d.v; falPage(); }
  else if (a === 'taroflip') { if (!taroOpen) { taroOpen = true; SFX.card(); falPage(); } }
  else if (a === 'cofread') coffeeGo();
  else if (a === 'shtag') location.hash = '#shorts/' + d.v;
  else if (a === 'shtap') shortsCtl?.tap();
  else if (a === 'sfx') sfxToggle();
  else if (a === 'aseason') { await set(ref(db, 'settings/season'), d.v === 'auto' ? null : d.v); toast('Mövsüm teması yeniləndi'); }
  else if (a === 'msgtap') { if (!e.target.closest('audio')) chatCtl?.tap(d.id); }
  else if (a === 'mreact') chatCtl?.react(d.id, d.e);
  else if (a === 'mreply') chatCtl?.reply(d.id);
  else if (a === 'mdel') chatCtl?.del(d.id);
  else if (a === 'msged') msgsCtl?.toggle();
  else if (a === 'cdel') delConvo(d.uid, d.nick);
  else if (a === 'replyx') chatCtl?.replyClear();
  else if (a === 'rec') chatCtl?.rec();
  else if (a === 'rvote') roomCtl?.extras?.vote(d.v);
  else if (a === 'rfav') roomCtl?.extras?.fav();
  else if (a === 'rreact') roomCtl?.extras?.react(d.e);
  else if (a === 'readd') roomCtl?.extras?.readd(d.vid, d.title);
  else if (a === 'vjoin') (vroomCtl || tableCtl || roomCtl)?.voice?.join();
  else if (a === 'vleave') (vroomCtl || tableCtl || roomCtl)?.voice?.leave();
  else if (a === 'vmute') (vroomCtl || tableCtl || roomCtl)?.voice?.mute();
  else if (a === 'fradd') friendAdd(d.uid, d.nick);
  else if (a === 'frok') friendOk(d.uid);
  else if (a === 'frdel') friendDel(d.uid);
  else if (a === 'ignore') ignoreUser(d.uid, d.nick, true);
  else if (a === 'unignore') ignoreUser(d.uid, d.nick, false);
  else if (a === 'ftab') friendsCtl?.tab(d.v);
  else if (a === 'giftpick') profileCtl?.toggleGifts();
  else if (a === 'giftsend') sendGift(d.type, d.uid, d.nick);
  else if (a === 'gseed') set(ref(db, 'giftcat'), DEFAULT_GIFTS).then(() => toast('Standart hədiyyələr yazıldı'));
  else if (a === 'bonus') claimBonus();
  else if (a === 'clubvip') { if(confirm('VIP paket alınsın?'))clubApi('buyVip').then(()=>toast('VIP aktivləşdirildi')).catch(e=>toast(e.message)); }
  else if (a === 'otab') { onlineTab = d.v; route(); }
  else if (a === 'report') report(d.uid, d.nick);
  else if (a === 'cur') { shopCur = d.v; classicShopPage(); }
  else if (a === 'buy') buy(d.item, d.color);
  else if (a === 'rplay') roomCtl?.play();
  else if (a === 'rnext') roomCtl?.next();
  else if (a === 'unmute') roomCtl?.unlock();
  else if (a === 'addq') { const it = lastResults[+d.i]; if (it) { (tableCtl?.music || roomCtl)?.add(it); closeSearch(); } }
  else if (a === 'vrjoin') vroomCtl?.join();
  else if (a === 'bankout') bankOut();
  else if (a === 'photochoose') {
    const picker = document.createElement('input');
    picker.type = 'file'; picker.accept = 'image/jpeg,image/png,image/webp';
    picker.onchange = () => changePhoto(picker.files[0]);
    picker.click();
  }
  else if (a === 'photoremove') clearPhoto();
  else if (a === 'pedit') profileCtl?.edit();
  else if (a === 'pmood') profileCtl?.mood(d.v, el);
  else if (a === 'pcover') profileCtl?.cover(d.v, el);
  else if (a === 'psong') profileCtl?.song(d.vid, d.title);
  else if (a === 'psongx') profileCtl?.songx();
  else if (a === 'paypk') { payAmt = +d.v; const f = document.querySelector('form[data-form=payreq]'); if (f) f.amt.value = d.v; document.querySelectorAll('#ppk .chip').forEach((b) => b.classList.toggle('on', b === el)); }
  else if (a === 'm10copy') { try { await navigator.clipboard.writeText(settings.m10 || ''); toast('Nömrə kopyalandı'); } catch (e) { toast(settings.m10 || ''); } }
  else if (a === 'payok') adminPay(d.uid, d.id, true);
  else if (a === 'payno') adminPay(d.uid, d.id, false);
  else if (a === 'balto') { bankTo = d.nick || ''; location.hash = '#bank'; }
  else if (a === 'vrhand') vroomCtl?.hand();
  else if (a === 'vrup') vroomCtl?.up(d.uid);
  else if (a === 'vrdown') vroomCtl?.down(d.uid);
  else if (a === 'vrleave') vroomCtl?.down(me.uid);
  else if (a === 'vrno') vroomCtl?.no(d.uid);
  else if (a === 'vrdel') vroomCtl?.del();
  else if (a === 'tournext') { tourStep++; drawTour(); }
  else if (a === 'tourskip') { tourStep = TOUR.length; drawTour(); }
  else if (a === 'tsel') { tNew[d.k] = d.k === 'type' ? d.v : +d.v; if (d.k === 'type') { tNew.size = 2; tNew.target = d.v === 'bura' ? 5 : 365; } drawTOpts(); }
  else if (a === 'tsit') tableCtl?.sit(+d.i);
  else if (a === 'tbot') tableCtl?.bot(+d.i);
  else if (a === 'tbotx') tableCtl?.botx(+d.i);
  else if (a === 'tstart') tableCtl?.start();
  else if (a === 'tleave') tableCtl?.leave();
  else if (a === 'tdel') tableCtl?.del();
  else if (a === 'dtile') tableCtl?.tile(+d.i);
  else if (a === 'dend') tableCtl?.end(d.e);
  else if (a === 'ddraw') tableCtl?.draw();
  else if (a === 'dpass') tableCtl?.pass();
  else if (a === 'dnext') tableCtl?.next();
  else if (a === 'bpick') tableCtl?.bpick(+d.i);
  else if (a === 'blead') tableCtl?.bact('lead');
  else if (a === 'bbeat') tableCtl?.bact('beat');
  else if (a === 'bdrop') tableCtl?.bact('drop');
  else if (a === 'bopen') { if (confirm('Açırsan? 31-dən az xalın olsa, raundu uduzarsan.')) tableCtl?.bact('open'); }
  else if (a === 'bbura') tableCtl?.bact('bura');
  else if (a === 'bnext') tableCtl?.bact('next');
  else if (a === 'npt') tableCtl?.npt(+d.r);
  else if (a === 'noff') tableCtl?.noff();
  else if (a === 'nroll') tableCtl?.roll();
  else if (a === 'tmon') tableCtl?.music.toggle();
  else if (a === 'tmstop') tableCtl?.music.stop();
  else if (a === 'yclose') closeSearch();
  else if (a === 'rtheme') { newRoomTheme = d.v; document.querySelectorAll('#thm .chip').forEach(b => { b.classList.toggle('on', b === el); b.setAttribute('aria-pressed', b === el); }); }
  else if (a === 'rcfg') roomCtl?.setCfg(d.k, d.v);
  else if (a === 'rkick') roomCtl?.kick(d.uid, d.nick);
  else if (a === 'rmini') roomCtl?.mini();
  else if (a === 'rsearch') { const w = document.getElementById('rsrchw'); if (w) { const open = w.style.display === 'none'; w.style.display = open ? '' : 'none'; if (open) w.querySelector('input')?.focus(); } }
  else if (a === 'rvoice') roomCtl?.micTap();
  else if (a === 'rside') document.body.classList.toggle('rvside');
  else if (a === 'rmore2') { const m = document.getElementById('rmore'); if (m) { const open = m.style.display === 'none'; m.style.display = open ? 'flex' : 'none'; document.body.classList.toggle('rvsheet', open); } }
  else if (a === 'rmore') { const m = document.getElementById('rmore'), open = m.style.display === 'none'; m.style.display = open ? 'flex' : 'none'; el.textContent = open ? '▴ Gizlət' : '⋯ Daha çox (növbə, reaksiya, səsli söhbət, sevimlilər)'; }
  else if (a === 'share') { const url = location.href; try { if (navigator.share) await navigator.share({ title: 'Çayxana · Musiqi otağı', url }); else { await navigator.clipboard.writeText(url); toast('Link kopyalandı'); } } catch (x) {} }
  else if (a === 'delroom') { if (confirm('Otaq bağlansın?')) { try { await remove(ref(db, 'roomchat/' + d.rid)); await remove(ref(db, 'rooms/' + d.rid)); } catch (x) { toast(errText(x)); } } }
  // admin
  else if (a === 'aset') set(ref(db, 'settings/' + d.k), settings[d.k] === false);
  else if (a === 'clearann') set(ref(db, 'settings/announce'), null);
  else if (a === 'delrep') remove(ref(db, 'reports/' + d.id));
  else if (a === 'afindnick') adminFind(d.n);
  else if (a === 'auser') location.hash = '#auser/' + d.uid;
  else if (a === 'ausort') adminUsersCtl?.sort(d.v);
  else if (a === 'aureload') adminUsersCtl?.reload();
  else if (a === 'autab') adminUsersCtl?.tab(d.v);
  else if (a === 'aumore') adminUsersCtl?.more();
  else if (a === 'agive' && adminUser) {
    const v = prompt(d.k === 'azn' ? 'Neçə AZN əlavə olunsun? (çıxmaq üçün mənfi yaz, məs. -1.50)' : 'Neçə bal əlavə olunsun? (çıxmaq üçün mənfi yaz)');
    const n = parseFloat(String(v).replace(',', '.')); if (!isFinite(n)) return;
    const add = d.k === 'azn' ? Math.round(n * 100) : Math.round(n);
    if(!confirm('Balans dəyişikliyini təsdiqlə: '+add))return;try{await clubApi('final:adjust',{target:adminUser.uid,currency:d.k,delta:add,operation:crypto.randomUUID(),confirm:true});toast('Yeniləndi')}catch(x){toast(x.message)}
  }
  else if (a === 'arank' && adminUser) {
    const v = prompt('Rütbə: user, vip və ya moder', adminUser.rank || 'user'); if (!v) return;
    const r = v.trim().toLowerCase(); if (!['user', 'vip', 'moder'].includes(r)) return toast('Yalnız: user, vip, moder');
    if(!confirm('Rütbə dəyişdirilsin?'))return;try{await clubApi('final:rank',{target:adminUser.uid,value:r,confirm:true});toast('Rütbə verildi')}catch(x){toast(x.message)}
  }
  else if (a === 'atog' && adminUser) {
    if(!confirm('Hesab statusu dəyişdirilsin?'))return;try{await clubApi('final:toggle',{target:adminUser.uid,field:d.k,value:!adminUser[d.k],confirm:true});toast('Yeniləndi')}catch(x){toast(x.message)}
  }
});
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  const k = f.dataset.form;
  if(me&&!featureAllowed(formFeature(k,currentRoute()[0])))return;
  if (k === 'login') doLogin(f);
  else if (k === 'reg') doRegister(f);
  else if (k === 'dm') sendDm(f);
  else if (k === 'rchat') sendRoomChat(f);
  else if (k === 'yts') doYtSearch(f);
  else if (k === 'tnew') newTable();
  else if (k === 'vrnew') newVRoom(f);
  else if (k === 'txsend') txSend(f);
  else if (k === 'bankin') bankIn(f);
  else if (k === 'tchat') sendTableChat(f);
  else if (k === 'newroom') newRoom(f);
  else if (k === 'profedit') profileCtl?.save(f);
  else if (k === 'status') { await set(ref(db, `users/${me.uid}/status`), clean(f.s.value).slice(0, 60)); toast('Yadda saxlandı'); }
  else if (k === 'nick') {
    const s = await get(ref(db, 'nicks/' + f.n.value.trim().toLowerCase()));
    if (s.exists()) location.hash = '#profile/' + s.val(); else document.getElementById('serr').textContent = 'Belə nick tapılmadı';
  }
  else if (k === 'afind') adminFind(f.n.value);
  else if (k === 'forgot') sendForgot(f);
  else if (k === 'mypass') changeMyPass(f);
  else if (k === 'gifts') {
    const upd = {};
    for (const key of Object.keys(giftcat)) { const v = f['g_' + key]?.value; if (v !== undefined && v !== '') upd[`giftcat/${key}/bal`] = Math.max(1, Math.round(+v)); }
    await update(ref(db), upd); toast('Hədiyyə qiymətləri yadda saxlandı');
  }
  else if (k === 'payreq') sendPayReq(f);
  else if (k === 'virtualset') {
    if (!isAdmin) return;
    const cap=Number(f.elements.cap.value);
    if(!Number.isInteger(cap)||cap<0||cap>150) return toast('0–150 arası tam ədəd daxil et');
    const v={enabled:f.elements.enabled.checked,cap,rotate:f.elements.rotate.checked,chat:f.elements.chat.checked,rooms:f.elements.rooms.checked};
    try {await update(ref(db,'settings/virtualBots'),v);toast('Virtual bot ayarları saxlandı');}
    catch(e){toast(errText(e));}
  }
  else if (k === 'm10set') { await update(ref(db, 'settings'), { m10: f.n.value.trim() || null, m10name: f.nm.value.trim() || null }); toast('m10 yadda saxlandı'); }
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

/* =====================================================================
   YENİ BLOK (dekabr 2026): avatar, bürc, fal, Shorts, effektlər, səslər, mövsümlər
   ===================================================================== */

/* ---------- köməkçi: sabit təsadüf (gün + açar) ---------- */
function hashStr(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = hashStr(seed) || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; }
const pickR = (r, arr) => arr[Math.floor(r() * arr.length)];

/* ---------- Cizgi avatar ---------- */
const AVA = {
  bg: ['#3b6ea5', '#2f7d61', '#6a45c4', '#a3406f', '#9a6a1f', '#2f5f73', '#d14a7a', '#1f7fa8', '#3a3f4f'],
  skin: ['#f8dcc8', '#efc3a2', '#dba47e', '#bb825b', '#8f5c3c', '#5f3c27'],
  hair: ['Qısa', 'Uzun', 'Topuz', 'Qıvrım', 'Keçəl', 'Kare', 'Yan daraq', 'Quyruq'],
  hc: ['#1d1410', '#4a2e1c', '#8a5a2b', '#d8b065', '#b8392e', '#e8e2d6', '#6a45c4', '#e27aa8'],
  eye: ['Nöqtə', 'Gülən', 'Göz vuran', 'Kirpikli', 'Böyük'],
  acc: ['Yox', 'Eynək', 'Gün eynəyi', 'Sırğa', 'Bant', 'Tac', 'Qulaqlıq'],
  shirt: ['#d9b25f', '#e05d6f', '#4fd1a1', '#7fb2ff', '#c4b2ff', '#ff9f6b', '#f2f2f2', '#222831'],
};
const AVA_KEYS = ['bg', 'skin', 'hair', 'hc', 'eye', 'acc', 'shirt'];
const avaOk = (c) => typeof c === 'string' && /^\d{1,2}(\.\d{1,2}){6}$/.test(c);
const avaParse = (c) => { const p = String(c).split('.').map(Number); return Object.fromEntries(AVA_KEYS.map((k, i) => [k, Math.min(p[i] || 0, AVA[k].length - 1)])); };
function avaSvg(code) {
  const a = avaParse(code), skin = AVA.skin[a.skin], hc = AVA.hc[a.hc], sh = AVA.shirt[a.shirt];
  const H = {
    0: `<path d="M29 41C27 22 40 15 50 15s23 7 21 26c-5-10-13-14-21-14s-16 4-21 14z"/>`,
    1: `<path d="M26 44C24 20 38 13 50 13s26 7 24 31l2 36c-6 4-12 2-14-2V50H38v28c-2 4-8 6-14 2z"/>`,
    2: `<circle cx="50" cy="11" r="9"/><path d="M29 41C27 22 40 16 50 16s23 6 21 25c-5-10-13-13-21-13s-16 3-21 13z"/>`,
    3: `<circle cx="32" cy="33" r="8"/><circle cx="38" cy="23" r="9"/><circle cx="50" cy="19" r="10"/><circle cx="62" cy="23" r="9"/><circle cx="68" cy="33" r="8"/><circle cx="29" cy="42" r="6"/><circle cx="71" cy="42" r="6"/>`,
    4: '',
    5: `<path d="M26 44C24 20 38 13 50 13s26 7 24 31v18c-4 2-8 0-8-4V44H34v14c0 4-4 6-8 4z"/><path d="M29 38c1-16 11-21 21-21s20 5 21 21c-7-5-15-7-21-7s-14 2-21 7z"/>`,
    6: `<path d="M28 42C26 20 44 11 58 15c10 3 16 12 14 27-2-10-8-16-18-16-8 0-14 4-20 10z"/>`,
    7: `<path d="M66 30c16 4 18 26 10 38-2-12-4-22-10-28z"/><path d="M29 41C27 22 40 15 50 15s23 7 21 26c-5-10-13-14-21-14s-16 4-21 14z"/>`,
  };
  const back = [1, 5].includes(a.hair) ? H[a.hair].split('/>')[0] + '/>' : a.hair === 7 ? H[7].split('/>')[0] + '/>' : '';
  const front = a.hair === 1 ? `<path d="M28 42c-1-20 12-27 22-27s23 7 22 27c-4-12-12-16-20-16-6 4-14 8-24 16z"/>` : a.hair === 5 ? H[5].split('/>')[1] + '/>' : a.hair === 7 ? H[7].split('/>')[1] + '/>' : H[a.hair];
  const E = [
    `<circle cx="42" cy="46" r="2.6"/><circle cx="58" cy="46" r="2.6"/>`,
    `<path d="M38.5 47q3.5-4 7 0M54.5 47q3.5-4 7 0" fill="none" stroke="#1d1410" stroke-width="2" stroke-linecap="round"/>`,
    `<circle cx="42" cy="46" r="2.6"/><path d="M54.5 47q3.5-3 7 0" fill="none" stroke="#1d1410" stroke-width="2" stroke-linecap="round"/>`,
    `<circle cx="42" cy="46.5" r="2.6"/><circle cx="58" cy="46.5" r="2.6"/><path d="M38.5 43l-1.5-2M41 42.5l-.3-2.3M61.5 43l1.5-2M59 42.5l.3-2.3" stroke="#1d1410" stroke-width="1.2" stroke-linecap="round"/>`,
    `<circle cx="42" cy="46" r="4.3" fill="#fff"/><circle cx="58" cy="46" r="4.3" fill="#fff"/><circle cx="42.6" cy="46.6" r="2.5"/><circle cx="58.6" cy="46.6" r="2.5"/><circle cx="43.4" cy="45.6" r=".9" fill="#fff"/><circle cx="59.4" cy="45.6" r=".9" fill="#fff"/>`,
  ][a.eye];
  const ACC = [
    '',
    `<g fill="none" stroke="#222" stroke-width="1.7"><circle cx="42" cy="46" r="5.6"/><circle cx="58" cy="46" r="5.6"/><path d="M47.6 46h4.8M36.4 45l-6-2M63.6 45l6-2"/></g>`,
    `<g fill="#111"><rect x="35" y="42" width="13" height="8.5" rx="3.5"/><rect x="52" y="42" width="13" height="8.5" rx="3.5"/></g><path d="M48 45h4M35 44l-5-1.5M65 44l5-1.5" stroke="#111" stroke-width="1.8"/>`,
    `<circle cx="29.5" cy="53" r="2.3" fill="#e3c27a"/><circle cx="70.5" cy="53" r="2.3" fill="#e3c27a"/>`,
    `<path d="M58 20l9-6v12zM76 20l-9-6v12z" fill="#ff6b9a"/><circle cx="67" cy="20" r="2.6" fill="#e0457b"/>`,
    `<path d="M35 19l4-13 7 8 4-10 4 10 7-8 4 13z" fill="#e3c27a" stroke="#b08a3e" stroke-width="1"/>`,
    `<path d="M27 46c0-28 46-28 46 0" fill="none" stroke="#2a2f3a" stroke-width="4.5"/><rect x="22" y="40" width="8" height="14" rx="3.5" fill="#2a2f3a"/><rect x="70" y="40" width="8" height="14" rx="3.5" fill="#2a2f3a"/>`,
  ][a.acc];
  return `<svg viewBox="0 0 100 100" aria-hidden="true" class="avasvg"><defs><clipPath id="avc"><circle cx="50" cy="50" r="50"/></clipPath></defs><g clip-path="url(#avc)">
    <rect width="100" height="100" fill="${AVA.bg[a.bg]}"/>
    <g fill="${hc}">${back}</g>
    <path d="M14 104c2-22 18-32 36-32s34 10 36 32z" fill="${sh}"/><path d="M42 66h16v9c-4 4-12 4-16 0z" fill="${skin}"/><path d="M42 70h16" stroke="#0002" stroke-width="3"/>
    <circle cx="30" cy="47" r="4.2" fill="${skin}"/><circle cx="70" cy="47" r="4.2" fill="${skin}"/>
    <ellipse cx="50" cy="45" rx="20" ry="23" fill="${skin}"/>
    <circle cx="37.5" cy="54" r="3.6" fill="#ff6b7a" opacity=".28"/><circle cx="62.5" cy="54" r="3.6" fill="#ff6b7a" opacity=".28"/>
    <g fill="#1d1410">${E}</g>
    <path d="M44 57q6 5 12 0" fill="none" stroke="#8a3a3a" stroke-width="2" stroke-linecap="round"/>
    <g fill="${hc}">${front}</g>${ACC}</g></svg>`;
}
const avaRandom = () => AVA_KEYS.map((k) => Math.floor(Math.random() * AVA[k].length)).join('.');
let avaDraft = null;
function avaBuilderHtml() {
  const a = avaParse(avaDraft);
  const sw = (k, i, v) => k === 'bg' || k === 'skin' || k === 'hc' || k === 'shirt'
    ? `<button type="button" class="avsw ${a[k] === i ? 'on' : ''}" data-act="avaset" data-k="${k}" data-v="${i}" style="background:${v}" aria-label="${k} ${i + 1}"></button>`
    : `<button type="button" class="chip ${a[k] === i ? 'on' : ''}" data-act="avaset" data-k="${k}" data-v="${i}">${esc(v)}</button>`;
  const L = { skin: 'Dəri', hair: 'Saç', hc: 'Saç rəngi', eye: 'Gözlər', acc: 'Aksesuar', shirt: 'Paltar', bg: 'Fon' };
  return `<div class="card pad avab" id="avab"><div class="row" style="gap:14px;align-items:center"><div class="avprev">${avaSvg(avaDraft)}</div>
      <div class="grow" style="display:flex;flex-direction:column;gap:8px"><b>🎨 Avatarını qur</b><button type="button" class="btn ghost sm" data-act="avarnd">🎲 Təsadüfi</button></div></div>
    ${['skin', 'hair', 'hc', 'eye', 'acc', 'shirt', 'bg'].map((k) => `<div class="avrow"><span>${L[k]}</span><div class="row" style="gap:6px;flex-wrap:wrap">${AVA[k].map((v, i) => sw(k, i, v)).join('')}</div></div>`).join('')}
    <button type="button" class="btn gold" data-act="avasave" style="width:100%">Yadda saxla</button>
    <div class="row" style="gap:8px">${me?.ava ? '<button type="button" class="btn ghost grow" data-act="avadel">Hərf avatarına qayıt</button>' : ''}<button type="button" class="btn ghost grow" data-act="avaclose">Bağla</button></div></div>`;
}
function avaOpen() { avaDraft = avaOk(me.ava) ? me.ava : avaRandom(); const el = document.getElementById('avaslot'); if (el) el.innerHTML = avaBuilderHtml(); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
function avaSet(k, v) { const a = avaParse(avaDraft); a[k] = +v; avaDraft = AVA_KEYS.map((x) => a[x]).join('.'); const el = document.getElementById('avaslot'); if (el) el.innerHTML = avaBuilderHtml(); }
async function avaSave(del) {
  try {
    await set(ref(db, `users/${me.uid}/ava`), del ? null : avaDraft);
    update(ref(db, 'online/' + me.uid), { ava: del ? null : avaDraft }).catch(() => {});
    toast(del ? 'Hərf avatarı qaytarıldı' : '🎨 Avatar yadda saxlandı'); avaDraft = null;
    const el = document.getElementById('avaslot'); if (el) el.innerHTML = '';
  } catch (e) { toast(errText(e)); }
}

/* ---------- Bürclər ---------- */
const ZOD = [
  ['Qoç', '♈', '21.03–19.04'], ['Buğa', '♉', '20.04–20.05'], ['Əkizlər', '♊', '21.05–20.06'], ['Xərçəng', '♋', '21.06–22.07'],
  ['Şir', '♌', '23.07–22.08'], ['Qız', '♍', '23.08–22.09'], ['Tərəzi', '♎', '23.09–22.10'], ['Əqrəb', '♏', '23.10–21.11'],
  ['Oxatan', '♐', '22.11–21.12'], ['Oğlaq', '♑', '22.12–19.01'], ['Dolça', '♒', '20.01–18.02'], ['Balıqlar', '♓', '19.02–20.03'],
];
const zodOk = (z) => Number.isInteger(z) && z >= 0 && z < 12;
const zodTag = (u) => (zodOk(u?.zod) ? `<span class="tag zod">${ZOD[u.zod][1]} ${ZOD[u.zod][0]}</span>` : '');
const HORO = {
  love: ['Sevgi tərəfdə xoş bir sürpriz ola bilər.', 'Kiminsə sənə gizli marağı var, diqqətli ol.', 'Bu gün səmimi söhbət münasibətini gücləndirəcək.', 'Köhnə bir tanış səni yada sala bilər.', 'Qəlbinin səsinə qulaq as, düz deyir.', 'Bir kompliment bütün gününü gözəlləşdirəcək.', 'Bu gün tək qalmaq yox, insanların arasında olmaq sənə yaraşır.', 'Kiçik bir mesaj böyük təbəssüm gətirəcək.'],
  work: ['İşdə gözlənilməz bir fürsət çıxa bilər.', 'Pul məsələlərində tələsmə, bir gün də gözlə.', 'Bu gün başladığın iş uğurla nəticələnəcək.', 'Kiminsə köməyi sənə çox işə yarayacaq.', 'Xərclərinə bir az nəzarət et.', 'Yeni fikirlərin bu gün dəyər qazanacaq.', 'Səbrli ol, zəhmətinin bəhrəsini tezliklə görəcəksən.', 'Kiçik bir qazanc səni sevindirəcək.'],
  mood: ['Enerjin yüksəkdir, gününü dəyərləndir.', 'Bir az dincəlməyə ehtiyacın var, özünü yorma.', 'Gülüş bu gün sənin silahındır.', 'Sevdiyin mahnı əhvalını qaldıracaq.', 'Bir stəkan çay və xoş söhbət — bu gün üçün ideal.', 'Bu gün özünə bir hədiyyə al, layiqsən.', 'Dostlarınla vaxt keçir, ruhun dincələcək.', 'Yeni bir şey sınamaq üçün gözəl gündür.'],
  color: ['qırmızı', 'mavi', 'yaşıl', 'qızılı', 'bənövşəyi', 'ağ', 'çəhrayı', 'narıncı', 'firuzəyi'],
};
function horoFor(z, day = dayKey()) {
  const r = rng(day + '|horo|' + z);
  const stars = 3 + Math.floor(r() * 3);
  return { love: pickR(r, HORO.love), work: pickR(r, HORO.work), mood: pickR(r, HORO.mood), color: pickR(r, HORO.color), num: 1 + Math.floor(r() * 9), stars };
}

/* ---------- Taro ---------- */
const TARO = [
  ['Təlxək', '🃏', 'Yeni başlanğıc. Cəsarətli bir addım at, macəra səni gözləyir.'],
  ['Sehrbaz', '🪄', 'Bacarığın əlindədir. İstədiyini reallaşdırmaq üçün gücün var.'],
  ['Kahin qadın', '🌙', 'İntuisiyana güvən. Cavab artıq içindədir.'],
  ['İmperatriça', '🌸', 'Bolluq və gözəllik. Sevgi və qayğı ətrafında çoxalır.'],
  ['İmperator', '👑', 'Nizam və güc. Bu gün qərarları sən verirsən.'],
  ['Müdrik', '📿', 'Yaxşı bir məsləhət gələcək. Təcrübəli birini dinlə.'],
  ['Aşiqlər', '💞', 'Seçim və sevgi. Qəlbin sənə doğru yolu göstərəcək.'],
  ['Araba', '🏇', 'Qələbə və irəliləyiş. Hədəfinə doğru sürətlə gedirsən.'],
  ['Güc', '🦁', 'Daxili güc. Səbr və mehribanlıqla hər şeyi aşacaqsan.'],
  ['Zahid', '🏮', 'Bir az özünlə baş-başa qal. Sakitlik sənə aydınlıq verəcək.'],
  ['Tale çarxı', '🎡', 'Bəxt dönür! Gözlənilməz xoş dəyişiklik yaxındır.'],
  ['Ədalət', '⚖️', 'Haqq yerini tapacaq. Dürüst ol, qazanan sən olacaqsan.'],
  ['Asılmış', '🙃', 'Hadisələrə başqa bucaqdan bax. Gözləmək də bir addımdır.'],
  ['Dəyişim', '🦋', 'Köhnə bir mərhələ bitir, yenisi başlayır. Qorxma.'],
  ['Mötədillik', '🍵', 'Balans tap. Hər şeyin ölçüsü gözəldir.'],
  ['Vəsvəsə', '😈', 'Şirin görünən hər şeyə aldanma. Ağıllı ol.'],
  ['Qala', '⚡', 'Gözlənilməz xəbər. Sarsıntı yeni bir başlanğıca yol açır.'],
  ['Ulduz', '⭐', 'Ümid və ilham. Arzuların gerçəkləşməyə yaxındır.'],
  ['Ay', '🌕', 'Hər şey göründüyü kimi deyil. Yuxularına diqqət et.'],
  ['Günəş', '☀️', 'Sevinc və uğur! Bu gün parlayan sənsən.'],
  ['Hökm', '📯', 'Oyanış. Keçmişdən dərs alıb irəli get.'],
  ['Dünya', '🌍', 'Tamamlanma. Bir arzun reallaşır, bayram et!'],
];
const taroToday = () => TARO[Math.floor(rng(dayKey() + '|taro|' + me.uid)() * TARO.length)];

/* ---------- Qəhvə falı ---------- */
const COFFEE = [
  ['🐦', 'Quş', 'yaxında xoş xəbər alacaqsan'], ['💍', 'Üzük', 'ciddi bir münasibət və ya söz verilməsi yaxındır'], ['🛣️', 'Yol', 'qarşında səfər görünür'],
  ['🐟', 'Balıq', 'gözlənilməz pul və ya qazanc gəlir'], ['🌳', 'Ağac', 'arzun kök atıb böyüyəcək'], ['🔑', 'Açar', 'bağlı bir qapı sənin üçün açılacaq'],
  ['❤️', 'Ürək', 'kimsə səni ürəkdən sevir'], ['🌙', 'Aypara', 'yeni bir başlanğıc, xoş bir dövr gəlir'], ['🏠', 'Ev', 'ailədə sevinc və rahatlıq olacaq'],
  ['⭐', 'Ulduz', 'bəxtin parlayır, uğur yaxındır'], ['🐎', 'At', 'işlərin sürətlə irəliləyəcək'], ['🌹', 'Gül', 'kimsə sənə hədiyyə verəcək'],
  ['👁️', 'Göz', 'səni izləyən paxıl var, sirrini hamıya demə'], ['✉️', 'Məktub', 'uzaqdan gözlədiyin bir mesaj gələcək'], ['⛰️', 'Dağ', 'çətinlik var, amma onu aşacaqsan'],
  ['🦋', 'Kəpənək', 'həyatında xoş bir dəyişiklik baş verəcək'], ['☕', 'Fincan', 'dostlarla dolu şən bir məclis görünür'], ['🕊️', 'Göyərçin', 'küsülü olduğun biri ilə barışacaqsan'],
];
const COFFEE_END = ['Fincanın dibi təmizdir — niyyətin qəbul olacaq.', 'Fincan ağır çıxdı, bir az səbr lazımdır, amma sonu xeyirdir.', 'Fincanın yüngüldür, qəlbin rahat olsun.', 'Fincanda işıq çoxdur — günlərin aydın olacaq.'];
let coffeeImg = null, coffeeRes = null;
function coffeeRead() {
  const r = rng(me.uid + '|cof|' + dayKey() + '|' + (coffeeImg?.size || 0));
  const pool = COFFEE.slice(); const pick = [];
  for (let i = 0; i < 3; i++) pick.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return { pick, end: pickR(r, COFFEE_END) };
}

/* ---------- Fal səhifəsi ---------- */
let falTab = 'taro', taroOpen = false;
function falPage() {
  setWhere('Fal və bürclər');
  const myZ = zodOk(me.zod) ? me.zod : null;
  let body = '';
  if (falTab === 'taro') {
    const [n, ic, txt] = taroToday();
    body = `<div class="taro-wrap"><div class="taro ${taroOpen ? 'open' : ''}" data-act="taroflip" role="button" tabindex="0" aria-label="Kartı aç">
        <div class="tf back"><span>☕</span><b>Çayxana</b></div>
        <div class="tf face"><span class="tic">${ic}</span><b>${esc(n)}</b></div></div></div>
      <div class="card pad" style="text-align:center;line-height:1.55">${taroOpen ? `<b style="color:var(--gold-t);font-size:16px">${esc(n)}</b><div style="margin-top:6px">${esc(txt)}</div>` : 'Günün kartını açmaq üçün karta toxun. Hər gün yeni kart!'}</div>`;
  } else if (falTab === 'horo') {
    body = `${myZ === null ? '<div class="card pad small" style="border-color:var(--gold-line);background:var(--gold-bg);color:#ecd294">Bürcünü profildə seç (✏️ Redaktə), sənin bürcün hər gün yuxarıda görünsün.</div>' : ''}
      ${[...(myZ !== null ? [myZ] : []), ...ZOD.map((_, i) => i).filter((i) => i !== myZ)].map((z) => { const h = horoFor(z);
        return `<details class="card horo" ${z === myZ ? 'open' : ''}><summary><span class="zic">${ZOD[z][1]}</span><b class="grow">${ZOD[z][0]}${z === myZ ? ' <span class="small" style="color:var(--gold-t)">· sənin bürcün</span>' : ''}</b><span class="small muted">${ZOD[z][2]}</span></summary>
          <div class="hbody"><div>${'★'.repeat(h.stars)}${'☆'.repeat(5 - h.stars)} <span class="small muted">günün enerjisi</span></div><div>💞 ${esc(h.love)}</div><div>💼 ${esc(h.work)}</div><div>✨ ${esc(h.mood)}</div><div class="small muted">Şanslı rəng: ${h.color} · Şanslı rəqəm: ${h.num}</div></div></details>`; }).join('')}`;
  } else {
    body = `<div class="card pad" style="display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center">
        <div class="cup ${coffeeRes === 'wait' ? 'steam' : ''}">${coffeeImg ? `<img src="${coffeeImg.url}" alt="Fincan">` : '<span>☕</span>'}</div>
        ${coffeeRes === 'wait' ? '<b>Fincana baxılır…</b>' : coffeeRes ? `<div style="display:flex;flex-direction:column;gap:10px;text-align:left;width:100%">${coffeeRes.pick.map(([ic, n, m]) => `<div class="row" style="gap:10px"><span style="font-size:26px">${ic}</span><div><b>${n}</b><div class="small muted">Fincanda ${n.toLowerCase()} görünür: ${m}.</div></div></div>`).join('')}<div style="color:var(--gold-t);font-weight:700">${coffeeRes.end}</div></div>` : '<div class="muted small" style="line-height:1.5">Qəhvəni iç, fincanı çevir, soyuyandan sonra içinin şəklini çək və yüklə.</div>'}
        <label class="btn ${coffeeImg ? 'ghost' : 'gold'}" style="width:100%">${coffeeImg ? '📷 Başqa şəkil' : '📷 Fincanın şəklini yüklə'}<input type="file" accept="image/*" id="cofin" hidden></label>
        ${coffeeImg && !coffeeRes ? '<button class="btn gold" data-act="cofread" style="width:100%">🔮 Falıma bax</button>' : ''}
      </div><div class="note">Fal əyləncə üçündür 😊</div>`;
  }
  $app.innerHTML = top('') + strip('🔮 Fal və bürclər', 'hər gün yenilənir') + `<div class="page">
    <div class="tabs">${[['taro', '🃏 Taro'], ['horo', '♈ Bürclər'], ['cof', '☕ Qəhvə falı']].map(([k, l]) => `<button data-act="faltab" data-v="${k}" class="${falTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${body}</div>`;
  document.getElementById('cofin')?.addEventListener('change', (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    if (coffeeImg?.url) URL.revokeObjectURL(coffeeImg.url);
    coffeeImg = { url: URL.createObjectURL(f), size: f.size }; coffeeRes = null; falPage();
  });
}
function coffeeGo() {
  if (!coffeeImg || coffeeRes === 'wait') return;
  coffeeRes = 'wait'; falPage();
  setTimeout(() => { if (coffeeRes !== 'wait') return; coffeeRes = coffeeRead(); if (location.hash.startsWith('#fal')) falPage(); }, 2600);
}

/* ---------- Oyun səsləri (WebAudio, fayl lazım deyil) ---------- */
let sfxCtx = null, sfxOn = (() => { try { return localStorage.getItem('cx_sfx') !== '0'; } catch (e) { return true; } })();
function sfxAc() {
  if (!sfxOn) return null;
  try { sfxCtx = sfxCtx || new (window.AudioContext || window.webkitAudioContext)(); if (sfxCtx.state === 'suspended') sfxCtx.resume(); } catch (e) { return null; }
  return sfxCtx;
}
document.addEventListener('pointerdown', () => { if (sfxCtx?.state === 'suspended') sfxCtx.resume(); }, { passive: true });
function sfxNoise(ac, t, dur, freq, q, gain, type = 'bandpass') {
  const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = ac.createBufferSource(); s.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.value = gain;
  s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t);
}
function sfxThump(ac, t, freq, dur, gain) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.45, t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = {
  // taxta üstündə daş qoyma: qısa "tıq"
  piece() { const ac = sfxAc(); if (!ac) return; const t = ac.currentTime; sfxNoise(ac, t, 0.06, 1800, 2.5, 0.9); sfxThump(ac, t, 180, 0.09, 0.5); },
  // zər: fincanda/taxtada bir neçə taqqıltı
  dice() {
    const ac = sfxAc(); if (!ac) return; const t0 = ac.currentTime;
    const n = 7 + Math.floor(Math.random() * 4); let t = t0;
    for (let i = 0; i < n; i++) { t += 0.035 + Math.random() * 0.09 * (i / n + 0.4); sfxNoise(ac, t, 0.035, 2600 + Math.random() * 1600, 4, 0.55 * (1 - i / (n + 2)) + 0.15); }
    sfxThump(ac, t + 0.02, 220, 0.07, 0.35);
  },
  // domino daşını masaya "şaq" vurmaq
  slam() { const ac = sfxAc(); if (!ac) return; const t = ac.currentTime; sfxThump(ac, t, 120, 0.18, 1); sfxNoise(ac, t, 0.12, 900, 1.2, 1.1); sfxNoise(ac, t + 0.005, 0.05, 3200, 3, 0.6); },
  // domino qarışdırma: çoxlu yumşaq sürtünmə və toqquşma
  shuffle() {
    const ac = sfxAc(); if (!ac) return; const t0 = ac.currentTime;
    for (let i = 0; i < 26; i++) { const t = t0 + i * 0.055 + Math.random() * 0.04; sfxNoise(ac, t, 0.05, 1400 + Math.random() * 2000, 3, 0.25 + Math.random() * 0.3); }
    sfxNoise(ac, t0, 1.5, 600, 0.7, 0.12, 'lowpass');
  },
  card() { const ac = sfxAc(); if (!ac) return; const t = ac.currentTime; sfxNoise(ac, t, 0.09, 4200, 0.8, 0.5, 'highpass'); },
  pop() { const ac = sfxAc(); if (!ac) return; const t = ac.currentTime; sfxThump(ac, t, 660, 0.12, 0.25); },
};
function sfxToggle() { sfxOn = !sfxOn; try { localStorage.setItem('cx_sfx', sfxOn ? '1' : '0'); } catch (e) {} document.querySelectorAll('[data-act=sfx]').forEach((b) => { b.textContent = sfxOn ? '🔊' : '🔇'; }); if (sfxOn) SFX.piece(); }
// masadakı dəyişikliyə görə hansı səs çalınsın
function tableSfx(type, prev, cur) {
  if (!cur) return;
  if (!prev) { if (type === 'domino' && cur.phase === 'play') { SFX.shuffle(); return 'shuffle'; } return; }
  if (type === 'domino') {
    if (prev.id !== cur.id || (prev.round || 1) !== (cur.round || 1)) { SFX.shuffle(); return 'shuffle'; }
    const cnt = (s) => toArr(s.line).length + toArr(s.up).length + toArr(s.down).length;
    if (cnt(cur) > cnt(prev)) SFX.slam();
    else if (toArr(cur.bazar).length < toArr(prev.bazar).length) SFX.piece();
  } else if (type === 'nard') {
    if (prev.id !== cur.id) return;
    const pd = JSON.stringify(prev.dice || null), cd = JSON.stringify(cur.dice || null);
    if (cd !== pd || (prev.phase === 'roll' && cur.phase === 'move')) { SFX.dice(); return 'dice'; }
    if (JSON.stringify(prev.lm || null) !== JSON.stringify(cur.lm || null)) SFX.piece();
  } else if (type === 'bura') {
    if (toArr(cur.plays).length !== toArr(prev.plays).length || prev.id !== cur.id) SFX.card();
  }
}
function dominoShuffleAnim() {
  const b = document.getElementById('tboard'); if (!b) return;
  b.querySelector('.dshuf')?.remove();
  const el = document.createElement('div'); el.className = 'dshuf';
  el.innerHTML = Array.from({ length: 14 }, (_, i) => `<i style="--x:${(Math.random() * 80 - 40).toFixed(0)}px;--y:${(Math.random() * 50 - 25).toFixed(0)}px;--r:${(Math.random() * 360).toFixed(0)}deg;--d:${(i * 0.04).toFixed(2)}s"></i>`).join('') + '<b>Daşlar qarışdırılır…</b>';
  b.appendChild(el); setTimeout(() => el.remove(), 1700);
}

/* ---------- Mesaj effektləri ---------- */
const FX = { h: ['❤️', 'Ürək yağışı', ['❤️', '💖', '💕', '💗']], c: ['🎉', 'Konfetti', ['🎉', '🎊', '✨', '🟡', '🟣', '🔵']], s: ['⭐', 'Ulduzlar', ['⭐', '🌟', '✨', '💫']] };
function playFx(k) {
  const f = FX[k]; if (!f || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div'); el.className = 'fxlayer';
  el.innerHTML = Array.from({ length: 34 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;--d:${(1.6 + Math.random() * 1.6).toFixed(2)}s;--w:${(Math.random() * 0.9).toFixed(2)}s;--s:${(14 + Math.random() * 18).toFixed(0)}px;--x:${(Math.random() * 80 - 40).toFixed(0)}px">${f[2][Math.floor(Math.random() * f[2].length)]}</i>`).join('');
  document.body.appendChild(el); setTimeout(() => el.remove(), 3800);
}

/* ---------- Mövsümi temalar ---------- */
const SEASONS = {
  yeniil: { n: 'Yeni il', p: ['❄', '❅', '❆'], banner: '🎄 Yeni iliniz mübarək! Çayxana ailəsi sizinlədir.' },
  novruz: { n: 'Novruz', p: ['🌸', '🌿', '🌼'], banner: '🌱 Novruz bayramınız mübarək! Səməniniz göyərsin.' },
  sevgi: { n: '14 Fevral', p: ['❤', '💕', '💗'], banner: '💘 Sevgililər gününüz mübarək! Sevdiyinə bir hədiyyə göndər.' },
};
function seasonNow() {
  if(!enabled('season'))return null;
  const s = settings.season;
  if (s === 'off') return null;
  if (SEASONS[s]) return s;
  const d = new Date(nowMs()), m = d.getMonth() + 1, day = d.getDate();
  if ((m === 12 && day >= 10) || (m === 1 && day <= 10)) return 'yeniil';
  if (m === 3 && day >= 14 && day <= 25) return 'novruz';
  if (m === 2 && day >= 10 && day <= 15) return 'sevgi';
  return null;
}
let seasonApplied;
function applySeason() {
  const s = seasonNow(); if (s === seasonApplied) return; seasonApplied = s;
  document.body.dataset.season = s || '';
  document.getElementById('seasonfx')?.remove();
  if (!s || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div'); el.id = 'seasonfx'; el.setAttribute('aria-hidden', 'true');
  const P = SEASONS[s].p;
  el.innerHTML = Array.from({ length: 16 }, (_, i) => `<i style="left:${(i * 6.4 + Math.random() * 5).toFixed(1)}%;--d:${(9 + Math.random() * 9).toFixed(1)}s;--w:${(-Math.random() * 18).toFixed(1)}s;--s:${(9 + Math.random() * 10).toFixed(0)}px;--x:${(Math.random() * 60 - 30).toFixed(0)}px">${P[i % P.length]}</i>`).join('');
  document.body.appendChild(el);
}
const seasonBanner = () => { const s = seasonNow(); return s ? `<div class="sbanner s-${s}">${SEASONS[s].banner}</div>` : ''; };

/* ---------- Shorts axını (YouTube Shorts, sürüşdür-bax) ---------- */
const SH_TAGS = [
  ['mix', '🔥 Hamısı', null], ['az', 'Azərbaycan', 'azərbaycan #shorts'], ['prikol', 'Prikol', 'prikol azərbaycan #shorts'],
  ['baki', 'Bakı', 'bakı #shorts'], ['sumqayit', 'Sumqayıt', 'sumqayıt #shorts'], ['gulmeli', 'Gülməli', 'gülməli videolar azərbaycan #shorts'],
];
let shTag = 'mix';
async function shFetch(tag) {
  const t = SH_TAGS.find((x) => x[0] === tag); if (!t || !t[2]) return [];
  const ck = 'shorts_' + tag;
  const c = await get(ref(db, 'ytcache/' + ck)).catch(() => null);
  if (c?.exists() && nowMs() - (c.val().ts || 0) < 12 * 3600e3) return c.val().items || [];
  const YT_KEY = settings.ytKey || YOUTUBE_API_KEY;
  if (!YT_KEY) return c?.val()?.items || [];
  try {
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=short&videoEmbeddable=true&safeSearch=moderate&regionCode=AZ&relevanceLanguage=az&maxResults=50&q=${encodeURIComponent(t[2])}&key=${YT_KEY}`;
    const j = await (await fetch(url)).json();
    if (j.error) throw j.error;
    const items = (j.items || []).filter((it) => it.id?.videoId).map((it) => ({ vid: it.id.videoId, title: decodeHtml(it.snippet.title).slice(0, 120), ch: decodeHtml(it.snippet.channelTitle || '').slice(0, 60) }));
    set(ref(db, 'ytcache/' + ck), { items, ts: serverTimestamp() }).catch(() => {});
    runTransaction(ref(db, 'stats/yt/' + dayKey()), (v) => (v || 0) + 1).catch(() => {});
    return items;
  } catch (e) { return c?.val()?.items || []; }
}
function shSeen() { try { return new Set(JSON.parse(localStorage.getItem('cx_shseen') || '[]')); } catch (e) { return new Set(); } }
function shMarkSeen(vid) { try { const s = [...shSeen()].filter((x) => x !== vid); s.push(vid); localStorage.setItem('cx_shseen', JSON.stringify(s.slice(-400))); } catch (e) {} }
async function shortsPage(arg) {
  if (arg && SH_TAGS.some((x) => x[0] === arg)) shTag = arg;
  setWhere('Shorts');
  $app.innerHTML = top('') + `<div class="shorts" id="shw">
    <div class="shtags">${SH_TAGS.map(([k, l]) => `<button class="${shTag === k ? 'on' : ''}" data-act="shtag" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="shscroll" id="shs"><div class="shinner" id="shi"><div class="shload">Videolar yüklənir…</div></div></div></div>`;
  let list = [];
  try {
    const tags = shTag === 'mix' ? SH_TAGS.filter((x) => x[2]).map((x) => x[0]) : [shTag];
    const all = (await Promise.all(tags.map(shFetch))).flat();
    const seen = new Set(), seenBefore = shSeen();
    for (const it of all) if (!seen.has(it.vid)) { seen.add(it.vid); list.push(it); }
    const r = rng(me.uid + dayKey() + shTag + Math.random());
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    list.sort((a, b) => (seenBefore.has(a.vid) ? 1 : 0) - (seenBefore.has(b.vid) ? 1 : 0));
  } catch (e) {}
  const inner = document.getElementById('shi'); if (!inner) return;
  if (!list.length) { inner.innerHTML = '<div class="shload">Video tapılmadı. Bir az sonra yenə yoxla.</div>'; return; }
  inner.innerHTML = list.map((it, i) => `<section class="shs" data-i="${i}"><img src="https://i.ytimg.com/vi/${esc(it.vid)}/hqdefault.jpg" alt="" loading="${i < 2 ? 'eager' : 'lazy'}">
      <div class="shmeta"><b>${esc(it.title)}</b><span>${esc(it.ch)}</span></div></section>`).join('')
    + `<div class="shplayer" id="shp"><div id="shpi"></div></div><div class="shtap" id="shtap" data-act="shtap"><span id="shico">▶</span></div>`;
  const sc = document.getElementById('shs'), pl = document.getElementById('shp'), tap = document.getElementById('shtap');
  let idx = 0, player = null, ready = false, started = false, playing = false;
  const H = () => sc.clientHeight;
  const place = () => { const h = H(); pl.style.top = tap.style.top = idx * h + 'px'; pl.style.height = tap.style.height = h + 'px'; };
  const ico = (t) => { const e = document.getElementById('shico'); if (e) { e.textContent = t; e.parentElement.classList.toggle('show', !!t); } };
  const load = () => {
    place(); const it = list[idx]; if (!it) return;
    pl.classList.remove('on'); shMarkSeen(it.vid);
    if (ready && player) { try { started ? player.loadVideoById(it.vid) : player.cueVideoById(it.vid); } catch (e) {} }
  };
  await loadYT();
  if (!document.getElementById('shpi')) return;
  player = new YT.Player('shpi', {
    width: '100%', height: '100%', videoId: list[0].vid, host: 'https://www.youtube-nocookie.com',
    playerVars: { playsinline: 1, controls: 0, rel: 0, modestbranding: 1, fs: 0, iv_load_policy: 3, disablekb: 1, loop: 0 },
    events: {
      onReady: () => { ready = true; place(); ico('▶'); },
      onStateChange: (e) => {
        if (e.data === 1) { playing = true; pl.classList.add('on'); ico(''); }
        else if (e.data === 2) { playing = false; if (started) ico('⏸'); }
        else if (e.data === 0) { try { player.seekTo(0); player.playVideo(); } catch (x) {} }
      },
    },
  });
  let tmr = null;
  sc.addEventListener('scroll', () => {
    clearTimeout(tmr);
    tmr = setTimeout(() => { const n = Math.round(sc.scrollTop / H()); if (n !== idx && n >= 0 && n < list.length) { idx = n; load(); } }, 120);
  }, { passive: true });
  const onRs = () => { place(); sc.scrollTop = idx * H(); };
  window.addEventListener('resize', onRs);
  shortsCtl = {
    tap: () => {
      if (!ready) return;
      if (!started) { started = true; try { player.unMute(); player.setVolume(100); player.playVideo(); } catch (e) {} return; }
      try { playing ? player.pauseVideo() : player.playVideo(); } catch (e) {}
    },
  };
  pageSubs.push(() => { window.removeEventListener('resize', onRs); try { player?.destroy(); } catch (e) {} shortsCtl = null; });
}
let shortsCtl = null;


/* ---------- 🤖 Xoş gəldin botu ---------- */
const CXBOT = 'cxbot';
const BOT_U = { nick: 'Çayxana Bot', sex: 'K', ava: '7.0.4.5.4.6.0' };
const botCid = () => [me.uid, CXBOT].sort().join('_');
async function welcomeBot() {
  if (!enabled('welcome')||!me || me.welcomed || !me.created || nowMs() - me.created > 3 * 864e5) return;
  const cid = botCid(), base = nowMs();
  const lines = [
    `Salam, ${me.nick}! ☕ Çayxanaya xoş gəldin! Mən Çayxana Botuyam, sənə saytı tanıtmaq üçün buradayam. (Mən botam, cavab yaza bilmirəm 🙂)`,
    '👥 Online bölməsində kimlərin saytda olduğunu görürsən. Birinin profilinə gir, "Yaz" bas və tanış ol.',
    '🎲 Oyunlar: Domino "Telefon", Uzun nərd və Bura. Rəqib yoxdursa, masaya 🤖 Bot əlavə edib oynaya bilərsən.',
    '🎧 Musiqi otağında dostlarınla eyni mahnını eyni anda dinləyirsən. 🎙 Səsli otaqlarda isə danışmaq olur.',
    '▶ Shorts-da gülməli videolara baxırsan, 🔮 Fal bölməsində isə hər gün taro kartın və bürcün səni gözləyir.',
    '🎨 Profilində öz cizgi avatarını yarat və bürcünü seç. Profil nə qədər gözəl olsa, bir o qədər çox adam yazar 😉',
    'Hər saat Dəhlizdən +300 bal bonus götürməyi unutma. Xoş söhbətlər! 💛',
  ];
  try {
    const upd = { [`users/${me.uid}/welcomed`]: true };
    lines.forEach((text, i) => { const k = push(ref(db, `dm/${cid}/msgs`)).key; upd[`dm/${cid}/msgs/${k}`] = { from: CXBOT, text, ts: base + i }; });
    upd[`inbox/${me.uid}/${CXBOT}`] = { nick: BOT_U.nick, last: '☕ Çayxanaya xoş gəldin!', ts: serverTimestamp(), unread: lines.length };
    await update(ref(db), upd);
  } catch (e) { console.warn('welcome', e); }
}
function botChat() {
  setWhere('Mesajlar');
  const cid = botCid();
  $app.innerHTML = top('msgs') + `
  <div class="thread">
    <div class="head"><a href="#msgs" class="btn ghost sm" aria-label="Geri" style="width:40px;padding:0">‹</a>${avatar(BOT_U)}
      <div class="grow"><b style="color:#9fd8ff">${BOT_U.nick}</b> <span class="tag botag">bot</span><div class="small" style="color:var(--dim)">avtomatik köməkçi</div></div></div>
    <div class="body" id="tb"><div class="empty">Yüklənir…</div></div>
    <div class="botquick">${[['#games', '🎲 Oyunlar'], ['#rooms', '🎧 Musiqi'], ['#shorts', '▶ Shorts'], ['#fal', '🔮 Fal'], ['#online', '👥 Online'], ['#profile/' + me.uid, '🎨 Profilim']].map(([h, l]) => `<a class="chip" href="${h}">${l}</a>`).join('')}</div>
  </div>`;
  watch(query(ref(db, `dm/${cid}/msgs`), limitToLast(50)), (s) => {
    const tb = document.getElementById('tb'); if (!tb) return;
    const list = []; s.forEach((c) => { list.push(c.val()); });
    tb.innerHTML = list.length ? list.map((m) => `<div class="bwrap them"><div class="bub them"><span class="tx">${stickerMarkup(m.text)}</span><div class="t">${tm(m.ts)}</div></div></div>`).join('') : '<div class="empty">Mesaj yoxdur</div>';
    tb.scrollTop = tb.scrollHeight;
    update(ref(db, `inbox/${me.uid}/${CXBOT}`), { unread: 0 }).catch(() => {});
  });
}


/* domino masası: bütün daşlar həmişə görünsün deyə masanı ekrana sığdır */
function fitDomino() {
  const f = document.querySelector('#tboard .dfelt'), g = f?.querySelector('.dlay'); if (!g) return;
  g.style.transform = '';
  const w = g.scrollWidth, h = g.scrollHeight, pad = 50;
  const aw = f.clientWidth - pad, ah = f.clientHeight - pad;
  const k = Math.min(1, aw / Math.max(w, 1), ah / Math.max(h, 1));
  g.style.transform = `scale(${k.toFixed(3)})`;
}
window.addEventListener('resize', () => fitDomino());


/* domino masasının düzülüşü: 4 qol, uzananda kənarda döngə edir (əsl masadakı kimi) */
function dLayout(st, u) {
  const L = st.line, sp = st.sp, tiles = [];
  const HMAX = 7, VMAX = 6; // döngədən əvvəl maksimum uzunluq (daş vahidi ilə)
  const add = (t, x, y, w, h, cls = '') => tiles.push({ t, x, y, w, h, cls });
  // mərkəz daş
  let o = sp >= 0 ? sp : Math.floor((L.length - 1) / 2);
  const c = L[o], cd = c[0] === c[1];
  if (cd) add(c, -0.5, -1, 1, 2, sp >= 0 ? 'sp' : ''); else add(c, -1, -0.5, 2, 1);
  const hw0x = cd ? 0.5 : 1, hw0y = cd ? 1 : 0.5;
  const DIR = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1] };
  const TURN = { r: 'd', d: 'l', l: 'u', u: 'r' }; // saat əqrəbi istiqamətində döngə: qollar toqquşmur
  function arm(list, dir, start, limit) {
    let [cx, cy] = start, d = dir, turned = false, lastHw = 0.5;
    for (const [inn, out] of list) {
      const dbl = inn === out, len = dbl ? 1 : 2, hw = dbl ? 1 : 0.5;
      let [dx, dy] = DIR[d];
      const along = dx ? Math.abs(cx + dx * len) : Math.abs(cy + dy * len);
      if (!turned && along > limit) {
        const nd = TURN[d], [nx, ny] = DIR[nd];
        cx = cx - dx * 0.5 + nx * lastHw; cy = cy - dy * 0.5 + ny * lastHw;
        d = nd; [dx, dy] = DIR[d]; turned = true;
      }
      const horiz = dx !== 0;
      // daşın düzbucaqlısı: hərəkət istiqamətində len, eninə 2*hw
      const x0 = horiz ? (dx > 0 ? cx : cx - len) : cx - hw;
      const y0 = horiz ? cy - hw : (dy > 0 ? cy : cy - len);
      if (dbl) add([inn, out], x0, y0, horiz ? 1 : 2, horiz ? 2 : 1);
      else {
        const vals = (dx > 0 || dy > 0) ? [inn, out] : [out, inn];
        add(vals, x0, y0, horiz ? 2 : 1, horiz ? 1 : 2);
      }
      cx += dx * len; cy += dy * len; lastHw = hw;
    }
  }
  arm(L.slice(o + 1).map((t) => [t[0], t[1]]), 'r', [hw0x, 0], HMAX);
  arm(L.slice(0, o).reverse().map((t) => [t[1], t[0]]), 'l', [-hw0x, 0], HMAX);
  if (sp >= 0) {
    arm(st.up.map((t) => [t[0], t[1]]), 'u', [0, -hw0y], VMAX);
    arm(st.down.map((t) => [t[0], t[1]]), 'd', [0, hw0y], VMAX);
  }
  const minX = Math.min(...tiles.map((t) => t.x)), minY = Math.min(...tiles.map((t) => t.y));
  const maxX = Math.max(...tiles.map((t) => t.x + t.w)), maxY = Math.max(...tiles.map((t) => t.y + t.h));
  const g = 0.06; // daşlar arası kiçik boşluq
  return `<div class="dlay" style="--u:${u}px;width:${((maxX - minX) * u).toFixed(1)}px;height:${((maxY - minY) * u).toFixed(1)}px">${tiles.map((t) =>
    `<div class="dpos" style="left:${((t.x - minX + g / 2) * u).toFixed(1)}px;top:${((t.y - minY + g / 2) * u).toFixed(1)}px;--u:${(u * (1 - g)).toFixed(2)}px">${dTile(t.t, t.h > t.w, t.cls)}</div>`).join('')}</div>`;
}


/* çayxana stolu: xalça haşiyəsi, künclərdə buta, ortada oyulmuş “Çayxana” yazısı */
const CXDECOR = `<div class="ddecor" aria-hidden="true"><div class="dband"></div>
  <div class="dmed"><span class="dmline"></span><b>Çayxana</b><span class="dmline"></span></div>
  ${['tl', 'tr', 'bl', 'br'].map((c) => `<svg class="dbuta ${c}" viewBox="0 0 100 100"><path d="M46 8c26 2 40 30 30 54-9 22-38 32-56 20C6 73 6 52 20 46c11-5 23 3 20 14-2 7-11 9-15 4" fill="none" stroke="#e3c27a" stroke-width="3" stroke-linecap="round"/><path d="M44 20c16 3 25 22 18 38-6 14-24 20-35 12" fill="none" stroke="#c9384a" stroke-width="2.4" stroke-linecap="round"/><circle cx="46" cy="40" r="4" fill="#e3c27a"/><circle cx="36" cy="54" r="2.6" fill="#e3c27a"/><circle cx="56" cy="30" r="2.6" fill="#e3c27a"/></svg>`).join('')}
</div>`;

/* ---------- Club expansion ---------- */
let reauthPending=null;
async function confirmRecentLogin(user){
 if(reauthPending)return reauthPending;
 const task=new Promise((resolve,reject)=>{
  const d=document.createElement('dialog');d.className='aur-reauth card pad';d.setAttribute('aria-label','Yenidən giriş təsdiqi');
  d.innerHTML='<form class="club-form"><h3>🔐 Admin əməliyyatını təsdiqlə</h3><p class="small muted">Cari hesabının şifrəsini yenidən daxil et. Şifrə saxlanılmır.</p><label>Şifrə<input class="inp" type="password" autocomplete="current-password" required></label><button class="btn gold" type="submit">Təsdiqlə</button><button class="btn ghost" type="button" data-cancel>Ləğv et</button><p class="small" role="alert"></p></form>';
  document.body.append(d);const f=d.querySelector('form'),i=f.querySelector('input'),b=f.querySelector('[type=submit]'),error=f.querySelector('[role=alert]');let settled=false;
  const finish=(err)=>{if(settled)return;settled=true;i.value='';d.close();d.remove();err?reject(err):resolve()};
  d.querySelector('[data-cancel]').onclick=()=>finish(new Error('Təsdiq ləğv edildi'));d.addEventListener('cancel',e=>{e.preventDefault();finish(new Error('Təsdiq ləğv edildi'))});
  f.onsubmit=async e=>{e.preventDefault();if(b.disabled)return;b.disabled=true;const password=i.value;i.value='';try{if(auth.currentUser?.uid!==user.uid||!user.email)throw Error('Hesab dəyişdi');await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,password));await user.getIdToken(true);finish()}catch(x){if(!settled){error.textContent='Təsdiq alınmadı. Şifrəni yoxla.';b.disabled=false;i.focus()}}};
  d.showModal();i.focus();
 });reauthPending=task;try{return await task}finally{if(reauthPending===task)reauthPending=null}
}
async function protectedApi(path,action,body={}){
 const user=auth.currentUser;if(!user)throw new Error('Giriş tələb olunur');
 for(let attempt=0;attempt<2;attempt++){
  if(auth.currentUser?.uid!==user.uid)throw Error('Hesab dəyişdi');
  const r=await fetch(path,{method:'POST',headers:{Authorization:'Bearer '+await user.getIdToken(attempt>0),'Content-Type':'application/json'},body:JSON.stringify({...body,action}),cache:'no-store'});
  let data;try{data=await r.json()}catch{throw Error('Server əlçatan deyil')}
  if(r.status===428&&attempt===0){await confirmRecentLogin(user);continue}
  if(!r.ok)throw Error(data.error||'Əməliyyat alınmadı');return data
 }
 throw Error('Təsdiq alınmadı')
}
async function clubApi(action,body={}){return protectedApi('/api/club',action,body);}
function clubShell(title,back='#home'){
  $app.innerHTML=nightHeader(false)+`<div class="page club-page"><a class="btn ghost sm" href="${back}">‹ Geri</a><h2>${esc(title)}</h2><div id="club-root" class="club-stack"></div></div>`;
  return document.getElementById('club-root');
}
function featureAdminPage(){if(!isAdmin)return home();setWhere('Admin');pageSubs.push(mountFeatureAdmin(clubShell('Funksiyaların idarə edilməsi','#admin'),clubApi,toast));}
function clubAdminPage(){setWhere('Admin');const root=clubShell('Admin PRO',isAdmin?'#admin':'#home');if(isAdmin)root.insertAdjacentHTML('beforebegin','<a class="fc-admin-entry card pad" href="#featureadmin"><span>⚙</span><div><b>Mərkəzi funksiya ayarları</b><small>Bütün imkanlar · aç / bağla</small></div><strong>›</strong></a>');root.insertAdjacentHTML('beforebegin','<a class="btn gold" href="#premiumadmin">💎 Premium mağaza ayarları</a><a class="btn ghost" href="#giftspro">🎁 Premium paket qiymətləri / limitlər</a><a class="btn ghost" href="#statement">🧾 Maliyyə audit mərkəzi</a><a class="btn ghost" href="#campaign">📣 Kampaniya və audit xəbərdarlıqları</a><a class="btn ghost" href="#communityadmin">📋 Təkliflər, audit və tapşırıqlar</a>');root.textContent='Yüklənir…';let off=null,dead=false;mountAdmin(root,clubApi,toast).then(f=>{if(dead)f();else off=f;});pageSubs.push(()=>{dead=true;off?.();});}
function appearancePage(){setWhere('Profil');mountAppearance(clubShell('Profil effektləri','#profile/'+me.uid),me,clubApi,toast);}
function nearbyPage(){setWhere('Tanışlıq');mountNearby(clubShell('Yaxınlıqdakı istifadəçilər'),clubApi,toast);}
function promoPage(){mountPromo(clubShell('Promokod','#shop'),clubApi,toast);}
function dashboardPage(){setWhere('Fərdi panel');const root=clubShell('Fərdi idarə paneli');live.any=mountDashboard(root,me.uid,()=>({me,unreadTotal,onlineCount,musicCount}),toast);}
function statementPage(){setWhere('Əməliyyat tarixçəsi');pageSubs.push(mountStatement(clubShell('Əməliyyat tarixçəsi',isAdmin||clubPermissions.includes('finance')?'#clubadmin':'#home'),clubApi,toast,me.uid,isAdmin||clubPermissions.includes('finance')));}
function expansionPage(title,mode,back,arg){setWhere(title);const root=clubShell(title,back);pageSubs.push(mountExpansion(root,clubApi,toast,{uid:me.uid,admin:isAdmin,mod:isAdmin||clubPermissions.includes('notify'),finance:isAdmin||clubPermissions.includes('finance')},mode,arg));}
function albumPage(id){expansionPage('Fotoalbom','album','#profile/'+(id||me.uid),id||me.uid);}
function pairAlbumPage(id){if(!id)return msgs();expansionPage('Ortaq fotoalbom','pair','#chat/'+id,id);}
async function localPlanMessagePage(id){setWhere('Planlı mesajlar');const uid=me.uid,root=clubShell('Planlı mesajlar',id?'#chat/'+id:'#msgs');let nick='';if(id){const s=await get(ref(db,'users/'+id)).catch(()=>null);if(!root.isConnected||me?.uid!==uid)return;if(!s?.exists()){root.textContent='İstifadəçi yoxdur';return;}nick=s.val().nick;}mountScheduled(root,uid,id,nick,toast);}
function collectionPage(id){expansionPage('Kolleksiya','collection','#home',id);}
function aurStatsPage(){expansionPage('Aktivliyim','stats','#home');}
function creatorPage(id){expansionPage('Oyun yaradıcısı','creator','#games',id);}
function groupsPage(){expansionPage('Komandalar','groups','#games');}
function concertPage(){expansionPage('Konsertlər','concert','#musicplus');}
function pluginsPage(id){if(!id)return rooms();expansionPage('Otaq əlavələri','plugins','#room/'+id,id);}
function campaignPage(){expansionPage('Kampaniyalar','campaign','#home');}
function localStudioPage(title,mode){setWhere(title);pageSubs.push(mountStudio(clubShell(title),me.uid,toast,mode));}
function cityPage(){setWhere('Aurora şəhəri');pageSubs.push(mountCity(clubShell('Aurora şəhəri'),clubApi,toast));}function studioPage(){localStudioPage('Yaradıcılıq studiyası','studio');}function watchPage(){localStudioPage('Kiçik ekran','watch');}function mediaPage(){localStudioPage('Şəxsi media mərkəzi','media');document.getElementById('club-root')?.insertAdjacentHTML('beforebegin','<div class="aur-tabs"><a class="btn ghost" href="#world/cinema">🎬 Birgə kino</a><a class="btn ghost" href="#world/library">📚 İcazəli mənbələr</a><a class="btn ghost" href="#world/gallery">🎨 Orijinal əsərlər</a></div>');}
function communityPage(title,mode,back,initial){setWhere(title);const root=clubShell(title,back);pageSubs.push(mountCommunity(root,clubApi,toast,{uid:me.uid,catalog:CATALOG,moderator:isAdmin||clubPermissions.includes('notify')},mode,initial));}
function helperPage(){setWhere('Köməkçi');const p=clubShell('Virtual köməkçi');p.insertAdjacentHTML('beforebegin','<div class="aur-tabs"><a class="btn ghost" href="#remind">⏰ Server xatırlatma</a><a class="btn ghost" href="#diagnostics">🔧 Xəta köməkçisi</a><a class="btn ghost" href="#radioplan">🎙 Radio planı</a></div>');mountHelper(p,me.uid,toast);}
function communityProfile(){communityPage('Profil kartı','profile','#profile/'+me.uid);}
function communityMusic(){if(settings.meyOn===false&&!isAdmin)return rooms();communityPage('Musiqi mərkəzi','music','#rooms');document.getElementById('club-root')?.insertAdjacentHTML('beforebegin','<a class="btn ghost" href="#radioplan">🎙 Virtual DJ radio planı</a>');}
function communityWorld(id){if(['pop','rap','rock','jazz','mugham','electronic','classic'].includes(id))return communityBoard(id);setWhere('Virtual məkanlar');pageSubs.push(mountPlace(clubShell('Aurora məkanları'),clubApi,toast,id,me.uid));}
function communityBoard(id){communityPage('İcmalar','world','#world',id);}
function planMessagePage(id){setWhere('Planlı mesajlar');pageSubs.push(mountJobs(clubShell('Planlı mesajlar',id?'#chat/'+id:'#msgs'),clubApi,toast,me.uid,id||''));}
function reminderServerPage(){setWhere('Xatırlatma');pageSubs.push(mountJobs(clubShell('Server xatırlatması','#helper'),clubApi,toast,me.uid,'','reminder'));}
function radioPlanPage(id){setWhere('Radio cədvəli');pageSubs.push(mountJobs(clubShell('Radio planı',id?'#room/'+id:'#musicplus'),clubApi,toast,me.uid,id||'','radio'));}
function giftsProPage(id){setWhere('Hədiyyələr');pageSubs.push(mountGifts(clubShell('Hədiyyə kartları və paketlər','#shop'),clubApi,toast,me.uid,isAdmin||clubPermissions.includes('finance'),id||'',enabled));}
function diagnosticsPage(){setWhere('Diaqnostika');mountDiagnostics(clubShell('Xəta köməkçisi','#helper'),clubApi,toast);}
function gesturePage(){setWhere('Avatar');pageSubs.push(mountGesture(clubShell('Canlı kamera jesti','#profile/'+me.uid),toast));}
function communityIdeas(){communityPage('Təkliflər və tarixçə','mine','#home');}
function communityAdmin(){if(!isAdmin&&!clubAccess)return home();communityPage('İdarəetmə mərkəzi','admin',isAdmin?'#admin':'#clubadmin');}
function auroraExtras(){setWhere('Şəxsi mərkəz');mountTools(clubShell('Şəxsi mərkəz'),me.uid,toast);}
function auroraSaved(){setWhere('Mesajlar');mountTools(clubShell('Saxlanılan mesajlar','#msgs'),me.uid,toast,'saved');}
function arcadePage(id){if(Object.hasOwn(AURORA_GAMES,id||'')){setWhere('Oyunlar');pageSubs.push(mountAuroraGame(clubShell(AURORA_GAMES[id]+' · solo','#games'),id,me.uid));return;}if(!Object.hasOwn(GAME_NAMES,id||''))return games();setWhere('Oyunlar');const root=clubShell(GAME_NAMES[id]+' · solo','#games');pageSubs.push(mountGame(root,id));}
function applyClubDesign(){const d=settings.clubDesign||{};for(const [k,n] of [['bg','--bg'],['card','--card'],['accent','--gold']]){if(isHex(d[k]))document.documentElement.style.setProperty(n,d[k]);else document.documentElement.style.removeProperty(n);}}
function showClubNotice(){const n=settings.clubNotice;if(!enabled('notices')||!me||!n?.id||n.id===lastClubNotice)return;lastClubNotice=n.id;const key='cx_notice_'+me.uid;try{if(localStorage.getItem(key)===n.id)return;localStorage.setItem(key,n.id);}catch{}toast(String(n.title||'Bildiriş')+': '+String(n.message||''));}

/* ---------- Premium shop ---------- */
async function premiumApi(action,body={}){return protectedApi('/api/premium',action,body);}
function publicPremium(u){const p=u?.premium||{};return Object.fromEntries(['display','nick','font','nickColor','gradient','gold','hide','private'].filter(k=>p[k]).map(k=>[k,p[k]]));}
function premiumNickCss(u){const g=premiumActive(u,'gradient',nowMs());if(Array.isArray(g)&&g.length===2&&g.every(premiumColor))return 'background:linear-gradient(110deg,'+g.join(',')+');background-clip:text;-webkit-background-clip:text;color:transparent';const c=premiumActive(u,'nickColor',nowMs());return 'color:'+(premiumColor(c)?c:isHex(u?.color)?u.color:nickColor(u));}
function premiumMessageCss(u){const c=premiumActive(u,'messageColor',nowMs());return premiumColor(c)?'color:'+c:'';}
function shopPage(){setWhere('Mağaza');const root=clubShell('Premium mağaza','#home');root.insertAdjacentHTML('beforebegin','<div class="aur-tabs"><a class="btn ghost" href="#giftspro">🎁 Hədiyyə kartları / paketlər</a><a class="btn ghost" href="#collection">🎁 Kolleksiya</a><a class="btn ghost" href="#campaign">Kampaniyalar</a></div>');root.textContent='Yüklənir…';let ctl=null;mountPremiumShop(root,premiumApi,toast,()=>me,()=>settings).then(x=>{ctl=x;});live.any=()=>ctl?.refresh();}
function premiumAdminPage(){setWhere('Admin');const root=clubShell('Premium mağaza ayarları',isAdmin?'#admin':'#clubadmin');root.textContent='Yüklənir…';mountPremiumAdmin(root,premiumApi,toast);}

function renderBanned(){
 if(document.getElementById('premium-appeal'))return;
 $app.innerHTML='<div class="top"><span class="logo">Çayxana</span></div><div class="page"><div class="card pad club-form"><h3>Hesab bloklanıb</h3><p>Banı avtomatik açmaq mümkün deyil. Adminə pulsuz müraciət göndərə bilərsən.</p><form class="club-form" id="premium-appeal"><label class="f">Müraciət<textarea class="inp" name="reason" required minlength="5" maxlength="300"></textarea></label><button class="btn gold">Göndər</button></form><button class="btn ghost" id="appeal-exit">Çıxış</button></div></div>';
 document.getElementById('premium-appeal').addEventListener('submit',async e=>{e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;try{await premiumApi('appeal',{message:f.elements.reason.value});toast('Müraciət adminə göndərildi');f.reset();}catch(x){toast(x.message);}finally{b.disabled=false;}});
 document.getElementById('appeal-exit').onclick=()=>signOut(auth);
}

function musicProfileVid(v){return typeof v==='string'&&/^[A-Za-z0-9_-]{11}$/.test(v)?v:'';}
