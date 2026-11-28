import { z } from 'zod';
import {
  NavigationCommandParameterSchemas,
  CameraParametersSchema,
  SearchModelsSchema,
  SceneCommandMetaShape,
  SceneCommandParameterSchemas,
  type NavigationAction,
  type SceneAction,
} from '@memory-palace/shared';

/**
 * The function tools GPT-Live's backend (Responses delegation) can call.
 * Single source of truth: parameters are derived from the shared Zod schemas,
 * so a contract change automatically changes what the model sees.
 *
 * Three kinds, kept deliberately separate:
 *  - navigation: where the user is / what they own   → app state (Zihao)
 *  - scene:      what is drawn in the current room   → scene engine (Samuel)
 *  - query:      read-only context for the agent
 */

export type ToolKind = 'navigation' | 'scene' | 'query';

export interface ToolDefinition {
  name: string;
  kind: ToolKind;
  description: string;
  /** Schema of the tool's arguments (what the model sends). */
  argsSchema: z.ZodObject;
  action?: NavigationAction | SceneAction;
}

const sceneMetaArgs = z.object({
  sequenceId: SceneCommandMetaShape.sequenceId.describe('Same id for every step of one explanation, so it can be cancelled or replaced together.'),
  delayMs: SceneCommandMetaShape.delayMs.describe('Schedule this step N ms from now to reveal visuals while you talk (0-15000).'),
  replace: SceneCommandMetaShape.replace.describe("Before running: 'pending' cancels all queued steps, 'sequence' cancels queued steps of this sequenceId."),
});

function navigationTool(name: string, action: NavigationAction, description: string): ToolDefinition {
  return { name, kind: 'navigation', action, description, argsSchema: NavigationCommandParameterSchemas[action] };
}

function sceneTool(name: string, action: SceneAction, description: string): ToolDefinition {
  return {
    name,
    kind: 'scene',
    action,
    description,
    argsSchema: SceneCommandParameterSchemas[action].extend(sceneMetaArgs.shape),
  };
}

