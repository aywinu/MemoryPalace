import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Location, Vec3, WorldState } from '@memory-palace/shared';
import { islandPosition } from '../primitives/layouts';
import { damp } from '../animations/easing';

/**
 * Flies the camera to a goal derived from the current location, then hands
 * control back to OrbitControls. A user drag cancels the flight immediately.
 * Visual transitions never block the app or the voice agent: navigation
 * state changes instantly; only the camera eases.
 */

/** The subset of drei's OrbitControls the rig needs (set via makeDefault). */
interface ControlsLike {
  target: THREE.Vector3;
  update(): void;
  addEventListener(type: 'start', listener: () => void): void;
  removeEventListener(type: 'start', listener: () => void): void;
}

export interface CameraGoal {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/** Portrait phones need the camera further back to fit the same content. */
function distanceFactor(aspect: number): number {
  if (aspect < 0.7) return 1.85;
  if (aspect < 1.1) return 1.35;
  return 1;
}

export function cameraGoalFor(location: Location, world: WorldState, roomTarget?: Vec3, aspect = 16 / 9): CameraGoal {
  const f = distanceFactor(aspect);
  if (location.view === 'world') {
    return { position: new THREE.Vector3(0, 15 * f, 25 * f), target: new THREE.Vector3(0, 0, -2) };
  }
  if (location.view === 'palace') {
    const palace = world.palaces.find((candidate) => candidate.id === location.palaceId);
    const p = islandPosition(palace?.islandIndex ?? 0);
    const pf = Math.min(1.5, f);
    return { position: new THREE.Vector3(p.x, p.y + 5.2 * pf, p.z + 10.5 * pf), target: new THREE.Vector3(p.x, p.y + 1.3, p.z) };
  }
  const target = roomTarget ? new THREE.Vector3(roomTarget.x, Math.max(0.6, roomTarget.y), roomTarget.z) : new THREE.Vector3(0, 0.9, 0);
  const rf = Math.min(1.4, f);
  return { position: new THREE.Vector3(target.x * 0.4, 3.6 * rf, 7.8 * rf), target };
}

export function CameraRig({ goalKey, goal, enabled }: { goalKey: string; goal: CameraGoal; enabled: boolean }) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as unknown as ControlsLike | null;
  const flying = useRef(true);
  const goalRef = useRef(goal);
  goalRef.current = goal;

  // Room views snap (a new scene), world ↔ palace flights ease.
  const isRoom = useMemo(() => goalKey.startsWith('room:'), [goalKey]);

  useEffect(() => {
    flying.current = true;
    if (isRoom && controls) {
      camera.position.copy(goalRef.current.position).add(new THREE.Vector3(0, 1.2, 2.5));
      controls.target.copy(goalRef.current.target);
    }
  }, [goalKey, isRoom, camera, controls]);

  useEffect(() => {
    if (!controls) return;
    const stop = () => (flying.current = false);
    controls.addEventListener('start', stop);
    return () => controls.removeEventListener('start', stop);
  }, [controls]);

  useFrame((_, dt) => {
    if (!enabled || !flying.current || !controls) return;
    const k = damp(2.6, dt);
    camera.position.lerp(goalRef.current.position, k);
    controls.target.lerp(goalRef.current.target, k);
    controls.update();
    if (camera.position.distanceTo(goalRef.current.position) < 0.03 && controls.target.distanceTo(goalRef.current.target) < 0.03) {
      flying.current = false;
    }
  });

  return null;
}
