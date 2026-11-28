import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { celebrationParticles, CELEBRATION_SECONDS } from './growth';
import { elapsedSinceMount } from './timing';

const geometry = new THREE.OctahedronGeometry(1, 0);
const material = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
const colors = ['#ffe399', '#ffffff', '#ff91b5', '#8ef1dc'].map((color) => new THREE.Color(color));
const particles = celebrationParticles(48, 71);

export interface GrowthBurst {
  startedAt: number;
  elapsed: number;
  height: number;
  modules: THREE.Group[];
}

/** One reusable instance buffer per island; no particle objects allocated in a frame. */
export function GrowthCelebration({ burst, active, low }: { burst: RefObject<GrowthBurst>; active: boolean; low: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    mesh.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < particles.length; i++) mesh.current.setColorAt(i, colors[i % colors.length]!);
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, []);
  useFrame((_, dt) => {
    const target = mesh.current;
    if (!target) return;
    const b = burst.current;
    if (!active || b.elapsed >= CELEBRATION_SECONDS) {
      target.visible = false;
      return;
    }
    b.elapsed = elapsedSinceMount(b.elapsed, dt, b.startedAt, performance.now());
    const t = Math.min(CELEBRATION_SECONDS, b.elapsed);
    const fade = Math.max(0, 1 - t / CELEBRATION_SECONDS);
    const pulse = 1 + Math.sin(t * Math.PI * 6) * 0.055 * fade;
    for (const module of b.modules) module.scale.setScalar(pulse);
    target.visible = fade > 0;
    target.count = low ? 20 : particles.length;
    for (let i = 0; i < target.count; i++) {
      const p = particles[i]!;
      dummy.position.set(p.vx * t, b.height + p.vy * t - 2.4 * t * t, p.vz * t);
      dummy.rotation.set(p.phase + t * 3, t * 2, p.phase);
      dummy.scale.set(p.size * fade, p.size * fade * 1.8, p.size * fade);
      dummy.updateMatrix();
      target.setMatrixAt(i, dummy.matrix);
    }
    target.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[geometry, material, particles.length]} visible={false} frustumCulled={false} />;
}
