// Görünən ad və etiket (@ad). Etiket təkrarlana bilməz: sahibi tags/{etiket} altında saxlanır, yalnız server yazır.
const admin = require('firebase-admin');
const DB_URL = 'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app';
const TAG = /^[a-z][a-z0-9_]{2,19}$/, OWN = /^(admin|moderator|cayxana|support|destek)/, OWN_NAME = /admin|moderator|[çc]ayxana/i;
const cleanName = (s) => String(s).normalize('NFC').replace(/[\p{Cc}\p{Co}\p{Cn}\p{Zl}\p{Zp}\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff@<>]/gu, '').replace(/\s+/g, ' ').trim();

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const app = admin.apps.length ? admin.app() : admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: DB_URL });
    if (req.method === 'GET' && req.query.login !== undefined) { // girişdən əvvəl: etiketdən giriş nickini tapır (nicklər onsuz da açıqdır)
      const t = String(req.query.login).toLowerCase(); if (!TAG.test(t)) return res.json({ nick: null });
      const u = (await app.database().ref('tags/' + t).get()).val(); return res.json({ nick: u ? (await app.database().ref(`users/${u}/nick`).get()).val() : null });
    }
    const tok = (req.headers.authorization || '').match(/^Bearer (.+)$/)?.[1], me = tok && await app.auth().verifyIdToken(tok).catch(() => null);
    if (!me) return res.status(401).json({ error: 'Giriş tələb olunur' });
    const db = app.database(), uid = me.uid, val = async (p) => (await db.ref(p).get()).val();
    // başqasının giriş nicki də etiket kimi götürülə bilməz
    const owner = async (t) => { const [a, b] = await Promise.all([val('tags/' + t), val('nicks/' + t)]); return { uid: a, taken: !!(a && a !== uid) || !!(b && b !== uid) }; };

    if (req.method === 'GET') {
      const t = String(req.query.tag || '').toLowerCase(); if (!TAG.test(t)) return res.status(400).json({ error: 'Etiket uyğun deyil' });
      const o = await owner(t); return res.json({ uid: o.uid || null, free: !o.taken && !OWN.test(t) });
    }
    if (req.method !== 'POST') return res.status(405).end();
    const [user, isAdmin] = await Promise.all([val('users/' + uid), val('admins/' + uid)]);
    if (!user || user.banned) return res.status(403).json({ error: 'Hesab aktiv deyil' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    if (typeof b.name === 'string') {
      const n = cleanName(b.name), len = [...n].length;
      if (n && (len < 2 || len > 20 || n.length > 40 || !/[\p{L}\p{N}]/u.test(n))) return res.status(400).json({ error: 'Ad 2–20 simvol olsun' });
      if (OWN_NAME.test(n) && isAdmin !== true) return res.status(400).json({ error: 'Bu ad istifadə oluna bilməz' });
      const name = n && n !== user.nick ? n : null; await db.ref(`users/${uid}/name`).set(name); return res.json({ name: name || user.nick });
    }
    if (typeof b.tag === 'string') {
      const t = b.tag.trim().replace(/^@/, '').toLowerCase(), old = user.tag;
      if (t && !TAG.test(t)) return res.status(400).json({ error: 'Etiket 3–20 simvol olsun: ingilis hərfi, rəqəm, _ və hərflə başlasın' });
      if (t && OWN.test(t) && isAdmin !== true) return res.status(400).json({ error: 'Bu etiket istifadə oluna bilməz' });
      if (t) {
        if ((await owner(t)).taken) return res.status(409).json({ error: 'Bu etiket tutulub' });
        const tx = await db.ref('tags/' + t).transaction((c) => (c && c !== uid ? undefined : uid)); // eyni anda iki nəfər yazsa, yalnız biri alır
        if (!tx.committed || tx.snapshot.val() !== uid) return res.status(409).json({ error: 'Bu etiket tutulub' });
      }
      await db.ref(`users/${uid}/tag`).set(t || null);
      if (old && old !== t) await db.ref('tags/' + old).transaction((c) => (c === uid ? null : c));
      return res.json({ tag: t || null });
    }
    return res.status(400).json({ error: 'Səhv sorğu' });
  } catch (e) { console.error('name', e.message); return res.status(503).json({ error: 'Hazırda alınmadı, bir az sonra yoxla' }); }
};
