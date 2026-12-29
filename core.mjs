// Çayxana özəyi: Firebase, ümumi vəziyyət, köməkçilər, pəncərələr (sheet), şəkillər, YouTube axtarışı.
import { firebaseConfig, YOUTUBE_API_KEY, BAD_WORDS } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import * as A from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import * as D from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const fb = initializeApp(firebaseConfig);
export const auth = A.getAuth(fb);
export const db = D.getDatabase(fb);
export { A, D };
export const { get, set, update, push, remove, onValue, onDisconnect, serverTimestamp, runTransaction, query, orderByChild, limitToLast, increment, onChildAdded } = D;
export const at = (p) => D.ref(db, p);

/* ---------- vəziyyət ---------- */
export const S = { me: null, uid: null, admin: false, settings: {}, online: {}, friends: {}, ignore: {}, inbox: {}, rooms: null, met: {}, off: 0 };
export const now = () => Date.now() + S.off;
const bus = {};
export const on = (ev, fn) => { (bus[ev] ||= new Set()).add(fn); return () => bus[ev].delete(fn); };
export const emit = (ev, x) => bus[ev]?.forEach((f) => { try { f(x); } catch (e) { console.error(ev, e); } });

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const isVid = (v) => typeof v === 'string' && /^[\w-]{11}$/.test(v);
export const thumb = (v, q = 'mqdefault') => (isVid(v) ? `https://i.ytimg.com/vi/${v}/${q}.jpg` : '');
export const mmss = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
export const ago = (ts) => { if (!ts) return ''; const s = Math.max(0, (now() - ts) / 1000); return s < 60 ? 'indi' : s < 3600 ? Math.floor(s / 60) + ' dəq' : s < 86400 ? Math.floor(s / 3600) + ' saat' : s < 604800 ? Math.floor(s / 86400) + ' gün' : Math.floor(s / 604800) + ' həftə'; };
// "Son görülmə" vaxtı users/{uid}/daily/seen sahəsindədir (bazada sahibinin yaza bildiyi hazır yer)
export const lastSeen = (x) => { const t = x?.daily?.seen; return t ? 'Son görülmə: ' + (now() - t < 6e4 ? 'indicə' : ago(t) + ' əvvəl') : 'Oflayn'; };
export function clean(t, n = 300) {
  t = String(t || '').trim().slice(0, n);
  if (S.settings.filterOn !== false) for (const w of BAD_WORDS) if (w) t = t.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '***');
  return t;
}
export const errText = (e) => {
  if (typeof e === 'string') return e;
  const c = e?.code || '';
  if (c === 'auth/email-already-in-use') return 'Bu nick artıq tutulub';
  if (c === 'auth/weak-password') return 'Şifrə ən azı 6 simvol olmalıdır';
  if (c === 'auth/network-request-failed') return 'İnternet bağlantısını yoxla';
  if (c === 'auth/too-many-requests') return 'Çox cəhd etdin. Bir az gözlə.';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(c)) return 'Nick və ya şifrə səhvdir';
  if (c === 'PERMISSION_DENIED' || /permission/i.test(e?.message || '')) return 'Buna icazə yoxdur';
  return e?.message || 'Xəta baş verdi';
};
let toastT;
export function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2800); }
export const fail = (e) => { console.warn(e); toast(errText(e)); };

/* ---------- cihazdakı seçimlər ---------- */
const PDEF = { react: '❤️', hideWhere: false, sfx: true, motion: true, vol: 100, hear: true, ghost: false, audio: false };
export const prefs = { ...PDEF };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('cx2') || '{}')); } catch (e) {}
export function setPref(k, v) { prefs[k] = v; try { localStorage.setItem('cx2', JSON.stringify(prefs)); } catch (e) {} emit('prefs', k); }
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

