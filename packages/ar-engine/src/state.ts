import { filterNodes, instanceCost, LIMITS, PatchOpSchema, validateScene, checkExpressions, checkNodeShape, NodeSchema, type Parameter, type PatchOp, type SceneDefinition, type SceneNode, type ValidationIssue } from './schema';

/** Canonical scene state. Pure + immutable: every change returns a new state with revision+1. */
export interface SceneState {
  revision: number;
  /** Increments on generate/clear; async results carry the epoch they were requested in. */
  epoch: number;
  title: string;
  summary?: string;
  approximation?: string;
  parameters: Record<string, Parameter>;
  parameterOrder: string[];
  lights: SceneDefinition['lights'];
  nodes: Record<string, SceneNode>;
  order: string[];
  camera: { target: [number, number, number]; zoom: number };
  playback: { speed: number; paused: boolean };
  highlights: Record<string, string>;
  labelsHidden: boolean;
  /** What the learner asked / was explained (for model context). */
  history: string[];
}

export function emptyState(): SceneState {
  return {
    revision: 0, epoch: 0, title: '', parameters: {}, parameterOrder: [], lights: [], nodes: {}, order: [],
    camera: { target: [0, 0, 0], zoom: 1 }, playback: { speed: 1, paused: false }, highlights: {}, labelsHidden: false, history: [],
  };
}

export interface ApplyReport { applied: number; rejected: ValidationIssue[] }

function breakCycles(nodes: Record<string, SceneNode>): void {
  for (const id of Object.keys(nodes)) {
    const seen = new Set<string>([id]);
    let cur = nodes[id]!.parent;
    while (cur) {
      if (seen.has(cur)) { nodes[id] = { ...nodes[id]!, parent: undefined }; break; }
      seen.add(cur);
      cur = nodes[cur]?.parent;
    }
  }
}

export function totalInstances(nodes: Record<string, SceneNode>): number {
  return Object.values(nodes).reduce((s, n) => s + instanceCost(n), 0);
}

/** Replace the whole scene with a validated definition (new epoch). */
export function loadScene(prev: SceneState, def: SceneDefinition, userRequest?: string): SceneState {
  const nodes: Record<string, SceneNode> = {};
  def.nodes.forEach((n) => (nodes[n.id] = n));
  breakCycles(nodes);
  const parameters: Record<string, Parameter> = {};
  def.parameters.forEach((p) => (parameters[p.id] = p));
  return {
    ...emptyState(),
    revision: prev.revision + 1,
    epoch: prev.epoch + 1,
    title: def.title, summary: def.summary, approximation: def.approximation,
    parameters, parameterOrder: def.parameters.map((p) => p.id),
    lights: def.lights, nodes, order: def.nodes.map((n) => n.id),
    camera: { target: def.camera?.target ?? [0, 0, 0], zoom: def.camera?.zoom ?? 1 },
    playback: prev.playback,
    history: userRequest ? [...prev.history, userRequest].slice(-12) : prev.history,
  };
}

export function clearScene(prev: SceneState): SceneState {
  return { ...emptyState(), revision: prev.revision + 1, epoch: prev.epoch + 1, history: prev.history, playback: prev.playback };
}

function resolveRef(nodes: Record<string, SceneNode>, ref: string): string | undefined {
  if (nodes[ref]) return ref;
  const lower = ref.toLowerCase();
  return Object.values(nodes).find((n) => n.name?.toLowerCase() === lower)?.id;
}

