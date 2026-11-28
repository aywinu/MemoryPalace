import { withBounds } from '../primitives/placement';
import {
  SceneCommandSchema,
  createEmptyScene,
  formatZodError,
  summarizeScene,
  type SceneCommand,
  type SceneCommandResult,
  type SceneSnapshot,
  type SceneSummary,
  type SceneCommandExecutor,
} from '@memory-palace/shared';
import { reduceScene } from './scene-reducer';

/**
 * SceneController = reducer + scheduling + cancellation + subscriptions.
 *
 * Synchronisation strategy (see docs/ARCHITECTURE.md §Voice/visual sync):
 *  - Commands without delayMs apply immediately (same tick as the tool call).
 *  - Commands with delayMs are scheduled; the controller returns 'scheduled'.
 *  - When the user interrupts (barge-in), the app calls cancelPending():
 *    every not-yet-applied command is dropped, applied state is kept.
 *  - replace: 'sequence' | 'pending' lets the agent supersede an outdated
 *    explanation in a single command.
 *
 * Framework-free: the React renderer subscribes via subscribe()/getSnapshot()
 * (compatible with React's useSyncExternalStore).
 */

interface PendingCommand {
  command: SceneCommand;
  timer: ReturnType<typeof setTimeout>;
}

export type SceneEvent =
  | { type: 'applied'; result: SceneCommandResult }
  | { type: 'rejected'; result: SceneCommandResult }
  | { type: 'cancelled'; commandIds: string[]; reason: string }
  | { type: 'loaded' };

export interface SceneControllerOptions {
  initial?: SceneSnapshot;
  /** Injected for tests. */
  setTimer?: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimer?: (timer: ReturnType<typeof setTimeout>) => void;
}

export class SceneController implements SceneCommandExecutor {
  private scene: SceneSnapshot;
  private readonly pending = new Map<string, PendingCommand>();
  private readonly listeners = new Set<() => void>();
  private readonly eventListeners = new Set<(event: SceneEvent) => void>();
  private readonly setTimer: NonNullable<SceneControllerOptions['setTimer']>;
  private readonly clearTimer: NonNullable<SceneControllerOptions['clearTimer']>;

  constructor(options: SceneControllerOptions = {}) {
    this.scene = options.initial ?? createEmptyScene();
    this.setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer));
  }

  getSnapshot = (): SceneSnapshot => this.scene;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  onEvent(listener: (event: SceneEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  describe(): SceneSummary {
    return summarizeScene({ ...this.scene, objects: this.scene.objects.map(withBounds) });
  }

  get pendingCount(): number {
    return this.pending.size;
  }

  /** Replaces the whole scene (entering a room restores its saved snapshot). */
  load(snapshot: SceneSnapshot): void {
    this.cancelPending('scene loaded');
    this.scene = { ...snapshot, revision: Math.max(snapshot.revision, this.scene.revision) + 1 };
    this.emit({ type: 'loaded' });
    this.notify();
  }

  /** Validates, then applies now or schedules. Never throws. */
  execute(input: unknown): SceneCommandResult {
    const parsed = SceneCommandSchema.safeParse(input);
    if (!parsed.success) {
      const raw = (input ?? {}) as { commandId?: string; action?: string };
      const result: SceneCommandResult = {
        commandId: raw.commandId ?? 'unknown',
        action: 'UNKNOWN',
        status: 'rejected',
        affectedIds: [],
        revision: this.scene.revision,
        error: { code: 'INVALID', message: formatZodError(parsed.error) },
      };
      this.emit({ type: 'rejected', result });
      return result;
    }
    const command = parsed.data;

    if (command.replace === 'pending') this.cancelPending(`replaced by ${command.commandId}`);
    if (command.replace === 'sequence' && command.sequenceId) this.cancelSequence(command.sequenceId, `replaced by ${command.commandId}`);

    if (command.delayMs && command.delayMs > 0) {
      if (this.pending.has(command.commandId)) this.cancel([command.commandId], 'rescheduled');
      const timer = this.setTimer(() => {
        this.pending.delete(command.commandId);
        // Strip scheduling so the delayed copy applies as-is.
        this.apply({ ...command, delayMs: 0, replace: 'none' });
      }, command.delayMs);
      this.pending.set(command.commandId, { command, timer });
      return { commandId: command.commandId, action: command.action, status: 'scheduled', affectedIds: [], revision: this.scene.revision };
    }
    return this.apply(command);
  }

  /** Barge-in: drop everything not yet applied. Returns cancelled ids. */
  cancelPending(reason = 'interrupted'): string[] {
    const cancelled = this.cancel([...this.pending.keys()], reason);
    // Applied builds finish instantly on interruption; pending ADD_PARTS never run.
    this.scene = { ...this.scene, objects: this.scene.objects.map(o => o.model ? { ...o, model: { parts: o.model.parts.map(p => ({ ...p, revealMs: 0 })) } } : o) };
    this.notify();
    return cancelled;
  }

  cancelSequence(sequenceId: string, reason = 'sequence cancelled'): string[] {
    const ids = [...this.pending.values()].filter((entry) => entry.command.sequenceId === sequenceId).map((entry) => entry.command.commandId);
    return this.cancel(ids, reason);
  }

  dispose(): void {
    this.cancelPending('disposed');
    this.listeners.clear();
    this.eventListeners.clear();
  }

  private cancel(commandIds: string[], reason: string): string[] {
    const cancelled: string[] = [];
    for (const id of commandIds) {
      const entry = this.pending.get(id);
      if (!entry) continue;
      this.clearTimer(entry.timer);
      this.pending.delete(id);
      cancelled.push(id);
    }
    if (cancelled.length) this.emit({ type: 'cancelled', commandIds: cancelled, reason });
    return cancelled;
  }

  private apply(command: SceneCommand): SceneCommandResult {
    const { scene, result } = reduceScene(this.scene, command);
    if (result.status === 'applied') {
      this.scene = scene;
      this.emit({ type: 'applied', result });
      this.notify();
    } else {
      this.emit({ type: 'rejected', result });
    }
    return result;
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  private emit(event: SceneEvent): void {
    for (const listener of this.eventListeners) listener(event);
  }
}
