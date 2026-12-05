import { defineConfig } from 'vitest/config';

// The typings tests run the TypeScript compiler over whole scripts; under a full parallel
// test run they take several times longer than alone, so the default 5 s timeout flakes.
// `isolate: false` (B756): the files share their worker's modules (no file mocks or stubs
// anything; three shuffled runs passed). A file that adds `vi.mock`, `vi.stubGlobal` or the
// like needs an isolated project, as `@msm/plugin-library` has for `drawn-art.test.ts`.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
    isolate: false,
  },
});
