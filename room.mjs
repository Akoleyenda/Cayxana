import {mountCinema,cinemaRoom} from './cinema.mjs';
import {movieUrl} from './webcinema.mjs';
// Otaq: birgə YouTube, söhbət, səs, domino. Otaqdan çıxmadan başqa səhifələrə keçmək olur (kiçik pleyer).
import { S, on, emit, now, at, get, set, update, push, remove, onValue, onDisconnect, increment, serverTimestamp, runTransaction, query, limitToLast, $, $$, esc, clean, isVid, thumb, mmss, ago, toast, fail, prefs, setPref, ic, LOGO, av, shrink, isImg, pickFile, shareLink, sheet, closeSheet, go, ask, store, fly, notify, lastSeen, swipe, slideIn, mkey, api } from './core.mjs';
import { mountDomino } from './domino.mjs';
import { mountVoice } from './voice.mjs';
import { openPicker } from './picker.mjs';
import { openProfile, addFriend, invite, friendIds, blurInto } from './people.mjs';
import { ambient, barColor } from './ambient.mjs';
import { STATIONS, isStation, stationNow, stationNext, withStation, dropSong } from './radio.mjs';

const box = $('#room');
export const ACC = { all: ['globe', 'Hamıya açıq', 'Hamı otağa qoşula bilər'], friends: ['people', 'Yalnız dostlar', 'Yalnız otaq sahibinin dostları qoşula bilər'], invite: ['lock', 'Dəvətlə', 'Yalnız dəvət və ya linklə qoşulmaq olar'] };
export const accOf = (r) => (ACC[r?.cfg?.acc] ? r.cfg.acc : 'all');
export const members = (r) => Object.entries(r?.members || {}).map(([uid, m]) => ({ uid, ...(typeof m === 'object' ? m : { n: m }) })).sort((a, b) => (a.t || 0) - (b.t || 0));
export const posOf = (n) => (!n ? 0 : n.paused ? n.pos || 0 : Math.max(0, (now() - n.startAt) / 1000));
export const canInvite = (r, uid) => !!r?.owner && !r.members?.[uid] && (!r.banned?.[uid] || r.owner === S.uid);
export const isInvited = (rid) => Object.values(S.inbox).some((x) => x?.inv?.rid === rid);
export const mayJoin = (rid, r) => r && !r.banned?.[S.uid] && (S.admin || r.owner === S.uid || accOf(r) !== 'friends' || S.friends[r.owner] === 'ok' || isInvited(rid));

let R = null; // açıq otaq
swipe(box, (d) => { if (R && !box.classList.contains('min')) R.swipe?.(d); });
export const currentRoom = () => R?.rid || null;

export function createRoom(v) {
  const title = 'Otağa kim qoşula bilər?';
  const s = sheet(`<h2>${title}</h2><p class="hint t2">${esc(v.title)}</p>${v.movie ? `<p class="hint">Hər kəs öz interneti ilə izləyəcək. Video linki görünəcək. ${esc(v.movie.page)}</p>` : ""}
    <div class="card list">${Object.entries(ACC).map(([key, [icon, label, hint]]) =>
      `<button class="li" data-access="${key}">${ic(icon)}<span><b>${label}</b><small>${hint}</small></span>${ic('next')}</button>`
    ).join('')}</div><button class="btn wide ghost" data-a="close">Geri</button>`, { label: title });
  s.body.onclick = async (e) => {
    const acc = e.target.closest('[data-access]')?.dataset.access;
    if (!Object.hasOwn(ACC, acc) || s.body.inert) return;
    s.body.inert = true;
    try {
      const r = push(at('rooms'));
      await set(r, {
        v: 2, name: v.title.slice(0, 80), owner: S.uid, ownerNick: S.me.nick, created: serverTimestamp(),
        cfg: { acc, picked: true, ctl: 'all', add: 'all', auto: true },
        ...(v.movie ? {cinema:v.movie} : {now:track(v)}), members: { [S.uid]: memberRec() },
      });
      go('room/' + r.key);
    } catch (e) { s.body.inert = false; fail(e); }
  };
}
const memberRec = (x = {}) => ({ n: S.me.nick, p: S.me.photoId || null, t: serverTimestamp(), ...x });
const hist = (n) => Object.values(n?.h || {}).filter((x) => isVid(x?.v)); // baza siyahını obyekt kimi qaytara bilər
const track = (v, h = []) => ({ vid: v.vid, title: String(v.title || 'YouTube video').slice(0, 140), ch: String(v.ch || '').slice(0, 60), by: v.by || S.me.nick, byUid: v.byUid === undefined ? S.uid : v.byUid, startAt: now() + 1200, paused: false, h: [{ v: v.vid, t: String(v.title || '').slice(0, 100) }, ...h.filter((x) => x.v !== v.vid)].slice(0, 12) });

let ytApi = null;
const loadYT = () => (ytApi ||= new Promise((res, no) => {
  if (window.YT?.Player) return res(); const s = document.createElement('script'), bad = () => { clearTimeout(t); ytApi = null; s.remove(); no(new Error('yt')); }, t = setTimeout(bad, 12000);
  window.onYouTubeIframeAPIReady = () => { clearTimeout(t); res(); }; s.src = 'https://www.youtube.com/iframe_api'; s.onerror = bad; document.head.append(s);
}));

const cleanChat = (rid, before) => { api('/api/clean', { rid, before: Math.round(before) }).catch(() => {}); };
export async function enterRoom(rid) {
  if (R?.rid === rid) { box.classList.remove('min'); if ($('#rbg')?._bar) barColor($('#rbg')._bar); document.body.classList.add('inroom'); document.body.classList.remove('hasmini'); setTimeout(() => R?.dom?.fit(), 50); return; }
  if (R) await exitRoom();
  const r = (await get(at('rooms/' + rid)).catch(() => null))?.val();
  if (location.hash !== '#room/' + rid) return;
  if (!r?.owner) { toast('Bu otaq artıq bağlanıb'); return go('home'); }
  if (r.banned?.[S.uid]) { toast('Yalnız otaq sahibi səni yenidən dəvət edə bilər'); return go('home'); }
  if (!mayJoin(rid, r)) { toast('Bu otaq yalnız sahibinin dostları üçündür'); return go('home'); }
  if(r.cinema && !movieUrl(r.cinema)) {toast('Bu köhnə otaq artıq dəstəklənmir');return go('home');}
  open(rid, withStation(rid, cinemaRoom(r)));
}

