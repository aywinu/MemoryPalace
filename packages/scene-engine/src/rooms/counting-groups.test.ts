import { describe, expect, it } from 'vitest';
import { createEmptyScene, type SceneObject } from '@memory-palace/shared';
import { reduceScene } from '../commands/scene-reducer';
import { countingBatches } from './counting-groups';

function group(count = 16): SceneObject[] {
  return Array.from({ length: count }, (_, i) => ({ id: `apple-${i}`, assetId: 'apple', groupId: 'fruit', position: { x: i, y: 0, z: 0 }, rotationY: 0, scale: 1, animation: 'spawn', animationLoop: false, animationNonce: 0, highlighted: false }));
}

describe('instanced counting groups', () => {
  it('instances at the threshold, grouping by both group id and asset', () => {
    expect(countingBatches(group(15))[0]?.instanced).toBe(false);
    expect(countingBatches(group())[0]?.instanced).toBe(true);
    const objects = [...group(), ...group().map((o) => ({ ...o, id: `ball-${o.id}`, assetId: 'ball' as const })), ...group().map((o) => ({ ...o, id: `second-${o.id}`, groupId: 'second' }))];
    const batches = countingBatches(objects);
    expect(batches).toHaveLength(3);
    expect(batches.every((batch) => batch.instanced && batch.objects.length === 16)).toBe(true);
  });
  it('keeps individually colored and transformed objects in the same batch without mutating them', () => {
    const objects = group().map((o, i) => ({ ...o, color: i % 2 ? '#ff0000' : '#00ff00', scale: i + 1, rotationY: i }));
    const before = structuredClone(objects);
    expect(countingBatches(objects)[0]?.objects).toEqual(objects);
    expect(countingBatches(objects)[0]?.instanced).toBe(true);
    expect(objects).toEqual(before);
  });
  it('falls back for highlights, labels and complex motion, then restores instancing', () => {
    for (const patch of [{ highlighted: true }, { label: 'apple' }, ...(['spin', 'pulse', 'fall', 'float', 'shake'] as const).map((animation) => ({ animation }))]) {
      const objects = group();
      objects[0] = { ...objects[0]!, ...patch };
      expect(countingBatches(objects)[0]?.instanced).toBe(false);
    }
    const objects = group();
    objects[0] = { ...objects[0]!, highlighted: true };
    const highlighted = countingBatches(objects)[0]!;
    objects[0] = { ...objects[0]!, highlighted: false };
    const restored = countingBatches(objects)[0]!;
    expect(restored.key).toBe(highlighted.key);
    expect(restored.instanced).toBe(true);
  });
  it('keeps per-object bounce animations instanced, including loops', () => {
    expect(countingBatches(group().map((object, i) => ({ ...object, animation: 'bounce', animationLoop: i % 2 === 0, animationNonce: i })))[0]?.instanced).toBe(true);
  });
  it('handles real large CREATE_GROUP commands and keeps labeled baskets separate', () => {
    const { scene } = reduceScene(createEmptyScene(), { version: 1, commandId: 'large', action: 'CREATE_GROUP', parameters: { groupId: 'fruit', itemAssetId: 'apple', groupCount: 10, itemsPerGroup: 12, containerAssetId: 'basket', groupLabel: 'basket {n}' } });
    const batches = countingBatches(scene.objects);
    expect(batches.find((batch) => batch.instanced)?.objects).toHaveLength(120);
    expect(batches.find((batch) => !batch.instanced)?.objects).toHaveLength(10);
  });
  it('does not instance unrelated loose objects or collide unusual group ids', () => {
    expect(countingBatches(group().map(({ groupId: _groupId, ...object }) => object))).toHaveLength(16);
    expect(countingBatches([])).toEqual([]);
  });
  it('keeps registered GLBs out of procedural batches, preserving their models and animations', () => {
    for (const assetId of ['robot', 'character', 'tree'] as const) {
      expect(countingBatches(group().map((object) => ({ ...object, assetId })))[0]?.instanced).toBe(false);
    }
  });
});
