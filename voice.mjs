// Otaqda səsli (və istəyə görə kameralı) söhbət: WebRTC, birbaşa telefonlar arası, ən çox 6 nəfər.
import { S, at, get, set, push, remove, onValue, onChildAdded, onDisconnect, serverTimestamp, token, toast } from './core.mjs';

export const MAX_VOICE = 6;
let ice = null, iceAt = 0;
async function getIce() {
  if (ice && Date.now() - iceAt < 6 * 3600e3) return ice;
  const def = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  try { const j = await (await fetch('/api/turn', { headers: { Authorization: 'Bearer ' + await token() } })).json(); ice = j.iceServers?.length ? j.iceServers : def; } catch (e) { ice = def; }
  iceAt = Date.now(); return ice;
}
export function mountVoice(rid, { onChange = () => {}, sink }) {
  const base = `voice/${rid}`;
  let peers = {}, pcs = {}, wait = {}, tries = {}, local = null, joined = false, muted = false, cam = false, sid = null, servers = [], offSig = null, busy = false, level = {}, lt = null, dead = false;
  const change = () => { if (!dead) onChange(api); };
  const send = (to, type, data) => push(at(`${base}/sig/${to}`), { from: S.uid, sid, type, data: JSON.parse(JSON.stringify(data)), ts: serverTimestamp() }).catch(() => {});
  const drop = (id) => { const p = pcs[id]; if (!p) return; p.pc.onconnectionstatechange = null; try { p.pc.close(); } catch (e) {} p.audio?.remove(); delete pcs[id]; delete wait[id]; delete level[id]; };
  function link(id, rsid, offer = false) {
    if (pcs[id]) { if (pcs[id].sid === rsid) return pcs[id]; drop(id); }
    const pc = new RTCPeerConnection({ iceServers: servers }), p = pcs[id] = { pc, sid: rsid, stream: null, audio: null };
    local.getTracks().forEach((t) => { const s = pc.addTrack(t, local); if (t.kind === 'video') { const q = s.getParameters(); q.encodings = [{ ...(q.encodings?.[0] || {}), maxBitrate: 180000 }]; s.setParameters(q).catch(() => {}); } });
    if (offer && !cam) pc.addTransceiver('video', { direction: 'recvonly' });
    pc.onicecandidate = (e) => e.candidate && send(id, 'ice', e.candidate.toJSON());
    pc.ontrack = (e) => {
      p.stream ||= new MediaStream(); if (!p.stream.getTracks().includes(e.track)) p.stream.addTrack(e.track);
      if (e.track.kind === 'audio') { p.audio ||= Object.assign(document.createElement('audio'), { autoplay: true }); p.audio.srcObject = new MediaStream([e.track]); sink.append(p.audio); p.audio.play().catch(() => {}); }
      change();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') tries[id] = 0;
      if (pc.connectionState === 'failed') { drop(id); tries[id] = (tries[id] || 0) + 1; if (tries[id] <= 3) setTimeout(call, 1500 * tries[id]); else toast('Səs bağlantısı alınmadı: ' + (peers[id]?.nick || '')); }
      change();
    };
    return p;
  }
  // uid-i böyük olan zəng edir; beləcə eyni anda qoşulanda iki tərəf toqquşmur
  async function call() {
    if (!joined) return;
    for (const [id, r] of Object.entries(peers)) {
      if (id >= S.uid || pcs[id]?.sid === r.sid) continue;
      try { const { pc } = link(id, r.sid, true), o = await pc.createOffer(); await pc.setLocalDescription(o); send(id, 'offer', { type: o.type, sdp: o.sdp }); } catch (e) { console.warn('voice', e); }
    }
  }
  async function signal(m) {
    if (!joined || !m?.from || m.from === S.uid) return;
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
  async function join(withCam = false) {
    if (joined || busy) return; busy = true;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') throw 'Bu telefon səsli söhbəti dəstəkləmir';
      if (Object.keys(peers).filter((x) => x !== S.uid).length >= MAX_VOICE) throw `Səsli söhbət doludur (${MAX_VOICE} nəfər)`;
      let st;
      try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: withCam ? { facingMode: 'user', width: { ideal: 240 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 20 } } : false }); }
      catch (e) { throw withCam ? 'Kameraya və mikrofona icazə verilmədi' : 'Mikrofona icazə verilmədi'; }
      servers = await getIce(); if (dead) { st.getTracks().forEach((t) => t.stop()); return; }
      local = st; cam = withCam; joined = true; tries = {}; sid = Math.random().toString(36).slice(2, 9);
      st.getAudioTracks().forEach((t) => { t.enabled = !muted; });
      const mine = at(`${base}/peers/${S.uid}`), sig = at(`${base}/sig/${S.uid}`);
      await remove(sig); onDisconnect(mine).remove(); onDisconnect(sig).remove();
      offSig = onChildAdded(sig, (s) => { signal(s.val()); remove(s.ref).catch(() => {}); });
      await set(mine, { nick: S.me.nick, ph: S.me.photoId || null, muted, cam, sid, ts: serverTimestamp() });
      clearInterval(lt); lt = setInterval(levels, 300); call(); change();
    } catch (e) { toast(typeof e === 'string' ? e : 'Səsli söhbətə qoşulmaq alınmadı'); if (joined) await leave(); } finally { busy = false; }
  }
  async function leave() {
    joined = false; clearInterval(lt); level = {}; offSig?.(); offSig = null; Object.keys(pcs).forEach(drop);
    local?.getTracks().forEach((t) => t.stop()); local = null; cam = false; muted = false; change();
    await Promise.all([remove(at(`${base}/peers/${S.uid}`)), remove(at(`${base}/sig/${S.uid}`))]).catch(() => {});
  }
  function levels() {
    let ch = false;
    for (const [id, p] of Object.entries(pcs)) {
      const r = p.pc.getReceivers().find((x) => x.track?.kind === 'audio'), l = (r?.getSynchronizationSources?.()[0]?.audioLevel || 0) > 0.02;
      if (level[id] !== l) { level[id] = l; ch = true; }
    }
    if (ch) change();
  }
  const off = onValue(at(`${base}/peers`), (s) => { peers = s.val() || {}; Object.keys(pcs).forEach((id) => { if (!peers[id] || (peers[id].sid && peers[id].sid !== pcs[id].sid)) drop(id); }); call(); change(); }, () => {});
  const api = {
    get joined() { return joined; }, get muted() { return muted; }, get cam() { return cam; }, get peers() { return peers; }, get busy() { return busy; },
    talking: (id) => !!level[id], state: (id) => (id === S.uid ? 'connected' : pcs[id]?.pc.connectionState || 'new'),
    stream: (id) => (id === S.uid ? local : pcs[id]?.stream),
    join, leave,
    mute() { muted = !muted; local?.getAudioTracks().forEach((t) => { t.enabled = !muted; }); set(at(`${base}/peers/${S.uid}/muted`), muted).catch(() => {}); change(); },
    async camera() { const want = !cam, m = muted; if (joined) await leave(); muted = m; await join(want); },
    async destroy() { dead = true; off(); if (joined) await leave(); },
  };
  return api;
}
// brauzer səsi özü başlatmasa, ilk toxunuşda aç
document.addEventListener('pointerdown', () => document.querySelectorAll('#room audio').forEach((a) => a.paused && a.play().catch(() => {})), true);
