import { z } from 'zod';
import { IdSchema, IsoDateSchema } from './types';
import { SceneSnapshotSchema } from './scene-schema';

export const RoomStatusSchema = z.enum(['new', 'in_progress', 'completed']);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

/** A learning room: one concept (or a tight group of concepts) inside a palace. */
export const RoomStateSchema = z.object({
  id: IdSchema,
  palaceId: IdSchema,
  title: z.string().min(1).max(60),
  topic: z.string().min(1).max(120),
  /** What the learner saved about this concept (written by the tutor or user). */
  summary: z.string().max(2000).default(''),
  keyConcepts: z.array(z.string().max(60)).max(12).default([]),
  status: RoomStatusSchema.default('new'),
  /** The saved visualization; restored when the room is entered. */
  scene: SceneSnapshotSchema,
  /** Educational metadata used by the tutor prompt. */
  education: z
    .object({
      subject: z.string().max(80).optional(),
      ageBand: z.enum(['6-9', '10-13', '14-17', 'adult']).optional(),
      /** The real concept vs. the metaphor used to show it (avoids misleading explanations). */
      metaphorNote: z.string().max(240).optional(),
    })
    .default({}),
  createdAt: IsoDateSchema,
  updatedAt: IsoDateSchema,
});
export type RoomState = z.infer<typeof RoomStateSchema>;
export type RoomStateInput = z.input<typeof RoomStateSchema>;
