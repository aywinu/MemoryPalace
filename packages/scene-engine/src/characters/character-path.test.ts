import { describe, expect, it } from 'vitest';
import { characterPath, sampleCharacterPath } from './character-path';
describe('island promenades', () => {
  it('is deterministic, closed and stays in the front pedestrian strip', () => {
    const path = characterPath(98, 1);
    expect(path).toEqual(characterPath(98, 1)); expect(path).not.toEqual(characterPath(99, 1));
    const sample = { x: 0, z: 0, yaw: 0, clip: '' };
    const first = { ...sampleCharacterPath(path, 0, sample) };
    expect(sampleCharacterPath(path, (path.walkSeconds + path.pauseSeconds) * 4, sample)).toEqual(first);
    const clips = new Set<string>();
    for (let t = 0; t < 80; t += 0.1) {
      expect(sampleCharacterPath(path, t, sample)).toBe(sample);
      expect(Math.abs(sample.x)).toBeLessThanOrEqual(1.6); expect(sample.z).toBeGreaterThan(1.8); expect(sample.z).toBeLessThan(2.5);
      expect(Number.isFinite(sample.yaw)).toBe(true); clips.add(sample.clip);
    }
    expect([...clips]).toEqual(expect.arrayContaining(['Walking_A', 'Cheer', 'Interact']));
  });
  it('holds position during a pause and chooses distinct actor phases', () => {
    const path = characterPath(1, 0), out = { x: 0, z: 0, yaw: 0, clip: '' };
    const paused = { ...sampleCharacterPath(path, path.walkSeconds + 0.1, out) };
    expect(sampleCharacterPath(path, path.walkSeconds + 1, out)).toEqual(paused);
    expect(characterPath(1, 1).phase - path.phase).toBeGreaterThan(2.8);
  });
});
