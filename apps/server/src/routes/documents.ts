import type { FastifyInstance } from 'fastify';

/**
 * PDF ingestion — INTERFACE ONLY (P2). Returns 501 so nobody mistakes it for
 * a working feature. See docs/ANDRES.md §12 for the intended pipeline.
 */
export async function documentRoutes(app: FastifyInstance) {
  app.post('/api/documents', async (_request, reply) =>
    reply.code(501).send({
      error: 'not_implemented',
      message: 'PDF ingestion is planned (P2) but not implemented. See docs/ANDRES.md.',
    }),
  );
}
