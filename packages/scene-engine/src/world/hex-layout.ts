import { hashString, seededRandom } from '../palaces/themes';

export const TILE_SCALE = 0.62;
export const TILE_RADIUS = 2 / Math.sqrt(3) * TILE_SCALE;
export type TileKind = 'grass' | 'slope' | 'water' | 'coast' | 'river';
export interface HexTile { id: string; q: number; r: number; x: number; z: number; ring: number; kind: TileKind }
export const hexDistance = (q: number, r: number) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
export const hexPosition = (q: number, r: number) => ({ x: (2 * q + r) * TILE_SCALE, z: Math.sqrt(3) * r * TILE_SCALE });

/** Fixed core + a seeded, ordered outer ring. Existing tiles never move or change kind.
 * Leave the east spillway open at all levels, so growth cannot bury the waterfall. */
export function hexLayout(seed: number, growthLevel: number): HexTile[] {
  const tiles: HexTile[] = [];
  for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
    const ring = hexDistance(q, r);
    if (ring > 4 || (ring === 4 && q >= 3 && r >= -1)) continue;
    let kind: TileKind = 'grass';
    if (q === 3 && r === 0) kind = 'water';
    else if (q === 2 && r === 1) kind = 'coast';
    else if (q === 2 && r === 0) kind = 'river';
    else if (ring >= 3 && r < -1 && hashString(`${seed}:${q}:${r}`) % 4 === 0) kind = 'slope';
    tiles.push({ id: `${q}:${r}`, q, r, ...hexPosition(q, r), ring, kind });
  }
  const core = tiles.filter((tile) => tile.ring < 4);
  const rim = tiles.filter((tile) => tile.ring === 4).sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
  const start = seed % rim.length;
  const ordered = [...rim.slice(start), ...rim.slice(0, start)];
  return [...core, ...ordered.slice(0, Math.floor(Math.min(10, Math.max(0, growthLevel)) * 2))];
}

/** Smooth, seeded 2D simplex noise; no dependency, allocation or random calls per sample. */
export function simplexNoise(seed: number): (x: number, y: number) => number {
  const random = seededRandom(seed);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [p[i], p[j]] = [p[j]!, p[i]!]; }
  const perm = new Uint16Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]!;
  const gx = [1, -1, 1, -1, 1, -1, 0, 0];
  const gy = [1, 1, -1, -1, 0, 0, 1, -1];
  const corner = (i: number, j: number, x: number, y: number) => {
    const t = 0.5 - x * x - y * y;
    const g = perm[(i & 255) + perm[j & 255]!]! & 7;
    return t < 0 ? 0 : t * t * t * t * (gx[g]! * x + gy[g]! * y);
  };
  return (x, y) => {
    const s = (x + y) * 0.3660254037844386;
    const i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * 0.21132486540518713;
    const x0 = x - i + t, y0 = y - j + t;
    const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    return 70 * (corner(i, j, x0, y0) + corner(i + i1, j + j1, x0 - i1 + 0.21132486540518713, y0 - j1 + 0.21132486540518713) + corner(i + 1, j + 1, x0 - 0.5773502691896257, y0 - 0.5773502691896257));
  };
}
