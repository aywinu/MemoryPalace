import { z } from 'zod';
import { HexColorSchema, IdSchema, Vec3Schema } from './types';

/** Room metres: +x learner's right, +y up, +z front/toward camera; camera looks -z.
 * Floor y=0, usable x=[-4,4], z=[-3,3]. All new Euler angles are degrees, intrinsic XYZ.
 * Model origin is bottom-centre; part positions are local centres. targetId=modelId/partId addresses a part. */
export const TargetIdSchema = z.string().max(161).regex(/^[a-z0-9][a-z0-9-]*(\/[a-z0-9][a-z0-9-]*)?$/);
export const RotationDegSchema = Vec3Schema;
export const FacingSchema = z.enum(['camera', 'left', 'right', 'away']);
export const PlacementSchema = z.object({
  slot: z.enum(['center', 'left', 'right', 'front', 'back', 'front-left', 'front-right', 'back-left', 'back-right', 'stage']).optional(),
  relativeTo: TargetIdSchema.optional(), side: z.enum(['left', 'right', 'front', 'behind', 'above', 'below', 'on']).optional(),
  gap: z.number().min(0).max(10).optional(),
});
export type Placement = z.infer<typeof PlacementSchema>;
export const PlacementShape = { position: Vec3Schema.optional(), placement: PlacementSchema.optional(), float: z.boolean().optional() };
export const OrientationShape = { rotationDeg: RotationDegSchema.optional(), facing: FacingSchema.optional() };
export const PhysicsBodySchema = z.object({ body: z.enum(['dynamic', 'fixed', 'kinematic']), mass: z.number().positive().max(10000).optional(), restitution: z.number().min(0).max(1.2).optional(), friction: z.number().min(0).max(10).optional(), collider: z.enum(['auto', 'ball', 'cuboid', 'hull']).optional() });
export const BehaviorSchema = z.object({
  kind: z.enum(['idle', 'wander', 'graze', 'patrol', 'follow-path', 'orbit', 'flock', 'swim', 'fly', 'bounce', 'pendulum', 'spin', 'hover']),
  area: z.object({ center: Vec3Schema, radius: z.number().positive().max(20) }).optional(),
  path: z.array(Vec3Schema).min(2).max(64).optional(), speed: z.number().min(0).max(20).optional(), targetId: TargetIdSchema.optional(),
  radius: z.number().positive().max(20).optional(), period: z.number().positive().max(120).optional(), amplitude: z.number().min(0).max(10).optional(),
});
export type Behavior = z.infer<typeof BehaviorSchema>;
export const KeyframeSchema = z.object({ t: z.number().min(0).max(30), position: Vec3Schema.optional(), rotationDeg: RotationDegSchema.optional(), scale: z.number().positive().max(20).optional(), color: HexColorSchema.optional(), opacity: z.number().min(0.1).max(1).optional() });
export const AnimationTrackSchema = z.object({ keyframes: z.array(KeyframeSchema).min(1).max(24), loop: z.union([z.boolean(), z.literal('pingpong')]).optional(), easing: z.enum(['linear', 'easeInOut', 'easeOut', 'bounce', 'elastic']).optional(), delayMs: z.number().int().min(0).max(15000).optional() });
export type AnimationTrack = z.infer<typeof AnimationTrackSchema>;
export type Keyframe = z.infer<typeof KeyframeSchema>;
export const BuildSchema = z.object({ mode: z.enum(['instant', 'sequential']), staggerMs: z.number().int().min(0).max(1000).default(60) });
export const ShapeSchema = z.enum(['box', 'sphere', 'cylinder', 'cone', 'torus', 'capsule', 'ring', 'plane', 'tube', 'text']);
export const SolidShapeSchema = z.enum(['box', 'sphere', 'cylinder', 'cone', 'torus', 'capsule', 'ring', 'plane']);
export const SizeSchema = z.object({ x: z.number().positive().max(40), y: z.number().positive().max(40), z: z.number().positive().max(40) });
/** Box/plane dimensions; sphere diameter x (uniform); cylinder/cone/capsule diameters x,z and total height y;
 * torus/ring outer diameter x and tube/band thickness y; text height y. Tube uses local points and radius, size ignored.
 * Repeat includes the original, applies additive offset/Euler steps and multiplicative scaleStep. */
