// Daimi otaqlar. Mahnı siyahısı settings/radio/{id} altındadır (yalnız admin yazır).
// Hansı mahnının oxunduğu server saatından hesablanır: baza yazılmır, hamı eyni yeri eşidir, otaq boş olanda da davam edir.
import { S, at, get, update, now, isVid, ytSearch, toast, errText } from './core.mjs';
import { YOUTUBE_API_KEY } from './config.js';

export const STATIONS = {
  daimi_mugam: { n: 'Muğam', d: 'Xanəndələr və muğam ifaları', i: 'mic', max: 1200, q: ['muğam azərbaycan', 'Alim Qasımov muğam', 'xanəndə muğam segah'] },
  daimi_turk: { n: 'Türk popu', d: 'Türkiyənin sevilən mahnıları', i: 'spark', max: 420, q: ['türkçe pop hit', 'türkçe pop 2026', 'en sevilen türkçe pop şarkılar klip'] },
  daimi_gece: { n: 'Gecə söhbəti', d: 'Sakit mahnılar, rahat söhbət', i: 'chat', max: 420, q: ['sakit azərbaycan mahnıları', 'slow türkçe şarkı', 'acoustic chill song'] },
  daimi_az: { n: 'Azərbaycan hitləri', d: 'İndi ən çox dinlənənlər', i: 'play', max: 420, q: ['Azərbaycan hit mahnılar', 'azeri mahni 2026 yeni', 'azərbaycan pop klip'] },
  daimi_retro: { n: 'Köhnə mahnılar', d: 'Unudulmayan retro mahnılar', i: 'clock', max: 480, q: ['retro azərbaycan mahnıları', 'Rəşid Behbudov mahnı', '90-lar azərbaycan mahnıları'] },
};
export const isStation = (id) => Object.hasOwn(STATIONS, id);
const OWNER = 'cayxana', FRESH = 14 * 864e5;

const memo = {};
const songs = (id) => { const raw = S.settings.radio?.[id]?.list; if (!memo[id] || memo[id].raw !== raw) memo[id] = { raw, list: Object.entries(raw || {}).map(([k, x]) => ({ ...x, k })).filter((x) => isVid(x.v) && x.d > 0) }; return memo[id].list; };
function order(id, cycle) { // hər dövrədə sıra başqa cür qarışır, amma hamıda eyni
  const l = songs(id), m = memo[id]; if (m.cycle === cycle) return m.order;
  let h = (cycle * 2654435761) >>> 0; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  m.cycle = cycle; return (m.order = a);
}
function where(id, t) { const l = songs(id), T = l.reduce((a, x) => a + x.d, 0); if (!T) return null; const cycle = Math.floor(t / 1000 / T), o = order(id, cycle); let at0 = cycle * T, i = 0; while (i < o.length - 1 && at0 + o[i].d <= t / 1000) at0 += o[i++].d; return { o, i, cycle, start: at0 * 1000 }; }
export function stationNow(id, t = now()) {
  const w = where(id, t); if (!w) return null; const x = w.o[w.i];
  return { vid: x.v, title: x.t || 'Mahnı', ch: x.c || '', by: STATIONS[id].n, byUid: null, startAt: w.start, dur: x.d, paused: false };
}
export function stationNext(id, n = 10) { const w = where(id, now()); return w ? [...w.o.slice(w.i + 1), ...order(id, w.cycle + 1)].slice(0, n) : []; }
export const withStation = (id, r) => { if (r && isStation(id)) { r.now = stationNow(id); r.queue = null; r.name = STATIONS[id].n; r.cfg = { acc: 'all', picked: true, ctl: 'owner', add: 'owner', auto: false }; } return r; };
export const dropSong = (id, k) => update(at('settings/radio/' + id), { ['list/' + k]: null, ['ban/' + k]: true }); // təzələnəndə bir də qayıtmasın

/* ---------- admin: otaqları yaratmaq və siyahını təzələmək ---------- */
const secs = (s) => { const m = /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(s || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
const inAz = (r) => !r || (r.allowed ? r.allowed.includes('AZ') : !r.blocked?.includes('AZ'));
async function build(id) {
  const c = STATIONS[id], found = new Map(), ban = S.settings.radio?.[id]?.ban || {}; let err = null;
  for (const q of c.q) try { for (const v of await ytSearch(q)) if (isVid(v.vid)) found.set(v.vid, v); } catch (e) { err = e; }
  const ids = [...found.keys()], ok = [], names = new Set(), key = S.settings.ytKey || YOUTUBE_API_KEY;
  for (let i = 0; i < ids.length; i += 50) {
    const j = await (await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status&id=${ids.slice(i, i + 50).join(',')}&key=${key}`)).json(); if (j.error) throw j.error.message || 'YouTube cavab vermədi';
    for (const x of j.items || []) {
      const v = found.get(x.id), d = secs(x.contentDetails?.duration), name = v?.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 45);
      if (!v || ban[x.id] || d < 90 || d > c.max || x.status?.embeddable === false || x.contentDetails?.contentRating?.ytRating || !inAz(x.contentDetails?.regionRestriction) || names.has(name)) continue;
      names.add(name); ok.push({ v: v.vid, t: v.title.slice(0, 120), c: (v.ch || '').slice(0, 60), d });
    }
  }
  if (ok.length < 5) throw err || 'Uyğun mahnı tapılmadı';
  await update(at('settings/radio/' + id), { ts: now(), list: Object.fromEntries(ok.slice(0, 40).map((x) => [x.v, x])) });
}
let busy = false;
export async function ensureStations(force = false) {
  if (!S.admin || busy) return; busy = true; let bad = null, made = 0;
  try {
    for (const id of Object.keys(STATIONS)) {
      const has = (await get(at(`rooms/${id}/owner`))).exists();
      if (!has) await update(at('rooms/' + id), { v: 3, radio: true, name: STATIONS[id].n, owner: OWNER, ownerNick: 'Çayxana', created: now(), cfg: { acc: 'all', picked: true, ctl: 'owner', add: 'owner', auto: false } });
      const cur = (await get(at('settings/radio/' + id))).val(); if (!force && cur?.list && now() - (cur.ts || 0) < FRESH) continue;
      try { await build(id); made++; } catch (e) { bad = e; }
    }
  } catch (e) { bad = e; } finally { busy = false; }
  if (bad) toast('Daimi otaqların mahnıları: ' + errText(bad)); else if (made) toast('Daimi otaqlar hazırdır');
  return !bad;
}
