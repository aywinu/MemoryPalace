import { describe, expect, it } from 'vitest';
import { hexDistance, hexLayout, simplexNoise, TILE_SCALE } from './hex-layout';

describe('growing hex islands', () => {
  it('is seeded, repeatable and never shifts or replaces existing tiles', () => {
    for (const seed of [0, 1, 42, 4294967295]) {
      let previous = hexLayout(seed, 0);
      expect(previous).toHaveLength(37);
      for (let level = 1; level <= 10; level++) {
        const next = hexLayout(seed, level);
        expect(next).toEqual(hexLayout(seed, level));
        expect(next.length).toBeGreaterThan(previous.length);
        for (const tile of previous) expect(next.find((t) => t.id === tile.id)).toEqual(tile);
        previous = next;
      }
    }
    expect(hexLayout(1, 5)).not.toEqual(hexLayout(2, 5));
  });
  it('has unique axial cells with no overlapping tile interiors and an open spillway', () => {
    const tiles = hexLayout(42, 10);
    expect(new Set(tiles.map((t) => t.id)).size).toBe(tiles.length);
    for (const a of tiles) {
      expect(hexDistance(a.q, a.r)).toBe(a.ring);
      for (const b of tiles) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(2 * TILE_SCALE - 1e-8);
    }
    expect(tiles.find((t) => t.id === '3:0')?.kind).toBe('water');
    expect(tiles.some((t) => t.id === '4:0')).toBe(false);
    expect(hexLayout(0, -4)).toEqual(hexLayout(0, 0));
    expect(hexLayout(0, 99)).toEqual(hexLayout(0, 10));
  });
  it('has seeded continuous organic noise', () => {
    const a = simplexNoise(7), b = simplexNoise(7), c = simplexNoise(8);
    expect(a(0.31, 0.67)).toBe(b(0.31, 0.67)); expect(a(0.31, 0.67)).not.toBe(c(0.31, 0.67));
    for (let i = -20; i < 20; i++) {
      expect(Math.abs(a(i * 0.1, 0.6))).toBeLessThan(1.1);
      expect(Math.abs(a(i * 0.1 + 0.0001, 0.6) - a(i * 0.1, 0.6))).toBeLessThan(0.002);
    }
  });
});
