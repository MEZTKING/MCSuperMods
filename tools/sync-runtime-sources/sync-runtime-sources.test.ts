import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyEdits,
  CLIENT_SEAMS,
  CLIENT_SOURCES,
  generateModules,
  MOB_RENDERER_EDITS,
  MOB_RENDERER_SOURCES,
  OUTPUTS,
  OVERLAY_FILE,
  parseOverlay,
  propertyOf,
  REPO_ROOT,
  RUNTIME_JAVA,
  SCRIPT_MIXINS,
  seamsOutput,
  staleModules,
  targetOverlays,
  templateLiteral,
} from './index.ts';

const SEAMS_26_3 = 'engine-mod/src/mc/26.3/java/dev/mcsupermods/runtime';
const SEAMS_26_4 = 'engine-mod/src/mc/26.4/java/dev/mcsupermods/runtime';
const FLUID_MIXIN = 'mixin/EntityFluidMixin.java';

/** `$` and `{`, written so no linter takes it for a placeholder. */
const OPEN = '$\u007b';

describe('sync-runtime-sources', () => {
  // The committed bundle equals engine-mod's sources (B1013): regenerate with
  // `node tools/sync-runtime-sources/index.ts` after changing scripting/ or the seven Mixins.
  it('the committed modules equal what engine-mod gives', () => {
    expect(staleModules()).toEqual([]);
  });

  it("reads each target's overlay record (ADR 0157 D4, F3)", () => {
    expect(targetOverlays()).toEqual({
      'mc-26.3': { overlay: SEAMS_26_3, versionMixins: [] },
      'mc-26.4': { overlay: SEAMS_26_4, versionMixins: [FLUID_MIXIN] },
    });
    expect(() =>
      parseOverlay('x.json', '{"overlay": "engine-mod/src/main/java", "versionMixins": []}'),
    ).toThrow('x.json: overlay must be');
    expect(() =>
      parseOverlay('x.json', `{"overlay": "${SEAMS_26_4}", "versionMixins": ["../A.java"]}`),
    ).toThrow('x.json: versionMixins must be');
    expect(() => parseOverlay('x.json', `{"overlay": "${SEAMS_26_4}"}`)).toThrow(
      'x.json: expected',
    );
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

  it("cuts the mob renderer's links into the runtime, and fails when one moved (ADR 0157 D5)", () => {
    const path = 'client/vanilla/MsmVanillaRenderer.java';
    const edits = MOB_RENDERER_EDITS[path] ?? [];
    const text = readFileSync(`${REPO_ROOT}/${RUNTIME_JAVA}/${path}`, 'utf8');
    const cut = applyEdits(path, text, edits);
    for (const runtimeName of [
      'EntityComponents',
      'ClientComponents',
      'EntityDefinition',
      'MobAnimations',
      'MsmMob ',
      '.driver()',
    ]) {
      expect(cut, runtimeName).not.toContain(runtimeName);
    }
    expect(cut).toContain('import dev.mcsupermods.runtime.mob.DrawnMob;');
    expect(() =>
      applyEdits(path, text.replace('entity instanceof MsmMob mob', 'entity instanceof X'), edits),
    ).toThrow(`${path}: "entity instanceof MsmMob mob" occurs 0 time(s), not 1`);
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
      // The mob renderer's real sources: its edits must find their text.
      for (const name of MOB_RENDERER_SOURCES)
        write(
          base,
          `${RUNTIME_JAVA}/${name}`,
          readFileSync(`${REPO_ROOT}/${RUNTIME_JAVA}/${name}`, 'utf8'),
        );
      for (const name of CLIENT_SEAMS) {
        write(base, `${SEAMS_26_3}/${name}`, `package s;\nclass S {}\n`);
        write(base, `${SEAMS_26_4}/${name}`, `package t;\nclass T {}\n`);
      }
      write(base, `${SEAMS_26_4}/${FLUID_MIXIN}`, `package v;\nclass V {}\n`);
      write(
        base,
        `packages/targets/mc-26.3/${OVERLAY_FILE}`,
        JSON.stringify({ overlay: SEAMS_26_3, versionMixins: [] }),
      );
      write(
        base,
        `packages/targets/mc-26.4/${OVERLAY_FILE}`,
        JSON.stringify({ overlay: SEAMS_26_4, versionMixins: [FLUID_MIXIN] }),
      );
      // A target folder without a record has no Java generator and gets no seams.
      mkdirSync(join(base, 'packages/targets/mc-1.0/src'), { recursive: true });
      return base;
    };

    it("writes the sources sorted, the versions, the licence and each target's seams", () => {
      root = tree();
      const [sources, facts, client, seams, seams264] = generateModules(root);
      expect(client?.path).toBe(OUTPUTS.client);
      expect(client?.text).toContain(`'${CLIENT_SOURCES[0]}': \`package c;`);
      expect(client?.text).not.toContain('package s;');
      expect(seams?.path).toBe(seamsOutput('mc-26.3'));
      expect(seams?.text).toContain(`'${CLIENT_SEAMS[0]}': \`package s;`);
      expect(seams?.text).not.toContain('package v;');
      expect(seams264?.path).toBe(seamsOutput('mc-26.4'));
      expect(seams264?.text).toContain(`'${CLIENT_SEAMS[0]}': \`package t;`);
      expect(seams264?.text).toContain("'mixin/EntityFluidMixin.java': `package v;");
      expect(client?.text).toContain("'client/vanilla/MsmVanillaRenderer.java': `");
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
        seamsOutput('mc-26.4'),
      ]);
    });

    it('refuses a Mixin missing from the config', () => {
      root = tree();
      write(root, 'engine-mod/src/main/resources/msm_runtime.mixins.json', '{"mixins": []}');
      expect(() => generateModules(root)).toThrow('AdvancementMixin is not in');
    });
  });
});
