import { seededRandom } from '../palaces/themes';
import { easeInOutCubic } from '../animations/easing';
export interface CharacterPath { radiusX: number; radiusZ: number; centerZ: number; phase: number; walkSeconds: number; pauseSeconds: number }
export interface CharacterSample { x: number; z: number; yaw: number; clip: string }
export function characterPath(seed: number, index: number): CharacterPath {
  const random = seededRandom(seed + index * 7919);
  return { radiusX: 1.35 + random() * 0.25, radiusZ: 0.24 + random() * 0.08, centerZ: 2.15, phase: index * Math.PI + random() * 0.25, walkSeconds: 5.5 + random(), pauseSeconds: 2.4 };
}
/** Mutates a caller-owned sample. Pause at each quarter; preserve exact loop seam. */
export function sampleCharacterPath(path: CharacterPath, elapsed: number, out: CharacterSample): CharacterSample {
  const segment = path.walkSeconds + path.pauseSeconds;
  const t = ((elapsed % (segment * 4)) + segment * 4) % (segment * 4);
  const quarter = Math.floor(t / segment), local = t % segment;
  const u = easeInOutCubic(Math.min(1, local / path.walkSeconds));
  const a = path.phase + (quarter + u) * Math.PI / 2;
  out.x = Math.cos(a) * path.radiusX;
  out.z = path.centerZ + Math.sin(a) * path.radiusZ;
  out.yaw = Math.atan2(-Math.sin(a) * path.radiusX, Math.cos(a) * path.radiusZ);
  out.clip = local < path.walkSeconds ? 'Walking_A' : quarter % 2 ? 'Cheer' : 'Interact';
  return out;
}
