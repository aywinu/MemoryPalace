import { z } from 'zod';
import { compileExpr, EXPR_CONSTANTS } from './expr';

/**
 * Declarative scene language the reasoning model writes and the renderer executes.
 * Generic primitives + math expressions + animation presets: the model composes
 * ANY educational model from these; nothing here is specific to a subject.
 * Every numeric field is a Scalar = number | expression string (see expr.ts).
 */

export const LIMITS = {
  maxNodes: 500,
  maxInstances: 1500,
  maxParticles: 6000,
  maxPoints: 600,
  maxSamples: 600,
  maxSurfaceRes: 80,
  maxFieldArrows: 800,
  maxAnimationsPerNode: 6,
  maxParameters: 16,
} as const;

const Id = z.string().regex(/^[A-Za-z0-9_.-]{1,48}$/, 'id must be 1-48 chars of A-Z a-z 0-9 _ . -');
export const Scalar = z.union([z.number(), z.string().min(1).max(400)]).describe('number OR math expression string using time, parameters, and context vars (i,n for repeat).');
const Vec3S = z.tuple([Scalar, Scalar, Scalar]);
const Range = z.tuple([z.number(), z.number()]);
const Color = z.string().regex(/^#?[0-9a-fA-F]{3,8}$|^[a-zA-Z]{3,20}$/, 'color: hex like #66ccff or a css name');

export const NODE_KINDS = [
  'group', 'sphere', 'box', 'cylinder', 'cone', 'torus', 'plane', 'ring', 'capsule',
  'line', 'curve', 'surface', 'arrow', 'link', 'vectorField', 'particles', 'text', 'axes', 'grid',
] as const;

export const AnimationSchema = z.object({
  type: z.enum(['spin', 'orbit', 'oscillate', 'pulse', 'appear', 'disappear', 'path', 'blink']),
  axis: z.enum(['x', 'y', 'z']).optional().describe('spin/orbit/oscillate axis (default y)'),
  speed: z.number().optional().describe('spin/orbit: degrees per second'),
  prop: z.enum(['position', 'rotation', 'scale']).optional().describe('oscillate target property (default position)'),
  amplitude: z.number().optional().describe('oscillate distance/degrees; pulse fraction (0.2 = ±20%)'),
  frequency: z.number().optional().describe('Hz for oscillate/pulse/blink'),
  phase: z.number().optional().describe('degrees'),
  radius: z.number().optional().describe('orbit radius'),
  center: z.tuple([z.number(), z.number(), z.number()]).optional().describe('orbit center (local)'),
  points: z.array(z.tuple([z.number(), z.number(), z.number()])).max(40).optional().describe('path waypoints'),
  from: z.enum(['scale', 'fade', 'offset']).optional().describe('appear style'),
  offset: z.tuple([z.number(), z.number(), z.number()]).optional().describe('appear-from offset'),
  delay: z.number().min(0).max(120).optional().describe('seconds before starting'),
  duration: z.number().min(0.05).max(120).optional().describe('seconds (appear/disappear/path)'),
  loop: z.boolean().optional(),
});
export type Animation = z.infer<typeof AnimationSchema>;

export const LabelSchema = z.object({
  text: z.string().max(160).describe('label text; use _{} ^{} for sub/superscripts, unicode allowed'),
  offset: z.tuple([z.number(), z.number(), z.number()]).optional(),
  size: z.number().min(0.05).max(5).optional().describe('text height in world units (default 0.3)'),
  color: Color.optional(),
});

const CurveSpec = z.object({
  x: z.string().max(400), y: z.string().max(400), z: z.string().max(400),
  t: Range.describe('parameter range for variable t'),
  samples: z.number().int().min(2).max(5000).optional().describe('clamped to 600 at render'),
});
const SurfaceSpec = z.object({
  x: z.string().max(400), y: z.string().max(400), z: z.string().max(400),
  u: Range, v: Range,
  res: z.number().int().min(2).max(1000).optional().describe('grid resolution per side (clamped to 80 at render)'),
});
const FieldSpec = z.object({
  x: z.string().max(400), y: z.string().max(400), z: z.string().max(400),
  bounds: Range.describe('cube [min,max] for x,y,z sample grid'),
  counts: z.tuple([z.number().int().min(1).max(20), z.number().int().min(1).max(20), z.number().int().min(1).max(20)]),
  arrowScale: z.number().min(0.05).max(5).optional(),
  normalize: z.boolean().optional().describe('constant arrow length, color encodes magnitude'),
});
const ParticleSpec = z.object({
  count: z.number().int().min(1).max(50000).describe('clamped to 6000 at render'),
  x: z.string().max(400), y: z.string().max(400), z: z.string().max(400),
  size: z.number().min(0.005).max(1).optional(),
});

export const NodeSchema = z.object({
  id: Id,
  kind: z.enum(NODE_KINDS),
  name: z.string().max(80).optional().describe('human name for the object, used when the learner refers to it'),
  parent: Id.optional(),
  position: Vec3S.optional(),
  rotation: Vec3S.optional().describe('Euler degrees XYZ'),
  scale: z.union([Scalar, Vec3S]).optional(),
  // appearance
  color: Color.optional(),
  colorTo: Color.optional().describe('second color; mixed in by colorMix'),
  colorMix: Scalar.optional().describe('0..1 blend color→colorTo (expression for animated color)'),
  opacity: Scalar.optional(),
  emissive: Color.optional(),
  emissiveIntensity: Scalar.optional(),
  metalness: z.number().min(0).max(1).optional(),
  roughness: z.number().min(0).max(1).optional(),
  wireframe: z.boolean().optional(),
  visible: z.boolean().optional(),
  label: LabelSchema.optional(),
  // geometry params
  radius: Scalar.optional(), height: Scalar.optional(), radiusTop: Scalar.optional(), radiusBottom: Scalar.optional(),
  size: z.union([Scalar, Vec3S]).optional().describe('box size / plane [w,h] / grid size'),
  tube: Scalar.optional().describe('tube thickness (torus minor radius; curve/line/link radius)'),
  points: z.array(z.tuple([z.number(), z.number(), z.number()])).max(LIMITS.maxPoints).optional(),
  curve: CurveSpec.optional(), surface: SurfaceSpec.optional(), field: FieldSpec.optional(), particles: ParticleSpec.optional(),
  from: Vec3S.optional().describe('arrow tail'), to: Vec3S.optional().describe('arrow head'),
  a: Id.optional().describe('link: first node id'), b: Id.optional().describe('link: second node id'),
  drawProgress: Scalar.optional().describe('0..1 how much of a line/curve is drawn (animate to trace)'),
  text: z.string().max(200).optional().describe('text node content'),
  textSize: z.number().min(0.05).max(6).optional().describe('text height in world units (default 0.4)'),
  repeat: z.object({ count: z.number().int().min(1).max(400) }).optional().describe('render N copies; expressions see i (0..n-1) and n'),
  animations: z.array(AnimationSchema).max(LIMITS.maxAnimationsPerNode).optional(),
});
export type SceneNode = z.infer<typeof NodeSchema>;

export const ParameterSchema = z.object({
  id: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,23}$/),
  label: z.string().max(60),
  value: z.number(), min: z.number(), max: z.number(),
  unit: z.string().max(16).optional(),
});
export type Parameter = z.infer<typeof ParameterSchema>;

