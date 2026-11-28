import { describe, expect, it } from 'vitest';
import { createEmptyScene } from '@memory-palace/shared';
import { reduceScene } from '../commands/scene-reducer';
import { guideLoop, guideReaction, studentCount } from './guide-behavior';

describe('snapshot-driven guide', () => {
  it('reacts to CREATE_GROUP and SHOW_LABEL, including replaced label text', () => {
    const empty = createEmptyScene();
    const group = reduceScene(empty, { version: 1, commandId: 'g', action: 'CREATE_GROUP', parameters: { groupId: 'fruit', itemAssetId: 'apple', groupCount: 2, itemsPerGroup: 3 } }).scene;
    expect(guideReaction(empty, group)).toBe('Spellcast_Raise');
    const label = reduceScene(group, { version: 1, commandId: 'l', action: 'SHOW_LABEL', parameters: { labelId: 'sum', text: '2 × 3 = 6' } }).scene;
    expect(guideReaction(group, label)).toBe('Cheer');
    const changed = { ...label, revision: label.revision + 1, labels: [{ id: 'sum', text: 'Six apples!' }] };
    expect(guideReaction(label, changed)).toBe('Cheer');
  });
  it('does not celebrate first load, repeated revisions, deletions or environment changes', () => {
    const empty = createEmptyScene();
    expect(guideReaction(undefined, empty)).toBeNull();
    expect(guideReaction(empty, empty)).toBeNull();
    const env = { ...empty, revision: 1, environment: { gravity: false } };
    expect(guideReaction(empty, env)).toBeNull();
    expect(guideReaction({ ...env, labels: [{ id: 'a', text: 'hello' }] }, { ...empty, revision: 2 })).toBeNull();
  });
  it('uses nonviolent gestures and attentive or spellcasting loops', () => {
    expect(guideLoop('speaking', 1).clip).toBe('Interact');
    expect(guideLoop('speaking', 5).clip).toBe('Use_Item');
    expect(guideLoop('listening', 5).speed).toBe(0.65);
    expect(guideLoop('thinking', 5).clip).toBe('Spellcasting');
    expect(guideLoop('idle', 5).clip).toBe('Unarmed_Idle');
  });
  it('caps residents to two per island in world and focus views', () => {
    for (let i = 0; i < 64; i++) {
      expect(studentCount(i, false, false)).toBe(2);
      expect(studentCount(i, true, true)).toBe(2);
    }
  });
  it('does not conjure when existing objects merely move', () => {
    const empty = createEmptyScene();
    const spawned = reduceScene(empty, { version: 1, commandId: 's', action: 'SPAWN_OBJECT', parameters: { objectId: 'a', assetId: 'apple', position: { x: 0, y: 0, z: 0 } } }).scene;
    expect(guideReaction(empty, spawned)).toBe('Spellcast_Raise');
    expect(guideReaction(spawned, { ...spawned, revision: 2, objects: spawned.objects.map((o) => ({ ...o, position: { x: 1, y: 0, z: 0 } })) })).toBeNull();
  });
});