/* ---------- ikonlar ---------- */
const P = {
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  people: '<circle cx="9" cy="8" r="3.6" class="f"/><path class="f" d="M2.5 20c0-4 2.7-6.6 6.5-6.6s6.500 2.600 6.500 6.600z"/><path d="M16 5.200a3.200 3.200 0 0 1 0 6M18.300 14.200c2 .9 3.200 2.900 3.200 5.800"/>',
  user: '<circle cx="12" cy="8" r="4" class="f"/><path class="f" d="M4.500 21c0-4.600 3-7.300 7.500-7.300s7.500 2.700 7.500 7.300z"/>',
  addu: '<circle cx="9.500" cy="8" r="3.900" class="f"/><path class="f" d="M2.500 20.500c0-4.400 2.800-7 7-7 1.600 0 3 .4 4.100 1.100-1 .9-1.600 2.200-1.600 3.700 0 .8.200 1.500.5 2.200z"/><path d="M18 14.500v7M14.500 18h7"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  block: '<circle cx="12" cy="12" r="8.500"/><path d="M6 6l12 12"/>',
  wait: '<path d="M6.500 3.500h11M6.500 20.500h11M8 3.500c0 5 8 5 8 8.500s-8 3.500-8 8.500M16 3.500c0 5-8 5-8 8.500s8 3.500 8 8.500"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3" class="f"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>',
  micoff: '<rect x="9" y="3" width="6" height="11" rx="3" class="f"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3M4 3.500l16 17"/>',
  cam: '<rect x="2.500" y="6.500" width="12.500" height="11" rx="3" class="f"/><path class="f" d="M16.500 11l5-3.200v8.400l-5-3.200z"/>',
  camoff: '<rect x="2.500" y="6.500" width="12.500" height="11" rx="3" class="f"/><path class="f" d="M16.500 11l5-3.200v8.400l-5-3.200z"/><path d="M4.500 3 21 20" stroke="#fff" stroke-width="4.500"/><path d="M3.500 3.500 20 20.500"/>',
  at: '<circle cx="12" cy="12" r="3.600"/><path d="M15.600 8.400v4.900c0 3.600 5 3 5-1.300A8.600 8.600 0 1 0 17 19"/>',
  img: '<rect x="3.500" y="4.500" width="17" height="15" rx="3"/><circle cx="9" cy="9.800" r="1.400" class="f"/><path d="M4.500 17.500l5-4.500 3.500 3 3-2.500 4 3.500"/>',
  share: '<circle cx="6" cy="12" r="2.600" class="f"/><circle cx="17.500" cy="5.500" r="2.600" class="f"/><circle cx="17.500" cy="18.500" r="2.600" class="f"/><path d="M8 11l7.500-4.300M8 13l7.500 4.300"/>',
  globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>',
  lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.500" class="f"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
  heart: '<path d="M12 20.300S3.500 15.500 3.500 9.300A4.600 4.600 0 0 1 12 6.900a4.600 4.600 0 0 1 8.500 2.400c0 6.200-8.500 11-8.500 11z"/>',
  play: '<path class="f" d="M7.500 4.800v14.400l12-7.200z"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  skip: '<path class="f" d="M5 5v14l10.500-7z"/><path d="M19 5v14" stroke-width="2.600"/>',
  list: '<path d="M4 6.500h16M4 12h10M4 17.500h7"/><path class="f" d="M16 13.500v7l5-3.500z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.800v2.700M12 18.500v2.700M2.800 12h2.700M18.500 12h2.700M5.500 5.500l1.900 1.900M16.600 16.600l1.900 1.900M18.500 5.500l-1.900 1.900M7.400 16.600l-1.900 1.900"/>',
  send: '<path class="f" d="M3.500 20.500 21.500 12 3.500 3.500l2.300 6.900L14 12l-8.200 1.600z"/>',
  bell: '<path class="f" d="M5 17.500c1.500-1.500 1.700-3.200 1.700-6.200a5.300 5.300 0 0 1 10.600 0c0 3 .2 4.700 1.700 6.200z"/><path d="M10 20.500h4"/>',
  phone: '<rect x="6.500" y="2.500" width="11" height="19" rx="3"/><path d="M12 7v6M9.500 11l2.500 2.500 2.500-2.500"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4.500"/><path d="M8.500 8.500h.01M15.500 15.500h.01M12 12h.01" stroke-width="2.800"/>',
  tile: '<rect x="6.500" y="2.500" width="11" height="19" rx="2.800"/><path d="M6.500 12h11"/><path d="M12 7.300h.01M10.300 15h.01M13.700 18.300h.01" stroke-width="2.600"/>',
  chat: '<path class="f" d="M12 4c5 0 9 3.200 9 7.300s-4 7.300-9 7.300c-1 0-2-.1-2.900-.4L4.500 20.500l1-4C3.900 15.200 3 13.400 3 11.300 3 7.200 7 4 12 4z"/>',
  flag: '<path d="M5.500 21V4M5.500 4.500h12l-2.500 4 2.500 4h-12"/>',
  more: '<circle cx="5.500" cy="12" r="1.500" class="f"/><circle cx="12" cy="12" r="1.500" class="f"/><circle cx="18.500" cy="12" r="1.500" class="f"/>',
  trash: '<path d="M4.500 6.500h15M9.500 6V4h5v2M6.500 6.500l1 14h9l1-14M10.200 10.500v6M13.800 10.500v6"/>',
  eye: '<path d="M2.500 12S6 5.800 12 5.800 21.500 12 21.500 12 18 18.200 12 18.200 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.700" class="f"/>',
  eyeoff: '<path d="M2.500 12S6 5.800 12 5.800 21.500 12 21.500 12 18 18.200 12 18.200 2.500 12 2.500 12zM4 3.500l16 17"/>',
  key: '<circle cx="8" cy="14.500" r="4.500"/><path d="M11.200 11.300 19.500 3M15.500 7l3 3"/>',
  out: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9.500"/>',
  sound: '<path class="f" d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9a4.300 4.300 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  spark: '<path class="f" d="M12 2.500l2.200 7.300 7.300 2.200-7.300 2.200L12 21.500l-2.200-7.300L2.500 12l7.300-2.200z"/>',
  shield: '<path d="M12 3l7.500 2.800v5.700c0 4.700-3.200 7.900-7.500 9.500-4.300-1.600-7.500-4.800-7.500-9.500V5.800z"/><path d="M8.800 12l2.200 2.200 4.200-4.400"/>',
  pencil: '<path d="M4 20l1-4.500L16.500 4a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.500 19z"/>',
  dots: '<circle cx="12" cy="5" r="2.1" class="f" stroke="none"/><circle cx="12" cy="12" r="2.1" class="f" stroke="none"/><circle cx="12" cy="19" r="2.1" class="f" stroke="none"/>',
  wave: '<circle cx="12" cy="12" r="9.2"/><path d="M8 10.5v3M10.700 8.500v7M13.400 9.700v4.600M16 11v2"/>',
  tick: '<path d="M6 12.500l4 4L18 7.500"/>', ticks: '<path d="M2.500 12.500l4 4L14.500 7.500M11 15.500l1 1L20.500 7.500"/>',
  stat: '<path class="f" stroke="none" d="M4 9.500h4.500V20H4zM9.800 4h4.500v16H9.800zM15.600 12h4.500v8h-4.500z"/>',
  cal: '<rect x="3.500" y="5" width="17" height="15.500" rx="2.500"/><path class="f" d="M3.500 9.500V7.500A2.500 2.500 0 0 1 6 5h12a2.500 2.500 0 0 1 2.500 2.500v2zM8 3v3M16 3v3"/><path d="M9 15l2.200 2.200 4-4"/>',
  utime: '<circle cx="9.500" cy="8" r="3.900" class="f"/><path class="f" d="M2.500 20.500c0-4.400 2.800-7 7-7 1 0 1.900.1 2.700.4a5.500 5.500 0 0 0-.9 6.600z"/><circle cx="17" cy="17.300" r="4.400"/><path d="M17 15v2.500l1.600 1"/>',
  crown: '<path class="f" d="M3 7.500l4.500 4L12 5l4.500 6.500 4.500-4-1.800 11H4.800z"/>',
  up: '<path d="M12 19V6M6 11.500 12 5.500l6 6"/>',
  grip: '<path d="M4 9.500h16M4 14.500h16"/>',
  quote: '<path d="M4 6.500h9M4 11h6M4 15.500h5"/><circle cx="16.500" cy="10" r="2.800" class="f"/><path class="f" d="M11 20c0-3 2.200-4.800 5.500-4.800S22 17 22 20z"/>',
  note: '<path d="M9 17.500V5.500l11-2v12"/><circle cx="6.500" cy="17.500" r="2.500" class="f"/><circle cx="17.500" cy="15.500" r="2.500" class="f"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
};
export const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;
export const LOGO = '<img class="logo" src="/icons/logo.webp" width="978" height="200" alt="Çayxana">';
export const GLASS = '<img class="glass" src="/icons/glass.webp" width="168" height="320" alt="">';

