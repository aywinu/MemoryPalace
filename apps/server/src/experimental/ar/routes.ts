import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { ArConfig } from './config';
import { isLocalOrigin, lanAddresses } from './config';
import { describeImage, generatePatch, generateScene, streamScene } from './generation-service';
import { createArLiveSession } from './live-session';
import { spectateRoutes } from './spectate';

const ImageUrl = z.string().max(1_800_000).regex(/^data:image\/(jpeg|png|webp);base64,/);
const GenerateBody = z.object({
  mode: z.enum(['scene', 'patch']),
  request: z.string().min(1).max(3000),
  level: z.string().max(80).optional(),
  stateSummary: z.string().max(6000).optional(),
  nodesJson: z.string().max(40000).optional(),
  visionNote: z.string().max(2000).optional(),
  imageDataUrl: ImageUrl.optional(),
  requestId: z.string().max(64).optional(),
});
const VisionBody = z.object({ imageDataUrl: ImageUrl, question: z.string().max(500).optional(), context: z.string().max(1500).optional() });
const LiveBody = z.object({ sdp: z.string().min(10).max(60_000), context: z.string().max(4000).optional() });

/** Tiny fixed-window limiter: protects credits from accidental loops. */
function limiter(max: number, windowMs: number) {
  let start = Date.now(); let n = 0;
  return () => { const now = Date.now(); if (now - start > windowMs) { start = now; n = 0; } return ++n <= max; };
}

export async function arRoutes(app: FastifyInstance, options: { config: ArConfig; fetchImpl?: typeof fetch }) {
  const { config, fetchImpl } = options;
  await spectateRoutes(app);
  const genLimit = limiter(40, 60_000), liveLimit = limiter(12, 60_000), visionLimit = limiter(20, 60_000);

  const guard = (request: FastifyRequest, reply: FastifyReply, ok: () => boolean) => {
    if (!isLocalOrigin(request.headers.origin)) { void reply.code(403).send({ error: 'origin_not_allowed' }); return false; }
    if (!ok()) { void reply.code(429).send({ error: 'rate_limited', message: 'Too many requests; slow down.' }); return false; }
    return true;
  };
  const abortOnClose = (_request: FastifyRequest, reply: FastifyReply) => {
    const ac = new AbortController();
    // Abort upstream work only if the client disconnects before we replied.
    reply.raw.on('close', () => { if (!reply.raw.writableFinished) ac.abort(); });
    return ac;
  };

  app.get('/api/ar/info', async () => ({
    models: { live: config.liveModel, delegate: config.delegateModel, generation: config.generationModel, fast: config.fastModel, vision: config.visionModel },
    configured: !!config.apiKey,
    lan: lanAddresses(),
    phonePort: config.phonePort,
  }));

  app.post('/api/ar/generate', { bodyLimit: 2_500_000 }, async (request, reply) => {
    if (!guard(request, reply, genLimit)) return;
    const parsed = GenerateBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message });
    const b = parsed.data;
    const ac = abortOnClose(request, reply);
    const input = { request: b.request, ...(b.level ? { level: b.level } : {}), ...(b.stateSummary ? { stateSummary: b.stateSummary } : {}), ...(b.nodesJson ? { nodesJson: b.nodesJson } : {}), ...(b.visionNote ? { visionNote: b.visionNote } : {}), ...(b.imageDataUrl ? { imageDataUrl: b.imageDataUrl } : {}) };
    const result = b.mode === 'scene' ? await generateScene(config, input, ac.signal, fetchImpl) : await generatePatch(config, input, null, ac.signal, fetchImpl);
    if (!result.ok) { request.log.warn({ status: result.status, message: result.message }, 'AR generation failed'); return reply.code(result.status === 499 ? 499 : result.status).send({ error: 'generation_failed', message: result.message }); }
    request.log.info({ mode: b.mode, model: result.model, ms: result.ms, issues: result.issues.length }, 'AR generation done');
    return { ...result, requestId: b.requestId ?? null };
  });

  /** NDJSON stream: {"t":"head"} then {"t":"node"} per object as the model writes it, then {"t":"done"}. */
  app.post('/api/ar/generate-stream', { bodyLimit: 2_500_000 }, async (request, reply) => {
    if (!guard(request, reply, genLimit)) return;
    const parsed = GenerateBody.safeParse({ ...(request.body as object), mode: 'scene' });
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message });
    const b = parsed.data;
    const ac = abortOnClose(request, reply);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', 'Access-Control-Allow-Origin': request.headers.origin ?? '*' });
    const write = (e: unknown) => { if (!res.writableEnded) res.write(JSON.stringify(e) + '\n'); };
    const input = { request: b.request, ...(b.level ? { level: b.level } : {}), ...(b.stateSummary ? { stateSummary: b.stateSummary } : {}), ...(b.visionNote ? { visionNote: b.visionNote } : {}), ...(b.imageDataUrl ? { imageDataUrl: b.imageDataUrl } : {}) };
    await streamScene(config, input, write, ac.signal, fetchImpl);
    res.end();
  });

  app.post('/api/ar/vision', { bodyLimit: 2_500_000 }, async (request, reply) => {
    if (!guard(request, reply, visionLimit)) return;
    const parsed = VisionBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message });
    const ac = abortOnClose(request, reply);
    // The frame lives only in this request; nothing is persisted or logged.
    const r = await describeImage(config, parsed.data, ac.signal, fetchImpl);
    if (!r.ok) return reply.code(r.status).send({ error: 'vision_failed', message: r.message });
    return { description: r.text, model: config.visionModel, ms: r.ms };
  });

  app.post('/api/ar/live/session', { bodyLimit: 64 * 1024 }, async (request, reply) => {
    if (!guard(request, reply, liveLimit)) return;
    const parsed = LiveBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message });
    const r = await createArLiveSession(config, parsed.data.sdp, parsed.data.context, fetchImpl);
    if (!r.ok) { request.log.warn({ error: r.error, message: r.message }, 'AR Live session failed'); return reply.code(r.status).send({ error: r.error, message: r.message }); }
    return reply.code(201).send({ sessionId: r.sessionId, sdp: r.sdp });
  });
}
