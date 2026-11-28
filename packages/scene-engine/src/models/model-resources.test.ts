import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MODEL_REGISTRY, type ModelId } from '../registry/asset-registry';
import { cloneModel, modelBounds } from './model-resources';
import { normalizeModel } from './normalization';

/** Parse actual geometry/skins/clips offline. Strip only texture references from
 * the in-memory test copy; no DOM, image decoding, WebGL, network or asset edits.
 */
async function loadGeometry(id: ModelId) {
  const data = readFileSync(new URL(`../../../../apps/web/public${MODEL_REGISTRY[id].path}`, import.meta.url));
  const jsonLength = data.readUInt32LE(12);
  const source = JSON.parse(data.subarray(20, 20 + jsonLength).toString()) as Record<string, unknown>;
  const bin = data.subarray(20 + jsonLength + 8);
  source.buffers = [{ byteLength: bin.length, uri: `data:application/octet-stream;base64,${bin.toString('base64')}` }];
  delete source.images;
  delete source.textures;
  const json = JSON.stringify(source, (key, value: unknown) => key.endsWith('Texture') ? undefined : value);
  return new GLTFLoader().parseAsync(json, '');
}
function skinned(root: THREE.Object3D): THREE.SkinnedMesh[] {
  const result: THREE.SkinnedMesh[] = [];
  root.traverse((node) => { if (node instanceof THREE.SkinnedMesh) result.push(node); });
  return result;
}
function pose(root: THREE.Object3D) {
  const values: number[] = [];
  root.traverse((node) => values.push(...node.position.toArray(), ...node.quaternion.toArray()));
  return values;
}

beforeAll(() => {
  if (!globalThis.ProgressEvent) vi.stubGlobal('ProgressEvent', class ProgressEvent {});
});
afterAll(() => vi.unstubAllGlobals());

describe('real bundled GLB geometry and animation', () => {
  it('fits every model to a finite grounded height using transformed rest-pose bounds', async () => {
    for (const id of Object.keys(MODEL_REGISTRY) as ModelId[]) {
      const { scene } = await loadGeometry(id);
      const bounds = modelBounds(scene);
      const fit = normalizeModel(bounds, 1.4);
      expect(fit.scale).toBeGreaterThan(0);
      expect([...bounds.min, ...bounds.max, fit.scale, ...fit.offset].every(Number.isFinite)).toBe(true);
      expect(bounds.min[1] * fit.scale + fit.offset[1]).toBeCloseTo(0, 6);
      expect(bounds.max[1] * fit.scale + fit.offset[1]).toBeCloseTo(1.4, 6);
      expect(modelBounds(scene)).toBe(bounds);
    }
  });
  it('clones both guide skins independently while sharing geometry and palette materials', async () => {
    const { scene, animations } = await loadGeometry('guide');
    const first = cloneModel(scene, true, true);
    const second = cloneModel(scene, true, true);
    const originalSkins = skinned(scene);
    const firstSkins = skinned(first);
    const secondSkins = skinned(second);
    // GLTFLoader splits material primitives into meshes: two source skins, four meshes.
    expect(new Set(originalSkins.map((mesh) => mesh.skeleton)).size).toBe(2);
    expect(firstSkins).toHaveLength(originalSkins.length);
    for (let i = 0; i < firstSkins.length; i++) {
      const a = firstSkins[i]!, b = secondSkins[i]!, original = originalSkins[i]!;
      expect(a.skeleton).not.toBe(b.skeleton);
      expect(a.skeleton.bones[0]).not.toBe(b.skeleton.bones[0]);
      expect(a.geometry).toBe(b.geometry);
      expect(a.material).toBe(b.material);
      expect(a.material).not.toBe(original.material);
      if (a.morphTargetInfluences?.length) {
        expect(a.morphTargetInfluences).not.toBe(b.morphTargetInfluences);
        a.morphTargetInfluences[0] = 0.75;
        expect(b.morphTargetInfluences?.[0]).not.toBe(0.75);
      }
    }
    const firstBefore = pose(first), secondBefore = pose(second), sourceBefore = pose(scene);
    const mixer = new THREE.AnimationMixer(first);
    mixer.clipAction(animations.find((clip) => clip.name === 'Wave')!).play();
    mixer.update(0.4);
    expect(pose(first)).not.toEqual(firstBefore);
    expect(pose(second)).toEqual(secondBefore);
    expect(pose(scene)).toEqual(sourceBefore);
    mixer.stopAllAction();
    mixer.uncacheRoot(first);
    for (const instance of [first, second]) for (const mesh of skinned(instance)) mesh.skeleton.dispose();
  });
  it('has all guide and student clips used by the renderer', async () => {
    const guide = await loadGeometry('guide');
    expect(guide.animations.map((clip) => clip.name)).toEqual(expect.arrayContaining(['Idle', 'Wave', 'Yes', 'ThumbsUp', 'Walking']));
    const student = await loadGeometry('student');
    expect(student.animations.map((clip) => clip.name)).toEqual(expect.arrayContaining(['idle', 'walk']));
    const clone = cloneModel(student.scene, false, false);
    const before = pose(clone);
    const mixer = new THREE.AnimationMixer(clone);
    mixer.clipAction(student.animations.find((clip) => clip.name === 'walk')!).play();
    mixer.update(0.2);
    expect(pose(clone)).not.toEqual(before);
    mixer.stopAllAction();
    mixer.uncacheRoot(clone);
  });
});
