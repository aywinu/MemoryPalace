import { describe, expect, it } from 'vitest';
import { createEmptyScene, createSeedWorld, deriveBuildingConfig, summarizeWorld, type SceneSnapshot } from '@memory-palace/shared';
import { SceneController } from '@memory-palace/scene-engine/core';
import { MockVoiceAgent } from '@memory-palace/voice-agent';
import { executeNavigation, type AppState } from './navigation';
import { AppStore } from './app-store';
import { LocalStoragePalaceRepository, STORAGE_KEY, type KeyValueStorage } from './local-storage-repository';
import { createAgentToolRouter } from '../integrations/agent-bridge';

const NOW = '2026-11-28T00:00:00.000Z';
const deps = (scene: SceneSnapshot = createEmptyScene()) => ({ now: () => NOW, captureScene: () => scene });
const start = (): AppState => ({ world: createSeedWorld(NOW), location: { view: 'world' } });
const cmd = (action: string, parameters: Record<string, unknown> = {}) => ({ version: 1, commandId: `t-${action}`, action, parameters });

describe('navigation state machine', () => {
  it('world → palace → room → back → back', () => {
    let state = start();
    state = executeNavigation(state, cmd('SELECT_PALACE', { target: 'maths' }), deps()).state;
    expect(state.location).toEqual({ view: 'palace', palaceId: 'palace-mathematics' });
    state = executeNavigation(state, cmd('SELECT_ROOM', { target: 'multiplication' }), deps()).state;
    expect(state.location).toEqual({ view: 'room', palaceId: 'palace-mathematics', roomId: 'room-multiplication' });
    state = executeNavigation(state, cmd('NAVIGATE_BACK'), deps()).state;
    expect(state.location.view).toBe('palace');
    state = executeNavigation(state, cmd('NAVIGATE_BACK'), deps()).state;
    expect(state.location.view).toBe('world');
  });

  it('jumps straight to a room in another palace ("go back to where we studied gravity")', () => {
    const { state, result } = executeNavigation(start(), cmd('SELECT_ROOM', { target: 'gravity' }), deps());
    expect(result.ok).toBe(true);
    expect(state.location).toEqual({ view: 'room', palaceId: 'palace-physics', roomId: 'room-gravity' });
    expect(result.location.label).toContain('Physics');
  });

  it('reports NOT_FOUND with candidates and leaves state untouched', () => {
    const initial = start();
    const { state, result } = executeNavigation(initial, cmd('SELECT_PALACE', { target: 'cooking' }), deps());
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('NOT_FOUND');
    expect(result.error?.candidates).toContain('Physics');
    expect(state).toBe(initial);
  });

  it('rejects invalid commands', () => {
    expect(executeNavigation(start(), cmd('SELECT_PALACE', {}), deps()).result.error?.code).toBe('INVALID');
    expect(executeNavigation(start(), cmd('TELEPORT'), deps()).result.ok).toBe(false);
  });

  it('creates a palace with an inferred theme on a new island and enters it', () => {
    const { state, result } = executeNavigation(start(), cmd('CREATE_PALACE', { name: 'Biology' }), deps());
    const palace = state.world.palaces.find((p) => p.name === 'Biology')!;
    expect(result.ok).toBe(true);
    expect(palace).toMatchObject({ id: 'palace-biology', theme: 'biology', islandIndex: 3, rooms: [] });
    expect(state.location).toEqual({ view: 'palace', palaceId: 'palace-biology' });
    expect(executeNavigation(state, cmd('CREATE_PALACE', { name: 'biology' }), deps()).result.error?.code).toBe('CONFLICT');
  });

  it('creates a room in the current palace and the building grows', () => {
    let state = executeNavigation(start(), cmd('SELECT_PALACE', { target: 'Computer Science' }), deps()).state;
    const before = deriveBuildingConfig(state.world.palaces[2]!);
    const outcome = executeNavigation(state, cmd('CREATE_ROOM', { title: 'Algorithms' }), deps());
    state = outcome.state;
    const after = deriveBuildingConfig(state.world.palaces[2]!);
    expect(state.location).toMatchObject({ view: 'room', roomId: 'room-algorithms' });
    expect(after.modules.length).toBeGreaterThan(before.modules.length);
    expect(outcome.result.data).toMatchObject({ growthLevel: { before: before.growthLevel, after: after.growthLevel } });
  });

  it('CREATE_ROOM needs a palace when called from the world', () => {
    expect(executeNavigation(start(), cmd('CREATE_ROOM', { title: 'Orphan' }), deps()).result.error?.code).toBe('INVALID');
  });

  it('"save this as a new room" captures the current scene', () => {
    const scene = { ...createEmptyScene(), revision: 9 };
    let state = executeNavigation(start(), cmd('SELECT_ROOM', { target: 'multiplication' }), deps()).state;
    state = executeNavigation(state, cmd('CREATE_ROOM', { title: 'Multiplication Practice', captureCurrentScene: true, enterRoom: false }), deps(scene)).state;
    const saved = state.world.palaces[0]!.rooms.find((r) => r.title === 'Multiplication Practice')!;
    expect(saved.scene.revision).toBe(9);
    expect(state.location).toMatchObject({ roomId: 'room-multiplication' });
  });

  it('auto-saves the scene when leaving a room', () => {
    const scene = { ...createEmptyScene(), revision: 4 };
    let state = executeNavigation(start(), cmd('SELECT_ROOM', { target: 'gravity' }), deps()).state;
    state = executeNavigation(state, cmd('NAVIGATE_TO_WORLD'), deps(scene)).state;
    expect(state.world.palaces[1]!.rooms.find((r) => r.id === 'room-gravity')!.scene.revision).toBe(4);
  });

  it('finds knowledge across palaces', () => {
    const { result } = executeNavigation(start(), cmd('FIND_KNOWLEDGE', { query: 'exponential growth' }), deps());
    expect((result.data as { hits: Array<{ roomId: string }> }).hits[0]?.roomId).toBe('room-exponential-functions');
  });

  it('renames and completes rooms', () => {
    let state = executeNavigation(start(), cmd('SELECT_ROOM', { target: 'fractions' }), deps()).state;
    state = executeNavigation(state, cmd('RENAME_ROOM', { newName: 'Pizza Fractions' }), deps()).state;
    state = executeNavigation(state, cmd('SET_ROOM_STATUS', { status: 'completed' }), deps()).state;
    expect(state.world.palaces[0]!.rooms.find((r) => r.id === 'room-fractions')).toMatchObject({ title: 'Pizza Fractions', status: 'completed' });
  });
});

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('persistence', () => {
  it('round-trips the world and recovers from corrupt data', async () => {
    const storage = memoryStorage();
    const repo = new LocalStoragePalaceRepository(storage);
    const world = createSeedWorld(NOW);
    await repo.saveWorld({ ...world, palaces: world.palaces.slice(0, 1) });
    expect((await repo.loadWorld()).palaces).toHaveLength(1);
    storage.setItem(STORAGE_KEY, '{not json');
    expect((await repo.loadWorld()).palaces).toHaveLength(3);
  });
});