function open(rid, first) {
  const X = R = { rid, r: first, subs: [], notes: [], chat: [], votes: {}, tab: 'chat', unread: 0, ready: false, loaded: null, quiet: 0, dur: 0, dom: null, voice: null, t0: now(), dead: false };
  const sub = (f) => X.subs.push(f), mref = at(`rooms/${rid}/members/${S.uid}`);
  const owner = () => X.r.owner === S.uid || S.admin, here = () => !!X.r.members?.[X.r.owner];
  const stn = isStation(rid) ? STATIONS[rid] : null; // daimi otaq: mahnını heç kim keçmir, dayandırmır
  const canCtl = () => !stn && (owner() || X.r.cfg?.ctl !== 'owner' || !here());
  const canAdd = () => !first.cinema && !stn && (owner() || X.r.cfg?.add !== 'owner'); // baza da sahibi yoxdursa icazə vermir
  // içəri girəndə heç kim yoxdursa, əvvəlkilərin söhbəti görünmür və bazadan silinir
  const fresh0 = !members(first).some((m) => m.uid !== S.uid) ? now() : 0; if (fresh0 && now() - (first.created || 0) > 20e3) cleanChat(rid, fresh0);
  box.hidden = false; box.className = first.cinema ? '' : 'yt'; document.body.classList.add('inroom'); document.body.classList.remove('hasmini');
  box.innerHTML = `<div class="rbg" id="rbg" aria-hidden="true"></div>
  <header class="rhead"><button class="ib" data-r="exit" aria-label="Otaqdan çıx">${ic('x')}</button><button class="ib" data-r="queue" aria-label="Mahnı növbəsi">${ic('list')}<b class="bdg" id="rqn"></b></button>
    ${LOGO}<button class="ib" data-r="song" aria-label="Mahnı axtar">${ic('search')}</button><button class="ib" data-r="who" aria-label="Otaqdakılar">${ic('people')}<b class="bdg lite" id="rn"></b></button></header>
  <div class="stagev"><button class="audi" data-r="audio" id="audi" aria-label="Videonu aç">${ic('sound')}<span class="eq"><i></i><i></i><i></i></span></button><div class="vid"><div id="yt"></div><div class="idle" id="ridle"><p>Hələ mahnı seçilməyib</p><button class="btn" data-r="song">Mahnı seç</button></div><div class="ytx" id="ytx" hidden></div><button class="unlock" id="runlock" data-r="unlock" hidden>${ic('sound')}<span>Səsi aç</span></button></div>
    <div class="nowrap"><i class="bar"><b id="rbar"></b></i><div class="nowline"><div class="nt" data-r="max"><strong id="rt"></strong><small id="rs"></small></div>
      <button class="ib" data-r="fav" id="rfav" aria-label="Sevimlilərə əlavə et">${ic('heart')}</button><button class="ib" data-r="play" id="rplay" aria-label="Dayandır">${ic('pause')}</button><button class="ib" data-r="next" id="rnext" aria-label="Növbəti mahnı">${ic('skip')}</button><button class="ib onlymin" data-r="exit" aria-label="Otaqdan çıx">${ic('x')}</button></div><div class="nxl" id="rnx" data-r="queue" hidden></div></div></div>
  <div class="vstage" id="vst"></div>
  <nav class="rtabs" role="tablist"><button role="tab" data-r="tab" data-v="chat" class="on">${ic('chat')}Söhbət<b class="bdg" id="cun"></b></button><button role="tab" data-r="tab" data-v="domino">${ic('tile')}Domino<b class="live" id="dlive" hidden></b></button><button class="audb" data-r="audio" id="audb"></button></nav>
  <div class="rmain"><div class="rchat" id="rch"></div><div class="rdom" id="rdom" hidden></div></div>
  <button class="peek" id="peek" data-r="tab" data-v="chat" hidden></button>
  <footer class="rbar"><div class="mics"><button class="micb" data-r="mic" id="micb" aria-label="Səsli söhbətə qoşul">${ic('micoff')}</button></div>
    <form id="rform"><input name="t" maxlength="300" placeholder="Söhbət" autocomplete="off" enterkeyhint="send" aria-label="Mesaj yaz"><button class="ib sendb" aria-label="Göndər" data-keep>${ic('send')}</button></form>
    <div class="acts"><button class="ib" data-r="mention" aria-label="Kimisə qeyd et">${ic('at')}</button><button class="ib" data-r="img" aria-label="Şəkil göndər">${ic('img')}</button><button class="ib" data-r="inv" aria-label="Dost dəvət et">${ic('addu')}</button><button class="ib" data-r="share" aria-label="Linki paylaş">${ic('share')}</button><button class="ib" data-r="set" id="raccb" aria-label="Otaq ayarları">${ic('globe')}</button></div></footer>
  <div id="vsink" hidden></div>`;

  /* ---- iştirak ---- */
  let enterAt = 0; const enter = async () => { try { enterAt = Date.now(); await onDisconnect(mref).remove(); if (X.dead) return; await set(mref, memberRec({ t: X.r.members?.[S.uid]?.t || serverTimestamp() })); if (X.dead && R?.rid !== rid) { onDisconnect(mref).cancel().catch(() => {}); remove(mref).catch(() => {}); } } catch (e) { if (!X.dead) { toast('Otağa qoşulmaq alınmadı: ' + 'icazə yoxdur'); go('home'); exitRoom(); } } };
  let conn = false; sub(onValue(at('.info/connected'), (s) => { if (s.val() === true) { enter(); conn = true; } else if (conn) toast('İnternet kəsildi, yenidən qoşulur…'); }));
  if (!prefs.hideWhere) update(at('online/' + S.uid), { room: rid }).catch(() => {});

  let known = null; const metNow = new Set(), going = new Map(); sub(() => going.forEach(clearTimeout));
  sub(onValue(at('rooms/' + rid), (s) => {
    if (X.dead) return; const v = withStation(rid, cinemaRoom(s.val()));
    if (!v?.owner) { toast('Otaq bağlandı'); exitRoom(true); if (location.hash === '#room/' + rid) go('home'); return; }
    const old = X.r; X.r = v; X.castUpdate?.();
    if (v.banned?.[S.uid]) { toast('Otaqdan qovuldun. Yalnız otaq sahibi səni geri çağıra bilər.'); exitRoom(); if (location.hash === '#room/' + rid) go('home'); return; }
    // Əvvəlki dəvət qovulandan sonra yenidən dəvətə mane olmasın.
    X.inv?.forEach((uid) => { if (v.banned?.[uid]) X.inv.delete(uid); });
    if (conn && !v.members?.[S.uid] && Date.now() - enterAt > 5000) enter(); // başqa cihazda çıxanda siyahıdan düşməyək
    const ms = members(v), ids = new Set(ms.map((m) => m.uid));
    if (known) {
      for (const m of ms) if (!known.has(m.uid) && m.uid !== S.uid) { if (going.has(m.uid)) { clearTimeout(going.get(m.uid)); going.delete(m.uid); } else X.notes.push({ ts: now(), k: 'join', m }); }
      for (const m of members(old)) if (!ids.has(m.uid) && m.uid !== S.uid && !going.has(m.uid)) going.set(m.uid, setTimeout(() => { going.delete(m.uid); if (X.dead) return; X.notes.push({ ts: now(), k: 'left', m }); chat(); }, 4000)); // internet bir anlıq kəsilibsə, yazma
    }
    known = ids;
    for (const m of ms) if (m.uid !== S.uid && !metNow.has(m.uid)) { metNow.add(m.uid); update(at(`visits/${m.uid}/${S.uid}`), { nick: S.me.nick, ph: S.me.photoId || null, ts: serverTimestamp(), m: 1 }).catch(() => {}); }
    if (old.now?.vid !== v.now?.vid && v.now) { X.notes.push({ ts: now(), k: 'now', vid: v.now.vid, title: v.now.title, by: v.now.by }); X.dur = 0; }
    if (X.qk) for (const [k, q] of Object.entries(v.queue || {})) if (!X.qk.has(k)) X.notes.push({ ts: now(), k: 'q', key: k, title: q.title, by: q.by });
    X.qk = new Set(Object.keys(v.queue || {}));
    X.notes = X.notes.slice(-30);
    head(); sync(); chat(); emit('roomx');
  }, () => { toast('Otağa giriş yoxdur'); exitRoom(); go('home'); }));
  sub(onValue(query(at('roomchat/' + rid), limitToLast(50)), (s) => {
    const a = []; s.forEach((c) => { const m = c.val(); if (!(fresh0 && m.ts && m.ts < fresh0)) a.push({ id: c.key, ...m }); });
    const lastOld = X.chat.at(-1)?.id; X.chat = a; const fresh = a.at(-1);
    if (X.first && fresh && fresh.id !== lastOld && fresh.uid !== S.uid && !S.ignore[fresh.uid]) {
      if (X.tab !== 'chat' || box.classList.contains('min')) { X.unread++; peek(fresh); }
      if (fresh.text?.includes('@' + mkey(S.me.nick))) { navigator.vibrate?.(60); notify(fresh.nick + ' səni qeyd etdi', fresh.text, 'room/' + rid); }
    }
    X.first = true; chat(); head();
  }, () => {}));
  sub(onValue(at(`roomlive/${rid}/votes`), (s) => { X.votes = s.val() || {}; head(); chat(); emit('roomx'); }, () => {}));
  let react0 = now(); const seen = {};
  sub(onValue(at(`roomlive/${rid}/react`), (s) => { for (const [u, r] of Object.entries(s.val() || {})) if (r?.ts > react0 - 1500 && seen[u] !== r.ts) { seen[u] = r.ts; if (!S.ignore[u] && !box.classList.contains('min')) fly(r.e, 3); } }, () => {}));

  /* ---- başlıq və pleyer sətri ---- */
  function backdrop() { // fon oxunan mahnının şəklinin rənglərini alır
    const n = X.r.now, k = isVid(n?.vid) ? n.vid : '-', e = $('#rbg'); if (!e || e.dataset.k === k) return; e.dataset.k = k;
    if (k === '-') e.replaceChildren(); else ambient(e, thumb(k), () => R === X && e.dataset.k === k);
  }
  function head() {
    backdrop();
    const au = !first.cinema && prefs.audio && !!X.r.now; box.classList.toggle('aud', au); $('#audi').classList.toggle('off', !!X.r.now?.paused);
    if ($('#audb')._k !== au) { $('#audb')._k = au; $('#audb').innerHTML = ic(au ? 'cam' : 'sound'); $('#audb').setAttribute('aria-label', au ? 'Videonu aç' : 'Videonu yığ, tək səs qalsın'); }
    if(first.cinema){$('#rn').textContent=members(X.r).length;return;}
    const n = X.r.now, q = queue(), ms = members(X.r);
    $('#rqn').textContent = q.length || ''; $('#rn').textContent = ms.length; $('#cun').textContent = X.unread || '';
    $('#ridle').hidden = !!n; $('#rt').textContent = n?.title || 'Mahnı yoxdur';
    $('#rs').textContent = n ? stn ? `${stn.n} · daimi otaq` : `${n.paused ? 'Dayandırılıb · ' : ''}${n.by || 'Avto'} qoşub` : 'Yuxarıdan axtarıb seç';
    $('#rplay').innerHTML = ic(n && !n.paused ? 'pause' : 'play'); $('#rplay').setAttribute('aria-label', n && !n.paused ? 'Dayandır' : 'Oxut');
    $('#rplay').disabled = $('#rnext').disabled = !n || !canCtl(); $('#rfav').disabled = !n; $('#rfav').classList.toggle('on', !!(n && S.favs?.[n.vid]));
    const nx = q[0], nl = $('#rnx'); nl.hidden = !nx; if (nx) nl.innerHTML = `<small>Növbəti</small><b>${esc(nx.title)}</b>${voteBtn(nx)}`;
    $('#raccb').innerHTML = ic(ACC[accOf(X.r)][0]);
  }
  const queue = () => Object.entries(X.r.queue || {}).map(([key, q]) => ({ key, ...q })).filter((q) => isVid(q.vid)).map((q) => ({ ...q, up: Object.keys(X.votes[q.key] || {}).length, my: !!X.votes[q.key]?.[S.uid] })).sort((a, b) => b.up - a.up || (a.ts || 0) - (b.ts || 0)); // çox səs alan qabağa keçir
  const voteBtn = (q) => `<button class="vt ${q.my ? 'on' : ''}" data-r="vote" data-k="${esc(q.key)}" aria-pressed="${q.my}" aria-label="Bu mahnıya səs ver">${ic('up')}<b>${q.up || ''}</b></button>`;

  /* ---- YouTube sinxronu ---- */
  let pl = null;
  const quiet = () => { X.quiet = Date.now() + 2000; };
  const volume = () => { try { const v = X.voice; pl?.setVolume(Math.round(v?.joined ? Math.min(prefs.vol, 30) : v?.anyTalking ? prefs.vol * 0.4 : prefs.vol)); } catch (e) {} };
  function sync() {
    if (!X.ready || !pl) return; const n = X.r.now, pos = posOf(n);
    if (!n || !isVid(n.vid)) { if (X.loaded) { pl.stopVideo(); X.loaded = null; } return; }
    if (X.loaded !== n.vid) { X.loaded = n.vid; quiet(); if (n.paused) pl.cueVideoById({ videoId: n.vid, startSeconds: pos }); else pl.loadVideoById({ videoId: n.vid, startSeconds: pos }); return; }
    const st = pl.getPlayerState();
    if (n.paused) { if (st === 1 || st === 3) { quiet(); pl.pauseVideo(); } return; }
    if (st === 0) { const d = pl.getDuration?.() || 0; if (d && pos < d - 6) { quiet(); pl.seekTo(pos, true); pl.playVideo(); } return; } // eyni mahnı təzədən qoyulub
    if (Math.abs((pl.getCurrentTime() || 0) - pos) > 3 && st !== 3) { quiet(); pl.seekTo(pos, true); }
    if (st !== 1 && st !== 3) { quiet(); pl.playVideo(); }
  }
  async function auto() {
    if (X.r.cfg?.auto === false) return null;
    const n = X.r.now, h = hist(n), recent = new Set(h.map((x) => x.v));
    const words = (n?.title || '').replace(/\(.*?\)|\[.*?\]|official|video|lyrics|klip|clip|audio/gi, ' ').split(/[\s|]+/).filter((w) => w.length > 1).slice(0, 3).join(' ');
    try { const { ytSearch } = await import('./core.mjs'); const a = words ? (await ytSearch(words)).filter((x) => !recent.has(x.vid)) : []; if (a.length) return { ...a[Math.floor(Math.random() * Math.min(5, a.length))], by: 'Avto', byUid: null }; } catch (e) {}
    const f = h.slice(4), x = f[Math.floor(Math.random() * f.length)]; return x ? { vid: x.v, title: x.t, by: 'Avto', byUid: null } : null;
  }
  let advancing = null;
  async function advance(from) {
    if (stn || advancing === from || X.dead) return; advancing = from;
    try {
      const nx = queue()[0] || await auto(), h = hist(X.r.now);
      const tx = await runTransaction(at(`rooms/${rid}/now`), (c) => { if ((c?.vid || null) !== (from || null)) return; return nx ? track(nx, h) : null; });
      if (tx.committed && nx?.key) { await remove(at(`rooms/${rid}/queue/${nx.key}`)); remove(at(`roomlive/${rid}/votes/${nx.key}`)).catch(() => {}); }
    } catch (e) { console.warn(e); } finally { setTimeout(() => { if (advancing === from) advancing = null; }, 1500); }
  }
  /* Pleyer. Bəzi telefonlarda YouTube yüklənmir (reklam bloklayıcı, brauzer məhdudiyyəti): susub qara ekran göstərmək əvəzinə səbəb yazılır. */
  let stuck = 0, tapped = 0, tryNo = 0, wait = 0, endAt = 0;
  const WHY = { 1: 'YouTube bu telefonda açılmadı. Reklam bloklayıcı və ya VPN varsa, söndür və yenidən yoxla.', 3: 'Video başlamadı. İnterneti yoxla, reklam bloklayıcı varsa, söndür.' };
  function trouble(code) {
    const e = $('#ytx'); if (!e || e._c === code) return; e._c = code; e.hidden = !code; if (!code) return; $('#runlock').hidden = true;
    const v = X.r.now?.vid; e.innerHTML = `<p>${WHY[code] || WHY[1]} <small>(${esc(code)})</small></p><div><button class="btn sm" data-r="retry">Yenidən yoxla</button>${isVid(v) ? `<a class="btn sm ghost" href="https://youtu.be/${v}" target="_blank" rel="noopener">YouTube-da aç</a>` : ''}</div>`;
  }
  function startPlayer() {
    clearTimeout(wait); stuck = tapped = 0; trouble(''); X.ready = false; X.loaded = null; X.muted = false; const my = ++tryNo;
    try { pl?.destroy(); } catch (e) {} pl = X.pl = null;
    const live = () => !X.dead && my === tryNo, vb = $('#yt', box)?.parentElement || $('.vid', box); $$('iframe,#yt', vb).forEach((e) => e.remove()); const d = document.createElement('div'); d.id = 'yt'; vb.prepend(d);
    loadYT().then(() => {
      if (!live()) return; const n = X.r.now, has = isVid(n?.vid); if (has) X.loaded = n.vid;
      wait = setTimeout(() => { if (!live() || X.ready) return; if (my === 1) startPlayer(); else trouble('2'); }, 9000);
      pl = X.pl = new YT.Player('yt', { width: '100%', height: '100%', ...(my % 2 ? {} : { host: 'https://www.youtube-nocookie.com' }), ...(has ? { videoId: n.vid } : {}), playerVars: { playsinline: 1, rel: 0, modestbranding: 1, autoplay: has && n.paused ? 0 : 1, origin: location.origin, ...(has ? { start: Math.floor(posOf(n)) } : {}) }, events: {
        onReady: () => { if (!live()) return; clearTimeout(wait); X.ready = true; trouble(''); volume(); sync(); },
        onStateChange: (e) => {
          if (!live()) return;
        const n = X.r.now; if (e.data === 1) { stuck = tapped = 0; trouble(''); $('#runlock').hidden = !X.muted; const d = pl.getDuration?.() || 0; if (d) { X.dur = d; if (n && !n.dur && X.loaded === n.vid && members(X.r)[0]?.uid === S.uid) set(at(`rooms/${rid}/now/dur`), Math.round(d)).catch(() => {}); } }
        if (!n || X.loaded !== n.vid) return; if (e.data === 0) return advance(n.vid);
        if (Date.now() < X.quiet || document.hidden) return; // YouTube-un öz düyməsinə basılıbsa, hamıya ötür
        if (e.data === 2 && !n.paused) { if (canCtl()) update(at(`rooms/${rid}/now`), { paused: true, pos: pl.getCurrentTime() }).catch(() => {}); }
        else if (e.data === 1 && n.paused) { if (canCtl()) update(at(`rooms/${rid}/now`), { paused: false, startAt: now() - pl.getCurrentTime() * 1000 }).catch(() => {}); else { quiet(); pl.pauseVideo(); } }
        },
        onError: (e) => {
          const n = X.r.now; if (!live() || !n) return;
          if (e.data === 5 || e.data === 153) return trouble(String(e.data)); // yalnız bu telefonun problemidir, otağın mahnısı dəyişmir
          if (stn) return toast('Bu mahnı burada açılmır, növbəti mahnı gözlənilir'); toast('Bu video burada açılmır, növbətiyə keçilir'); setTimeout(() => advance(n.vid), 1500);
        },
      } });
    }).catch(() => { if (live()) trouble('1'); });
  }
  function watch() { // oxunmalı olan mahnı oxunmursa
    const n = X.r.now; if (first.cinema || !X.ready || !pl || !n || n.paused || document.hidden) { stuck = 0; return; }
    let st; try { st = pl.getPlayerState(); } catch (e) { return; }
    if (st === 1) { stuck = 0; return; }
    if (st === 0) { stuck = 0; if (Date.now() - endAt > 9000) { endAt = Date.now(); advance(n.vid); } return; } // bitib, amma növbəti gəlməyib: yenidən cəhd et
    stuck++; if (st !== 3 && stuck === 2 && !X.muted && !tapped) { X.muted = true; try { pl.mute(); quiet(); pl.playVideo(); } catch (e) {} } // səsli başlamağa icazə yoxdursa, səssiz başlat
    if (st !== 3 && stuck >= 3 && !tapped && $('#ytx').hidden) $('#runlock').hidden = false;
    if (stuck > (tapped ? 5 : 14)) trouble('3');
  }
  if (!first.cinema) startPlayer(); sub(() => clearTimeout(wait));
  const vis = () => quiet(); document.addEventListener('visibilitychange', vis); sub(() => document.removeEventListener('visibilitychange', vis)); // telefon arxa fonda videonu saxlayır: bunu hamıya "dayandır" kimi ötürmə
  if(first.cinema)sub(mountCinema(X));
  const tick = setInterval(() => { if (stn) { const n = stationNow(rid), o = X.r.now; if (n?.vid !== o?.vid) { X.r.now = n; X.dur = 0; if (n) X.notes.push({ ts: now(), k: 'now', vid: n.vid, title: n.title, by: n.by }); head(); chat(); emit('roomx'); } } sync(); watch(); const n = X.r.now, d = n?.dur || X.dur; $('#rbar').style.width = n && d ? Math.min(100, posOf(n) / d * 100) + '%' : '0'; }, 1500); sub(() => clearInterval(tick));

  /* ---- söhbət ---- */
  const mark = (t) => esc(t).replace(/@([\p{L}\d_]{2,20})/gu, (m, n) => `<b class="men ${n === mkey(S.me.nick) ? 'me' : ''}">${m}</b>`).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${u}</a>`);
  const guests = () => friendIds().filter((f) => canInvite(X.r, f))
    .sort((a, b) => Number(!!S.online[b]) - Number(!!S.online[a]));
  function intro() {
    const fr = guests().slice(0, 12), link = `${location.host}/#room/${rid}`;
    return `<div class="intro">${stn ? `<p>${ic(stn.i)}<span><b>${stn.n}</b> · daimi otaq<br><small>${stn.d}. Mahnılar özü növbə ilə gedir.</small></span></p>` : ''}
      <button class="lnk" data-r="share">${ic('share')}<span class="cut">Dəvət linki: <u>${esc(link)}</u></span></button>
      ${fr.length ? '' : '</div>'}${fr.length ? `<div class="invr"><button data-r="inv"><span class="av m icon">${ic('search')}</span><span>Axtar</span></button>${fr.map((f) => `<button data-r="pick" data-u="${esc(f)}" class="${X.inv?.has(f) ? 'done' : ''}">${av(S.online[f] || S.fr?.[f] || { nick: '?' }, 'm ring', S.online[f] ? 'on' : '')}<span>${X.inv?.has(f) ? 'Göndərildi' : esc(S.online[f]?.nick || S.fr?.[f]?.nick || '…')}</span></button>`).join('')}</div></div>` : ''}`;
  }
  function chat() {
    const el = $('#rch'); if (!el || X.dead) return; const stick = !chat.done || el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    const all = [...X.chat.filter((m) => !S.ignore[m.uid]).map((m) => ({ ...m, k: 'msg' })), ...X.notes].sort((a, b) => (a.ts || 0) - (b.ts || 0));
    let prev = null;
    const lastNow = all.findLast?.((m) => m.k === 'now');
    const html = intro() + all.map((m) => {
      if (m.k === 'join' || m.k === 'left') { prev = null; const p = { nick: m.m.n, p: m.m.p }; return `<div class="nj ${m.k} ${m.m.uid === S.uid ? 'me' : ''}"><button class="avb" data-r="prof" data-u="${esc(m.m.uid)}" aria-label="${esc(m.m.n)}">${av(p, 's ring')}</button><span class="tag">${av(p, 'xs')}<b>${esc(m.m.n)}</b></span><span>${m.k === 'left' ? 'ayrıldı' : 'qoşuldu'}</span></div>`; }
      if (m.k === 'now') { prev = null; const n = X.r.now, cur = m === lastNow && n; return `<div class="nn nowr">${isVid(m.vid) ? `<img src="${thumb(m.vid)}" alt="">` : ic('play')}<span class="t2">${cur && n.paused ? 'Dayandırılıb: ' : 'İndi oxunur: '}<b>${esc(m.title)}</b></span>${cur ? `<button class="ib heart ${S.favs?.[n.vid] ? 'on' : ''}" data-r="fav" aria-label="Sevimlilərə əlavə et">${ic('heart')}</button>${canCtl() ? `<button class="ib" data-r="play" aria-label="${n.paused ? 'Oxut' : 'Dayandır'}">${ic(n.paused ? 'play' : 'pause')}</button><button class="ib" data-r="next" aria-label="Növbəti mahnı">${ic('skip')}</button>` : ''}` : ''}</div>`; }
      if (m.k === 'q') { prev = null; const q = queue().find((x) => x.key === m.key); return `<div class="nn">${ic('list')}<span>${esc(m.by)} növbəyə qoydu: <b>${esc(m.title)}</b></span>${q ? voteBtn(q) : ''}</div>`; }
      if (m.k === 'mic') { prev = null; return `<div class="nn">${ic('mic')}<span><b>${esc(m.nick)}</b> səsə qalxdı</span></div>`; }
      const mine = m.uid === S.uid, same = prev === m.uid; prev = m.uid;
      if (m.sys) { prev = null; return `<div class="nn">${ic('tile')}<span><b>${esc(m.nick)}</b> ${esc(m.text)}</span></div>`; }
      return `<div class="msg ${mine ? 'mine' : ''} ${same ? 'same' : ''}" data-m="${esc(m.id)}">${same ? '<span class="gap"></span>' : `<button class="avb" data-r="prof" data-u="${esc(m.uid)}" aria-label="${esc(m.nick)}">${av({ nick: m.nick, ph: m.ph }, 'm ring')}</button>`}<div class="bub">${isImg(m.img) ? `${same || mine ? '' : `<b class="who">${esc(m.nick)}:</b>`}<img class="pimg" src="${m.img}" alt="Şəkil" data-r="view">` : `<p>${same || mine ? '' : `<b class="who">${esc(m.nick)}:</b> `}${mark(m.text)}</p>`}</div></div>`;
    }).join('');
    if (html !== chat.html) { const y = el.scrollTop; el.innerHTML = chat.html = html; el.scrollTop = stick ? el.scrollHeight : y; } chat.done = true;
  }
  { const el = $('#rch'); let H0 = 0; const ro = new ResizeObserver(() => { if (H0 && el.clientHeight && el.scrollHeight - el.scrollTop - H0 < 90) el.scrollTop = el.scrollHeight; H0 = el.clientHeight; }); ro.observe(el); sub(() => ro.disconnect()); }
  let pt; function peek(m) { const p = $('#peek'); p.innerHTML = `${av({ nick: m.nick, ph: m.ph }, 'xs')}<span><b>${esc(m.nick)}</b> ${isImg(m.img) ? 'şəkil göndərdi' : esc(m.text)}</span>`; p.hidden = false; clearTimeout(pt); pt = setTimeout(() => { p.hidden = true; }, 4500); }
  const say = (text, x = {}) => push(at('roomchat/' + rid), { uid: S.uid, nick: S.me.nick, ph: S.me.photoId || null, text, ts: serverTimestamp(), ...x }).catch((e) => { fail(S.me.muted ? 'Admin sənin yazmağını dayandırıb' : e); throw e; });
  const form = $('#rform');
  form.onsubmit = async (e) => { e.preventDefault(); const raw = form.t.value, text = clean(raw); if (!text) return; form.t.value = ''; form.t.focus(); if (X.tab !== 'chat') tab('chat'); chat.done = false; try { await say(text); } catch (x) { form.t.value = raw; } };
  form.t.onfocus = () => box.classList.add('typing'); form.t.onblur = () => setTimeout(() => box.classList.remove('typing'), 120);
  let lastTap = 0;
  $('#rch').addEventListener('click', (e) => { if (e.target.closest('button,a,img')) return; const t = Date.now(); if (t - lastTap < 320) { lastTap = 0; H.react(); } else lastTap = t; });

  /* ---- səs ---- */
  X.voice = mountVoice(rid, { sink: $('#vsink'), onChange: stage });
  function stage(v) {
    const st = $('#vst'); if (!st || X.dead) return; const ids = Object.keys(v.peers).sort((a, b) => (a === S.uid ? -1 : b === S.uid ? 1 : (v.peers[a].ts || 0) - (v.peers[b].ts || 0)));
    st.classList.toggle('on', ids.length > 0);
    $$('.vp', st).forEach((e) => { if (!ids.includes(e.dataset.id)) e.remove(); });
    for (const id of ids) if (X.tk && !X.tk.has(id) && id !== S.uid) { X.notes.push({ ts: now(), k: 'mic', nick: v.peers[id].nick }); chat(); }
    X.tk = new Set(ids);
    ids.forEach((id) => {
      const p = v.peers[id]; let e = $$('.vp', st).find((x) => x.dataset.id === id);
      if (!e) { e = document.createElement('button'); e.className = 'vp'; e.dataset.id = id; e.dataset.r = id === S.uid ? 'mute' : 'prof'; e.dataset.u = id; e.innerHTML = `<span class="vc"></span><small></small><i></i>`; st.append(e); }
      const c = $('.vc', e), key = 'a' + p.nick + p.ph; // yalnız səs: görüntü göstərilmir
      if (c.dataset.k !== key) { c.dataset.k = key; c.innerHTML = av({ nick: p.nick, ph: p.ph }, 'l'); }
      $('small', e).textContent = id === S.uid ? 'Sən' : v.linked && !['connected', 'disconnected'].includes(v.state(id)) ? 'qoşulur…' : p.nick; $('i', e).innerHTML = ic(p.muted ? 'micoff' : 'mic');
      e.classList.toggle('muted', !!p.muted); e.classList.toggle('talk', v.talking(id) && !p.muted);
      e.setAttribute('aria-label', id === S.uid ? (p.muted ? 'Mikrofonunu aç' : 'Mikrofonunu bağla') : p.nick);
    });
    $('#micb').classList.toggle('on', v.joined); $('#micb').innerHTML = ic(v.joined ? 'mic' : 'micoff'); $('#micb').classList.toggle('wait', v.busy && !v.linked); $('#micb').setAttribute('aria-label', v.joined ? 'Mikrofondan düş' : 'Səsə qalx, hamı səni eşitsin');
    volume();
  }

  /* ---- domino ---- */
  X.dom = mountDomino(rid, $('#rdom'), {
    say: (t) => say(t, { sys: 1 }).catch(() => {}),
    onState: (d) => { const l = $('#dlive'); l.hidden = !d.open; l.classList.toggle('turn', d.myTurn && X.tab !== 'domino'); if (d.myTurn && X.tab !== 'domino' && !X.turn) toast('Dominoda sənin növbəndir'); X.turn = d.myTurn; },
  });
  function tab(v) {
    X.tab = v; $$('.rtabs [data-v]').forEach((b) => { b.classList.toggle('on', b.dataset.v === v); b.setAttribute('aria-selected', b.dataset.v === v); });
    $('#rch').hidden = v !== 'chat'; $('#rdom').hidden = v !== 'domino'; box.classList.toggle('dom', v === 'domino'); $('#peek').hidden = true;
    if (v === 'chat') { X.unread = 0; chat.done = false; chat.html = ''; chat(); head(); } else requestAnimationFrame(() => X.dom.fit());
  }

  X.swipe = ((d) => { const v = d > 0 ? 'domino' : 'chat'; if (X.tab !== v) { tab(v); slideIn($(v === 'chat' ? '#rch' : '#rdom'), d); } });

  /* ---- düymələr ---- */
  const ctl = (f) => { if (!canCtl()) return toast('Bu otaqda mahnını yalnız sahibi idarə edir'); return f(); };
  const H = {
    exit: async () => { if (X.dom.playing() && !(await ask('Otaqdan çıxırsan?', 'Domino oyunu gedir. Çıxsan, yerinə bot oynayacaq.', 'Çıx'))) return; await exitRoom(); if (location.hash === '#room/' + rid) go('home'); },
    max: () => box.classList.contains('min') && go('room/' + rid),
    tab: (d) => { if (box.classList.contains('min')) go('room/' + rid); tab(d.v); },
    audio: () => { setPref('audio', !prefs.audio); head(); chat.done = false; chat(); },
    unlock: () => { $('#runlock').hidden = true; X.muted = false; tapped = 1; stuck = 0; try { pl.unMute(); volume(); quiet(); pl.playVideo(); } catch (e) {} },
    retry: () => startPlayer(),
    play: () => ctl(() => { const n = X.r.now; if (!n) return; return update(at(`rooms/${rid}/now`), n.paused ? { paused: false, startAt: now() - (n.pos || 0) * 1000 } : { paused: true, pos: posOf(n) }); }),
    next: () => ctl(() => X.r.now && advance(X.r.now.vid)),
    fav: () => { const n = X.r.now; if (!n) return; const was = !!S.favs?.[n.vid]; return set(at(`favs/${S.uid}/${n.vid}`), was ? null : { title: n.title, ts: serverTimestamp() }).then(() => { toast(was ? 'Sevimlilərdən çıxarıldı' : 'Sevimlilərə əlavə olundu'); if (!was) H.react(); }); },
    vote: (d) => { const q = queue().find((x) => x.key === d.k); if (q) return set(at(`roomlive/${rid}/votes/${q.key}/${S.uid}`), q.my ? null : 1); },
    react: () => set(at(`roomlive/${rid}/react/${S.uid}`), { e: prefs.react, ts: serverTimestamp() }),
    song: () => { if (stn) return toast('Burada mahnılar özü növbə ilə gedir. Öz mahnın üçün otaq aç.'); if (!canAdd()) return toast('Bu otaqda mahnını yalnız sahibi əlavə edir'); openPicker({ title: 'Mahnı əlavə et', nowBtn: canCtl(), recent: hist(X.r.now), onPick: add }); },
    queue: () => (stn ? stationSheet() : queueSheet()), who: () => whoSheet(), set: () => setSheet(),
    prof: (d) => openProfile(d.u), view: (d, el) => sheet(`<img class="full" src="${el.src}" alt="Şəkil">`, { cls: 'viewer', label: 'Şəkil' }),
    mention: () => { const ms = members(X.r).filter((m) => m.uid !== S.uid); if (!ms.length) return toast('Otaqda hələ səndən başqa heç kim yoxdur'); const s = sheet(`<h2>Kimi qeyd edək?</h2><div class="rows">${ms.map((m) => `<button class="row" data-n="${esc(mkey(m.n))}">${av(m)}<b>${esc(m.n)}</b></button>`).join('')}</div>`, { label: 'Qeyd et' }); s.body.onclick = (e) => { const b = e.target.closest('[data-n]'); if (!b) return; s.close(); form.t.value = (form.t.value + ' @' + b.dataset.n + ' ').trimStart(); setTimeout(() => form.t.focus(), 60); }; },
    img: () => pickFile(async (f) => { try { const img = await shrink(f); tab('chat'); await say('Şəkil', { img }); } catch (e) { if (typeof e === 'string') toast(e); } }),
    inv: () => invSheet(),
    pick: (d) => { // dostun şəklinə toxunanda: Dəvət et / Bağla
      const u = S.online[d.u] || S.fr?.[d.u] || { nick: '…' }, was = X.inv?.has(d.u), s = sheet(`<div class="ivh">${av(u, 'xl ring')}<div><b>${esc(u.nick)}</b><small>${S.online[d.u] ? 'Onlayn' : lastSeen(S.fr?.[d.u])}</small></div></div><button class="ivb" data-y>${was ? 'Yenidən dəvət et' : 'Dəvət et'}</button><button class="ivb" data-a="close">Bağla</button>`, { cls: 'ivs prof', label: 'Dəvət' });
      const bg = document.createElement('div'); bg.className = 'pbg'; $('.panel', s.el).prepend(bg); blurInto(bg, u);
      $('[data-y]', s.el).onclick = async () => { s.close(); if (await sendInv(d.u)) chat(); };
    },
    share: () => shareLink((first.cinema?'Çayxanada birlikdə film izləyək: ':'Çayxanada birlikdə dinləyək: ') + (X.r.now?.title || ''), `${location.origin}/#room/${rid}`),
    mic: async () => { if (X.voice.joined) return X.voice.leave(); if (await X.voice.join(false)) toast('Səsdəsən, otaqdakılar səni eşidir'); }, mute: () => (X.voice.joined ? X.voice.mute() : null),
  };
  const setAcc = (v) => X.r.owner === S.uid && ACC[v] && update(at(`rooms/${rid}/cfg`), { acc: v, picked: true }).then(() => toast(ACC[v][2]));
  const sendInv = async (u) => { const ok = await invite(u, rid, X.r.now); if (ok && !X.r.banned?.[u]) (X.inv ||= new Set()).add(u); return ok; };
  async function add(v, play) {
    try {
      const n = X.r.now;
      if (play || !n) { await set(at(`rooms/${rid}/now`), track(v, hist(n))); if (!play) return; toast('Oxunur: ' + v.title.slice(0, 40)); }
      else { await push(at(`rooms/${rid}/queue`), { vid: v.vid, title: v.title.slice(0, 140), ch: v.ch || '', by: S.me.nick, byUid: S.uid, ts: serverTimestamp() }); toast('Növbəyə əlavə olundu'); }
    } catch (e) { fail(e); }
  }
  X.add = add; sub(on('addsong', (v) => (canAdd() ? add(v) : toast(stn ? 'Burada mahnılar özü növbə ilə gedir. Öz mahnın üçün otaq aç.' : 'Bu otaqda mahnını yalnız sahibi əlavə edir'))));
  function liveSheet(s, draw) { const f = () => draw(); s.sub(on('roomx', f)); s.sub(on('people', f)); draw(); }
  function stationSheet() {
    const s = sheet('', { label: 'Mahnı növbəsi' });
    liveSheet(s, () => { const n = X.r.now; s.body.innerHTML = `<h2>${stn.n}</h2><p class="hint">Mahnılar özü növbə ilə gedir, hamı eyni anda eşidir.</p><div class="rows">${n ? `<div class="row cur"><img class="th" src="${thumb(n.vid)}" alt=""><div><b class="t2">${esc(n.title)}</b><small>İndi oxunur</small></div>${S.admin ? `<button class="ib" data-r4="${esc(n.vid)}" aria-label="Siyahıdan sil">${ic('trash')}</button>` : ''}</div>` : ''}${stationNext(rid, 12).map((x) => `<div class="row"><img class="th" src="${thumb(x.v)}" alt="" loading="lazy"><div><b class="t2">${esc(x.t)}</b><small>${mmss(x.d)}</small></div>${S.admin ? `<button class="ib" data-r4="${esc(x.v)}" aria-label="Siyahıdan sil">${ic('trash')}</button>` : ''}</div>`).join('') || '<p class="empty">Mahnılar hazırlanır.</p>'}</div>`; });
    s.body.onclick = async (e) => { const b = e.target.closest('[data-r4]'); if (b && await ask('Mahnı siyahıdan silinsin?', 'Bu otaqda bir də oxunmayacaq.', 'Sil', true)) dropSong(rid, b.dataset.r4).then(() => setTimeout(() => emit('roomx'), 300)).catch(fail); };
  }
  function queueSheet() {
    const s = sheet('', { label: 'Mahnı növbəsi' });
    liveSheet(s, () => { const q = queue(), n = X.r.now; s.body.innerHTML = `<h2>Növbə</h2><p class="hint">Oxa bas, səs ver: ən çox səs alan mahnı birinci oxunur.</p><button class="btn wide" data-r2="song">${ic('plus')}Mahnı əlavə et</button><div class="rows">${n ? `<div class="row cur"><img class="th" src="${thumb(n.vid)}" alt=""><div><b class="t2">${esc(n.title)}</b><small>İndi oxunur · ${esc(n.by || 'Avto')}</small></div>${canCtl() ? `<button class="ib" data-r2="play" aria-label="${n.paused ? 'Oxut' : 'Dayandır'}">${ic(n.paused ? 'play' : 'pause')}</button><button class="ib" data-r2="next" aria-label="Növbəti mahnı">${ic('skip')}</button>` : ''}</div>` : ''}${q.map((x) => `<div class="row"><img class="th" src="${thumb(x.vid)}" alt="" loading="lazy"><div><b class="t2">${esc(x.title)}</b><small>${esc(x.by)}</small></div>${voteBtn(x).replace('data-r=', 'data-r2=')}${canCtl() ? `<button class="ib" data-r2="now" data-k="${esc(x.key)}" aria-label="İndi oxut">${ic('play')}</button>` : ''}${canCtl() || x.byUid === S.uid ? `<button class="ib" data-r2="del" data-k="${esc(x.key)}" aria-label="Növbədən çıxar">${ic('x')}</button>` : ''}</div>`).join('') || '<p class="empty">Növbə boşdur. Mahnı bitəndə oxşar mahnı özü seçiləcək.</p>'}</div>`; });
    s.body.onclick = async (e) => { const b = e.target.closest('[data-r2]'); if (!b) return; const q = queue().find((x) => x.key === b.dataset.k); if (['song', 'play', 'next'].includes(b.dataset.r2)) return void H[b.dataset.r2]()?.catch?.(fail); if (!q) return; try { if (b.dataset.r2 === 'vote') return void await H.vote({ k: q.key }); if (b.dataset.r2 === 'now') { await set(at(`rooms/${rid}/now`), track(q, hist(X.r.now))); } await remove(at(`rooms/${rid}/queue/${q.key}`)); remove(at(`roomlive/${rid}/votes/${q.key}`)).catch(() => {}); } catch (x) { fail(x); } };
  }
  function whoSheet() {
    const s = sheet('', { cls: 'side', label: 'Otaqdakılar' });
    liveSheet(s, () => { const ms = members(X.r); s.body.innerHTML = `<h2>Otaqdakılar <em>${ms.length}</em></h2><div class="rows">${ms.map((m) => { const vp = X.voice.peers[m.uid], f = S.friends[m.uid], me = m.uid === S.uid; return `<div class="row"><button class="rowb" data-w="prof" data-u="${esc(m.uid)}">${av(m)}<div><b>${esc(m.n)}${m.uid === X.r.owner ? ic('crown', 'own') : ''}</b><small>${me ? 'Sən' : vp ? (vp.muted ? 'Səsdə, mikrofonu bağlı' : 'Danışır') : 'Dinləyir'}</small></div></button>${me ? '' : f === 'ok' ? '' : f === 'sent' ? `<span class="ib off" title="Təklif göndərilib">${ic('wait')}</span>` : `<button class="ib" data-w="add" data-u="${esc(m.uid)}" data-n="${esc(m.n)}" aria-label="Dost əlavə et">${ic('addu')}</button>`}${!me && owner() ? `<button class="ib" data-w="kick" data-u="${esc(m.uid)}" data-n="${esc(m.n)}" aria-label="Otaqdan qov" title="Otaqdan qov">${ic('out')}</button>` : ''}</div>`; }).join('')}</div><button class="btn wide ghost" data-w="inv">${ic('addu')}Dost dəvət et</button>`; });
    s.body.onclick = async (e) => { const b = e.target.closest('[data-w]'); if (!b) return; const { w, u, n } = b.dataset; if (w === 'prof') openProfile(u); if (w === 'add') addFriend(u); if (w === 'inv') invSheet();
      if (w !== 'kick' || !await ask(`${n} otaqdan qovulsun?`, 'Yalnız otaq sahibi yenidən dəvət etsə, bu otağa qayıda bilər.', 'Otaqdan qov', true)) return;
      if (X.dead || !owner() || !X.r.members?.[u]) return;
      update(at('rooms/' + rid), { [`banned/${u}`]: true, [`members/${u}`]: null }).catch(fail);
    };
  }
  function invSheet() {
    const s = sheet('', { label: 'Dost dəvət et' }); 
    liveSheet(s, () => { const fr = guests(); s.body.innerHTML = `<h2>Dostlarını çağır</h2><button class="btn wide" data-r3="link">${ic('share')}Otağın linkini göndər</button><div class="rows">${fr.map((f) => { const u = S.online[f] || S.fr?.[f] || { nick: '…' }, d = X.inv?.has(f); return `<div class="row">${av(u, '', S.online[f] ? 'on' : '')}<div><b>${esc(u.nick)}</b><small>${S.online[f] ? 'Onlayn' : 'Oflayn'}</small></div><button class="btn sm ${d ? 'ghost' : ''}" data-r3="inv" data-u="${esc(f)}" ${d ? 'disabled' : ''}>${d ? 'Göndərildi' : X.r.banned?.[f] ? 'Yenidən dəvət et' : 'Dəvət et'}</button></div>`; }).join('') || '<p class="empty">Burada dostların görünəcək. Hələlik linki WhatsApp-da paylaşa bilərsən.</p>'}</div>`; });
    s.body.onclick = async (e) => { const b = e.target.closest('[data-r3]'); if (!b) return; if (b.dataset.r3 === 'link') return H.share(); b.disabled = true; if (await sendInv(b.dataset.u)) emit('roomx'); else b.disabled = false; };
  }
  function setSheet() {
    const s = sheet('', { label: 'Otaq ayarları' });
    liveSheet(s, () => { const c = X.r.cfg || {}, me = X.r.owner === S.uid, a = accOf(X.r), sg = (k, o) => `<div class="seg">${o.map(([v, l]) => `<button class="seg-b ${(c[k] || 'all') === v ? 'on' : ''}" data-c="${k}" data-v="${v}" ${me ? '' : 'disabled'}>${l}</button>`).join('')}</div>`;
      if (s.body.contains(document.activeElement) && document.activeElement.type === 'range') return;
      s.body.innerHTML = `<h2>Otaq ayarları</h2>${stn ? '<p class="hint">Bu otaq həmişə hamıya açıqdır.</p>' : `${me ? '' : '<p class="hint">Qaydaları yalnız otağın sahibi dəyişə bilər.</p>'}<h3>Kim qoşula bilər?</h3><div class="acc">${Object.entries(ACC).map(([k, v]) => `<button data-c="acc" data-v="${k}" class="${a === k ? 'on' : ''}" ${me ? '' : 'disabled'} aria-pressed="${a === k}">${ic(v[0])}<span>${v[1]}</span></button>`).join('')}</div>
      <h3>Mahnı əlavə etmək</h3>${sg('add', [['all', 'Hamı'], ['owner', 'Yalnız sahibi']])}<h3>Dayandırmaq və keçmək</h3>${sg('ctl', [['all', 'Hamı'], ['owner', 'Yalnız sahibi']])}`}
      <div class="card list">${stn ? '' : `<label class="li"><span><b>Avto davam</b><small>Növbə bitəndə oxşar mahnı seçilsin</small></span><input type="checkbox" class="sw" data-c="auto" ${c.auto !== false ? 'checked' : ''} ${me ? '' : 'disabled'}></label>`}
      <label class="li"><span><b>Danışanları eşit</b><small>Kimsə səsə qalxanda səni də qoşur</small></span><input type="checkbox" class="sw" data-c="hear" ${prefs.hear ? 'checked' : ''}></label>
      <label class="li"><span><b>Mahnının səsi</b><small>Yalnız sənin telefonunda</small></span><input type="range" min="0" max="100" value="${prefs.vol}" data-c="vol"></label></div>
      ${!stn && (me || S.admin) ? '<button class="btn wide red" data-c="kill">Otağı hamı üçün bağla</button>' : ''}`; });
    s.body.addEventListener('input', (e) => { if (e.target.dataset.c === 'vol') { setPref('vol', +e.target.value); volume(); } });
    s.body.addEventListener('change', (e) => { if (e.target.dataset.c === 'hear') setPref('hear', e.target.checked); if (e.target.dataset.c === 'auto') set(at(`rooms/${rid}/cfg/auto`), e.target.checked).catch(fail); });
    s.body.addEventListener('click', async (e) => { const b = e.target.closest('button[data-c]'); if (!b) return; const { c, v } = b.dataset; if (c === 'acc') return setAcc(v)?.catch(fail); if (c === 'kill') { if (await ask('Otaq bağlansın?', 'Hamı otaqdan çıxacaq, söhbət silinəcək.', 'Bağla', true)) { await wipe(rid); } return; } set(at(`rooms/${rid}/cfg/${c}`), v).catch(fail); });
  }
  box.onclick = async (e) => { if (box.classList.contains('min') && !e.target.closest('.ib')) return H.max(); const b = e.target.closest('[data-r]'); if (!b) return; try { await H[b.dataset.r]?.(b.dataset, b); } catch (x) { fail(x); } };
  box.onmousedown = (e) => { if (e.target.closest('[data-keep]')) e.preventDefault(); };
  sub(on('people', () => { chat(); })); sub(on('favs', () => { head(); chat(); })); sub(on('prefs', (k) => k === 'hideWhere' && update(at('online/' + S.uid), { room: prefs.hideWhere ? null : rid }).catch(() => {})));
  // hər dəqiqə: otaqda keçən vaxt və dostlarla birlikdə keçən vaxt (profil statistikası)
  const mins = setInterval(() => { if (!members(X.r).some((m) => m.uid === S.uid)) return; set(at(`users/${S.uid}/stats/rmin`), increment(1)).catch(() => {}); for (const m of members(X.r)) if (S.friends[m.uid] === 'ok') update(at(`visits/${m.uid}/${S.uid}`), { t: increment(1) }).catch(() => {}); }, 60e3); sub(() => clearInterval(mins));
  if (!first.cinema && first.now) X.notes.push({ ts: now() - 1, k: 'now', vid: first.now.vid, title: first.now.title, by: first.now.by });
  // daimi otaq heç vaxt silinmir: hamı çıxıbsa, qalan köhnə domino masasını yığ
  if (stn && !members(first).some((m) => m.uid !== S.uid)) get(at('tables/rm_' + rid)).then((t) => { if (t.exists() && !Object.values(t.val().seats || {}).some((x) => x?.uid === S.uid) && !X.dead) remove(at('tables/rm_' + rid)); }).catch(() => {});
  X.notes.push({ ts: now(), k: 'join', m: { uid: S.uid, n: S.me.nick, p: S.me.photoId } });
  chat.done = false; head(); chat(); emit('home');
}

