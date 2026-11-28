import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { AR_TOOLS } from '@memory-palace/ar-engine';
import { loadArConfig, isLocalOrigin } from './config';
import { arRoutes } from './routes';
import { NodeStreamParser } from './node-stream';

const sse = (events: unknown[]) => new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
const sceneText = JSON.stringify({
  title: 'Test scene', summary: 's', parameters: [{ id: 'k', label: 'k', value: 1, min: 0, max: 3 }], lights: [],
  nodes: [{ id: 'a', kind: 'sphere', position: [0, 'k', 0] }, { id: 'b', kind: 'box', parent: 'a', label: { text: 'a } tricky { string' } }],
});
const mockUpstream = (text: string) => vi.fn(async () => sse([{ type: 'response.output_text.delta', delta: text.slice(0, 40) }, { type: 'response.output_text.delta', delta: text.slice(40) }, { type: 'response.completed', response: { usage: {} } }]));

async function app(env: Record<string, string | undefined>, fetchImpl?: typeof fetch) {
  const a = Fastify();
  await a.register(arRoutes, { config: loadArConfig(env), ...(fetchImpl ? { fetchImpl } : {}) });
  return a;
}

describe('AR server routes', () => {
  it('never exposes the API key and reports configured models', async () => {
    const a = await app({ OPENAI_API_KEY: 'sk-secret-123', AR_GENERATION_MODEL: 'gpt-6.2-astra' });
    const res = await a.inject({ method: 'GET', url: '/api/ar/info' });
    expect(res.body).not.toContain('sk-secret');
    expect(res.json()).toMatchObject({ configured: true, models: { live: 'gpt-live-1.1', generation: 'gpt-6.2-astra' } });
  });

  it('env vars select models', () => {
    const c = loadArConfig({ AR_LIVE_MODEL: 'l', AR_GENERATION_MODEL: 'g', AR_FAST_MODEL: 'f', AR_VISION_MODEL: 'v' });
    expect([c.liveModel, c.generationModel, c.fastModel, c.visionModel]).toEqual(['l', 'g', 'f', 'v']);
  });

  it('creates a GPT-Live session with AR tools via delegation, key only upstream', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ session: { id: 'live_1' }, transport: { type: 'webrtc', sdp: 'ans' } }), { status: 201 }));
    const a = await app({ OPENAI_API_KEY: 'sk-test' }, fetchImpl as unknown as typeof fetch);
    const res = await a.inject({ method: 'POST', url: '/api/ar/live/session', headers: { origin: 'http://localhost:5174' }, payload: { sdp: 'v=0 offer-offer', context: 'Scene is empty.' } });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({ sessionId: 'live_1', sdp: 'ans' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/live\/sessions$/);
    const body = JSON.parse(String(init.body));
    expect(body.session.model).toBe('gpt-live-1.1');
    expect(body.session.delegation.type).toBe('responses');
    expect(body.session.delegation.responses.tools.map((t: { name: string }) => t.name)).toContain('generate_visualization');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
  });

  it('503 without key, 403 for foreign origins, 400 for bad bodies', async () => {
    const a = await app({});
    expect((await a.inject({ method: 'POST', url: '/api/ar/live/session', payload: { sdp: 'v=0 offer-offer' } })).statusCode).toBe(503);
    expect((await a.inject({ method: 'POST', url: '/api/ar/live/session', headers: { origin: 'https://evil.example' }, payload: { sdp: 'v=0 offer-offer' } })).statusCode).toBe(403);
    expect((await a.inject({ method: 'POST', url: '/api/ar/generate', payload: { mode: 'scene' } })).statusCode).toBe(400);
    expect(isLocalOrigin('http://192.168.1.20:5175')).toBe(true);
    expect(isLocalOrigin('https://example.com')).toBe(false);
  });

  it('vision rejects non-image payloads', async () => {
    const a = await app({ OPENAI_API_KEY: 'sk-test' });
    const res = await a.inject({ method: 'POST', url: '/api/ar/vision', payload: { imageDataUrl: 'https://x/y.png' } });
    expect(res.statusCode).toBe(400);
  });

  it('vision sends the frame to the vision model and returns the text', async () => {
    const f = mockUpstream('A desk with a laptop.');
    const a = await app({ OPENAI_API_KEY: 'sk-test', AR_VISION_MODEL: 'vision-x' }, f as unknown as typeof fetch);
    const res = await a.inject({ method: 'POST', url: '/api/ar/vision', payload: { imageDataUrl: 'data:image/jpeg;base64,AAAA', question: 'what?' } });
    expect(res.json()).toMatchObject({ description: 'A desk with a laptop.', model: 'vision-x' });
    const sent = JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent.model).toBe('vision-x');
    expect(sent.store).toBe(false);
    expect(JSON.stringify(sent.input)).toContain('input_image');
  });

  it('generate (scene) validates model output and returns the scene', async () => {
    const a = await app({ OPENAI_API_KEY: 'sk-test' }, mockUpstream(sceneText) as unknown as typeof fetch);
    const res = await a.inject({ method: 'POST', url: '/api/ar/generate', payload: { mode: 'scene', request: 'anything' } });
    const j = res.json();
    expect(j.kind).toBe('scene');
    expect(j.scene.nodes).toHaveLength(2);
  });

  it('generate-stream emits head, then nodes, then done', async () => {
    const a = await app({ OPENAI_API_KEY: 'sk-test' }, mockUpstream(sceneText) as unknown as typeof fetch);
    const res = await a.inject({ method: 'POST', url: '/api/ar/generate-stream', payload: { request: 'anything' } });
    const lines = res.body.trim().split('\n').map((l) => JSON.parse(l));
    expect(lines.map((l) => l.t)).toEqual(['head', 'node', 'node', 'done']);
    expect(lines[0].head.title).toBe('Test scene');
    expect(lines[2].node.label.text).toBe('a } tricky { string');
  });

  it('rate-limits runaway generation loops', async () => {
    const a = await app({ OPENAI_API_KEY: 'sk-test' }, mockUpstream(sceneText) as unknown as typeof fetch);
    const codes: number[] = [];
    for (let i = 0; i < 45; i++) codes.push((await a.inject({ method: 'POST', url: '/api/ar/generate', payload: { mode: 'scene', request: 'x' } })).statusCode);
    expect(codes).toContain(429);
  });
});

