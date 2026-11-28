import { describe, expect, it } from 'vitest';
import { normalizeColor, normalizeToolArgs, toKebabId } from './normalize-args';

describe('normalizeToolArgs', () => {
  it('turns natural model output into the canonical contract', () => {
    const out = normalizeToolArgs('build_model', {
      modelId: 'Pizza Base',
      parts: [
        { shape: 'cube', size: 0.5, position: [0, 0.1, 0], color: 'red' },
        { shape: 'ball', size: [0.2, 0.2, 0.2], color: '#F00' },
      ],
    }) as { modelId: string; parts: Array<Record<string, unknown>> };
    expect(out.modelId).toBe('pizza-base');
    expect(out.parts[0]).toMatchObject({ shape: 'box', size: { x: 0.5, y: 0.5, z: 0.5 }, position: { x: 0, y: 0.1, z: 0 }, color: '#e63946', id: 'part-1' });
    expect(out.parts[1]).toMatchObject({ shape: 'sphere', color: '#ff0000', position: { x: 0, y: 0, z: 0 } });
  });

  it('keeps part targets and normalizes camelCase ids', () => {
    expect(normalizeToolArgs('highlight_object', { targetId: 'Pizza/Slice One' })).toEqual({ targetId: 'pizza/slice-one' });
    expect(toKebabId('cheeseTopping')).toBe('cheese-topping');
  });

  it('maps unknown colour names to a safe neutral instead of failing', () => {
    expect(normalizeColor('blurple')).toBe('#b0b0b0');
    expect(normalizeColor('lightblue')).toBe('#a8dadc');
  });
});
