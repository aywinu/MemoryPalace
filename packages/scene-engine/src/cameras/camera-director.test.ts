import { describe, expect, it } from 'vitest';
import { CAMERA_TIMINGS, flightDuration, flightLift, sampleFlight, smoothStep, transitionOpacity } from './camera-director';

describe('cinematic camera director', () => {
  it('clamps easing and has smooth stationary endpoints', () => {
    expect(smoothStep(-1)).toBe(0); expect(smoothStep(2)).toBe(1);
    expect(smoothStep(0.5)).toBe(0.5);
    for (let i = 0; i < 100; i++) expect(smoothStep((i + 1) / 100)).toBeGreaterThanOrEqual(smoothStep(i / 100));
    expect(smoothStep(0.001) / 0.001).toBeLessThan(0.0001);
    expect((1 - smoothStep(0.999)) / 0.001).toBeLessThan(0.0001);
  });
  it('reuses scratch storage, hits both endpoints, rises during travel, and reverses', () => {
    const a = { x: -8, y: 3, z: 2 }, b = { x: 7, y: 5, z: -9 }, out = { x: 0, y: 0, z: 0 };
    expect(sampleFlight(a, b, 0, 5, out)).toBe(out); expect(out).toEqual(a);
    sampleFlight(a, b, 1, 5, out); expect(out.x).toBe(b.x); expect(out.y).toBeCloseTo(b.y); expect(out.z).toBe(b.z);
    sampleFlight(a, b, 0.5, 5, out); expect(out.y).toBe(9);
    for (let i = 0; i <= 20; i++) {
      const forward = sampleFlight(a, b, i / 20, 4, { ...out });
      const backward = sampleFlight(b, a, 1 - i / 20, 4, { ...out });
      expect(forward.x).toBeCloseTo(backward.x, 10); expect(forward.y).toBeCloseTo(backward.y, 10); expect(forward.z).toBeCloseTo(backward.z, 10);
    }
    expect(flightLift(a, b)).toBeGreaterThan(1);
    expect(flightLift(a, { x: 1000, y: 0, z: 1000 })).toBe(7);
  });
  it('covers the cut only after the door approach and respects reduced motion', () => {
    expect(transitionOpacity(0, true)).toBe(0);
    expect(transitionOpacity(0.38, true)).toBe(0);
    expect(transitionOpacity(CAMERA_TIMINGS.door, true)).toBe(1);
    expect(transitionOpacity(0, false)).toBe(1);
    expect(transitionOpacity(0.55, false)).toBe(0);
    for (const kind of ['intro', 'flight', 'door', 'reveal'] as const) {
      expect(flightDuration(kind, true)).toBeLessThanOrEqual(0.01);
      expect(flightDuration(kind, false)).toBe(CAMERA_TIMINGS[kind]);
    }
  });
});
