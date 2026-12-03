import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'tsup';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = new URL('../', import.meta.url).pathname;
const OUT = mkdtempSync(join(tmpdir(), 'msm-plugin-api-dts-'));

afterAll(() => rmSync(OUT, { recursive: true, force: true }));

/** Names of DOM, worker and Node types that must not appear in the published declarations. */
const FORBIDDEN = [
  'HTMLElement',
  'Document',
  'Window',
  'Node\\.js',
  'NodeJS',
  'Buffer',
  'OffscreenCanvas',
  'CanvasRenderingContext2D',
  'WebGL2RenderingContext',
  'ImageBitmap',
  'Blob',
  'File',
  'MessagePort',
  'Worker',
  'Request',
  'Response',
  'Headers',
  'ReadableStream',
  'AbortSignal',
  'EventTarget',
  'Event',
  'URL',
  'React',
  'JSX',
];

describe('the published declarations', () => {
  it('carry no Node or DOM type', { timeout: 120_000 }, async () => {
    await build({
      entry: { index: join(ROOT, 'src/index.ts') },
      format: ['esm'],
      dts: { only: true },
      outDir: OUT,
      tsconfig: join(ROOT, 'tsconfig.build.json'),
      platform: 'neutral',
      silent: true,
      config: false,
    });
    const text = readFileSync(join(OUT, 'index.d.ts'), 'utf8');
    // Comments may name anything; only the code counts.
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).toContain('interface PluginContext');
    expect(code).toContain('type ViewNode');
    // `import(file, namespace)` is the Importer method; an import statement is not allowed.
    expect(code).not.toMatch(/^\s*import\s+(?:type\s+)?[{*\w]/m);
    expect(code).not.toMatch(/\/\/\/\s*<reference/);
    const found = FORBIDDEN.filter((name) => new RegExp(`\\b${name}\\b`).test(code));
    expect(found).toEqual([]);
  });
});