const PartShape = {
  id: IdSchema.optional(), shape: ShapeSchema, size: SizeSchema, position: Vec3Schema, rotationDeg: RotationDegSchema.optional(),
  color: HexColorSchema.optional(), material: z.enum(['matte', 'glossy', 'metal', 'glass', 'glow', 'toon']).optional(),
  opacity: z.number().min(0.1).max(1).optional(), text: z.string().min(1).max(24).optional(),
  points: z.array(Vec3Schema).min(2).max(64).optional(), radius: z.number().positive().max(2).optional(),
};
export const PartSchema = z.object({ ...PartShape, repeat: z.object({ count: z.number().int().min(1).max(50), offset: Vec3Schema, rotationStepDeg: Vec3Schema.optional(), scaleStep: z.number().min(0.1).max(2).optional(), colorCycle: z.array(HexColorSchema).min(1).max(8).optional() }).optional() });
export type Part = z.infer<typeof PartSchema>;
export const ExpandedPartSchema = z.object({ ...PartShape, id: IdSchema, highlighted: z.boolean().optional(), highlightColor: HexColorSchema.optional(), track: AnimationTrackSchema.optional(), animation: z.enum(['none', 'spawn', 'bounce', 'spin', 'pulse', 'fall', 'float', 'shake']).optional(), animationLoop: z.boolean().optional(), nonce: z.number().optional(), revealMs: z.number().min(0).optional() });
export type ExpandedPart = z.infer<typeof ExpandedPartSchema>;
const colors = z.array(HexColorSchema).min(1).max(8).optional();
const count = z.number().int().min(1).max(50);
const distance = z.number().positive().max(20);
const solid = { shape: SolidShapeSchema, size: SizeSchema };
export const GeneratorSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('helix'), turns: z.number().positive().max(12), height: distance, radius: distance, rungs: z.number().int().min(2).max(60), strandColor: HexColorSchema.optional(), rungColors: colors, double: z.boolean() }),
  z.object({ kind: z.literal('grid'), rows: count, cols: count, layers: count.optional(), spacing: distance, ...solid, colorCycle: colors }),
  z.object({ kind: z.literal('radial'), count, radius: distance, ...solid, faceCenter: z.boolean().optional() }),
  z.object({ kind: z.literal('stack'), count, ...solid, gap: z.number().min(0).max(10) }),
  z.object({ kind: z.literal('chain'), count, ...solid, spacing: distance, curve: z.enum(['line', 'arc', 'wave']).optional() }),
  z.object({ kind: z.literal('tree'), depth: z.number().int().min(0).max(4), branching: z.number().int().min(1).max(3) }),
  z.object({ kind: z.literal('graph'), nodes: z.array(z.object({ id: IdSchema, color: HexColorSchema.optional(), size: z.number().positive().max(4).optional(), position: Vec3Schema })).min(1).max(40), edges: z.array(z.tuple([IdSchema, IdSchema])).max(120) }),
  // Deprecated v1 wire alias; use graph or BUILD_DIAGRAM for all subjects.
  z.object({ kind: z.literal('molecule'), atoms: z.array(z.object({ id: IdSchema, element: z.string().max(3).optional(), color: HexColorSchema.optional(), position: Vec3Schema })).min(1).max(40), bonds: z.array(z.tuple([IdSchema, IdSchema])).max(120) }),
]);
export type Generator = z.infer<typeof GeneratorSchema>;
/** y: linear ax+b; quadratic ax²+bx+c; cubic ax³+bx²+cx+d; exponential a*b^x+c;
 * logarithmic a*ln(b*x)+c; sine/cosine a*fn(b*x+c)+d; sqrt a*sqrt(b*x+c)+d; abs a*abs(b*x+c)+d.
 * Defaults a=b=1,c=d=0 (linear b defaults 0). Invalid samples split curves; finite overflow clipped to ±1e6. */
export const PlotSchema = z.object({
  fn: z.enum(['linear', 'quadratic', 'cubic', 'exponential', 'logarithmic', 'sine', 'cosine', 'sqrt', 'abs']),
  coefficients: z.object({ a: z.number().finite().optional(), b: z.number().finite().optional(), c: z.number().finite().optional(), d: z.number().finite().optional() }).default({}),
  domain: z.object({ min: z.number().finite(), max: z.number().finite() }), samples: z.number().int().min(2).max(200).default(100),
  axes: z.boolean().default(true), color: HexColorSchema.optional(), thickness: z.number().min(0.005).max(0.15).optional(),
  size: z.object({ width: z.number().positive().max(7), height: z.number().positive().max(6) }).optional(), animateDraw: z.boolean().optional(),
});
export type Plot = z.infer<typeof PlotSchema>;
export const ConstraintSchema = z.object({ kind: z.enum(['spring', 'rope', 'hinge']), a: IdSchema, b: IdSchema, anchorA: Vec3Schema.optional(), anchorB: Vec3Schema.optional(), axis: Vec3Schema.optional(), length: z.number().positive().max(20).optional(), stiffness: z.number().positive().max(10000).optional(), damping: z.number().min(0).max(1000).optional() });
export const CreativeCommandParameterSchemas = {
  BUILD_MODEL: z.object({ modelId: IdSchema, parts: z.array(PartSchema).max(80).default([]), generator: GeneratorSchema.optional(), ...PlacementShape, ...OrientationShape, scale: z.number().positive().max(20).optional(), label: z.string().max(80).optional(), build: BuildSchema.optional(), physics: PhysicsBodySchema.optional() }),
  ADD_PARTS: z.object({ modelId: IdSchema, parts: z.array(PartSchema).min(1).max(80), build: BuildSchema.optional() }),
  REMOVE_PARTS: z.object({ modelId: IdSchema, partIds: z.array(IdSchema).min(1).max(400) }),
  PLOT_FUNCTION: PlotSchema.extend({ plotId: IdSchema, ...PlacementShape, label: z.string().max(80).optional() }),
  SPAWN_MODEL: z.object({ objectId: IdSchema, modelKey: z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9-]*$/), ...PlacementShape, ...OrientationShape, height: z.number().positive().max(10).optional(), count: z.number().int().min(1).max(20).default(1), behavior: BehaviorSchema.optional(), animation: z.string().max(120).optional(), label: z.string().max(80).optional(), physics: PhysicsBodySchema.optional() }),
  SET_BEHAVIOR: z.object({ targetId: TargetIdSchema, behavior: BehaviorSchema }),
  ANIMATE: AnimationTrackSchema.extend({ targetId: TargetIdSchema }),
  SET_PHYSICS: z.object({ enabled: z.boolean(), gravity: Vec3Schema.optional(), timeScale: z.number().min(0.1).max(2).optional() }),
  APPLY_IMPULSE: z.object({ targetId: TargetIdSchema, impulse: Vec3Schema, torque: Vec3Schema.optional() }),
  LAUNCH: z.object({ targetId: TargetIdSchema, speed: z.number().positive().max(100), angleDeg: z.number().min(-90).max(90), headingDeg: z.number().finite().optional(), trail: z.boolean().optional(), velocityArrow: z.boolean().optional() }),
  ADD_CONSTRAINT: ConstraintSchema,
} as const;
export const SearchModelsSchema = z.object({ query: z.string().min(1).max(160), limit: z.number().int().min(1).max(10).default(5) });
export interface ModelSearchResult { key: string; name: string; animations: string[]; size: [number, number, number] }

