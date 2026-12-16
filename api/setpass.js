// Admin istifadəçiyə yeni şifrə qoyur. Vercel serverless funksiyası.
// Lazım olan: Vercel → Settings → Environment Variables → FIREBASE_SERVICE_ACCOUNT (service account JSON-un hamısı)
const admin = require('firebase-admin');

const DB_URL = 'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app';

function app() {
  if (admin.apps.length) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('NO_KEY');
  return admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)), databaseURL: DB_URL });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Yalnız POST' });
  try {
    const a = app();
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!token) return res.status(401).json({ error: 'Giriş yoxdur' });
    const caller = await a.auth().verifyIdToken(token);
    const isAdm = (await a.database().ref('admins/' + caller.uid).get()).val() === true;
    if (!isAdm) return res.status(403).json({ error: 'Yalnız admin edə bilər' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const uid = String(body.uid || ''), pass = String(body.pass || '');
    if (!uid || uid.length > 128) return res.status(400).json({ error: 'İstifadəçi səhvdir' });
    if (pass.length < 6 || pass.length > 64) return res.status(400).json({ error: 'Şifrə 6–64 simvol olmalıdır' });
    await a.auth().updateUser(uid, { password: pass });
    await a.auth().revokeRefreshTokens(uid).catch(() => {});
    await a.database().ref('passlog').push({ by: caller.uid, uid, ts: admin.database.ServerValue.TIMESTAMP });
    return res.status(200).json({ ok: true });
  } catch (e) {
    if (e.message === 'NO_KEY') return res.status(500).json({ error: 'Vercel-də FIREBASE_SERVICE_ACCOUNT açarı qoyulmayıb' });
    if (e.code === 'auth/user-not-found') return res.status(404).json({ error: 'İstifadəçi tapılmadı' });
    return res.status(500).json({ error: e.message || 'Xəta' });
  }
};