/* ---------- avatar və şəkillər ---------- */
const urls = new Map(), loading = new Map();
export const token = async () => (await auth.currentUser?.getIdToken()) || '';
async function fetchPic(key, url) {
  let c = null; try { c = await caches.open('cx-photos'); } catch (e) {}
  const ck = '/_ph/' + encodeURIComponent(key);
  let r = c && await c.match(ck);
  if (!r) {
    r = await fetch(url, { headers: { Authorization: 'Bearer ' + await token() } });
    if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) throw new Error('photo');
    if (c) c.put(ck, r.clone()).catch(() => {});
  }
  const u = URL.createObjectURL(await r.blob()); urls.set(key, u); return u;
}
export function pic(key, url) { if (urls.has(key)) return Promise.resolve(urls.get(key)); if (!loading.has(key)) loading.set(key, fetchPic(key, url).finally(() => loading.delete(key))); return loading.get(key); }
customElements.define('cx-pic', class extends HTMLElement {
  connectedCallback() {
    const k = this.dataset.k, u = this.dataset.u; if (!k || this.firstElementChild) return;
    pic(k, u).then((src) => { if (this.isConnected) this.innerHTML = `<img src="${src}" alt="">`; }).catch(() => {});
  }
});
export const picTag = (k, u) => (urls.has(k) ? `<cx-pic><img src="${urls.get(k)}" alt=""></cx-pic>` : `<cx-pic data-k="${esc(k)}" data-u="${esc(u)}"></cx-pic>`);
const HUES = [[338, 14], [22, 40], [172, 200], [262, 300], [200, 230], [48, 20], [312, 345], [150, 178]];
export const hues = (u) => HUES[[...String(u?.nick || u?.n || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
export function av(u, cls = '', dot = '') {
  const n = String(u?.nick || u?.n || '?'), ph = u?.photoId || u?.ph || u?.p;
  const h = hues(u);
  return `<span class="av ${cls}" style="--h1:${h[0]};--h2:${h[1]}"><em>${esc([...n][0].toLocaleUpperCase('az'))}</em>${ph && /^[\w-]+:[\w-]+$/.test(ph) ? picTag('p:' + ph, '/api/photo?id=' + encodeURIComponent(ph)) : ''}${dot ? `<i class="dot ${dot}"></i>` : ''}</span>`;
}
export const users = new Map();
// login: giriş nicki (dəyişmir); nick: görünən ad, sahibi istədiyi vaxt dəyişir
export const named = (v) => ({ ...v, login: v.nick, nick: v.name || v.nick });
export const mkey = (n) => [...String(n || '').replace(/[^\p{L}\d_]/gu, '_')].slice(0, 20).join(''); // söhbətdə @qeyd üçün: boşluqsuz
export function getUser(uid, fresh = false) { if (fresh || !users.has(uid)) users.set(uid, get(at('users/' + uid)).then((s) => (s.exists() ? named({ ...s.val(), uid }) : null)).catch(() => { users.delete(uid); return null; })); return users.get(uid); }
export async function api(path, body, method = 'POST') {
  const r = await fetch(path, { method, headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Server cavab vermədi'); return j;
}
export async function shrink(file, max = 480, q = 0.62, limit = 90000) {
  if (!file || !/^image\//.test(file.type)) throw 'Şəkil faylı seç';
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } catch (e) { throw 'Şəkil açılmadı'; } finally { setTimeout(() => URL.revokeObjectURL(url), 500); }
  const c = document.createElement('canvas');
  for (let m = max, k = q; ; m = Math.round(m * 0.85), k = Math.max(0.4, k - 0.05)) {
    const s = Math.min(1, m / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const g = c.getContext('2d'); g.fillStyle = '#160a14'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', k); if (d.length < limit || m < 160) return d;
  }
}
export const isImg = (d) => typeof d === 'string' && d.length < 140000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d);
export function pickFile(cb) { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => i.files[0] && cb(i.files[0]); i.click(); }
export async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Link kopyalandı'); } catch (e) { prompt('Linki kopyala', text); } }
export async function shareLink(title, url) { if (navigator.share) { try { await navigator.share({ title, text: title, url }); return; } catch (e) { if (e?.name === 'AbortError') return; } } copy(url); }

/* ---------- aşağıdan açılan pəncərələr ---------- */
const stack = [];
export function sheet(html, { cls = '', onClose, label = '' } = {}) {
  const el = document.createElement('div'); el.className = 'sheet ' + cls;
  el.innerHTML = `<div class="shade" data-a="close"></div><div class="panel" role="dialog" aria-modal="true" aria-label="${esc(label)}"><button class="grab" data-a="close" aria-label="Bağla"></button><div class="pbody">${html}</div></div>`;
  $('#sheets').append(el); const s = { el, body: $('.pbody', el), subs: [], onClose };
  s.sub = (f) => s.subs.push(f); s.close = () => closeSheet(s); stack.push(s);
  settled(() => { if (stack.includes(s)) { s.pushed = true; history.pushState({ sheet: stack.length }, ''); } });
  requestAnimationFrame(() => el.classList.add('on'));
  // aşağı sürüşdürüb bağlamaq
  const p = $('.panel', el), g = $('.grab', el); let y0 = null, dy = 0;
  g.addEventListener('pointerdown', (e) => { y0 = e.clientY; g.setPointerCapture(e.pointerId); p.style.transition = 'none'; });
  g.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); p.style.transform = `translateY(${dy}px)`; });
  g.addEventListener('pointerup', () => { p.style.transition = ''; p.style.transform = ''; if (dy > 90) s.close(); y0 = null; dy = 0; });
  return s;
}
function drop(s) { const i = stack.indexOf(s); if (i < 0) return; stack.splice(i, 1); s.subs.forEach((f) => { try { f(); } catch (e) {} }); s.onClose?.(); s.el.classList.remove('on'); setTimeout(() => s.el.remove(), 260); }
export function closeSheet(s = stack[stack.length - 1]) { if (!s || !stack.includes(s)) return; const topmost = stack[stack.length - 1] === s; drop(s); if (topmost && s.pushed) { ignorePop++; history.back(); } }
let ignorePop = 0; const waiting = [];
// tarixçədə geri addım hələ bitməyibsə, növbəti addımı gözlət
const settled = (fn) => (ignorePop ? waiting.push(fn) : fn());
export const sheetOpen = () => stack.length;
addEventListener('popstate', () => { if (ignorePop) { ignorePop--; if (!ignorePop) setTimeout(() => waiting.splice(0).forEach((f) => f())); return; } if (stack.length) drop(stack[stack.length - 1]); });
export const go = (hash) => settled(() => nav(hash));
function nav(hash) { // pəncərə açıqdırsa, onun tarixçə qeydini yeni səhifə ilə əvəz et
  if (stack.length) { while (stack.length) drop(stack[stack.length - 1]); history.replaceState(null, '', '#' + hash); emit('route'); return; }
  if (location.hash === '#' + hash) emit('route'); else location.hash = hash;
}
export function ask(title, text, yes = 'Bəli', danger = false) {
  return new Promise((res) => {
    let ok = false; const s = sheet(`<div class="ask"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<div class="btns"><button class="btn ghost" data-a="close">Yox</button><button class="btn ${danger ? 'red' : ''}" data-yes>${esc(yes)}</button></div></div>`, { cls: 'small', onClose: () => res(ok) });
    $('[data-yes]', s.el).onclick = () => { ok = true; s.close(); };
  });
}

/* ---------- YouTube axtarışı (nəticələr 7 gün ümumi yaddaşda qalır) ---------- */
export const ytId = (s) => { const m = String(s).match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/); return m ? m[1] : null; };
const dec = (s) => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
export async function ytSearch(q) {
  const id = ytId(q);
  if (id) {
    let title = 'YouTube video', ch = '';
    try { const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}&format=json`); if (r.ok) { const j = await r.json(); title = j.title || title; ch = j.author_name || ''; } } catch (e) {}
    return [{ vid: id, title, ch }];
  }
  const key = q.toLowerCase().replace(/[.#$[\]/]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); if (!key) return [];
  const c = await get(at('ytcache/' + key)); const old = c.exists() ? (c.val().items || []) : [];
  if (old.length && now() - (c.val().ts || 0) < 7 * 864e5) return old;
  const k = S.settings.ytKey || YOUTUBE_API_KEY; if (!k) throw 'Axtarış qoşulmayıb. YouTube linkini yapışdır.';
  const j = await (await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=20&videoEmbeddable=true&q=${encodeURIComponent(q)}&key=${k}`)).json();
  if (j.error) { if (old.length) return old; throw /quota/i.test(JSON.stringify(j.error)) ? 'Bugünkü axtarış limiti bitdi. YouTube linkini yapışdıra bilərsən.' : (j.error.message || 'Axtarış alınmadı'); }
  const items = (j.items || []).filter((i) => isVid(i.id?.videoId)).map((i) => ({ vid: i.id.videoId, title: dec(i.snippet.title).slice(0, 140), ch: dec(i.snippet.channelTitle || '').slice(0, 60) }));
  if (items.length) set(at('ytcache/' + key), { items, ts: serverTimestamp() }).catch(() => {});
  return items;
}

