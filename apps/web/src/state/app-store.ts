import { CameraParametersSchema, resolveByName, type CameraRequest } from '@memory-palace/shared';
import { createId, createSeedWorld, type NavigationCommandInput, type NavigationResult, type PalaceRepository, type SceneSnapshot, type WorldState } from '@memory-palace/shared';
import { captureCurrentRoomScene, describeLocation, executeNavigation, type AppState } from './navigation';

/**
 * The app's single source of truth for world + location.
 * Compatible with React's useSyncExternalStore (getState / subscribe).
 * Every entry point — UI taps, voice tool calls, deep links — calls dispatch().
 */

export type NavigationSource = 'ui' | 'voice' | 'system';

/** idle = nothing to save yet; error = the last write failed (data only in memory). */
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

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
  private cameraRequest: CameraRequest | undefined;
  getCameraRequest = (): CameraRequest | undefined => this.cameraRequest;
  requestCamera(request: CameraRequest): { ok: boolean; error?: { code: string; message: string } } {
    const parsed = CameraParametersSchema.parse(request);
    let target = parsed.target;
    if (target) {
      const scene = this.options.captureScene();
      const candidates = [
        ...this.state.world.palaces.map(p=>({ id:p.id,name:p.name,kind:'palace' })),
        ...this.state.world.palaces.flatMap(p=>p.rooms.map(r=>({ id:r.id,name:r.title,kind:'room' }))),
        ...(this.state.location.view==='room'?scene.objects.map(o=>({ id:o.id,name:o.label??o.id,kind:'object' })):[]),
      ];
      const match = resolveByName(candidates, target);
      if (match.kind !== 'match') {
        const [id,part] = target.split('/');
        if (!scene.objects.find(o=>o.id===id)?.model?.parts.some(p=>p.id===part)) return { ok:false,error:{ code:match.kind==='ambiguous'?'AMBIGUOUS':'NOT_FOUND',message:`Camera target ${target} could not be resolved` } };
      } else {
        target = match.item.id;
        if (match.item.kind==='room') this.run('SELECT_ROOM',{target},'voice');
        else if (match.item.kind==='palace' && this.state.location.view==='room') this.run('SELECT_PALACE',{target},'voice');
      }
    }
    if (parsed.action==='tour' && this.state.location.view==='room') this.run('NAVIGATE_TO_WORLD',{},'voice');
    this.cameraRequest = { ...parsed, ...(target?{target}:{}), id: request.id };
    for (const listener of this.listeners) listener();
    return { ok: true };
  }
  private readonly listeners = new Set<() => void>();
  private readonly dispatchListeners = new Set<(record: DispatchRecord) => void>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saveStatus: SaveStatus = 'idle';
  private readonly saveListeners = new Set<() => void>();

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

  getSaveStatus = (): SaveStatus => this.saveStatus;

  subscribeSaveStatus = (listener: () => void): (() => void) => {
    this.saveListeners.add(listener);
    return () => this.saveListeners.delete(listener);
  };

  /**
   * Autosave: stores the live scene into the room on screen. Does not change
   * location, so the runtime's room-id guard never reloads the scene.
   */
  autosaveScene(): void {
    const state = captureCurrentRoomScene(this.state, {
      now: this.options.now ?? (() => new Date().toISOString()),
      captureScene: this.options.captureScene,
    });
    if (state === this.state) return;
    this.state = state;
    this.scheduleSave();
    for (const listener of this.listeners) listener();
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

  /** Never rejects: if storage is blocked the seed world still applies in memory and status shows the error. */
  async resetDemo(): Promise<void> {
    let world: WorldState;
    try {
      world = await this.options.repository.reset();
      this.setSaveStatus('saved');
    } catch (error) {
      console.warn('[persistence] reset could not be saved', error);
      world = createSeedWorld();
      this.setSaveStatus('error');
    }
    this.state = { world, location: { view: 'world' } };
    for (const listener of this.listeners) listener();
  }

  /** Never rejects: a failed write is reported through getSaveStatus() instead. */
  async flush(): Promise<void> {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.setSaveStatus('saving');
    try {
      await this.options.repository.saveWorld(this.state.world);
      // A newer change may have scheduled another save while this one ran.
      this.setSaveStatus(this.saveTimer ? 'saving' : 'saved');
    } catch (error) {
      console.warn('[persistence] save failed', error);
      this.setSaveStatus('error');
    }
  }

  private setSaveStatus(status: SaveStatus): void {
    if (status === this.saveStatus) return;
    this.saveStatus = status;
    for (const listener of this.saveListeners) listener();
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush(), this.options.saveDebounceMs ?? 300);
  }
}