export const LightSchema = z.object({
  type: z.enum(['point', 'directional', 'ambient']),
  color: Color.optional(), intensity: z.number().min(0).max(20).optional(),
  position: z.tuple([z.number(), z.number(), z.number()]).optional(),
});

export const SceneSchema = z.object({
  title: z.string().min(1).max(80),
  summary: z.string().max(600).optional().describe('1-3 sentences: what this shows'),
  approximation: z.string().max(400).optional().describe('say if this is illustrative / not to scale / simplified'),
  parameters: z.array(ParameterSchema).max(LIMITS.maxParameters).default([]),
  lights: z.array(LightSchema).max(6).default([]),
  camera: z.object({ target: z.tuple([z.number(), z.number(), z.number()]).optional(), zoom: z.number().min(0.2).max(4).optional() }).optional(),
  nodes: z.array(NodeSchema).min(1).max(LIMITS.maxNodes).describe('LAST key. Order nodes: structure/base first, then moving parts, then details, labels last.'),
});
export type SceneDefinition = z.infer<typeof SceneSchema>;

/* ── Patch operations (targeted edits, stable ids) ─────────────────────── */
const NodePatch = NodeSchema.omit({ id: true }).partial();
export const PatchOpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('add_nodes'), nodes: z.array(NodeSchema).min(1).max(200) }),
  z.object({ op: z.literal('remove_nodes'), ids: z.array(Id).min(1).max(200) }),
  z.object({ op: z.literal('update_node'), id: Id, set: NodePatch }),
  z.object({ op: z.literal('set_animations'), id: Id, animations: z.array(AnimationSchema).max(LIMITS.maxAnimationsPerNode), mode: z.enum(['replace', 'add']).default('replace') }),
  z.object({ op: z.literal('set_parameter'), id: z.string(), value: z.number() }),
  z.object({ op: z.literal('add_parameter'), parameter: ParameterSchema }),
  z.object({ op: z.literal('highlight'), ids: z.array(Id).max(100), on: z.boolean().default(true), color: Color.optional() }),
  z.object({ op: z.literal('set_labels'), ids: z.union([z.literal('all'), z.array(Id).max(200)]), visible: z.boolean() }),
  z.object({ op: z.literal('set_camera'), target: z.tuple([z.number(), z.number(), z.number()]).optional(), nodeId: Id.optional(), zoom: z.number().min(0.2).max(4).optional() }),
  z.object({ op: z.literal('set_playback'), speed: z.number().min(0).max(8).optional(), paused: z.boolean().optional() }),
  z.object({ op: z.literal('set_note'), summary: z.string().max(600).optional(), approximation: z.string().max(400).optional() }),
]);
export type PatchOp = z.infer<typeof PatchOpSchema>;
export const PatchSchema = z.object({ ops: z.array(PatchOpSchema).min(1).max(60), note: z.string().max(300).optional() });
export type Patch = z.infer<typeof PatchSchema>;

