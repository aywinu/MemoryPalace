import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { seededRandom } from '../palaces/themes';

/** Drifting low-poly clouds and tiny far islets. No textures, no network. */

const puff = new THREE.IcosahedronGeometry(1, 0);
const islet = new THREE.ConeGeometry(0.9, 1.6, 6);
// Emissive so cloud undersides stay white instead of turning grey in shadow.
const cloudMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#eef6ff', emissiveIntensity: 0.55, flatShading: true, roughness: 1 });
const isletMaterial = new THREE.MeshStandardMaterial({ color: '#9ad3a8', flatShading: true });

export function SkyDecor() {
  const group = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const random = seededRandom(42);
    return Array.from({ length: 9 }, () => ({
      x: (random() - 0.5) * 70,
      y: 7 + random() * 6,
      z: -38 + random() * 22,
      scale: 0.45 + random() * 0.7,
      speed: 0.2 + random() * 0.3,
      puffs: Array.from({ length: 3 + Math.floor(random() * 3) }, (_, i) => ({ x: i * 1.1 - 1.2, y: random() * 0.4, s: 0.7 + random() * 0.6 })),
    }));
  }, []);
  const islets = useMemo(() => {
    const random = seededRandom(7);
    return Array.from({ length: 6 }, () => ({ x: (random() - 0.5) * 70, y: -6 - random() * 6, z: -30 - random() * 20, s: 0.6 + random() }));
  }, []);

  useFrame((_, dt) => {
    group.current?.children.forEach((child, i) => {
      const cloud = clouds[i];
      if (!cloud) return;
      child.position.x += cloud.speed * dt;
      if (child.position.x > 34) child.position.x = -34;
    });
  });

  return (
    <>
      <group ref={group}>
        {clouds.map((cloud, i) => (
          <group key={i} position={[cloud.x, cloud.y, cloud.z]} scale={cloud.scale}>
            {cloud.puffs.map((p, j) => (
              <mesh key={j} geometry={puff} material={cloudMaterial} position={[p.x, p.y, 0]} scale={[p.s, p.s * 0.7, p.s]} />
            ))}
          </group>
        ))}
      </group>
      {islets.map((i, k) => (
        <mesh key={k} geometry={islet} material={isletMaterial} position={[i.x, i.y, i.z]} rotation={[Math.PI, 0, 0]} scale={i.s} />
      ))}
    </>
  );
}
