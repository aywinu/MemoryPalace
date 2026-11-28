import type { z } from 'zod';
import type { CameraParametersSchema } from './world-building-schema';
export type CameraRequest = z.infer<typeof CameraParametersSchema> & { id: string };
import type { ModelSearchResult } from './creative-schema';
import type { NavigationCommand, NavigationResult } from './navigation-schema';
import type { SceneCommand, SceneCommandResult, SceneSnapshot, SceneSummary } from './scene-schema';

/* ══════════════════════════════════════════════════════════════════════════
 * MODULE BOUNDARIES. These three interfaces are the seams between the three
 * developers. Changing one is a cross-team change: follow docs/INTEGRATION.md
 * §"Changing a shared contract".
 *
 *   Andrés (voice-agent) ──AgentToolRouter──▶ Zihao (web app) ──SceneCommandExecutor──▶ Samuel (scene-engine)
 *            ▲                                      │
 *            └──────────── VoiceAgentAdapter ───────┘   (Zihao drives the adapter: connect, events)
 * ══════════════════════════════════════════════════════════════════════════ */

/**
 * 1) Andrés → Zihao. The ONLY way the voice agent changes the application.
 * Implemented by Zihao in apps/web/src/integrations/agent-bridge.ts.
 * Andrés calls it after validating a model tool call; he never imports React
 * or the scene engine.
 */
export interface AgentToolRouter {
  camera?(request: CameraRequest): { ok: boolean; error?: { code: string; message: string } } | Promise<{ ok: boolean; error?: { code: string; message: string } }>;
  /** Executes against the authoritative app state (world / palace / room). */
  navigate(command: NavigationCommand): NavigationResult | Promise<NavigationResult>;
  /** Forwards to the scene engine of the room currently on screen. */
  scene(command: SceneCommand): SceneCommandResult | Promise<SceneCommandResult>;
  /** Token-cheap description of what is visible now. */
  describeScene(): SceneSummary;
  searchModels?(query: string, limit?: number): ModelSearchResult[] | Promise<ModelSearchResult[]>;
}

/** A function call produced by the model, exactly as received. */
export interface ToolCall {
  callId: string;
  name: string;
  /** Raw JSON string from the model. */
  arguments: string;
}

/** What happened when a tool call was handled; `output` is sent back to the model. */
export interface ToolCallOutcome {
  callId: string;
  name: string;
  kind: 'navigation' | 'scene' | 'query' | 'unknown';
  ok: boolean;
  args: unknown;
  result: unknown;
  output: string;
}

/**
 * 2) Andrés ↔ Zihao. Application-facing voice agent.
 * Implemented by Andrés (packages/voice-agent/src/adapters/*):
 *   - GptLiveWebRtcAdapter (real)   - MockVoiceAgent (offline, must say it is a mock)
 * Consumed by Zihao (apps/web/src/integrations/voice-session.ts).
 */
export type VoiceAgentStatus = 'idle' | 'connecting' | 'connected' | 'closing' | 'closed' | 'error';

export type VoiceAgentEvent =
  | { type: 'status'; status: VoiceAgentStatus; detail?: string }
  /** Streaming transcript. Accumulate `delta` per `itemId`; `final` closes the item. */
  | { type: 'transcript'; role: 'user' | 'assistant'; itemId: string; delta: string; final: boolean }
  | { type: 'tool'; outcome: ToolCallOutcome }
  /** The learner talked over the assistant (barge-in). Zihao cancels pending visuals. */
  | { type: 'interrupted' }
  | { type: 'speaking'; speaking: boolean }
  | { type: 'error'; message: string };

export interface VoiceAgentAdapter {
  readonly kind: 'mock' | 'gpt-live';
  /** Shown in the UI. A mock MUST say it is a mock. */
  readonly label: string;
  readonly capabilities: { textInput: boolean; microphone: boolean };
  readonly status: VoiceAgentStatus;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  /** Typed input (mock / debugging). A voice-only adapter may reject it. */
  sendText(text: string): Promise<void>;
  setMuted(muted: boolean): void;
  /** Push app-state context, e.g. "learner entered Physics › Gravity". */
  pushContext(note: string): void;
  on(listener: (event: VoiceAgentEvent) => void): () => void;
}

/**
 * 3) Zihao → Samuel. Executes validated scene commands for the room on screen
 * and exposes the resulting snapshot to the renderer.
 * Implemented by Samuel (packages/scene-engine/src/commands/scene-controller.ts).
 * subscribe/getSnapshot are shaped for React's useSyncExternalStore.
 */
export interface SceneCommandExecutor {
  /** Validates and applies now, or schedules if delayMs > 0. Never throws. */
  execute(command: unknown): SceneCommandResult;
  /** Replace the whole scene (entering a room restores its saved snapshot). */
  load(snapshot: SceneSnapshot): void;
  /** Barge-in: drop every scheduled, not-yet-applied command. Returns their ids. */
  cancelPending(reason?: string): string[];
  cancelSequence(sequenceId: string, reason?: string): string[];
  getSnapshot(): SceneSnapshot;
  subscribe(listener: () => void): () => void;
  describe(): SceneSummary;
}
