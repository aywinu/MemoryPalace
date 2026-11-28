import type { FastifyInstance } from 'fastify';
import { RepositoryError, WorldStateSchema, type PalaceRepository } from '@memory-palace/shared';

/**
 * Demo persistence API (in-memory). Not used by the web app yet — it
 * persists to localStorage. Ready for Zihao to switch to when needed.
 */
export async function worldRoutes(app: FastifyInstance, options: { repository: PalaceRepository }) {
  const { repository } = options;

  app.get('/api/world', async () => repository.loadWorld());

  app.put('/api/world', { bodyLimit: 2 * 1024 * 1024 }, async (request, reply) => {
    const parsed = WorldStateSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_world', message: parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    await repository.saveWorld(parsed.data);
    return reply.code(204).send();
  });

  app.get<{ Params: { palaceId: string } }>('/api/palaces/:palaceId/rooms', async (request, reply) => {
    try {
      return await repository.listRooms(request.params.palaceId);
    } catch (error) {
      if (error instanceof RepositoryError && error.code === 'NOT_FOUND') return reply.code(404).send({ error: 'not_found', message: error.message });
      throw error;
    }
  });

  app.post('/api/world/reset', async () => repository.reset());
}
