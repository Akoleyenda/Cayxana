// Otağın içindəki domino ("Telefon"): məntiq, masa, daşlar, səslər və bot.
import { S, at, set, update, remove, onValue, onDisconnect, runTransaction, serverTimestamp, increment, $, $$, esc, av, ic, toast, fail, ask, prefs, setPref, sheet } from './core.mjs';
import { layout } from './dboard.mjs';

const gid = () => Math.random().toString(36).slice(2, 10);
let sfxCtx = null;

/* ---------- məntiq ---------- */
const r5 = (x) => Math.round(x / 5) * 5;
const toArr = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.keys(x).sort((a, b) => a - b).map((k) => x[k]) : []);
const tiles = (x) => toArr(x).map((t) => toArr(t));
function dNorm(st) {
  st.line = tiles(st.line); st.up = tiles(st.up); st.down = tiles(st.down); st.bazar = tiles(st.bazar);
  const h = st.hands || {}; st.hands = {}; for (let i = 0; i < st.size; i++) st.hands[i] = tiles(h[i]);
  st.score = [st.score?.[0] || 0, st.score?.[1] || 0];
  // telefon: sağına və soluna ilk daş qoyulan qoşa
  const n = st.line.length, mid = (i) => i > 0 && i < n - 1 && st.line[i][0] === st.line[i][1];
  if (!mid(st.sp ?? -1)) st.sp = st.line.findIndex((t, i) => mid(i));
  return st;
}
function dDeal(size, target, score, starter, round) {
  const d = []; for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) d.push([a, b]);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  const hands = {}; for (let i = 0; i < size; i++) hands[i] = d.splice(0, 7);
  if (starter == null) {
    starter = 0; let best = 99;
    for (let i = 0; i < size; i++) for (const t of hands[i]) if (t[0] === t[1]) { const k = t[0] === 0 ? 7 : t[0]; if (k < best) { best = k; starter = i; } }
  }
  return { g: 'domino', id: gid(), size, target, phase: 'play', hands, bazar: size === 2 ? d : [], line: [], sp: -1, up: [], down: [], turn: starter, passes: 0, score: score || [0, 0], round: round || 1, msg: 'Yeni raund başladı' };
}
function dEnds(st) {
  const L = st.line, n = L.length;
  if (!n) return [{ e: 'C' }];
  const out = [{ e: 'L', v: L[0][0] }, { e: 'R', v: L[n - 1][1] }];
  if (st.sp >= 0) {
    const sv = L[st.sp][0];
    out.push({ e: 'U', v: st.up.length ? st.up[st.up.length - 1][1] : sv }, { e: 'D', v: st.down.length ? st.down[st.down.length - 1][1] : sv });
  }
  return out;
}
const dFits = (t, e) => e.e === 'C' || t[0] === e.v || t[1] === e.v;
const dCanAny = (st, hand) => hand.some((t) => dEnds(st).some((e) => dFits(t, e)));
function dPlace(st, t, e) {
  const isD = (x) => x[0] === x[1]; st.le = e.e; // sonuncu daş hansı uca qoyulub
  if (e.e === 'C') { st.line = [[t[0], t[1]]]; st.sp = -1; st.o = 0; return; }
  const o = t[0] === e.v ? t[1] : t[0];
  if (e.e === 'L') { st.line.unshift([o, e.v]); st.o = (st.o || 0) + 1; if (st.sp >= 0) st.sp++; else if (st.line.length > 2 && isD(st.line[1])) st.sp = 1; }
  else if (e.e === 'R') { st.line.push([e.v, o]); const k = st.line.length - 2; if (st.sp < 0 && k > 0 && isD(st.line[k])) st.sp = k; }
  else if (e.e === 'U') st.up.push([e.v, o]);
  else st.down.push([e.v, o]);
}
function dSum(st) {
  const L = st.line, n = L.length; if (!n) return 0;
  if (n === 1) return L[0][0] + L[0][1];
  const v = (t, k) => (t[0] === t[1] ? 2 * t[k] : t[k]);
  let s = v(L[0], 0) + v(L[n - 1], 1);
  if (st.up.length) s += v(st.up[st.up.length - 1], 1);
  if (st.down.length) s += v(st.down[st.down.length - 1], 1);
  return s;
}
function dEndRound(st, outSeat) {
  const pip = (i) => st.hands[i].reduce((a, t) => a + t[0] + t[1], 0);
  const tp = [0, 0]; for (let i = 0; i < st.size; i++) tp[i % 2] += pip(i);
  let w = -1, pts = 0;
  if (outSeat != null) { w = outSeat % 2; pts = r5(tp[1 - w]); st.next = outSeat; }
  else if (tp[0] !== tp[1]) {
    w = tp[0] < tp[1] ? 0 : 1; pts = r5(tp[1 - w]);
    let b = null; for (let i = 0; i < st.size; i++) if (i % 2 === w && (b === null || pip(i) < pip(b))) b = i; st.next = b;
  } else st.next = (st.turn + 1) % st.size;
  if (w >= 0) st.score[w] += pts;
  st.rw = { w, pts, blocked: outSeat == null };
  st.phase = w >= 0 && st.score[w] >= st.target ? 'over' : 'roundEnd';
  if (st.phase === 'over') st.winner = w;
}

