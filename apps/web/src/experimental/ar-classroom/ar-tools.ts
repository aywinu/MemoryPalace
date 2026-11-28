import { compactNote, describeState, AR_TOOLS } from '@memory-palace/ar-engine';
import type { ArStore } from './ar-store';
import { captureFrame } from './camera-capture';

export interface ToolHost {
  store: ArStore;
  getVideo: () => HTMLVideoElement | null;
  /** Optional custom snapshot source (e.g. the tracking engine's camera canvas). */
  captureImage?: () => Promise<string | null>;
  /** UI consent for sending frames to the vision model. */
  hasVisionConsent: () => boolean;
  /** Called when a frame is about to be sent (UI shows an indicator). */
  onFrameSent: (thumb: string) => void;
  apiBase?: string;
  /** True while content is world-anchored: view changes come from the learner walking, not from moving the content. */
  isSpatial?: () => boolean;
  /** Called when a background generation finishes (voice model is told so it can narrate it). */
  onBackgroundResult?: (note: string, ok: boolean) => void;
}

const KNOWN = new Set(AR_TOOLS.map((t) => t.name));
const MAX_VISION_PER_SESSION = 40;
const MIN_VISION_GAP_MS = 3000;

async function post<T>(url: string, body: unknown, signal: AbortSignal): Promise<{ ok: true; data: T } | { ok: false; message: string; aborted?: boolean }> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, message: (data as { message?: string }).message ?? `HTTP ${res.status}` };
    return { ok: true, data: data as T };
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { ok: false, message: 'aborted', aborted: true };
    return { ok: false, message: (e as Error).message };
  }
}

function nodesJson(store: ArStore): string {
  const s = store.current;
  let out = JSON.stringify(s.order.slice(0, 60).map((id) => s.nodes[id]));
  if (out.length > 30000) out = out.slice(0, 30000) + '…';
  return out;
}

export function describeAfter(store: ArStore, head: string, report?: { rejected: { id?: string; message: string }[] }): string {
  const rej = report?.rejected.length ? ` Problems: ${report.rejected.slice(0, 5).map((r) => `${r.id ?? ''} ${r.message}`).join(' | ')}.` : '';
  return `${head}${rej}\n${describeState(store.current, 40)}`;
}

