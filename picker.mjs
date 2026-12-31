// Mahnı seçimi: YouTube axtarışı, janrlar, sevimlilər.
import { S, sheet, $, $$, esc, thumb, isVid, ytSearch, ytId, errText, ic, at, set, serverTimestamp, fail, emit, on } from './core.mjs';

export const GENRES = [['Populyar', 'Azərbaycan hit mahnılar'], ['Meyxana', 'meyxana'], ['Türkcə', 'türkçe pop hit'], ['Muğam', 'muğam azərbaycan'], ['Rep', 'azəri rap'], ['Köhnələr', 'retro azərbaycan mahnıları'], ['Rusca', 'русские хиты'], ['Sakit', 'lofi chill mix']];
export function openPicker({ title = 'Nə dinləyirik?', q = '', nowBtn = false, recent = [], onPick }) {
  const s = sheet(`<h2>${esc(title)}</h2><form class="find" role="search">${ic('search')}<input name="q" type="search" value="${esc(q)}" placeholder="Mahnı, müğənni və ya YouTube linki" autocomplete="off" enterkeyhint="search" aria-label="Mahnı axtar"></form>
    <div class="chips">${GENRES.map(([l, g]) => `<button data-g="${esc(g)}">${l}</button>`).join('')}<button data-g="#fav">Sevimlilərim</button>${recent?.length ? '<button data-g="#rec">Son oxunanlar</button>' : ''}</div><div class="rows" id="pkr"></div>`, { cls: 'tall', label: title });
  const f = $('form', s.el), out = $('#pkr', s.el); let list = [], seq = 0, tab = '', done = false;
  const show = () => { out.innerHTML = list.map((v, i) => `<div class="row"><button class="rowb" data-i="${i}"><img class="th" src="${thumb(v.vid)}" alt="" loading="lazy"><div><b class="t2">${esc(v.title)}</b><small>${esc(v.ch)}</small></div></button><button class="ib ${S.favs?.[v.vid] ? 'on heart' : ''}" data-f="${i}" aria-label="Sevimli">${ic('heart')}</button>${nowBtn ? `<button class="ib" data-p="${i}" aria-label="İndi oxut">${ic('play')}</button>` : ''}</div>`).join('') || `<p class="empty">${tab === '#fav' ? 'Bəyəndiyin mahnılarda ürəyə bas, burada yığılacaq.' : 'Heç nə tapılmadı. Başqa sözlə axtar.'}</p>`; };
  async function run(text) {
    const n = ++seq; $$('.chips button', s.el).forEach((b) => b.classList.toggle('on', b.dataset.g === text)); tab = text;
    if (text === '#fav') { list = Object.entries(S.favs || {}).filter(([v]) => isVid(v)).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0)).map(([vid, x]) => ({ vid, title: x.title || '', ch: '' })); return show(); }
    if (text === '#rec') { list = recent.filter((x) => isVid(x.v)).map((x) => ({ vid: x.v, title: x.t, ch: '' })); return show(); }
    out.innerHTML = '<div class="skel"></div>'.repeat(5);
    try { const r = await ytSearch(text); if (n !== seq) return; list = (r || []).filter((v) => isVid(v.vid)); show(); }
    catch (e) { if (n === seq) out.innerHTML = `<p class="empty">${esc(errText(e))}</p>`; }
  }
  f.onsubmit = (e) => { e.preventDefault(); const t = f.q.value.trim(); if (t) { f.q.blur(); run(t); } };
  f.q.oninput = () => { if (ytId(f.q.value)) run(f.q.value.trim()); };
  s.body.addEventListener('click', (e) => {
    const g = e.target.closest('[data-g]'), b = e.target.closest('[data-i]'), p = e.target.closest('[data-p]'), h = e.target.closest('[data-f]');
    if (g) { f.q.value = ''; return run(g.dataset.g); }
    if (h) { const v = list[h.dataset.f]; return set(at(`favs/${S.uid}/${v.vid}`), S.favs?.[v.vid] ? null : { title: v.title.slice(0, 140), ts: serverTimestamp() }).catch(fail); }
    const v = b ? list[b.dataset.i] : p ? list[p.dataset.p] : null; if (!v || done) return;
    if (!nowBtn) { done = true; setTimeout(() => { done = false; }, 1500); }
    onPick(v, !!p);
  });
  s.sub(on('favs', () => { if (tab !== '#fav') $$('[data-f]', out).forEach((b) => b.classList.toggle('on', !!S.favs?.[list[b.dataset.f]?.vid])); }));
  run(q || GENRES[0][1]);
  return s;
}
