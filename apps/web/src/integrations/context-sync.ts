/**
 * Keeps the live agent's picture of the app current without flooding it.
 *
 * A push happens only when the *world/location* part of the context changes
 * (navigation, creating/renaming palaces or rooms, room status). Scene edits
 * are deliberately excluded from the change check: they are reported through
 * tool results, and pushing on every spawn would flood the session. When a
 * push does happen it carries the full snapshot, scene included.
 */
export interface ContextSyncOptions {
  /** Subscribe to world/location changes; returns an unsubscribe function. */
  subscribe: (listener: () => void) => () => void;
  /** Stable string that changes only when world/location context changes. */
  key: () => string;
  /** Full context text to send. */
  snapshot: () => string;
  push: (note: string) => void;
  debounceMs?: number;
}

export function createContextSync(options: ContextSyncOptions): { dispose(): void } {
  const wait = options.debounceMs ?? 250;
  let lastKey = options.key();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const check = () => {
    timer = null;
    const key = options.key();
    if (key === lastKey) return;
    lastKey = key;
    options.push(options.snapshot());
  };

  const unsubscribe = options.subscribe(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(check, wait);
  });

  return {
    dispose() {
      unsubscribe();
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
