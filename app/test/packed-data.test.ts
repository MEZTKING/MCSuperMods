import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { dropTypeScriptLibs } from '../monaco-trims';
import {
  PACKED_DATA_MODULES,
  PACKED_SOURCE_HINT,
  packedDataModule,
  packedLibFileMapSource,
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
      './questions.json',
      './keywords.json',
    ]) {
      expect(PACKED_SOURCE_HINT.test(specifier), specifier).toBe(true);
    }
    expect(PACKED_SOURCE_HINT.test('./target')).toBe(false);
  });

  it('packs the library search questions and keywords, whose modules keep their exports', async () => {
    const search = join(ROOT, 'packages', 'plugins', 'library', 'src', 'search');
    for (const name of ['questions', 'keywords']) {
      const file = join(search, `${name}.json`);
      expect(packedDataModule(file, '')?.form, name).toBe('json');
    }
    const questions = await import(join(search, 'questions.ts'));
    const keywords = await import(join(search, 'keywords.ts'));
    const questionsData = JSON.parse(readFileSync(join(search, 'questions.json'), 'utf8'));
    const keywordsData = JSON.parse(readFileSync(join(search, 'keywords.json'), 'utf8'));
    expect(questions.GAME_TYPE_QUESTIONS_2).toEqual(questionsData.gameTypes2);
    expect(questions.QUESTIONS).toEqual({
      ...questionsData.starters,
      ...questionsData.gameTypes2,
      ...questionsData.gameTypes3,
    });
    expect(keywords.REDSTONE_SHOWROOM_KEYWORDS).toEqual(keywordsData.redstoneShowroom);
    expect(keywords.REDSTONE_CONTRAPTION_KEYWORDS).toEqual(keywordsData.redstoneContraptions);
    expect(keywords.KEYWORDS).toEqual({
      ...keywordsData.starters,
      ...keywordsData.gameTypes2,
      ...keywordsData.gameTypes3,
    });
  });

  it('packs a TypeScript lib files module to the same libFileMap', () => {
    const code = [
      'const libFileMap = {};',
      'libFileMap["lib.a.d.ts"] = \'interface A { b: "c" }\\nline \\\'two\\\'\';',
      'libFileMap["lib.b.d.ts"] = `x\ny`;',
      '',
      'export { libFileMap };',
      '',
    ].join('\n');
    const source = packedLibFileMapSource(code, '/p.ts');
    expect(source).toContain('export const libFileMap = packed.libFileMap;');
    expect(unpackJson(packedLiteral(source))).toEqual({
      libFileMap: { 'lib.a.d.ts': 'interface A { b: "c" }\nline \'two\'', 'lib.b.d.ts': 'x\ny' },
    });
    expect(() => packedLibFileMapSource('const libFileMap = {};', '/p.ts')).toThrow(/end with/);
    expect(() =>
      packedLibFileMapSource('const libFileMap = { a: 1 };\nexport { libFileMap };', '/p.ts'),
    ).toThrow(/not text/);
  });

  it("packs Monaco's TypeScript libs, after the host libs are dropped, to the same texts", async () => {
    const file = join(
      ROOT,
      'app/node_modules/monaco-editor/esm/vs/languages/features/typescript/lib/lib.js',
    );
    const code = dropTypeScriptLibs(readFileSync(file, 'utf8'));
    const { libFileMap } = (await import(file)) as { libFileMap: Record<string, string> };
    const packed = unpackJson(packedLiteral(packedLibFileMapSource(code, '/p.ts'))) as {
      libFileMap: Record<string, string>;
    };
    expect(Object.keys(packed.libFileMap).length).toBeGreaterThan(50);
    for (const [name, text] of Object.entries(packed.libFileMap)) {
      expect(text, name).toBe(libFileMap[name]);
    }
    expect(packed.libFileMap['lib.dom.d.ts']).toBeUndefined();
  });
});
