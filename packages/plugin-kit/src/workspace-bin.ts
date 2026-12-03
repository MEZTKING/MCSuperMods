#!/usr/bin/env node
/**
 * The `msm-plugin` command inside the MCSuperMods workspace, where Node runs the TypeScript
 * sources directly: `@msm/plugin-api` imports its own files without endings, as bundlers allow,
 * so module hooks that resolve those imports are registered before the command is loaded. The
 * published package runs `dist/cli.js` instead.
 *
 * @packageDocumentation
 */

import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ENDINGS = ['.ts', '/index.ts'];

registerHooks({
  resolve(specifier, context, nextResolve) {
    const parent = context.parentURL;
    if (
      parent?.startsWith('file:') === true &&
      (specifier.startsWith('./') || specifier.startsWith('../'))
    ) {
      const base = fileURLToPath(new URL(specifier, parent));
      if (!(existsSync(base) && statSync(base).isFile())) {
        for (const ending of ENDINGS) {
          const candidate = base + ending;
          if (existsSync(candidate) && statSync(candidate).isFile()) {
            return { url: pathToFileURL(candidate).href, shortCircuit: true };
          }
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const { main } = await import('./cli.ts');
process.exitCode = await main(process.argv.slice(2));
