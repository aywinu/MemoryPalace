import { createId, type NavigationCommandInput, type NavigationResult, type PalaceRepository, type SceneSnapshot, type WorldState } from '@memory-palace/shared';
import { describeLocation, executeNavigation, type AppState } from './navigation';

/**
 * The app's single source of truth for world + location.
 * Compatible with React's useSyncExternalStore (getState / subscribe).
 * Every entry point — UI taps, voice tool calls, deep links — calls dispatch().
 */

export type NavigationSource = 'ui' | 'voice' | 'system';

export interface DispatchRecord {
  source: NavigationSource;
  result: NavigationResult;
}

export interface AppStoreOptions {
  repository: PalaceRepository;
  initialWorld: WorldState;
  captureScene: () => SceneSnapshot;
  now?: () => string;
  saveDebounceMs?: number;
}

export class AppStore {
  private state: AppState;
  private readonly listeners = new Set<() => void>();
  private readonly dispatchListeners = new Set<(record: DispatchRecord) => void>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly options: AppStoreOptions) {
    this.state = { world: options.initialWorld, location: { view: 'world' } };
  }

  getState = (): AppState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  onDispatch(listener: (record: DispatchRecord) => void): () => void {
    this.dispatchListeners.add(listener);
    return () => this.dispatchListeners.delete(listener);
  }

  describeLocation() {
    return describeLocation(this.state.world, this.state.location);
  }

  /** Validates + executes a navigation command. Never throws. */
  dispatch(command: unknown, source: NavigationSource = 'ui'): NavigationResult {
    const { state, result } = executeNavigation(this.state, command, {
      now: this.options.now ?? (() => new Date().toISOString()),
      captureScene: this.options.captureScene,
    });
    if (state !== this.state) {
      const worldChanged = state.world !== this.state.world;
      this.state = state;
      if (worldChanged) this.scheduleSave();
      for (const listener of this.listeners) listener();
    }
    for (const listener of this.dispatchListeners) listener({ source, result });
    return result;
  }

  /** Convenience for UI code: builds a valid command envelope. */
  run(action: NavigationCommandInput['action'], parameters: Record<string, unknown> = {}, source: NavigationSource = 'ui'): NavigationResult {
    return this.dispatch({ version: 1, commandId: createId(`ui-${action.toLowerCase()}`), action, parameters }, source);
  }

  async resetDemo(): Promise<void> {
    const world = await this.options.repository.reset();
    this.state = { world, location: { view: 'world' } };
    for (const listener of this.listeners) listener();
  }

  flush(): Promise<void> {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    return this.options.repository.saveWorld(this.state.world);
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush(), this.options.saveDebounceMs ?? 300);
  }
}
