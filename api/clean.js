// Otaqdan hamı çıxanda söhbəti təmizləyir. "before" anından əvvəl içəridə olan adam qalıbsa, heç nə silinmir.
const admin = require('firebase-admin');
const DB_URL = 'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app';
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') return res.status(405).end();
  try {
    const app = admin.apps.length ? admin.app() : admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: DB_URL });
    const tok = (req.headers.authorization || '').match(/^Bearer (.+)$/)?.[1], me = tok && await app.auth().verifyIdToken(tok).catch(() => null);
    if (!me) return res.status(401).json({ error: 'Giriş tələb olunur' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}, rid = String(b.rid || ''), before = Math.min(Number(b.before) || 0, Date.now());
    if (!/^[\w-]{4,60}$/.test(rid) || before <= 0) return res.status(400).json({ error: 'Səhv sorğu' });
    const db = app.database(), members = (await db.ref(`rooms/${rid}/members`).get()).val() || {};
    if (Object.entries(members).some(([u, m]) => u !== me.uid && !(m?.t >= before - 3000))) return res.json({ cleaned: 0 });
    const ch = {}; (await db.ref('roomchat/' + rid).get()).forEach((c) => { if (!(c.val()?.ts >= before)) ch[c.key] = null; });
    if (Object.keys(ch).length) await db.ref('roomchat/' + rid).update(ch);
    return res.json({ cleaned: Object.keys(ch).length });
  } catch (e) { console.error('clean', e.message); return res.status(503).json({ error: 'Hazırda alınmadı' }); }
};
