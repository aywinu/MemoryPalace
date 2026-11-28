import { seededRandom } from '../palaces/themes';

/** A null history is the first load, never a growth event. Does not mutate inputs. */
export function addedModuleIds(previous: ReadonlySet<string> | null, current: readonly string[]): string[] {
  return previous === null ? [] : current.filter((id) => !previous.has(id));
}

export const CELEBRATION_SECONDS = 1.5;

export function celebrationParticles(count: number, seed: number) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const speed = 1.2 + random() * 2.1;
    return { vx: Math.cos(angle) * speed, vz: Math.sin(angle) * speed, vy: 2 + random() * 2.8, size: 0.055 + random() * 0.065, phase: random() * Math.PI * 2 };
  });
}
