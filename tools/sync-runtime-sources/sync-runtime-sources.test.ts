import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CLIENT_SEAMS,
  CLIENT_SOURCES,
  generateModules,
  OUTPUTS,
  propertyOf,
  RUNTIME_JAVA,
  SCRIPT_MIXINS,
  SEAMS_26_3,
  seamsOutput,
  staleModules,
  templateLiteral,
} from './index.ts';

/** `$` and `{`, written so no linter takes it for a placeholder. */
const OPEN = '$\u007b';

describe('sync-runtime-sources', () => {
  // The committed bundle equals engine-mod's sources (B1013): regenerate with
  // `node tools/sync-runtime-sources/index.ts` after changing scripting/ or the seven Mixins.
  it('the committed modules equal what engine-mod gives', () => {
    expect(staleModules()).toEqual([]);
  });

  it('round-trips any text through a template literal', () => {
    const text = `a \`b\` ${OPEN}c} \\n "d" 'e'\n\tf $ { }`;
    const evaluate = new Function(`return ${templateLiteral(text)};`) as () => string;
    expect(evaluate()).toBe(text);
  });

  it('reads a properties value', () => {
    expect(propertyOf('# x\nmod_version = 1.2.3\nrhino_version=1.9.2\n', 'mod_version')).toBe(
      '1.2.3',
    );
    expect(() => propertyOf('a=1\n', 'b')).toThrow('b is missing');
  });

  describe('on a small tree', () => {
    let root: string | undefined;
    afterEach(() => {
      if (root !== undefined) rmSync(root, { recursive: true, force: true });
      root = undefined;
    });

    const write = (base: string, path: string, text: string): void => {
      mkdirSync(dirname(join(base, path)), { recursive: true });
      writeFileSync(join(base, path), text);
    };

    const tree = (): string => {
      const base = mkdtempSync(join(tmpdir(), 'msm-sync-runtime-'));
      write(
        base,
        `${RUNTIME_JAVA}/scripting/B.java`,
        `package x;\nclass B { String s = "${OPEN}a}\`"; }\n`,
      );
      write(base, `${RUNTIME_JAVA}/scripting/A.java`, 'package x;\nclass A {}\n');
      write(base, `${RUNTIME_JAVA}/scripting/notes.txt`, 'not java\n');
      for (const mixin of SCRIPT_MIXINS)
        write(base, `${RUNTIME_JAVA}/mixin/${mixin}.java`, `package m;\nclass ${mixin} {}\n`);
      write(
        base,
        'engine-mod/src/main/resources/msm_runtime.mixins.json',
        JSON.stringify({ mixins: SCRIPT_MIXINS }),
      );
      write(base, 'engine-mod/gradle.properties', 'mod_version=9.8.7\nrhino_version=1.9.2\n');
      write(base, 'LICENSE', 'MIT License\n');
      for (const name of CLIENT_SOURCES)
        write(base, `${RUNTIME_JAVA}/${name}`, `package c;\nclass C {}\n`);
      for (const name of CLIENT_SEAMS)
        write(base, `${SEAMS_26_3}/${name}`, `package s;\nclass S {}\n`);
      return base;
    };

    it("writes the sources sorted, the versions, the licence and each target's seams", () => {
      root = tree();
      const [sources, facts, client, seams] = generateModules(root);
      expect(client?.path).toBe(OUTPUTS.client);
      expect(client?.text).toContain(`'${CLIENT_SOURCES[0]}': \`package c;`);
      expect(client?.text).not.toContain('package s;');
      expect(seams?.path).toBe(seamsOutput('mc-26.3'));
      expect(seams?.text).toContain(`'${CLIENT_SEAMS[0]}': \`package s;`);
      expect(sources?.path).toBe(OUTPUTS.sources);
      expect(facts?.path).toBe(OUTPUTS.facts);
      const text = sources?.text ?? '';
      expect(text).toContain("export const RUNTIME_VERSION = '9.8.7';");
      expect(text.indexOf("'A.java'")).toBeLessThan(text.indexOf("'B.java'"));
      expect(text).not.toContain('notes.txt');
      expect(text).toContain(`\\${OPEN}a}\\\``);
      expect(facts?.text).toContain("export const RHINO_VERSION = '1.9.2';");
      expect(facts?.text).toContain('export const RUNTIME_LICENCE = `MIT License\n`;');
      expect(staleModules(root)).toEqual([
        OUTPUTS.sources,
        OUTPUTS.facts,
        OUTPUTS.client,
        seamsOutput('mc-26.3'),
      ]);
    });

    it('refuses a Mixin missing from the config', () => {
      root = tree();
      write(root, 'engine-mod/src/main/resources/msm_runtime.mixins.json', '{"mixins": []}');
      expect(() => generateModules(root)).toThrow('AdvancementMixin is not in');
    });
  });
});
