import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { deriveBuildingConfig, THEME_IDS, type RoomState } from '@memory-palace/shared';
import { KAY, KAY_ASSET_PATHS, WORLD_HDR } from './kaykit-catalog';
import { MODEL_REGISTRY, MODEL_TEXTURES } from '../registry/asset-registry';
import { buildingComposition } from '../palaces/building-composition';
import { cloneModel, modelBounds } from './model-resources';
import { normalizeModel } from './normalization';
import { smoothGeometry } from './smooth-geometry';
import { TILE_SCALE, hexLayout } from '../world/hex-layout';

const root = fileURLToPath(new URL('../../../../apps/web/public/', import.meta.url));
interface Document { buffers?: { uri?: string; byteLength: number }[]; images?: { uri?: string }[]; textures?: unknown; extensionsRequired?: string[] }
function document(path: string): Document {
  const bytes = readFileSync(path);
  return JSON.parse(path.endsWith('.glb') ? bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString() : bytes.toString()) as Document;
}
async function geometry(url: string) {
  const path = resolve(root, `.${url}`), json = document(path);
  if (path.endsWith('.glb')) {
    const bytes = readFileSync(path), start = 28 + bytes.readUInt32LE(12);
    json.buffers = [{ byteLength: bytes.length - start, uri: `data:application/octet-stream;base64,${bytes.subarray(start).toString('base64')}` }];
  } else for (const buffer of json.buffers ?? []) buffer.uri = `data:application/octet-stream;base64,${readFileSync(resolve(dirname(path), buffer.uri!)).toString('base64')}`;
  delete json.images; delete json.textures;
  return new GLTFLoader().parseAsync(JSON.stringify(json, (key, value: unknown) => key.endsWith('Texture') ? undefined : value), '');
}
beforeAll(() => { if (!globalThis.ProgressEvent) vi.stubGlobal('ProgressEvent', class ProgressEvent {}); });
afterAll(() => vi.unstubAllGlobals());