/* ── Semantic validation (expressions, references, budgets) ────────────── */
const BASE_VARS = ['time', 'i', 'n', ...EXPR_CONSTANTS];

function exprsOf(node: Partial<SceneNode>): { src: string; ctx: string[] }[] {
  const out: { src: string; ctx: string[] }[] = [];
  const add = (v: unknown, ctx: string[] = []) => { if (typeof v === 'string') out.push({ src: v, ctx }); };
  const addVec = (v: unknown, ctx: string[] = []) => { if (Array.isArray(v)) v.forEach((x) => add(x, ctx)); else add(v, ctx); };
  addVec(node.position); addVec(node.rotation); addVec(node.scale); addVec(node.size); addVec(node.from); addVec(node.to);
  for (const k of ['colorMix', 'opacity', 'emissiveIntensity', 'radius', 'height', 'radiusTop', 'radiusBottom', 'tube', 'drawProgress'] as const) add(node[k]);
  if (node.curve) for (const k of ['x', 'y', 'z'] as const) add(node.curve[k], ['t']);
  if (node.surface) for (const k of ['x', 'y', 'z'] as const) add(node.surface[k], ['u', 'v']);
  if (node.field) for (const k of ['x', 'y', 'z'] as const) add(node.field[k], ['x', 'y', 'z']);
  if (node.particles) for (const k of ['x', 'y', 'z'] as const) add(node.particles[k], ['r1', 'r2', 'r3']);
  return out;
}

export function checkExpressions(node: Partial<SceneNode>, paramIds: Set<string>): string[] {
  const errors: string[] = [];
  for (const { src, ctx } of exprsOf(node)) {
    try {
      const { vars } = compileExpr(src);
      const unknown = vars.filter((v) => !BASE_VARS.includes(v) && !ctx.includes(v) && !paramIds.has(v));
      if (unknown.length) errors.push(`expression "${src}" uses unknown variable(s): ${unknown.join(', ')}`);
    } catch (e) {
      errors.push(`expression "${src}": ${(e as Error).message}`);
    }
  }
  return errors;
}

export function checkNodeShape(node: SceneNode): string[] {
  const e: string[] = [];
  const need = (cond: unknown, msg: string) => { if (!cond) e.push(msg); };
  switch (node.kind) {
    case 'line': need(node.points && node.points.length >= 2 || node.curve, 'line needs points (>=2) or curve'); break;
    case 'curve': need(node.curve, 'curve needs curve spec'); break;
    case 'surface': need(node.surface, 'surface needs surface spec'); break;
    case 'vectorField': need(node.field, 'vectorField needs field spec'); break;
    case 'particles': need(node.particles, 'particles needs particles spec'); break;
    case 'arrow': need(node.from && node.to, 'arrow needs from and to'); break;
    case 'link': need(node.a && node.b, 'link needs a and b'); break;
    case 'text': need(node.text, 'text needs text'); break;
    default: break;
  }
  if (node.field && node.field.counts[0] * node.field.counts[1] * node.field.counts[2] > LIMITS.maxFieldArrows) e.push(`vectorField exceeds ${LIMITS.maxFieldArrows} arrows`);
  return e;
}

