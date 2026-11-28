import { memo, useMemo } from 'react';
import * as THREE from 'three';
import { seededRandom, type PalaceTheme } from '../palaces/themes';

/**
 * Low-poly floating island: grass cap, dirt band, rocky underside cone, and
 * deterministic trees/rocks (seeded by the palace id so it never reshuffles).
 * `detail` (0-10, the palace growth level) adds vegetation as the learner progresses.
 */

export const ISLAND_TOP_Y = 0.3;

const grassCap = new THREE.CylinderGeometry(4.3, 3.9, 0.6, 9);
const dirtBand = new THREE.CylinderGeometry(3.9, 3.2, 0.9, 9);
const rockCone = new THREE.ConeGeometry(3.2, 3.8, 8);
const rock = new THREE.DodecahedronGeometry(0.28, 0);
const trunk = new THREE.CylinderGeometry(0.07, 0.1, 0.45, 5);
const crown = new THREE.ConeGeometry(0.38, 0.8, 6);
const roundCrown = new THREE.IcosahedronGeometry(0.34, 0);
const hangingRock = new THREE.ConeGeometry(0.5, 1.4, 5);

function Flat({ color }: { color: string }) {
  return <meshStandardMaterial color={color} flatShading roughness={0.95} />;
}

export const Island = memo(function Island({ seed, theme, detail }: { seed: number; theme: PalaceTheme; detail: number }) {
  const props = useMemo(() => {
    const random = seededRandom(seed);
    const trees = Array.from({ length: 4 + Math.min(6, detail) }, () => {
      // Keep the centre free for the building and the front free for room pods.
      const angle = Math.PI * (0.65 + random() * 1.7);
      const radius = 2.7 + random() * 1.2;
      return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius * 0.85 - 0.4, scale: 0.7 + random() * 0.6, round: random() > 0.6 };
    });
    const rocks = Array.from({ length: 5 }, () => {
      const angle = random() * Math.PI * 2;
      return { x: Math.cos(angle) * (3.3 + random() * 0.6), z: Math.sin(angle) * (3.1 + random() * 0.6), scale: 0.5 + random() * 0.8, rot: random() * 3 };
    });
    const hanging = Array.from({ length: 4 }, () => {
      const angle = random() * Math.PI * 2;
      return { x: Math.cos(angle) * 1.8, z: Math.sin(angle) * 1.8, scale: 0.6 + random() * 0.6 };
    });
    return { trees, rocks, hanging };
  }, [seed, detail]);

  return (
    <group>
      <mesh geometry={grassCap} position={[0, 0, 0]} receiveShadow castShadow>
        <Flat color={theme.grass} />
      </mesh>
      <mesh geometry={dirtBand} position={[0, -0.75, 0]} castShadow>
        <Flat color="#b07d56" />
      </mesh>
      <mesh geometry={rockCone} position={[0, -3.1, 0]} rotation={[Math.PI, 0, 0]} castShadow>
        <Flat color="#8a6a55" />
      </mesh>
      {props.hanging.map((h, i) => (
        <mesh key={`h${i}`} geometry={hangingRock} position={[h.x, -1.6, h.z]} rotation={[Math.PI, 0, 0]} scale={h.scale}>
          <Flat color="#7a5c48" />
        </mesh>
      ))}
      {props.trees.map((tree, i) => (
        <group key={`t${i}`} position={[tree.x, ISLAND_TOP_Y, tree.z]} scale={tree.scale}>
          <mesh geometry={trunk} position={[0, 0.22, 0]} castShadow>
            <Flat color="#8d5a3b" />
          </mesh>
          <mesh geometry={tree.round ? roundCrown : crown} position={[0, tree.round ? 0.68 : 0.78, 0]} castShadow>
            <Flat color={i % 3 === 0 ? '#52b788' : i % 3 === 1 ? '#40916c' : '#74c69d'} />
          </mesh>
        </group>
      ))}
      {props.rocks.map((r, i) => (
        <mesh key={`r${i}`} geometry={rock} position={[r.x, ISLAND_TOP_Y - 0.05, r.z]} rotation={[r.rot, r.rot, 0]} scale={r.scale} castShadow>
          <Flat color="#b2bec3" />
        </mesh>
      ))}
    </group>
  );
});
