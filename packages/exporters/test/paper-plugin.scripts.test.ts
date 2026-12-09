/**
 * A script of the project's own in a Paper plugin (ADR 0144 A8, B1109), on hand-made lowered
 * files: one that names only what the Paper host has is carried (transpiled, in the index's
 * `scripts`, with Rhino), one that names more is refused by the first such name, and without the
 * host's `checkPaperScript` every one is refused as before. A script that `require`s another is
 * carried only when both pass.
 */
import { utf8 } from '@msm/core';
import type { Json, OutputFile, Problem, Target } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createZipSink, ExportProblemCodes } from '../src/index';
import {
  checkPaperPlugin,
  checkPaperScripts,
  createPaperPluginExporter,
  PAPER_INDEX_PATH,
  type PaperPluginOptions,
  paperOwnScripts,
  paperScriptNeedsModMessage,
  paperScriptNeedsModSentence,
  paperScriptRequires,
  paperScriptVerdicts,
} from '../src/paper-plugin/index';
import { createZipBytes } from '../src/zip';

const paperBundle = builtInTargets.find((bundle) => bundle.target.paper !== undefined);
if (paperBundle === undefined) throw new Error('no built-in target has Paper facts');
const paperTarget: Target = paperBundle.target;

const jar = (entries: Record<string, string>): Uint8Array =>
  createZipBytes(
    Object.entries(entries).map(([path, text]) => ({ path, data: utf8.encode(text) })),
  );
const runtimeJar = jar({ 'dev/mcsupermods/paper/MsmPaperPlugin.class': 'plugin class bytes' });
const rhinoJar = jar({
  'META-INF/licenses/rhino-LICENSE.txt': 'Mozilla Public License Version 2.0\n',
  'org/mozilla/javascript/Context.class': 'context class bytes',
});

const script = (path: string, body: string): OutputFile => ({
  path,
  contents: utf8.encode(body),
  layer: 'msm',
  language: 'typescript',
});
const text = (path: string, body: string): OutputFile => ({
  path,
  contents: utf8.encode(body),
  layer: 'datapack',
  language: 'mcfunction',
});
const json = (path: string, contents: Json, layer: OutputFile['layer']): OutputFile => ({
  path,
  contents,
  layer,
});

const GREET = 'msm/demo/script/greet.ts';
const KILLER = 'msm/demo/script/mobs/killer.ts';
const FUNCTION = text('data/demo/function/start.mcfunction', 'say start\n');

/**
 * A stand-in for the app's check: a script names `Entity.kill` where it calls `.kill(`, the
 * event `key.pressed` where it listens for it, and `msm.log.info` where it calls it.
 */
const checkPaperScript: NonNullable<PaperPluginOptions['checkPaperScript']> = async (
  _path,
  source,
) => {
  const found: [number, string][] = [];
  for (const [needle, name] of [
    ['.kill(', 'Entity.kill'],
    ['"key.pressed"', 'the event key.pressed'],
    ['msm.log.info(', 'msm.log.info'],
  ] as const) {
    const at = source.indexOf(needle);
    if (at !== -1) found.push([at, name]);
  }
  return found.sort(([a], [b]) => a - b).map(([, name]) => name);
};

const HOST: PaperPluginOptions = {
  loadPaperRuntimeJar: async () => runtimeJar,
  loadRhinoJar: async () => rhinoJar,
  transpileScript: async (source, name) => ({ js: `// ${name}\n${source}` }),
  checkPaperScript,
};

async function run(
  files: OutputFile[],
  options: PaperPluginOptions = HOST,
): Promise<{ problems: Problem[]; written: string[]; entries: Record<string, Uint8Array> }> {
  const problems: Problem[] = [];
  const sink = createZipSink();
  const written: string[] = [];
  await createPaperPluginExporter(options).run({
    projectName: 'Demo',
    target: paperTarget,
    files,
    sink: {
      async writeFile(path, contents) {
        written.push(path);
        await sink.writeFile(path, contents);
      },
    },
    problems: { report: (problem) => problems.push(problem) },
    meta: { msmVersion: '1.5.28', plugins: ['msm.scripting'] },
    options: {},
  });
  return { problems, written, entries: written.length === 0 ? {} : unzipSync(sink.finish()) };
}

