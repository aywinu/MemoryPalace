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

export type SenderStatus = 'waiting' | 'connecting' | 'live' | 'error';
export interface SpectatorMeta { title?: string; caption?: string; track?: string; live?: string }

export class SpectatorSender {
  private out = document.createElement('canvas');
  private ctx = this.out.getContext('2d')!;
  private stream: MediaStream;
  private pc: RTCPeerConnection | null = null;
  private audioTx: RTCRtpTransceiver | null = null;
  private dc: RTCDataChannel | null = null;
  private offerV = 0; private answered = false; private lastWant = -1;
  private last = 0; private lastXr = 0; private raf = 0; private poll = 0; private stopped = false;
  private relayed: MediaStreamTrack | null = null;
  status: SenderStatus = 'waiting';

  constructor(private room: string, private o: { getAudio: () => MediaStream | null; getMeta: () => SpectatorMeta; onStatus: (s: SenderStatus) => void }) {
    this.size();
    this.ctx.fillStyle = '#000'; this.ctx.fillRect(0, 0, this.out.width, this.out.height);
    this.stream = (this.out as HTMLCanvasElement & { captureStream(fps?: number): MediaStream }).captureStream(30);
    const vt = this.stream.getVideoTracks()[0];
    if (vt && 'contentHint' in vt) (vt as MediaStreamTrack & { contentHint: string }).contentHint = 'motion';
    spectatorHook.tick = () => { this.lastXr = performance.now(); this.tick(); };
    const loop = () => { this.raf = requestAnimationFrame(loop); if (performance.now() - this.lastXr > 250) this.tick(); };
    this.raf = requestAnimationFrame(loop);
    this.poll = window.setInterval(() => void this.signal(), 1000);
    void this.signal();
  }

  private setStatus(s: SenderStatus) { if (s !== this.status) { this.status = s; this.o.onStatus(s); } }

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
        // drei <Html distanceFactor> scales with a CSS transform; recover the on-screen size from the rect.
        const scale = r.height / (el.offsetHeight || r.height);
        c.fillStyle = 'rgba(6,12,20,.55)'; c.strokeStyle = 'rgba(127,228,255,.35)'; c.lineWidth = 1;
        c.beginPath(); c.roundRect?.(r.left * k, r.top * k, r.width * k, r.height * k, 8 * scale * k); c.fill(); c.stroke();
        c.fillStyle = cs.color || '#eafcff'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `600 ${fs * scale * k}px -apple-system, "SF Pro Text", Inter, sans-serif`;
        c.fillText(text, (r.left + r.width / 2) * k, (r.top + r.height / 2) * k);
      });
    } catch { /* a source not ready this frame */ }
    const vt = this.stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void };
    vt?.requestFrame?.();
  }

  private async offer() {
    this.pc?.close();
    const pc = new RTCPeerConnection(ICE); this.pc = pc; this.answered = false;
    const vt = this.stream.getVideoTracks()[0]!;
    pc.addTrack(vt, this.stream);
    this.audioTx = pc.addTransceiver('audio', { direction: 'sendonly' }); this.relayed = null;
    this.dc = pc.createDataChannel('meta');
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState; if (pc !== this.pc) return;
      if (s === 'connected') { this.setStatus('live'); void this.boostBitrate(pc); }
      else if (s === 'failed' || s === 'closed') { this.setStatus('waiting'); this.lastWant = -1; }
    };
    this.setStatus('connecting');
    await pc.setLocalDescription(await pc.createOffer());
    await waitIce(pc);
    const r = await api(this.room, '/offer', { sdp: pc.localDescription!.sdp });
    this.offerV = ((await r.json()) as { v: number }).v;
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
      if (st.want !== this.lastWant || !this.pc) { this.lastWant = st.want; await this.offer(); return; }
      if (!this.answered && st.answerV === this.offerV && st.answerSdp && this.pc) {
        this.answered = true;
        await this.pc.setRemoteDescription({ type: 'answer', sdp: st.answerSdp });
      }
      // Relay GPT Live's voice as soon as it exists (replaceTrack: no renegotiation).
      const a = this.o.getAudio()?.getAudioTracks()[0] ?? null;
      if (a !== this.relayed && this.audioTx) { this.relayed = a; await this.audioTx.sender.replaceTrack(a).catch(() => undefined); }
      if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify(this.o.getMeta()));
    } catch { this.setStatus('error'); } finally { this.busy = false; }
  }

  sendMetaNow() { try { if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify(this.o.getMeta())); } catch { /* ignore */ } }

  stop() {
    this.stopped = true; spectatorHook.tick = null;
    cancelAnimationFrame(this.raf); clearInterval(this.poll);
    this.pc?.close(); this.pc = null;
    this.stream.getTracks().forEach((t) => t.stop());
  }
}