export async function wipe(rid) { // otağı və ona aid hər şeyi sil
  await remove(at('roomchat/' + rid)).catch(() => {}); await remove(at('tables/rm_' + rid)).catch(() => {}); await remove(at(`roomlive/${rid}/votes`)).catch(() => {});
  await remove(at('rooms/' + rid));
}
export function minimize() { if (!R) return; box.classList.add('min'); barColor(); document.body.classList.remove('inroom'); document.body.classList.add('hasmini'); }
export async function exitRoom(gone = false) {
  const X = R; if (!X) return; R = null; X.dead = true;
  X.subs.forEach((f) => { try { f(); } catch (e) {} });
  try { X.pl?.destroy(); } catch (e) {}
  box.hidden = true; barColor(); document.body.classList.remove('inroom', 'hasmini');
  const v = X.voice?.destroy(), d = X.dom?.destroy(); box.innerHTML = ''; emit('home');
  await Promise.all([v, d]).catch(() => {});
  if (S.uid) update(at('online/' + S.uid), { room: null }).catch(() => {});
  if (gone) return;
  const m = at(`rooms/${X.rid}/members/${S.uid}`); onDisconnect(m).cancel().catch(() => {});
  try {
    const left = members(X.r).filter((x) => x.uid !== S.uid);
    if (X.r.owner !== S.uid) { await remove(m); if (!left.length) cleanChat(X.rid, now()); }
    else if (!left.length || X.r.cinema?.mode==='live') await wipe(X.rid); // son adam çıxanda otaq yığılır
    else await update(at('rooms/' + X.rid), { owner: left[0].uid, ownerNick: left[0].n, [`members/${S.uid}`]: null });
  } catch (e) { remove(m).catch(() => {}); }
}
