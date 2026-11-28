import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ASSET_REGISTRY, MODEL_REGISTRY, MODEL_TEXTURES, describeAssetCapabilities } from './asset-registry';

const publicRoot = fileURLToPath(new URL('../../../../apps/web/public/', import.meta.url));
const licenses = readFileSync(join(publicRoot, 'assets/LICENSES.md'), 'utf8');
const registered = [...Object.values(MODEL_REGISTRY), ...MODEL_TEXTURES];
function files(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

describe('bundled CC0 asset inventory', () => {
  it('gives every GLB a local path, license, author, source and disk file', () => {
    for (const asset of registered) {
      expect(asset.path.startsWith('/assets/models/')).toBe(true);
      expect(asset.path).not.toContain('..');
      expect(existsSync(join(publicRoot, asset.path))).toBe(true);
      expect(asset.license.name).toBe('CC0-1.0');
      expect(asset.license.author).toBeTruthy();
      expect(asset.license.url?.startsWith('https://')).toBe(true);
      expect(licenses).toContain(asset.path.replace('/assets/', ''));
      expect(licenses).toContain(asset.license.url);
    }
    for (const asset of Object.values(ASSET_REGISTRY).filter((asset) => asset.source === 'glb')) {
      expect(asset.model).toBeDefined();
      expect(asset.path).toBe(MODEL_REGISTRY[asset.model!].path);
      expect(asset.license).toEqual(MODEL_REGISTRY[asset.model!].license);
    }
    expect(describeAssetCapabilities().length).toBeLessThan(600);
  });
  it('accounts for every file in the supplied packs and stays inside the size budget', () => {
    // Other work may add unrelated packs to this shared workspace. Audit all files
    // in the packs this renderer registers, not somebody else's concurrent assets.
    const packs = new Set(registered.map((asset) => asset.path.split('/')[3]!));
    const inventory = [...packs].flatMap((pack) => files(join(publicRoot, 'assets/models', pack)));
    expect(inventory.sort()).toEqual(registered.map((asset) => join(publicRoot, asset.path)).sort());
    expect(inventory.reduce((sum, path) => sum + statSync(path).size, 0)).toBeLessThanOrEqual(12_000_000);
    for (const path of inventory.filter((path) => path.endsWith('.glb'))) expect(statSync(path).size).toBeLessThanOrEqual(1_500_000);
  });
  it('resolves every external GLB image beside the model, without runtime CDN or decoder dependencies', () => {
    for (const model of Object.values(MODEL_REGISTRY)) {
      const path = join(publicRoot, model.path);
      const data = readFileSync(path);
      expect(data.readUInt32LE(0)).toBe(0x46546c67);
      const json = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()) as { images?: { uri?: string }[]; extensionsRequired?: string[] };
      expect(json.extensionsRequired ?? []).not.toContain('KHR_draco_mesh_compression');
      for (const image of json.images ?? []) {
        if (!image.uri) continue;
        expect(image.uri).toBe('Textures/colormap.png');
        const texturePath = resolve(dirname(path), image.uri);
        expect(existsSync(texturePath)).toBe(true);
        expect(registered.some((entry) => join(publicRoot, entry.path) === texturePath)).toBe(true);
      }
    }
  });
});
