import { IslandBiome, BIOME_TILE_TINT, type BiomeStyle, type Obstacle } from './IslandBiome';
import { TERRAIN_COLORS } from './island-appearance';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { type PalaceTheme } from '../palaces/themes';
import { ModelFallback } from '../models/Model';
import { KayInstances } from '../models/KayModel';
import { KAY } from '../models/kaykit-catalog';
import { hexLayout, simplexNoise, TILE_SCALE, type TileKind } from './hex-layout';
import { IslandDressing } from './IslandDressing';
import { Grass } from './Grass';
import { GrowIn } from '../animations/GrowIn';
import { IslandWater } from './Water';

import { ISLAND_TOP_Y } from './palace-position';
// Stalactite: a lumpy downward cone (tip at -1).
const hangingRock = (() => {
  const g = new THREE.ConeGeometry(1, 2, 18, 6);
  g.rotateX(Math.PI);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), wobble = 1 + Math.sin(i * 12.9898) * 0.08 + Math.sin(y * 7) * 0.06;
    p.setXYZ(i, p.getX(i) * wobble, y, p.getZ(i) * wobble);
  }
  g.computeVertexNormals();
  return g;
})();
// Strata are painted as vertex colours on the underside; stalactites use the deep-rock tone.
const rockMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
const stalactiteMaterial = new THREE.MeshStandardMaterial({ color: '#6f6258', roughness: 0.92 });
const STRATA: Array<[number, THREE.Color]> = [
  [0.0, new THREE.Color('#5a4030')],  // dark soil lip under the grass
  [-0.9, new THREE.Color('#8a6a4f')], // warm earth
  [-1.8, new THREE.Color('#84634e')], // sandstone band
  [-2.8, new THREE.Color('#8c7f75')], // grey stone
  [-4.6, new THREE.Color('#5f5651')], // deep rock
];
function strataColor(y: number, n: number, out: THREE.Color): THREE.Color {
  const yy = y + n * 0.6;
  for (let i = 0; i < STRATA.length - 1; i++) {
    const [y0, c0] = STRATA[i]!, [y1, c1] = STRATA[i + 1]!;
    if (yy >= y1) return out.copy(c0).lerp(c1, Math.min(1, Math.max(0, (y0 - yy) / (y0 - y1))));
  }
  return out.copy(STRATA[STRATA.length - 1]![1]);
}

/** Smooth weathered rock, topped with a growing KayKit hex meadow. */
export const Island = memo(function Island({ seed, theme, detail, style = 'meadow', low = false, palaceId, tileHistory, obstacles }: { obstacles?: Obstacle[]; style?: keyof typeof TERRAIN_COLORS; seed: number; theme: PalaceTheme; detail: number; low?: boolean; palaceId?: string; tileHistory?: Map<string, ReadonlySet<string>> | undefined }) {
  const tiles = useMemo(() => hexLayout(seed, detail), [seed, detail]);
  const knownTiles = useRef(palaceId ? tileHistory?.get(palaceId) : undefined);
  useEffect(() => { if (palaceId && tileHistory) tileHistory.set(palaceId, new Set(tiles.map((tile) => tile.id))); }, [palaceId, tileHistory, tiles]);
  const batches = useMemo(() => (['grass', 'slope', 'water', 'coast', 'river'] as TileKind[]).map((kind) => ({ kind, placements: tiles.filter((tile) => tile.kind === kind).map((tile) => ({ id: tile.id, position: [tile.x, ISLAND_TOP_Y, tile.z] as [number, number, number] })) })), [tiles]);
  // Rock radius follows the hex meadow as it grows, so outer tiles never overhang empty air.
  const extent = useMemo(() => Math.max(3.0, ...tiles.map((t) => Math.hypot(t.x, t.z))) * 0.98, [tiles]);
  const underside = useMemo(() => {
    const geometry = new THREE.CylinderGeometry(extent, 0.7, 4.2, low ? 16 : 28, 9);
    const p = geometry.getAttribute('position'), noise = simplexNoise(seed);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = noise(x * 0.8 + y, z * 0.8 - y) * 0.1 + noise(x * 2, z * 2) * 0.04;
      const ledge = 1 + Math.sin(Math.floor((y+2.1)*2.5)*2.1)*0.08;
      p.setXYZ(i, x*(1+n*0.6)*(y>1.9?1:ledge), y-1.92+(y>1.9?0:noise(x,z)*0.1), z*(1+n*0.6)*(y>1.9?1:ledge)); // top ring flush under the tiles
    }
    const colors = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      strataColor(p.getY(i), noise(p.getX(i) * 0.9, p.getZ(i) * 0.9), c);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }, [seed, low, extent]);
  useEffect(() => () => underside.dispose(), [underside]);
  const fallback = <mesh position={[0, -0.03, 0]} receiveShadow={!low}><cylinderGeometry args={[4.2, 3.9, 0.65, 64]} /><meshStandardMaterial color={theme.grass} roughness={0.9} /></mesh>;
  return <group>
    <mesh geometry={underside} material={rockMaterial} castShadow={!low} receiveShadow={!low} />
    {/* New peripheral tiles carry their own rounded stone buttress. */}
    {tiles.filter((t) => t.ring === 4).map((t) => <GrowIn key={t.id} duration={0.85} animate={!knownTiles.current?.has(t.id)}>{(() => { const sy = 0.75 + ((t.x * 7.1 + t.z * 3.3) % 1 + 1) % 1 * 0.6; const k = Math.min(1, (extent - 0.7) / Math.max(0.1, Math.hypot(t.x, t.z))) * 0.86; return <mesh geometry={hangingRock} material={stalactiteMaterial} position={[t.x * k, 0.05 - sy * 0.85, t.z * k]} scale={[0.42, sy, 0.42]} castShadow={!low} />; })()}</GrowIn>)}
    {[0, 1, 2, 3, 4, 5].map((i) => <mesh key={i} geometry={hangingRock} material={stalactiteMaterial} position={[Math.cos(i * 1.15 + seed) * (0.6 + (i % 3) * 0.35), -3.2 - (i % 3) * 0.35, Math.sin(i * 1.15 + seed) * (0.6 + (i % 3) * 0.35)]} scale={[0.32 + (i % 2) * 0.12, 0.9 + (i % 3) * 0.35, 0.34]} castShadow={!low} />)}
    <ModelFallback fallback={fallback}>{batches.filter((batch) => batch.placements.length).map(({ kind, placements }) => <KayInstances key={`${kind}-${style}`} path={KAY[kind]} placements={placements} scale={TILE_SCALE} low={low} animate knownIds={knownTiles.current} tint={BIOME_TILE_TINT[style as BiomeStyle] ?? undefined} />)}</ModelFallback>
    {['meadow','forest','tropical'].includes(style) && <Grass tiles={tiles} seed={seed} low={low} />}
    {style === 'meadow' && <IslandDressing seed={seed} low={low} />}
    {style !== 'meadow' && <IslandBiome style={style as BiomeStyle} seed={seed} low={low} obstacles={obstacles} />}
    {!low && [0,1,2,3,4].map(i=><mesh key={`root-${i}`} position={[Math.cos(i*1.3)*3.2,-1.2,Math.sin(i*1.3)*3.2]} rotation={[0,0,0.1*Math.sin(i)]}><cylinderGeometry args={[0.035,0.01,1.8+(i%2)*0.7,5]}/><meshStandardMaterial color="#405f3b"/></mesh>)}
    <IslandWater low={low} />
  </group>;
});
