/**
 * A script of the project's own on a Paper server (B1109, ADR 0144 A8): `session/paper-script`
 * over the real TypeScript service (main; TypeScript in Node), as the app's IPC serves it.
 *
 * The engine holds the Paper typings itself, the file the scripting plugin generates
 * (`packages/plugins/scripting/api/msm-runtime-paper.d.ts`), and checks against them when asked
 * by name (`PAPER_TYPINGS_REQUEST`). The names a script uses beyond them come back as the Script
 * API names them, in source order; a mistake the script makes under `msm-runtime.d.ts` too says
 * nothing about Paper.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Element, Project, ResourceLocation } from '@msm/core';
import { MSM_RUNTIME_TYPINGS, SCRIPT_KIND } from '@msm/plugin-scripting';
import { describe, expect, it } from 'vitest';
import { createScriptingService } from '../src/main/platform/scripting';
import {
  createScriptingEngine,
  PAPER_TYPINGS,
  TYPINGS_KEPT,
} from '../src/main/platform/scripting-engine';
import {
  PAPER_SCRIPT_RUNS,
  paperOutsideName,
  paperScriptLine,
  paperScriptOutside,
} from '../src/renderer/src/session/paper-script';
import type { ScriptingChecker } from '../src/renderer/src/session/scripting-problems';
import { PAPER_TYPINGS_REQUEST } from '../src/shared/paper-typings';

const scripting: ScriptingChecker = createScriptingService();

const GOLDEN = join(
  import.meta.dirname,
  '..',
  '..',
  'packages',
  'plugins',
  'scripting',
  'api',
  'msm-runtime-paper.d.ts',
);

const outside = (lines: string[], name = 'msm/demo/script/greet.ts') =>
  paperScriptOutside(scripting, lines.join('\n'), name, MSM_RUNTIME_TYPINGS);

const HEAD = 'import { msm } from "msm:runtime";';

describe('scripting engine: the Paper typings', () => {
  const source = [HEAD, 'msm.log.info("hello");', 'msm.log.error("oh");'].join('\n');

  it('holds the file the scripting plugin generates', () => {
    // CRLF on a Windows checkout is the checkout's, not the generator's.
    expect(PAPER_TYPINGS).toBe(readFileSync(GOLDEN, 'utf8').replaceAll('\r\n', '\n'));
    expect(PAPER_TYPINGS).toContain('declare module "msm:runtime"');
  });

  it('checks against them when asked by name', () => {
    const engine = createScriptingEngine();
    const asked = engine.check(source, 'a.ts', PAPER_TYPINGS_REQUEST);
    expect(asked.map((diagnostic) => diagnostic.message)).toEqual([
      expect.stringContaining("Property 'info' does not exist on type 'MsmLog'"),
    ]);
    expect(asked).toEqual(engine.check(source, 'a.ts', PAPER_TYPINGS));
    expect(engine.check(source, 'a.ts', MSM_RUNTIME_TYPINGS)).toEqual([]);
  });

  it('answers each typings text as a fresh engine does, whatever was asked before', () => {
    const texts = [
      MSM_RUNTIME_TYPINGS,
      PAPER_TYPINGS_REQUEST,
      `${MSM_RUNTIME_TYPINGS}// a\n`,
      `${PAPER_TYPINGS}// b\n`,
      `${MSM_RUNTIME_TYPINGS}// c\n`,
    ];
    expect(texts.length).toBeGreaterThan(TYPINGS_KEPT);
    const fresh = texts.map((text) => createScriptingEngine().check(source, 'a.ts', text));
    expect(fresh[0]).toEqual([]);
    expect(fresh[1]).toHaveLength(1);
    const engine = createScriptingEngine();
    // Forwards, backwards and each one twice: kept texts, dropped ones and the newest.
    const order = [0, 1, 0, 1, 2, 3, 4, 0, 1, 4, 3, 2, 1, 0, 0];
    for (const at of order) {
      expect(engine.check(source, 'a.ts', texts[at] as string)).toEqual(fresh[at]);
    }
  });
});

describe('paperScriptOutside', () => {
  it('is empty for a script of what the Paper host has', async () => {
    expect(
      await outside([
        HEAD,
        'msm.events.on("player.join", (e) => {',
        '  e.player.sendMessage("Welcome");',
        '});',
      ]),
    ).toEqual([]);
  });

  it('names a member by its type', async () => {
    expect(
      await outside([HEAD, 'msm.events.on("entity.death", (e) => {', '  e.entity.kill();', '});']),
    ).toEqual(['Entity.kill']);
  });

  it('names a member of a namespace as a script writes it', async () => {
    expect(await outside([HEAD, 'msm.log.info("hello");'])).toEqual(['msm.log.info']);
  });

  it('names an event, and not the handler it leaves untyped', async () => {
    expect(
      await outside([HEAD, 'msm.events.on("key.pressed", (e) => {', '  e.player;', '});']),
    ).toEqual(['the event key.pressed']);
  });

  it('names a type the Paper typings do not declare', async () => {
    expect(
      await outside([
        'import { msm, type Vehicle } from "msm:runtime";',
        'let ride: Vehicle | undefined;',
        'msm.events.on("player.join", () => {',
        '  ride = undefined;',
        '});',
      ]),
    ).toEqual(['Vehicle']);
  });

  it('answers in source order, each name once', async () => {
    expect(
      await outside([
        HEAD,
        'msm.events.on("entity.death", (e) => {',
        '  e.entity.kill();',
        '  msm.log.info("gone");',
        '  e.entity.kill();',
        '});',
        'msm.events.on("key.pressed", () => {});',
      ]),
    ).toEqual(['Entity.kill', 'msm.log.info', 'the event key.pressed']);
  });

  it('leaves out a mistake the script makes under msm-runtime.d.ts too', async () => {
    expect(
      await outside([
        HEAD,
        'msm.events.on("player.join", (e) => {',
        '  e.player.noSuchMember();',
        '  const count: number = "three";',
        '});',
      ]),
    ).toEqual([]);
  });

  it('reads the lowered file as the live check reads the editor (one line break at the end)', async () => {
    const lines = [HEAD, 'msm.log.info("hello");'];
    expect(
      await paperScriptOutside(scripting, `${lines.join('\n')}\n`, 'a.ts', MSM_RUNTIME_TYPINGS),
    ).toEqual(await outside(lines, 'a.ts'));
  });

  it('throws without a TypeScript service', async () => {
    await expect(paperScriptOutside(undefined, HEAD, 'a.ts', MSM_RUNTIME_TYPINGS)).rejects.toThrow(
      /TypeScript service/,
    );
  });

  it('names the place itself when nothing in the diagnostic is recognised', async () => {
    const fake: ScriptingChecker = {
      ...scripting,
      check: async (_source, _name, typings) =>
        typings !== PAPER_TYPINGS_REQUEST
          ? []
          : [
              {
                severity: 'warning',
                code: 'typescript.semantic',
                tsCode: 9999,
                message: 'Something new.',
                line: 0,
                start: 0,
                end: 3,
                offset: { start: 0, end: 3 },
              },
            ],
    };
    expect(await paperScriptOutside(fake, 'abc.def();', 'a.ts', MSM_RUNTIME_TYPINGS)).toEqual([
      'abc',
    ]);
  });
});

describe('paperOutsideName', () => {
  it('reads TypeScript’s sentences', () => {
    const name = (message: string) => paperOutsideName({ message });
    expect(name("Property 'kill' does not exist on type 'Entity'.")).toBe('Entity.kill');
    expect(name("Property 'info' does not exist on type 'MsmLog'. Did you mean 'error'?")).toBe(
      'msm.log.info',
    );
    expect(name("Property 'x' does not exist on type '{ a: number; }'.")).toBe('x');
    expect(name("Cannot find name 'Vehicle'.")).toBe('Vehicle');
    expect(name("Module '\"msm:runtime\"' has no exported member 'Vehicle'.")).toBe('Vehicle');
    expect(name("Parameter 'e' implicitly has an 'any' type.")).toBeNull();
  });
});

function projectOf(...elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements, assets: [] }],
  };
}

const script = (id: string, lines: string[]): Element => ({
  formatVersion: 1,
  id: id as ResourceLocation,
  kind: SCRIPT_KIND,
  data: { lines },
  meta: { createdAt: '2000-01-01T00:00:00.000Z' },
});

describe('paperScriptLine', () => {
  const line = (project: Project, id: ResourceLocation, source: string) =>
    paperScriptLine({ checker: scripting, typings: MSM_RUNTIME_TYPINGS, project, id, source });

  it('says runs for a script the Paper export carries', async () => {
    const source = [HEAD, 'msm.events.on("player.join", (e) => e.player.sendMessage("Hi"));'];
    expect(
      await line(projectOf(script('demo:greet', source)), 'demo:greet', source.join('\n')),
    ).toBe(PAPER_SCRIPT_RUNS);
  });

  it('says the export’s sentence for the text in the editor, not the saved one', async () => {
    const saved = [HEAD, 'msm.events.on("player.join", (e) => e.player.sendMessage("Hi"));'];
    const edited = [HEAD, 'msm.events.on("entity.death", (e) => e.entity.kill());'];
    expect(
      await line(projectOf(script('demo:greet', saved)), 'demo:greet', edited.join('\n')),
    ).toBe('The script demo:greet uses Entity.kill, which needs MSM’s Fabric mod.');
  });

  it('follows a require: both must pass', async () => {
    const main = [HEAD, 'import { hello } from "./lib/words";', 'msm.log.error(hello);'];
    const good = ['export const hello = "Hello";'];
    const bad = [HEAD, 'msm.log.info("loaded");', 'export const hello = "Hello";'];
    expect(
      await line(
        projectOf(script('demo:main', main), script('demo:lib/words', good)),
        'demo:main',
        main.join('\n'),
      ),
    ).toBe(PAPER_SCRIPT_RUNS);
    expect(
      await line(
        projectOf(script('demo:main', main), script('demo:lib/words', bad)),
        'demo:main',
        main.join('\n'),
      ),
    ).toBe('The script demo:main uses the script demo:lib/words, which needs MSM’s Fabric mod.');
    // A script nothing requires says nothing about this one.
    expect(
      await line(
        projectOf(script('demo:main', good), script('demo:other', bad)),
        'demo:main',
        good.join('\n'),
      ),
    ).toBe(PAPER_SCRIPT_RUNS);
  });
});
