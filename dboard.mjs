// Domino daşlarının masaya düzülüşü: daş ölçüsü mümkün qədər iri qalır, qol kənara çatanda dönür.
// Ölçü vahidi: daşın eni (daş 1×2). DOM-dan asılı deyil.
const DIR = { r: [1, 0], d: [0, 1], l: [-1, 0], u: [0, -1] };
const CW = { r: 'd', d: 'l', l: 'u', u: 'r' }, CCW = { r: 'u', u: 'l', l: 'd', d: 'r' };
const GAP = 0.22, E = 0.01, GHOST = [8, 9]; // GHOST: növbəti daş üçün həmişə boş saxlanan yer
const SIZES = [28, 25, 23, 21, 19.5, 18, 16.5, 15, 13.5, 12, 10.5, 9, 7.5, 6, 5];
const isD = (t) => t[0] === t[1];

// s: son daşın açıq kənarının ortası, istiqaməti və eninin yarısı
function step(s, t, d) {
  const dbl = isD(t), len = dbl ? 1 : 2, hw = dbl ? 1 : 0.5, [dx, dy] = DIR[d]; let { x, y } = s;
  if (d !== s.d) { const [ox, oy] = DIR[s.d]; x += -ox * 0.5 + dx * s.hw; y += -oy * 0.5 + dy * s.hw; }
  const r = dx ? { x: dx > 0 ? x : x - len, y: y - hw, w: len, h: 2 * hw } : { x: x - hw, y: dy > 0 ? y : y - len, w: 2 * hw, h: len };
  return { ...r, d, t: dx > 0 || dy > 0 ? [t[0], t[1]] : [t[1], t[0]], s: { x: x + dx * len, y: y + dy * len, d, hw } };
}
const hit = (a, b, g) => a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;

// hər qolun öz sahəsi var ki, sonradan uzananda qollar bir-birinə girməsin
const ZONE4 = {
  R: (r) => r.x >= 0.5 - E && r.y >= -1 - E && (r.y + r.h <= 1 + E || r.x >= 1.3),
  L: (r) => r.x + r.w <= -0.5 + E && r.y + r.h <= 1 + E && (r.y >= -1 - E || r.x + r.w <= -1.3),
  D: (r) => r.y >= 1 - E && r.x + r.w <= 1 + E && (r.x >= -1 - E || r.y >= 1.3),
  U: (r) => r.y + r.h <= -1 + E && r.x >= -1 - E && (r.x + r.w <= 1 + E || r.y + r.h <= -1.3),
};
const ZONE2 = {
  R: (r) => (r.x >= 0.5 - E && r.y >= -1 - E) || r.y >= 1.3,
  L: (r) => (r.x + r.w <= -0.5 + E && r.y + r.h <= 1 + E) || r.y + r.h <= -1.3,
};
const STUB = { R: { x: 0.5, y: -1, w: 3, h: 2 }, L: { x: -3.5, y: -1, w: 3, h: 2 }, U: { x: -1, y: -4, w: 2, h: 3 }, D: { x: -1, y: 1, w: 2, h: 3 } };

function route(list, s0, free, loose) {
  let left = 260; const out = [];
  const go = (i, s) => {
    if (i === list.length) return true;
    const t = list[i];
    for (const d of i && !isD(t) ? [s.d, CW[s.d], CCW[s.d]] : [s.d]) {
      if (left-- < 0) return false;
      if (d !== s.d && s.hw > 0.5 && !loose) continue; // qoşa daşda yalnız yer qalmayanda dön
      const p = step(s, t, d); if (!free(p, out)) continue;
      out.push(p); if (go(i + 1, p.s)) return true; out.pop();
    }
    return false;
  };
  return go(0, s0) ? out : null;
}

