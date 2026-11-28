import { describe, expect, it } from 'vitest';
import {
  ASSET_IDS,
  EXAMPLE_INTERRUPTION_REPLACEMENT,
  EXAMPLE_MULTIPLICATION_SCRIPT,
  EXAMPLE_NAVIGATION_COMMANDS,
  LocationSchema,
  NAVIGATION_ACTIONS,
  NavigationCommandSchema,
  RoomStateSchema,
  SCENE_ACTIONS,
  SceneCommandSchema,
  SceneSnapshotSchema,
  WorldStateSchema,
  createEmptyScene,
  createId,
  createSeedWorld,
  slugify,
} from './index';

describe('scene command schema', () => {
  it('accepts a CREATE_GROUP command and applies defaults', () => {
    const parsed = SceneCommandSchema.parse({
      version: 1,
      commandId: 'example-001',
      action: 'CREATE_GROUP',
      parameters: { groupId: 'apples', itemAssetId: 'apple', groupCount: 3, itemsPerGroup: 4 },
    });
    if (parsed.action !== 'CREATE_GROUP') throw new Error('discriminated union did not narrow');
    expect(parsed.parameters.layout).toBe('row');
    expect(parsed.parameters.animation).toBe('spawn');
  });

  it('rejects unknown assets, wrong versions and out-of-range counts', () => {
    const base = { version: 1, commandId: 'x', action: 'CREATE_GROUP' };
    const params = { groupId: 'g', itemAssetId: 'apple', groupCount: 3, itemsPerGroup: 4 };
    expect(SceneCommandSchema.safeParse({ ...base, parameters: { ...params, itemAssetId: 'dragon' } }).success).toBe(false);
    expect(SceneCommandSchema.safeParse({ ...base, version: 2, parameters: params }).success).toBe(false);
    expect(SceneCommandSchema.safeParse({ ...base, parameters: { ...params, groupCount: 99 } }).success).toBe(false);
  });

  it('rejects unknown actions (no arbitrary code paths) and non-kebab ids', () => {
    expect(SceneCommandSchema.safeParse({ version: 1, commandId: 'x', action: 'RUN_JAVASCRIPT', parameters: {} }).success).toBe(false);
    expect(SceneCommandSchema.safeParse({ version: 1, commandId: 'x', action: 'REMOVE_OBJECT', parameters: { targetId: 'Bad Id!' } }).success).toBe(false);
  });

  it('validates colors and delays', () => {
    const ok = { version: 1, commandId: 'x', action: 'HIGHLIGHT_OBJECT', parameters: { targetId: 'a', color: '#ff0000' } };
    expect(SceneCommandSchema.safeParse(ok).success).toBe(true);
    expect(SceneCommandSchema.safeParse({ ...ok, parameters: { targetId: 'a', color: 'red' } }).success).toBe(false);
    expect(SceneCommandSchema.safeParse({ ...ok, delayMs: 60_000 }).success).toBe(false);
  });

  it('every action has a schema and the asset vocabulary is non-empty', () => {
    expect(SCENE_ACTIONS.length).toBeGreaterThanOrEqual(10);
    expect(ASSET_IDS).toContain('apple');
  });
});

describe('navigation command schema', () => {
  it('parses CREATE_ROOM with defaults', () => {
    const parsed = NavigationCommandSchema.parse({ version: 1, commandId: 'n1', action: 'CREATE_ROOM', parameters: { title: 'Photosynthesis' } });
    if (parsed.action !== 'CREATE_ROOM') throw new Error('discriminated union did not narrow');
    expect(parsed.parameters.captureCurrentScene).toBe(false);
    expect(parsed.parameters.enterRoom).toBe(true);
  });

  it('requires a target for SELECT_PALACE', () => {
    expect(NavigationCommandSchema.safeParse({ version: 1, commandId: 'n', action: 'SELECT_PALACE', parameters: {} }).success).toBe(false);
  });

  it('covers the navigation vocabulary from the brief', () => {
    for (const action of ['LIST_PALACES', 'CREATE_PALACE', 'SELECT_PALACE', 'RENAME_PALACE', 'LIST_ROOMS', 'CREATE_ROOM', 'SELECT_ROOM', 'NAVIGATE_BACK', 'NAVIGATE_TO_WORLD', 'GET_CURRENT_LOCATION']) {
      expect(NAVIGATION_ACTIONS).toContain(action);
    }
  });

  it('validates locations', () => {
    expect(LocationSchema.safeParse({ view: 'room', palaceId: 'palace-physics', roomId: 'room-gravity' }).success).toBe(true);
    expect(LocationSchema.safeParse({ view: 'room', palaceId: 'palace-physics' }).success).toBe(false);
  });
});

describe('fixtures', () => {
  it('every example payload is valid', () => {
    for (const command of [...EXAMPLE_MULTIPLICATION_SCRIPT, ...EXAMPLE_INTERRUPTION_REPLACEMENT]) {
      expect(SceneCommandSchema.safeParse(command).success, command.commandId).toBe(true);
    }
    for (const command of EXAMPLE_NAVIGATION_COMMANDS) {
      expect(NavigationCommandSchema.safeParse(command).success, command.commandId).toBe(true);
    }
  });
});

describe('world, palace and room state', () => {
  it('seed world is valid and has three palaces', () => {
    const world = WorldStateSchema.parse(createSeedWorld('2026-01-01T00:00:00.000Z'));
    expect(world.palaces.map((p) => p.id)).toEqual(['palace-mathematics', 'palace-physics', 'palace-computer-science']);
    expect(world.palaces.every((p) => p.rooms.every((r) => r.palaceId === p.id))).toBe(true);
  });

  it('room defaults are applied', () => {
    const room = RoomStateSchema.parse({ id: 'room-x', palaceId: 'palace-x', title: 'X', topic: 'X', scene: createEmptyScene(), createdAt: 'now', updatedAt: 'now' });
    expect(room).toMatchObject({ status: 'new', summary: '', keyConcepts: [], education: {} });
  });

  it('empty scene is a valid snapshot', () => {
    expect(SceneSnapshotSchema.safeParse(createEmptyScene()).success).toBe(true);
  });
});

describe('helpers', () => {
  it('slugify and createId produce valid ids', () => {
    expect(slugify('Física Cuántica!')).toBe('fisica-cuantica');
    expect(createId('room')).toMatch(/^room-[a-z0-9-]+$/);
    expect(createId('room')).not.toBe(createId('room'));
  });
});
