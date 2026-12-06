import { defineConfig } from 'vitest/config';

/**
 * Files that need their own module graph (B756): `drawn-art.test.ts` mocks the art module, which
 * a file run before it in the same worker would already have loaded for real. Every other file
 * shares its worker's modules (`isolate: false`, about a third of the package's time is import).
 * A new file with `vi.mock`, `vi.stubGlobal` or the like belongs in this list.
 */
const ISOLATED = ['test/drawn-art.test.ts', 'test/art-lazy.test.ts'];

export default defineConfig({
  test: {
    environment: 'node',
    // The library's tests draw every art recipe in every colour and build all 265 starters and
    // examples: genuinely heavy work that ran 5.6 to 5.9 s per test on a loaded CI runner
    // (2026-11-23), past Vitest's 5 s default, while taking 1 to 2 s here. As the app does (15 s).
    testTimeout: 30_000,
    projects: [
      { extends: true, test: { name: 'isolated', include: ISOLATED, isolate: true } },
      {
        extends: true,
        test: { name: 'shared', include: ['test/**/*.test.ts'], exclude: ISOLATED, isolate: false },
      },
    ],
  },
});