/** Creates the executor for GPT-Live's function calls. Always resolves to a short string (never throws). */
export function createToolRunner(host: ToolHost) {
  const { store } = host;
  const recent = new Map<string, { at: number; p: Promise<string> }>();
  let visionCount = 0, lastVisionAt = 0;
  const api = host.apiBase ?? '';

  async function visionDescribe(question: string): Promise<{ text: string; thumb: string } | { error: string }> {
    if (visionCount >= MAX_VISION_PER_SESSION) return { error: 'camera-analysis limit for this session reached' };
    if (performance.now() - lastVisionAt < MIN_VISION_GAP_MS) return { error: 'camera was analysed a moment ago; wait a few seconds' };
    const custom = host.captureImage ? await host.captureImage() : undefined;
    const frame = custom !== undefined ? (custom ? { dataUrl: custom } : null) : captureFrame(host.getVideo());
    if (!frame) return { error: 'camera is not ready' };
    visionCount++; lastVisionAt = performance.now();
    host.onFrameSent(frame.dataUrl);
    const job = store.beginJob('vision', question);
    const r = await post<{ description: string; ms: number }>(`${api}/api/ar/vision`, { imageDataUrl: frame.dataUrl, question, context: store.describe().slice(0, 800) }, job.abort.signal);
    store.endJob(job);
    if (!r.ok) return { error: r.message };
    store.setVision({ text: r.data.description, at: Date.now(), thumb: frame.dataUrl });
    store.log(`vision done ${r.data.ms}ms`);
    return { text: r.data.description, thumb: frame.dataUrl };
  }

  /** Streams the scene: objects appear one by one as the model writes them. */
  async function generate(args: { request: string; learner_level?: string }, attachFrame: boolean): Promise<string> {
    const job = store.beginJob('scene', args.request);
    const t0 = performance.now();
    let imageDataUrl: string | undefined;
    if (attachFrame && host.hasVisionConsent()) imageDataUrl = (host.captureImage ? await host.captureImage() : captureFrame(host.getVideo())?.dataUrl) ?? undefined;
    const body = {
      request: args.request, level: args.learner_level, stateSummary: store.current.order.length ? describeState(store.current, 30) : undefined,
      visionNote: store.lastVision && Date.now() - store.lastVision.at < 120000 ? store.lastVision.text.slice(0, 1500) : undefined, ...(imageDataUrl ? { imageDataUrl } : {}),
    };
    let res: Response;
    try {
      res = await fetch(`${api}/api/ar/generate-stream`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: job.abort.signal });
    } catch (e) { store.endJob(job); return (e as Error).name === 'AbortError' ? 'This request was superseded by a newer one; nothing was changed.' : `Visualization failed: ${(e as Error).message}. Nothing changed on screen.`; }
    if (!res.ok || !res.body) { store.endJob(job); const m = await res.json().catch(() => ({})) as { message?: string }; return `Visualization failed: ${m.message ?? `HTTP ${res.status}`}. Nothing changed.`; }

    const issues: { id?: string; message: string }[] = [];
    const deferred: Record<string, unknown>[] = [];
    let started = false, shown = 0, modelMs = 0, modelName = '', error: string | undefined;

    const refsOk = (n: Record<string, unknown>) => {
      const nodes = store.current.nodes;
      if (typeof n.parent === 'string' && !nodes[n.parent]) return false;
      if (n.kind === 'link' && (!nodes[n.a as string] || !nodes[n.b as string])) return false;
      return true;
    };
    const place = (n: Record<string, unknown>, force = false) => {
      if (!force && !refsOk(n)) { deferred.push(n); return; }
      let node = n;
      if (force && typeof n.parent === 'string' && !store.current.nodes[n.parent]) { const { parent: _p, ...rest } = n; void _p; node = rest; }
      const r = store.apply([{ op: 'add_nodes', nodes: [node] }]);
      issues.push(...r.rejected);
      if (r.applied) {
        shown++;
        if (shown === 1) { store.setMetric('timeToFirstVisibleMs', Math.round(performance.now() - t0)); }
        // retry anything that was waiting for this node
        for (let guard = 0; guard < 50; guard++) {
          const idx = deferred.findIndex(refsOk);
          if (idx < 0) break;
          const [d] = deferred.splice(idx, 1);
          const rr = store.apply([{ op: 'add_nodes', nodes: [d!] }]); issues.push(...rr.rejected); if (rr.applied) shown++;
        }
      }
    };

    try {
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line) continue;
          if (store.isStale(job)) { job.abort.abort(); store.log(`job#${job.id} stream dropped (stale)`); store.endJob(job); return 'Result discarded: a newer request replaced this one. Nothing more was applied.'; }
          const ev = JSON.parse(line) as { t: string; head?: Record<string, unknown>; node?: Record<string, unknown>; ms?: number; model?: string; message?: string };
          if (ev.t === 'head' && !started) { started = store.beginScene(ev.head ?? {}, args.request); if (!started) error = 'invalid scene header'; }
          else if (ev.t === 'node') { if (!started) started = store.beginScene({ title: args.request.slice(0, 60) }, args.request); if (started) place(ev.node!); }
          else if (ev.t === 'done') { modelMs = ev.ms ?? 0; modelName = ev.model ?? ''; }
          else if (ev.t === 'error') error = ev.message;
        }
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') { store.endJob(job); return 'This request was superseded by a newer one; nothing more was changed.'; }
      error = (e as Error).message;
    }
    if (!store.isStale(job)) for (const d of deferred.splice(0)) place(d, true);
    const stale = store.isStale(job);
    store.endJob(job);
    if (stale) return 'Result discarded: a newer request replaced this one.';
    if (!shown) return `Visualization failed: ${error ?? 'the model produced no valid objects'}. Nothing changed on screen.`;
    store.setMetric('timeToCompleteSceneMs', Math.round(performance.now() - t0));
    store.setMetric('generationModelMs', modelMs);
    store.log(`scene streamed via ${modelName}: ${shown} objects in ${(modelMs / 1000).toFixed(1)}s${issues.length ? `, ${issues.length} dropped` : ''}`);
    const warn = error ? ` (stream ended early: ${error})` : '';
    return describeAfter(store, `Visualization is now visible (${shown} objects, built by ${modelName || 'the reasoning model'} in ${(modelMs / 1000).toFixed(0)}s)${warn}. It is a generated educational model; see the approximation note.`, { rejected: issues });
  }

  async function patch(args: { request: string }): Promise<string> {
    if (!store.current.order.length) return 'There is no visualization yet. Use generate_visualization first.';
    const job = store.beginJob('patch', args.request);
    const r = await post<{ ops: unknown[]; note?: string; ms: number; model: string }>(`${api}/api/ar/generate`, {
      mode: 'patch', request: args.request, stateSummary: describeState(store.current, 60), nodesJson: nodesJson(store),
    }, job.abort.signal);
    if (!r.ok) { store.endJob(job); return r.aborted ? 'This edit was superseded by a newer request; nothing was changed.' : `Update failed: ${r.message}. Scene unchanged.`; }
    if (store.isStale(job)) { store.endJob(job); store.log(`job#${job.id} patch discarded (stale)`); return 'Edit discarded: the scene was replaced or the request superseded. Nothing was changed.'; }
    const report = store.apply(r.data.ops);
    store.endJob(job);
    store.setMetric('lastModifyMs', Math.round(performance.now() - job.startedAt));
    store.log(`patch applied via ${r.data.model} in ${r.data.ms}ms: ${report.applied} op(s), ${report.rejected.length} rejected`);
    if (!report.applied) return describeAfter(store, 'No change could be applied.', report);
    return describeAfter(store, `Scene updated (${report.applied} change(s)).${r.data.note ? ' Note: ' + r.data.note : ''}`, report);
  }

  async function run(name: string, a: Record<string, unknown>): Promise<string> {
    const S = store;
    switch (name) {
      case 'generate_visualization': {
        const args = a as { request: string; learner_level?: string };
        // Non-blocking: return immediately so the voice model can keep talking (and the learner can interrupt);
        // objects appear progressively, and a completion note is pushed when done.
        const startedAt = performance.now();
        void generate(args, false).then((r) => {
          if (/^(Result discarded|This request was superseded)/.test(r)) return; // stale: stay silent
          const ok = r.startsWith('Visualization is now visible');
          host.onBackgroundResult?.(ok ? `The visualization has finished building (${Math.round((performance.now() - startedAt) / 1000)}s). Tell the learner in one or two short sentences what they can now see, using ONLY these facts: ${compactNote(store.current)}` : `Building the visualization failed. Tell the learner honestly and offer to retry. Details: ${r.slice(0, 300)}`, ok);
        });
        return 'Started building the visualization in the background (it keeps working while you talk; the first objects appear in about 10 seconds and it completes in about 30-60 seconds). Acknowledge briefly and naturally. Do NOT describe what it looks like yet: a note will arrive when it is finished.';
      }
      case 'update_visualization': return patch(a as { request: string });
      case 'transform_object': {
        const { id, ...set } = a as { id: string } & Record<string, unknown>;
        const r = S.apply([{ op: 'update_node', id, set }]);
        return r.applied ? describeAfter(S, `Updated ${id}.`, r) : describeAfter(S, `Could not update ${id}.`, r);
      }
      case 'highlight_object': { const r = S.apply([{ op: 'highlight', ids: a.ids, on: a.on ?? true, color: a.color }]); return r.applied ? `Highlighted ${(a.ids as string[]).join(', ')}.` : `Highlight failed: ${r.rejected.map((x) => x.message).join('; ')}. ${describeState(S.current, 30)}`; }
      case 'animate_object': { const r = S.apply([{ op: 'set_animations', id: a.id, animations: a.animations, mode: a.mode ?? 'replace' }]); return r.applied ? `Animation set on ${a.id}.` : `Animation failed: ${r.rejected.map((x) => x.message).join('; ')}`; }
      case 'set_simulation_parameter': { const r = S.setParameter(a.id as string, a.value as number); return r.applied ? `Parameter ${a.id} is now ${S.current.parameters[a.id as string]?.value}.` : `Unknown parameter. ${describeState(S.current, 5)}`; }
      case 'show_labels': { const r = S.apply([{ op: 'set_labels', ids: a.ids, visible: a.visible }]); return r.applied ? `Labels ${a.visible ? 'shown' : 'hidden'}.` : `Failed: ${r.rejected.map((x) => x.message).join('; ')}`; }
      case 'remove_objects': { const r = S.apply([{ op: 'remove_nodes', ids: a.ids }]); return r.applied ? describeAfter(S, 'Removed.', r) : `Nothing removed: ${r.rejected.map((x) => x.message).join('; ')}`; }
      case 'set_camera_focus': {
        if (host.isSpatial?.()) return 'Spatial AR is on: the model is anchored in the real room and the learner\'s phone is the camera. Ask the learner to walk closer / around it to look at that part (you can highlight it to guide them).'; const r = S.apply([{ op: 'set_camera', nodeId: a.node_id, target: a.target, zoom: a.zoom }]); return r.applied ? 'View updated.' : `Failed: ${r.rejected.map((x) => x.message).join('; ')}`; }
      case 'set_playback': { S.apply([{ op: 'set_playback', speed: a.speed, paused: a.paused }]); return `Playback speed ${S.current.playback.speed}x${S.current.playback.paused ? ', paused' : ''}.`; }
      case 'inspect_scene': return describeState(S.current, 100);
      case 'clear_scene': S.clear(); return 'Scene cleared. The view is empty.';
      case 'inspect_camera': {
        if (!host.hasVisionConsent()) { S.setNotice('GPT asked to look through the camera. Turn on “Share camera frames” to allow it.'); return 'The learner has not allowed camera analysis yet. Tell them to enable "Share camera frames" (eye button) and ask again.'; }
        const v = await visionDescribe((a.question as string) || '');
        return 'error' in v ? `Camera analysis unavailable: ${v.error}.` : `The camera shows: ${v.text}`;
      }
      default: return `Unknown tool ${name}`;
    }
  }

  return {
    async call(name: string, rawArgs: string): Promise<string> {
      if (!KNOWN.has(name)) return `Unknown tool ${name}`;
      let args: Record<string, unknown>;
      try { args = rawArgs ? JSON.parse(rawArgs) : {}; } catch { return 'Invalid JSON arguments.'; }
      // De-duplicate identical calls fired within 2s (model retries / double events).
      const key = `${name}:${rawArgs}`;
      const hit = recent.get(key);
      if (hit && performance.now() - hit.at < 2000) { store.log(`dedup ${name}`); return hit.p; }
      store.log(`tool ${name} ${rawArgs.slice(0, 100)}`);
      const p = run(name, args).catch((e) => `Tool error: ${(e as Error).message}`);
      recent.set(key, { at: performance.now(), p });
      return p;
    },
    /** UI button path: analyse the current frame now (explicit user action = consent for this frame). */
    inspectNow: (question?: string) => visionDescribe(question ?? ''),
  };
}