/* ---------- daş ---------- */
const PIPS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dHalf = (n) => `<svg viewBox="0 0 30 30" aria-hidden="true">${PIPS[n].map((k) => `<circle cx="${7 + (k % 3) * 8}" cy="${7 + Math.floor(k / 3) * 8}" r="3.1"/>`).join('')}</svg>`;
const dTile = (t, vert, cls = '', attrs = '') => `<span class="dt ${vert ? 'v' : ''} ${cls}" ${attrs} aria-label="${t[0]}|${t[1]}"><i>${dHalf(t[0])}</i><i>${dHalf(t[1])}</i></span>`;
const CXDECOR = `<div class="ddecor" aria-hidden="true"><div class="dband"></div>
  <div class="dmed"><span class="dmline"></span><b>Çayxana</b><span class="dmline"></span></div>
  ${['tl', 'tr', 'bl', 'br'].map((c) => `<svg class="dbuta ${c}" viewBox="0 0 100 100"><path d="M46 8c26 2 40 30 30 54-9 22-38 32-56 20C6 73 6 52 20 46c11-5 23 3 20 14-2 7-11 9-15 4" fill="none" stroke="#e3c27a" stroke-width="3" stroke-linecap="round"/><path d="M44 20c16 3 25 22 18 38-6 14-24 20-35 12" fill="none" stroke="#c9384a" stroke-width="2.4" stroke-linecap="round"/><circle cx="46" cy="40" r="4" fill="#e3c27a"/><circle cx="36" cy="54" r="2.6" fill="#e3c27a"/><circle cx="56" cy="30" r="2.6" fill="#e3c27a"/></svg>`).join('')}
</div>`;

/* ---------- səslər ---------- */
function sfxAc() {
  if (!prefs.sfx) return null;
  try { sfxCtx = sfxCtx || new (window.AudioContext || window.webkitAudioContext)(); if (sfxCtx.state === 'suspended') sfxCtx.resume(); } catch (e) { return null; }
  return sfxCtx;
}
document.addEventListener('pointerdown', () => { if (sfxCtx?.state === 'suspended') sfxCtx.resume(); }, { passive: true });
function sfxNoise(ac, t, dur, freq, q, gain, type = 'bandpass') {
  const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = ac.createBufferSource(); s.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.value = gain;
  s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t);
}
function sfxThump(ac, t, freq, dur, gain) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.45, t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
const SFX = {
  // taxta üstündə daş qoyma: qısa "tıq"
  piece() { const ac = sfxAc(); if (!ac) return; const t = ac.currentTime; sfxNoise(ac, t, 0.06, 1800, 2.5, 0.9); sfxThump(ac, t, 180, 0.09, 0.5); },
  // domino daşını masaya "şaq" vurmaq
  slam() { const ac = sfxAc(); if (!ac) return; const t = ac.currentTime; sfxThump(ac, t, 120, 0.18, 1); sfxNoise(ac, t, 0.12, 900, 1.2, 1.1); sfxNoise(ac, t + 0.005, 0.05, 3200, 3, 0.6); },
  // domino qarışdırma: çoxlu yumşaq sürtünmə və toqquşma
  shuffle() {
    const ac = sfxAc(); if (!ac) return; const t0 = ac.currentTime;
    for (let i = 0; i < 26; i++) { const t = t0 + i * 0.055 + Math.random() * 0.04; sfxNoise(ac, t, 0.05, 1400 + Math.random() * 2000, 3, 0.25 + Math.random() * 0.3); }
    sfxNoise(ac, t0, 1.5, 600, 0.7, 0.12, 'lowpass');
  },
  card() { const ac = sfxAc(); if (!ac) return; const t = ac.currentTime; sfxNoise(ac, t, 0.09, 4200, 0.8, 0.5, 'highpass'); },
  pop() { const ac = sfxAc(); if (!ac) return; const t = ac.currentTime; sfxThump(ac, t, 660, 0.12, 0.25); },
};
/* ---------- otaqdakı masa ---------- */
const seatsOf = (T) => Array.from({ length: T?.size || 0 }, (_, i) => T.seats?.[i] || null);
const cnt = (s) => toArr(s.line).length + toArr(s.up).length + toArr(s.down).length;

