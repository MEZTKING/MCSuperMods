import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PACKED_DATA_MODULES,
  PACKED_SOURCE_HINT,
  packedDataModule,
  packedModuleSource,
  packText,
} from '../packed-data';
import { unpackJson, unpackText } from '../src/renderer/src/packed-data';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** The base64 text a packed module's source unpacks. */
function packedLiteral(source: string): string {
  const match = /unpackJson\("([A-Za-z0-9+/=]+)"\)/.exec(source);
  if (match === null) throw new Error('No packed literal');
  return match[1] as string;
}

/** Every file under the repository's source folders, as paths from the root. */
function sourceFiles(): string[] {
  const files: string[] = [join(ROOT, 'CHANGELOG.md')];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === 'dist' || name === 'test') continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk(join(ROOT, 'packages'));
  return files;
}

describe('packed data', () => {
  it('unpacks the text it packs, with characters outside ASCII', () => {
    const text = 'Plain words — “quoted”, café, 漢字\n'.repeat(50);
    expect(unpackText(packText(text))).toBe(text);
  });

  it('writes a module that exports the same names and values', () => {
    const exports = {
      default: { a: [1, 'two', null], b: { c: true } },
      NAME: 'x',
      TABLE: { 'A.java': 'class A {}' },
    };
    const source = packedModuleSource(exports, '/renderer/src/packed-data.ts');
    expect(source.split('\n')[0]).toBe(
      'import { unpackJson } from "/renderer/src/packed-data.ts";',
    );
    expect(source).toContain('export default packed.default;');
    expect(source).toContain('export const NAME = packed.NAME;');
    expect(source).toContain('export const TABLE = packed.TABLE;');
    expect(unpackJson(packedLiteral(source))).toEqual(exports);
  });

  it('refuses an export that is not JSON or not an identifier', () => {
    expect(() => packedModuleSource({ when: new Date(0) }, '/p.ts')).toThrow(/not JSON/);
    expect(() => packedModuleSource({ 'a-b': 1 }, '/p.ts')).toThrow(/cannot export/);
  });

  it('matches a raw import only with ?raw, and the others only without a query', () => {
    expect(packedDataModule('/repo/CHANGELOG.md', 'raw')?.form).toBe('raw');
    expect(packedDataModule('/repo/CHANGELOG.md', '')).toBeUndefined();
    expect(packedDataModule('/repo/packages/schemas/mcdoc/msm/symbols.json', '')?.form).toBe(
      'json',
    );
    expect(
      packedDataModule('/repo/packages/schemas/mcdoc/msm/symbols.json', 'url'),
    ).toBeUndefined();
    expect(packedDataModule('/repo/packages/schemas/mcdoc/other.json', '')).toBeUndefined();
  });

  it('lists only files that exist, each packed to the same value', async () => {
    const files = sourceFiles();
    for (const entry of PACKED_DATA_MODULES) {
      const matched = files.filter((file) => entry.test.test(file));
      expect(matched.length, entry.test.source).toBeGreaterThan(0);
      for (const file of matched) {
        expect(existsSync(file)).toBe(true);
        let exports: Record<string, unknown>;
        if (entry.form === 'module') {
          exports = { ...((await import(file)) as Record<string, unknown>) };
        } else {
          const text = readFileSync(file, 'utf8');
          exports = { default: entry.form === 'json' ? JSON.parse(text) : text };
        }
        const source = packedModuleSource(exports, '/p.ts');
        expect(unpackJson(packedLiteral(source)), relative(ROOT, file)).toEqual(exports);
      }
    }
  });

  it('lets the specifiers the app imports the packed modules by through the first test', () => {
    for (const specifier of [
      '../../mcdoc/msm/symbols.json',
      '../../api/script-api-v1.json',
      './generated.json',
      './generated.vanilla-files.json',
      './runtime-sources.generated',
      './runtime-client-sources.generated',
      '../../../../CHANGELOG.md?raw',
    ]) {
      expect(PACKED_SOURCE_HINT.test(specifier), specifier).toBe(true);
    }
    expect(PACKED_SOURCE_HINT.test('./target')).toBe(false);
  });
});
