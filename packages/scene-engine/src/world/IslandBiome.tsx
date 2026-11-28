import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seededRandom } from '../palaces/themes';

/**
 * Biome dressing for island styles. Each style changes the SHAPE of the island
 * dressing (vegetation, rocks, landmarks, particles) — not only the tile colour:
 *  snow: snow-capped pines, ice rocks, falling snow · desert: cacti, dunes, sandstone
 *  volcanic: glowing lava cone, smoke, embers, basalt · tropical: palms, sand, flowers
 *  crystal: glowing crystal clusters + floating shards · autumn: orange trees + falling leaves
 *  forest: dense pines + mushrooms · meadow: (handled by the default grass/dressing)
 * Placement keeps the centre (palace) and the front arc (room pods) clear.
 */

export type BiomeStyle = 'meadow' | 'forest' | 'desert' | 'snow' | 'volcanic' | 'tropical' | 'crystal' | 'autumn';

export const BIOME_TILE_TINT: Record<BiomeStyle, string | null> = {
  meadow: null,
  forest: '#5f9e57',
  desert: '#e8c98a',
  snow: '#f4f8ff',
  volcanic: '#4a3f3c',
  tropical: '#8fd16a',
  crystal: '#c9b8ff',
  autumn: '#d9a441',
};

const cone = new THREE.ConeGeometry(1, 1, 10);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
const sphere = new THREE.SphereGeometry(1, 16, 12);
const ico = new THREE.IcosahedronGeometry(1, 0);
const octa = new THREE.OctahedronGeometry(1, 0);
const dodeca = new THREE.DodecahedronGeometry(1, 0);

const M = {
  pine: new THREE.MeshStandardMaterial({ color: '#2f6b46', roughness: 0.85 }),
  snowCap: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }),
  trunk: new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 0.9 }),
  ice: new THREE.MeshStandardMaterial({ color: '#cfeaff', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }),
  cactus: new THREE.MeshStandardMaterial({ color: '#4f9a54', roughness: 0.7 }),
  sandstone: new THREE.MeshStandardMaterial({ color: '#d39a5c', roughness: 0.95 }),
  dune: new THREE.MeshStandardMaterial({ color: '#efd29b', roughness: 1 }),
  basalt: new THREE.MeshStandardMaterial({ color: '#2b2523', roughness: 0.95 }),
  lava: new THREE.MeshStandardMaterial({ color: '#ff6a1a', emissive: '#ff4500', emissiveIntensity: 2.4, toneMapped: false }),
  smoke: new THREE.MeshStandardMaterial({ color: '#6d6563', roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }),
  palmTrunk: new THREE.MeshStandardMaterial({ color: '#a7774a', roughness: 0.9 }),
  palmLeaf: new THREE.MeshStandardMaterial({ color: '#3fae5a', roughness: 0.7, side: THREE.DoubleSide }),
  flower: new THREE.MeshStandardMaterial({ color: '#ff5d8f', roughness: 0.6 }),
  crystal: new THREE.MeshStandardMaterial({ color: '#b79cff', emissive: '#7c4dff', emissiveIntensity: 1.4, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.9, toneMapped: false }),
  crystalAlt: new THREE.MeshStandardMaterial({ color: '#7ee8fa', emissive: '#22c1e6', emissiveIntensity: 1.2, roughness: 0.1, transparent: true, opacity: 0.9, toneMapped: false }),
  autumnA: new THREE.MeshStandardMaterial({ color: '#e76f2a', roughness: 0.8 }),
  autumnB: new THREE.MeshStandardMaterial({ color: '#d1495b', roughness: 0.8 }),
  autumnC: new THREE.MeshStandardMaterial({ color: '#edae49', roughness: 0.8 }),
  mushroomCap: new THREE.MeshStandardMaterial({ color: '#d62828', roughness: 0.6 }),
  mushroomStem: new THREE.MeshStandardMaterial({ color: '#f1e3c8', roughness: 0.8 }),
};

const TOP = 0.42; // standing height on the tile tops (tiles sit at ISLAND_TOP_Y 0.3)

/** Seeded positions on the island top that avoid the palace centre and the front pod arc. */
export interface Obstacle { x: number; z: number; r: number }

