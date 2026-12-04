/**
 * The Try it simulation stays out of first paint (B867b): `liveviews/view-prefs.ts` and
 * `showcase/drawn-still.ts` are loaded by the first paint, and each once reached `@msm/sim`
 * (about 494 kB) through one small export of a module that imports it. They take those exports
 * from leaves that import nothing at run time.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const renderer = join(import.meta.dirname, '..', 'src', 'renderer', 'src');
const read = (path: string): string => readFileSync(join(renderer, path), 'utf8');

/** The module specifiers a file imports or re-exports at run time (not `import type`). */
function runtimeImports(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(/^\s*(?:import|export)\s+(?!type\s)[^;]*?from\s+'([^']+)'/gms))
    out.push(match[1] as string);
  for (const match of text.matchAll(/^import\s+'([^']+)'/gm)) out.push(match[1] as string);
  return out;
}

describe('the simulation and first paint', () => {
  it('the view preferences take the situation fields from the leaf', () => {
    const imports = runtimeImports(read('liveviews/view-prefs.ts'));
    expect(imports).toContain('./frame/situation-fields');
    expect(imports).not.toContain('./frame/situations');
  });

  it('the drawn stills take the namespace from the leaf', () => {
    const imports = runtimeImports(read('showcase/drawn-still.ts'));
    expect(imports).toContain('./namespace');
    expect(imports).not.toContain('./clip');
  });

  it('the leaves import nothing at run time', () => {
    expect(runtimeImports(read('liveviews/frame/situation-fields.ts'))).toEqual([]);
    expect(runtimeImports(read('showcase/namespace.ts'))).toEqual([]);
  });
});
