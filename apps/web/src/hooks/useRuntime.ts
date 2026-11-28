import { useEffect, useState } from 'react';
import { createRuntime, type Runtime } from '../integrations/runtime';

// One runtime per page — survives React StrictMode's double effects.
let runtimePromise: Promise<Runtime> | null = null;
export function getRuntime(): Promise<Runtime> {
  runtimePromise ??= createRuntime();
  return runtimePromise;
}

export function useRuntime(): { runtime: Runtime | null; error: Error | null } {
  const [runtime, setRuntime] = useState<Runtime | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    let alive = true;
    getRuntime().then(
      (value) => alive && setRuntime(value),
      (reason: unknown) => alive && setError(reason instanceof Error ? reason : new Error(String(reason))),
    );
    return () => {
      alive = false;
    };
  }, []);
  return { runtime, error };
}