function clearOf(obstacles: Obstacle[], x: number, z: number, pad: number): boolean {
  return obstacles.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > (o.r + pad) ** 2);
}

function scatter(seed: number, count: number, minR = 2.2, maxR = 4.2, obstacles: Obstacle[] = []): Array<{ x: number; z: number; s: number; r: number }> {
  const random = seededRandom(seed);
  const out: Array<{ x: number; z: number; s: number; r: number }> = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 20) {
    const a = random() * Math.PI * 2;
    // Front arc (toward +z, where room pods sit) stays clear.
    if (Math.sin(a) > 0.55) continue;
    const d = minR + random() * (maxR - minR);
    const x = Math.cos(a) * d, z = Math.sin(a) * d * 0.9 - 0.3;
    if (out.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 0.5)) continue;
    if (!clearOf(obstacles, x, z, 0.45)) continue;
    out.push({ x, z, s: 0.75 + random() * 0.55, r: random() * Math.PI * 2 });
  }
  return out;
}

function Pine({ x, z, s, snow, mat = M.pine }: { x: number; z: number; s: number; snow?: boolean; mat?: THREE.Material }) {
  return (
    <group position={[x, TOP, z]} scale={s}>
      <mesh geometry={cyl} material={M.trunk} position={[0, 0.18, 0]} scale={[0.07, 0.36, 0.07]} castShadow />
      {[0, 1, 2].map((i) => (
        <group key={i}>
          <mesh geometry={cone} material={mat} position={[0, 0.5 + i * 0.32, 0]} scale={[0.46 - i * 0.12, 0.55, 0.46 - i * 0.12]} castShadow />
          {snow && <mesh geometry={cone} material={M.snowCap} position={[0, 0.62 + i * 0.32, 0]} scale={[0.3 - i * 0.08, 0.3, 0.3 - i * 0.08]} />}
        </group>
      ))}
    </group>
  );
}

function RoundTree({ x, z, s, mat }: { x: number; z: number; s: number; mat: THREE.Material }) {
  return (
    <group position={[x, TOP, z]} scale={s}>
      <mesh geometry={cyl} material={M.trunk} position={[0, 0.3, 0]} scale={[0.07, 0.6, 0.07]} castShadow />
      <mesh geometry={ico} material={mat} position={[0, 0.85, 0]} scale={0.42} castShadow />
      <mesh geometry={ico} material={mat} position={[0.2, 0.7, 0.1]} scale={0.28} castShadow />
    </group>
  );
}

function Cactus({ x, z, s, r }: { x: number; z: number; s: number; r: number }) {
  return (
    <group position={[x, TOP, z]} scale={s} rotation={[0, r, 0]}>
      <mesh geometry={sphere} material={M.cactus} position={[0, 0.45, 0]} scale={[0.12, 0.45, 0.12]} castShadow />
      <mesh geometry={sphere} material={M.cactus} position={[0.17, 0.5, 0]} scale={[0.07, 0.2, 0.07]} castShadow />
      <mesh geometry={sphere} material={M.cactus} position={[-0.15, 0.62, 0]} scale={[0.06, 0.16, 0.06]} castShadow />
      <mesh geometry={sphere} material={M.flower} position={[0, 0.92, 0]} scale={0.05} />
    </group>
  );
}

function Palm({ x, z, s, r }: { x: number; z: number; s: number; r: number }) {
  const segments = 6;
  return (
    <group position={[x, TOP, z]} scale={s} rotation={[0, r, 0]}>
      {Array.from({ length: segments }, (_, i) => (
        <mesh key={i} geometry={cyl} material={M.palmTrunk} position={[i * i * 0.006, 0.12 + i * 0.2, 0]} scale={[0.07 - i * 0.005, 0.2, 0.07 - i * 0.005]} castShadow />
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} geometry={sphere} material={M.palmLeaf} position={[0.18 + Math.cos((i / 6) * Math.PI * 2) * 0.32, 1.3, Math.sin((i / 6) * Math.PI * 2) * 0.32]} rotation={[0, -(i / 6) * Math.PI * 2, -0.5]} scale={[0.42, 0.03, 0.12]} castShadow />
      ))}
    </group>
  );
}

