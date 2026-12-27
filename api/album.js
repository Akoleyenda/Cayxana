// Profil qalereyası. Şəkillər yalnız server vasitəsilə oxunur: "yalnız dostlar" qaydası burada yoxlanır.
const admin = require('firebase-admin');
const { randomUUID } = require('node:crypto');
const DB_URL = 'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app';
const MAX = 30, KEY = /^[A-Za-z0-9_-]{1,128}$/;

function validPhoto(v) {
  if (typeof v !== 'string' || v.length > 110000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)) return false;
  const b = Buffer.from(v.slice(23), 'base64'); return b.length > 20 && b[0] === 255 && b[1] === 216 && b[2] === 255;
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const app = admin.apps.length ? admin.app() : admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: DB_URL });
    const tok = (req.headers.authorization || '').match(/^Bearer (.+)$/)?.[1];
    const me = tok && await app.auth().verifyIdToken(tok).catch(() => null);
    if (!me) return res.status(401).json({ error: 'Giriş tələb olunur' });
    const db = app.database(), uid = me.uid, val = async (p) => (await db.ref(p).get()).val();

    if (req.method === 'GET') {
      const owner = req.query.owner, id = req.query.id;
      if (typeof owner !== 'string' || !KEY.test(owner)) return res.status(400).json({ error: 'Səhv sorğu' });
      let friend = owner === uid;
      if (!friend) {
        const [f, ig, adm] = await Promise.all([val(`friends/${owner}/${uid}`), val(`ignore/${owner}/${uid}`), val(`admins/${uid}`)]);
        if (ig && adm !== true) return res.json({ photos: [] });
        friend = f === 'ok' || adm === true;
      }
      if (id !== undefined) {
        if (typeof id !== 'string' || !KEY.test(id)) return res.status(400).end();
        const [m, img] = await Promise.all([val(`albums/${owner}/meta/${id}`), val(`albums/${owner}/img/${id}`)]);
        if (!m || !img || (m.fr && !friend)) return res.status(404).end();
        res.setHeader('Content-Type', 'image/jpeg'); return res.send(Buffer.from(img, 'base64'));
      }
      let meta = await val(`albums/${owner}/meta`);
      if (!meta) { // köhnə albomdan bir dəfəlik köçürmə
        const old = await val(`auroraAlbums/profile/${owner}`);
        if (old) {
          meta = {}; const up = {};
          for (const [k, p] of Object.entries(old)) if (KEY.test(k) && validPhoto(p?.photo)) { meta[k] = { at: p.at || Date.now(), fr: true }; up[`meta/${k}`] = meta[k]; up[`img/${k}`] = p.photo.slice(23); }
          if (Object.keys(up).length) await db.ref(`albums/${owner}`).update(up);
        }
      }
      const photos = Object.entries(meta || {}).map(([k, m]) => ({ id: k, at: m.at || 0, fr: !!m.fr })).filter((p) => friend || !p.fr).sort((a, b) => b.at - a.at);
      return res.json({ photos });
    }

    const user = await val('users/' + uid);
    if (!user || user.banned) return res.status(403).json({ error: 'Hesab aktiv deyil' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}, base = db.ref('albums/' + uid);
    if (req.method === 'POST') {
      if (!validPhoto(b.photo)) return res.status(400).json({ error: 'Şəkil uyğun deyil' });
      const id = randomUUID();
      const tx = await base.child('meta').transaction((m) => { m = m || {}; if (Object.keys(m).length >= MAX) return; m[id] = { at: Date.now(), fr: false }; return m; });
      if (!tx.committed) return res.status(409).json({ error: `Qalereyada ən çox ${MAX} şəkil ola bilər` });
      try { await base.child('img/' + id).set(b.photo.slice(23)); } catch (e) { await base.child('meta/' + id).remove(); throw e; }
      return res.json({ id });
    }
    if (typeof b.id !== 'string' || !KEY.test(b.id) || !(await val(`albums/${uid}/meta/${b.id}`))) return res.status(404).json({ error: 'Şəkil tapılmadı' });
    if (req.method === 'PATCH') { await base.child(`meta/${b.id}/fr`).set(!!b.fr); return res.json({ ok: true }); }
    if (req.method === 'DELETE') { await base.update({ [`meta/${b.id}`]: null, [`img/${b.id}`]: null }); return res.json({ ok: true }); }
    return res.status(405).end();
  } catch (e) { console.error('album', e.message); return res.status(503).json({ error: 'Qalereya hazırda əlçatan deyil' }); }
};