const errors = (problems: readonly Problem[]): Problem[] =>
  problems.filter((problem) => problem.severity === 'error');

describe('a script of the project’s own in a Paper plugin (ADR 0144 A8, B1109)', () => {
  it('carries a script that names only what the Paper host has', async () => {
    const source = 'msm.events.on("player.join", (e) => e.player.sendMessage("Hello"));\n';
    const result = await run([FUNCTION, script(GREET, source)]);
    expect(result.problems).toEqual([]);
    expect(utf8.decode(result.entries['msm/demo/script/greet.js'] as Uint8Array)).toBe(
      `// ${GREET}\n${source}`,
    );
    expect(result.written).not.toContain(GREET);
    const index = JSON.parse(utf8.decode(result.entries[PAPER_INDEX_PATH] as Uint8Array));
    expect(index.scripts).toEqual(['msm/demo/script/greet.js']);
    expect(index.namespaces).toEqual(['demo']);
    // Rhino comes with it, as with a rule script.
    expect(result.written).toContain('org/mozilla/javascript/Context.class');
    expect(result.written).toContain('META-INF/licenses/rhino-LICENSE.txt');
  });

  it('refuses a script that names more, by the first name in its source', async () => {
    const source = [
      'msm.events.on("entity.hurt", (e) => {',
      '  msm.log.info("ouch");',
      '  e.entity.kill();',
      '});',
      '',
    ].join('\n');
    const result = await run([FUNCTION, script(KILLER, source)]);
    expect(result.written).toEqual([]);
    expect(result.problems).toEqual([
      {
        severity: 'error',
        code: ExportProblemCodes.paperFabricOnly,
        file: KILLER,
        message:
          "The script demo:mobs/killer uses msm.log.info, which needs MSM's Fabric mod. Take that out of the script to export for Paper, or export the Fabric mod jar.",
      },
    ]);
    expect(paperScriptNeedsModSentence('demo:mobs/killer', 'msm.log.info')).toBe(
      "The script demo:mobs/killer uses msm.log.info, which needs MSM's Fabric mod.",
    );
    expect(paperScriptNeedsModMessage('demo:mobs/killer', 'Entity.kill')).toMatch(
      /^The script demo:mobs\/killer uses Entity\.kill, which needs MSM's Fabric mod\. Take that out /,
    );
  });

  it('names the script’s element in its refusal', () => {
    const files = [FUNCTION, script(KILLER, 'e.entity.kill();\n')];
    const check = checkPaperPlugin({
      files,
      target: paperTarget,
      elementOf: (path) => (path === KILLER ? 'demo:mobs/killer' : undefined),
      scriptChecks: new Map([[KILLER, ['Entity.kill']]]),
    });
    expect(check.ok).toBe(false);
    expect(check.problems).toEqual([
      expect.objectContaining({
        code: ExportProblemCodes.paperFabricOnly,
        elementId: 'demo:mobs/killer',
        file: KILLER,
        message: expect.stringContaining('uses Entity.kill, which needs'),
      }),
    ]);
    expect(check.scripts).toEqual([]);
  });

  it('refuses every script as before without checkPaperScript', async () => {
    const files = [FUNCTION, script(GREET, 'msm.players();\n')];
    const { checkPaperScript: _none, ...host } = HOST;
    const result = await run(files, host);
    expect(result.written).toEqual([]);
    expect(errors(result.problems)).toEqual([
      {
        severity: 'error',
        code: ExportProblemCodes.paperFabricOnly,
        file: GREET,
        message:
          "The script demo:greet needs MSM's Fabric mod, so it cannot go into a Paper plugin. Take it out of the project to export for Paper, or export the Fabric mod jar.",
      },
    ]);
    // The pure check says the same without the host's answers.
    const check = checkPaperPlugin({ files, target: paperTarget });
    expect(check.problems).toEqual(result.problems);
    expect(check.scripts).toEqual([]);
    expect(check.scriptSources).toEqual([]);
  });

  it('refuses as before a script whose check throws, and asks once a script in path order', async () => {
    const asked: string[] = [];
    const files = [
      script(KILLER, 'one\n'),
      FUNCTION,
      script(GREET, 'two\n'),
      // A rule book's scripts are the Rules' own: never asked about.
      script('msm/demo/script/rules/book.ts', '// for Fabric\n'),
      script('msm/demo/paper/rules/script/book.ts', '// for Paper\n'),
    ];
    const checks = await checkPaperScripts(files, async (path, source) => {
      asked.push(`${path} ${source.trim()}`);
      if (path === GREET) throw new Error('the TypeScript service is not there');
      return [];
    });
    expect(asked).toEqual([`${GREET} two`, `${KILLER} one`]);
    expect([...checks]).toEqual([[KILLER, []]]);
    expect(paperOwnScripts(files).map((file) => file.path)).toEqual([GREET, KILLER]);
    const check = checkPaperPlugin({ files, target: paperTarget, scriptChecks: checks });
    expect(errors(check.problems).map((problem) => problem.message)).toEqual([
      expect.stringContaining('The script demo:greet needs MSM'),
    ]);
    expect(check.scripts).toEqual([
      'msm/demo/script/mobs/killer.js',
      'msm/demo/script/rules/book.js',
    ]);
  });

  it('carries a script that requires another only when both pass', async () => {
    const util = (body: string): OutputFile => script('msm/demo/script/lib/util.ts', body);
    const main = script(
      'msm/demo/script/main.ts',
      'const util = require("./lib/util");\nmsm.schedule(20, () => util.go());\n',
    );
    const both = await run([FUNCTION, main, util('exports.go = function () {};\n')]);
    expect(errors(both.problems)).toEqual([]);
    const index = JSON.parse(utf8.decode(both.entries[PAPER_INDEX_PATH] as Uint8Array));
    expect(index.scripts).toEqual(['msm/demo/script/lib/util.js', 'msm/demo/script/main.js']);

    const broken = await run([
      FUNCTION,
      main,
      util('exports.go = function () { msm.log.info("x"); };\n'),
    ]);
    expect(broken.written).toEqual([]);
    expect(errors(broken.problems).map((problem) => [problem.file, problem.message])).toEqual([
      [
        'msm/demo/script/lib/util.ts',
        expect.stringContaining('The script demo:lib/util uses msm.log.info, which needs'),
      ],
      [
        'msm/demo/script/main.ts',
        expect.stringContaining(
          "The script demo:main uses the script demo:lib/util, which needs MSM's Fabric mod.",
        ),
      ],
    ]);
  });

  it('follows a chain of requires, and carries the scripts beside it', () => {
    const files = [
      script('msm/demo/script/a.ts', 'import { b } from "./deep/b";\nb();\n'),
      script('msm/demo/script/deep/b.ts', 'import "../c.js";\nexport const b = () => {};\n'),
      script('msm/demo/script/c.ts', 'export {};\n'),
      script('msm/demo/script/alone.ts', 'export {};\n'),
      // Another namespace's script of the same name is another script.
      script('msm/other/script/c.ts', 'export {};\n'),
    ];
    const checks = new Map<string, string[]>(files.map((file) => [file.path, []]));
    expect([...paperScriptVerdicts(files, checks).values()]).toEqual(Array(5).fill(null));
    checks.set('msm/demo/script/c.ts', ['the event key.pressed', 'Entity.kill']);
    expect([...paperScriptVerdicts(files, checks)]).toEqual([
      ['msm/demo/script/a.ts', 'the script demo:deep/b'],
      ['msm/demo/script/deep/b.ts', 'the script demo:c'],
      ['msm/demo/script/c.ts', 'the event key.pressed'],
      ['msm/demo/script/alone.ts', null],
      ['msm/other/script/c.ts', null],
    ]);
    const check = checkPaperPlugin({ files, target: paperTarget, scriptChecks: checks });
    expect(check.scripts).toEqual(['msm/demo/script/alone.js', 'msm/other/script/c.js']);
    expect(check.scriptSources.map((file) => file.path)).toEqual([
      'msm/demo/script/alone.ts',
      'msm/other/script/c.ts',
    ]);
    // A script that was not checked is refused as before, and so is one that needs it.
    checks.set('msm/demo/script/c.ts', []);
    checks.delete('msm/demo/script/deep/b.ts');
    const verdicts = paperScriptVerdicts(files, checks);
    expect(verdicts.has('msm/demo/script/deep/b.ts')).toBe(false);
    expect(verdicts.get('msm/demo/script/a.ts')).toBe('the script demo:deep/b');
  });

  it('lets two scripts require each other', () => {
    const files = [
      script('msm/demo/script/a.ts', 'require("./b");\n'),
      script('msm/demo/script/b.ts', 'require("./a");\nrequire("./b");\n'),
    ];
    const checks = new Map<string, string[]>(files.map((file) => [file.path, []]));
    expect([...paperScriptVerdicts(files, checks).values()]).toEqual([null, null]);
  });

  it('reads the relative ids a script asks for, as the runtime resolves them', () => {
    const from = 'msm/demo/script/games/arena/main.ts';
    const source = [
      'const a = require("./util");',
      "const b = require('../shared/teams.js');",
      'import { c } from "../../top";',
      'import "./side.ts";',
      'const runtime = require("msm:runtime");',
      'const outside = require("../../../elsewhere");',
      'const again = require("./util");',
      'const built = require("./" + name);',
    ].join('\n');
    expect(paperScriptRequires(from, source)).toEqual([
      'msm/demo/script/games/arena/util.ts',
      'msm/demo/script/games/shared/teams.ts',
      'msm/demo/script/top.ts',
      'msm/demo/script/games/arena/side.ts',
    ]);
    expect(paperScriptRequires('data/demo/function/x.mcfunction', source)).toEqual([]);
  });

  it('lists a carried script beside the rule scripts, in path order, with the same bytes each time', async () => {
    const files = [
      FUNCTION,
      script('msm/demo/script/zebra.ts', 'msm.players();\n'),
      script('msm/demo/script/alpha.ts', 'msm.players();\n'),
      script('msm/demo/script/rules/book.ts', '// the rules, for Fabric\n'),
      script('msm/demo/paper/rules/script/book.ts', '// the rules, for Paper\n'),
      json(
        'msm/demo/paper/rules/book.json',
        {
          format: 1,
          hooks: [],
          rules: [
            {
              datapack: 'left_out',
              fabric: 'script',
              key: 'greet',
              needs: "This rule needs MSM's Fabric mod or a Paper server.",
              paper: 'script',
              sentence: 'When a player joins: show the message Hello.',
            },
          ],
        },
        'msm',
      ),
    ];
    const first = await run(files);
    expect(errors(first.problems)).toEqual([]);
    const index = JSON.parse(utf8.decode(first.entries[PAPER_INDEX_PATH] as Uint8Array));
    expect(index.scripts).toEqual([
      'msm/demo/script/alpha.js',
      'msm/demo/script/rules/book.js',
      'msm/demo/script/zebra.js',
    ]);
    expect(utf8.decode(first.entries['msm/demo/script/rules/book.js'] as Uint8Array)).toContain(
      'for Paper',
    );
    const second = await run([...files].reverse());
    expect(second.written).toEqual(first.written);
    for (const path of first.written) {
      expect(Buffer.from(second.entries[path] as Uint8Array), path).toEqual(
        Buffer.from(first.entries[path] as Uint8Array),
      );
    }
  });

  it('asks nothing for a target without Paper', async () => {
    const noPaper = builtInTargets.find((bundle) => bundle.target.paper === undefined);
    if (noPaper === undefined) return;
    let asked = 0;
    const problems: Problem[] = [];
    await createPaperPluginExporter({
      ...HOST,
      checkPaperScript: async () => {
        asked++;
        return [];
      },
    }).run({
      projectName: 'Demo',
      target: noPaper.target,
      files: [script(GREET, 'msm.players();\n')],
      sink: { writeFile: async () => {} },
      problems: { report: (problem) => problems.push(problem) },
      meta: { msmVersion: '1.5.28', plugins: [] },
      options: {},
    });
    expect(asked).toBe(0);
    expect(problems.map((problem) => problem.code)).toEqual([ExportProblemCodes.noPaperTarget]);
  });
});
