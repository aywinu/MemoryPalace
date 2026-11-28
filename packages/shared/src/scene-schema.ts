import { LinkSchema, PacketSchema, RelationalCommandParameterSchemas } from './relational-schema';
import { z } from 'zod';
import { creativeValidation, CreativeCommandParameterSchemas, TargetIdSchema, PlacementShape, OrientationShape, PhysicsBodySchema, BehaviorSchema, AnimationTrackSchema, ExpandedPartSchema, PlotSchema, ConstraintSchema } from './creative-schema';
import { HexColorSchema, IdSchema, SchemaVersionSchema, Vec3Schema, type ContractError } from './types';

/* ──────────────────────────────────────────────────────────────────────────
 * Catalogue vocabulary. Additional models use validated parts/library keys. The agent never writes
 * Three.js code. The scene engine's asset registry must cover every id here
 * (enforced by a test in packages/scene-engine).
 * ────────────────────────────────────────────────────────────────────────── */

export const ASSET_IDS = [
  'apple',
  'ball',
  'cube',
  'sphere',
  'basket',
  'character',
  'robot',
  'tree',
  'arrow',
  'star',
  'box',
  'planet',
  'platform',
  'graph-axes',
] as const;
export const AssetIdSchema = z.enum(ASSET_IDS);
export type AssetId = z.infer<typeof AssetIdSchema>;

export const ANIMATION_IDS = ['none', 'spawn', 'bounce', 'spin', 'pulse', 'fall', 'float', 'shake'] as const;
export const AnimationIdSchema = z.enum(ANIMATION_IDS);
export type AnimationId = z.infer<typeof AnimationIdSchema>;

export const GroupLayoutSchema = z.enum(['row', 'grid', 'circle']);
export type GroupLayout = z.infer<typeof GroupLayoutSchema>;

/** Room frame (metres): +x learner right, +y up, +z front/toward camera.
 * Camera sits at +z looking -z. Floor y=0, usable x=[-4,4], z=[-3,3].
 * rotationDeg is intrinsic XYZ in degrees; legacy rotationY is radians.
 * Placement wins over position (position then offsets it); modelId/partId targets a local part.
 * Snap bottom to floor unless float/explicit y/above/on/below, clamp XZ, then separate AABBs.
 * Persist invented objects in objects[].model.parts; library/plot metadata are optional, version stays 1. */
export const SCENE_ASSET_DIMENSIONS: Record<AssetId, { x: number; y: number; z: number }> = {
  apple:{x:0.36,y:0.36,z:0.36},ball:{x:0.4,y:0.4,z:0.4},cube:{x:0.4,y:0.4,z:0.4},sphere:{x:0.4,y:0.4,z:0.4},
  basket:{x:0.9,y:0.45,z:0.9},character:{x:0.6,y:1.1,z:0.5},robot:{x:0.65,y:1,z:0.5},tree:{x:1,y:1.4,z:1},
  arrow:{x:1,y:0.2,z:0.2},star:{x:0.5,y:0.5,z:0.5},box:{x:0.4,y:0.4,z:0.4},planet:{x:1,y:1,z:1},
  platform:{x:1.3,y:0.15,z:1.3},'graph-axes':{x:2.2,y:2,z:0.15},
};

/* ── Scene state (what is currently in a room) ─────────────────────────── */

export const SceneObjectSchema = z.object({
  model: z.object({ parts: z.array(ExpandedPartSchema).max(400) }).optional(),
  library: z.object({ key: z.string(), path: z.string().regex(/^\/assets\/models\/[\w/ -]+\.(glb|gltf)$/i), rawSize: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]), height: z.number().positive(), animations: z.array(z.string()), clip: z.string().optional() }).optional(),
  plot: PlotSchema.optional(),
  bounds: z.object({ min: Vec3Schema, max: Vec3Schema }).optional(),
  rotationDeg: Vec3Schema.optional(),
  behavior: BehaviorSchema.optional(),
  track: AnimationTrackSchema.optional(),
  physics: PhysicsBodySchema.optional(),
  impulse: z.object({ value: Vec3Schema, torque: Vec3Schema.optional(), nonce: z.number() }).optional(),
  launch: z.object({ velocity: Vec3Schema, nonce: z.number(), trail: z.boolean().optional(), velocityArrow: z.boolean().optional() }).optional(),
  id: TargetIdSchema,
  assetId: AssetIdSchema,
  position: Vec3Schema,
  rotationY: z.number().finite().default(0),
  scale: z.number().positive().max(20).default(1),
  color: HexColorSchema.optional(),
  label: z.string().max(80).optional(),
  /** Set when the object was produced by CREATE_GROUP. */
  groupId: IdSchema.optional(),
  /** Index of the object within its group; drives staggered spawn animation. */
  orderInGroup: z.number().int().min(0).optional(),
  animation: AnimationIdSchema.default('spawn'),
  animationLoop: z.boolean().default(false),
  highlighted: z.boolean().default(false),
  highlightColor: HexColorSchema.optional(),
  /** Increases whenever an animation is (re)started so the renderer restarts it. */
  animationNonce: z.number().int().min(0).default(0),
});
export type SceneObject = z.infer<typeof SceneObjectSchema>;

