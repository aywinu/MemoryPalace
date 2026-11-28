import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { easeOutBack } from './easing';

/**
 * Scales its children from 0 → 1 when mounted. Palace modules are keyed by
 * their stable module id, so when a palace grows only the NEW modules mount
 * and play this animation — the "knowledge becomes architecture" moment.
 */
export function GrowIn({ children, delay = 0, duration = 0.7, animate = true }: { children: ReactNode; delay?: number; duration?: number; animate?: boolean }) {
  const ref = useRef<Group>(null);
  const elapsed = useRef(0);
  const done = useRef(!animate);

  useFrame((_, dt) => {
    if (done.current || !ref.current) return;
    elapsed.current += dt;
    const t = (elapsed.current - delay) / duration;
    const scale = t <= 0 ? 0.0001 : easeOutBack(t);
    ref.current.scale.setScalar(Math.max(0.0001, scale));
    if (t >= 1) {
      ref.current.scale.setScalar(1);
      done.current = true;
    }
  });

  return (
    <group ref={ref} scale={animate ? 0.0001 : 1}>
      {children}
    </group>
  );
}
