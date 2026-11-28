import type { PalaceState } from '@memory-palace/shared';
import { islandPosition } from '../primitives/layouts';
export function palacePosition(palace:Pick<PalaceState,'islandIndex'|'positionOffset'>){
  const p=islandPosition(palace.islandIndex),o=palace.positionOffset;return {x:p.x+(o?.x??0),y:p.y+(o?.y??0),z:p.z+(o?.z??0)};
}
export const ISLAND_TOP_Y = 0.3;
export function palaceScale(palace:Pick<PalaceState,'appearance'>){return palace.appearance?.size==='small'?0.8:palace.appearance?.size==='large'?1.2:1;}
