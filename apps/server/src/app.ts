import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import type { PalaceRepository } from '@memory-palace/shared';
import type { ServerConfig } from './config/env';
import { InMemoryPalaceRepository } from './repositories/in-memory-palace-repository';
import { healthRoutes } from './routes/health';
import { liveRoutes } from './routes/live';
import { worldRoutes } from './routes/world';
import { documentRoutes } from './routes/documents';
import { arRoutes } from './experimental/ar/routes';
import { loadArConfig } from './experimental/ar/config';

export interface BuildServerOptions {
  config: ServerConfig;
  repository?: PalaceRepository;
  fetchImpl?: typeof fetch;
  logger?: boolean;
}

/** Builds the app without listening — used by index.ts and by tests (app.inject). */
export async function buildServer(options: BuildServerOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });
  await app.register(cors, { origin: options.config.ALLOWED_ORIGINS });
  await app.register(healthRoutes, { config: options.config });
  await app.register(liveRoutes, { config: options.config, ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}) });
  await app.register(worldRoutes, { repository: options.repository ?? new InMemoryPalaceRepository() });
  await app.register(documentRoutes);
  // EXPERIMENTAL: Live AR Classroom (isolated under ./experimental/ar)
  await app.register(arRoutes, { config: loadArConfig(), ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}) });
  return app;
}
