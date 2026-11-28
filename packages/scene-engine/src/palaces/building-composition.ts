import type { BuildingConfig, ThemeId } from '@memory-palace/shared';
import { buildingPath, flagPath, KAY, THEME_TEAM, type BuildingType } from '../models/kaykit-catalog';
import type { Triple } from '../models/normalization';

export interface BuildingPiece { id: string; path: string; position: Triple; height: number; footprint: number; rotation: number }
const LANDMARK: Record<ThemeId, BuildingType> = { mathematics: 'castle', physics: 'church', 'computer-science': 'tower_B', biology: 'tavern', history: 'castle', chemistry: 'church', language: 'tavern', generic: 'castle' };
const ANNEX: Record<ThemeId, BuildingType> = { mathematics: 'church', physics: 'windmill', 'computer-science': 'market', biology: 'watermill', history: 'home_B', chemistry: 'blacksmith', language: 'home_A', generic: 'home_B' };

/** A campus, not a stack of complete houses. Each knowledge module owns a stable
 * plot; roof milestones add a rear pavilion. No free-floating roof crystals. */
export function buildingComposition(config: BuildingConfig): BuildingPiece[] {
  const color = config.appearance?.team ?? THEME_TEAM[config.theme];
  const landmarks: Record<string, BuildingType> = { castle:'castle',church:'church',tower:'tower_B',market:'market',windmill:'windmill',library:'tavern',observatory:'tower_A',temple:'church' };
  const landmark = config.appearance?.landmark ? landmarks[config.appearance.landmark]! : LANDMARK[config.theme];
  return config.modules.map((module): BuildingPiece => {
    const base = { id: module.id, path: buildingPath('home_A', color), position: [0, 0, 0] as Triple, height: 1.2, footprint: 1.1, rotation: 0 };
    switch (module.kind) {
      case 'base': return { ...base, path: buildingPath(landmark, color), position: [0, 0, -0.3], height: 3.7, footprint: 2.5 };
      case 'floor': return { ...base, path: buildingPath(module.index % 2 ? 'tower_A' : 'tower_B', color), position: [module.index === 1 ? -1.6 : module.index === 2 ? 1.6 : 0, 0, module.index === 3 ? -2.8 : -1.65], height: 2 + module.index * 0.3, footprint: 1.05 };
      case 'wing': return { ...base, path: buildingPath(ANNEX[config.theme], color), position: [module.index * 2.25, 0, 0], height: 1.8, footprint: 1.45, rotation: module.index * -0.18 };
      case 'tower': return { ...base, path: buildingPath('tower_B', color), position: [-2.7, 0, -1.6], height: 3.1, footprint: 1.1 };
      case 'roof': return { ...base, path: buildingPath(ANNEX[config.theme], color), position: [2.6, 0, -2.2], height: 1.35 + module.index * 0.13, footprint: 1.3 };
      case 'decoration': {
        switch (module.decoration) {
          case 'garden': return { ...base, path: KAY.trees, position: [-2.7, 0, 1.2], height: 0.8, footprint: 1 };
          case 'banner': return { ...base, path: flagPath(color), position: [1.5, 0, 1.1], height: 1.6, footprint: 0.65 };
          case 'lanterns': return { ...base, path: buildingPath('market', color), position: [-1.6, 0, 1], height: 1, footprint: 0.9 };
          case 'fountain': return { ...base, path: buildingPath('well', color), position: [2.6, 0, 1.25], height: 0.85, footprint: 0.8 };
          case 'crystal': return { ...base, path: buildingPath('home_B', color), position: [-3.3, 0, -0.3], height: 1.3, footprint: 0.95 };
          default: return base;
        }
      }
    }
  });
}
