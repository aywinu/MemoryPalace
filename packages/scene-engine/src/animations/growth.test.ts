import { describe, expect, it } from 'vitest';
import { addedModuleIds, celebrationParticles } from './growth';

describe('palace growth detection', () => {
  it('does not celebrate the first load, rerenders, reordering or removals', () => {
    expect(addedModuleIds(null, ['base', 'roof-1'])).toEqual([]);
    const previous = new Set(['base', 'roof-1']);
    expect(addedModuleIds(previous, ['roof-1', 'base'])).toEqual([]);
    expect(addedModuleIds(previous, ['base'])).toEqual([]);
    expect([...previous]).toEqual(['base', 'roof-1']);
  });
  it('finds a new floor and replacement roof, but not existing modules', () => {
    expect(addedModuleIds(new Set(['base', 'roof-1', 'decoration-garden']), ['base', 'floor-1', 'roof-2', 'decoration-garden'])).toEqual(['floor-1', 'roof-2']);
  });
});

describe('preallocated celebration layout', () => {
  it('is deterministic, finite and bounded with an upward, radial burst', () => {
    const particles = celebrationParticles(48, 71);
    expect(particles).toEqual(celebrationParticles(48, 71));
    expect(particles).not.toEqual(celebrationParticles(48, 72));
    expect(particles).toHaveLength(48);
    for (const p of particles) {
      expect(Object.values(p).every(Number.isFinite)).toBe(true);
      expect(Math.hypot(p.vx, p.vz)).toBeGreaterThanOrEqual(1.2);
      expect(Math.hypot(p.vx, p.vz)).toBeLessThan(3.3);
      expect(p.vy).toBeGreaterThanOrEqual(2);
      expect(p.vy).toBeLessThan(4.8);
      expect(p.size).toBeGreaterThan(0);
    }
    expect(celebrationParticles(0, 71)).toEqual([]);
  });
});
