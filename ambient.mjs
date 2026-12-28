// Otağın fonu: mahnının şəklindən yumşaq rəng ləkələri, telefonun üst zolağı da eyni rəngə keçir.
const BASE = '#160a14';
export function barColor(c = BASE) {
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', c);
  try { window.Capacitor?.Plugins?.StatusBar?.setBackgroundColor?.({ color: c })?.catch?.(() => {}); } catch (e) {}
}
const load = (src, cors) => new Promise((ok, no) => { const i = new Image(); if (cors) i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = no; i.src = src; });
export async function ambient(el, src, still) {
  let img; try { img = await load(src, true); } catch (e) { try { img = await load(src); } catch (x) { return; } }
  if (!still()) return;
  // 5 nöqtəyə qədər kiçilt, sonra pillə-pillə böyüt: zolaqsız, hamar keçid
  let c = null; for (const n of [40, 12, 5, 10, 20, 40, 80]) { const d = document.createElement('canvas'); d.width = d.height = n; const g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; if (n === 5) g.filter = 'saturate(1.8) brightness(1.15)'; g.drawImage(c || img, 0, 0, n, n); c = d; }
  let dark = 0.36; el._bar = '#1f1a1d';
  try { // şəkil açıqdırsa, fonu yazı oxunsun deyə bir az çox tündləşdir
    const p = c.getContext('2d').getImageData(0, 0, 80, 80).data, a = [0, 0, 0], t = [0, 0, 0]; for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) { a[k] += p[i + k] / 6400; if (i < 80 * 4 * 8) t[k] += p[i + k] / 640; }
    const lum = (a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11) / 255; dark = Math.min(0.6, Math.max(0.1, 1 - 0.36 / Math.max(lum, 0.01)));
    el._bar = '#' + t.map((v) => Math.round(v * (1 - dark) * 0.85).toString(16).padStart(2, '0')).join('');
  } catch (e) {}
  el.style.setProperty('--dk', dark); el.replaceChildren(c); if (document.body.classList.contains('inroom')) barColor(el._bar);
}
