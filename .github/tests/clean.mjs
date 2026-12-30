// api/clean.js: söhbət yalnız otaqdan hamı çıxanda silinir (saxta baza ilə)
import { createRequire } from 'node:module'; import Module from 'node:module'; import assert from 'node:assert/strict';
const N = Date.now() - 60e3; let DB; const seed = (m) => { DB = { rooms: { oda1: { members: m } }, roomchat: { oda1: { a: { ts: N - 9000 }, b: { ts: N - 5000 }, c: { ts: N + 5000 } } } }; };
const rd = (p) => p.split('/').reduce((o, k) => o?.[k], DB) ?? null;
const fake = { apps: [1], app: () => ({ auth: () => ({ verifyIdToken: async (t) => { if (!/^u\d$/.test(t)) throw 1; return { uid: t }; } }), database: () => ({ ref: (p) => ({ get: async () => ({ val: () => rd(p), forEach: (f) => { for (const [k, v] of Object.entries(rd(p) || {})) f({ key: k, val: () => v }); } }), update: async (o) => { for (const k in o) delete rd(p)[k]; } }) }) }) };
const load = Module._load; Module._load = (n, ...a) => (n === 'firebase-admin' ? fake : load(n, ...a));
const api = createRequire(import.meta.url)('../../api/clean.js');
const call = (u, body) => new Promise((ok) => { let c = 200; const res = { setHeader() {}, status: (x) => { c = x; return res; }, json: (j) => ok({ c, ...j }), end: () => ok({ c }) }; api({ method: 'POST', headers: { authorization: 'Bearer ' + u }, body }, res); });
const left = () => Object.keys(DB.roomchat.oda1).join('');
seed({}); assert.equal((await call('x', { rid: 'oda1', before: N })).c, 401); assert.equal(left(), 'abc');
seed(null); await call('u1', { rid: 'oda1', before: N }); assert.equal(left(), 'c'); // yeni gələnin mesajı qalır
seed({ u1: { t: N } }); await call('u1', { rid: 'oda1', before: N }); assert.equal(left(), 'c');
seed({ u1: { t: N }, u2: { t: N + 2000 } }); await call('u1', { rid: 'oda1', before: N }); assert.equal(left(), 'c'); // eyni anda girən ikinci adam mane olmur
seed({ u2: { t: N - 20000 } }); assert.equal((await call('u1', { rid: 'oda1', before: N })).cleaned, 0); assert.equal(left(), 'abc'); // içəridə adam var
seed({}); assert.equal((await call('u1', { rid: '../x', before: N })).c, 400);
console.log('clean.js ok');
