// Bildirişlər: brauzer/PWA üçün Web Push, Android tətbiqi üçün FCM.
// Mətn müştəridən alınmır: göndərən nə yazıbsa/dəvət edibsə, bazadan oxunur.
const admin = require('firebase-admin');
const webpush = require('web-push');
const { createHash } = require('node:crypto');
const DB_URL = 'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app';
const KEY = /^[A-Za-z0-9_-]{1,128}$/, FRESH = 120e3;
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const cut = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

function goodSub(s) {
  try { const u = new URL(s.endpoint); return u.protocol === 'https:' && HOSTS.test(u.hostname) && s.endpoint.length < 900 && /^[\w-]{80,100}=*$/.test(s.keys.p256dh) && /^[\w-]{20,30}=*$/.test(s.keys.auth); } catch (e) { return false; }
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const app = admin.apps.length ? admin.app() : admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: DB_URL });
    const db = app.database(), val = async (p) => (await db.ref(p).get()).val();
    const tok = (req.headers.authorization || '').match(/^Bearer (.+)$/)?.[1], me = tok && await app.auth().verifyIdToken(tok).catch(() => null);
    if (!me) return res.status(401).json({ error: 'Giriş tələb olunur' });
    const uid = me.uid;
    const vapid = async () => { // açar bir dəfə yaranır, yalnız server oxuya bilir
      const v = await val('serverKeys/vapid'); if (v?.publicKey) return v;
      const n = webpush.generateVAPIDKeys(), t = await db.ref('serverKeys/vapid').transaction((c) => (c?.publicKey ? undefined : n)); return t.snapshot.val();
    };
    if (req.method === 'GET') return res.json({ key: (await vapid()).publicKey });
    if (req.method !== 'POST') return res.status(405).end();
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    if (b.action === 'reg' || b.action === 'unreg') {
      const web = b.sub ? goodSub(b.sub) : false, fcm = typeof b.token === 'string' && /^[\w:-]{60,400}$/.test(b.token);
      if (!web && !fcm) return res.status(400).json({ error: 'Cihaz tanınmadı' });
      const id = createHash('sha256').update(web ? b.sub.endpoint : b.token).digest('hex').slice(0, 32), prev = await val('pushOwner/' + id), up = {};
      if (b.action === 'unreg') { if (prev === uid) await db.ref().update({ [`pushOwner/${id}`]: null, [`pushTokens/${uid}/${id}`]: null }); return res.json({ ok: true }); }
      if (prev && prev !== uid) up[`pushTokens/${prev}/${id}`] = null; // eyni telefonda başqa hesaba keçilib
      const mine = Object.entries(await val('pushTokens/' + uid) || {}).filter(([k]) => k !== id).sort((x, y) => (x[1].at || 0) - (y[1].at || 0));
      while (mine.length >= 8) { const [k] = mine.shift(); up[`pushTokens/${uid}/${k}`] = null; up[`pushOwner/${k}`] = null; }
      up[`pushOwner/${id}`] = uid; up[`pushTokens/${uid}/${id}`] = { at: Date.now(), of: !!b.of, ...(web ? { sub: { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } } } : { token: b.token }) };
      await db.ref().update(up); return res.json({ ok: true });
    }

    if (b.action !== 'send' || typeof b.to !== 'string' || !KEY.test(b.to) || b.to === uid || !['dm', 'inv', 'fr', 'fok'].includes(b.kind)) return res.status(400).json({ error: 'Səhv sorğu' });
    const [user, blocked, box, fr, list] = await Promise.all([val('users/' + uid), val(`ignore/${b.to}/${uid}`), val(`inbox/${b.to}/${uid}`), val(`friends/${b.to}/${uid}`), val('pushTokens/' + b.to)]);
    if (!user?.nick || user.banned || user.muted || blocked) return res.status(403).json({ error: 'İcazə yoxdur' });
    if (!list) return res.json({ sent: 0 });
    const now = Date.now(), nick = cut(user.nick, 20); let m = null;
    if (b.kind === 'dm' && now - (box?.ts || 0) < FRESH && box.unread) m = { title: nick, body: cut(box.last, 140), hash: 'chat/' + uid };
    if (b.kind === 'inv' && now - (box?.inv?.ts || 0) < FRESH && KEY.test(box.inv.rid || '')) m = { title: nick + ' səni otağa çağırır', body: cut(box.inv.title, 120) || 'Birlikdə dinləyək', hash: 'room/' + box.inv.rid };
    if (b.kind === 'fr' && fr === 'got') m = { title: 'Yeni dostluq təklifi', body: nick + ' səninlə dost olmaq istəyir', hash: 'friends' };
    if (b.kind === 'fok' && fr === 'ok') m = { title: 'Artıq dostsunuz', body: nick + ' dostluğunu qəbul etdi', hash: 'chat/' + uid };
    if (!m) return res.json({ sent: 0 });
    // çox tez-tez göndərməsin
    const gap = { dm: 6e3, inv: 20e3, fr: 36e5, fok: 36e5 }[b.kind];
    const r1 = await db.ref(`pushRate/${uid}/${b.to}_${b.kind}`).transaction((v) => (Number(v) > now - gap ? undefined : now)); if (!r1.committed) return res.json({ sent: 0 });
    const r2 = await db.ref(`pushRate/${uid}/_all`).transaction((v) => (!v || v.t < now - 60e3 ? { t: now, n: 1 } : v.n >= 30 ? undefined : { t: v.t, n: v.n + 1 })); if (!r2.committed) return res.status(429).json({ error: 'Bir az gözlə' });

    const dev = Object.entries(list).filter(([, d]) => !(b.kind === 'inv' && d.of && fr !== 'ok')), dead = []; let sent = 0;
    const web = dev.filter(([, d]) => d.sub), fcm = dev.filter(([, d]) => d.token);
    if (web.length) {
      const k = await vapid(), opt = { TTL: b.kind === 'inv' ? 3600 : 86400, urgency: 'high', timeout: 6000, vapidDetails: { subject: 'https://cayxana-beta.vercel.app', publicKey: k.publicKey, privateKey: k.privateKey } };
      await Promise.all(web.map(([id, d]) => webpush.sendNotification(d.sub, JSON.stringify({ ...m, tag: m.hash }), opt).then(() => { sent++; }).catch((e) => { if (e.statusCode === 404 || e.statusCode === 410) dead.push(id); else console.warn('webpush', e.statusCode || e.message); })));
    }
    if (fcm.length) {
      const r = await app.messaging().sendEachForMulticast({ tokens: fcm.map(([, d]) => d.token), notification: { title: m.title, body: m.body }, data: { hash: m.hash }, android: { priority: 'high', ttl: b.kind === 'inv' ? 36e5 : 864e5, notification: { tag: m.hash, channelId: 'cayxana', icon: 'ic_stat_cay', color: '#C4163F' } } });
      r.responses.forEach((x, i) => { if (x.success) sent++; else if (/registration-token-not-registered|invalid-argument|invalid-registration/.test(x.error?.code || '')) dead.push(fcm[i][0]); else console.warn('fcm', x.error?.code); });
    }
    if (dead.length) await db.ref().update(Object.fromEntries(dead.flatMap((id) => [[`pushTokens/${b.to}/${id}`, null], [`pushOwner/${id}`, null]])));
    return res.json({ sent });
  } catch (e) { console.error('push', e.message); return res.status(503).json({ error: 'Bildiriş xidməti əlçatan deyil' }); }
};
