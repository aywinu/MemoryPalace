import { handleToolCall, type AgentToolRouter } from '../tools/tool-router';
import { AgentEmitter, type VoiceAgentAdapter, type VoiceAgentEvent, type VoiceAgentStatus } from './voice-adapter';

/**
 * Real GPT-Live adapter (browser, WebRTC).
 *
 * STATUS: implemented from the official docs (developers.openai.com/api/docs/guides/live,
 * /guides/voice-webrtc?api=live, /guides/live-delegation — read 2026-11-28) but NOT yet
 * exercised against the live API in this repo (no key during bootstrap). Andrés owns
 * verifying it — see docs/ANDRES.md §3 "Bring-up checklist".
 *
 * Flow:
 *  1. getUserMedia → RTCPeerConnection, add mic track, createDataChannel("oai-events")
 *  2. createOffer → setLocalDescription → wait for ICE gathering (≤10 s)
 *  3. POST our server /api/live/session { sdp, context } (server holds the API key and
 *     calls POST /v1/live/sessions; the browser never sees a key)
 *  4. setRemoteDescription({ type: "answer", sdp }) → wait for "session.started"
 *     (WebRTC must NOT send session.start)
 *  5. Tool calls arrive wrapped: { type: "response.event", delegation_id, event }.
 *     A call is complete on inner "response.output_item.done" with item.type "function_call"
 *     (carries call_id, name, arguments). We run it, then send
 *     { type: "response.item.create", item: { type: "function_call_output", call_id, output } }
 *     followed by { type: "response.create" } — appending alone does not resume the backend.
 *  6. Transcripts: session.input_transcript.delta / session.output_transcript.delta.
 *  7. Close: send session.close, wait for session.closed.
 *
 * Barge-in: the docs name no dedicated interruption event. We treat the first user
 * transcript delta that arrives while the assistant is speaking as an interruption
 * and emit { type: "interrupted" } so the app cancels queued visuals.
 */

export interface GptLiveAdapterOptions {
  router: AgentToolRouter;
  /** Our server endpoint that exchanges the SDP with OpenAI. */
  sessionEndpoint?: string;
  /** Snapshot sent with the session request (world, location, scene). */
  getContext?: () => string;
  /** Element that plays the model's audio; one is created if omitted. */
  audioElement?: HTMLAudioElement;
  iceTimeoutMs?: number;
}

type DataChannelEvent = { type: string; [key: string]: unknown };

interface FunctionCallItem {
  type: 'function_call';
  call_id: string;
  name: string;
  arguments: string;
}

const SPEAKING_IDLE_MS = 900;

export class GptLiveWebRtcAdapter implements VoiceAgentAdapter {
  readonly kind = 'gpt-live' as const;
  readonly label = 'GPT-Live (gpt-live-1.1, WebRTC)';
  readonly capabilities = { textInput: false, microphone: true };

  private readonly emitter = new AgentEmitter();
  private currentStatus: VoiceAgentStatus = 'idle';
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private micStream: MediaStream | null = null;
  private audio: HTMLAudioElement | null = null;
  private sessionId: string | null = null;
  private readonly handledCalls = new Set<string>();
  private inFlightCalls = 0;
  private outputsAwaitingContinue = 0;
  private assistantSpeaking = false;
  private speakingTimer: ReturnType<typeof setTimeout> | null = null;
  private userItemId = 0;
  private assistantItemId = 0;
  private eventCounter = 0;
  private startedResolve: (() => void) | null = null;
  private closedResolve: (() => void) | null = null;

  constructor(private readonly options: GptLiveAdapterOptions) {}

  get status(): VoiceAgentStatus {
    return this.currentStatus;
  }

  get liveSessionId(): string | null {
    return this.sessionId;
  }

  on(listener: (event: VoiceAgentEvent) => void): () => void {
    return this.emitter.on(listener);
  }

