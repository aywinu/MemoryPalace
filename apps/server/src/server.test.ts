import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config/env';
import { buildServer } from './app';
import { InMemoryPalaceRepository } from './repositories/in-memory-palace-repository';
import { FixedWindowRateLimiter } from './services/rate-limiter';
import { createEmptyScene } from '@memory-palace/shared';

const baseEnv = { ALLOWED_ORIGINS: 'http://localhost:5173' };

describe('server', () => {
  it('GET /api/health reports GPT-Live configuration', async () => {
    const app = await buildServer({ config: loadConfig(baseEnv) });
    const response = await app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok', gptLive: { configured: false, model: 'gpt-live-1.1' } });
  });

  it('POST /api/live/session answers 503 without a key', async () => {
    const app = await buildServer({ config: loadConfig(baseEnv) });
    const response = await app.inject({ method: 'POST', url: '/api/live/session', payload: { sdp: 'v=0 fake offer' } });
    expect(response.statusCode).toBe(503);
    expect(response.json().error).toBe('gpt_live_not_configured');
  });

  it('POST /api/live/session forwards the SDP to /v1/live/sessions', async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ session: { id: 'live_123' }, transport: { type: 'webrtc', sdp: 'answer-sdp' } }), { status: 201 }),
    );
    const app = await buildServer({ config: loadConfig({ ...baseEnv, OPENAI_API_KEY: 'sk-test' }), fetchImpl: fetchImpl as unknown as typeof fetch });
    const response = await app.inject({
      method: 'POST',
      url: '/api/live/session',
      headers: { origin: 'http://localhost:5173' },
      payload: { sdp: 'v=0 fake offer', context: 'Learner is at: World.' },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ sessionId: 'live_123', sdp: 'answer-sdp' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/live/sessions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    const sent = JSON.parse(String(init.body));
    expect(sent.transport).toEqual({ type: 'webrtc', sdp: 'v=0 fake offer' });
    expect(sent.session.delegation.type).toBe('responses');
  });

  it('rejects disallowed origins and invalid bodies', async () => {
    const app = await buildServer({ config: loadConfig({ ...baseEnv, OPENAI_API_KEY: 'sk-test' }) });
    expect((await app.inject({ method: 'POST', url: '/api/live/session', headers: { origin: 'https://evil.example' }, payload: { sdp: 'v=0 fake offer' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/live/session', payload: { nope: true } })).statusCode).toBe(400);
  });

  it('documents endpoint is honestly not implemented', async () => {
    const app = await buildServer({ config: loadConfig(baseEnv) });
    expect((await app.inject({ method: 'POST', url: '/api/documents' })).statusCode).toBe(501);
  });
});

describe('in-memory repository', () => {
  it('creates rooms and saves scenes', async () => {
    const repo = new InMemoryPalaceRepository();
    const now = new Date().toISOString();
    await repo.createRoom({ id: 'room-test', palaceId: 'palace-physics', title: 'Test', topic: 'Test', summary: '', keyConcepts: [], status: 'new', scene: createEmptyScene(), education: {}, createdAt: now, updatedAt: now });
    expect((await repo.listRooms('palace-physics')).some((room) => room.id === 'room-test')).toBe(true);
    const saved = await repo.saveRoomScene('room-test', { ...createEmptyScene(), revision: 7 });
    expect(saved.scene.revision).toBe(7);
    await expect(repo.listRooms('palace-nope')).rejects.toThrow('not found');
  });
});

describe('live session rate limiting', () => {
  it('limits per client, then recovers after the window', () => {
    let now = 0;
    const limiter = new FixedWindowRateLimiter({ perClient: 2, global: 100, windowMs: 1000, now: () => now });
    expect(limiter.take('a').allowed).toBe(true);
    expect(limiter.take('a').allowed).toBe(true);
    expect(limiter.take('a')).toEqual({ allowed: false, scope: 'client', retryAfterSeconds: 1 });
    expect(limiter.take('b').allowed).toBe(true);
    now = 1000;
    expect(limiter.take('a').allowed).toBe(true);
  });

  it('applies a global cap across clients', () => {
    const limiter = new FixedWindowRateLimiter({ perClient: 10, global: 2, windowMs: 60_000, now: () => 0 });
    limiter.take('a');
    limiter.take('b');
    expect(limiter.take('c')).toMatchObject({ allowed: false, scope: 'global', retryAfterSeconds: 60 });
  });

  it('answers 429 with Retry-After and does not call upstream', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ session: { id: 'x' }, transport: { type: 'webrtc', sdp: 'a' } }), { status: 201 }));
    const app = await buildServer({
      config: loadConfig({ ...baseEnv, OPENAI_API_KEY: 'sk-test', LIVE_SESSION_LIMIT_PER_CLIENT: '1' }),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const send = () => app.inject({ method: 'POST', url: '/api/live/session', headers: { origin: 'http://localhost:5173' }, payload: { sdp: 'v=0 fake offer' } });
    expect((await send()).statusCode).toBe(201);
    const limited = await send();
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
    expect(limited.json().error).toBe('rate_limited');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('is off by default and never counts missing-key attempts', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ session: { id: 'x' }, transport: { type: 'webrtc', sdp: 'a' } }), { status: 201 }));
    const open = await buildServer({ config: loadConfig({ ...baseEnv, OPENAI_API_KEY: 'sk-test' }), fetchImpl: fetchImpl as unknown as typeof fetch });
    for (let i = 0; i < 15; i += 1) {
      const response = await open.inject({ method: 'POST', url: '/api/live/session', headers: { origin: 'http://localhost:5173' }, payload: { sdp: 'v=0 fake offer' } });
      expect(response.statusCode).toBe(201);
    }
    const keyless = await buildServer({ config: loadConfig({ ...baseEnv, LIVE_SESSION_LIMIT_PER_CLIENT: '1' }) });
    for (let i = 0; i < 3; i += 1) {
      expect((await keyless.inject({ method: 'POST', url: '/api/live/session', payload: { sdp: 'v=0 fake offer' } })).statusCode).toBe(503);
    }
  });
});