export const SceneLabelSchema = z.object({
  id: IdSchema,
  text: z.string().min(1).max(120),
  targetId: TargetIdSchema.optional(),
  position: Vec3Schema.optional(),
});
export type SceneLabel = z.infer<typeof SceneLabelSchema>;

export const SceneEnvironmentSchema = z.object({
  gravity: z.boolean().default(true),
  physics: z.object({ enabled: z.boolean(), gravity: Vec3Schema, timeScale: z.number().min(0.1).max(2) }).optional(),
});

export const SceneSnapshotSchema = z.object({
  links: z.array(LinkSchema).max(120).optional(),
  packets: z.array(PacketSchema.extend({ id: IdSchema, nonce: z.number().int() })).max(20).optional(),
  constraints: z.array(ConstraintSchema).max(100).optional(),
  schemaVersion: SchemaVersionSchema,
  objects: z.array(SceneObjectSchema).max(300),
  labels: z.array(SceneLabelSchema).max(40),
  cameraTarget: Vec3Schema.optional(),
  environment: SceneEnvironmentSchema,
  /** Monotonic counter, incremented by every applied command. */
  revision: z.number().int().min(0),
}).superRefine((scene, ctx) => {
  if (scene.objects.reduce((sum,o) => sum + (o.model?.parts.length ?? 0), 0) > 1500) ctx.addIssue({ code: 'custom', message: 'scene exceeds 1500 parts', path: ['objects'] });
  if (new Set(scene.objects.map(o => o.id)).size !== scene.objects.length) ctx.addIssue({ code: 'custom', message: 'object ids must be unique' });
  for (const o of scene.objects) if (o.model && new Set(o.model.parts.map(p => p.id)).size !== o.model.parts.length) ctx.addIssue({ code: 'custom', message: 'part ids must be unique' });
});
export type SceneSnapshot = z.infer<typeof SceneSnapshotSchema>;

export function createEmptyScene(): SceneSnapshot {
  return { schemaVersion: 1, objects: [], labels: [], environment: { gravity: true }, revision: 0 };
}

/* ── Scene commands ────────────────────────────────────────────────────── */

/**
 * Sequencing metadata shared by every scene command.
 * - delayMs: schedule the command this many ms in the future (staged reveals).
 * - sequenceId: groups the commands of one explanation so they can be cancelled together.
 * - replace: what to cancel *before* this command runs:
 *     'none'     → nothing (default)
 *     'sequence' → pending commands with the same sequenceId
 *     'pending'  → every pending (delayed, not yet applied) command
 */
export const SceneCommandMetaShape = {
  version: SchemaVersionSchema,
  commandId: z.string().min(1).max(120),
  sequenceId: z.string().min(1).max(80).optional(),
  delayMs: z.number().int().min(0).max(15000).optional(),
  replace: z.enum(['none', 'sequence', 'pending']).optional(),
};

export const ScenePositionTargetShape = {
  targetId: TargetIdSchema.optional(),
  position: Vec3Schema.optional(),
};

