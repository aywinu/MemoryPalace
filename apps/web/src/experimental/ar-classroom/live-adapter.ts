/**
 * GPT-Live (gpt-live-1.1) WebRTC client for the AR classroom.
 * Same wire protocol as packages/voice-agent's adapter (SDP via our server, "oai-events" data channel,
 * delegated function calls wrapped in response.event, results returned with response.item.create +
 * response.create). Extended with: selectable microphone, async tool executor, listening/speaking/
 * processing state, interruption detection, latency metrics and a raw-event ring buffer for debugging.
 */
export type LiveStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'closed';
export interface LiveEvents {
  status?: (s: LiveStatus, detail?: string) => void;
  speaking?: (assistant: boolean) => void;
  userSpeaking?: (user: boolean) => void;
  toolsInFlight?: (n: number) => void;
  transcript?: (role: 'user' | 'assistant', text: string, final: boolean) => void;
  interrupted?: () => void;
  firstAssistantDelta?: (info: { sinceUserMs: number | null; sinceInterruptMs: number | null }) => void;
  toolCall?: (name: string, args: string) => void;
  error?: (msg: string) => void;
  log?: (msg: string) => void;
}
export interface LiveOptions {
  sessionEndpoint: string;
  micDeviceId?: string | undefined;
  getContext?: () => string;
  runTool: (name: string, args: string) => Promise<string>;
  events: LiveEvents;
}
type Ev = { type: string; [k: string]: unknown };

const SPEAK_IDLE_MS = 1100;
const USER_IDLE_MS = 900;

export class ArLiveClient {
  status: LiveStatus = 'idle';
  sessionId: string | null = null;
  readonly rawEvents: { t: number; ev: Ev }[] = [];
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private mic: MediaStream | null = null;
  private audio: HTMLAudioElement | null = null;
  /** GPT Live's remote voice stream (relayed to the Live Spectator view). */
  remoteStream: MediaStream | null = null;
  private handled = new Set<string>();
  private inFlight = 0;
  private awaiting = 0;
  private asstSpeaking = false;
  private userSpeaking = false;
  private asstTimer: ReturnType<typeof setTimeout> | null = null;
  private userTimer: ReturnType<typeof setTimeout> | null = null;
  private lastUserDelta = 0;
  private interruptAt = 0;
  private counter = 0;
  private started: (() => void) | null = null;
  private closed: (() => void) | null = null;
  muted = false;

  constructor(private readonly o: LiveOptions) {}

  private setStatus(s: LiveStatus, d?: string) { this.status = s; this.o.events.status?.(s, d); }

