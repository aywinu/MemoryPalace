import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { spectateRoutes } from './spectate';

describe('Live Spectator signalling', () => {
  it('swaps one offer/answer per room and rejects stale answers / bad rooms / foreign origins', async () => {
    const app = Fastify(); await app.register(spectateRoutes);
    const sdp = 'v=0\r\no=- 1 1 IN IP4 0.0.0.0\r\n';
    expect((await app.inject({ method: 'GET', url: '/api/ar/spectate/BAD!' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/ar/spectate/room123', headers: { origin: 'https://evil.example' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/ar/spectate/room123/want', payload: {} })).json()).toEqual({ want: 1 });
    const o = await app.inject({ method: 'POST', url: '/api/ar/spectate/room123/offer', payload: { sdp } });
    expect(o.json()).toEqual({ v: 1 });
    expect((await app.inject({ method: 'POST', url: '/api/ar/spectate/room123/answer', payload: { sdp, v: 0 } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/ar/spectate/room123/answer', payload: { sdp, v: 1 } })).statusCode).toBe(200);
    const st = (await app.inject({ method: 'GET', url: '/api/ar/spectate/room123' })).json();
    expect(st).toMatchObject({ offerV: 1, answerV: 1, answerSdp: sdp, want: 1 });
  });
});
