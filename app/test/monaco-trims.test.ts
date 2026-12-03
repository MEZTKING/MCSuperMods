import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  dropTypeScriptLibs,
  dropWorkersImports,
  HOST_TS_LIBS,
  MONACO_TS_LIB_MODULE,
  MONACO_WORKERS_MODULE,
  UNUSED_WORKERS_IMPORTS,
} from '../monaco-trims';

const require = createRequire(import.meta.url);

/**
 * The script editor's curated libs, as `SCRIPT_LIBS` in
 * `src/renderer/src/components/script-editor/monaco-typescript.ts` names them (ADR 0032 D5;
 * that module is in the web project, which this test is not).
 */
const SCRIPT_LIBS = [
  'es2015',
  'es2016.array.include',
  'es2017.object',
  'es2017.string',
  'es2018.regexp',
];

/** The lib file map a `lib.js` text defines, by running it without its `export` line. */
function libFileMapOf(code: string): Record<string, string> {
  const body = code.replace(/\nexport \{ libFileMap \};\s*$/, '\n');
  return new Function(`${body}\nreturn libFileMap;`)() as Record<string, string>;
}

describe('dropTypeScriptLibs', () => {
  const path = require.resolve('monaco-editor/languages/features/typescript/lib/lib.js');
  const code = readFileSync(path, 'utf8');

  it('matches the module path it is applied to', () => {
    expect(MONACO_TS_LIB_MODULE.test(path)).toBe(true);
  });

  it('removes only the host libs and keeps every other lib byte for byte', () => {
    const before = libFileMapOf(code);
    const after = libFileMapOf(dropTypeScriptLibs(code));
    for (const lib of HOST_TS_LIBS) {
      expect(before[lib]).toBeTypeOf('string');
      expect(after[lib]).toBeUndefined();
    }
    const kept = Object.keys(before).filter((name) => !HOST_TS_LIBS.includes(name));
    expect(Object.keys(after).sort()).toEqual(kept.sort());
    for (const name of kept) expect(after[name]).toBe(before[name]);
  });

  it('keeps the script libs and what they reference', () => {
    const after = libFileMapOf(dropTypeScriptLibs(code));
    const pending = SCRIPT_LIBS.map((lib) => `lib.${lib}.d.ts`);
    const seen = new Set<string>();
    while (pending.length > 0) {
      const name = pending.pop() as string;
      if (seen.has(name)) continue;
      seen.add(name);
      const text = after[name];
      expect(text, name).toBeTypeOf('string');
      for (const match of (text as string).matchAll(/<reference lib="([^"]+)"/g)) {
        pending.push(`lib.${match[1]}.d.ts`);
      }
    }
    expect(seen.has('lib.es5.d.ts')).toBe(true);
  });

  it('throws when a lib is missing', () => {
    expect(() => dropTypeScriptLibs(code, ['lib.nothing.d.ts'])).toThrow(/lib\.nothing\.d\.ts/);
  });
});

describe('dropWorkersImports', () => {
  const path = require.resolve('monaco-editor/internal/common/workers.js');
  const code = readFileSync(path, 'utf8');

  it('matches the module path it is applied to', () => {
    expect(MONACO_WORKERS_MODULE.test(path)).toBe(true);
  });

  it('removes exactly the unused import lines', () => {
    const after = dropWorkersImports(code);
    for (const imported of UNUSED_WORKERS_IMPORTS) {
      expect(code).toContain(`import '${imported}';`);
      expect(after).not.toContain(imported);
    }
    const removed = code.split('\n').filter((line) => !after.split('\n').includes(line));
    expect(removed).toEqual(UNUSED_WORKERS_IMPORTS.map((imported) => `import '${imported}';`));
    expect(after).toContain('function createWebWorker(opts)');
  });

  it('throws when an import is missing', () => {
    expect(() => dropWorkersImports(code, ['../nothing.js'])).toThrow(/nothing\.js/);
  });
});
