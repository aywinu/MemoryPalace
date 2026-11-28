import type { ThemeId } from '@memory-palace/shared';

/** Local CC0 KayKit atlas models. No preload-all: each view loads its own cast. */
export const HEX_ROOT = '/assets/models/kaykit-hex';
export const TEAM_COLORS = ['blue', 'green', 'red', 'yellow'] as const;
export type TeamColor = typeof TEAM_COLORS[number];
export const THEME_TEAM: Record<ThemeId, TeamColor> = {
  mathematics: 'blue', physics: 'red', 'computer-science': 'green', biology: 'green',
  history: 'yellow', chemistry: 'blue', language: 'red', generic: 'yellow',
};
export const BUILDING_TYPES = ['castle', 'church', 'home_A', 'home_B', 'tower_A', 'tower_B', 'market', 'well', 'windmill', 'watermill', 'tavern', 'blacksmith'] as const;
export type BuildingType = typeof BUILDING_TYPES[number];
export const buildingPath = (kind: BuildingType, color: TeamColor) => `${HEX_ROOT}/buildings/${color}/building_${kind}_${color}.gltf`;
export const KAY = {
  grass: `${HEX_ROOT}/tiles/base/hex_grass.gltf`,
  slope: `${HEX_ROOT}/tiles/base/hex_grass_sloped_low.gltf`,
  water: `${HEX_ROOT}/tiles/base/hex_water.gltf`,
  coast: `${HEX_ROOT}/tiles/coast/hex_coast_A.gltf`,
  river: `${HEX_ROOT}/tiles/rivers/hex_river_A.gltf`,
  hill: `${HEX_ROOT}/decoration/nature/hills_A_trees.gltf`,
  mountain: `${HEX_ROOT}/decoration/nature/mountain_A_grass_trees.gltf`,
  tree: `${HEX_ROOT}/decoration/nature/tree_single_A.gltf`,
  trees: `${HEX_ROOT}/decoration/nature/trees_B_medium.gltf`,
  rock: `${HEX_ROOT}/decoration/nature/rock_single_B.gltf`,
  cloud: `${HEX_ROOT}/decoration/nature/cloud_big.gltf`,
  stage: `${HEX_ROOT}/buildings/neutral/building_stage_B.gltf`,
  barrel: `${HEX_ROOT}/decoration/props/barrel.gltf`,
  crates: `${HEX_ROOT}/decoration/props/crate_A_small.gltf`,
  mage: '/assets/models/kaykit-characters/Mage.glb',
  rogue: '/assets/models/kaykit-characters/Rogue_Hooded.glb',
} as const;
export const flagPath = (color: TeamColor) => `${HEX_ROOT}/decoration/props/flag_${color}.gltf`;
export const WORLD_HDR = '/assets/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr';
/** Exhaustive reachable catalog, also used by the offline dependency/size audit. */
export const KAY_ASSET_PATHS = [...Object.values(KAY), ...TEAM_COLORS.flatMap((color) => [...BUILDING_TYPES.map((kind) => buildingPath(kind, color)), flagPath(color)]), WORLD_HDR];
