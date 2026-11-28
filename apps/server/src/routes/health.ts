import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../config/env';

export async function healthRoutes(app: FastifyInstance, options: { config: ServerConfig }) {
  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'memory-palace-server',
    time: new Date().toISOString(),
    gptLive: {
      configured: Boolean(options.config.OPENAI_API_KEY),
      model: options.config.GPT_LIVE_MODEL,
      delegateModel: options.config.GPT_LIVE_DELEGATE_MODEL,
    },
  }));
}