export function layout(st, aw, ah, cap = 99) {
  const L = st.line, n = L.length, tel = st.sp >= 0, o = !n ? 0 : tel ? st.sp : Math.min(Math.max(st.o ?? Math.floor((n - 1) / 2), 0), n - 1);
  const c = n ? L[o] : null, cd = !c || isD(c), centre = cd ? { x: -0.5, y: -1, w: 1, h: 2, t: c } : { x: -1, y: -0.5, w: 2, h: 1, t: c };
  const arms = [];
  if (n) {
    const ex = cd ? 0.5 : 1, hw = cd ? 1 : 0.5;
    arms.push({ e: 'R', list: L.slice(o + 1), s: { x: ex, y: 0, d: 'r', hw } }, { e: 'L', list: L.slice(0, o).reverse().map((t) => [t[1], t[0]]), s: { x: -ex, y: 0, d: 'l', hw } });
    if (tel) arms.push({ e: 'U', list: st.up, s: { x: 0, y: -1, d: 'u', hw: 0.5 } }, { e: 'D', list: st.down, s: { x: 0, y: 1, d: 'd', hw: 0.5 } });
  }
  const attempt = (u, fx, fy, strict, loose) => {
    const W = aw / u, H = ah / u, B = { x0: -W * (0.5 + fx), y0: -H * (0.5 + fy) }; B.x1 = B.x0 + W; B.y1 = B.y0 + H;
    const inside = (r) => r.x >= B.x0 - E && r.y >= B.y0 - E && r.x + r.w <= B.x1 + E && r.y + r.h <= B.y1 + E;
    if (!inside(centre)) return null;
    const done = [centre], ends = {}, zone = tel ? ZONE4 : ZONE2, order = strict ? arms : [...arms].sort((a, b) => a.list.length - b.list.length);
    const tiles = n ? [{ ...centre, cls: tel ? 'sp' : '', e: 'C' }] : [];
    for (let k = 0; k < order.length; k++) {
      const a = order[k], stubs = strict ? [] : order.slice(k + 1).map((x) => STUB[x.e]);
      const free = (r, mine) => inside(r) && (!strict || zone[a.e](r)) && !done.some((q) => !(q === centre && !mine.length) && hit(r, q, GAP)) && !mine.some((q, i) => i < mine.length - 1 && hit(r, q, GAP)) && !stubs.some((q) => hit(r, q, 0));
      const p = route([...a.list, GHOST], a.s, free, loose); if (!p) return null;
      const ghost = p.at(-1), last = p.at(-2); done.push(...p); ends[a.e] = { s: last ? last.s : a.s, ghost, rest: () => done.filter((q) => q !== ghost && q !== (last || centre)) };
      p.slice(0, -1).forEach((q, i) => tiles.push({ ...q, cls: '', e: a.e, last: i === a.list.length - 1 }));
    }
    const px = (r) => ({ x: (r.x - B.x0) * u, y: (r.y - B.y0) * u, w: r.w * u, h: r.h * u, t: r.t });
    return {
      u, tiles: tiles.map((r) => ({ ...px(r), cls: r.cls, e: r.e, last: r.last })),
      // seçilmiş daş bu uca qoyulsa, harada və necə duracaq
      slot(e, t) {
        if (e.e === 'C') return px(isD(t) ? { x: -0.5, y: -1, w: 1, h: 2, t } : { x: -1, y: -0.5, w: 2, h: 1, t });
        const q = ends[e.e]; if (!q) return null; const tt = [e.v, t[0] === e.v ? t[1] : t[0]];
        let r = step(q.s, tt, q.ghost.d);
        if (isD(tt)) { const a = step(q.s, tt, q.s.d); r = inside(a) && !q.rest().some((z) => hit(a, z, 0)) ? a : { ...q.ghost, t: tt }; }
        return px(r);
      },
    };
  };
  const OFF = [0, 0.14, -0.14, 0.28, -0.28, 0.38, -0.38], offs = OFF.flatMap((x) => OFF.map((y) => [x, y])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).slice(0, 37);
  for (const u of SIZES) {
    if (u > cap + E) continue;
    for (const [strict, loose] of [[true, false], [true, true], [false, false], [false, true]]) for (const [x, y] of strict ? offs : offs.slice(0, 21)) { const r = attempt(u, x, y, strict, loose); if (r) return r; }
  }
  return attempt(4, 0, 0, false, true);
}
