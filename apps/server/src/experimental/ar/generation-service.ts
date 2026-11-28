import { z } from 'zod';
import { applyOps, emptyState, loadScene, PatchSchema, SceneSchema, validateScene, type SceneState } from '@memory-palace/ar-engine';
import type { ArConfig } from './config';
import { PATCH_SYSTEM, SCENE_SYSTEM, VISION_SYSTEM } from './gen-prompt';
import { callResponses, extractJson } from './openai';
import { NodeStreamParser } from './node-stream';

const sceneJsonSchema = z.toJSONSchema(SceneSchema, { io: 'input', unrepresentable: 'any' });
const patchJsonSchema = z.toJSONSchema(PatchSchema, { io: 'input', unrepresentable: 'any' });

export interface GenerateInput { request: string; level?: string; stateSummary?: string; nodesJson?: string; imageDataUrl?: string; visionNote?: string }
export type GenResult =
  | { ok: true; kind: 'scene'; scene: unknown; issues: unknown[]; model: string; ms: number; attempts: number }
  | { ok: true; kind: 'patch'; ops: unknown[]; note?: string; issues: unknown[]; model: string; ms: number }
  | { ok: false; status: number; message: string };

export async function generateScene(config: ArConfig, input: GenerateInput, signal?: AbortSignal, fetchImpl?: typeof fetch): Promise<GenResult> {
  const user = [
    `Learner request: ${input.request}`,
    input.level ? `Learner level: ${input.level}` : '',
    input.visionNote ? `What the camera showed: ${input.visionNote}` : '',
    input.stateSummary ? `Currently on screen (will be replaced): ${input.stateSummary}` : '',
  ].filter(Boolean).join('\n');
  let feedback = '';
  let total = 0;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const r = await callResponses(config, { model: config.generationModel, system: SCENE_SYSTEM, user: user + feedback, effort: config.generationEffort, schema: { name: 'ar_scene', schema: sceneJsonSchema }, ...(input.imageDataUrl ? { imageDataUrl: input.imageDataUrl } : {}), ...(signal ? { signal } : {}) }, fetchImpl);
    if (!r.ok) return r;
    total += r.ms;
    let parsed: unknown;
    try { parsed = extractJson(r.text); } catch { feedback = '\n\nYour previous output was not valid JSON. Output only the JSON object.'; continue; }
    const v = validateScene(parsed);
    const dropped = v.issues.length;
    if (v.scene && (dropped <= Math.max(2, v.scene.nodes.length * 0.25) || attempt === 2)) {
      return { ok: true, kind: 'scene', scene: v.scene, issues: v.issues, model: config.generationModel, ms: total, attempts: attempt };
    }
    feedback = `\n\nYour previous attempt had validation errors (fix them, keep the design):\n${v.issues.slice(0, 12).map((i) => `- ${i.id ?? ''} ${i.message}`).join('\n')}`;
  }
  return { ok: false, status: 502, message: 'model produced no valid scene after retry' };
}

export async function generatePatch(config: ArConfig, input: GenerateInput, state: SceneState | null, signal?: AbortSignal, fetchImpl?: typeof fetch): Promise<GenResult> {
  const user = `Learner request: ${input.request}\n\nCurrent scene:\n${input.stateSummary ?? '(unknown)'}\n\nCurrent node definitions (JSON, may be truncated):\n${input.nodesJson ?? '[]'}`;
  const r = await callResponses(config, { model: config.fastModel, system: PATCH_SYSTEM, user, effort: config.fastEffort, schema: { name: 'ar_patch', schema: patchJsonSchema }, maxOutputTokens: 12000, ...(signal ? { signal } : {}) }, fetchImpl);
  if (!r.ok) return r;
  let parsed: unknown;
  try { parsed = extractJson(r.text); } catch { return { ok: false, status: 502, message: 'patch was not valid JSON' }; }
  const ops = (parsed as { ops?: unknown[] })?.ops;
  if (!Array.isArray(ops) || !ops.length) return { ok: false, status: 502, message: 'patch had no ops' };
  // Dry-run validation against a copy so the browser gets only what will apply.
  const dry = state ?? emptyState();
  const { report } = applyOps(dry, ops);
  return { ok: true, kind: 'patch', ops, ...(typeof (parsed as { note?: string }).note === 'string' ? { note: (parsed as { note: string }).note } : {}), issues: report.rejected, model: config.fastModel, ms: r.ms };
}

export async function describeImage(config: ArConfig, input: { imageDataUrl: string; question?: string; context?: string }, signal?: AbortSignal, fetchImpl?: typeof fetch) {
  const user = `Learner's question: ${input.question || 'What am I looking at, and what is worth explaining about it?'}${input.context ? `\nConversation context: ${input.context}` : ''}`;
  return callResponses(config, { model: config.visionModel, system: VISION_SYSTEM, user, imageDataUrl: input.imageDataUrl, effort: 'low', maxOutputTokens: 1500, ...(signal ? { signal } : {}) }, fetchImpl);
}

export { loadScene };

export type StreamEvent =
  | { t: 'head'; head: Record<string, unknown> }
  | { t: 'node'; node: unknown }
  | { t: 'done'; ms: number; model: string; nodes: number; firstNodeMs: number | null }
  | { t: 'error'; message: string };

/** Streams a scene: emits the head, then each node the moment the model finishes writing it. */
export async function streamScene(config: ArConfig, input: GenerateInput, emit: (e: StreamEvent) => void, signal?: AbortSignal, fetchImpl?: typeof fetch): Promise<void> {
  const user = [
    `Learner request: ${input.request}`,
    input.level ? `Learner level: ${input.level}` : '',
    input.visionNote ? `What the camera showed: ${input.visionNote}` : '',
    input.stateSummary ? `Currently on screen (will be replaced): ${input.stateSummary}` : '',
  ].filter(Boolean).join('\n');
  const parser = new NodeStreamParser();
  const t0 = Date.now();
  let first: number | null = null;
  let count = 0;
  const r = await callResponses(config, {
    model: config.generationModel, system: SCENE_SYSTEM, user, effort: config.generationEffort,
    schema: { name: 'ar_scene', schema: sceneJsonSchema },
    ...(input.imageDataUrl ? { imageDataUrl: input.imageDataUrl } : {}), ...(signal ? { signal } : {}),
    onText: (delta) => {
      const got = parser.push(delta);
      if (got.head) emit({ t: 'head', head: got.head as Record<string, unknown> });
      for (const n of got.nodes) {
        try { emit({ t: 'node', node: JSON.parse(n) }); count++; if (first === null) first = Date.now() - t0; } catch { /* skip malformed node */ }
      }
    },
  }, fetchImpl);
  if (!r.ok) { emit({ t: 'error', message: r.message }); return; }
  emit({ t: 'done', ms: r.ms, model: config.generationModel, nodes: count, firstNodeMs: first });
}
