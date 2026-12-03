/// <reference types="node" />
/**
 * The real sample plugin (`fixtures/sample-plugin/src`) for the plugin live view tests (B853):
 * bundled as its build's first step does (esbuild, one IIFE, as `plugins-search.test.ts`), so
 * the tests run its own `lower` and not a copy; the app's TypeScript project cannot import the
 * fixture's source directly.
 */

import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import type { Element, OutputFile, TargetFacts } from '@msm/plugin-api';

/** The part of esbuild used (resolved from the sample plugin, which depends on it). */
interface EsbuildLike {
  build(options: Record<string, unknown>): Promise<{ outputFiles: { text: string }[] }>;
}

let bundled: Promise<string> | null = null;

/** The sample plugin bundled as one IIFE calling `defineMsmPlugin`. */
export function sampleMain(): Promise<string> {
  bundled ??= (async () => {
    // A path, not `new URL`: under happy-dom `URL` is the page's, which `fileURLToPath` refuses.
    const root = `${resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../fixtures/sample-plugin')}/`;
    const require = createRequire(`${root}package.json`);
    const esbuild = require('esbuild') as EsbuildLike;
    const result = await esbuild.build({
      stdin: {
        contents: "import plugin from './src/index.ts';\ndefineMsmPlugin(plugin);\n",
        resolveDir: root,
        sourcefile: 'msm-plugin-entry.js',
        loader: 'js',
      },
      bundle: true,
      format: 'iife',
      target: 'es2022',
      platform: 'neutral',
      write: false,
      logLevel: 'silent',
    });
    return result.outputFiles[0]?.text ?? '';
  })();
  return bundled;
}

/** The sample plugin's own `lowerGreeting`, run here (not in a worker). */
export async function sampleLowerGreeting(): Promise<
  (element: Element, target: TargetFacts) => OutputFile[]
> {
  interface Captured {
    contributes: { elementKinds: { lower: (...args: unknown[]) => unknown }[] };
  }
  const captured: { plugin: Captured | null } = { plugin: null };
  runInNewContext(await sampleMain(), {
    TextEncoder,
    defineMsmPlugin: (given: Captured) => {
      captured.plugin = given;
    },
  });
  const kind = captured.plugin?.contributes.elementKinds[0];
  if (kind === undefined) throw new Error('The sample plugin has no kind.');
  return (element, target) => kind.lower(element, target) as OutputFile[];
}
