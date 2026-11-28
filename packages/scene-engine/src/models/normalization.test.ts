import { describe, expect, it } from 'vitest';
import { normalizeModel, turnToward } from './normalization';

describe('model normalization', () => {
  it('grounds and centres an offset model at the requested height without stretching', () => {
    const min: [number, number, number] = [-3, -2, 7];
    const max: [number, number, number] = [1, 6, 9];
    const fit = normalizeModel({ min, max }, 2);
    expect(fit.scale).toBe(0.25);
    expect(min[1] * fit.scale + fit.offset[1]).toBe(0);
    expect(max[1] * fit.scale + fit.offset[1]).toBe(2);
    for (const axis of [0, 2]) expect((min[axis]! + max[axis]!) / 2 * fit.scale + fit.offset[axis]!).toBe(0);
  });
  it('caps the footprint of wide props instead of overflowing a layout slot', () => {
    const fit = normalizeModel({ min: [-5, 0, -1], max: [5, 2, 1] }, 2, 1);
    expect(fit.scale).toBe(0.1);
    expect(10 * fit.scale).toBe(1);
  });
  it('does not emit NaN or zero transforms for empty, inverted or corrupt bounds', () => {
    for (const bounds of [
      { min: [0, 0, 0], max: [0, 0, 0] },
      { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] },
      { min: [0, 2, 0], max: [1, 1, 1] },
    ]) {
      const fit = normalizeModel({ min: [bounds.min[0]!, bounds.min[1]!, bounds.min[2]!], max: [bounds.max[0]!, bounds.max[1]!, bounds.max[2]!] }, 1);
      expect(fit).toEqual({ scale: 1, offset: [0, 0, 0] });
    }
  });
  it('turns across the angular seam along the short arc', () => {
    const current = Math.PI - 0.05;
    const result = turnToward(current, -Math.PI + 0.05, 0.1);
    expect(result).toBeGreaterThan(current);
    expect(result - current).toBeLessThan(0.1);
    expect(turnToward(1, 2, 0)).toBe(1);
  });
});