export const SceneCommandParameterSchemas = {
  ...CreativeCommandParameterSchemas,
  ...RelationalCommandParameterSchemas,
  RESET_SCENE: z.object({
    keepEnvironment: z.boolean().default(false),
  }),
  SPAWN_OBJECT: z.object({
    objectId: IdSchema,
    assetId: AssetIdSchema,
    ...PlacementShape,
    ...OrientationShape,
    physics: PhysicsBodySchema.optional(),
    rotationY: z.number().finite().optional(),
    scale: z.number().positive().max(20).optional(),
    color: HexColorSchema.optional(),
    label: z.string().max(80).optional(),
    animation: AnimationIdSchema.optional(),
  }),
  REMOVE_OBJECT: z.object({
    /** An object id or a group id (removes every member of the group). */
    targetId: TargetIdSchema,
  }),
  MOVE_OBJECT: z.object({
    targetId: TargetIdSchema,
    to: Vec3Schema.optional(),
    ...PlacementShape,
    durationMs: z.number().int().min(0).max(10000).default(800),
  }),
  TRANSFORM_OBJECT: z.object({
    targetId: TargetIdSchema,
    scale: z.number().positive().max(20).optional(),
    rotationY: z.number().finite().optional(),
    ...OrientationShape,
    color: HexColorSchema.optional(),
    label: z.string().max(80).optional(),
  }),
  CREATE_GROUP: z.object({
    groupId: IdSchema,
    itemAssetId: AssetIdSchema,
    groupCount: z.number().int().min(1).max(10),
    /** 0 = containers only (lets a script reveal baskets first, then their contents). */
    itemsPerGroup: z.number().int().min(0).max(12),
    containerAssetId: AssetIdSchema.optional(),
    layout: GroupLayoutSchema.default('row'),
    itemColor: HexColorSchema.optional(),
    animation: AnimationIdSchema.default('spawn'),
    /** Shown above each container, e.g. "4 apples". Supports {n} for the group number. */
    groupLabel: z.string().max(40).optional(),
    center: Vec3Schema.optional(),
  }),
  PLAY_ANIMATION: z.object({
    targetId: TargetIdSchema,
    animation: AnimationIdSchema,
    loop: z.boolean().default(false),
  }),
  HIGHLIGHT_OBJECT: z.object({
    targetId: TargetIdSchema,
    enabled: z.boolean().default(true),
    color: HexColorSchema.optional(),
  }),
  SHOW_LABEL: z.object({
    labelId: IdSchema,
    text: z.string().min(1).max(120),
    ...ScenePositionTargetShape,
  }),
  HIDE_LABEL: z.object({
    labelId: IdSchema,
  }),
  SET_CAMERA_TARGET: z.object({
    ...ScenePositionTargetShape,
  }),
  SET_ENVIRONMENT: z.object({
    gravity: z.boolean(),
  }),
} as const;

export type SceneAction = keyof typeof SceneCommandParameterSchemas;
export const SCENE_ACTIONS = Object.keys(SceneCommandParameterSchemas) as SceneAction[];

function sceneCommand<A extends SceneAction>(action: A) {
  return z.object({
    ...SceneCommandMetaShape,
    action: z.literal(action),
    parameters: SceneCommandParameterSchemas[action],
  });
}

export const SceneCommandSchema = z.discriminatedUnion('action', [
  sceneCommand('ARROW'),
  sceneCommand('CONNECT'),
  sceneCommand('BUILD_DIAGRAM'),
  sceneCommand('SEND_PACKET'),
  sceneCommand('BUILD_MODEL'),
  sceneCommand('ADD_PARTS'),
  sceneCommand('REMOVE_PARTS'),
  sceneCommand('PLOT_FUNCTION'),
  sceneCommand('SPAWN_MODEL'),
  sceneCommand('SET_BEHAVIOR'),
  sceneCommand('ANIMATE'),
  sceneCommand('SET_PHYSICS'),
  sceneCommand('APPLY_IMPULSE'),
  sceneCommand('LAUNCH'),
  sceneCommand('ADD_CONSTRAINT'),
  sceneCommand('RESET_SCENE'),
  sceneCommand('SPAWN_OBJECT'),
  sceneCommand('REMOVE_OBJECT'),
  sceneCommand('MOVE_OBJECT'),
  sceneCommand('TRANSFORM_OBJECT'),
  sceneCommand('CREATE_GROUP'),
  sceneCommand('PLAY_ANIMATION'),
  sceneCommand('HIGHLIGHT_OBJECT'),
  sceneCommand('SHOW_LABEL'),
  sceneCommand('HIDE_LABEL'),
  sceneCommand('SET_CAMERA_TARGET'),
  sceneCommand('SET_ENVIRONMENT'),
]).superRefine((command, ctx) => {
  const error = creativeValidation(command.action, command.parameters);
  if (error) ctx.addIssue({ code: 'custom', message: error, path: ['parameters'] });
});
export type SceneCommand = z.infer<typeof SceneCommandSchema>;
/** Input type (defaults not yet applied) — what producers are allowed to send. */
export type SceneCommandInput = z.input<typeof SceneCommandSchema>;
export type SceneCommandOf<A extends SceneAction> = Extract<SceneCommand, { action: A }>;

