import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ServerConfig } from '../config/env';
import { createLiveSession } from '../services/live-session-service';
import { FixedWindowRateLimiter } from '../services/rate-limiter';

const SessionRequestSchema = z.object({
  sdp: z.string().min(10).max(60_000),
  context: z.string().max(4000).optional(),
});

/**
 * POST /api/live/session  { sdp, context? }  →  201 { sessionId, sdp }
 * The browser sends its WebRTC offer; the server (holding OPENAI_API_KEY)
 * creates the GPT-Live session and returns the answer. No key reaches the browser.
 *
 * Session creation is rate limited per client IP and globally (429 + Retry-After).
 * TODO(before public deploy): add app authentication — rate limiting bounds spend but
 * anyone who can reach this route can still use the quota. Origin checking is NOT auth.
 */
export async function liveRoutes(app: FastifyInstance, options: { config: ServerConfig; fetchImpl?: typeof fetch; now?: () => number }) {
  const perClient = options.config.LIVE_SESSION_LIMIT_PER_CLIENT;
  const limiter =
    perClient === undefined
      ? null
      : new FixedWindowRateLimiter({
          perClient,
          global: options.config.LIVE_SESSION_LIMIT_GLOBAL,
          windowMs: options.config.LIVE_SESSION_LIMIT_WINDOW_MS,
          ...(options.now ? { now: options.now } : {}),
        });

  app.post('/api/live/session', { bodyLimit: 64 * 1024 }, async (request, reply) => {
    const origin = request.headers.origin;
    if (origin && !options.config.ALLOWED_ORIGINS.includes(origin)) {
      return reply.code(403).send({ error: 'origin_not_allowed', message: `Origin ${origin} is not in ALLOWED_ORIGINS` });
    }
    const parsed = SessionRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues.map((issue) => issue.message).join('; ') });
    }
    // Only real (keyed) attempts count; a missing-key 503 must not use up quota.
    const decision = limiter && options.config.OPENAI_API_KEY ? limiter.take(request.ip) : { allowed: true as const };
    if (!decision.allowed) {
      request.log.warn({ scope: decision.scope }, 'GPT-Live session rate limited');
      return reply
        .code(429)
        .header('Retry-After', String(decision.retryAfterSeconds))
        .send({ error: 'rate_limited', message: `Too many voice sessions started. Try again in ${decision.retryAfterSeconds} s.` });
    }
    const result = await createLiveSession(options.config, parsed.data, options.fetchImpl);
    if (!result.ok) {
      request.log.warn({ error: result.error }, 'GPT-Live session creation failed');
      return reply.code(result.status).send({ error: result.error, message: result.message });
    }
    return reply.code(201).send({ sessionId: result.sessionId, sdp: result.sdp });
  });
}
