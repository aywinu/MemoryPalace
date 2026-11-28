/** Small easing library. Frame-rate independent helpers for useFrame loops. */

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function easeOutBack(t: number, overshoot = 1.7): number {
  const x = clamp01(t) - 1;
  return 1 + (overshoot + 1) * x * x * x + overshoot * x * x;
}

export function easeOutElastic(t: number): number {
  const x = clamp01(t);
  if (x === 0 || x === 1) return x;
  return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Exponential smoothing factor for `lerp(current, target, damp(speed, dt))`. */
export function damp(speed: number, dt: number): number {
  return 1 - Math.exp(-speed * dt);
}
