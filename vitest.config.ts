import { defineConfig } from 'vitest/config';

// One root Vitest run covers every workspace. All current tests are pure
// TypeScript (schemas, reducers, queues, routing) and run in Node.
export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.ts'],
    environment: 'node',
  },
});
