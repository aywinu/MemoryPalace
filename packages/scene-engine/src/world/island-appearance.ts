import type { PalaceState } from '@memory-palace/shared';
export function islandStyle(palace:Pick<PalaceState,'appearance'|'theme'>){return palace.appearance?.islandStyle??(palace.theme==='biology'?'forest':palace.theme==='history'?'autumn':'meadow');}
export const TERRAIN_COLORS = { meadow:'#73b86c',forest:'#397854',desert:'#d7a85d',snow:'#d7eafa',volcanic:'#403b48',tropical:'#42ba94',crystal:'#8c89d8',autumn:'#ad884e' } as const;
