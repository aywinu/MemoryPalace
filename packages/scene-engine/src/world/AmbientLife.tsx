import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const wing = new THREE.ConeGeometry(0.16, 0.65, 3);
const mote = new THREE.SphereGeometry(0.025, 8, 6);
const birdMaterial = new THREE.MeshStandardMaterial({ color: '#f8fafc', flatShading: false, roughness: 1, side: THREE.DoubleSide });
const moteMaterial = new THREE.MeshBasicMaterial({ color: '#fff3bd', transparent: true, opacity: 0.65, depthWrite: false });

/** Two draw calls for the whole flock and drifting motes. Disabled on low quality. */
export function AmbientLife({ active }: { active: boolean }) {
  const birds = useRef<THREE.InstancedMesh>(null);
  const motes = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    if (!active || !birds.current || !motes.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < 5; i++) {
      const angle = t * (0.12 + i * 0.009) + i * 1.27;
      const radius = 9 + (i % 3) * 2.5;
      const x = Math.cos(angle) * radius;
      const y = 6 + Math.sin(angle * 2 + i) * 0.5;
      const z = -5 + Math.sin(angle) * radius * 0.6;
      const flap = Math.sin(t * 5.5 + i) * 0.45;
      for (let side = 0; side < 2; side++) {
        const direction = side === 0 ? -1 : 1;
        dummy.position.set(x + direction * 0.22 * Math.cos(angle), y, z - direction * 0.22 * Math.sin(angle));
        dummy.rotation.set(0, angle, direction * (Math.PI / 2 + flap));
        dummy.scale.set(0.55, 1, 0.3);
        dummy.updateMatrix();
        birds.current.setMatrixAt(i * 2 + side, dummy.matrix);
      }
    }
    for (let i = 0; i < 28; i++) {
      const angle = i * 2.39996 + t * 0.035;
      const radius = 4 + (i % 7) * 1.8;
      dummy.position.set(Math.cos(angle) * radius, 1.5 + (i % 5) * 0.8 + Math.sin(t * 0.4 + i) * 0.45, -4 + Math.sin(angle) * radius * 0.65);
      dummy.rotation.set(0, t * 0.3, Math.PI / 4);
      dummy.scale.setScalar(0.6 + (Math.sin(t * 1.5 + i) + 1) * 0.4);
      dummy.updateMatrix();
      motes.current.setMatrixAt(i, dummy.matrix);
    }
    birds.current.instanceMatrix.needsUpdate = true;
    motes.current.instanceMatrix.needsUpdate = true;
  });
  return <group>
    <instancedMesh ref={birds} args={[wing, birdMaterial, 10]} frustumCulled={false} />
    <instancedMesh ref={motes} args={[mote, moteMaterial, 28]} frustumCulled={false} />
  </group>;
}