  async connect(): Promise<void> {
    if (this.currentStatus === 'connecting' || this.currentStatus === 'connected') return;
    this.setStatus('connecting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone API unavailable. Use HTTPS (or localhost) and a modern browser.');
      }
      this.micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });

      const pc = new RTCPeerConnection();
      this.pc = pc;
      this.audio = this.options.audioElement ?? Object.assign(document.createElement('audio'), { autoplay: true });
      pc.ontrack = (event) => {
        if (this.audio) this.audio.srcObject = event.streams[0] ?? null;
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          this.fail(`WebRTC connection ${pc.connectionState}`);
        }
      };
      for (const track of this.micStream.getAudioTracks()) pc.addTrack(track, this.micStream);

      // Must exist before the offer so it is negotiated.
      const channel = pc.createDataChannel('oai-events');
      this.channel = channel;
      channel.onmessage = (message) => this.onChannelMessage(message.data);

      const started = new Promise<void>((resolve) => (this.startedResolve = resolve));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await this.waitForIceGathering(pc, this.options.iceTimeoutMs ?? 10_000);
      const sdp = pc.localDescription?.sdp;
      if (!sdp) throw new Error('No local SDP offer');

      const response = await fetch(this.options.sessionEndpoint ?? '/api/live/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sdp, context: this.options.getContext?.() }),
      });
      const body = (await response.json().catch(() => ({}))) as { sessionId?: string; sdp?: string; error?: string; message?: string };
      if (!response.ok || !body.sdp) {
        throw new Error(body.message ?? body.error ?? `Session request failed (${response.status})`);
      }
      this.sessionId = body.sessionId ?? null;
      await pc.setRemoteDescription({ type: 'answer', sdp: body.sdp });

      await Promise.race([
        started,
        new Promise<void>((_, reject) => setTimeout(() => reject(new Error('Timed out waiting for session.started')), 15_000)),
      ]);
      this.setStatus('connected', this.sessionId ?? undefined);
    } catch (error) {
      this.fail(error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (!this.pc) return;
    this.setStatus('closing');
    if (this.channel?.readyState === 'open') {
      const closed = new Promise<void>((resolve) => (this.closedResolve = resolve));
      this.send({ type: 'session.close' });
      await Promise.race([closed, new Promise<void>((resolve) => setTimeout(resolve, 2000))]);
    }
    this.teardown();
    this.setStatus('closed');
  }

  async sendText(): Promise<void> {
    throw new Error('GPT-Live mode is voice-only in this app. Speak to the guide, or switch VITE_VOICE_MODE=mock for typed input.');
  }

  setMuted(muted: boolean): void {
    this.micStream?.getAudioTracks().forEach((track) => (track.enabled = !muted));
    this.send({ type: muted ? 'session.input_audio.mute' : 'session.input_audio.unmute' });
  }

  /** Adds app-state context without interrupting speech (docs: ≤500 tokens). */
  pushContext(note: string): void {
    this.send({ type: 'session.commentary.append', delegation_id: null, content: note.slice(0, 1800) });
  }

  /* ── internals ──────────────────────────────────────────────────────── */

  private send(event: DataChannelEvent): void {
    if (this.channel?.readyState !== 'open') return;
    this.channel.send(JSON.stringify({ event_id: `mp_${(this.eventCounter += 1)}`, ...event }));
  }

  private onChannelMessage(raw: unknown): void {
    let event: DataChannelEvent;
    try {
      event = JSON.parse(String(raw)) as DataChannelEvent;
    } catch {
      return;
    }

    switch (event.type) {
      case 'session.started':
        this.startedResolve?.();
        this.startedResolve = null;
        break;
      case 'session.closed':
        this.closedResolve?.();
        this.closedResolve = null;
        break;
      case 'session.input_transcript.delta': {
        if (this.assistantSpeaking) {
          this.emitter.emit({ type: 'interrupted' });
          this.setAssistantSpeaking(false);
        }
        this.emitter.emit({ type: 'transcript', role: 'user', itemId: `live-user-${this.userItemId}`, delta: String(event.delta ?? ''), final: false });
        this.armUserTurnEnd();
        break;
      }
      case 'session.output_transcript.delta':
        this.emitter.emit({ type: 'transcript', role: 'assistant', itemId: `live-assistant-${this.assistantItemId}`, delta: String(event.delta ?? ''), final: false });
        this.setAssistantSpeaking(true);
        break;
      case 'response.event':
        this.onDelegatedEvent(event.event as DataChannelEvent | undefined);
        break;
      case 'error': {
        const error = event.error as { code?: string; message?: string } | undefined;
        this.emitter.emit({ type: 'error', message: `${error?.code ?? 'error'}: ${error?.message ?? 'unknown GPT-Live error'}` });
        break;
      }
      default:
        break;
    }
  }

  /** Inner Responses events forwarded by GPT-Live delegation. */
  private onDelegatedEvent(inner: DataChannelEvent | undefined): void {
    if (!inner || inner.type !== 'response.output_item.done') return;
    const item = inner.item as FunctionCallItem | undefined;
    if (!item || item.type !== 'function_call' || !item.call_id) return;
    if (this.handledCalls.has(item.call_id)) return;
    this.handledCalls.add(item.call_id);
    void this.runToolCall(item);
  }

  private async runToolCall(item: FunctionCallItem): Promise<void> {
    this.inFlightCalls += 1;
    try {
      const outcome = await handleToolCall(this.options.router, { callId: item.call_id, name: item.name, arguments: item.arguments ?? '{}' });
      this.emitter.emit({ type: 'tool', outcome });
      this.send({ type: 'response.item.create', item: { type: 'function_call_output', call_id: item.call_id, output: outcome.output } });
      this.outputsAwaitingContinue += 1;
    } finally {
      this.inFlightCalls -= 1;
      // Resume the backend once every outstanding call of this turn has a result.
      if (this.inFlightCalls === 0 && this.outputsAwaitingContinue > 0) {
        this.outputsAwaitingContinue = 0;
        this.send({ type: 'response.create' });
      }
    }
  }

  private userTurnTimer: ReturnType<typeof setTimeout> | null = null;
  private armUserTurnEnd(): void {
    if (this.userTurnTimer) clearTimeout(this.userTurnTimer);
    this.userTurnTimer = setTimeout(() => {
      this.emitter.emit({ type: 'transcript', role: 'user', itemId: `live-user-${this.userItemId}`, delta: '', final: true });
      this.userItemId += 1;
    }, 1200);
  }

  private setAssistantSpeaking(speaking: boolean): void {
    if (this.speakingTimer) clearTimeout(this.speakingTimer);
    if (speaking) {
      // No "output done" event on WebRTC: infer the end of speech from transcript silence.
      this.speakingTimer = setTimeout(() => this.setAssistantSpeaking(false), SPEAKING_IDLE_MS);
    }
    if (this.assistantSpeaking === speaking) return;
    this.assistantSpeaking = speaking;
    if (!speaking) {
      this.emitter.emit({ type: 'transcript', role: 'assistant', itemId: `live-assistant-${this.assistantItemId}`, delta: '', final: true });
      this.assistantItemId += 1;
    }
    this.emitter.emit({ type: 'speaking', speaking });
  }

  private waitForIceGathering(pc: RTCPeerConnection, timeoutMs: number): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        pc.removeEventListener('icegatheringstatechange', check);
        clearTimeout(timer);
        resolve();
      };
      const check = () => pc.iceGatheringState === 'complete' && done();
      const timer = setTimeout(done, timeoutMs);
      pc.addEventListener('icegatheringstatechange', check);
    });
  }

  private fail(message: string): void {
    this.emitter.emit({ type: 'error', message });
    this.teardown();
    this.setStatus('error', message);
  }

  private teardown(): void {
    if (this.speakingTimer) clearTimeout(this.speakingTimer);
    if (this.userTurnTimer) clearTimeout(this.userTurnTimer);
    this.channel?.close();
    this.pc?.close();
    this.micStream?.getTracks().forEach((track) => track.stop());
    if (this.audio) this.audio.srcObject = null;
    this.channel = null;
    this.pc = null;
    this.micStream = null;
    this.handledCalls.clear();
    this.inFlightCalls = 0;
    this.outputsAwaitingContinue = 0;
    this.assistantSpeaking = false;
  }

  private setStatus(status: VoiceAgentStatus, detail?: string): void {
    this.currentStatus = status;
    this.emitter.emit({ type: 'status', status, ...(detail ? { detail } : {}) });
  }
}