export const TOOL_DEFINITIONS: readonly ToolDefinition[] = [
  // ── Navigation & world management ────────────────────────────────────
  navigationTool('customize_palace', 'CUSTOMIZE_PALACE', 'Change island style, team, landmark or size; target id/name, default current. Follow with camera look-at.'),
  navigationTool('delete_palace', 'DELETE_PALACE', 'Delete palace and rooms. First confirm=false; read CONFIRMATION_REQUIRED aloud. Wait for learner consent before confirm=true on the same target.'),
  navigationTool('delete_room', 'DELETE_ROOM', 'Delete a room. First confirm=false; read confirmation and wait for learner consent before confirm=true.'),
  navigationTool('move_palace', 'MOVE_PALACE', 'Rearrange island: direction OR toSlot (0–63, swaps occupied slot).'),
  navigationTool('decorate_world', 'DECORATE_WORLD', 'Place models on an island (default current). Search library first; items use modelKey OR assetId, count, placement and optional behavior. Maximum 40 total.'),
  navigationTool('set_time_of_day', 'SET_TIME_OF_DAY', 'Persist world atmosphere: dawn, day, golden, dusk or night.'),
  { name: 'camera', kind: 'query', description: 'Control camera in any view: orbit, zoom, top-down, close-up, wide, reset, look-at id/name, or tour all islands. durationMs per shot. Does not change lesson objects.', argsSchema: CameraParametersSchema },
  navigationTool('list_palaces', 'LIST_PALACES', 'List palaces and rooms.'),
  navigationTool('create_palace', 'CREATE_PALACE', 'Create a named island/palace, with optional appearance (islandStyle, team, landmark, size); enters by default. Use camera look-at to reveal it.'),
  navigationTool('select_palace', 'SELECT_PALACE', 'Enter palace by id or spoken name.'),
  navigationTool('rename_palace', 'RENAME_PALACE', 'Rename palace; default current.'),
  navigationTool('list_rooms', 'LIST_ROOMS', 'List rooms; default current palace.'),
  navigationTool('create_room', 'CREATE_ROOM', 'Create room; captureCurrentScene saves current visuals. Default: current palace.'),
  navigationTool('select_room', 'SELECT_ROOM', 'Enter room by id or spoken title.'),
  navigationTool('rename_room', 'RENAME_ROOM', 'Rename room; default current.'),
  navigationTool('set_room_status', 'SET_ROOM_STATUS', 'Set room progress; completion unlocks decorations.'),
  navigationTool('save_room_progress', 'SAVE_ROOM_PROGRESS', 'Save summary, concepts and (by default) visuals to a room.'),
  navigationTool('navigate_back', 'NAVIGATE_BACK', 'Go up: room → palace → world.'),
  navigationTool('navigate_to_world', 'NAVIGATE_TO_WORLD', 'Return to world.'),
  navigationTool('get_current_location', 'GET_CURRENT_LOCATION', 'Where the learner is now.'),
  navigationTool('find_knowledge', 'FIND_KNOWLEDGE', 'Find rooms by topic; returns matches without navigating.'),

  // ── Scene (educational visualization) ────────────────────────────────
  sceneTool('arrow', 'ARROW', 'Directional arrow from/to {targetId} or {position}. Engine attaches to bounds; head ALWAYS at to. Never compute arrow rotations. Optional curved bend, label, grow/pulse/flow.'),
  sceneTool('connect', 'CONNECT', 'Persistent edge between endpoints {targetId} or {position}; follows moving objects/parts and physics. cable/line/dashed/arrow/double-arrow/beam, optional sag and label. Remove by linkId.'),
  sceneTool('build_diagram', 'BUILD_DIAGRAM', 'For anything with nodes and links, use this. Up to 30 nodes, 60 edges; automatic star/ring/tree/grid/line/layered/force layout. Nodes use modelKey OR assetId OR shape. Address nodes as diagramId/nodeId; first node is star hub. No coordinates or rotations needed.'),
  sceneTool('send_packet', 'SEND_PACKET', 'Animate numbered items along an existing connected path of object/node ids. count≤20, speed m/s, intervalMs. reliable=true returns ACKs and retries dropped items after timeout; false loses them. dropRate 0–1, deterministic seed.'),
  sceneTool('reset_scene', 'RESET_SCENE', 'Clear room visuals.'),
  sceneTool('spawn_object', 'SPAWN_OBJECT', 'Spawn catalogue asset. The legacy arrow asset is decorative; use arrow/connect endpoints for directional or relational visuals.'),
  sceneTool('remove_object', 'REMOVE_OBJECT', 'Remove object/group/part.'),
  sceneTool('move_object', 'MOVE_OBJECT', 'Move object/group; placement wins, position offsets it. +z front, metres. float preserves height.'),
  sceneTool('transform_object', 'TRANSFORM_OBJECT', 'Set object/group scale, rotation, color, label.'),
  sceneTool(
    'create_group',
    'CREATE_GROUP',
    'Counting: groupCount containers with itemsPerGroup items. 0 shows containers only. Reusing groupId replaces group. IDs: <groupId>-item-<g>-<i>, <groupId>-container-<g>.',
  ),
  sceneTool('play_animation', 'PLAY_ANIMATION', 'Animate an object or group: bounce, spin, pulse, fall (respects gravity), float, shake.'),
  sceneTool('highlight_object', 'HIGHLIGHT_OBJECT', 'Highlight object/group/part; enabled=false clears.'),
  sceneTool('show_label', 'SHOW_LABEL', 'Label targetId or position.'),
  sceneTool('hide_label', 'HIDE_LABEL', 'Remove a label.'),
  sceneTool('set_camera_target', 'SET_CAMERA_TARGET', 'Aim at object/group/part or position.'),
  sceneTool('set_environment', 'SET_ENVIRONMENT', 'Toggle gravity; updates physical bodies too.'),

  sceneTool('build_model', 'BUILD_MODEL', 'Build parts/repeats/generators. Metres: +x right,+y up,+z front/camera; floor x±4,z±3. rotationDeg=intrinsic XYZ degrees. Origin bottom-centre. placement wins; position offsets it. Floor/clamp/separate automatically. Max80 input/400 expanded/1500 scene parts. E.g. {modelId:"spiral",generator:{kind:"helix",turns:2,height:2,radius:0.5,rungs:16,double:true},build:{mode:"sequential"}}.'),
  sceneTool('add_parts', 'ADD_PARTS', 'Append local parts; sequential stagger=60ms. Box dims; sphere diameter x; cylinder height y/diameter x,z; torus diameter x/thickness y; text height y; tube points+radius. E.g. {modelId:"assembly",parts:[{id:"core",shape:"sphere",size:{x:0.4,y:0.4,z:0.4},position:{x:0,y:0.5,z:0}}]}.'),
  sceneTool('remove_parts', 'REMOVE_PARTS', 'Remove parts: {modelId:"assembly",partIds:["core"]}. Other tools address individual parts as modelId/partId.'),
  sceneTool('plot_function', 'PLOT_FUNCTION', 'Safe graphs, no expressions; formulas in tutor instructions. samples≤200; size metres. E.g. {plotId:"growth",fn:"exponential",coefficients:{b:2},domain:{min:0,max:5},placement:{slot:"center"},animateDraw:true}.'),
  sceneTool('spawn_model', 'SPAWN_MODEL', 'Spawn search_models result, height metres, rotationDeg degrees. Placement slots or relativeTo/side/gap. count≤20 for repeated models. animation=clip or semantic alias.'),
  sceneTool('set_behavior', 'SET_BEHAVIOR', 'Continuous motion: speed m/s, period seconds, lengths metres. E.g. {targetId:"satellite",behavior:{kind:"orbit",targetId:"center",radius:2,period:12}}.'),
  sceneTool('animate', 'ANIMATE', 'Tween object/model/part. ≤24 increasing frames; t seconds≤30, rotationDeg XYZ degrees. E.g. {targetId:"model",keyframes:[{t:0,scale:1},{t:0.4,scale:1.15}],loop:"pingpong"}.'),
  sceneTool('set_physics', 'SET_PHYSICS', 'Physics gravity m/s², timeScale 0.1–2. E.g. {enabled:true,gravity:{x:0,y:-1.62,z:0}}. Spawn physics.body dynamic/fixed/kinematic; authored motion uses kinematic.'),
  sceneTool('apply_impulse', 'APPLY_IMPULSE', 'Dynamic impulse N·s, optional torque. E.g. {targetId:"ball",impulse:{x:1,y:3,z:0}}.'),
  sceneTool('launch', 'LAUNCH', 'Reset/launch dynamic body, speed m/s, degrees elevation/heading (0=+z,90=+x). E.g. {targetId:"ball",speed:6,angleDeg:45,trail:true}.'),
  sceneTool('add_constraint', 'ADD_CONSTRAINT', 'Join physics a,b; local anchors/length metres. E.g. {kind:"rope",a:"pivot",b:"bob",length:2}.'),

  // ── Query ────────────────────────────────────────────────────────────
  { name: 'search_models', kind: 'query', description: 'Search local CC0 models (English/Spanish); keys, animation aliases, raw size. Search before inventing missing models.', argsSchema: SearchModelsSchema },
  { name: 'describe_scene', kind: 'query', description: 'Visible ids, groups, labels, positions, AABB sizes, yaw degrees.', argsSchema: z.object({}) },
];

