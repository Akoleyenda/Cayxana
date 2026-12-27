// Telefona bildiriş: brauzer və PWA-da Web Push, Android tətbiqində FCM.
import { S, on, emit, api, prefs, store, toast, go } from './core.mjs';

const native = () => window.Capacitor?.Plugins?.PushNotifications || null; // yalnız bildirişli APK-da olur
const webOk = () => !window.Capacitor?.isNativePlatform?.() && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
let nperm = null, dev = null, wired = false;
const off = () => store.get('cx_push_off', false);

export function pushState() { // on | off | ask | denied | none
  if (native()) return nperm === 'denied' ? 'denied' : nperm !== 'granted' ? 'ask' : off() ? 'off' : 'on';
  if (!webOk()) return 'none';
  return Notification.permission === 'denied' ? 'denied' : Notification.permission !== 'granted' ? 'ask' : off() ? 'off' : 'on';
}
const save = async (d) => { dev = d; const k = S.uid + JSON.stringify(d).slice(-60) + prefs.onlyFriends, l = store.get('cx_push', {}); if (l.k === k && Date.now() - l.t < 864e5) return; await api('/api/push', { action: 'reg', of: prefs.onlyFriends, ...d }); store.set('cx_push', { k, t: Date.now() }); };
function wire(p) {
  if (wired) return; wired = true;
  p.addListener('registration', (t) => S.uid && save({ token: t.value }).catch((e) => console.warn('push', e)));
  p.addListener('registrationError', (e) => console.warn('push', e));
  p.addListener('pushNotificationActionPerformed', (a) => { const h = a?.notification?.data?.hash; if (h) open(h); });
  p.createChannel?.({ id: 'cayxana', name: 'Dəvət və mesajlar', description: 'Dostların çağıranda və yazanda', importance: 5, visibility: 1, vibration: true, lights: true, lightColor: '#C4163F' })?.catch?.(() => {});
}
let later = null; const open = (h) => { if (S.me) go(h); else later = h; }; // tətbiq bildirişdən açılıbsa, girişi gözlə
export const takeLater = () => { const h = later; later = null; return h; };

async function subscribe() {
  const p = native(); if (p) { wire(p); await p.register(); return; }
  const reg = await navigator.serviceWorker.ready; let s = await reg.pushManager.getSubscription();
  const { key } = await api('/api/push', null, 'GET'), raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const cur = s?.options?.applicationServerKey && new Uint8Array(s.options.applicationServerKey);
  if (s && cur && (cur.length !== raw.length || cur.some((x, i) => x !== raw[i]))) { await s.unsubscribe(); s = null; }
  s ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
  const j = s.toJSON(); await save({ sub: { endpoint: j.endpoint, keys: j.keys } });
}
export async function initPush() {
  const p = native(); if (p) { wire(p); try { nperm = (await p.checkPermissions()).receive; } catch (e) {} emit('home'); }
  if (pushState() === 'on') subscribe().catch((e) => console.warn('push', e));
}
export async function enablePush() {
  try {
    const p = native(); if (p) nperm = (await p.requestPermissions()).receive; else if (webOk()) await Notification.requestPermission(); else return false;
    store.set('cx_push_off', false); store.set('cx_push', {}); emit('home');
    if (pushState() !== 'on') { toast('İcazə verilmədi. Telefonun ayarlarından açmaq olar.'); return false; }
    await subscribe(); toast('Bildirişlər açıldı'); return true;
  } catch (e) { console.warn('push', e); toast('Bildirişi açmaq alınmadı. Bir az sonra yenə yoxla.'); return false; }
}
export async function disablePush(keep = false) {
  if (!keep) store.set('cx_push_off', true); store.set('cx_push', {});
  try { if (!dev && webOk()) { const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (s) { const j = s.toJSON(); dev = { sub: { endpoint: j.endpoint, keys: j.keys } }; } } if (dev) await api('/api/push', { action: 'unreg', ...dev }); } catch (e) {}
  dev = null; emit('home');
}
export const sendPush = (to, kind) => api('/api/push', { action: 'send', to, kind }).catch(() => {});
on('prefs', (k) => { if (k === 'onlyFriends' && pushState() === 'on' && dev) save(dev).catch(() => {}); });
