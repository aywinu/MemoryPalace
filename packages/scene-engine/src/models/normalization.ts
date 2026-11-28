export type Triple = [number, number, number];
export interface ModelBounds { min: Triple; max: Triple }

/** Uniform fit, centred in X/Z and grounded at Y=0. Never stretches the model.
 * Bounds are measured in the rest pose once; animated limbs cannot resize it.
 */
export function normalizeModel(bounds: ModelBounds, height: number, maxFootprint = Infinity): { scale: number; offset: Triple } {
  const size = bounds.max.map((value, axis) => value - bounds.min[axis]!);
  if (![...bounds.min, ...bounds.max, height].every(Number.isFinite) || height <= 0 || maxFootprint <= 0 || Number.isNaN(maxFootprint) || size.some((value) => value < 0) || size[1]! < 1e-6) {
    return { scale: 1, offset: [0, 0, 0] };
  }
  const footprint = Math.max(size[0]!, size[2]!, 1e-6);
  const scale = Math.min(height / size[1]!, maxFootprint / footprint);
  return { scale, offset: [-(bounds.min[0] + bounds.max[0]) * 0.5 * scale, -bounds.min[1] * scale, -(bounds.min[2] + bounds.max[2]) * 0.5 * scale] };
}

/** Shortest angular path, including the -PI/PI seam. */
export function turnToward(current: number, target: number, dt: number): number {
  return current + Math.atan2(Math.sin(target - current), Math.cos(target - current)) * (1 - Math.exp(-6 * Math.max(0, dt)));
}