/* ---------- sağa-sola sürüşdürüb bölmə dəyişmək ---------- */
// cb(1): sola sürüşdürüldü (növbəti), cb(-1): sağa (əvvəlki). Yana sürüşən siyahılar və oyun masası toxunulmur.
export function swipe(el, cb) {
  let s = null; const SIDE = '.strip,.pals,.chips,.invr,.vstage,.ulist';
  const busy = (t) => { if (t.closest('input[type=range],textarea,.hd,.dhand,.dfelt,.grab,audio')) return true; const n = t.closest(SIDE); return !!n && n.scrollWidth > n.clientWidth + 4; };
  el.addEventListener('touchstart', (e) => { const t = e.touches[0]; s = e.touches.length === 1 && !busy(e.target) ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (!s) return; const t = e.touches[0], dx = t.clientX - s.x, dy = Math.abs(t.clientY - s.y); if (dy > 40 && dy > Math.abs(dx)) { s = null; return; } if (Math.abs(dx) > 45 && Math.abs(dx) > dy * 1.4) { s = null; cb(dx < 0 ? 1 : -1, e); } }, { passive: true });
  for (const x of ['touchend', 'touchcancel']) el.addEventListener(x, () => { s = null; });
}
export function slideIn(el, d) { if (!el) return; el.classList.remove('sl1', 'sl-1'); void el.offsetWidth; el.classList.add('sl' + d); el.addEventListener('animationend', () => el.classList.remove('sl' + d), { once: true }); }

