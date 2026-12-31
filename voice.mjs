// Otaqda səs: danışan mikrofona qalxır, otaqdakıların hamısı qoşulmadan eşidir. WebRTC, telefonlar arası.
import { S, on, at, set, push, remove, onValue, onChildAdded, onDisconnect, serverTimestamp, token, toast, prefs } from './core.mjs';

export const MAX_VOICE = 6, MAX_ALL = 40;
let ice = null, iceAt = 0, iceOk = false;
export async function getIce() {
  if (ice && Date.now() - iceAt < (iceOk ? 6 * 3600e3 : 30e3)) return ice; // server cavab verməyibsə, tez yenidən soruş
  const def = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  try { const j = await (await fetch('/api/turn', { headers: { Authorization: 'Bearer ' + await token() } })).json(); iceOk = !!j.turn; ice = j.iceServers?.length ? j.iceServers : def; } catch (e) { iceOk = false; ice = def; }
  iceAt = Date.now(); return ice;
}
export const speaks = (p) => !!p && p.spk !== false;
export function mountVoice(rid, { onChange = () => {}, sink }) {
  const base = `voice/${rid}`;
  let cinemaMuted=false;
  let peers = {}, pcs = {}, wait = {}, tries = {}, local = null, mode = '', muted = false, cam = false, sid = null, servers = [], offSig = null, busy = false, loud = {}, lt = null, dead = false, up = false, again = null;
  const change = () => { if (!dead) onChange(api); };
  const send = (to, type, data) => push(at(`${base}/sig/${to}`), { from: S.uid, sid, type, data: JSON.parse(JSON.stringify(data)), ts: serverTimestamp() }).catch(() => {});
  const drop = (id) => { const p = pcs[id]; if (!p) return; p.pc.onconnectionstatechange = null; try { p.pc.close(); } catch (e) {} p.audio?.remove(); delete pcs[id]; delete wait[id]; delete loud[id]; };
  function link(id, rsid, offer = false) {
    if (pcs[id]) { if (pcs[id].sid === rsid) return pcs[id]; drop(id); }
    const pc = new RTCPeerConnection({ iceServers: servers }), p = pcs[id] = { pc, sid: rsid, stream: null, audio: null };
    local?.getTracks().forEach((t) => { const s = pc.addTrack(t, local), q = s.getParameters(); q.encodings = [{ ...(q.encodings?.[0] || {}), maxBitrate: t.kind === 'video' ? 180000 : 40000 }]; s.setParameters(q).catch(() => {}); });
    if (offer && !local) pc.addTransceiver('audio', { direction: 'recvonly' });
    if (offer && !cam) pc.addTransceiver('video', { direction: 'recvonly' });
    pc.onicecandidate = (e) => e.candidate && send(id, 'ice', e.candidate.toJSON());
    pc.ontrack = (e) => {
      p.stream ||= new MediaStream(); if (!p.stream.getTracks().includes(e.track)) p.stream.addTrack(e.track);
      if (e.track.kind === 'audio') { p.audio ||= Object.assign(document.createElement('audio'), { autoplay: true, muted: cinemaMuted }); p.audio.srcObject = new MediaStream([e.track]); sink.append(p.audio); p.audio.play().catch(() => {}); }
      change();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') tries[id] = 0;
      if (pc.connectionState === 'failed') { drop(id); tries[id] = (tries[id] || 0) + 1; if (tries[id] <= 3) setTimeout(call, 1500 * tries[id]); else if (speaks(peers[id])) toast('Səs bağlantısı alınmadı: ' + (peers[id]?.nick || '')); }
      change();
    };
    return p;
  }
  // uid-i böyük olan zəng edir; iki dinləyici arasında bağlantı qurulmur
  async function call() {
    if (!mode) return;
    for (const [id, r] of Object.entries(peers)) {
      if (id >= S.uid || pcs[id]?.sid === r.sid || (mode === 'listen' && !speaks(r))) continue;
      try { const { pc } = link(id, r.sid, true), o = await pc.createOffer(); await pc.setLocalDescription(o); send(id, 'offer', { type: o.type, sdp: o.sdp }); } catch (e) { console.warn('voice', e); }
    }
  }
  async function signal(m) {
    if (!mode || !m?.from || m.from === S.uid) return;
    try {
      if (m.type === 'offer') {
        drop(m.from); const { pc } = link(m.from, m.sid); await pc.setRemoteDescription(m.data);
        const a = await pc.createAnswer(); await pc.setLocalDescription(a); send(m.from, 'answer', { type: a.type, sdp: a.sdp });
      } else {
        const p = pcs[m.from]; if (!p || p.sid !== m.sid) return;
        if (m.type === 'answer') await p.pc.setRemoteDescription(m.data);
        else { if (p.pc.remoteDescription) await p.pc.addIceCandidate(m.data).catch(() => {}); else (wait[m.from] ||= []).push(m.data); return; }
      }
      for (const c of wait[m.from] || []) pcs[m.from]?.pc.addIceCandidate(c).catch(() => {}); delete wait[m.from];
    } catch (e) { console.warn('voice', e); }
  }
  const talkers = () => Object.keys(peers).filter((x) => x !== S.uid && speaks(peers[x]));
  async function open(m, withCam) { // m: talk | listen
    let st = null;
    if (typeof RTCPeerConnection === 'undefined' || (m === 'talk' && !navigator.mediaDevices?.getUserMedia)) { if (m === 'talk') throw 'Bu telefon səsli söhbəti dəstəkləmir'; return; }
    if (m === 'talk') {
      if (talkers().length >= MAX_VOICE) throw `Eyni anda ən çox ${MAX_VOICE} nəfər danışa bilər`;
      try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: withCam ? { facingMode: 'user', width: { ideal: 240 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 20 } } : false }); }
      catch (e) { throw withCam ? 'Kameraya və mikrofona icazə verilmədi' : 'Mikrofona icazə verilmədi'; }
    } else if (Object.keys(peers).length >= MAX_ALL) return;
    servers = await getIce(); if (dead) { st?.getTracks().forEach((t) => t.stop()); return; }
    local = st; cam = !!withCam; mode = m; tries = {}; sid = Math.random().toString(36).slice(2, 9); st?.getAudioTracks().forEach((t) => { t.enabled = !muted; });
    const mine = at(`${base}/peers/${S.uid}`), sig = at(`${base}/sig/${S.uid}`);
    await remove(sig); onDisconnect(mine).remove(); onDisconnect(sig).remove();
    offSig = onChildAdded(sig, (s) => { signal(s.val()); remove(s.ref).catch(() => {}); });
    await set(mine, { nick: S.me.nick, ph: S.me.photoId || null, muted: m === 'talk' ? muted : true, cam, sid, spk: m === 'talk', ts: serverTimestamp() });
    up = true; clearInterval(lt); lt = setInterval(levels, 300); call();
  }
  async function shut() {
    mode = ''; up = false; clearInterval(lt); loud = {}; offSig?.(); offSig = null; Object.keys(pcs).forEach(drop);
    local?.getTracks().forEach((t) => t.stop()); local = null; cam = false;
    await Promise.all([remove(at(`${base}/peers/${S.uid}`)), remove(at(`${base}/sig/${S.uid}`))]).catch(() => {});
  }
  // bütün keçidlər növbə ilə: eyni anda iki dəfə qoşulmasın
  async function run(f) { if (busy) return false; busy = true; change(); try { await f(); return true; } catch (e) { toast(typeof e === 'string' ? e : 'Səsə qoşulmaq alınmadı'); if (mode) await shut(); return false; } finally { busy = false; change(); clearTimeout(again); again = setTimeout(auto, 250); } }
  function auto() { // kimsə danışırsa dinləməyə qoşul, heç kim qalmayıbsa ayrıl
    if (dead || busy) return; const n = talkers().length && prefs.hear;
    if (up && mode && !peers[S.uid]) { const m = mode, c = cam, mu = muted; run(async () => { await shut(); muted = mu; await open(m, c); }); } // internet kəsilib qayıdıb
    else if (!mode && n) run(() => open('listen')); else if (mode === 'listen' && !n) run(shut);
  }
  function levels() {
    let ch = false; const t = Date.now();
    for (const [id, p] of Object.entries(pcs)) {
      const r = p.pc.getReceivers().find((x) => x.track?.kind === 'audio'), was = (loud[id] || 0) > t - 300;
      if ((r?.getSynchronizationSources?.()[0]?.audioLevel || 0) > 0.02) loud[id] = t + 900;
      if (was !== (loud[id] || 0) > t) ch = true;
    }
    if (ch) change();
  }
  const off = onValue(at(`${base}/peers`), (s) => { peers = s.val() || {}; Object.keys(pcs).forEach((id) => { if (!peers[id] || (peers[id].sid && peers[id].sid !== pcs[id].sid)) drop(id); }); call(); change(); clearTimeout(again); again = setTimeout(auto, 120); }, () => {});
  const offP = on('prefs', (k) => k === 'hear' && auto());
  const api = {
    cinemaMute(value) {
      cinemaMuted=value;
      for(const p of Object.values(pcs))if(p.audio)p.audio.muted=value;
    },
    get joined() { return mode === 'talk'; }, get linked() { return !!mode; }, get muted() { return muted; }, get cam() { return cam; }, get busy() { return busy; },
    get peers() { return Object.fromEntries(Object.entries(peers).filter(([, p]) => speaks(p))); }, // yalnız danışanlar
    talking: (id) => (loud[id] || 0) > Date.now(), get anyTalking() { return Object.values(loud).some((t) => t > Date.now()); },
    state: (id) => (id === S.uid ? 'connected' : pcs[id]?.pc.connectionState || 'new'), stream: (id) => (id === S.uid ? local : pcs[id]?.stream),
    join: (c = false) => run(async () => { if (mode) await shut(); muted = false; await open('talk', c); }),
    leave: () => run(async () => { muted = false; await shut(); }),
    mute() { if (mode !== 'talk') return; muted = !muted; local?.getAudioTracks().forEach((t) => { t.enabled = !muted; }); set(at(`${base}/peers/${S.uid}/muted`), muted).catch(() => {}); change(); },
    camera: () => run(async () => { const want = !cam, m = mode === 'talk' && muted; if (mode) await shut(); muted = m; await open('talk', want); }),
    async destroy() { dead = true; clearTimeout(again); off(); offP(); if (mode) await shut(); },
  };
  return api;
}
// brauzer səsi özü başlatmasa, ilk toxunuşda aç
document.addEventListener('pointerdown', () => document.querySelectorAll('#room audio').forEach((a) => a.paused && a.play().catch(() => {})), true);