describe('offline KayKit asset contract', () => {
  it('resolves every referenced catalog file, relative buffer and texture without decoders or network', () => {
    for (const url of KAY_ASSET_PATHS) {
      expect(url.startsWith('/assets/')).toBe(true);
      const path = resolve(root, `.${url}`); expect(existsSync(path), url).toBe(true);
      if (!/\.(gltf|glb)$/.test(path)) continue;
      const json = document(path);
      expect(json.extensionsRequired ?? []).not.toContain('KHR_draco_mesh_compression');
      expect(json.extensionsRequired ?? []).not.toContain('EXT_meshopt_compression');
      for (const dependency of [...json.buffers ?? [], ...json.images ?? []]) {
        if (!dependency.uri) continue;
        expect(dependency.uri).not.toMatch(/^(https?:|\/\/)/);
        const target = resolve(dirname(path), dependency.uri);
        expect(target.startsWith(root)).toBe(true);
        expect(existsSync(target), target).toBe(true);
        if ('byteLength' in dependency && typeof dependency.byteLength === 'number') expect(statSync(target).size).toBeGreaterThanOrEqual(dependency.byteLength);
      }
    }
  });
  it('audits bytes actually reachable across all themes/growth levels, including transitive assets', () => {
    const urls = new Set<string>([...Object.values(KAY), WORLD_HDR, ...Object.values(MODEL_REGISTRY).map((m) => m.path), ...MODEL_TEXTURES.map((m) => m.path)]);
    for (const theme of THEME_IDS) for (let n = 0; n <= 8; n++) {
      const config = deriveBuildingConfig({ theme, rooms: Array.from({ length: n }, () => ({ status: 'completed' }) as RoomState) });
      for (const piece of buildingComposition(config)) urls.add(piece.path);
    }
    const files = new Set<string>();
    for (const url of urls) {
      const path = resolve(root, `.${url}`); files.add(path);
      if (!/\.(gltf|glb)$/.test(path)) continue;
      const json = document(path);
      for (const dependency of [...json.buffers ?? [], ...json.images ?? []]) if (dependency.uri) files.add(resolve(dirname(path), dependency.uri));
    }
    const size = [...files].reduce((sum, file) => sum + statSync(file).size, 0);
    expect(size).toBeGreaterThan(7_000_000);
    console.info(`Reachable runtime assets: ${files.size} files, ${size} bytes (${(size / 1048576).toFixed(2)} MiB). Includes all themes, both actors, HDRI, lesson models and transitive buffers/textures.`);
  });
  it('uses the real pointy hex footprint, grounded top, and correct mill pivot', async () => {
    const { scene } = await geometry(KAY.grass), bounds = modelBounds(scene);
    expect(bounds.max[1]).toBeCloseTo(0);
    expect((bounds.max[0] - bounds.min[0]) * TILE_SCALE).toBeCloseTo(1.24);
    const tiles = hexLayout(42, 0);
    const a = tiles.find((t) => t.id === '0:0')!, b = tiles.find((t) => t.id === '1:0')!;
    expect(b.x - a.x).toBeCloseTo((bounds.max[0] - bounds.min[0]) * TILE_SCALE);
    const windmill = await geometry('/assets/models/kaykit-hex/buildings/red/building_windmill_red.gltf');
    const fan = windmill.scene.getObjectByName('building_windmill_top_fan_red');
    expect(fan).toBeDefined(); expect(fan?.parent?.name).toContain('windmill');
    const watermill = await geometry('/assets/models/kaykit-hex/buildings/green/building_watermill_green.gltf');
    const wheel = watermill.scene.getObjectByName('building_watermill_wheel_green') as THREE.Mesh;
    expect(wheel).toBeDefined();
    wheel.geometry.computeBoundingBox();
    const size = wheel.geometry.boundingBox!.getSize(new THREE.Vector3());
    expect(size.z).toBeLessThan(size.x); expect(size.z).toBeLessThan(size.y);
    // The wheel lies in XY: animation must turn around Z, never tumble around X.

  });
  it('fits both actors, isolates skeletons and animates the actual safe clip set', async () => {
    for (const path of [KAY.mage, KAY.rogue]) {
      const loaded = await geometry(path), clips = loaded.animations.map((c) => c.name);
      expect(clips).toEqual(expect.arrayContaining(['Walking_A', 'Interact', 'Cheer', 'Spellcast_Raise', 'Spellcasting', 'Unarmed_Idle', 'Use_Item']));
      const a = cloneModel(loaded.scene, false, true), b = cloneModel(loaded.scene, false, true);
      const skins = (root: THREE.Object3D) => { const result: THREE.SkinnedMesh[] = []; root.traverse((n) => { if (n instanceof THREE.SkinnedMesh) result.push(n); }); return result; };
      const sa = skins(a), sb = skins(b);
      expect(sa.length).toBeGreaterThan(0); expect(sa[0]!.skeleton).not.toBe(sb[0]!.skeleton);
      expect(sa[0]!.geometry).toBe(sb[0]!.geometry); expect(sa[0]!.material).toBe(sb[0]!.material);
      const fit = normalizeModel(modelBounds(loaded.scene), 1.65);
      expect(fit.scale).toBeGreaterThan(0); expect(fit.offset.every(Number.isFinite)).toBe(true);
      const pose = (root: THREE.Object3D) => { const values: number[] = []; root.traverse((n) => values.push(...n.quaternion.toArray())); return values; };
      const before = pose(a), other = pose(b);
      const mixer = new THREE.AnimationMixer(a); mixer.clipAction(loaded.animations.find((c) => c.name === 'Spellcast_Raise')!).play(); mixer.update(0.3);
      expect(pose(a)).not.toEqual(before); expect(pose(b)).toEqual(other);
      mixer.stopAllAction(); mixer.uncacheRoot(a);
      for (const mesh of [...sa, ...sb]) mesh.skeleton.dispose();
    }
  });
  it('smooths atlas seams without mutating source geometry or skin attributes', () => {
    const original = new THREE.SphereGeometry(1, 8, 6).toNonIndexed();
    const positions = original.getAttribute('position').array.slice();
    const smooth = smoothGeometry(original);
    expect(smooth).not.toBe(original); expect(smoothGeometry(original)).toBe(smooth);
    expect(original.getAttribute('position').array).toEqual(positions);
    expect(smooth.getAttribute('uv').array).toEqual(original.getAttribute('uv').array);
    expect([...smooth.getAttribute('normal').array].every(Number.isFinite)).toBe(true);
  });
});