export function instanceCost(node: SceneNode): number {
  return node.repeat?.count ?? 1;
}

export interface ValidationIssue { id?: string; message: string }
export interface ValidatedScene { scene: SceneDefinition | null; issues: ValidationIssue[] }

/** Keeps whatever is valid in a scene header (title, notes, parameters, lights, camera). */
export function sanitizeHead(raw: unknown): { head: Omit<SceneDefinition, 'nodes'>; issues: ValidationIssue[] } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const issues: ValidationIssue[] = [];
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);
  const pick = <T,>(schema: z.ZodType<T>, arr: unknown, max: number): T[] => {
    if (!Array.isArray(arr)) return [];
    const out: T[] = [];
    for (const it of arr.slice(0, max)) { const p = schema.safeParse(it); if (p.success) out.push(p.data); else issues.push({ message: `header item dropped: ${p.error.issues[0]?.path.join('.')} ${p.error.issues[0]?.message}` }); }
    return out;
  };
  const cam = z.object({ target: z.tuple([z.number(), z.number(), z.number()]).optional(), zoom: z.number().min(0.2).max(4).optional() }).safeParse(r.camera);
  const summary = str(r.summary, 600), approximation = str(r.approximation, 400);
  return { head: { title: str(r.title, 80) || 'Visualization', ...(summary ? { summary } : {}), ...(approximation ? { approximation } : {}), parameters: pick(ParameterSchema, r.parameters, LIMITS.maxParameters), lights: pick(LightSchema, r.lights, 6), ...(cam.success && r.camera ? { camera: cam.data } : {}) }, issues };
}

/** Lenient scene validation: bad nodes are dropped (with issues), the rest renders. */
export function validateScene(input: unknown): ValidatedScene {
  const issues: ValidationIssue[] = [];
  const raw = input as { nodes?: unknown[] } | null;
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.nodes)) return { scene: null, issues: [{ message: 'scene must be an object with a nodes array' }] };
  const rawNodes = raw.nodes;
  const { head: headData, issues: headIssues } = sanitizeHead(raw);
  issues.push(...headIssues);
  const head = { success: true as const, data: { ...headData, parameters: headData.parameters ?? [], lights: headData.lights ?? [] } };
  const paramIds = new Set(head.data.parameters.map((p) => p.id));
  const nodes = filterNodes(rawNodes, paramIds, new Set(), issues);
  if (nodes.length === 0) return { scene: null, issues: [...issues, { message: 'no valid nodes' }] };
  return { scene: { ...head.data, nodes }, issues };
}

/** Validates raw nodes one by one; `existing` = ids already present (for parent/link refs and dup detection). */
export function filterNodes(rawNodes: unknown[], paramIds: Set<string>, existing: Set<string>, issues: ValidationIssue[]): SceneNode[] {
  const kept: SceneNode[] = [];
  const seen = new Set(existing);
  let instances = 0;
  for (const r of rawNodes.slice(0, LIMITS.maxNodes)) {
    const parsed = NodeSchema.safeParse(r);
    const id = (r as { id?: string } | null)?.id;
    if (!parsed.success) { issues.push({ id, message: parsed.error.issues.slice(0, 2).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }); continue; }
    const node = parsed.data;
    if (seen.has(node.id)) { issues.push({ id: node.id, message: 'duplicate id' }); continue; }
    const problems = [...checkNodeShape(node), ...checkExpressions(node, paramIds)];
    if (problems.length) { issues.push({ id: node.id, message: problems.join('; ') }); continue; }
    instances += instanceCost(node);
    if (instances > LIMITS.maxInstances) { issues.push({ id: node.id, message: 'instance budget exceeded' }); continue; }
    seen.add(node.id);
    kept.push(node);
  }
  // Drop dangling parents (keep node, reparent to root); drop links to unknown nodes.
  const ids = new Set([...seen]);
  return kept.flatMap((n) => {
    let node = n;
    if (node.parent && (!ids.has(node.parent) || node.parent === node.id)) { issues.push({ id: node.id, message: `unknown parent ${node.parent}; attached to root` }); node = { ...node, parent: undefined }; }
    if (node.kind === 'link' && (!ids.has(node.a!) || !ids.has(node.b!))) { issues.push({ id: node.id, message: 'link references unknown node' }); return []; }
    return [node];
  });
}
