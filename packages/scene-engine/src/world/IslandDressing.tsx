import { useMemo } from 'react';
import * as THREE from 'three';
import { ModelFallback } from '../models/Model';
import { KayInstances, KayModel, type KayPlacement } from '../models/KayModel';
import { KAY } from '../models/kaykit-catalog';
import { seededRandom } from '../palaces/themes';

const stone = new THREE.CylinderGeometry(0.23, 0.26, 0.055, 32);
const stoneMaterial = new THREE.MeshStandardMaterial({ color: '#e4d4af', roughness: 0.85 });
export function IslandDressing({ seed, low }: { seed: number; low: boolean }) {
  const trees = useMemo<KayPlacement[]>(() => {
    const random = seededRandom(seed);
    return Array.from({ length: low ? 4 : 10 }, (_, i) => {
      const a = Math.PI + i / 9 * Math.PI;
      return { id: `tree-${i}`, position: [Math.cos(a) * 3.65, 0.3, Math.sin(a) * 3.55 - 0.15], scale: 0.55 + random() * 0.6, rotation: random() * 6 };
    });
  }, [seed, low]);
  const rocks = useMemo<KayPlacement[]>(() => trees.filter((_, i) => i % 2 === 0).map((t) => ({ ...t, id: `rock-${t.id}`, scale: 0.5, position: [t.position[0] * 1.04, 0.24, t.position[2] * 1.04] })), [trees]);
  return <group>
    {[0, 1, 2, 3, 4].map((i) => <mesh key={i} geometry={stone} material={stoneMaterial} position={[Math.sin(i * 1.4) * 0.06, 0.32, 0.9 + i * 0.38]} scale={[1.4, 1, 0.7]} receiveShadow={!low} />)}
    <ModelFallback fallback={<mesh position={[-3, 0.8, -1.8]}><sphereGeometry args={[0.7, 24, 16]} /><meshStandardMaterial color="#78a469" /></mesh>}>
      <KayInstances path={KAY.tree} placements={trees} low={low} />
      <KayInstances path={KAY.rock} placements={rocks} low={low} />
      <group position={[0, 0.3, -3.55]}><KayModel path={KAY.mountain} height={1.7} footprint={1.7} low={low} /></group>
      {!low && <>
        <group position={[-3.4, 0.3, -1.6]}><KayModel path={KAY.hill} height={0.7} footprint={1.2} /></group>
        <group position={[-2.5, 0.3, 0.8]}><KayModel path={KAY.barrel} height={0.26} /></group>
        <group position={[-2.3, 0.3, 0.8]}><KayModel path={KAY.crates} height={0.22} /></group>
      </>}
    </ModelFallback>
  </group>;
}