describe('NodeStreamParser', () => {
  it('extracts head and nodes regardless of chunk boundaries', () => {
    for (const size of [1, 3, 7, 50, 1000]) {
      const p = new NodeStreamParser();
      let head: unknown; const nodes: unknown[] = [];
      for (let i = 0; i < sceneText.length; i += size) { const r = p.push(sceneText.slice(i, i + size)); if (r.head) head = r.head; r.nodes.forEach((n) => nodes.push(JSON.parse(n))); }
      expect((head as { title: string }).title).toBe('Test scene');
      expect(nodes).toHaveLength(2);
    }
  });
});

describe('tool definitions & hygiene', () => {
  it('has unique, well-formed tools', () => {
    const names = AR_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of ['generate_visualization', 'update_visualization', 'inspect_camera', 'clear_scene', 'set_simulation_parameter']) expect(names).toContain(n);
    AR_TOOLS.forEach((t) => expect(t.parameters.type).toBe('object'));
  });

  it('experimental sources never use eval / new Function', () => {
    const roots = ['../../../../../packages/ar-engine/src', '../../../../web/src/experimental'].map((r) => join(__dirname, r));
    const bad: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => {
      const p = join(d, f);
      if (statSync(p).isDirectory()) return walk(p);
      if (!/\.(ts|tsx)$/.test(p) || /\.test\./.test(p)) return;
      const src = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      if (/\beval\s*\(|new\s+Function\s*\(|dangerouslySetInnerHTML/.test(src)) bad.push(p);
    });
    roots.forEach(walk);
    expect(bad).toEqual([]);
  });
});