/* ── Execution results ─────────────────────────────────────────────────── */

export type SceneCommandStatus = 'applied' | 'scheduled' | 'cancelled' | 'rejected';

export interface SceneCommandResult {
  commandId: string;
  action: SceneAction | 'UNKNOWN';
  status: SceneCommandStatus;
  /** Object / label / group ids created or changed by the command. */
  affectedIds: string[];
  /** Scene revision after the command (applied) or at scheduling time. */
  revision: number;
  error?: ContractError;
  resolvedPosition?: z.infer<typeof Vec3Schema>;
  cameraSuggestion?: { action: 'SET_CAMERA_TARGET'; parameters: { targetId: string }; distance: number };
  warnings?: string[];
}

/** Compact, token-cheap description of a scene for the voice agent. */
export interface SceneSummary {
  revision: number;
  gravity: boolean;
  objectCount: number;
  groups: Array<{ groupId: string; assetId: string; members: number }>;
  objects: Array<{ id: string; assetId: string; label?: string; color?: string; highlighted: boolean; position?: z.infer<typeof Vec3Schema>; size?: z.infer<typeof Vec3Schema>; yawDeg?: number }>;
  labels: Array<{ id: string; text: string }>;
  links?: Array<{ id: string; from: unknown; to: unknown; style: string }>;
  packets?: Array<{ id: string; path: string[] }>;
}

export function summarizeScene(scene: SceneSnapshot, maxObjects = 24): SceneSummary {
  const groups = new Map<string, { groupId: string; assetId: string; members: number }>();
  const loose: SceneSummary['objects'] = [];
  for (const object of scene.objects) {
    if (object.groupId) {
      const key = `${object.groupId}:${object.assetId}`;
      const entry = groups.get(key) ?? { groupId: object.groupId, assetId: object.library?.key ?? (object.model ? 'built-model' : object.assetId), members: 0 };
      entry.members += 1;
      groups.set(key, entry);
    }
    if (loose.length < maxObjects) {
      loose.push({
        id: object.id,
        assetId: object.library?.key ?? (object.model ? 'built-model' : object.assetId),
        highlighted: object.highlighted,
        position: Object.fromEntries(Object.entries(object.position).map(([k,v]) => [k, Math.round(v*100)/100])) as z.infer<typeof Vec3Schema>,
        size: object.bounds ? { x: Math.round((object.bounds.max.x-object.bounds.min.x)*100)/100, y: Math.round((object.bounds.max.y-object.bounds.min.y)*100)/100, z: Math.round((object.bounds.max.z-object.bounds.min.z)*100)/100 } : { x: Math.round(SCENE_ASSET_DIMENSIONS[object.assetId].x*object.scale*100)/100, y: Math.round(SCENE_ASSET_DIMENSIONS[object.assetId].y*object.scale*100)/100, z: Math.round(SCENE_ASSET_DIMENSIONS[object.assetId].z*object.scale*100)/100 },
        yawDeg: Math.round((object.rotationDeg?.y ?? object.rotationY * 180 / Math.PI)*100)/100,
        ...(object.label ? { label: object.label } : {}),
        ...(object.color ? { color: object.color } : {}),
      });
    }
  }
  return {
    revision: scene.revision,
    gravity: scene.environment.gravity,
    objectCount: scene.objects.length,
    groups: [...groups.values()],
    objects: loose,
    ...(scene.links ? { links: scene.links.map(({id,from,to,style})=>({id,from,to,style})) } : {}),
    ...(scene.packets ? { packets: scene.packets.map(({id,path})=>({id,path})) } : {}),
    labels: scene.labels.map(({ id, text }) => ({ id, text })),
  };
}
