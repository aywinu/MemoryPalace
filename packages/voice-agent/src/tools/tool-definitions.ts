import { z } from 'zod';
import {
  NavigationCommandParameterSchemas,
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
  navigationTool('list_palaces', 'LIST_PALACES', 'List the learner\'s Memory Palaces and their rooms.'),
  navigationTool('create_palace', 'CREATE_PALACE', 'Create a new Memory Palace (a new island + building) for a subject. Enters it by default.'),
  navigationTool('select_palace', 'SELECT_PALACE', 'Fly the camera to a palace. target = palace id or spoken name ("maths", "physics").'),
  navigationTool('rename_palace', 'RENAME_PALACE', 'Rename a palace (current palace if target omitted).'),
  navigationTool('list_rooms', 'LIST_ROOMS', 'List rooms of a palace (current palace if omitted).'),
  navigationTool('create_room', 'CREATE_ROOM', 'Create a learning room in a palace (current palace if omitted). Set captureCurrentScene=true for "save this as a new room". New rooms make the palace building grow.'),
  navigationTool('select_room', 'SELECT_ROOM', 'Enter a learning room. target = room id or spoken title ("multiplication", "the gravity room").'),
  navigationTool('rename_room', 'RENAME_ROOM', 'Rename a room (current room if target omitted).'),
  navigationTool('set_room_status', 'SET_ROOM_STATUS', 'Mark a room new / in_progress / completed. Completing rooms unlocks palace decorations.'),
  navigationTool('save_room_progress', 'SAVE_ROOM_PROGRESS', 'Save a short summary + key concepts (and by default the current visualization) into a room.'),
  navigationTool('navigate_back', 'NAVIGATE_BACK', 'Go one level up: room → palace → world.'),
  navigationTool('navigate_to_world', 'NAVIGATE_TO_WORLD', 'Return to the world view showing every palace.'),
  navigationTool('get_current_location', 'GET_CURRENT_LOCATION', 'Where the learner is now.'),
  navigationTool('find_knowledge', 'FIND_KNOWLEDGE', 'Search every palace and room for a topic ("where did we learn exponential growth?"). Returns matches; does not navigate.'),

  // ── Scene (educational visualization) ────────────────────────────────
  sceneTool('reset_scene', 'RESET_SCENE', 'Clear the room\'s visualization.'),
  sceneTool('spawn_object', 'SPAWN_OBJECT', 'Add one object. objectId must be new, lowercase-kebab (e.g. "red-robot"); reuse it later to refer to the object.'),
  sceneTool('remove_object', 'REMOVE_OBJECT', 'Remove an object, or a whole group by its groupId.'),
  sceneTool('move_object', 'MOVE_OBJECT', 'Animate an object or group to a position. Room floor is y=0, x and z in -4..4.'),
  sceneTool('transform_object', 'TRANSFORM_OBJECT', 'Change scale / rotation / color / label of an object or group.'),
  sceneTool(
    'create_group',
    'CREATE_GROUP',
    'Counting primitive: groupCount containers each holding itemsPerGroup items (multiplication, division, sets). Re-using a groupId replaces that group. itemsPerGroup=0 shows only containers. Items get ids "<groupId>-item-<g>-<i>", containers "<groupId>-container-<g>".',
  ),
  sceneTool('play_animation', 'PLAY_ANIMATION', 'Animate an object or group: bounce, spin, pulse, fall (respects gravity), float, shake.'),
  sceneTool('highlight_object', 'HIGHLIGHT_OBJECT', 'Glow an object or group so you can say "look at…". enabled=false removes it.'),
  sceneTool('show_label', 'SHOW_LABEL', 'Floating text label (equations, names). Attach with targetId or place with position.'),
  sceneTool('hide_label', 'HIDE_LABEL', 'Remove a label.'),
  sceneTool('set_camera_target', 'SET_CAMERA_TARGET', 'Point the camera at an object/group or position.'),
  sceneTool('set_environment', 'SET_ENVIRONMENT', 'Physics toggles for demonstrations, e.g. gravity=false makes falling objects float.'),

  // ── Query ────────────────────────────────────────────────────────────
  { name: 'describe_scene', kind: 'query', description: 'Compact list of what is currently visible in the room (ids, groups, labels).', argsSchema: z.object({}) },
];

export const TOOLS_BY_NAME: ReadonlyMap<string, ToolDefinition> = new Map(TOOL_DEFINITIONS.map((tool) => [tool.name, tool]));

/** JSON Schema for one tool's arguments, as accepted by function tools. */
export function toolParametersJsonSchema(tool: ToolDefinition): Record<string, unknown> {
  const schema = z.toJSONSchema(tool.argsSchema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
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
