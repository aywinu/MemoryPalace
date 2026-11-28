import { applyOps, clearScene, describeState, emptyState, loadScene, sanitizeHead, validateScene, type SceneState } from '@memory-palace/ar-engine';
import type { SimClock } from './SceneRenderer';

export type Activity = 'idle' | 'generating' | 'updating' | 'inspecting';
export interface Job { id: number; kind: 'scene' | 'patch' | 'vision'; request: string; startedAt: number; epoch: number; abort: AbortController; cancelled: boolean }

export interface Metrics {
  fps: number;
  timeToFirstAudioMs: number | null; // proxy: last user transcript delta → first assistant transcript delta
  timeToFirstVisibleMs: number | null; // tool call start → first node on screen
  timeToCompleteSceneMs: number | null;
  lastModifyMs: number | null;
  interruptionResponseMs: number | null; // interruption detected → next assistant transcript delta
  generationModelMs: number | null;
  log: string[];
}

/** Canonical scene state + async job manager. Framework-agnostic (useSyncExternalStore friendly). */
export class ArStore {
  private state: SceneState = emptyState();
  readonly clock: SimClock = { time: 0, speed: 1, paused: false };
  private listeners = new Set<() => void>();
  private seq = 0;
  private jobs = new Map<number, Job>();
  activity: Activity = 'idle';
  metrics: Metrics = { fps: 0, timeToFirstAudioMs: null, timeToFirstVisibleMs: null, timeToCompleteSceneMs: null, lastModifyMs: null, interruptionResponseMs: null, generationModelMs: null, log: [] };
  lastVision: { text: string; at: number; thumb?: string } | null = null;
  notice: string | null = null;
  private snapshot = { state: this.state, activity: this.activity, metrics: this.metrics, lastVision: this.lastVision, notice: this.notice };

  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getSnapshot = () => this.snapshot;
  private emit() {
    this.snapshot = { state: this.state, activity: this.activity, metrics: this.metrics, lastVision: this.lastVision, notice: this.notice };
    this.listeners.forEach((l) => l());
  }
  get current(): SceneState { return this.state; }
  describe(): string { return describeState(this.state); }

  log(msg: string) { this.metrics = { ...this.metrics, log: [...this.metrics.log.slice(-40), `${new Date().toISOString().slice(11, 23)} ${msg}`] }; this.emit(); }
  setMetric<K extends keyof Metrics>(k: K, v: Metrics[K]) { this.metrics = { ...this.metrics, [k]: v }; this.emit(); }
  setNotice(n: string | null) { this.notice = n; this.emit(); }
  setVision(v: ArStore['lastVision']) { this.lastVision = v; this.emit(); }

  /* ── jobs ─────────────────────────────────────────────────────────── */
  beginJob(kind: Job['kind'], request: string): Job {
    // Latest request wins: a new scene supersedes ALL pending generation work; a new patch supersedes older patches.
    for (const j of this.jobs.values()) if (kind === 'scene' ? j.kind !== 'vision' : j.kind === 'patch') this.cancelJob(j, `superseded by newer ${kind} request`);
    const job: Job = { id: ++this.seq, kind, request, startedAt: performance.now(), epoch: this.state.epoch, abort: new AbortController(), cancelled: false };
    this.jobs.set(job.id, job);
    this.refreshActivity();
    this.log(`job#${job.id} ${kind} started: ${request.slice(0, 60)}`);
    return job;
  }
  private cancelJob(j: Job, why: string) { j.cancelled = true; j.abort.abort(); this.jobs.delete(j.id); this.log(`job#${j.id} cancelled (${why})`); }
  cancelAll(why: string) { for (const j of [...this.jobs.values()]) this.cancelJob(j, why); this.refreshActivity(); }
  isStale(job: Job): boolean {
    if (job.cancelled || !this.jobs.has(job.id)) return true;
    return job.kind === 'patch' && job.epoch !== this.state.epoch; // scene replaced/cleared since the patch was requested
  }
  endJob(job: Job) { this.jobs.delete(job.id); this.refreshActivity(); }
  private refreshActivity() {
    const kinds = [...this.jobs.values()].map((j) => j.kind);
    this.activity = kinds.includes('scene') ? 'generating' : kinds.includes('patch') ? 'updating' : kinds.includes('vision') ? 'inspecting' : 'idle';
    this.emit();
  }
  pendingJobs(): number { return this.jobs.size; }

  /* ── scene mutations ──────────────────────────────────────────────── */
  loadValidated(def: unknown, request: string, job: Job) {
    const v = validateScene(def);
    if (!v.scene) return { ok: false as const, issues: v.issues };
    this.state = loadScene(this.state, v.scene, request);
    this.clock.time = 0;
    this.setMetric('timeToCompleteSceneMs', Math.round(performance.now() - job.startedAt));
    this.emit();
    return { ok: true as const, issues: v.issues };
  }
  /** Streaming start: replace the scene with an empty shell (title/parameters/lights) → bumps epoch. */
  beginScene(head: Record<string, unknown>, request: string): boolean {
    const { head: h, issues } = sanitizeHead(head);
    if (issues.length) this.log(`scene header: ${issues.length} item(s) dropped`);
    this.state = loadScene(this.state, { ...h, parameters: h.parameters ?? [], lights: h.lights ?? [], nodes: [] }, request);
    this.clock.time = 0;
    this.emit();
    return true;
  }
  apply(ops: unknown[]) {
    const r = applyOps(this.state, ops);
    this.state = r.state;
    if (r.state.playback) { this.clock.speed = r.state.playback.speed; this.clock.paused = r.state.playback.paused; }
    this.emit();
    return r.report;
  }
  clear() { this.cancelAll('scene cleared'); this.state = clearScene(this.state); this.clock.time = 0; this.emit(); }
  setParameter(id: string, value: number) { return this.apply([{ op: 'set_parameter', id, value }]); }
}
