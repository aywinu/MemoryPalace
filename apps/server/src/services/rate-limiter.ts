/**
 * Fixed-window, in-memory limiter for GPT-Live session creation.
 *
 * Bounds credit spend per client IP and in total. It is NOT authentication:
 * a determined caller can rotate IPs, and limits reset on server restart.
 * Before a public deploy, pair it with real app auth (docs/DEPLOYMENT.md).
 */
export interface RateLimitOptions {
  perClient: number;
  global: number;
  windowMs: number;
  now?: () => number;
}

export type RateLimitDecision = { allowed: true } | { allowed: false; scope: 'client' | 'global'; retryAfterSeconds: number };

interface Window {
  start: number;
  count: number;
}

export class FixedWindowRateLimiter {
  private readonly clients = new Map<string, Window>();
  private global: Window = { start: 0, count: 0 };
  private readonly now: () => number;

  constructor(private readonly options: RateLimitOptions) {
    this.now = options.now ?? Date.now;
  }

  /** Counts the attempt if allowed; a refused attempt does not consume quota. */
  take(clientKey: string): RateLimitDecision {
    const now = this.now();
    this.global = this.fresh(this.global, now);
    const client = this.fresh(this.clients.get(clientKey), now);

    if (client.count >= this.options.perClient) return this.refuse('client', client, now);
    if (this.global.count >= this.options.global) return this.refuse('global', this.global, now);

    client.count += 1;
    this.global.count += 1;
    this.clients.set(clientKey, client);
    this.prune(now);
    return { allowed: true };
  }

  private fresh(window: Window | undefined, now: number): Window {
    return window && now - window.start < this.options.windowMs ? window : { start: now, count: 0 };
  }

  private refuse(scope: 'client' | 'global', window: Window, now: number): RateLimitDecision {
    return { allowed: false, scope, retryAfterSeconds: Math.max(1, Math.ceil((window.start + this.options.windowMs - now) / 1000)) };
  }

  /** Keeps memory bounded: drop expired client windows once the map grows. */
  private prune(now: number): void {
    if (this.clients.size < 1000) return;
    for (const [key, window] of this.clients) if (now - window.start >= this.options.windowMs) this.clients.delete(key);
  }
}
