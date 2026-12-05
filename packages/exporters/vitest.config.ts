import { defineConfig } from 'vitest/config';

// `isolate: false` (B756): the files share their worker's modules (none mocks or stubs a
// module; the files that set `TZ` or call `vi.setConfig` put them back, and three shuffled runs
// passed). A file that adds `vi.mock`, `vi.stubGlobal` or the like needs an isolated project,
// as `@msm/plugin-library` has for `drawn-art.test.ts`.
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], environment: 'node', isolate: false },
});
