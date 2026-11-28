import type { VoiceAgentEvent } from '@memory-palace/shared';

/**
 * The adapter contract (VoiceAgentAdapter, VoiceAgentEvent, VoiceAgentStatus) lives in
 * @memory-palace/shared (integration-contracts.ts) because Zihao consumes it.
 * Re-exported here for convenience.
 */
export type { VoiceAgentAdapter, VoiceAgentEvent, VoiceAgentStatus } from '@memory-palace/shared';

/** Tiny typed emitter shared by adapters. */
export class AgentEmitter {
  private readonly listeners = new Set<(event: VoiceAgentEvent) => void>();

  on(listener: (event: VoiceAgentEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: VoiceAgentEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        console.error('[voice-agent] listener failed', error);
      }
    }
  }
}