export function mountDomino(rid, root, { onState = () => {}, say = () => {} } = {}) {
  const tid = 'rm_' + rid, path = 'tables/' + tid;
  let T = null, sel = null, busy = false, botT = null, dcSeat = null, dcRun = null, won = null, dead = false, form = { size: 2, target: 165 };
  let cur = null, lay = null, cap = { id: null, u: 99 }, pop = false, drag = null, noTap = 0, footH = 0;
  const mySeat = () => seatsOf(T).findIndex((s) => s && s.uid === S.uid);
  const running = () => !!T?.st && T.st.phase !== 'over';
  const name = (i) => { const s = seatsOf(T)[i]; return s ? (s.bot ? 'Bot' : s.nick) : '—'; };
  const team = (w) => (T.size === 4 ? `${name(w)} və ${name(w + 2)}` : name(w));

  /* bağlantı qırılsa, yerimə bot keçsin ki, oyun dayanmasın */
  function guard() {
    const my = mySeat(), run = running();
    if (my === dcSeat && run === dcRun) return;
    if (dcSeat !== null && dcSeat >= 0 && dcSeat !== my) onDisconnect(at(`${path}/seats/${dcSeat}`)).cancel().catch(() => {});
    dcSeat = my; dcRun = run; if (my < 0) return;
    const d = onDisconnect(at(`${path}/seats/${my}`));
    (run ? d.set(botSeat(my)) : d.remove()).catch(() => {});
  }
  const botSeat = (i, was = S.uid) => ({ uid: 'bot' + i, nick: 'Bot', bot: true, ...(was ? { was } : {}) });

  function seatHtml(i, pos) {
    const s = seatsOf(T)[i], st = T.st, run = running(), my = mySeat(), turn = run && st.phase === 'play' && st.turn === i;
    const n = st?.hands ? toArr(st.hands[i]).length : 0;
    const back = !run && my < 0 ? '' : s?.bot && s.was === S.uid ? `<button class="mini-btn" data-d="back" data-i="${i}">Yerimə qayıt</button>` : '';
    return `<div class="dseat ${pos} ${turn ? 'turn' : ''}">${s ? (s.bot ? `<span class="av bot">${ic('dice')}</span>` : av(s)) : `<span class="av empty">${ic('user')}</span>`}
      <div><b>${s ? esc(s.bot ? 'Bot' : s.nick) : 'Boş yer'}</b>${run ? `<span class="tiles">${'<i></i>'.repeat(Math.min(n, 14))}</span>` : ''}
      ${!s && !run ? (my < 0 ? `<button class="mini-btn" data-d="sit" data-i="${i}">Otur</button>` : `<button class="mini-btn soft" data-d="bot" data-i="${i}">Bot qoy</button>`) : ''}
      ${s?.bot && !run && my >= 0 ? `<button class="mini-btn soft" data-d="unbot" data-i="${i}">Botu çıxar</button>` : ''}${back}</div></div>`;
  }

  function draw() {
    if (dead) return;
    onState({ open: !!T, running: running(), myTurn: running() && T.st.phase === 'play' && T.st.turn === mySeat() });
    if (!T) {
      const c = (k, v, l) => `<button class="seg-b ${form[k] === v ? 'on' : ''}" data-d="opt" data-k="${k}" data-v="${v}" aria-pressed="${form[k] === v}">${l}</button>`;
      root.innerHTML = `<div class="dnew"><div class="dfan">${[[6, 6], [5, 5], [3, 5], [1, 1]].map((t, i) => `<span style="--i:${i - 1.5}">${dTile(t, true, 'big')}</span>`).join('')}</div>
        <h2>Domino masası</h2><p>Otaqdakılar qoşulub oynaya bilər, musiqi və söhbət davam edir.</p>
        <div class="opt"><span>Oyunçu</span><div class="seg">${c('size', 2, '2 nəfər')}${c('size', 4, '2-yə 2')}</div></div>
        <div class="opt"><span>Hesab</span><div class="seg">${c('target', 101, '101')}${c('target', 165, '165')}${c('target', 365, '365')}</div></div>
        <button class="btn wide" data-d="open">Masanı aç</button></div>`;
      return;
    }
    const st = T.st ? dNorm(JSON.parse(JSON.stringify(T.st))) : null, my = mySeat(), run = running(), N = T.size;
    const base = my >= 0 ? my : 0, order = N === 2 ? [1] : [1, 2, 3], POS = N === 2 ? ['top'] : ['left', 'top', 'right'];
    const opp = order.map((k, i) => seatHtml((base + k) % N, POS[i])).join('') + (my < 0 ? seatHtml(0, 'mine') : '');
    const sc = st?.score || [0, 0], W = my >= 0 ? my % 2 : 0;
    const duo = N === 2 && run && my >= 0, op = (my + 1) % 2, mt = (w) => run && st.phase === 'play' && my >= 0 && st.turn % 2 === w ? 'turn' : '';
    const oppCell = duo ? `${seatsOf(T)[op]?.bot ? `<span class="av xs bot">${ic('dice')}</span>` : av(seatsOf(T)[op], 'xs')}<span>${esc(name(op))}<i>${st.hands[op].length} daş</i></span>` : `<span>${my >= 0 ? (N === 4 ? 'Onlar' : esc(name(op))) : esc(team(1))}</span>`;
    const score = `<div class="dscore"><div class="${mt(W)}"><b>${sc[W]}</b><span>${my >= 0 ? (N === 4 ? 'Biz' : 'Sən') : esc(team(0))}</span></div><em>${st ? `Raund ${st.round} · ${T.target}` : 'Hesab'}<i>${st ? `Uclar <u>${dSum(st)}</u>${N === 2 ? ` · Bazar ${st.bazar.length}` : ''}` : T.target + ' xala qədər'}</i></em><div class="${mt(1 - W)}"><b>${sc[1 - W]}</b>${oppCell}</div></div>`;
    const board = `<div class="dfelt">${CXDECOR}<div class="dlay"></div>${st?.line.length ? '' : `<span class="dempty">${st ? (st.turn === my ? 'İlk daşı bura qoy' : 'İlk daşı ' + esc(name(st.turn)) + ' qoyur') : 'Oyunçular yığışanda oyun başlayır'}</span>`}</div>`;
    let foot = '';
    if (st && st.phase !== 'play') {
      const r = st.rw || {}, iw = my >= 0 && r.w === my % 2;
      const rest = Array.from({ length: N }, (_, i) => i).filter((i) => st.hands[i].length).map((i) => `<div><small>${i === my ? 'Səndə qaldı' : esc(name(i)) + ' – qalan'}</small><span>${st.hands[i].slice(0, 10).map((t) => dTile(t, true)).join('')}</span></div>`).join('');
      foot = `<div class="drest">${rest}</div><div class="dend ${iw ? 'win' : ''}"><b>${st.phase === 'over' ? (iw ? 'Qalib gəldin!' : esc(team(r.w)) + ' qalib gəldi') : r.w < 0 ? 'Balıq! Heç-heçə' : (r.blocked ? 'Balıq! ' : '') + esc(team(r.w)) + (r.pts ? `: +${r.pts} xal` : ' raundu uddu')}</b>
        ${my >= 0 ? `<button class="btn" data-d="${st.phase === 'over' ? 'start' : 'next'}">${st.phase === 'over' ? 'Yenidən oyna' : 'Növbəti raund'}</button>` : ''}</div>`;
      if (st.phase === 'over' && iw && won !== st.id) { const was = won; won = st.id; if (was !== undefined && !seatsOf(T).some((s) => s?.bot)) update(at('users/' + S.uid), { lastWin: serverTimestamp(), wins: increment(1) }).catch(() => {}); }
    } else if (st && my >= 0) {
      const hand = st.hands[my], mine = st.turn === my, ends = dEnds(st), can = dCanAny(st, hand);
      if (sel !== null && (!hand[sel] || !mine)) sel = null;
      const act1 = mine && !can ? `<button class="btn sm" data-d="${N === 2 && st.bazar.length ? 'draw' : 'pass'}">${N === 2 && st.bazar.length ? 'Bazardan götür' : 'Keç'}</button>` : `<span>${sel !== null ? 'Parlayan yerə toxun' : esc(st.msg || '')}</span>`;
      foot = `<div class="dturn ${mine ? 'me' : ''}"><b>${mine ? (can ? 'Sənin növbəndir' : 'Uyğun daşın yoxdur') : esc(name(st.turn)) + ' oynayır'}</b>${act1}<button class="ib" data-d="menu" aria-label="Masa ayarları">${ic('more')}</button></div>
        <div class="dhand" style="--n:${hand.length}">${hand.map((t, i) => { const ok = mine && ends.some((e) => dFits(t, e)); return dTile(t, true, `big ${ok ? 'ok' : mine ? 'dim' : ''} ${sel === i ? 'sel' : ''}`, `data-d="tile" data-i="${i}" role="button" tabindex="0"`); }).join('')}</div>`;
    } else if (st) foot = `<div class="dturn">Tamaşaçısan · ${esc(name(st.turn))} oynayır<span>${esc(st.msg || '')}</span></div>`;
    else foot = my >= 0 && seatsOf(T).every(Boolean) ? '<button class="btn wide" data-d="start">Oyuna başla</button>' : `<div class="dturn">${my >= 0 ? 'Yoldaş gözlənilir. İstəsən, boş yerə bot qoy.' : 'Boş yerə otur və qoşul'}</div>`;
    const humans = seatsOf(T).filter((s) => s && !s.bot).length;
    root.innerHTML = `<div class="dtable n${N} ${run && my >= 0 ? 'run' : ''}">${score}<div class="dopp">${opp}</div>${board}<div class="dfoot">${foot}</div>
      ${st && my >= 0 ? '' : `<div class="dtools">${my >= 0 ? '<button data-d="leave">Masadan qalx</button>' : ''}<button data-d="sfx">${prefs.sfx ? 'Səs açıq' : 'Səs bağlı'}</button>${!humans || T.owner === S.uid || S.admin || (my >= 0 && !run) ? '<button data-d="close">Masanı yığ</button>' : ''}</div>`}</div>`;
    const ft = $('.dfoot', root); if (st?.phase === 'play' && my >= 0) footH = ft.offsetHeight; else if (st) ft.style.minHeight = footH + 'px'; // raund bitəndə masa yerindən oynamasın
    endDrag(); cur = st; paint(); const f = $('.dfelt', root); ro.disconnect(); ro.observe(root); ro.observe(f);
  }
  /* ---- masanın çəkilməsi: daşlar və qoyula bilən yerlər ---- */
  const pos = (r) => `left:${r.x.toFixed(1)}px;top:${r.y.toFixed(1)}px;--u:${(Math.min(r.w, r.h) === r.w && r.h > r.w ? r.w : r.h).toFixed(2)}px`;
  function paint() {
    const f = $('.dfelt', root), g = $('.dlay', root); if (!g || !f.clientWidth) return;
    if (!cur) { g.innerHTML = ''; lay = null; return; }
    if (cap.id !== cur.id) cap = { id: cur.id, u: 99 };
    lay = layout(cur, g.clientWidth, g.clientHeight, cap.u); cap.u = lay.u; // raund boyu daşlar ancaq lazım olanda kiçilir
    g.innerHTML = lay.tiles.map((r) => `<div class="dpos ${pop && isLast(r) ? 'pop' : ''}" style="${pos(r)}">${dTile(r.t, r.h > r.w, `${r.cls} ${isLast(r) ? 'last' : ''}`)}</div>`).join('');
    pop = false; if (sel !== null && cur.hands[mySeat()]?.[sel]) slots(cur.hands[mySeat()][sel]);
  }
  const isLast = (r) => (cur.line.length + cur.up.length + cur.down.length === 1 ? r.e === 'C' : r.last && r.e === cur.le);
  const fitsOf = (t) => dEnds(cur).filter((e) => dFits(t, e));
  function slots(t) {
    const g = $('.dlay', root); $$('.dslot', g).forEach((e) => e.remove()); $('.dfelt', root).classList.toggle('pick', !!t); if (!t || !lay) return [];
    return fitsOf(t).map((e) => { const r = lay.slot(e, t); if (!r) return null; const el = document.createElement('button'); el.className = 'dslot'; el.dataset.d = 'end'; el.dataset.e = e.e; el.setAttribute('aria-label', 'Bura qoy'); el.style.cssText = pos(r) + `;width:${r.w.toFixed(1)}px;height:${r.h.toFixed(1)}px`; el.innerHTML = dTile(r.t, r.h > r.w); g.append(el); return { el, e, r }; }).filter(Boolean);
  }
  const fit = () => paint();
  const ro = new ResizeObserver(() => fit()); ro.observe(root);

  async function act(kind, i, end, seat = mySeat(), nick = S.me.nick) {
    if (seat < 0) return;
    try {
      await runTransaction(at(path + '/st'), (cur) => {
        if (!cur) return cur;
        const st = dNorm(cur); if (st.phase !== 'play' || st.turn !== seat) return;
        const hand = st.hands[seat];
        if (kind === 'play') {
          const t = hand[i]; if (!t) return;
          const e = dEnds(st).find((x) => x.e === end && dFits(t, x)); if (!e) return;
          dPlace(st, t, e); hand.splice(i, 1); st.passes = 0;
          const s = dSum(st); st.msg = `${nick}: ${t[0]}|${t[1]}`;
          if (s > 0 && s % 5 === 0) { st.score[seat % 2] += s; st.msg += ` · +${s} xal`; if (st.score[seat % 2] >= st.target) { st.rw = { w: seat % 2, pts: s }; st.phase = 'over'; st.winner = seat % 2; return st; } }
          if (!hand.length) dEndRound(st, seat); else st.turn = (seat + 1) % st.size;
        } else if (kind === 'draw') {
          if (st.size !== 2 || !st.bazar.length || dCanAny(st, hand)) return;
          hand.push(st.bazar.shift()); st.msg = `${nick} bazardan götürdü`;
        } else if (kind === 'pass') {
          if (dCanAny(st, hand) || (st.size === 2 && st.bazar.length)) return;
          st.passes = (st.passes || 0) + 1; st.msg = `${nick} keçdi`;
          if (st.passes >= st.size) dEndRound(st, null); else st.turn = (seat + 1) % st.size;
        } else return;
        return st;
      });
    } catch (e) { fail(e); }
    if (seat === mySeat()) sel = null;
  }
  function bot() {
    clearTimeout(botT);
    if (dead || !running()) return;
    const seats = seatsOf(T); if (seats.findIndex((x) => x && !x.bot) !== mySeat() || mySeat() < 0) return; // botu ilk canlı oyunçunun telefonu oynadır
    const st = dNorm(JSON.parse(JSON.stringify(T.st))); if (st.phase !== 'play' || !seats[st.turn]?.bot) return;
    botT = setTimeout(() => {
      const b = st.turn, hand = st.hands[b]; let best = null;
      hand.forEach((t, i) => dEnds(st).forEach((e) => {
        if (!dFits(t, e)) return;
        const c = dNorm(JSON.parse(JSON.stringify(st))); dPlace(c, t, e); const m = dSum(c);
        const v = (m > 0 && m % 5 === 0 ? m * 10 : 0) + (t[0] === t[1] ? 8 : 0) + t[0] + t[1] + Math.random() * 3;
        if (!best || v > best.v) best = { v, i, e: e.e };
      }));
      if (best) act('play', best.i, best.e, b, 'Bot'); else act(st.size === 2 && st.bazar.length ? 'draw' : 'pass', null, null, b, 'Bot');
    }, 900 + Math.random() * 900);
  }
  function shuffleAnim() {
    const f = $('.dfelt', root); if (!f) return; const el = document.createElement('div'); el.className = 'dshuf';
    el.innerHTML = Array.from({ length: 14 }, (_, i) => `<i style="--x:${(Math.random() * 120 - 60).toFixed(0)}px;--y:${(Math.random() * 70 - 35).toFixed(0)}px;--r:${(Math.random() * 360).toFixed(0)}deg;--d:${(i * 0.04).toFixed(2)}s"></i>`).join('');
    f.append(el); setTimeout(() => el.remove(), 1700);
  }

  const H = {
    opt: (d) => { form[d.k] = +d.v; draw(); },
    open: () => set(at(path), { type: 'domino', room: rid, size: form.size, target: form.target, owner: S.uid, ownerNick: S.me.nick, created: serverTimestamp(), seats: { 0: { uid: S.uid, nick: S.me.nick, ph: S.me.photoId || null } } }).then(() => say('domino masası açdı')),
    sit: async (d) => { const r = await runTransaction(at(`${path}/seats/${d.i}`), (c) => (c ? undefined : { uid: S.uid, nick: S.me.nick, ph: S.me.photoId || null })); if (!r.committed) toast('Bu yer artıq tutulub'); },
    back: (d) => runTransaction(at(`${path}/seats/${d.i}`), (c) => (c?.bot && c.was === S.uid ? { uid: S.uid, nick: S.me.nick, ph: S.me.photoId || null } : undefined)),
    bot: (d) => runTransaction(at(`${path}/seats/${d.i}`), (c) => (c ? undefined : botSeat(+d.i, null))),
    unbot: (d) => remove(at(`${path}/seats/${d.i}`)),
    start: () => runTransaction(at(path + '/st'), (c) => (c && c.phase !== 'over' ? undefined : dDeal(T.size, T.target))),
    next: () => runTransaction(at(path + '/st'), (c) => (!c ? c : c.phase !== 'roundEnd' ? undefined : dDeal(T.size, T.target, [c.score?.[0] || 0, c.score?.[1] || 0], c.next ?? 0, (c.round || 1) + 1))),
    tile: (d) => {
      const st = dNorm(JSON.parse(JSON.stringify(T.st))), my = mySeat(), i = +d.i; if (st.turn !== my || st.phase !== 'play') return;
      const t = st.hands[my][i], es = t ? dEnds(st).filter((e) => dFits(t, e)) : []; if (!t) return;
      if (!es.length) return toast('Bu daş heç bir uca uymur');
      if (es.length === 1) return act('play', i, es[0].e);
      sel = sel === i ? null : i; draw();
    },
    end: (d) => sel !== null && act('play', sel, d.e),
    menu: () => { const s = sheet(`<h2>Masa</h2><div class="card list"><button class="li" data-m="sfx"><span><b>Domino səsi</b><small>${prefs.sfx ? 'Açıqdır' : 'Bağlıdır'}</small></span>${ic('sound')}</button><button class="li" data-m="leave"><span><b>Masadan qalx</b><small>Yerinə bot keçir</small></span>${ic('out')}</button>${T.owner === S.uid || S.admin || !running() ? `<button class="li red" data-m="close"><span><b>Masanı yığ</b><small>Oyun hamı üçün bitir</small></span>${ic('trash')}</button>` : ''}</div>`, { label: 'Masa' }); s.body.onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) { s.close(); H[b.dataset.m]().catch?.(fail); } }; },
    draw: () => act('draw'), pass: () => act('pass'),
    sfx: async () => { setPref('sfx', !prefs.sfx); if (prefs.sfx) SFX.piece(); draw(); },
    leave: async () => { if (running() && !(await ask('Masadan qalxırsan?', 'Oyun davam edəcək, yerinə bot keçəcək. İstəsən, qayıda bilərsən.', 'Qalx'))) return; await stand(); },
    close: async () => { if (running() && !(await ask('Masa yığılsın?', 'Gedən oyun silinəcək.', 'Yığ', true))) return; await remove(at(path)); },
  };
  async function stand() {
    const my = mySeat(); if (my < 0) return;
    onDisconnect(at(`${path}/seats/${my}`)).cancel().catch(() => {}); dcSeat = null;
    if (!seatsOf(T).some((s) => s && !s.bot && s.uid !== S.uid)) return remove(at(path)).catch(() => {});
    return set(at(`${path}/seats/${my}`), running() ? botSeat(my) : null).catch(() => {});
  }
  /* ---- daşı barmaqla götürüb masaya qoymaq ---- */
  function endDrag() { if (!drag) return; const d = drag; drag = null; d.ghost?.remove(); d.b.classList.remove('lift'); if ($('.dlay', root)) slots(sel !== null ? cur?.hands[mySeat()]?.[sel] : null); }
  const down = (e) => {
    const b = e.target.closest('.dhand [data-i]'), my = mySeat(); if (!b || busy || drag || !cur || cur.phase !== 'play' || cur.turn !== my) return;
    const i = +b.dataset.i, t = cur.hands[my]?.[i]; if (!t || !fitsOf(t).length) return;
    drag = { id: e.pointerId, i, t, b, x: e.clientX, y: e.clientY, ghost: null, to: null };
  };
  const move = (e) => {
    const d = drag; if (!d || e.pointerId !== d.id) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      sel = null; $$('.dhand .sel', root).forEach((x) => x.classList.remove('sel')); try { root.setPointerCapture(e.pointerId); } catch (x) {}
      d.w = d.b.offsetWidth; d.ghost = document.createElement('div'); d.ghost.className = 'dghost'; d.ghost.style.setProperty('--u', d.w + 'px'); d.ghost.innerHTML = dTile(d.t, true); document.body.append(d.ghost);
      d.b.classList.add('lift'); d.list = slots(d.t); navigator.vibrate?.(12);
    }
    const lift = e.pointerType === 'mouse' ? 0 : 38, X = e.clientX, Y = e.clientY - lift; // daş barmağın altında gizlənməsin
    d.ghost.style.transform = `translate(${X - d.w / 2}px,${Y - d.w}px)`;
    const f = $('.dfelt', root).getBoundingClientRect(), g = $('.dlay', root).getBoundingClientRect(); let best = null;
    if (X > f.left - 10 && X < f.right + 10 && Y > f.top - 30 && Y < f.bottom + 12) for (const s of d.list) { const q = Math.hypot(g.left + s.r.x + s.r.w / 2 - X, g.top + s.r.y + s.r.h / 2 - Y); if (!best || q < best.q) best = { q, s }; }
    if (d.to !== (best?.s || null)) { d.to?.el.classList.remove('hot'); d.to = best?.s || null; d.to?.el.classList.add('hot'); }
    d.ghost.classList.toggle('over', !!d.to);
  };
  const up = async (e) => {
    const d = drag; if (!d || e.pointerId !== d.id) return; if (!d.ghost) { drag = null; return; }
    noTap = Date.now(); const to = e.type === 'pointerup' && d.to; endDrag(); if (!to) return; busy = true; await act('play', d.i, to.e.e); busy = false;
  };
  root.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  const click = async (e) => { if (Date.now() - noTap < 350) return; const b = e.target.closest('[data-d]'); if (!b || busy) return; busy = true; try { await H[b.dataset.d]?.(b.dataset); } catch (x) { fail(x); } busy = false; };
  root.addEventListener('click', click);

  let first = true;
  const off = onValue(at(path), (s) => {
    const prev = T?.st; T = s.val(); const cur2 = T?.st;
    if (first) won = cur2?.phase === 'over' ? cur2.id : null;
    pop = !first && !!prev && !!cur2 && cnt(cur2) > cnt(prev); guard(); draw(); bot();
    if (!first && cur2) {
      if (!prev || prev.id !== cur2.id) { SFX.shuffle(); shuffleAnim(); }
      else if (cnt(cur2) > cnt(prev)) SFX.slam();
      else if (toArr(cur2.bazar).length < toArr(prev.bazar).length) SFX.piece();
      if (cur2.phase === 'play' && cur2.turn === mySeat() && prev?.turn !== cur2.turn) navigator.vibrate?.(50);
    }
    first = false;
  }, (e) => { root.innerHTML = '<p class="empty">Domino hazırda bağlıdır.</p>'; console.warn(e); });
  return { fit, seated: () => mySeat() >= 0, playing: () => mySeat() >= 0 && running(), destroy: async () => { off(); clearTimeout(botT); ro.disconnect(); root.removeEventListener('click', click); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); endDrag(); const p = stand(); dead = true; await p; } };
}