export const TOOLS_BY_NAME: ReadonlyMap<string, ToolDefinition> = new Map(TOOL_DEFINITIONS.map((tool) => [tool.name, tool]));

/** JSON Schema for one tool's arguments, as accepted by function tools. */
export function toolParametersJsonSchema(tool: ToolDefinition): Record<string, unknown> {
  const schema = z.toJSONSchema(tool.argsSchema, { io: 'input', unrepresentable: 'any', reused: 'ref' }) as Record<string, unknown>;
  delete schema.$schema;
  return compactToolSchema(schema);

}

/** The wire schema teaches shapes/enums; shared Zod remains the authority for all limits.
 * Strip repetitive validation annotations, map disjoint oneOf to supported anyOf,
 * and homogeneous tuple prefixItems to items. Never accept arbitrary expressions. */
function compactToolSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const omit = new Set(['description', 'default', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength', 'pattern', 'minItems', 'maxItems']);
  function walk(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(walk);
    if (!value || typeof value !== 'object') return value;
    const source = value as Record<string, unknown>, out: Record<string, unknown> = {};
    for (const [key,v] of Object.entries(source)) {
      if (omit.has(key)) continue;
      if (key === 'prefixItems') { out.items = walk((v as unknown[])[0]); continue; }
      if (key === 'items' && source.prefixItems) continue;
      if (key === 'const') { out.enum = [v]; continue; }
      if (key === 'type' && (source.enum || source.const !== undefined)) continue;
      out[key === 'oneOf' ? 'anyOf' : key] = walk(v);
    }
    return out;
  }
  const clean = walk(schema) as Record<string, unknown>;
  const defs = (clean.$defs ?? {}) as Record<string, unknown>;
  delete clean.$defs;
  // Inline scalars and single-use definitions: a reference costs more than {type:number}.
  function resolve(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(resolve);
    if (!value || typeof value !== 'object') return value;
    const source = value as Record<string, unknown>;
    if (typeof source.$ref === 'string') return resolve(defs[source.$ref.split('/').at(-1)!]);
    return Object.fromEntries(Object.entries(source).map(([k,v]) => [k,resolve(v)]));
  }
  const expanded = resolve(clean) as Record<string, unknown>;
  // Function tools need the vocabulary, not seven copies of shared generator fields.
  // The discriminator-specific required fields are still checked by shared Zod.
  const fold = (value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    const node=value as Record<string, unknown>;
    const variants=node.anyOf as Array<{properties?:Record<string,unknown>;required?:string[]}>|undefined;
    if (variants?.length && variants.every(v => v.properties?.kind)) {
      const properties:Record<string,unknown>={}; const kinds:unknown[]=[];
      for (const variant of variants) { Object.assign(properties,variant.properties); kinds.push(...((variant.properties!.kind as {enum:unknown[]}).enum)); }
      properties.kind={enum:kinds};delete node.anyOf;Object.assign(node,{type:'object',properties,required:['kind']});
    }
    Object.values(node).forEach(fold);
  };
  fold(expanded);
  const frequency = new Map<string, number>();
  function count(value: unknown): void {
    if (!value || typeof value !== 'object') return;
    if (!Array.isArray(value) && ('type' in value || 'anyOf' in value || 'enum' in value)) { const key=JSON.stringify(value); if (key.length>80) frequency.set(key,(frequency.get(key)??0)+1); }
    Object.values(value).forEach(count);
  }
  count(expanded);
  const compactDefs: Record<string, unknown> = {}, names=new Map<string,string>();
  function share(value: unknown, root=false): unknown {
    if (Array.isArray(value)) return value.map(v=>share(v));
    if (!value || typeof value !== 'object') return value;
    const key=JSON.stringify(value);
    if (!root && (frequency.get(key)??0)>1) {
      let name=names.get(key);
      if (!name) { name=String.fromCharCode(65+names.size); names.set(key,name); compactDefs[name]=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,share(v)])); }
      return {$ref:`#/$defs/${name}`};
    }
    return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,share(v)]));
  }
  const output=share(expanded,true) as Record<string,unknown>;
  if(Object.keys(compactDefs).length)output.$defs=compactDefs;
  return output;
}

/**
 * Tools in the Responses function-tool format, for
 * POST /v1/live/sessions → session.delegation.responses.tools.
 */
export function buildResponsesFunctionTools(): Array<{ type: 'function'; name: string; description: string; parameters: Record<string, unknown>; strict: false }> {
  return TOOL_DEFINITIONS.map((tool) => ({
    type: 'function' as const,
    name: tool.name,
    description: tool.description,
    parameters: toolParametersJsonSchema(tool),
    strict: false as const,
  }));
}
