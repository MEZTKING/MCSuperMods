/**
 * The Rules' no-mod overlay (ADR 0144 A2, A3; B1102) over hand-built output sets, in the sidecar
 * format `@msm/plugin-rules` writes: the overlay's data pack files join the data pack, each hook
 * tag gets the run functions for its signal function, a signal function no tag names any more
 * goes, two books' load tags and two books on one hook are merged; and the vanilla data pack
 * exporter applies it, by itself and through `runExport`.
 */
import { utf8 } from '@msm/core';
import type { ElementKind, Json, OutputFile, Problem } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  createMemorySink,
  dataPackExporter,
  ExportProblemCodes,
  modOnlyIdsOf,
  resourcePackExporter,
  runExport,
  vanillaSafeExporter,
} from '../src/index';
import {
  applyNoModRules,
  isNoModRulesFile,
  NO_MOD_RULES_FORMAT,
  paperScriptTarget,
  takesNoModRules,
} from '../src/rules-overlay';
import { element, indexesFor, project as projectOf, testRegistry } from './helpers';

const NS = 'arena';
const json = (
  path: string,
  contents: Json,
  layer: OutputFile['layer'] = 'datapack',
  more: Partial<OutputFile> = {},
): OutputFile => ({ path, contents, layer, ...more });
const fn = (path: string, body: string, layer: OutputFile['layer'] = 'datapack'): OutputFile => ({
  path,
  contents: utf8.encode(body),
  layer,
  language: 'mcfunction',
});
const text = (file: OutputFile | undefined): string =>
  file === undefined ? '' : utf8.decode(file.contents as Uint8Array);

const overlay = (namespace: string, path: string): string =>
  `msm/${namespace}/paper/rules/datapack/${path}`;
const run = (book: string, hook: string, key: string, namespace = NS): string =>
  `${namespace}:msm_rules/run/${book}/${hook}/${key}`;
const signal = (hook: string): string => `${NS}:msm_rules/signal/${hook}`;
const idPath = (id: string, folder = 'function'): string =>
  `data/${id.slice(0, id.indexOf(':'))}/${folder}/${id.slice(id.indexOf(':') + 1)}`;
const runFile = (id: string, body: string, namespace = NS): OutputFile =>
  fn(overlay(namespace, `${idPath(id)}.mcfunction`), body, 'msm');
const signalFile = (hook: string): OutputFile =>
  fn(`${idPath(signal(hook))}.mcfunction`, `msm_signal_${NS} ${hook}\n`);
const tagPath = (hook: string): string => `data/${NS}/tags/function/msm_games/${hook}.json`;
const optional = (id: string): Json => ({ id, required: false });

const rule = (key: string, paper: string, datapack = paper, needs?: string): Json => ({
  datapack,
  fabric: 'script',
  key,
  ...(needs === undefined ? {} : { needs }),
  paper,
  sentence: `When something happens: ${key}.`,
});
const sidecar = (book: string, rules: Json[], hooks: Json[], namespace = NS): OutputFile =>
  json(`msm/${namespace}/paper/rules/${book}.json`, { format: 1, hooks, rules }, 'msm');
const hook = (name: string, functions: string[]): Json => ({
  functions,
  signal: signal(name),
  tag: `${NS}:msm_games/${name}`,
});

/** One book with two function rules on `area/arena/entered` and a script rule on `timer`. */
function arena(): OutputFile[] {
  const a = run('rules', 'area/arena/entered', 'join_red');
  const b = run('rules', 'area/arena/entered', 'welcome');
  return [
    fn(`data/${NS}/function/start.mcfunction`, 'say start\n'),
    signalFile('area/arena/entered'),
    signalFile('timer/round/ended'),
    json(
      tagPath('area/arena/entered'),
      { values: [`${NS}:start`, optional(signal('area/arena/entered'))] },
      'datapack',
      { merge: 'tag', schema: 'tag:function' },
    ),
    json(tagPath('timer/round/ended'), { values: [optional(signal('timer/round/ended'))] }),
    json(`msm/${NS}/command/msm_signal.json`, { format: 1, name: `msm_signal_${NS}` }, 'msm'),
    json(`msm/${NS}/paper/arena.json`, { format: 1, game: `${NS}:arena` }, 'msm'),
    {
      path: `msm/${NS}/script/rules/rules.ts`,
      contents: utf8.encode('// Fabric\n'),
      layer: 'msm',
      language: 'typescript',
    },
    {
      path: `msm/${NS}/paper/rules/script/rules.ts`,
      contents: utf8.encode('// Paper\n'),
      layer: 'msm',
      language: 'typescript',
    },
    runFile(a, 'team join red @s\n'),
    runFile(b, 'say welcome\n'),
    sidecar(
      'rules',
      [
        rule('join_red', 'function'),
        rule('welcome', 'function'),
        rule('point', 'script', 'left_out', "This rule needs MSM's Fabric mod or a Paper server."),
      ],
      [hook('area/arena/entered', [a, b])],
    ),
  ];
}

