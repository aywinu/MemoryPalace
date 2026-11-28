import { TimeOfDaySchema } from './world-building-schema';
import { z } from 'zod';
import { IsoDateSchema, SchemaVersionSchema } from './types';
import { PalaceStateSchema } from './palace-schema';

/** The user's whole knowledge universe. One demo user for the hackathon. */
export const WorldStateSchema = z.object({
  schemaVersion: SchemaVersionSchema,
  timeOfDay: TimeOfDaySchema.optional(),
  ownerId: z.string().min(1).max(80),
  palaces: z.array(PalaceStateSchema).max(64),
  updatedAt: IsoDateSchema,
});
export type WorldState = z.infer<typeof WorldStateSchema>;

/** Token-cheap view of the world for the voice agent's context. */
export interface WorldOverview {
  palaces: Array<{
    id: string;
    name: string;
    subject: string;
    rooms: Array<{ id: string; title: string; status: string }>;
  }>;
}

export function summarizeWorld(world: WorldState): WorldOverview {
  return {
    palaces: world.palaces.map((palace) => ({
      id: palace.id,
      name: palace.name,
      subject: palace.subject,
      rooms: palace.rooms.map((room) => ({ id: room.id, title: room.title, status: room.status })),
    })),
  };
}
