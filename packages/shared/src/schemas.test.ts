import { describe, expect, it } from 'vitest';
import {
  NavigationCommandSchema,
  SceneCommandSchema,
  WorldStateSchema,
  createSeedWorld,
  deriveBuildingConfig,
  inferTheme,
  resolveByName,
  summarizeScene,
  createEmptyScene,
} from './index';

describe('scene command schema', () => {
  it('accepts the multiplication CREATE_GROUP command and applies defaults', () => {
    const parsed = SceneCommandSchema.parse({
      version: 1,
      commandId: 'example-001',
      action: 'CREATE_GROUP',
      parameters: { groupId: 'apples', itemAssetId: 'apple', groupCount: 3, itemsPerGroup: 4, containerAssetId: 'basket' },
    });
    expect(parsed.action).toBe('CREATE_GROUP');
    if (parsed.action !== 'CREATE_GROUP') throw new Error('narrowing');
    expect(parsed.parameters.layout).toBe('row');
    expect(parsed.parameters.animation).toBe('spawn');
  });

  it('rejects unknown assets, bad versions and out-of-range counts', () => {
    const base = { version: 1, commandId: 'x', action: 'CREATE_GROUP' };
    expect(SceneCommandSchema.safeParse({ ...base, parameters: { groupId: 'g', itemAssetId: 'dragon', groupCount: 3, itemsPerGroup: 4 } }).success).toBe(false);
    expect(SceneCommandSchema.safeParse({ ...base, version: 2, parameters: { groupId: 'g', itemAssetId: 'apple', groupCount: 3, itemsPerGroup: 4 } }).success).toBe(false);
    expect(SceneCommandSchema.safeParse({ ...base, parameters: { groupId: 'g', itemAssetId: 'apple', groupCount: 99, itemsPerGroup: 4 } }).success).toBe(false);
  });

  it('rejects unknown actions and non-kebab ids', () => {
    expect(SceneCommandSchema.safeParse({ version: 1, commandId: 'x', action: 'RUN_JAVASCRIPT', parameters: {} }).success).toBe(false);
    expect(
      SceneCommandSchema.safeParse({ version: 1, commandId: 'x', action: 'REMOVE_OBJECT', parameters: { targetId: 'Bad Id!' } }).success,
    ).toBe(false);
  });

  it('validates colors', () => {
    const ok = SceneCommandSchema.safeParse({ version: 1, commandId: 'x', action: 'HIGHLIGHT_OBJECT', parameters: { targetId: 'a', color: '#ff0000' } });
    const bad = SceneCommandSchema.safeParse({ version: 1, commandId: 'x', action: 'HIGHLIGHT_OBJECT', parameters: { targetId: 'a', color: 'red' } });
    expect(ok.success).toBe(true);
    expect(bad.success).toBe(false);
  });
});

describe('navigation command schema', () => {
  it('parses CREATE_ROOM with defaults', () => {
    const parsed = NavigationCommandSchema.parse({ version: 1, commandId: 'n1', action: 'CREATE_ROOM', parameters: { title: 'Photosynthesis' } });
    if (parsed.action !== 'CREATE_ROOM') throw new Error('narrowing');
    expect(parsed.parameters.captureCurrentScene).toBe(false);
    expect(parsed.parameters.enterRoom).toBe(true);
  });

  it('requires a target for SELECT_PALACE', () => {
    expect(NavigationCommandSchema.safeParse({ version: 1, commandId: 'n', action: 'SELECT_PALACE', parameters: {} }).success).toBe(false);
  });
});

describe('seed world', () => {
  it('is valid and contains three palaces', () => {
    const world = WorldStateSchema.parse(createSeedWorld('2026-01-01T00:00:00.000Z'));
    expect(world.palaces.map((p) => p.id)).toEqual(['palace-mathematics', 'palace-physics', 'palace-computer-science']);
  });
});

describe('deterministic building growth', () => {
  it('is reproducible and grows monotonically with rooms', () => {
    const world = createSeedWorld('2026-01-01T00:00:00.000Z');
    const math = world.palaces[0]!;
    expect(deriveBuildingConfig(math)).toEqual(deriveBuildingConfig(math));

    const small = deriveBuildingConfig({ theme: 'biology', rooms: [] });
    const bigger = deriveBuildingConfig({ theme: 'biology', rooms: math.rooms });
    expect(small.floors).toBe(1);
    expect(bigger.floors).toBeGreaterThan(small.floors);
    expect(bigger.modules.length).toBeGreaterThan(small.modules.length);
    // Existing module ids are kept when the palace grows (so only new ones animate in).
    for (const module of small.modules.filter((m) => m.kind !== 'roof')) {
      expect(bigger.modules.some((m) => m.id === module.id)).toBe(true);
    }
  });
});

describe('name resolution', () => {
  const palaces = createSeedWorld().palaces.map((p) => ({ id: p.id, name: p.name, aliases: [p.subject] }));

  it('resolves spoken names and synonyms', () => {
    expect(resolveByName(palaces, 'maths')).toMatchObject({ kind: 'match', item: { id: 'palace-mathematics' } });
    expect(resolveByName(palaces, 'my Physics Palace')).toMatchObject({ kind: 'match', item: { id: 'palace-physics' } });
    expect(resolveByName(palaces, 'palace-computer-science')).toMatchObject({ kind: 'match', item: { id: 'palace-computer-science' } });
    expect(resolveByName(palaces, 'Física')).toMatchObject({ kind: 'match', item: { id: 'palace-physics' } });
  });

  it('reports none for unknown names', () => {
    expect(resolveByName(palaces, 'cooking').kind).toBe('none');
  });

  it('reports ambiguity', () => {
    const items = [
      { id: 'a', name: 'Gravity Basics' },
      { id: 'b', name: 'Gravity Advanced' },
    ];
    expect(resolveByName(items, 'gravity').kind).toBe('ambiguous');
  });
});

describe('helpers', () => {
  it('infers themes from subjects', () => {
    expect(inferTheme('Biology')).toBe('biology');
    expect(inferTheme('Historia medieval')).toBe('history');
    expect(inferTheme('Knitting')).toBe('generic');
  });

  it('summarizes an empty scene', () => {
    expect(summarizeScene(createEmptyScene())).toMatchObject({ objectCount: 0, gravity: true });
  });
});