describe('integration: mock agent → router → store + scene engine', () => {
  it('runs the demo script end to end', async () => {
    const repository = new LocalStoragePalaceRepository(memoryStorage());
    const scene = new SceneController();
    const store = new AppStore({ repository, initialWorld: createSeedWorld(NOW), captureScene: () => scene.getSnapshot(), saveDebounceMs: 0 });
    // Same wiring as integrations/runtime.ts (minus window/DOM).
    let roomOnScreen: string | null = null;
    store.subscribe(() => {
      const { location, world } = store.getState();
      const roomId = location.view === 'room' ? location.roomId : null;
      if (roomId === roomOnScreen) return;
      roomOnScreen = roomId;
      if (location.view === 'room') scene.load(world.palaces.find((p) => p.id === location.palaceId)!.rooms.find((r) => r.id === location.roomId)!.scene);
    });
    const agent = new MockVoiceAgent({
      router: createAgentToolRouter(store, scene),
      getContext: () => ({ location: store.describeLocation(), world: summarizeWorld(store.getState().world) }),
      pacing: 0,
    });

    await agent.sendText('Take me to Mathematics');
    expect(store.getState().location).toEqual({ view: 'palace', palaceId: 'palace-mathematics' });

    await agent.sendText("Let's learn multiplication");
    expect(store.getState().location).toMatchObject({ view: 'room', roomId: 'room-multiplication' });
    expect(scene.getSnapshot().objects.filter((o) => o.assetId === 'basket')).toHaveLength(3);
    expect(scene.getSnapshot().objects.filter((o) => o.assetId === 'apple')).toHaveLength(12);

    await agent.sendText('Wait, show me only two baskets');
    expect(scene.getSnapshot().objects.filter((o) => o.assetId === 'basket')).toHaveLength(2);

    const roomsBefore = store.getState().world.palaces[0]!.rooms.length;
    await agent.sendText('Save this as a new room');
    expect(store.getState().world.palaces[0]!.rooms.length).toBe(roomsBefore + 1);

    await agent.sendText('Take me back outside');
    expect(store.getState().location).toEqual({ view: 'world' });
    scene.dispose();
  });
});