/** Cross-field checks are shared by command validation, never delegated to generated code. */
export function creativeValidation(action: string, p: Record<string, unknown>): string | undefined {
  const parts = p.parts as Part[] | undefined;
  let expanded = 0;
  const ids = new Set<string>();
  for (const [i, part] of (parts ?? []).entries()) {
    if (part.shape === 'text' ? !part.text || !!part.points : part.text !== undefined) return 'text is required only for text parts';
    if (part.shape === 'tube' ? !part.points : part.points !== undefined || part.radius !== undefined) return 'points/radius are only for tube parts; tubes need points';
    const n = part.repeat?.count ?? 1; expanded += n;
    for (let j = 0; j < n; j++) {
      const id = `${part.id ?? `part-${i+1}`}${j ? `-${j+1}` : ''}`;
      if (ids.has(id) || id.length > 80) return 'expanded part ids must be unique and at most 80 characters';
      ids.add(id);
      const factor = Math.pow(part.repeat?.scaleStep ?? 1, j);
      if (factor < 0.0001 || Math.max(part.size.x,part.size.y,part.size.z)*factor > 40) return 'expanded repeat scale exceeds safe limits';
    }
  }
  const g = p.generator as Generator | undefined;
  if (g) {
    switch (g.kind) {
      case 'grid': expanded += g.rows*g.cols*(g.layers??1); break;
      case 'helix': expanded += (g.double?2:1)*(g.rungs+1); break;
      case 'tree': { let nodes=0;for(let d=0;d<=g.depth;d++)nodes+=Math.pow(g.branching,d);expanded+=nodes*2-1;break; }
      case 'graph': {
        const nodes=new Set(g.nodes.map(n=>n.id));
        if(nodes.size!==g.nodes.length||g.edges.some(([a,b])=>a===b||!nodes.has(a)||!nodes.has(b)))return 'graph requires unique nodes and valid edges';
        expanded+=g.nodes.length+g.edges.length;break;
      }
      case 'molecule': {
        const atoms=new Set(g.atoms.map(a=>a.id));
        if(atoms.size!==g.atoms.length||g.bonds.some(([a,b])=>a===b||!atoms.has(a)||!atoms.has(b)))return 'molecule requires unique atoms and valid distinct bond endpoints';
        expanded+=g.atoms.length+g.bonds.length;break;
      }
      default: expanded+=g.count;
    }
  }
  if(expanded>400)return 'expanded model exceeds 400 parts';
  if(action==='BUILD_MODEL'&&!expanded)return 'BUILD_MODEL needs parts or generator';
  if(action==='PLOT_FUNCTION'){const domain=p.domain as Plot['domain'];if(domain.min>=domain.max)return 'domain.min must be less than domain.max';}
  if(action==='ANIMATE'){const frames=p.keyframes as Keyframe[];if(frames.some((f,i)=>i>0&&f.t<=frames[i-1]!.t))return 'keyframe times must strictly increase';}
  if(action==='MOVE_OBJECT'&&!p.to&&!p.position&&!p.placement)return 'MOVE_OBJECT requires to, position or placement';
  const placement=p.placement as Placement|undefined;
  if(placement?.side&&!placement.relativeTo)return 'placement.side requires relativeTo';
  return undefined;
}
