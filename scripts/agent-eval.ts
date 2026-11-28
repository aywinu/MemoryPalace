/**
 * Dev tool: asks the REAL delegate model (Responses API) to teach a topic with our tools,
 * executes every tool call against the real SceneController, and reports errors,
 * overlaps (objects vs objects and vs fixed room furniture/guide) and the final layout.
 * Usage: npx tsx --env-file=.env scripts/agent-eval.ts "Explain the difference between lists and dictionaries"
 */
import { SceneController, objectBounds, ROOM_OBSTACLES } from '@memory-palace/scene-engine/core';
import { buildResponsesFunctionTools, DELEGATE_INSTRUCTIONS, handleToolCall, type AgentToolRouter } from '@memory-palace/voice-agent';

const question = process.argv[2] ?? 'Explain the difference between lists and dictionaries in Python';
const model = process.env.GPT_LIVE_DELEGATE_MODEL ?? 'gpt-5.6-terra';
const scene = new SceneController();
const location = { location: { view: 'room', palaceId: 'palace-computer-science', roomId: 'room-data-structures' }, label: 'Computer Science Palace › Data Structures room', palaceName: 'Computer Science', roomTitle: 'Data Structures' } as const;
const router: AgentToolRouter = {
  navigate: (c) => ({ commandId: c.commandId, action: c.action, ok: true, location: location as never }),
  scene: (c) => scene.execute(c),
  describeScene: () => scene.describe(),
  searchModels: async () => [],
};

const tools = buildResponsesFunctionTools();
const input: unknown[] = [{ role: 'user', content: `Current app state: learner is in ${location.label}. The learner asks: "${question}"` }];
const errors: string[] = [];
for (let turn = 0; turn < 6; turn++) {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, instructions: DELEGATE_INSTRUCTIONS, input, tools, tool_choice: 'auto', parallel_tool_calls: false }),
  });
  const body = (await res.json()) as { output?: Array<Record<string, unknown>>; error?: unknown };
  if (!res.ok) { console.error('API error', JSON.stringify(body.error)); break; }
  const calls = (body.output ?? []).filter((o) => o.type === 'function_call');
  const text = (body.output ?? []).filter((o) => o.type === 'message').map((o) => JSON.stringify(o.content)).join(' ');
  if (text) console.log('\nASSISTANT:', text.slice(0, 400));
  if (!calls.length) break;
  input.push(...(body.output ?? []));
  for (const c of calls) {
    const out = await handleToolCall(router, { callId: String(c.call_id), name: String(c.name), arguments: String(c.arguments) });
    console.log(`${out.ok ? 'OK ' : 'ERR'} ${c.name} ${String(c.arguments).slice(0, 220)}`);
    if (!out.ok) { errors.push(`${c.name}: ${out.output.slice(0, 300)}`); console.log('    →', out.output.slice(0, 300)); }
    input.push({ type: 'function_call_output', call_id: c.call_id, output: out.output });
  }
}
await new Promise((r) => setTimeout(r, 16000)); // let delayed steps apply
const objs = scene.getSnapshot().objects;
const boxes = objs.map((o) => ({ id: o.id, b: objectBounds(o) }));
const overlap = (a: { min: { x: number; z: number; y: number }; max: { x: number; z: number; y: number } }, b: typeof a) => a.min.x < b.max.x && a.max.x > b.min.x && a.min.z < b.max.z && a.max.z > b.min.z && a.min.y < b.max.y && a.max.y > b.min.y;
const hits: string[] = [];
for (let i = 0; i < boxes.length; i++) {
  for (let j = i + 1; j < boxes.length; j++) if (boxes[i]!.id.split('-item')[0] !== boxes[j]!.id.split('-item')[0] && overlap(boxes[i]!.b, boxes[j]!.b)) hits.push(`${boxes[i]!.id} × ${boxes[j]!.id}`);
  ROOM_OBSTACLES.forEach((o, k) => { if (overlap(boxes[i]!.b, o)) hits.push(`${boxes[i]!.id} × obstacle#${k}`); });
}
console.log(`\nObjects: ${objs.length} | tool errors: ${errors.length} | overlaps: ${hits.length}`);
for (const b of boxes) console.log(`  ${b.id}: x[${b.b.min.x.toFixed(2)},${b.b.max.x.toFixed(2)}] y[${b.b.min.y.toFixed(2)},${b.b.max.y.toFixed(2)}] z[${b.b.min.z.toFixed(2)},${b.b.max.z.toFixed(2)}]`);
if (hits.length) console.log('OVERLAPS:', hits.slice(0, 30).join(' | '));
console.log('LABELS:', scene.getSnapshot().labels.map((l) => `${l.id}=${l.text}`).join(' | '));
process.exit(0);
