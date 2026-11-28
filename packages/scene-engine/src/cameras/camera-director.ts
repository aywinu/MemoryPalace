export interface Point3 { x: number; y: number; z: number }
export const CAMERA_TIMINGS = { intro: 2.5, flight: 1.8, door: 0.72, reveal: 1.1, idleAfter: 8 } as const;
export const smoothStep = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * x * (x * (x * 6 - 15) + 10); };
/** C2 easing and a raised arc. Endpoints and endpoint velocities are exact.
 * Caller supplies scratch output: the render loop creates no vectors/arrays. */
export function sampleFlight(from: Point3, to: Point3, progress: number, lift: number, out: Point3): Point3 {
  const t = smoothStep(progress);
  out.x = from.x + (to.x - from.x) * t;
  out.y = from.y + (to.y - from.y) * t + Math.sin(Math.PI * t) * lift;
  out.z = from.z + (to.z - from.z) * t;
  return out;
}
export function flightLift(from: Point3, to: Point3): number { return Math.min(7, Math.hypot(to.x - from.x, to.z - from.z) * 0.18 + 1); }
export function flightDuration(kind: 'intro' | 'flight' | 'door' | 'reveal', reduced: boolean): number { return reduced ? 0.01 : CAMERA_TIMINGS[kind]; }
export function reducedMotion(): boolean { return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true; }
export function transitionOpacity(elapsed: number, departing: boolean): number {
  return departing ? smoothStep((elapsed - 0.38) / (CAMERA_TIMINGS.door - 0.38)) : 1 - smoothStep(elapsed / 0.55);
}