describe('Round 4 DNA integration', () => {
  it('runs MockVoiceAgent → router → SceneController and saves the built model', async () => {
    const scene = new SceneController();
    const store = new AppStore({ repository: new LocalStoragePalaceRepository(memoryStorage()), initialWorld: createSeedWorld(NOW), captureScene: () => scene.getSnapshot(), saveDebounceMs: 0 });
    const agent = new MockVoiceAgent({ router: createAgentToolRouter(store, scene), getContext: () => ({ location: store.describeLocation(), world: summarizeWorld(store.getState().world) }), pacing: 0 });
    const failures: unknown[] = [];
    agent.on(event => { if (event.type === 'tool' && !event.outcome.ok) failures.push(event.outcome); });
    await agent.sendText('explain DNA');
    expect(failures).toEqual([]);
    expect(store.getState().location.view).toBe('room');
    const dna = scene.getSnapshot().objects.find(o => o.id === 'dna');
    expect(dna?.model?.parts).toHaveLength(42);
    expect(dna?.model?.parts.find(p => p.id === 'rung-1-a')?.highlighted).toBe(true);
    expect(scene.getSnapshot().labels.find(l => l.id === 'dna-key')?.text).toContain('A ↔ T');
    await agent.sendText('Save this as a new room');
    expect(store.getState().world.palaces.flatMap(p => p.rooms).some(r => r.scene.objects.some(o => o.id === 'dna' && o.model?.parts.length === 42))).toBe(true);
    scene.dispose();
    await agent.disconnect();
  });
});

describe('autosave and save failures', () => {
  function setup(storage: KeyValueStorage) {
    const scene = new SceneController();
    const store = new AppStore({
      repository: new LocalStoragePalaceRepository(storage),
      initialWorld: createSeedWorld(NOW),
      captureScene: () => scene.getSnapshot(),
      saveDebounceMs: 0,
    });
    return { scene, store };
  }

  it('reports a failed write (quota) without throwing, then recovers', async () => {
    const storage = memoryStorage();
    let failing = true;
    const flaky: KeyValueStorage = { ...storage, setItem: (k, v) => (failing ? (() => { throw new Error('QuotaExceededError'); })() : storage.setItem(k, v)) };
    const { store } = setup(flaky);
    await expect(store.flush()).resolves.toBeUndefined();
    expect(store.getSaveStatus()).toBe('error');
    failing = false;
    await store.flush();
    expect(store.getSaveStatus()).toBe('saved');
  });

  it('autosaves the live scene into the current room only, and a reload restores it', async () => {
    const storage = memoryStorage();
    const { scene, store } = setup(storage);
    store.run('SELECT_ROOM', { target: 'fractions' });
    scene.load(store.getState().world.palaces[0]!.rooms.find((r) => r.id === 'room-fractions')!.scene);
    scene.execute({ version: 1, commandId: 'c1', action: 'SPAWN_OBJECT', parameters: { objectId: 'auto-apple', assetId: 'ball', position: { x: 0, y: 1, z: 0 } } } as never);
    store.autosaveScene();
    await store.flush();
    const reloaded = await new LocalStoragePalaceRepository(storage).loadWorld();
    const rooms = reloaded.palaces.flatMap((p) => p.rooms);
    expect(rooms.find((r) => r.id === 'room-fractions')!.scene.objects.some((o) => o.id === 'auto-apple')).toBe(true);
    expect(rooms.filter((r) => r.id !== 'room-fractions').some((r) => r.scene.objects.some((o) => o.id === 'auto-apple'))).toBe(false);
  });

  it('resetDemo still resets in memory when storage is blocked, and reports it', async () => {
    const storage = memoryStorage();
    const blocked: KeyValueStorage = { ...storage, setItem: () => { throw new Error('QuotaExceededError'); } };
    const { store } = setup(blocked);
    store.run('SELECT_PALACE', { target: 'palace-mathematics' });
    await expect(store.resetDemo()).resolves.toBeUndefined();
    expect(store.getState().location).toEqual({ view: 'world' });
    expect(store.getState().world.palaces).toHaveLength(3);
    expect(store.getSaveStatus()).toBe('error');
  });

  it('does nothing outside a room or when the scene has not changed', () => {
    const { store } = setup(memoryStorage());
    const before = store.getState();
    store.autosaveScene();
    expect(store.getState()).toBe(before);
  });
});
