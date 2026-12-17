import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as template from '../../src/template/index';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '../../src');

/** Every file `from` reaches through relative imports, and every package it imports. */
function reach(from: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const visit = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/(?:import|export)[^'"]*?from\s+'([^']+)'/g)) {
      const spec = match[1] as string;
      if (spec.startsWith('.')) visit(`${resolve(dirname(file), spec)}.ts`);
      else packages.add(spec);
    }
  };
  visit(from);
  return { files, packages };
}

describe('the subpath @msm/core/template (ADR 0161 D-b)', () => {
  it("is exported by the package and does not pull @msm/core's index", () => {
    const manifest = JSON.parse(readFileSync(resolve(here, '../../package.json'), 'utf8')) as {
      exports: Record<string, { default: string }>;
    };
    expect(manifest.exports['./template']?.default).toBe('./src/template/index.ts');
    const { files, packages } = reach(resolve(src, 'template/index.ts'));
    expect(files.has(resolve(src, 'index.ts'))).toBe(false);
    expect([...files].map((file) => file.slice(src.length + 1)).sort()).toEqual([
      'serialise/stable-json.ts',
      'template/catalogue.ts',
      'template/entries.ts',
      'template/format.ts',
      'template/index.ts',
      'template/limits.ts',
      'template/placeholders.ts',
    ]);
    expect([...packages].sort()).toEqual(['@msm/plugin-api']);
  });

  it('is not exported from the index, so it stays out of first paint', () => {
    const index = readFileSync(resolve(src, 'index.ts'), 'utf8');
    expect(index).not.toMatch(/template/);
    expect(typeof template.toPlaceholders).toBe('function');
  });
});
