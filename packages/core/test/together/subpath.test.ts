import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as together from '../../src/together/index';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '../../src');

/** Every file `from` reaches through relative imports that stay in the code, and every package. */
function reach(from: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const visit = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/(?:import|export)(\s+type\b)?[^'"]*?from\s+'([^']+)'/g)) {
      if (match[1] !== undefined) continue; // A type import leaves nothing in the bundle.
      const spec = match[2] as string;
      if (spec.startsWith('.')) visit(`${resolve(dirname(file), spec)}.ts`);
      else packages.add(spec);
    }
  };
  visit(from);
  return { files, packages };
}

describe('the subpath @msm/core/together (ADR 0162 D-b)', () => {
  it("is exported by the package and does not pull @msm/core's index", () => {
    const manifest = JSON.parse(readFileSync(resolve(here, '../../package.json'), 'utf8')) as {
      exports: Record<string, { default: string }>;
    };
    expect(manifest.exports['./together']?.default).toBe('./src/together/index.ts');
    const { files, packages } = reach(resolve(src, 'together/index.ts'));
    expect(files.has(resolve(src, 'index.ts'))).toBe(false);
    expect([...files].map((file) => file.slice(src.length + 1)).sort()).toEqual([
      'commands/json-pointer.ts',
      'fs/paths.ts',
      'history/paths.ts',
      'io/layout.ts',
      'model/element-ref.ts',
      'model/resource-location.ts',
      'together/address.ts',
      'together/files.ts',
      'together/holds.ts',
      'together/index.ts',
      'together/limits.ts',
      'together/messages.ts',
      'together/order.ts',
      'together/pending.ts',
      'together/validate.ts',
    ]);
    expect([...packages].sort()).toEqual(['@msm/plugin-api', 'immer']);
  });

  it('is not exported from the index, so it stays out of first paint', () => {
    const index = readFileSync(resolve(src, 'index.ts'), 'utf8');
    expect(index).not.toMatch(/together/);
    expect(typeof together.address).toBe('function');
  });
});
