/**
 * Live Spectator Mode — phone side. Composites exactly what the phone shows (camera feed + transparent
 * three.js layer + DOM labels) into one 2D canvas, captures it as a video track and streams it
 * peer-to-peer (WebRTC, LAN) to the laptop. GPT Live's audio track is relayed on the same connection.
 * No extra OpenAI session; signalling is a tiny mailbox on our own backend.
 */

/** The 8th Wall loop calls this right after rendering (WebGL buffers are only readable then). */
export const spectatorHook: { tick: null | (() => void) } = { tick: null };

/** Fixed at page load: the R3F canvases keep their buffer readable only when mirroring. */
export const SPECTATING = !!spectateRoomFromUrl();

export const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const MAX_EDGE = 1280;
const FRAME_MS = 1000 / 30;

export function spectateRoomFromUrl(): string | null {
  const q = new URLSearchParams(window.location.search).get('spectate');
  if (q && /^[a-z0-9]{6,32}$/.test(q)) { sessionStorage.setItem('ar.spectate', q); return q; }
  return sessionStorage.getItem('ar.spectate');
}

export function waitIce(pc: RTCPeerConnection, ms = 2500): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(res, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}

export const api = (room: string, path = '', body?: unknown) =>
  fetch(`/api/ar/spectate/${room}${path}`, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export type SenderStatus = 'waiting' | 'connecting' | 'live' | 'relay' | 'error';
export interface SpectatorMeta { title?: string; caption?: string; track?: string; live?: string }

const RELAY_MS = 1000 / 12;
const RELAY_EDGE = 960;

export class SpectatorSender {
  private out = document.createElement('canvas');
  private ctx = this.out.getContext('2d')!;
  private small = document.createElement('canvas');
  private stream: MediaStream | null = null;
  private pc: RTCPeerConnection | null = null;
  private audioTx: RTCRtpTransceiver | null = null;
  private dc: RTCDataChannel | null = null;
  private offerV = 0; private answered = false; private lastWant = -1;
  private last = 0; private lastXr = 0; private raf = 0; private poll = 0; private stopped = false;
  private relayed: MediaStreamTrack | null = null;
  private relayBusy = false; private lastRelay = 0; private relayOk = 0; private relayErrLogged = false;
  private rtcLive = false; private offeredAt = 0; private viewers = 1;
  status: SenderStatus = 'waiting';

  constructor(private room: string, private o: { getAudio: () => MediaStream | null; getMeta: () => SpectatorMeta; onStatus: (s: SenderStatus) => void }) {
    this.size();
    this.ctx.fillStyle = '#000'; this.ctx.fillRect(0, 0, this.out.width, this.out.height);
    // Safari only emits captureStream frames for canvases that are in the document.
    Object.assign(this.out.style, { position: 'fixed', left: '0', top: '0', width: '2px', height: '2px', opacity: '0.01', pointerEvents: 'none', zIndex: '-1' });
    document.body.appendChild(this.out);
    try {
      const cs = (this.out as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream;
      if (typeof cs === 'function' && typeof RTCPeerConnection === 'function') {
        this.stream = cs.call(this.out, 30);
        const vt = this.stream.getVideoTracks()[0];
        if (vt && 'contentHint' in vt) (vt as MediaStreamTrack & { contentHint: string }).contentHint = 'motion';
      }
    } catch (e) { this.log(`captureStream failed: ${String(e)}`); }
    this.log(`start ${navigator.userAgent.slice(0, 120)} · captureStream=${!!this.stream} · ${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio}`);
    spectatorHook.tick = () => { this.lastXr = performance.now(); this.tick(); };
    const loop = () => { this.raf = requestAnimationFrame(loop); if (performance.now() - this.lastXr > 250) this.tick(); };
    this.raf = requestAnimationFrame(loop);
    this.poll = window.setInterval(() => void this.signal(), 1000);
    void this.signal();
  }

  /** Remote debug line (memory-only on our backend; visible on the laptop viewer). */
  log(msg: string) { void api(this.room, '/log', { msg }).catch(() => undefined); }

  private setStatus(s: SenderStatus) { if (s !== this.status) { this.status = s; this.o.onStatus(s); } }
  private refreshStatus() { this.setStatus(this.rtcLive ? 'live' : this.relayOk && performance.now() - this.relayOk < 3000 ? 'relay' : this.pc ? 'connecting' : 'waiting'); }

  private size() {
    const w = window.innerWidth, h = window.innerHeight, k = Math.min(window.devicePixelRatio || 1, MAX_EDGE / Math.max(w, h));
    const W = Math.round(w * k) & ~1, H = Math.round(h * k) & ~1;
    if (this.out.width !== W || this.out.height !== H) { this.out.width = W; this.out.height = H; }
    return k;
  }

  /** Draw one composited frame: background feed, 3D layer, then labels — at the positions the phone shows them. */
  tick() {
    const now = performance.now();
    if (this.stopped || now - this.last < FRAME_MS) return;
    this.last = now;
    const k = this.size(), c = this.ctx, W = this.out.width, H = this.out.height;
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    const root = document.querySelector('.ar-root'); if (!root) return;
    const xr = root.querySelector<HTMLCanvasElement>('canvas.ar-xr8-canvas');
    const video = root.querySelector<HTMLVideoElement>('video.ar-video');
    try {
      if (xr) { const r = xr.getBoundingClientRect(); c.drawImage(xr, r.left * k, r.top * k, r.width * k, r.height * k); }
      else if (video && video.videoWidth) {
        const r = video.getBoundingClientRect(), vw = video.videoWidth, vh = video.videoHeight;
        const s = Math.max(r.width / vw, r.height / vh), sw = r.width / s, sh = r.height / s;
        c.save();
        if (video.classList.contains('mirror')) { c.translate(W, 0); c.scale(-1, 1); }
        c.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, r.left * k, r.top * k, r.width * k, r.height * k);
        c.restore();
      }
      root.querySelectorAll<HTMLCanvasElement>('canvas:not(.ar-xr8-canvas)').forEach((g) => {
        const r = g.getBoundingClientRect(); if (r.width > 0) c.drawImage(g, r.left * k, r.top * k, r.width * k, r.height * k);
      });
      root.querySelectorAll<HTMLElement>('.ar-label').forEach((el) => {
        const r = el.getBoundingClientRect(); if (r.width < 1 || r.bottom < 0 || r.top > window.innerHeight) return;
        const text = el.innerText.trim(); if (!text) return;
        const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize) || 14;
        const scale = r.height / (el.offsetHeight || r.height);
        c.fillStyle = 'rgba(6,12,20,.55)'; c.strokeStyle = 'rgba(127,228,255,.35)'; c.lineWidth = 1;
        c.beginPath();
        if (c.roundRect) c.roundRect(r.left * k, r.top * k, r.width * k, r.height * k, 8 * scale * k); else c.rect(r.left * k, r.top * k, r.width * k, r.height * k);
        c.fill(); c.stroke();
        c.fillStyle = cs.color || '#eafcff'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `600 ${fs * scale * k}px -apple-system, "SF Pro Text", Inter, sans-serif`;
        c.fillText(text, (r.left + r.width / 2) * k, (r.top + r.height / 2) * k);
      });
    } catch (e) { if (!this.relayErrLogged) { this.relayErrLogged = true; this.log(`draw error: ${String(e)}`); } }
    const vt = this.stream?.getVideoTracks()[0] as (MediaStreamTrack & { requestFrame?: () => void }) | undefined;
    vt?.requestFrame?.();
    if (!this.rtcLive) this.relay(now);
  }

  /** Fallback path that always works on the LAN: JPEG frames over HTTPS to our backend → MJPEG on the laptop. */
  private relay(now: number) {
    if (this.relayBusy || now - this.lastRelay < (this.viewers > 0 ? RELAY_MS : 1000)) return;
    this.relayBusy = true; this.lastRelay = now;
    const k = Math.min(1, RELAY_EDGE / Math.max(this.out.width, this.out.height));
    const sc = this.small; sc.width = Math.round(this.out.width * k); sc.height = Math.round(this.out.height * k);
    sc.getContext('2d')!.drawImage(this.out, 0, 0, sc.width, sc.height);
    sc.toBlob((blob) => {
      if (!blob || this.stopped) { this.relayBusy = false; return; }
      fetch(`/api/ar/spectate/${this.room}/frame`, { method: 'POST', headers: { 'content-type': 'image/jpeg', 'x-meta': encodeURIComponent(JSON.stringify(this.o.getMeta())) }, body: blob })
        .then(async (r) => { if (r.ok) { this.viewers = ((await r.json()) as { viewers?: number }).viewers ?? 1; if (!this.relayOk) this.log('relay: first frame delivered'); this.relayOk = performance.now(); } else if (!this.relayErrLogged) { this.relayErrLogged = true; this.log(`relay http ${r.status}`); } })
        .catch((e) => { if (!this.relayErrLogged) { this.relayErrLogged = true; this.log(`relay error ${String(e)}`); } })
        .finally(() => { this.relayBusy = false; this.refreshStatus(); });
    }, 'image/jpeg', 0.6);
  }

  private async offer() {
    this.pc?.close(); this.pc = null; this.rtcLive = false;
    if (!this.stream) return; // no captureStream: relay only
    const pc = new RTCPeerConnection(ICE); this.pc = pc; this.answered = false; this.offeredAt = performance.now();
    const vt = this.stream.getVideoTracks()[0]!;
    pc.addTrack(vt, this.stream);
    this.audioTx = pc.addTransceiver('audio', { direction: 'sendonly' }); this.relayed = null;
    this.dc = pc.createDataChannel('meta');
    pc.oniceconnectionstatechange = () => this.log(`ice ${pc.iceConnectionState}`);
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState; if (pc !== this.pc) return;
      this.log(`webrtc ${s}`);
      this.rtcLive = s === 'connected';
      if (s === 'connected') void this.boostBitrate(pc);
      this.refreshStatus();
    };
    await pc.setLocalDescription(await pc.createOffer());
    await waitIce(pc);
    const cands = (pc.localDescription?.sdp.match(/a=candidate:[^\r\n]*/g) ?? []).map((l) => l.split(' ').slice(4, 8).join(' '));
    this.log(`offer with ${cands.length} candidates: ${cands.slice(0, 6).join(' | ')}`);
    const r = await api(this.room, '/offer', { sdp: pc.localDescription!.sdp });
    this.offerV = ((await r.json()) as { v: number }).v;
    this.refreshStatus();
  }

  private async boostBitrate(pc: RTCPeerConnection) {
    try {
      const s = pc.getSenders().find((x) => x.track?.kind === 'video'); if (!s) return;
      const p = s.getParameters(); if (!p.encodings?.length) p.encodings = [{}];
      p.encodings[0]!.maxBitrate = 3_500_000; p.encodings[0]!.maxFramerate = 30;
      await s.setParameters(p);
    } catch { /* optional */ }
  }

  private busy = false;
  private async signal() {
    if (this.stopped || this.busy) return;
    this.busy = true;
    try {
      const st = (await (await api(this.room)).json()) as { offerV: number; answerV: number; answerSdp: string | null; want: number };
      const stuck = this.pc && !this.rtcLive && this.answered && performance.now() - this.offeredAt > 20000;
      if (st.want !== this.lastWant || (!this.pc && this.stream) || stuck) { this.lastWant = st.want; await this.offer(); return; }
      if (!this.answered && st.answerV === this.offerV && st.answerSdp && this.pc) {
        this.answered = true;
        await this.pc.setRemoteDescription({ type: 'answer', sdp: st.answerSdp });
        this.log('answer applied');
      }
      const a = this.o.getAudio()?.getAudioTracks()[0] ?? null;
      if (a !== this.relayed && this.audioTx) { this.relayed = a; await this.audioTx.sender.replaceTrack(a).catch(() => undefined); }
      if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify(this.o.getMeta()));
      this.refreshStatus();
    } catch (e) { this.log(`signal error ${String(e)}`); } finally { this.busy = false; }
  }

  stop() {
    this.stopped = true; spectatorHook.tick = null;
    cancelAnimationFrame(this.raf); clearInterval(this.poll);
    this.pc?.close(); this.pc = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.out.remove();
  }
}
