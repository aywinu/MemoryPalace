import { describe, expect, it } from 'vitest';
import { deriveBuildingConfig, THEME_IDS, type RoomState } from '@memory-palace/shared';
import { buildingComposition } from './building-composition';
import { THEME_TEAM } from '../models/kaykit-catalog';
const rooms = (count: number) => Array.from({ length: count }, () => ({ status: 'completed' }) as RoomState);
describe('subject campus composition', () => {
  it('maps every deterministic knowledge module to one unique stable plot', () => {
    for (const theme of THEME_IDS) for (let count = 0; count < 12; count++) {
      const config = deriveBuildingConfig({ theme, rooms: rooms(count) });
      const pieces = buildingComposition(config);
      expect(pieces).toEqual(buildingComposition(config));
      expect(pieces.map((p) => p.id)).toEqual(config.modules.map((m) => m.id));
      expect(new Set(pieces.map((p) => p.id)).size).toBe(pieces.length);
      expect(pieces.every((p) => p.position.every(Number.isFinite) && p.height > 0 && p.footprint > 0)).toBe(true);
      expect(pieces.find((p) => p.id === 'base')?.path).toContain(`_${THEME_TEAM[theme]}.gltf`);
      const grown = buildingComposition(deriveBuildingConfig({ theme, rooms: rooms(count + 1) }));
      for (const piece of pieces) if (grown.some((p) => p.id === piece.id)) expect(grown.find((p) => p.id === piece.id)).toEqual(piece);
    }
  });
  it('gives subjects distinct landmarks and replaces floating crystals with grounded architecture', () => {
    const campus = (theme: typeof THEME_IDS[number]) => buildingComposition(deriveBuildingConfig({ theme, rooms: rooms(8) }));
    expect(campus('mathematics').find((p) => p.id === 'base')?.path).toContain('castle_blue');
    expect(campus('physics').find((p) => p.id === 'wing-right')?.path).toContain('windmill_red');
    expect(campus('computer-science').find((p) => p.id === 'wing-right')?.path).toContain('market_green');
    expect(campus('mathematics').find((p) => p.id === 'decoration-crystal')?.position[1]).toBe(0);
  });
});
