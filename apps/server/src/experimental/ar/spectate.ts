import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isLocalOrigin } from './config';

/**
 * Live Spectator Mode signalling: a tiny in-memory mailbox per room so the iPhone (sender) and the laptop
 * (viewer) can swap ONE WebRTC offer/answer (non-trickle ICE). Media flows peer-to-peer on the LAN;
 * nothing touches OpenAI and nothing is persisted.
 */
interface Room { offerV: number; offerSdp: string | null; answerV: number; answerSdp: string | null; want: number; touched: number }
const ROOM_ID = /^[a-z0-9]{6,32}$/;
const MAX_ROOMS = 64, TTL_MS = 3 * 60 * 60 * 1000;
const Sdp = z.string().min(10).max(40_000);

export async function spectateRoutes(app: FastifyInstance) {
  const rooms = new Map<string, Room>();
  const room = (id: string): Room | null => {
    if (!ROOM_ID.test(id)) return null;
    const now = Date.now();
    for (const [k, r] of rooms) if (now - r.touched > TTL_MS) rooms.delete(k);
    let r = rooms.get(id);
    if (!r) {
      if (rooms.size >= MAX_ROOMS) rooms.delete(rooms.keys().next().value!);
      r = { offerV: 0, offerSdp: null, answerV: 0, answerSdp: null, want: 0, touched: now };
      rooms.set(id, r);
    }
    r.touched = now;
    return r;
  };
  const get = (req: { headers: { origin?: string | undefined }; params: unknown }, reply: { code: (n: number) => { send: (b: unknown) => void } }) => {
    if (!isLocalOrigin(req.headers.origin)) { reply.code(403).send({ error: 'origin_not_allowed' }); return null; }
    const r = room(String((req.params as { room?: string }).room ?? ''));
    if (!r) reply.code(400).send({ error: 'bad_room' });
    return r;
  };

  app.get('/api/ar/spectate/:room', async (req, reply) => {
    const r = get(req, reply); if (!r) return;
    return { offerV: r.offerV, offerSdp: r.offerSdp, answerV: r.answerV, answerSdp: r.answerSdp, want: r.want };
  });
  app.post('/api/ar/spectate/:room/offer', { bodyLimit: 64 * 1024 }, async (req, reply) => {
    const r = get(req, reply); if (!r) return;
    const p = z.object({ sdp: Sdp }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid_sdp' });
    r.offerV++; r.offerSdp = p.data.sdp; r.answerSdp = null;
    return { v: r.offerV };
  });
  app.post('/api/ar/spectate/:room/answer', { bodyLimit: 64 * 1024 }, async (req, reply) => {
    const r = get(req, reply); if (!r) return;
    const p = z.object({ sdp: Sdp, v: z.number().int() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'invalid_sdp' });
    if (p.data.v !== r.offerV) return reply.code(409).send({ error: 'stale_offer' });
    r.answerV = p.data.v; r.answerSdp = p.data.sdp;
    return { ok: true };
  });
  /** The viewer (re)opened: ask the phone for a fresh offer. */
  app.post('/api/ar/spectate/:room/want', async (req, reply) => {
    const r = get(req, reply); if (!r) return;
    r.want++;
    return { want: r.want };
  });
}
