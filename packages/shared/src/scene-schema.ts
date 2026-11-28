import { z } from 'zod';
import { HexColorSchema, IdSchema, SchemaVersionSchema, Vec3Schema, type ContractError } from './types';

/* ──────────────────────────────────────────────────────────────────────────
 * Scene vocabulary. The voice agent may ONLY use these ids — it never writes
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

/* ── Scene state (what is currently in a room) ─────────────────────────── */

export const SceneObjectSchema = z.object({
  id: IdSchema,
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
  targetId: IdSchema.optional(),
  position: Vec3Schema.optional(),
});
export type SceneLabel = z.infer<typeof SceneLabelSchema>;

export const SceneEnvironmentSchema = z.object({
  gravity: z.boolean().default(true),
});

export const SceneSnapshotSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  objects: z.array(SceneObjectSchema).max(300),
  labels: z.array(SceneLabelSchema).max(40),
  cameraTarget: Vec3Schema.optional(),
  environment: SceneEnvironmentSchema,
  /** Monotonic counter, incremented by every applied command. */
  revision: z.number().int().min(0),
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
  targetId: IdSchema.optional(),
  position: Vec3Schema.optional(),
};

export const SceneCommandParameterSchemas = {
  RESET_SCENE: z.object({
    keepEnvironment: z.boolean().default(false),
  }),
  SPAWN_OBJECT: z.object({
    objectId: IdSchema,
    assetId: AssetIdSchema,
    position: Vec3Schema,
    scale: z.number().positive().max(20).optional(),
    color: HexColorSchema.optional(),
    label: z.string().max(80).optional(),
    animation: AnimationIdSchema.optional(),
  }),
  REMOVE_OBJECT: z.object({
    /** An object id or a group id (removes every member of the group). */
    targetId: IdSchema,
  }),
  MOVE_OBJECT: z.object({
    targetId: IdSchema,
    to: Vec3Schema,
    durationMs: z.number().int().min(0).max(10000).default(800),
  }),
  TRANSFORM_OBJECT: z.object({
    targetId: IdSchema,
    scale: z.number().positive().max(20).optional(),
    rotationY: z.number().finite().optional(),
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
    targetId: IdSchema,
    animation: AnimationIdSchema,
    loop: z.boolean().default(false),
  }),
  HIGHLIGHT_OBJECT: z.object({
    targetId: IdSchema,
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
]);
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
}

/** Compact, token-cheap description of a scene for the voice agent. */
export interface SceneSummary {
  revision: number;
  gravity: boolean;
  objectCount: number;
  groups: Array<{ groupId: string; assetId: string; members: number }>;
  objects: Array<{ id: string; assetId: string; label?: string; color?: string; highlighted: boolean }>;
  labels: Array<{ id: string; text: string }>;
}

export function summarizeScene(scene: SceneSnapshot, maxObjects = 24): SceneSummary {
  const groups = new Map<string, { groupId: string; assetId: string; members: number }>();
  const loose: SceneSummary['objects'] = [];
  for (const object of scene.objects) {
    if (object.groupId) {
      const key = `${object.groupId}:${object.assetId}`;
      const entry = groups.get(key) ?? { groupId: object.groupId, assetId: object.assetId, members: 0 };
      entry.members += 1;
      groups.set(key, entry);
    } else if (loose.length < maxObjects) {
      loose.push({
        id: object.id,
        assetId: object.assetId,
        highlighted: object.highlighted,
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
    labels: scene.labels.map(({ id, text }) => ({ id, text })),
  };
}
