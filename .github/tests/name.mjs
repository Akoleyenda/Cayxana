// api/name.js: etiket təkrarlana bilməz (saxta baza ilə)
import { createRequire } from 'node:module'; import Module from 'node:module'; import assert from 'node:assert/strict';
const DB = { users: { u1: { nick: 'Akosh' }, u2: { nick: 'deneme' }, u3: { nick: 'pis', banned: true } }, nicks: { akosh: 'u1', deneme: 'u2' }, tags: {} };
const P = (p) => p.split('/'), rd = (p) => P(p).reduce((o, k) => o?.[k], DB) ?? null, wr = (p, v) => { const a = P(p), k = a.pop(); let o = DB; for (const x of a) o = o[x] ??= {}; if (v === null) delete o[k]; else o[k] = v; };
const tick = () => new Promise((r) => setTimeout(r, Math.random() * 5)), snap = (p) => ({ val: () => rd(p) });
const fake = { apps: [1], app: () => ({ auth: () => ({ verifyIdToken: async (t) => { if (!/^u\d$/.test(t)) throw 1; return { uid: t }; } }), database: () => ({ ref: (p) => ({ get: async () => { await tick(); return snap(p); }, set: async (v) => { await tick(); wr(p, v); }, transaction: async (f) => { f(null); await tick(); const v = f(rd(p)); if (v !== undefined) wr(p, v); return { committed: v !== undefined, snapshot: snap(p) }; } }) }) }) };
const load = Module._load; Module._load = (n, ...a) => (n === 'firebase-admin' ? fake : load(n, ...a));
const api = createRequire(import.meta.url)('../../api/name.js');
const call = (u, body, tag, login) => new Promise((ok) => { let c = 200; const res = { setHeader() {}, status: (x) => { c = x; return res; }, json: (j) => ok({ c, ...j }), end: () => ok({ c }) }; api({ method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + u }, query: { tag, login }, body }, res); });
assert.equal((await call('x', { tag: 'abc' })).c, 401); assert.equal((await call('u3', { tag: 'abc' })).c, 403);
for (let i = 0; i < 40; i++) { DB.tags = {}; delete DB.users.u1.tag; delete DB.users.u2.tag; const r = await Promise.all([call('u1', { tag: 'gozel' }), call('u2', { tag: '@Gozel' })]); assert.deepEqual(r.map((x) => x.c).sort(), [200, 409]); }
DB.tags = {}; delete DB.users.u1.tag; delete DB.users.u2.tag;
assert.equal((await call('u1', { tag: 'Akosh' })).tag, 'akosh'); assert.equal((await call('u2', { tag: 'AKOSH' })).c, 409); assert.equal((await call('u2', null, 'akosh')).free, false);
assert.equal((await call('u1', { tag: 'ako_1' })).tag, 'ako_1'); assert.deepEqual(DB.tags, { ako_1: 'u1' }); // köhnəsi boşaldı
assert.equal((await call('u1', { tag: 'deneme' })).c, 409); // başqasının giriş nicki
for (const t of ['ab', '1abc', 'a b c', 'əli', 'a/b/c', 'admin1']) assert.equal((await call('u2', { tag: t })).c, 400, t);
assert.equal((await call('u1', { tag: '' })).tag, null); assert.deepEqual(DB.tags, {});
assert.equal((await call('u1', { name: '  Anar  \u202e Q ' })).name, 'Anar Q'); assert.equal(DB.users.u1.name, 'Anar Q'); assert.equal(DB.users.u1.nick, 'Akosh');
for (const n of ['a', 'x'.repeat(21), '!!!', 'Admin']) assert.equal((await call('u1', { name: n })).c, 400, n); assert.equal((await call('u1', { name: '' })).name, 'Akosh'); assert.equal(DB.users.u1.name, undefined);
DB.tags = { ako_1: 'u1' }; assert.equal((await call('x', null, undefined, 'Ako_1')).nick, 'Akosh'); assert.equal((await call('x', null, undefined, 'yoxdur')).nick, null); assert.equal((await call('x', null, 'ako_1')).c, 401);
console.log('name.js ok');
