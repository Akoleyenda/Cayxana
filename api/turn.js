// Səsli otaqlar üçün TURN serveri (Cloudflare, pulsuz 1000 GB/ay).
// Mobil internetdə (Azercell/Bakcell/Nar) telefonlar bir-birinə birbaşa qoşula bilmir,
// səs bu server vasitəsilə ötürülür.
// Lazım olan: Vercel → Settings → Environment Variables →
//   CF_TURN_KEY_ID     (Cloudflare → Realtime → TURN Server → "Turn Token ID")
//   CF_TURN_API_TOKEN  (eyni yerdə "API Token")
const admin = require('firebase-admin');

const DB_URL = 'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app';
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];

function fbApp() {
  if (admin.apps.length) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  return admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)), databaseURL: DB_URL });
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    // Yalnız girişli istifadəçilər (TURN trafiki boşuna xərclənməsin)
    const a = fbApp();
    if (a) {
      const token = (req.headers.authorization || '').replace(/^Bearer /, '');
      if (!token) return res.status(401).json({ error: 'Giriş yoxdur', iceServers: STUN });
      await a.auth().verifyIdToken(token);
    }
    const id = process.env.CF_TURN_KEY_ID, tok = process.env.CF_TURN_API_TOKEN;
    if (!id || !tok) return res.status(200).json({ iceServers: STUN, turn: false });
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 86400 }),
    });
    if (!r.ok) return res.status(200).json({ iceServers: STUN, turn: false, error: 'Cloudflare ' + r.status });
    const j = await r.json();
    let list = Array.isArray(j.iceServers) ? j.iceServers : (j.iceServers ? [j.iceServers] : []);
    // Brauzerlər 53-cü portu bloklayır — onları çıxarırıq
    list = list.map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => !/:53(\?|$)/.test(u)) })).filter((s) => s.urls.length);
    return res.status(200).json({ iceServers: list.length ? list : STUN, turn: list.length > 0 });
  } catch (e) {
    return res.status(200).json({ iceServers: STUN, turn: false, error: e.message || 'Xəta' });
  }
};