/* ---------- uçan reaksiya ---------- */
export function fly(e, n = 1) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < n; i++) { const s = document.createElement('span'); s.textContent = String(e).slice(0, 8); s.style.cssText = `left:${12 + Math.random() * 72}%;--d:${(2 + Math.random()).toFixed(2)}s;--x:${(Math.random() * 60 - 30).toFixed(0)}px;font-size:${(26 + Math.random() * 16).toFixed(0)}px;animation-delay:${i * 90}ms`; $('#fly').append(s); setTimeout(() => s.remove(), 3400 + i * 90); }
}
export async function notify(title, body, hash) {
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  try { const r = await navigator.serviceWorker?.ready; r?.showNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { hash }, tag: hash }); } catch (e) {}
}

/* ---------- ölkə bayrağı: telefonun vaxt qurşağına görə ---------- */
const TZ = { 'Asia/Baku': 'AZ', 'Europe/Istanbul': 'TR', 'Asia/Istanbul': 'TR', 'Asia/Tbilisi': 'GE', 'Europe/Moscow': 'RU', 'Europe/Samara': 'RU', 'Asia/Yekaterinburg': 'RU', 'Asia/Novosibirsk': 'RU', 'Europe/Kiev': 'UA', 'Europe/Kyiv': 'UA', 'Europe/Minsk': 'BY', 'Asia/Almaty': 'KZ', 'Asia/Tashkent': 'UZ', 'Asia/Ashgabat': 'TM', 'Asia/Bishkek': 'KG', 'Asia/Tehran': 'IR', 'Asia/Dubai': 'AE', 'Europe/Berlin': 'DE', 'Europe/London': 'GB', 'Europe/Paris': 'FR', 'Europe/Amsterdam': 'NL', 'Europe/Warsaw': 'PL', 'Europe/Vienna': 'AT', 'Europe/Rome': 'IT', 'Europe/Madrid': 'ES', 'Asia/Jerusalem': 'IL', 'America/New_York': 'US', 'America/Chicago': 'US', 'America/Los_Angeles': 'US', 'America/Toronto': 'CA' };
export const country = () => { try { return TZ[Intl.DateTimeFormat().resolvedOptions().timeZone] || null; } catch (e) { return null; } };
export const flag = (c) => (/^[A-Z]{2}$/.test(c || '') ? `<span class="flag" aria-hidden="true">${String.fromCodePoint(...[...c].map((x) => 127397 + x.charCodeAt(0)))}</span>` : '');
