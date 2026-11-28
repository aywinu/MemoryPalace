import { handleToolCall, type AgentToolRouter } from '../tools/tool-router';
import { planMockResponse, type MockContext } from '../services/mock-intent-parser';
import { AgentEmitter, type VoiceAgentAdapter, type VoiceAgentEvent, type VoiceAgentStatus } from './voice-adapter';

/**
 * MOCK voice agent — NOT GPT-Live.
 * Typed text in, scripted "speech" (text) out, real tool calls through the
 * same handleToolCall() path GPT-Live uses. Labelled as a mock in the UI.
 */

export interface MockVoiceAgentOptions {
  router: AgentToolRouter;
  getContext: () => MockContext;
  /** Multiplier for scripted pauses (0 in tests). */
  pacing?: number;
  sleep?: (ms: number) => Promise<void>;
}

let mockCallCounter = 0;

export class MockVoiceAgent implements VoiceAgentAdapter {
  readonly kind = 'mock' as const;
  readonly label = 'Mock agent (scripted, not GPT-Live)';
  readonly capabilities = { textInput: true, microphone: false };

  private readonly emitter = new AgentEmitter();
  private currentStatus: VoiceAgentStatus = 'idle';
  private runToken = 0;
  private speaking = false;

  constructor(private readonly options: MockVoiceAgentOptions) {}

  get status(): VoiceAgentStatus {
    return this.currentStatus;
  }

  on(listener: (event: VoiceAgentEvent) => void): () => void {
    return this.emitter.on(listener);
  }

  async connect(): Promise<void> {
    this.setStatus('connected', 'mock');
  }

  async disconnect(): Promise<void> {
    this.runToken += 1;
    this.setSpeaking(false);
    this.setStatus('closed');
  }

  setMuted(): void {
    /* no microphone in the mock */
  }

  pushContext(): void {
    /* the mock reads context on every turn via getContext() */
  }

  /** Each new utterance interrupts the previous plan, like barge-in would. */
  async sendText(text: string): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (this.currentStatus !== 'connected') await this.connect();

    if (this.speaking) {
      this.emitter.emit({ type: 'interrupted' });
    }
    const token = (this.runToken += 1);
    const userItem = `mock-user-${(mockCallCounter += 1)}`;
    this.emitter.emit({ type: 'transcript', role: 'user', itemId: userItem, delta: trimmed, final: true });

    const steps = planMockResponse(trimmed, this.options.getContext());
    const pacing = this.options.pacing ?? 1;
    const sleep = this.options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

    this.setSpeaking(true);
    try {
      for (const step of steps) {
        if (token !== this.runToken) return;
        if (step.waitMs && pacing > 0) await sleep(step.waitMs * pacing);
        if (token !== this.runToken) return;
        if (step.say) {
          const itemId = `mock-assistant-${(mockCallCounter += 1)}`;
          this.emitter.emit({ type: 'transcript', role: 'assistant', itemId, delta: step.say, final: true });
        }
        if (step.tool) {
          const outcome = await handleToolCall(this.options.router, {
            callId: `mock-call-${(mockCallCounter += 1)}`,
            name: step.tool.name,
            arguments: JSON.stringify(step.tool.args),
          });
          this.emitter.emit({ type: 'tool', outcome });
          if (!outcome.ok) {
            const error = (outcome.result as { error?: { message?: string; candidates?: string[] } }).error;
            const candidates = error?.candidates?.length ? ` Did you mean: ${error.candidates.join(', ')}?` : '';
            this.emitter.emit({
              type: 'transcript',
              role: 'assistant',
              itemId: `mock-assistant-${(mockCallCounter += 1)}`,
              delta: `Hmm, that didn't work: ${error?.message ?? 'unknown error'}.${candidates}`,
              final: true,
            });
            return;
          }
        }
      }
    } finally {
      if (token === this.runToken) this.setSpeaking(false);
    }
  }

  private setSpeaking(speaking: boolean): void {
    if (this.speaking === speaking) return;
    this.speaking = speaking;
    this.emitter.emit({ type: 'speaking', speaking });
  }

  private setStatus(status: VoiceAgentStatus, detail?: string): void {
    this.currentStatus = status;
    this.emitter.emit({ type: 'status', status, ...(detail ? { detail } : {}) });
  }
}
