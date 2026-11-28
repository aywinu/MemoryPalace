import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createContextSync } from './context-sync';

describe('createContextSync', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup() {
    let key = 'world';
    let listener = () => {};
    const push = vi.fn();
    const sync = createContextSync({
      subscribe: (l) => ((listener = l), () => {}),
      key: () => key,
      snapshot: () => `ctx:${key}`,
      push,
      debounceMs: 100,
    });
    return { sync, push, notify: () => listener(), setKey: (k: string) => (key = k) };
  }

  it('pushes once after a burst of changes, with the latest snapshot', () => {
    const { push, notify, setKey } = setup();
    setKey('a');
    notify();
    setKey('b');
    notify();
    vi.advanceTimersByTime(100);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('ctx:b');
  });

  it('does not push when the context key is unchanged (e.g. scene-only edits)', () => {
    const { push, notify } = setup();
    notify();
    notify();
    vi.advanceTimersByTime(500);
    expect(push).not.toHaveBeenCalled();
  });

  it('does not push again for the same key and stops after dispose', () => {
    const { sync, push, notify, setKey } = setup();
    setKey('a');
    notify();
    vi.advanceTimersByTime(100);
    notify();
    vi.advanceTimersByTime(100);
    expect(push).toHaveBeenCalledTimes(1);
    setKey('c');
    notify();
    sync.dispose();
    vi.advanceTimersByTime(500);
    expect(push).toHaveBeenCalledTimes(1);
  });
});
