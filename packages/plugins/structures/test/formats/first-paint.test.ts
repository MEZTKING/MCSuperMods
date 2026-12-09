/**
 * First paint stays as it was (ADR 0145 D14): the formats are a subpath for the app's main
 * process and its worker. Nothing a window loads at its start may pull them in, so no source
 * the renderer can reach imports the subpath for its values; a type import costs nothing and a
 * dynamic `import()` is a chunk of its own. Also here, since it reads the same sources: the list
 * of the folder's problem codes is complete.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const SUBPATH = '@msm/plugin-structures/formats';

function sources(dir: string, out: string[] = []): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of names) {
    if (name === 'node_modules' || name === 'dist' || name === 'out' || name.startsWith('.'))
      continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx|mts|js|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

/** The static imports and re-exports of a source that bring values, as `[specifier]`. */
function valueImports(text: string): string[] {
  const out: string[] = [];
  const statement =
    /(?:^|[\n;])\s*(?:import|export)\s+(?!type\b)[^;'"]*?\bfrom\s*['"]([^'"]+)['"]/g;
  for (const match of text.matchAll(statement)) out.push(match[1] as string);
  for (const match of text.matchAll(/(?:^|[\n;])\s*import\s*['"]([^'"]+)['"]/g))
    out.push(match[1] as string);
  return out;
}

const shown = (path: string) => relative(root, path).split(sep).join('/');

describe('first paint', () => {
  it('recognises a value import, and lets types and lazy imports be', () => {
    expect(valueImports(`import { readSchem } from '${SUBPATH}';`)).toEqual([SUBPATH]);
    expect(valueImports(`import {\r\n  type A,\r\n  b,\r\n} from "${SUBPATH}";`)).toEqual([
      SUBPATH,
    ]);
    expect(valueImports(`const a = 1;\nexport * from '${SUBPATH}';`)).toEqual([SUBPATH]);
    expect(valueImports(`import '${SUBPATH}';`)).toEqual([SUBPATH]);
    expect(valueImports(`import type { CopiedBlocks } from '${SUBPATH}';`)).toEqual([]);
    expect(valueImports(`export type { CopiedBlocks } from '${SUBPATH}';`)).toEqual([]);
    expect(valueImports(`const formats = await import('${SUBPATH}');`)).toEqual([]);
  });

  it('is not reached from the plugin itself: nothing outside formats/ imports the folder', () => {
    const src = join(root, 'packages/plugins/structures/src');
    const formats = join(src, 'formats') + sep;
    const offenders = sources(src)
      .filter((path) => !path.startsWith(formats))
      .filter((path) =>
        valueImports(readFileSync(path, 'utf8')).some((specifier) =>
          /^(\.\.?\/)+(.*\/)?formats(\/|$)/.test(specifier),
        ),
      )
      .map(shown);
    expect(offenders).toEqual([]);
    // And the folder itself takes nothing from the window's side of the plugin but the pure
    // block state parser.
    const taken = new Set<string>();
    for (const path of sources(formats)) {
      for (const specifier of valueImports(readFileSync(path, 'utf8'))) {
        if (specifier.startsWith('../')) taken.add(specifier);
      }
    }
    expect([...taken]).toEqual(['../nbt/block-state']);
  });

  it('is not reached from the window: no source the renderer can load imports the subpath for values', () => {
    const places = [
      'app/src/renderer',
      'app/src/preload',
      ...readdirSync(join(root, 'packages')).map((name) => `packages/${name}`),
    ];
    const formats = join(root, 'packages/plugins/structures/src/formats') + sep;
    const offenders: string[] = [];
    let read = 0;
    for (const place of places) {
      for (const path of sources(join(root, place))) {
        if (path.startsWith(formats) || /[\\/]test[\\/]/.test(path)) continue;
        read += 1;
        const text = readFileSync(path, 'utf8');
        if (!text.includes(SUBPATH)) continue;
        if (valueImports(text).includes(SUBPATH)) offenders.push(shown(path));
      }
    }
    expect(read).toBeGreaterThan(500);
    expect(offenders).toEqual([]);
  });
});

describe('the problem codes', () => {
  it('are all in the list the table of plain words is made from', async () => {
    const { FORMAT_PROBLEM_CODES } = await import('../../src/formats/index');
    const raised = new Set<string>();
    for (const path of sources(join(root, 'packages/plugins/structures/src/formats'))) {
      if (path.endsWith('codes.ts')) continue;
      for (const match of readFileSync(path, 'utf8').matchAll(/'(structures\.[a-z-]+)'/g)) {
        raised.add(match[1] as string);
      }
    }
    expect([...raised].sort()).toEqual([...FORMAT_PROBLEM_CODES].sort());
    expect(new Set(FORMAT_PROBLEM_CODES).size).toBe(FORMAT_PROBLEM_CODES.length);
  });
});
