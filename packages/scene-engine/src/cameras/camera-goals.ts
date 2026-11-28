import * as THREE from 'three';
import type { Location, Vec3, WorldState } from '@memory-palace/shared';
import { palacePosition } from '../world/palace-position';
export interface CameraGoal { position: THREE.Vector3; target: THREE.Vector3; fov?: number; doorway?: THREE.Vector3 }
function distanceFactor(aspect: number): number { return aspect < 0.7 ? 1.85 : aspect < 1.1 ? 1.35 : 1; }
export function cameraGoalFor(location: Location, world: WorldState, roomTarget?: Vec3, aspect = 16 / 9): CameraGoal {
  const f = distanceFactor(aspect);
  if (location.view === 'world') return { position: new THREE.Vector3(0, 15 * f, 28 * f), target: new THREE.Vector3(0, 0.2, -2), fov: 45 };
  const palace = world.palaces.find((candidate) => candidate.id === location.palaceId);
  const p = palacePosition(palace ?? { islandIndex: 0 });
  const doorway = new THREE.Vector3(p.x, p.y + 1.4, p.z + 3.8);
  if (location.view === 'palace') {
    const pf = Math.min(1.5, f);
    return { position: new THREE.Vector3(p.x + 2.4 * pf, p.y + 5.6 * pf, p.z + 11.5 * pf), target: new THREE.Vector3(p.x, p.y + 1, p.z), fov: 43, doorway };
  }
  const target = roomTarget ? new THREE.Vector3(roomTarget.x, Math.max(0.6, roomTarget.y), roomTarget.z) : new THREE.Vector3(0, 0.9, 0);
  const rf = Math.min(1.4, f);
  return { position: new THREE.Vector3(target.x * 0.4, 3.6 * rf, 7.8 * rf), target, fov: 45, doorway };
}
