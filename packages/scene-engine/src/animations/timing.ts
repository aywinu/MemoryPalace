import { clamp01, easeOutBack } from './easing';

/** Wall time covers suspended/headless frames; dt covers synthetic frame clocks. */
export function elapsedSinceMount(previous: number, dt: number, mountedAt: number, now: number): number {
  return Math.max(previous + Math.max(0, dt), Math.max(0, (now - mountedAt) / 1000));
}

/** Even the last item of a 300-object scene finishes by 950 ms. */
export function spawnScale(elapsed: number, order = 0): number {
  const delay = Math.min(0.5, Math.max(0, order) * 0.04);
  const t = clamp01((elapsed - delay) / 0.45);
  return t === 1 ? 1 : Math.max(0.0001, easeOutBack(t));
}

/** Shared by individual and instanced objects; non-looping bounces settle exactly. */
export function bounceOffset(elapsed: number, order = 0, loop = false): number {
  if (!loop && elapsed >= 1.6) return 0;
  return Math.abs(Math.sin(elapsed * 7 + order * 0.5)) * 0.35 * (loop ? 1 : Math.max(0, 1 - elapsed / 1.6));
}
