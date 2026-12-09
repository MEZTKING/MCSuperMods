// For the child processes of limits.test.ts, which run the formats' TypeScript sources in plain
// Node (its own type stripping) under a small heap: MSM's sources import each other without a
// file extension, so a relative import that does not resolve is tried again with `.ts`.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.') && !specifier.endsWith('.ts')) {
        return nextResolve(`${specifier}.ts`, context);
      }
      throw error;
    }
  },
});
