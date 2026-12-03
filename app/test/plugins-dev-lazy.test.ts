/**
 * Nothing of dev mode loads unless it is used (ADR 0137 D11, B859): outside its own folder the
 * renderer reaches `components/plugins/dev/` only through `import()` (its chunks) or
 * `import type` (erased), so first paint carries none of it.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const renderer = join(import.meta.dirname, '..', 'src', 'renderer', 'src');
const devFolder = join(renderer, 'components', 'plugins', 'dev');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return path === devFolder ? [] : sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('dev mode’s chunks', () => {
  it('are reached from the rest of the renderer only by import() or import type', () => {
    const reached: string[] = [];
    for (const file of sources(renderer)) {
      const text = readFileSync(file, 'utf8');
      // Static imports and re-exports naming the dev folder, other than `import type`.
      const statics = text.matchAll(
        /^\s*(import|export)\s+(?!type\s)[^;]*?from\s+['"]([^'"]*plugins\/dev\/[^'"]*|\.\/dev\/[^'"]*)['"]/gms,
      );
      for (const match of statics) reached.push(`${relative(renderer, file)}: ${match[2]}`);
      if (/import\(\s*['"][^'"]*\/dev\//.test(text))
        reached.push(`${relative(renderer, file)}: import()`);
    }
    expect(reached.sort()).toEqual([
      'components/plugins/PluginsPage.tsx: import()',
      'main.tsx: import()',
    ]);
  });
});