/** Apply patch ops. Unknown ids / invalid ops are reported and skipped; the rest still apply. */
export function applyOps(prev: SceneState, rawOps: unknown[]): { state: SceneState; report: ApplyReport } {
  const s: SceneState = { ...prev, nodes: { ...prev.nodes }, order: [...prev.order], parameters: { ...prev.parameters }, parameterOrder: [...prev.parameterOrder], highlights: { ...prev.highlights } };
  const rejected: ValidationIssue[] = [];
  let applied = 0;
  const paramIds = () => new Set(Object.keys(s.parameters));

  for (const rawOp of rawOps) {
    const parsed = PatchOpSchema.safeParse(rawOp);
    if (!parsed.success) { rejected.push({ message: `invalid op: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}` }); continue; }
    const op: PatchOp = parsed.data;
    switch (op.op) {
      case 'add_nodes': {
        const issues: ValidationIssue[] = [];
        let room = LIMITS.maxInstances - totalInstances(s.nodes);
        const kept = filterNodes(op.nodes, paramIds(), new Set(Object.keys(s.nodes)), issues).filter((n) => (room -= instanceCost(n)) >= 0 && Object.keys(s.nodes).length < LIMITS.maxNodes);
        // links may reference nodes added in the same op: filterNodes only knows existing ids → re-check against union
        kept.forEach((n) => { s.nodes[n.id] = n; s.order.push(n.id); });
        rejected.push(...issues); applied += kept.length ? 1 : 0; break;
      }
      case 'remove_nodes': {
        const ids = new Set(op.ids.map((r) => resolveRef(s.nodes, r)).filter(Boolean) as string[]);
        // cascade to descendants and dependent links
        let grew = true;
        while (grew) {
          grew = false;
          for (const n of Object.values(s.nodes)) {
            if (ids.has(n.id)) continue;
            if ((n.parent && ids.has(n.parent)) || (n.kind === 'link' && (ids.has(n.a!) || ids.has(n.b!)))) { ids.add(n.id); grew = true; }
          }
        }
        if (!ids.size) { rejected.push({ message: `remove_nodes: no matching ids (${op.ids.join(',')})` }); break; }
        ids.forEach((id) => { delete s.nodes[id]; delete s.highlights[id]; });
        s.order = s.order.filter((id) => !ids.has(id)); applied++; break;
      }
      case 'update_node': {
        const id = resolveRef(s.nodes, op.id);
        if (!id) { rejected.push({ id: op.id, message: 'update_node: unknown id' }); break; }
        const merged = { ...s.nodes[id]!, ...stripUndefined(op.set) };
        const check = NodeSchema.safeParse(merged);
        const problems = check.success ? [...checkNodeShape(check.data), ...checkExpressions(check.data, paramIds())] : check.error.issues.map((i) => i.message);
        if (problems.length || !check.success) { rejected.push({ id, message: problems.join('; ') }); break; }
        s.nodes[id] = check.data; applied++; break;
      }
      case 'set_animations': {
        const id = resolveRef(s.nodes, op.id);
        if (!id) { rejected.push({ id: op.id, message: 'set_animations: unknown id' }); break; }
        const cur = s.nodes[id]!;
        const anims = op.mode === 'add' ? [...(cur.animations ?? []), ...op.animations].slice(-LIMITS.maxAnimationsPerNode) : op.animations;
        s.nodes[id] = { ...cur, animations: anims }; applied++; break;
      }
      case 'set_parameter': {
        const p = s.parameters[op.id];
        if (!p) { rejected.push({ id: op.id, message: 'set_parameter: unknown parameter' }); break; }
        s.parameters[op.id] = { ...p, value: Math.min(p.max, Math.max(p.min, op.value)) }; applied++; break;
      }
      case 'add_parameter': {
        if (s.parameterOrder.length >= LIMITS.maxParameters) { rejected.push({ message: 'parameter limit reached' }); break; }
        if (!s.parameters[op.parameter.id]) s.parameterOrder.push(op.parameter.id);
        s.parameters[op.parameter.id] = op.parameter; applied++; break;
      }
      case 'highlight': {
        const ids = op.ids.map((r) => resolveRef(s.nodes, r)).filter(Boolean) as string[];
        if (!ids.length && op.on) { rejected.push({ message: `highlight: no matching ids (${op.ids.join(',')})` }); break; }
        if (op.on) { s.highlights = {}; ids.forEach((id) => (s.highlights[id] = op.color ?? '#ffd24a')); }
        else if (op.ids.length === 0) s.highlights = {};
        else ids.forEach((id) => delete s.highlights[id]);
        applied++; break;
      }
      case 'set_labels': {
        if (op.ids === 'all') s.labelsHidden = !op.visible;
        else {
          for (const r of op.ids) {
            const id = resolveRef(s.nodes, r);
            if (!id) { rejected.push({ id: r, message: 'set_labels: unknown id' }); continue; }
            const n = s.nodes[id]!;
            const text = n.label?.text ?? n.name ?? id;
            s.nodes[id] = { ...n, label: op.visible ? { ...n.label, text } : undefined };
          }
        }
        applied++; break;
      }
      case 'set_camera': {
        let target = op.target ?? s.camera.target;
        if (op.nodeId) {
          const id = resolveRef(s.nodes, op.nodeId);
          const p = id ? s.nodes[id]!.position : undefined;
          if (p && p.every((v) => typeof v === 'number')) target = p as [number, number, number];
          else rejected.push({ id: op.nodeId, message: 'set_camera: node has no static position' });
        }
        s.camera = { target, zoom: op.zoom ?? s.camera.zoom }; applied++; break;
      }
      case 'set_playback':
        s.playback = { speed: op.speed ?? s.playback.speed, paused: op.paused ?? s.playback.paused }; applied++; break;
      case 'set_note':
        if (op.summary !== undefined) s.summary = op.summary;
        if (op.approximation !== undefined) s.approximation = op.approximation;
        applied++; break;
    }
  }
  breakCycles(s.nodes);
  return { state: applied ? { ...s, revision: prev.revision + 1 } : prev, report: { applied, rejected } };
}

function stripUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/** Compact text the reasoning model / Live agent receives so it knows what is on screen. */
export function describeState(s: SceneState, maxNodes = 80): string {
  if (!s.order.length) return 'Scene is empty.';
  const lines = [`Scene "${s.title}" (rev ${s.revision}${s.playback.paused ? ', paused' : ''}, speed ${s.playback.speed}x).`];
  if (s.summary) lines.push(`Summary: ${s.summary}`);
  if (s.approximation) lines.push(`Approximation: ${s.approximation}`);
  if (s.parameterOrder.length) lines.push('Parameters: ' + s.parameterOrder.map((id) => { const p = s.parameters[id]!; return `${id}=${p.value}${p.unit ?? ''} [${p.min}..${p.max}] "${p.label}"`; }).join('; '));
  const shown = s.order.slice(0, maxNodes).map((id) => {
    const n = s.nodes[id]!;
    const anim = n.animations?.length ? ` anim:${n.animations.map((a) => a.type).join('+')}` : '';
    return `${id}:${n.kind}${n.name ? ` "${n.name}"` : ''}${n.parent ? ` ↑${n.parent}` : ''}${n.label ? ' [label]' : ''}${s.highlights[id] ? ' [highlighted]' : ''}${n.repeat ? ` ×${n.repeat.count}` : ''}${anim}`;
  });
  lines.push(`Objects (${s.order.length}): ${shown.join(' | ')}${s.order.length > maxNodes ? ' …' : ''}`);
  if (s.history.length) lines.push('Learner asked so far: ' + s.history.slice(-6).join(' → '));
  return lines.join('\n');
}

export { validateScene };

/** ≤ ~900 chars: what the voice model may safely say about the scene (names, parameters, caveats). */
export function compactNote(s: SceneState, maxChars = 900): string {
  const names = s.order.map((id) => s.nodes[id]!).filter((n) => n.name && !n.parent).slice(0, 18).map((n) => `${n.id}="${n.name}"`);
  const parts = [`"${s.title}".`, s.summary ? s.summary.slice(0, 260) : '', s.approximation ? `Approximation: ${s.approximation.slice(0, 160)}` : '', names.length ? `Main objects: ${names.join(', ')}.` : '', s.parameterOrder.length ? `Adjustable: ${s.parameterOrder.map((id) => `${id} (${s.parameters[id]!.label})`).join(', ')}.` : ''];
  return parts.filter(Boolean).join(' ').slice(0, maxChars);
}