function Crystal({ x, z, s, r, alt }: { x: number; z: number; s: number; r: number; alt?: boolean }) {
  return (
    <group position={[x, TOP, z]} scale={s} rotation={[0, r, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={octa} material={alt ? M.crystalAlt : M.crystal} position={[(i - 1) * 0.16, 0.35 + (i % 2) * 0.12, (i % 2) * 0.1]} rotation={[0, 0, (i - 1) * 0.35]} scale={[0.12, 0.42 - i * 0.06, 0.12]} castShadow />
      ))}
    </group>
  );
}

/** Lightweight instanced particle field (snow, embers, leaves, shards). */
function Particles({ count, area, color, size, speed, kind, seed }: { count: number; area: number; color: string; size: number; speed: number; kind: 'fall' | 'rise' | 'drift'; seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(() => {
    const r = seededRandom(seed);
    return Array.from({ length: count }, () => ({ x: (r() - 0.5) * area, y: r() * 4, z: (r() - 0.5) * area, p: r() * 10 }));
  }, [count, area, seed]);
  const m = useMemo(() => new THREE.Object3D(), []);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, toneMapped: kind !== 'rise' }), [color, kind]);
  useLayoutEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    data.forEach((d, i) => {
      const cycle = ((t * speed + d.p) % 4 + 4) % 4;
      const y = kind === 'rise' ? 0.6 + cycle : 4.4 - cycle;
      m.position.set(d.x + Math.sin(t * 0.8 + d.p) * 0.25, y, d.z + Math.cos(t * 0.6 + d.p) * 0.25);
      m.rotation.set(t + d.p, t * 0.7, 0);
      m.scale.setScalar(size * (kind === 'rise' ? 1 - cycle / 4 : 1));
      m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[kind === 'drift' ? octa : sphere, material, count]} frustumCulled={false} />;
}

/** Edge spot (not in the front pod arc) with the largest clearance from buildings. */
function freeEdgeSpot(obstacles: Obstacle[], radius: number): [number, number] {
  let best: [number, number] = [-radius, -0.6];
  let bestScore = -Infinity;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    if (Math.sin(a) > 0.35) continue;
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius * 0.9 - 0.3;
    const score = Math.min(...obstacles.map((o) => Math.hypot(o.x - x, o.z - z) - o.r), 99);
    if (score > bestScore) { bestScore = score; best = [x, z]; }
  }
  return best;
}

function Volcano({ seed, obstacles }: { seed: number; obstacles: Obstacle[] }) {
  const smoke = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    smoke.current?.children.forEach((c, i) => {
      const cycle = ((t * 0.35 + i * 0.6) % 3) / 3;
      c.position.set(Math.sin(t * 0.4 + i) * 0.25 * cycle, 2.1 + cycle * 2.2, Math.cos(t * 0.3 + i) * 0.2 * cycle);
      c.scale.setScalar(0.25 + cycle * 0.55);
      ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.55 * (1 - cycle);
    });
  });
  const smokeMats = useMemo(() => Array.from({ length: 5 }, () => M.smoke.clone()), []);
  const [vx, vz] = useMemo(() => freeEdgeSpot(obstacles, 3.3), [obstacles, seed]);
  return (
    <group position={[vx, TOP - 0.05, vz]} scale={0.8}>
      <mesh geometry={cone} material={M.basalt} position={[0, 0.85, 0]} scale={[1.25, 1.7, 1.25]} castShadow receiveShadow />
      <mesh geometry={cyl} material={M.lava} position={[0, 1.68, 0]} scale={[0.32, 0.06, 0.32]} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={cyl} material={M.lava} position={[Math.cos(i * 2.1) * 0.45, 1.05 - i * 0.2, Math.sin(i * 2.1) * 0.45]} rotation={[Math.sin(i * 2.1) * 0.5, 0, -Math.cos(i * 2.1) * 0.5]} scale={[0.05, 0.9, 0.05]} />
      ))}
      <group ref={smoke}>
        {smokeMats.map((mat, i) => (
          <mesh key={i} geometry={sphere} material={mat} />
        ))}
      </group>
    </group>
  );
}

