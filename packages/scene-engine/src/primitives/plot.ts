import type { Plot, Vec3 } from '@memory-palace/shared';
export function evaluatePlot(plot: Plot, x: number): number {
  const { a = 1, b = plot.fn === 'linear' ? 0 : 1, c = 0, d = 0 } = plot.coefficients;
  switch (plot.fn) {
    case 'linear': return a * x + b;
    case 'quadratic': return a*x*x + b*x+c;
    case 'cubic': return a*x*x*x+b*x*x+c*x+d;
    case 'exponential': return a*Math.pow(b,x)+c;
    case 'logarithmic': return b*x > 0 ? a*Math.log(b*x)+c : NaN;
    case 'sine': return a*Math.sin(b*x+c)+d;
    case 'cosine': return a*Math.cos(b*x+c)+d;
    case 'sqrt': return b*x+c >= 0 ? a*Math.sqrt(b*x+c)+d : NaN;
    case 'abs': return a*Math.abs(b*x+c)+d;
  }
}
/** Discontinuities are gaps, never connected across invalid domains. Infinity is clipped, NaN omitted. */
export function samplePlot(plot: Plot): { segments: Vec3[][]; range: { min: number; max: number }; origin: Vec3 } {
  if (plot.domain.min >= plot.domain.max) throw new Error('domain.min must be less than domain.max');
  const values = Array.from({ length: plot.samples }, (_, i) => {
    const x = plot.domain.min * (1-i/(plot.samples-1)) + plot.domain.max * (i/(plot.samples-1));
    const raw = evaluatePlot(plot, x);
    return Number.isNaN(raw) ? null : Math.max(-1e6, Math.min(1e6, raw));
  });
  const finite = values.filter((v): v is number => v !== null);
  if (!finite.length) throw new Error('function has no valid samples in this domain');
  const min = Math.min(0, ...finite), max = Math.max(0, ...finite);
  const range = max-min || 1;
  const width = plot.size?.width ?? 3.5, height = plot.size?.height ?? 2.5;
  const segments: Vec3[][] = []; let segment: Vec3[] = [];
  values.forEach((v,i) => { if (v === null) { if (segment.length > 1) segments.push(segment); segment=[]; } else segment.push({ x: (i/(plot.samples-1)-0.5)*width, y: (v-min)/range*height + 0.04, z: 0 }); });
  if (segment.length > 1) segments.push(segment);
  return { segments, range: { min, max }, origin: { x: Math.max(-width/2, Math.min(width/2, (-plot.domain.min/(plot.domain.max-plot.domain.min)-0.5)*width)), y: -min/range*height+0.04, z: 0 } };
}