const byPath = (files: readonly OutputFile[]): Map<string, OutputFile> =>
  new Map(files.map((file) => [`${file.layer} ${file.path}`, file]));

describe('applyNoModRules (ADR 0144 A2, B1102)', () => {
  it('reads sidecar format 1', () => {
    expect(NO_MOD_RULES_FORMAT).toBe(1);
  });

  it('gives files without an overlay back as they are', () => {
    const files = [
      fn(`data/${NS}/function/start.mcfunction`, 'say start\n'),
      json(`msm/${NS}/paper/arena.json`, { format: 1 }, 'msm'),
      json(`msm/${NS}/block/ruby.json`, { format: 1 }, 'msm'),
    ];
    const applied = applyNoModRules(files);
    expect(applied.files).toEqual(files);
    expect(applied).toMatchObject({ books: [], scripts: [], dropped: [], problems: [] });
  });

  it('moves the run functions into the data pack, rewrites the hook tag and drops its signal function', () => {
    const applied = applyNoModRules(arena());
    expect(applied.problems).toEqual([]);
    const files = byPath(applied.files);
    const a = run('rules', 'area/arena/entered', 'join_red');
    const b = run('rules', 'area/arena/entered', 'welcome');
    expect([...files.keys()]).toEqual([
      `datapack data/${NS}/function/msm_rules/run/rules/area/arena/entered/join_red.mcfunction`,
      `datapack data/${NS}/function/msm_rules/run/rules/area/arena/entered/welcome.mcfunction`,
      `datapack data/${NS}/function/msm_rules/signal/timer/round/ended.mcfunction`,
      `datapack data/${NS}/function/start.mcfunction`,
      `datapack ${tagPath('area/arena/entered')}`,
      `datapack ${tagPath('timer/round/ended')}`,
      `msm msm/${NS}/command/msm_signal.json`,
      `msm msm/${NS}/paper/arena.json`,
      `msm msm/${NS}/script/rules/rules.ts`,
    ]);
    // The functions are the overlay's own bytes, checked as functions like any other.
    const moved = files.get(`datapack ${idPath(a)}.mcfunction`);
    expect(text(moved)).toBe('team join red @s\n');
    expect(moved).toMatchObject({ layer: 'datapack', language: 'mcfunction' });
    // The run functions stand where the signal function stood, optional, in rule order; the
    // tag's other entries, its schema and its merge mode stay.
    expect(files.get(`datapack ${tagPath('area/arena/entered')}`)).toEqual({
      path: tagPath('area/arena/entered'),
      layer: 'datapack',
      contents: { values: [`${NS}:start`, optional(a), optional(b)] },
      merge: 'tag',
      schema: 'tag:function',
    });
    // A hook the sidecar does not list keeps its signal function and its tag.
    expect(files.get(`datapack ${tagPath('timer/round/ended')}`)?.contents).toEqual({
      values: [optional(signal('timer/round/ended'))],
    });
    expect(applied.dropped).toEqual([`${idPath(signal('area/arena/entered'))}.mcfunction`]);
  });

  it('hands back the sidecars and the Paper scripts, and leaves a game’s Paper settings alone', () => {
    const applied = applyNoModRules(arena());
    expect(applied.books).toEqual([
      {
        file: `msm/${NS}/paper/rules/rules.json`,
        book: `${NS}:rules`,
        rules: [
          {
            datapack: 'function',
            fabric: 'script',
            key: 'join_red',
            paper: 'function',
            sentence: 'When something happens: join_red.',
          },
          {
            datapack: 'function',
            fabric: 'script',
            key: 'welcome',
            paper: 'function',
            sentence: 'When something happens: welcome.',
          },
          {
            datapack: 'left_out',
            fabric: 'script',
            key: 'point',
            needs: "This rule needs MSM's Fabric mod or a Paper server.",
            paper: 'script',
            sentence: 'When something happens: point.',
          },
        ],
        hooks: [
          {
            functions: [
              run('rules', 'area/arena/entered', 'join_red'),
              run('rules', 'area/arena/entered', 'welcome'),
            ],
            signal: signal('area/arena/entered'),
            tag: `${NS}:msm_games/area/arena/entered`,
          },
        ],
      },
    ]);
    expect(applied.scripts.map((file) => file.path)).toEqual([
      `msm/${NS}/paper/rules/script/rules.ts`,
    ]);
    expect(text(applied.scripts[0])).toBe('// Paper\n');
    // A file in the folder that is no sidecar (a game at the path `rules/...`) is not the
    // overlay's.
    const settings = json(`msm/${NS}/paper/rules/duel.json`, { format: 1, game: 'x:y' }, 'msm');
    const other = applyNoModRules([...arena(), settings]);
    expect(other.files).toContainEqual(settings);
    expect(other.books).toHaveLength(1);
  });

  it('applies twice as once', () => {
    const once = applyNoModRules(arena());
    const twice = applyNoModRules(once.files);
    expect(twice.files).toEqual(once.files);
    expect(twice).toMatchObject({ books: [], scripts: [], dropped: [], problems: [] });
    // The order of the files given does not change the answer.
    expect(applyNoModRules([...arena()].reverse())).toEqual(once);
  });

  it('merges the load tags two books both write with the project’s own', () => {
    const load = 'data/minecraft/tags/function/load.json';
    const tag = (values: Json[], path = load, layer: OutputFile['layer'] = 'datapack') =>
      json(path, { values }, layer, { merge: 'tag', schema: 'tag:function' });
    const applied = applyNoModRules([
      tag([`${NS}:start`]),
      tag([`${NS}:msm_rules/load/rules`], overlay(NS, load), 'msm'),
      tag(['zoo:msm_rules/load/more'], overlay('zoo', load), 'msm'),
      runFile(`${NS}:msm_rules/load/rules`, `scoreboard objectives add ${NS}.msm_rules dummy\n`),
      runFile('zoo:msm_rules/load/more', 'scoreboard objectives add zoo.msm_rules dummy\n', 'zoo'),
      sidecar('rules', [rule('pick', 'function')], []),
      sidecar('more', [rule('pick', 'function')], [], 'zoo'),
    ]);
    expect(applied.problems).toEqual([]);
    expect(applied.files.map((file) => `${file.layer} ${file.path}`)).toEqual([
      `datapack data/${NS}/function/msm_rules/load/rules.mcfunction`,
      `datapack ${load}`,
      'datapack data/zoo/function/msm_rules/load/more.mcfunction',
    ]);
    expect(applied.files[1]).toEqual({
      path: load,
      layer: 'datapack',
      contents: {
        values: [`${NS}:start`, `${NS}:msm_rules/load/rules`, 'zoo:msm_rules/load/more'],
      },
      merge: 'tag',
      schema: 'tag:function',
    });
    // Without a tag of the project's own, the two books' tags still become one.
    const alone = applyNoModRules([
      tag([`${NS}:msm_rules/load/rules`], overlay(NS, load), 'msm'),
      tag(['zoo:msm_rules/load/more'], overlay('zoo', load), 'msm'),
    ]);
    expect(alone.files).toHaveLength(1);
    expect(alone.files[0]?.contents).toEqual({
      values: [`${NS}:msm_rules/load/rules`, 'zoo:msm_rules/load/more'],
    });
  });

  it('puts the run functions of two books on one hook into its tag together, in book order', () => {
    const first = run('a_book', 'area/arena/entered', 'one');
    const second = run('b_book', 'area/arena/entered', 'two');
    const third = run('b_book', 'area/arena/entered', 'three');
    const applied = applyNoModRules([
      signalFile('area/arena/entered'),
      json(tagPath('area/arena/entered'), {
        values: [optional(signal('area/arena/entered'))],
      }),
      // Given out of order: the sidecars are read in path order.
      sidecar('b_book', [rule('two', 'function')], [hook('area/arena/entered', [second, third])]),
      sidecar('a_book', [rule('one', 'function')], [hook('area/arena/entered', [first])]),
      runFile(first, 'say one\n'),
      runFile(second, 'say two\n'),
      runFile(third, 'say three\n'),
    ]);
    expect(
      byPath(applied.files).get(`datapack ${tagPath('area/arena/entered')}`)?.contents,
    ).toEqual({ values: [optional(first), optional(second), optional(third)] });
    expect(applied.books.map((book) => book.book)).toEqual([`${NS}:a_book`, `${NS}:b_book`]);
    expect(applied.dropped).toEqual([`${idPath(signal('area/arena/entered'))}.mcfunction`]);
  });

  it('rewrites one phase of a one block and leaves the other phase on its signal', () => {
    const two = run('rules', 'one_block/magic/broken/2', 'phase_two');
    const shared = tagPath('one_block/magic/broken');
    const applied = applyNoModRules([
      signalFile('one_block/magic/broken/2'),
      signalFile('one_block/magic/broken/3'),
      json(shared, {
        values: [
          optional(signal('one_block/magic/broken/2')),
          optional(signal('one_block/magic/broken/3')),
        ],
      }),
      runFile(two, 'say two\n'),
      sidecar(
        'rules',
        [rule('phase_two', 'function'), rule('phase_three', 'script', 'left_out', 'x')],
        [
          {
            functions: [two],
            signal: signal('one_block/magic/broken/2'),
            tag: `${NS}:msm_games/one_block/magic/broken`,
          },
        ],
      ),
    ]);
    const files = byPath(applied.files);
    expect(files.get(`datapack ${shared}`)?.contents).toEqual({
      values: [optional(two), optional(signal('one_block/magic/broken/3'))],
    });
    expect(files.has(`datapack ${idPath(signal('one_block/magic/broken/2'))}.mcfunction`)).toBe(
      false,
    );
    expect(files.has(`datapack ${idPath(signal('one_block/magic/broken/3'))}.mcfunction`)).toBe(
      true,
    );
  });

  it('keeps a signal function another tag still names, and reads a tag given as bytes', () => {
    const one = run('rules', 'area/arena/entered', 'one');
    const elsewhere = `data/${NS}/tags/function/mine.json`;
    const applied = applyNoModRules([
      signalFile('area/arena/entered'),
      {
        path: tagPath('area/arena/entered'),
        layer: 'datapack',
        contents: utf8.encode(
          JSON.stringify({ replace: false, values: [signal('area/arena/entered')] }),
        ),
      },
      json(elsewhere, { values: [signal('area/arena/entered')] }),
      runFile(one, 'say one\n'),
      sidecar('rules', [rule('one', 'function')], [hook('area/arena/entered', [one])]),
    ]);
    const files = byPath(applied.files);
    expect(files.get(`datapack ${tagPath('area/arena/entered')}`)?.contents).toEqual({
      replace: false,
      values: [optional(one)],
    });
    expect(files.has(`datapack ${idPath(signal('area/arena/entered'))}.mcfunction`)).toBe(true);
    expect(applied.dropped).toEqual([]);
  });

  it('reports a run function at a path the data pack already has as export.conflict', () => {
    const one = run('rules', 'area/arena/entered', 'one');
    const applied = applyNoModRules([
      fn(`${idPath(one)}.mcfunction`, 'say mine\n'),
      runFile(one, 'say one\n'),
      sidecar('rules', [rule('one', 'function')], []),
    ]);
    expect(applied.problems.map((problem) => [problem.severity, problem.code])).toEqual([
      ['error', ExportProblemCodes.conflict],
    ]);
    expect(applied.problems[0]?.message).toContain(`msm/${NS}/paper/rules/datapack/`);
  });

  it('knows the overlay’s files and where a Paper script goes', () => {
    expect(isNoModRulesFile({ layer: 'msm', path: `msm/${NS}/paper/rules/rules.json` })).toBe(true);
    expect(
      isNoModRulesFile({ layer: 'msm', path: overlay(NS, 'data/x/function/y.mcfunction') }),
    ).toBe(true);
    expect(isNoModRulesFile({ layer: 'msm', path: `msm/${NS}/paper/arena.json` })).toBe(false);
    expect(isNoModRulesFile({ layer: 'datapack', path: `msm/${NS}/paper/rules/x.json` })).toBe(
      false,
    );
    expect(paperScriptTarget(`msm/${NS}/paper/rules/script/games/rules.ts`)).toBe(
      `msm/${NS}/script/rules/games/rules.ts`,
    );
    expect(paperScriptTarget(`msm/${NS}/script/rules/rules.ts`)).toBeUndefined();
    expect(paperScriptTarget(`msm/${NS}/paper/rules/rules.json`)).toBeUndefined();
  });
});