export const IslandBiome = memo(function IslandBiome({ style, seed, low, obstacles = [] }: { style: BiomeStyle; seed: number; low: boolean; obstacles?: Obstacle[] }) {
  const spots = useMemo(() => scatter(seed + 7, low ? 8 : 16, 2.2, 4.2, obstacles), [seed, low, obstacles]);
  const rocks = useMemo(() => scatter(seed + 99, low ? 4 : 7, 3.0, 4.3, obstacles), [seed, low, obstacles]);

  switch (style) {
    case 'snow':
      return (
        <group>
          {spots.map((p, i) => (i % 4 === 3 ? <mesh key={i} geometry={dodeca} material={M.ice} position={[p.x, TOP + 0.15 * p.s, p.z]} scale={0.28 * p.s} castShadow /> : <Pine key={i} x={p.x} z={p.z} s={p.s} snow />))}
          {!low && <Particles count={140} area={9} color="#ffffff" size={0.035} speed={0.35} kind="fall" seed={seed} />}
        </group>
      );
    case 'desert':
      return (
        <group>
          {spots.map((p, i) => (i % 3 === 0 ? <mesh key={i} geometry={sphere} material={M.dune} position={[p.x, TOP - 0.12, p.z]} scale={[0.75 * p.s, 0.22, 0.5 * p.s]} rotation={[0, p.r, 0]} receiveShadow /> : <Cactus key={i} {...p} />))}
          {rocks.map((p, i) => (
            <mesh key={`r${i}`} geometry={dodeca} material={M.sandstone} position={[p.x, TOP + 0.18 * p.s, p.z]} scale={[0.35 * p.s, 0.5 * p.s, 0.3 * p.s]} rotation={[0, p.r, 0]} castShadow />
          ))}
        </group>
      );
    case 'volcanic':
      return (
        <group>
          <Volcano seed={seed} obstacles={obstacles} />
          {rocks.concat(spots.slice(0, 6)).map((p, i) => (
            <mesh key={i} geometry={dodeca} material={M.basalt} position={[p.x, TOP + 0.12 * p.s, p.z]} scale={0.26 * p.s} rotation={[p.r, p.r, 0]} castShadow />
          ))}
          {spots.slice(6, 10).map((p, i) => (
            <mesh key={`l${i}`} geometry={cyl} material={M.lava} position={[p.x, TOP - 0.02, p.z]} scale={[0.32 * p.s, 0.02, 0.32 * p.s]} />
          ))}
          {!low && <Particles count={70} area={7} color="#ff8a3d" size={0.03} speed={0.6} kind="rise" seed={seed} />}
        </group>
      );
    case 'tropical':
      return (
        <group>
          {spots.map((p, i) => (i % 3 === 2 ? <mesh key={i} geometry={sphere} material={M.flower} position={[p.x, TOP + 0.08, p.z]} scale={0.08 * p.s} /> : <Palm key={i} {...p} />))}
        </group>
      );
    case 'crystal':
      return (
        <group>
          {spots.map((p, i) => <Crystal key={i} {...p} alt={i % 3 === 0} />)}
          {!low && <Particles count={40} area={8} color="#d9c8ff" size={0.06} speed={0.15} kind="drift" seed={seed} />}
        </group>
      );
    case 'autumn':
      return (
        <group>
          {spots.map((p, i) => <RoundTree key={i} {...p} mat={[M.autumnA, M.autumnB, M.autumnC][i % 3]!} />)}
          {!low && <Particles count={60} area={9} color="#e76f2a" size={0.05} speed={0.25} kind="fall" seed={seed} />}
        </group>
      );
    case 'forest':
      return (
        <group>
          {scatter(seed + 3, low ? 12 : 26, 2.0, 4.3, obstacles).map((p, i) =>
            i % 5 === 4 ? (
              <group key={i} position={[p.x, TOP, p.z]} scale={p.s}>
                <mesh geometry={cyl} material={M.mushroomStem} position={[0, 0.08, 0]} scale={[0.04, 0.16, 0.04]} />
                <mesh geometry={sphere} material={M.mushroomCap} position={[0, 0.17, 0]} scale={[0.1, 0.06, 0.1]} />
              </group>
            ) : (
              <Pine key={i} x={p.x} z={p.z} s={p.s * 1.15} />
            ),
          )}
        </group>
      );
    default:
      return null;
  }
});
