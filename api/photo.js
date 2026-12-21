const admin = require('firebase-admin');
const { randomUUID } = require('node:crypto');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) return res.status(405).end();
  const token = (req.headers.authorization || '').match(/^Bearer (.+)$/)?.[1];
  if (!token) return res.status(401).end();
  try {
    const app = admin.apps.length ? admin.app() : admin.initializeApp({
      credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)),
      databaseURL: 'https://cayxana-50e94-default-rtdb.europe-west1.firebasedatabase.app'
    });
    const caller = await app.auth().verifyIdToken(token).catch(() => null);
    if (!caller) return res.status(401).end();
    const db = app.database(), uid = caller.uid;
    if (req.method === 'GET') {
      const id = req.query.id;
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}:[a-f0-9-]{36}$/.test(id)) return res.status(400).end();
      const record = (await db.ref('profilePhotos/' + id.split(':')[0]).get()).val();
      if (!record || record.id !== id) return res.status(404).end();
      res.setHeader('Content-Type','image/jpeg');
      return res.send(Buffer.from(record.image,'base64'));
    }
    const user = (await db.ref('users/' + uid).get()).val();
    if (!user || user.banned) return res.status(403).end();
    let photo = null;
    if (req.method === 'POST') {
      const {enabled}=await import('../feature-center.mjs');const settings=(await db.ref('settings').get()).val()||{};if(!enabled(settings,'profile_photo'))return res.status(403).json({error:'Profil şəkli yükləmək müvəqqəti bağlıdır'});
      const image = req.body?.image;
      if (typeof image !== 'string' || image.length > 350000 || !image.startsWith('/9j/')) return res.status(400).end();
      const sharp = require('sharp');
      const clean = await sharp(Buffer.from(image,'base64'), {limitInputPixels: 512*512})
        .rotate().resize(320,320).jpeg({quality:85}).toBuffer().catch(() => null);
      if (!clean) return res.status(400).end();
      photo = { id: uid + ':' + randomUUID(), image: clean.toString('base64') };
    }
    const id = photo?.id || null;
    await db.ref().update({['profilePhotos/' + uid]: photo, ['users/' + uid + '/photoId']: id});
    return res.json({id});
  } catch {
    return res.status(503).json({error:'Şəkil xidməti hazırda əlçatan deyil.'});
  }
};