describe('the vanilla data pack exporter applies the overlay (ADR 0144 D9, B1102)', () => {
  const bundle = builtInTargets[0];
  if (bundle === undefined) throw new Error('no built-in target');
  const { target } = bundle;
  const meta = { msmVersion: '1.5.28', plugins: [] as string[] };

  it('is marked for the export pipeline, and stays marked when wrapped; the resource pack is not', () => {
    expect(takesNoModRules(dataPackExporter)).toBe(true);
    expect(takesNoModRules(resourcePackExporter)).toBe(false);
    expect(dataPackExporter.layers).toEqual(['datapack']);
    const wrapped = vanillaSafeExporter(dataPackExporter, modOnlyIdsOf({ block: ['x:y'] }));
    expect(wrapped).not.toBe(dataPackExporter);
    expect(takesNoModRules(wrapped)).toBe(true);
  });

  it('writes the rules made of commands and none of the overlay’s own files, run over lowered files', async () => {
    const sink = createMemorySink();
    const problems: Problem[] = [];
    await dataPackExporter.run({
      projectName: 'Arena',
      target,
      files: arena(),
      sink,
      problems: { report: (problem) => problems.push(problem) },
      meta,
      options: {},
    });
    expect(problems).toEqual([]);
    expect([...sink.files().keys()]).toEqual([
      `data/${NS}/function/msm_rules/run/rules/area/arena/entered/join_red.mcfunction`,
      `data/${NS}/function/msm_rules/run/rules/area/arena/entered/welcome.mcfunction`,
      `data/${NS}/function/msm_rules/signal/timer/round/ended.mcfunction`,
      `data/${NS}/function/start.mcfunction`,
      tagPath('area/arena/entered'),
      tagPath('timer/round/ended'),
      'pack.mcmeta',
      'msm.export.json',
    ]);
  });

  it('is handed the overlay applied by runExport: checked at its data pack paths, with no other msm file', async () => {
    // A project of one kind that lowers the hand-built set, so the pipeline's own filter runs.
    const registry = testRegistry();
    const filesKind: ElementKind = {
      id: 'test:files',
      schema: '::test::Files',
      folder: 'files',
      lower: () => arena(),
    };
    registry.register(filesKind);
    const project = projectOf([element('test:files', 'ruby:all', {})], [], 'Arena');
    const { schemaIndex } = await indexesFor(bundle);
    const checked: string[] = [];
    const seen: string[] = [];
    const sink = createMemorySink();
    const report = await runExport({
      project,
      registry,
      target,
      schemaIndex,
      exporter: {
        ...dataPackExporter,
        async run(input) {
          seen.push(...input.files.map((file) => `${file.layer} ${file.path}`));
          await dataPackExporter.run(input);
        },
      },
      sink,
      readAsset: async () => new Uint8Array(),
      meta,
      validateText: async (file) => {
        checked.push(file.path);
        return [];
      },
    });
    expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
    expect(report.ok).toBe(true);
    const expected = [
      `data/${NS}/function/msm_rules/run/rules/area/arena/entered/join_red.mcfunction`,
      `data/${NS}/function/msm_rules/run/rules/area/arena/entered/welcome.mcfunction`,
      `data/${NS}/function/msm_rules/signal/timer/round/ended.mcfunction`,
      `data/${NS}/function/start.mcfunction`,
      tagPath('area/arena/entered'),
      tagPath('timer/round/ended'),
    ];
    expect(seen).toEqual(expected.map((path) => `datapack ${path}`));
    expect(checked).toEqual(expected.filter((path) => path.endsWith('.mcfunction')));
    expect(report.files).toEqual([...expected, 'pack.mcmeta', 'msm.export.json']);
    // The files left out are counted as before: the overlay and the Paper settings without a
    // word, the two other msm files by the usual note.
    expect(
      report.problems.filter((problem) => problem.code === ExportProblemCodes.layerSkipped),
    ).toEqual([expect.objectContaining({ message: expect.stringContaining('2 msm file(s)') })]);
  });
});
