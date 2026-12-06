// B920 spike: runs flows.spike.ts with the library package's dependencies (never part of the repo's tests).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { root: import.meta.dirname, include: ['*.spike.ts'] },
});