  async connect(): Promise<void> {
    if (this.status === 'connecting' || this.status === 'connected') return;
    this.setStatus('connecting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone API unavailable. Use HTTPS (or localhost).');
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { ...(this.o.micDeviceId ? { deviceId: { exact: this.o.micDeviceId } } : {}), echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const pc = new RTCPeerConnection();
      this.pc = pc;
      this.audio = Object.assign(document.createElement('audio'), { autoplay: true });
      (this.audio as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      pc.ontrack = (e) => { this.remoteStream = e.streams[0] ?? new MediaStream([e.track]); if (this.audio) { this.audio.srcObject = e.streams[0] ?? null; void this.audio.play().catch(() => undefined); } };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') this.fail(`WebRTC ${pc.connectionState}`); };
      this.mic.getAudioTracks().forEach((t) => pc.addTrack(t, this.mic!));
      const dc = pc.createDataChannel('oai-events');
      this.dc = dc;
      dc.onmessage = (m) => this.onMessage(m.data);
      const started = new Promise<void>((r) => (this.started = r));
      await pc.setLocalDescription(await pc.createOffer());
      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve();
        const done = () => { pc.removeEventListener('icegatheringstatechange', chk); clearTimeout(tm); resolve(); };
        const chk = () => pc.iceGatheringState === 'complete' && done();
        const tm = setTimeout(done, 6000);
        pc.addEventListener('icegatheringstatechange', chk);
      });
      const res = await fetch(this.o.sessionEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sdp: pc.localDescription?.sdp, context: this.o.getContext?.() }) });
      const body = (await res.json().catch(() => ({}))) as { sessionId?: string; sdp?: string; message?: string; error?: string };
      if (!res.ok || !body.sdp) throw new Error(body.message ?? body.error ?? `session request failed (${res.status})`);
      this.sessionId = body.sessionId ?? null;
      await pc.setRemoteDescription({ type: 'answer', sdp: body.sdp });
      await Promise.race([started, new Promise<void>((_, rej) => setTimeout(() => rej(new Error('timed out waiting for session.started')), 15000))]);
      this.setStatus('connected', this.sessionId ?? undefined);
    } catch (e) {
      this.fail(e instanceof Error ? e.message : String(e));
      throw e;
    }
  }

  /** Synchronous hard release (page hide / unmount): closes channel, peer and microphone tracks. */
  dispose() { this.teardown(); this.status = 'closed'; }

  async disconnect(): Promise<void> {
    if (!this.pc) return;
    if (this.dc?.readyState === 'open') {
      const closed = new Promise<void>((r) => (this.closed = r));
      this.send({ type: 'session.close' });
      await Promise.race([closed, new Promise<void>((r) => setTimeout(r, 1500))]);
    }
    this.teardown();
    this.setStatus('closed');
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = !m));
    this.send({ type: m ? 'session.input_audio.mute' : 'session.input_audio.unmute' });
  }

  /** Silent app-state note for the voice model (≤500 tokens). */
  pushContext(note: string) { this.send({ type: 'session.thinking.append', delegation_id: null, content: note.slice(0, 1800) }); }

  /** Speech-worthy note: the voice model paraphrases it aloud (e.g. "the visualization just finished"). */
  pushCommentary(note: string) { this.send({ type: 'session.commentary.append', delegation_id: null, content: note.slice(0, 1800) }); }

  /** TEST/typing path: queue a typed user message for the backend and run it (no microphone needed). */
  sendText(text: string) {
    this.send({ type: 'response.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
    this.send({ type: 'response.create' });
  }

  send(ev: Ev) {
    if (this.dc?.readyState !== 'open') return;
    this.dc.send(JSON.stringify({ event_id: `ar_${++this.counter}`, ...ev }));
  }

  private onMessage(raw: unknown) {
    let ev: Ev;
    try { ev = JSON.parse(String(raw)) as Ev; } catch { return; }
    if (!/delta|appended|usage/.test(ev.type)) { this.rawEvents.push({ t: Date.now(), ev }); if (this.rawEvents.length > 200) this.rawEvents.shift(); }
    switch (ev.type) {
      case 'session.started': this.started?.(); this.started = null; break;
      case 'session.closed': this.closed?.(); this.closed = null; break;
      case 'session.input_transcript.delta': {
        const now = performance.now();
        this.lastUserDelta = now;
        if (this.asstSpeaking) { this.interruptAt = now; this.o.events.interrupted?.(); this.setAsst(false); }
        this.setUser(true);
        this.o.events.transcript?.('user', String(ev.delta ?? ''), false);
        break;
      }
      case 'session.output_transcript.delta': {
        if (!this.asstSpeaking) {
          const now = performance.now();
          this.o.events.firstAssistantDelta?.({ sinceUserMs: this.lastUserDelta ? Math.round(now - this.lastUserDelta) : null, sinceInterruptMs: this.interruptAt ? Math.round(now - this.interruptAt) : null });
          this.interruptAt = 0;
        }
        this.o.events.transcript?.('assistant', String(ev.delta ?? ''), false);
        this.setAsst(true);
        break;
      }
      case 'response.event': this.onDelegated(ev.event as Ev | undefined); break;
      case 'error': {
        const e = ev.error as { code?: string; message?: string } | undefined;
        this.o.events.error?.(`${e?.code ?? 'error'}: ${e?.message ?? 'unknown GPT-Live error'}`);
        break;
      }
      default: break;
    }
  }

  private onDelegated(inner: Ev | undefined) {
    if (!inner || inner.type !== 'response.output_item.done') return;
    const item = inner.item as { type?: string; call_id?: string; name?: string; arguments?: string } | undefined;
    if (!item || item.type !== 'function_call' || !item.call_id || !item.name) return;
    if (this.handled.has(item.call_id)) return;
    this.handled.add(item.call_id);
    void this.runCall(item.call_id, item.name, item.arguments ?? '{}');
  }

  private async runCall(callId: string, name: string, args: string) {
    this.inFlight++; this.o.events.toolsInFlight?.(this.inFlight);
    this.o.events.toolCall?.(name, args);
    let output: string;
    try { output = await this.o.runTool(name, args); } catch (e) { output = `Tool error: ${(e as Error).message}`; }
    this.send({ type: 'response.item.create', item: { type: 'function_call_output', call_id: callId, output } });
    this.awaiting++;
    this.inFlight--; this.o.events.toolsInFlight?.(this.inFlight);
    if (this.inFlight === 0 && this.awaiting > 0) { this.awaiting = 0; this.send({ type: 'response.create' }); }
  }

  private setAsst(on: boolean) {
    if (this.asstTimer) clearTimeout(this.asstTimer);
    if (on) this.asstTimer = setTimeout(() => this.setAsst(false), SPEAK_IDLE_MS);
    if (this.asstSpeaking === on) return;
    this.asstSpeaking = on;
    this.o.events.speaking?.(on);
    if (!on) this.o.events.transcript?.('assistant', '', true);
  }
  private setUser(on: boolean) {
    if (this.userTimer) clearTimeout(this.userTimer);
    if (on) this.userTimer = setTimeout(() => { this.setUser(false); this.o.events.transcript?.('user', '', true); }, USER_IDLE_MS);
    if (this.userSpeaking === on) return;
    this.userSpeaking = on; this.o.events.userSpeaking?.(on);
  }

  private fail(msg: string) { this.o.events.error?.(msg); this.teardown(); this.setStatus('error', msg); }
  private teardown() {
    [this.asstTimer, this.userTimer].forEach((t) => t && clearTimeout(t));
    this.dc?.close(); this.pc?.close();
    this.mic?.getTracks().forEach((t) => t.stop());
    if (this.audio) { this.audio.srcObject = null; this.audio = null; }
    this.remoteStream = null;
    this.dc = null; this.pc = null; this.mic = null;
    this.handled.clear(); this.inFlight = 0; this.awaiting = 0; this.asstSpeaking = false; this.userSpeaking = false;
  }
}
