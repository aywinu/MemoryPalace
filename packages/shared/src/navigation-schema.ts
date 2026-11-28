import { PalaceAppearanceSchema, DecorationItemSchema, TimeOfDaySchema } from './world-building-schema';
import { z } from 'zod';
import { IdSchema, SchemaVersionSchema, type ContractError } from './types';
import { ThemeIdSchema } from './palace-schema';
import { RoomStatusSchema } from './room-schema';

/* ──────────────────────────────────────────────────────────────────────────
 * Navigation & world management. Kept separate from scene commands:
 * these change WHERE the user is and WHAT they own; scene commands change
 * what is drawn inside the current room.
 * Owner of execution: the app shell (apps/web/src/state).
 * ────────────────────────────────────────────────────────────────────────── */

export const LocationSchema = z.discriminatedUnion('view', [
  z.object({ view: z.literal('world') }),
  z.object({ view: z.literal('palace'), palaceId: IdSchema }),
  z.object({ view: z.literal('room'), palaceId: IdSchema, roomId: IdSchema }),
]);
export type Location = z.infer<typeof LocationSchema>;

export const NavigationCommandMetaShape = {
  version: SchemaVersionSchema,
  commandId: z.string().min(1).max(120),
};

/**
 * `target` / `palace` fields accept an id OR a spoken name ("maths", "the gravity room").
 * The app resolves them with resolveByName() and reports AMBIGUOUS / NOT_FOUND with candidates.
 */
export const NavigationCommandParameterSchemas = {
  LIST_PALACES: z.object({}),
  CREATE_PALACE: z.object({
    name: z.string().min(1).max(60),
    subject: z.string().min(1).max(80).optional(),
    theme: ThemeIdSchema.optional(),
    appearance: PalaceAppearanceSchema.optional(),
    enterPalace: z.boolean().default(true),
  }),
  CUSTOMIZE_PALACE: z.object({ target: z.string().min(1).max(80).optional(), appearance: PalaceAppearanceSchema }),
  DELETE_PALACE: z.object({ target: z.string().min(1).max(80), confirm: z.boolean() }),
  DELETE_ROOM: z.object({ target: z.string().min(1).max(80), confirm: z.boolean() }),
  MOVE_PALACE: z.object({ target: z.string().min(1).max(80), direction: z.enum(['left','right','closer','further','up','down']).optional(), toSlot: z.number().int().min(0).max(63).optional() }),
  DECORATE_WORLD: z.object({ target: z.string().min(1).max(80).optional(), items: z.array(DecorationItemSchema).min(1).max(40) }),
  SET_TIME_OF_DAY: z.object({ preset: TimeOfDaySchema }),
  SELECT_PALACE: z.object({
    target: z.string().min(1).max(80),
  }),
  RENAME_PALACE: z.object({
    target: z.string().min(1).max(80).optional(),
    newName: z.string().min(1).max(60),
  }),
  LIST_ROOMS: z.object({
    palace: z.string().min(1).max(80).optional(),
  }),
  CREATE_ROOM: z.object({
    title: z.string().min(1).max(60),
    topic: z.string().min(1).max(120).optional(),
    palace: z.string().min(1).max(80).optional(),
    summary: z.string().max(2000).optional(),
    keyConcepts: z.array(z.string().max(60)).max(12).optional(),
    /** "Save this as a new room": copy the visualization currently on screen. */
    captureCurrentScene: z.boolean().default(false),
    enterRoom: z.boolean().default(true),
  }),
  SELECT_ROOM: z.object({
    target: z.string().min(1).max(80),
    palace: z.string().min(1).max(80).optional(),
  }),
  RENAME_ROOM: z.object({
    target: z.string().min(1).max(80).optional(),
    newName: z.string().min(1).max(60),
  }),
  SET_ROOM_STATUS: z.object({
    target: z.string().min(1).max(80).optional(),
    status: RoomStatusSchema,
  }),
  SAVE_ROOM_PROGRESS: z.object({
    target: z.string().min(1).max(80).optional(),
    summary: z.string().max(2000).optional(),
    keyConcepts: z.array(z.string().max(60)).max(12).optional(),
    captureCurrentScene: z.boolean().default(true),
  }),
  NAVIGATE_BACK: z.object({}),
  NAVIGATE_TO_WORLD: z.object({}),
  GET_CURRENT_LOCATION: z.object({}),
  FIND_KNOWLEDGE: z.object({
    query: z.string().min(1).max(120),
  }),
} as const;

export type NavigationAction = keyof typeof NavigationCommandParameterSchemas;
export const NAVIGATION_ACTIONS = Object.keys(NavigationCommandParameterSchemas) as NavigationAction[];

function navigationCommand<A extends NavigationAction>(action: A) {
  return z.object({
    ...NavigationCommandMetaShape,
    action: z.literal(action),
    parameters: NavigationCommandParameterSchemas[action],
  });
}

export const NavigationCommandSchema = z.discriminatedUnion('action', [
  navigationCommand('CUSTOMIZE_PALACE'),
  navigationCommand('DELETE_PALACE'),
  navigationCommand('DELETE_ROOM'),
  navigationCommand('MOVE_PALACE'),
  navigationCommand('DECORATE_WORLD'),
  navigationCommand('SET_TIME_OF_DAY'),
  navigationCommand('LIST_PALACES'),
  navigationCommand('CREATE_PALACE'),
  navigationCommand('SELECT_PALACE'),
  navigationCommand('RENAME_PALACE'),
  navigationCommand('LIST_ROOMS'),
  navigationCommand('CREATE_ROOM'),
  navigationCommand('SELECT_ROOM'),
  navigationCommand('RENAME_ROOM'),
  navigationCommand('SET_ROOM_STATUS'),
  navigationCommand('SAVE_ROOM_PROGRESS'),
  navigationCommand('NAVIGATE_BACK'),
  navigationCommand('NAVIGATE_TO_WORLD'),
  navigationCommand('GET_CURRENT_LOCATION'),
  navigationCommand('FIND_KNOWLEDGE'),
]);
export type NavigationCommand = z.infer<typeof NavigationCommandSchema>;
export type NavigationCommandInput = z.input<typeof NavigationCommandSchema>;
export type NavigationCommandOf<A extends NavigationAction> = Extract<NavigationCommand, { action: A }>;

/** Human-readable location, e.g. "Mathematics Palace › Multiplication". */
export interface LocationDescription {
  location: Location;
  label: string;
  palaceName?: string;
  roomTitle?: string;
}

export interface NavigationResult {
  commandId: string;
  action: NavigationAction | 'UNKNOWN';
  ok: boolean;
  /** Where the user is after the command (always present, even on failure). */
  location: LocationDescription;
  /** Action-specific payload: lists, created ids, search hits… */
  data?: unknown;
  error?: ContractError;
}
