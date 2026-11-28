import { describe, expect, it } from 'vitest';
import { ASSET_IDS } from '@memory-palace/shared';
import { ASSET_PARTS, sharedPartMaterial } from './asset-parts';

describe('shared procedural parts', () => {
  it('covers the entire vocabulary with finite transforms and geometry', () => {
    for (const asset of ASSET_IDS) {
      expect(ASSET_PARTS[asset].length).toBeGreaterThan(0);
      for (const part of ASSET_PARTS[asset]) {
        expect(part.matrix.elements.every(Number.isFinite)).toBe(true);
        expect(part.geometry.getAttribute('position').count).toBeGreaterThan(0);
        expect(sharedPartMaterial(part)).toBe(sharedPartMaterial(part));
      }
    }
  });
  it('renders any number of apples with three part meshes', () => {
    expect(ASSET_PARTS.apple).toHaveLength(3);
    expect(ASSET_PARTS.apple.map((part) => part.matrix.elements[13])).toEqual([0.17, 0.37, 0.38]);
    expect(ASSET_PARTS.cube).toHaveLength(1);
  });
});
