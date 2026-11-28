import { describe, expect, it } from 'vitest';
import { bounceOffset, elapsedSinceMount, spawnScale } from './timing';

describe('object-local spawn timing', () => {
  it('keeps the stagger but finishes every index within one second', () => {
    expect(spawnScale(0.15, 0)).toBeGreaterThan(spawnScale(0.15, 12));
    for (let order = 0; order < 300; order++) {
      expect(spawnScale(0, order)).toBe(0.0001);
      expect(spawnScale(0.95, order)).toBeCloseTo(1, 12);
      expect(spawnScale(1, order)).toBe(1);
      expect(spawnScale(100, order)).toBe(1);
    }
  });

  it('counts a huge first frame instead of starting a new clock on that frame', () => {
    expect(spawnScale(elapsedSinceMount(0, 14, 10_000, 10_001), 299)).toBe(1);
  });

  it('finishes after suspended/headless wall time even when frame dt under-runs', () => {
    expect(spawnScale(elapsedSinceMount(0, 0.016, 10_000, 11_000), 299)).toBe(1);
  });

  it('starts later CREATE_GROUP objects on their own mount clock and never rewinds', () => {
    const first = elapsedSinceMount(0, 0.1, 0, 5100);
    const second = elapsedSinceMount(0, 0.1, 5000, 5100);
    expect(first).toBe(5.1);
    expect(second).toBe(0.1);
    expect(elapsedSinceMount(second, -1, 5000, 4900)).toBe(second);
    expect(spawnScale(second, 10)).toBe(0.0001);
    expect(spawnScale(elapsedSinceMount(second, 0.016, 5000, 6000), 299)).toBe(1);
  });
});

describe('counting bounce', () => {
  it('staggers per-object motion and settles at the deadline', () => {
    expect(bounceOffset(0.2, 0)).not.toBe(bounceOffset(0.2, 1));
    expect(bounceOffset(1.6, 20)).toBe(0);
    expect(bounceOffset(14, 299)).toBe(0);
  });
  it('keeps looping without changing its amplitude', () => {
    expect(bounceOffset(2, 0, true)).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) {
      expect(bounceOffset(i * 0.1, i, true)).toBeGreaterThanOrEqual(0);
      expect(bounceOffset(i * 0.1, i, true)).toBeLessThanOrEqual(0.35);
    }
  });
});
