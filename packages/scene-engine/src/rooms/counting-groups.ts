import type { SceneObject } from '@memory-palace/shared';
import { getAsset } from '../registry/asset-registry';

export const INSTANCE_THRESHOLD = 16;

export function countingBatches(objects: readonly SceneObject[]): { key: string; objects: SceneObject[]; instanced: boolean }[] {
  const batches = new Map<string, SceneObject[]>();
  for (const object of objects) {
    const key = JSON.stringify(object.groupId ? ['group', object.groupId, object.assetId] : ['object', object.id]);
    const batch = batches.get(key);
    if (batch) batch.push(object);
    else batches.set(key, [object]);
  }
  return [...batches].map(([key, members]) => ({ key, objects: members, instanced: getAsset(members[0]!.assetId).source === 'procedural' && members.length >= INSTANCE_THRESHOLD && members.every((object) => !object.highlighted && !object.label && (object.animation === 'none' || object.animation === 'spawn' || object.animation === 'bounce')) }));
}
