import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config/env';
import { createLiveSession } from '../services/live-session-service';

const SessionRequestSchema = z.object({
  sdp: z.string().min(10).max(60_000),
  context: z.string().max(4000).optional(),
});

/**
 * POST /api/live/session  { sdp, context? }  →  201 { sessionId, sdp }
 * The browser sends its WebRTC offer; the server (holding OPENAI_API_KEY)
 * creates the GPT-Live session and returns the answer. No key reaches the browser.
 *
 * TODO(before public deploy): add app authentication / rate limiting — anyone who can
 * reach this route can spend credits. Origin checking below is NOT authentication.
 */
export async function liveRoutes(app: FastifyInstance, options: { config: ServerConfig; fetchImpl?: typeof fetch }) {
  app.post('/api/live/session', { bodyLimit: 64 * 1024 }, async (request, reply) => {
    const origin = request.headers.origin;
    if (origin && !options.config.ALLOWED_ORIGINS.includes(origin)) {
      return reply.code(403).send({ error: 'origin_not_allowed', message: `Origin ${origin} is not in ALLOWED_ORIGINS` });
    }
    const parsed = SessionRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues.map((issue) => issue.message).join('; ') });
    }
    const result = await createLiveSession(options.config, parsed.data, options.fetchImpl);
    if (!result.ok) {
      request.log.warn({ error: result.error }, 'GPT-Live session creation failed');
      return reply.code(result.status).send({ error: result.error, message: result.message });
    }
    return reply.code(201).send({ sessionId: result.sessionId, sdp: result.sdp });
  });
}
