/**
 * The `paper-plugin` exporter (ADR 0134 D2, D4; B786), on hand-made lowered files: the target and
 * runtime refusals, the Fabric-only refusals with their names, the warnings, the jar's layout,
 * `paper-plugin.yml`'s keys, the index against the shared fixtures, determinism, and that the
 * entry stays out of `src/index.ts` (first paint). With Rules on Paper (ADR 0144; B1102): the
 * no-mod overlay applied, the Paper scripts transpiled and listed (index format 2), Rhino only
 * in a jar with a script, a command's event, and the codes `export.paper.rule-needs-mod`,
 * `export.paper.rules-run`, `export.paper.rhino-missing` and `export.transpiler-missing`.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stableStringify, utf8 } from '@msm/core';
import type { Json, OutputFile, Problem, Target } from '@msm/plugin-api';
import { PAPER_COMMAND_EVENT_ACTIONS as RULES_COMMAND_EVENT_ACTIONS } from '@msm/plugin-rules';
import { builtInTargets } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createMemorySink, createZipSink, ExportProblemCodes, modOnlyIdsOf } from '../src/index';
import {
  checkPaperPlugin,
  createPaperPluginExporter,
  PAPER_BOOTSTRAPPER_CLASS,
  PAPER_COMMAND_EVENT_ACTIONS,
  PAPER_INDEX_FORMAT,
  PAPER_INDEX_PATH,
  PAPER_LICENCE_FILE,
  PAPER_MAIN_CLASS,
  PAPER_PLUGIN_EXPORTER_ID,
  PAPER_PLUGIN_YML,
  PAPER_PLUGIN_YML_KEYS,
  type PaperCommand,
  type PaperPluginOptions,
  PLAIN_ARGUMENT_TYPES,
  paperIndexJson,
  paperPluginFileName,
  paperPluginIdentity,
  paperPluginYml,
} from '../src/paper-plugin/index';
import { createZipBytes } from '../src/zip';

const here = dirname(fileURLToPath(import.meta.url));

const paperBundle = builtInTargets.find((bundle) => bundle.target.paper !== undefined);
if (paperBundle === undefined) throw new Error('no built-in target has Paper facts');
const paperTarget: Target = paperBundle.target;
const paperFacts = paperTarget.paper as NonNullable<Target['paper']>;
const noPaperTargets = builtInTargets.filter((bundle) => bundle.target.paper === undefined);

const meta = { msmVersion: '1.5.20', plugins: ['msm.games'] };

/** A stand-in Paper runtime jar, as the Fabric exporter's tests use a stand-in runtime. */
const RUNTIME_ENTRIES: Record<string, string> = {
  'META-INF/MANIFEST.MF': 'Manifest-Version: 1.0\n',
  'META-INF/MSM.SF': 'signature',
  'META-INF/MSM.RSA': 'signature block',
  'dev/mcsupermods/paper/MsmPaperBootstrap.class': 'bootstrap class bytes',
  'dev/mcsupermods/paper/MsmPaperPlugin.class': 'plugin class bytes',
  'paper-plugin.yml': 'name: msm_paper_scaffold\n',
};
const runtimeJar = createZipBytes([
  ...Object.entries(RUNTIME_ENTRIES).map(([path, text]) => ({ path, data: utf8.encode(text) })),
  { path: 'dev/', data: new Uint8Array() },
]);

/**
 * A stand-in for the staged Rhino jar (`engine-paper`'s `rhinoJar` task, ADR 0144 A7): classes
 * and the vendored licence, no manifest and no module descriptor.
 */
const RHINO_ENTRIES: Record<string, string> = {
  'META-INF/licenses/rhino-LICENSE.txt': 'Mozilla Public License Version 2.0\n',
  'org/mozilla/javascript/Context.class': 'context class bytes',
};
const rhinoJar = createZipBytes([
  ...Object.entries(RHINO_ENTRIES).map(([path, text]) => ({ path, data: utf8.encode(text) })),
  { path: 'org/', data: new Uint8Array() },
]);

/** A stand-in transpiler: the source behind a line naming the script. */
const transpileScript: NonNullable<PaperPluginOptions['transpileScript']> = async (
  source,
  name,
) => ({ js: `// ${name}\n${source}` });

/** The host's three inputs, all there. */
const HOST: PaperPluginOptions = {
  loadPaperRuntimeJar: async () => runtimeJar,
  loadRhinoJar: async () => rhinoJar,
  transpileScript,
};

const json = (
  path: string,
  contents: Json,
  layer: OutputFile['layer'] = 'datapack',
): OutputFile => ({
  path,
  contents,
  layer,
});
const text = (path: string, body: string, language?: string): OutputFile => ({
  path,
  contents: utf8.encode(body),
  layer: 'datapack',
  ...(language === undefined ? {} : { language }),
});

/** The sidecar of a rule book (ADR 0144 A3), as `@msm/plugin-rules` writes it. */
const sidecar = (
  book: string,
  rules: Json[],
  hooks: Json[] = [],
  namespace = 'msm_sample',
): OutputFile =>
  json(`msm/${namespace}/paper/rules/${book}.json`, { format: 1, hooks, rules }, 'msm');

const script = (path: string, body: string): OutputFile => ({
  path,
  contents: utf8.encode(body),
  layer: 'msm',
  language: 'typescript',
});

const SIGNAL_COMMAND = json(
  'msm/msm_sample/command/msm_signal.json',
  {
    arguments: [{ name: 'signal', type: 'word' }],
    format: 1,
    name: 'msm_signal_msm_sample',
    permission: 2,
  },
  'msm',
);

const DATAPACK_NEEDS = "This rule needs MSM's Fabric mod or a Paper server.";

/**
 * A small game: its functions, a tag, its Paper settings, a command that runs a function, the
 * Rules bridge with one hook that stays on its signal, and the rule book `hello`: its sidecar,
 * its script for Fabric, its Paper script, and the command whose event runs the book's handler.
 * Its index is the shared fixture.
 */
function gameFiles(): OutputFile[] {
  return [
    text('data/msm_sample/function/arena/start.mcfunction', 'say start\n', 'mcfunction'),
    text(
      'data/msm_sample/function/msm_rules/signal/area/arena/enter.mcfunction',
      'msm_signal_msm_sample arena_enter\n',
      'mcfunction',
    ),
    json('data/minecraft/tags/function/load.json', { values: ['msm_sample:arena/start'] }),
    json('msm/msm_sample/paper/arena/game.json', { format: 1, game: 'msm_sample:arena' }, 'msm'),
    json(
      'msm/msm_sample/command/start_arena.json',
      {
        aliases: ['arena_start'],
        arguments: [
          { max: 10, min: 1, name: 'rounds', type: 'integer' },
          { name: 'who', type: 'players' },
          { name: 'team', optional: true, type: 'team' },
        ],
        format: 1,
        function: 'msm_sample:arena/start',
        name: 'start_arena',
        permission: 2,
      },
      'msm',
    ),
    SIGNAL_COMMAND,
    json(
      'msm/msm_sample/command/talk/hello.json',
      {
        event: 'msm_sample:hello_rules_command_used',
        events: {
          'msm_sample:hello_rules_command_used': {
            actions: [{ handler: 'msm_sample:rules/rules/hello/command_used', type: 'run_script' }],
          },
        },
        format: 1,
        name: 'hello',
      },
      'msm',
    ),
    script('msm/msm_sample/script/rules/hello.ts', '// the rules, for Fabric\n'),
    script('msm/msm_sample/paper/rules/script/hello.ts', '// the rules, for Paper\n'),
    sidecar('hello', [
      {
        datapack: 'left_out',
        fabric: 'script',
        key: 'greet',
        needs: DATAPACK_NEEDS,
        paper: 'script',
        sentence: 'When a player uses the command hello: show the message Hello.',
      },
      {
        datapack: 'left_out',
        fabric: 'script',
        key: 'enter',
        needs: DATAPACK_NEEDS,
        paper: 'script',
        sentence: 'When a player enters the arena: heal the player.',
      },
    ]),
  ];
}

/**
 * The arena with its three rules made only of commands (ADR 0144 A2): two on entering, one on
 * leaving, each hook with its signal function, its tag and the overlay's run functions.
 */
function functionFiles(): OutputFile[] {
  const run = (name: string): string => `msm_sample:msm_rules/run/arena_rules/area/arena/${name}`;
  const signal = (hook: string): string => `msm_sample:msm_rules/signal/area/arena/${hook}`;
  const overlay = (path: string, body: string): OutputFile => ({
    path: `msm/msm_sample/paper/rules/datapack/${path}`,
    contents: utf8.encode(body),
    layer: 'msm',
    language: 'mcfunction',
  });
  return [
    text('data/msm_sample/function/arena/start.mcfunction', 'say start\n', 'mcfunction'),
    text(
      'data/msm_sample/function/msm_rules/signal/area/arena/entered.mcfunction',
      'msm_signal_msm_sample enter+msm_sample+arena\n',
      'mcfunction',
    ),
    text(
      'data/msm_sample/function/msm_rules/signal/area/arena/left.mcfunction',
      'msm_signal_msm_sample leave+msm_sample+arena\n',
      'mcfunction',
    ),
    json('data/msm_sample/tags/function/msm_games/area/arena/entered.json', {
      values: ['msm_sample:arena/start', { id: signal('entered'), required: false }],
    }),
    json('data/msm_sample/tags/function/msm_games/area/arena/left.json', {
      values: [{ id: signal('left'), required: false }],
    }),
    SIGNAL_COMMAND,
    script('msm/msm_sample/script/rules/arena_rules.ts', '// the rules, for Fabric\n'),
    overlay(
      'data/msm_sample/function/msm_rules/run/arena_rules/area/arena/entered/join_red.mcfunction',
      'team join red @s\n',
    ),
    overlay(
      'data/msm_sample/function/msm_rules/run/arena_rules/area/arena/entered/welcome.mcfunction',
      'say welcome\n',
    ),
    overlay(
      'data/msm_sample/function/msm_rules/run/arena_rules/area/arena/left/bye.mcfunction',
      'say bye\n',
    ),
    sidecar(
      'arena_rules',
      ['join_red', 'welcome', 'bye'].map((key) => ({
        datapack: 'function',
        fabric: 'script',
        key,
        paper: 'function',
        sentence: `When a player enters or leaves the arena: ${key.replace('_', ' ')}.`,
      })),
      [
        {
          functions: [run('entered/join_red'), run('entered/welcome')],
          signal: signal('entered'),
          tag: 'msm_sample:msm_games/area/arena/entered',
        },
        {
          functions: [run('left/bye')],
          signal: signal('left'),
          tag: 'msm_sample:msm_games/area/arena/left',
        },
      ],
    ),
  ];
}

async function run(
  files: OutputFile[],
  options: Parameters<typeof createPaperPluginExporter>[0] = HOST,
  target: Target = paperTarget,
  projectName = 'MSM Sample',
): Promise<{ problems: Problem[]; jar: Uint8Array; written: string[] }> {
  const problems: Problem[] = [];
  const sink = createZipSink();
  const written: string[] = [];
  await createPaperPluginExporter(options).run({
    projectName,
    target,
    files,
    sink: {
      async writeFile(path, contents) {
        written.push(path);
        await sink.writeFile(path, contents);
      },
    },
    problems: { report: (problem) => problems.push(problem) },
    meta,
    options: {},
  });
  return { problems, jar: sink.finish(), written };
}

const codes = (problems: Problem[]): string[] => problems.map((problem) => problem.code);
const above = (problems: Problem[]): Problem[] =>
  problems.filter((problem) => problem.severity !== 'info');

describe('the paper-plugin exporter (B786)', () => {
  it('has its id and packages every layer, so it counts what it leaves out itself', () => {
    const exporter = createPaperPluginExporter();
    expect(exporter.id).toBe(PAPER_PLUGIN_EXPORTER_ID);
    expect(exporter.layers).toEqual(['resourcepack', 'datapack', 'msm']);
  });

  it.each(noPaperTargets.map((bundle) => [bundle.target.id] as const))(
    'refuses %s with export.no-paper-target and writes nothing',
    async (id) => {
      const target = noPaperTargets.find((bundle) => bundle.target.id === id)?.target as Target;
      const result = await run(gameFiles(), undefined, target);
      expect(codes(result.problems)).toEqual([ExportProblemCodes.noPaperTarget]);
      expect(result.problems[0]?.message).toContain('released versions');
      expect(result.written).toEqual([]);
    },
  );

  it('counts the second target without Paper facts among them', () => {
    expect(noPaperTargets.some((bundle) => bundle.target.mcVersion.startsWith('26.4'))).toBe(true); // msm-allow-version
  });

  /** Loaders that give no jar, for the runtime and for Rhino. */
  const MISSING_JARS: [string, (() => Promise<Uint8Array | undefined>) | undefined][] = [
    ['no loader', undefined],
    ['a loader with nothing', async () => undefined],
    [
      'a loader that throws',
      async (): Promise<Uint8Array | undefined> => {
        throw new Error('gone');
      },
    ],
    ['bytes that are not a jar', async () => utf8.encode('not a zip')],
  ];
  const without = (key: 'loadPaperRuntimeJar' | 'loadRhinoJar' | 'transpileScript') => {
    const { [key]: _, ...rest } = HOST;
    return rest;
  };
  const RUNTIME_CASES: [string, PaperPluginOptions][] = MISSING_JARS.map(([name, load]) => [
    name,
    {
      ...without('loadPaperRuntimeJar'),
      ...(load === undefined ? {} : { loadPaperRuntimeJar: load }),
    },
  ]);
  it.each(RUNTIME_CASES)(
    'refuses with export.paper.runtime-missing for %s and writes nothing',
    async (_, options) => {
      const result = await run(gameFiles(), options);
      expect(codes(above(result.problems))).toContain('export.paper.runtime-missing');
      expect(result.problems.filter((problem) => problem.severity === 'error')).toHaveLength(1);
      expect(result.written).toEqual([]);
    },
  );

  it('uses the problem code the app already has words for', () => {
    expect(ExportProblemCodes.paperRuntimeMissing).toBe('export.paper.runtime-missing');
    expect(ExportProblemCodes.noPaperTarget).toBe('export.no-paper-target');
  });

  it('refuses a mod with a block of its own, naming it, and writes nothing', async () => {
    const files = [
      ...gameFiles(),
      json('msm/msm_sample/block/lucky_block.json', { format: 1 }, 'msm'),
      json('msm/msm_sample/fluid/glow_water.json', { format: 1 }, 'msm'),
      json('data/msm_sample/recipe/lucky_block.json', {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:gold_ingot'],
        result: { id: 'msm_sample:lucky_block' },
      }),
    ];
    const result = await run(files, {
      ...HOST,
      modOnly: modOnlyIdsOf(
        { block: ['msm_sample:lucky_block'], item: ['msm_sample:lucky_block'] },
        ['start_arena'],
      ),
    });
    const errors = result.problems.filter((problem) => problem.severity === 'error');
    expect(codes(errors)).toEqual(Array(3).fill(ExportProblemCodes.paperFabricOnly));
    expect(errors.map((problem) => problem.message).join('\n')).toContain(
      'The block msm_sample:lucky_block',
    );
    expect(errors.map((problem) => problem.message).join('\n')).toContain(
      'The fluid msm_sample:glow_water',
    );
    expect(errors.map((problem) => problem.message).join('\n')).toContain(
      'data/msm_sample/recipe/lucky_block.json, which names msm_sample:lucky_block',
    );
    // The project's command is not mod-only on Paper: the function bridge is not refused.
    expect(errors.some((problem) => problem.file?.includes('/function/'))).toBe(false);
    expect(result.written).toEqual([]);
  });

  it('gives one refusal per element when the host names the elements', () => {
    const check = checkPaperPlugin({
      files: [
        json('msm/ns/block/a.json', {}, 'msm'),
        json('msm/ns/entity/a.json', {}, 'msm'),
        json('msm/ns/item/b.json', {}, 'msm'),
      ],
      target: paperTarget,
      elementOf: (path) => (path.endsWith('/a.json') ? 'ns:a' : 'ns:b'),
    });
    expect(check.ok).toBe(false);
    expect(check.problems.map((problem) => [problem.elementId, problem.message])).toEqual([
      ['ns:a', expect.stringContaining('The block ns:a (and 1 more file) needs MSM')],
      ['ns:b', expect.stringContaining('The item ns:b needs MSM')],
    ]);
  });

  it('refuses scripts, game rules and commands that fire an event or need a script', () => {
    const check = checkPaperPlugin({
      files: [
        {
          path: 'msm/ns/script/hello.ts',
          contents: utf8.encode(''),
          layer: 'msm',
          language: 'typescript',
        },
        json('msm/ns/game_rule/fast.json', {}, 'msm'),
        json('msm/ns/command/boom.json', { event: 'msm:boom', format: 1, name: 'boom' }, 'msm'),
        json('msm/ns/command/hello.json', { format: 1, name: 'hello' }, 'msm'),
      ],
      target: paperTarget,
    });
    expect(codes(check.problems)).toEqual(Array(4).fill(ExportProblemCodes.paperFabricOnly));
    const messages = check.problems.map((problem) => problem.message);
    expect(messages).toEqual([
      expect.stringContaining('/boom (ns:boom) fires an event'),
      expect.stringContaining('/hello (ns:hello) runs a script'),
      expect.stringContaining('The game rule ns:fast'),
      expect.stringContaining('The script ns:hello'),
    ]);
  });

  it('warns about resource pack files with their count and each command with plain arguments', async () => {
    const files = [
      ...gameFiles(),
      json('assets/msm_sample/lang/en_us.json', { a: 'b' }, 'resourcepack'),
      json('assets/msm_sample/models/item/x.json', {}, 'resourcepack'),
      json('pack.mcmeta', { pack: {} }, 'resourcepack'),
    ];
    const result = await run(files);
    expect(above(result.problems).map((problem) => [problem.severity, problem.code])).toEqual([
      ['warning', ExportProblemCodes.paperResourcePackApart],
      ['warning', ExportProblemCodes.paperPlainArgument],
    ]);
    const [resources, plain] = above(result.problems);
    expect(resources?.message).toContain('so 2 were left out');
    expect(resources?.message).toContain("set it as the server's resource pack");
    expect(plain?.message).toContain('/start_arena');
    expect(plain?.message).toContain('team (team)');
    expect(plain?.message).not.toContain('rounds');
    expect(result.written.length).toBeGreaterThan(0);
  });

  it('does not count a language file of World Type names only, which a server never shows', () => {
    const lang = `assets/ns/${paperTarget.folders.resource.lang}/en_us.json`;
    const count = (contents: Json): number =>
      checkPaperPlugin({ files: [json(lang, contents, 'resourcepack')], target: paperTarget })
        .resourcePackFiles;
    expect(count({ 'generator.ns.sky': 'Sky' })).toBe(0);
    expect(count({ 'generator.ns.sky': 'Sky', 'item.ns.x': 'X' })).toBe(1);
  });

  it('lists the 11 plain argument types of D4', () => {
    expect([...PLAIN_ARGUMENT_TYPES].sort()).toEqual(
      [
        'advancement',
        'biome_or_tag',
        'loot_table',
        'nbt',
        'objective',
        'recipe',
        'score_holder',
        'score_holders',
        'slot',
        'structure_or_tag',
        'team',
      ].sort(),
    );
  });

  it('writes the jar: runtime classes, the pack under msm_pack/, the index, the settings, the plugin file, the notice and the manifest last', async () => {
    const result = await run(gameFiles());
    expect(result.written.at(-1)).toBe('msm.export.json');
    const entries = unzipSync(result.jar);
    expect(Object.keys(entries)).toEqual([
      'LICENSE-MSM.txt',
      'META-INF/MANIFEST.MF',
      'META-INF/licenses/rhino-LICENSE.txt',
      'dev/mcsupermods/paper/MsmPaperBootstrap.class',
      'dev/mcsupermods/paper/MsmPaperPlugin.class',
      'msm.export.json',
      'msm/msm_sample/paper/arena/game.json',
      'msm/msm_sample/script/rules/hello.js',
      'msm/paper/index.json',
      'msm_pack/data/minecraft/tags/function/load.json',
      'msm_pack/data/msm_sample/function/arena/start.mcfunction',
      'msm_pack/data/msm_sample/function/msm_rules/signal/area/arena/enter.mcfunction',
      'msm_pack/pack.mcmeta',
      'org/mozilla/javascript/Context.class',
      'paper-plugin.yml',
    ]);
    // No directory entries, no signatures, the runtime's own plugin file replaced.
    expect(Object.keys(entries).some((path) => path.endsWith('/'))).toBe(false);
    expect(utf8.decode(entries['paper-plugin.yml'] as Uint8Array)).not.toContain('scaffold');
    const packMeta = JSON.parse(utf8.decode(entries['msm_pack/pack.mcmeta'] as Uint8Array));
    expect(packMeta.pack.min_format ?? packMeta.pack.pack_format).toBeDefined();
    expect(utf8.decode(entries[PAPER_LICENCE_FILE] as Uint8Array)).toContain('MIT License');
    const manifest = JSON.parse(utf8.decode(entries['msm.export.json'] as Uint8Array));
    expect(manifest).toMatchObject({
      exporter: 'paper-plugin',
      fileCount: 14,
      target: paperTarget.id,
    });
  });

  it('writes paper-plugin.yml with exactly the keys of B780 P4, in order', async () => {
    const result = await run(gameFiles());
    const yml = utf8.decode(unzipSync(result.jar)[PAPER_PLUGIN_YML] as Uint8Array);
    const keys = yml
      .trimEnd()
      .split('\n')
      .map((line) => line.slice(0, line.indexOf(':')));
    expect(keys).toEqual([...PAPER_PLUGIN_YML_KEYS]);
    expect(PAPER_PLUGIN_YML_KEYS).toEqual([
      'name',
      'version',
      'main',
      'bootstrapper',
      'api-version',
      'description',
      'authors',
    ]);
    expect(yml).toBe(
      [
        'name: "msm_sample"',
        'version: "1.0.0"',
        `main: "${PAPER_MAIN_CLASS}"`,
        `bootstrapper: "${PAPER_BOOTSTRAPPER_CLASS}"`,
        `api-version: "${paperFacts.apiVersion}"`,
        'description: "MSM Sample, made with MCSuperMods."',
        'authors: []',
        '',
      ].join('\n'),
    );
  });

  it('takes the name, version, description and authors from the mod element', () => {
    const files = [
      json(
        'fabric.mod.json',
        {
          authors: ['Ann', { name: 'Bo' }],
          description: 'Games "for" friends',
          id: 'my_games',
          name: 'My games',
          version: '2.1.0',
        },
        'msm',
      ),
    ];
    const identity = paperPluginIdentity({ projectName: 'Whatever', files });
    expect(identity).toEqual({
      id: 'my_games',
      version: '2.1.0',
      description: 'Games "for" friends',
      authors: ['Ann', 'Bo'],
    });
    expect(paperPluginFileName(identity)).toBe('my_games-2.1.0-paper.jar');
    expect(
      paperPluginYml({
        name: 'my_games',
        version: '2.1.0',
        apiVersion: paperFacts.apiVersion,
        description: identity.description,
        authors: identity.authors,
      }),
    ).toContain('description: "Games \\"for\\" friends"\nauthors: ["Ann", "Bo"]\n');
    // The metadata file is read, never refused or carried.
    expect(checkPaperPlugin({ files, target: paperTarget }).ok).toBe(true);
  });

  it('writes the index the Paper runtime reads, as in the shared fixture', async () => {
    const fixture = readFileSync(join(here, 'fixtures', 'paper', 'index-sample.json'), 'utf8');
    const result = await run(gameFiles());
    const index = utf8.decode(unzipSync(result.jar)[PAPER_INDEX_PATH] as Uint8Array);
    const expected = JSON.parse(fixture);
    expected.minBuild = paperFacts.minBuild;
    expect(JSON.parse(index)).toEqual(expected);
    expect(index).toBe(stableStringify(expected));
    // The fixture itself is what the writer gives for its input, byte for byte.
    const commands = (expected.commands as Json[]).map((command, i) => ({
      ...(command as object),
      file: `msm/msm_sample/command/${i}.json`,
    })) as unknown as PaperCommand[];
    expect(
      stableStringify(
        paperIndexJson({
          mod: 'msm_sample',
          minBuild: 273,
          namespaces: ['msm_sample'],
          commands,
          games: ['msm/msm_sample/paper/arena/game.json'],
          scripts: ['msm/msm_sample/script/rules/hello.js'],
        }),
      ),
    ).toBe(fixture);
  });

  it('writes, for its input, the index the Paper runtime reads in its own tests (engine-paper)', () => {
    // engine-paper's IndexReaderTest reads this file; the writer must give the same index for the
    // same commands, so the two sides of the format cannot drift apart.
    const runtimeFixture = JSON.parse(
      readFileSync(
        join(
          here,
          '..',
          '..',
          '..',
          'engine-paper',
          'src',
          'test',
          'resources',
          'index-sample.json',
        ),
        'utf8',
      ),
    );
    const commands = (runtimeFixture.commands as Json[]).map((command, i) => ({
      ...(command as object),
      file: `msm/${runtimeFixture.mod}/command/${i}.json`,
    })) as unknown as PaperCommand[];
    expect(
      JSON.parse(
        stableStringify(
          paperIndexJson({
            mod: runtimeFixture.mod,
            minBuild: runtimeFixture.minBuild,
            namespaces: runtimeFixture.namespaces,
            commands,
            games: runtimeFixture.games,
            scripts: runtimeFixture.scripts,
          }),
        ),
      ),
    ).toEqual(runtimeFixture);
  });

  it('gives the same bytes for the same input', async () => {
    const first = await run(gameFiles());
    const second = await run([...gameFiles()].reverse());
    expect(Buffer.from(second.jar).equals(Buffer.from(first.jar))).toBe(true);
  });

  it('carries every Paper settings file into the jar and lists it in the index', async () => {
    const files = [
      ...gameFiles(),
      json('msm/msm_sample/paper/duel/game.json', { format: 1 }, 'msm'),
    ];
    const sink = createMemorySink();
    const problems: Problem[] = [];
    await createPaperPluginExporter(HOST).run({
      projectName: 'MSM Sample',
      target: paperTarget,
      files,
      sink,
      problems: { report: (problem) => problems.push(problem) },
      meta,
      options: {},
    });
    const written = sink.files();
    expect(written.has('msm/msm_sample/paper/duel/game.json')).toBe(true);
    const index = JSON.parse(utf8.decode(written.get(PAPER_INDEX_PATH) as Uint8Array));
    expect(index.games).toEqual([
      'msm/msm_sample/paper/arena/game.json',
      'msm/msm_sample/paper/duel/game.json',
    ]);
  });

  describe('Rules on Paper (ADR 0144, B1102)', () => {
    const paths = (jar: Uint8Array): string[] => Object.keys(unzipSync(jar));
    const indexOf = (jar: Uint8Array) =>
      JSON.parse(utf8.decode(unzipSync(jar)[PAPER_INDEX_PATH] as Uint8Array)) as {
        commands: { label: string; runs: Record<string, Json> }[];
        format: number;
        scripts?: string[];
      };

    it('writes index format 2, and no scripts key in a jar without a script', async () => {
      expect(PAPER_INDEX_FORMAT).toBe(2);
      const result = await run([
        text('data/msm_sample/function/arena/start.mcfunction', 'say start\n', 'mcfunction'),
      ]);
      const index = indexOf(result.jar);
      expect(index.format).toBe(2);
      expect('scripts' in index).toBe(false);
    });

    it('carries the Paper script transpiled, at the path the runtime reads, and never Fabric’s', async () => {
      const result = await run(gameFiles());
      const entries = unzipSync(result.jar);
      expect(utf8.decode(entries['msm/msm_sample/script/rules/hello.js'] as Uint8Array)).toBe(
        '// msm/msm_sample/script/rules/hello.ts\n// the rules, for Paper\n',
      );
      expect(indexOf(result.jar).scripts).toEqual(['msm/msm_sample/script/rules/hello.js']);
      // No TypeScript, no sidecar and nothing of the overlay's folder is in the jar.
      const all = Object.keys(entries);
      expect(all.filter((path) => path.endsWith('.ts'))).toEqual([]);
      expect(all.filter((path) => path.includes('/paper/rules/'))).toEqual([]);
    });

    it('puts Rhino only into a jar that carries a script, as it was staged', async () => {
      const withScript = unzipSync((await run(gameFiles())).jar);
      for (const [path, body] of Object.entries(RHINO_ENTRIES)) {
        expect(utf8.decode(withScript[path] as Uint8Array), path).toBe(body);
      }
      let asked = 0;
      const none = await run(functionFiles(), {
        ...HOST,
        loadRhinoJar: async () => {
          asked++;
          return rhinoJar;
        },
      });
      expect(asked).toBe(0);
      expect(paths(none.jar).filter((path) => path.startsWith('org/'))).toEqual([]);
      expect(paths(none.jar)).not.toContain('META-INF/licenses/rhino-LICENSE.txt');
      // Without a script the host needs neither a transpiler nor Rhino.
      const bare = await run(functionFiles(), { loadPaperRuntimeJar: async () => runtimeJar });
      expect(above(bare.problems)).toEqual([]);
      expect(Buffer.from(bare.jar).equals(Buffer.from(none.jar))).toBe(true);
    });

    it.each(MISSING_JARS)(
      'refuses a jar with a script with export.paper.rhino-missing for %s and writes nothing',
      async (_, load) => {
        const result = await run(gameFiles(), {
          ...without('loadRhinoJar'),
          ...(load === undefined ? {} : { loadRhinoJar: load }),
        });
        const errors = result.problems.filter((problem) => problem.severity === 'error');
        expect(codes(errors)).toEqual([ExportProblemCodes.paperRhinoMissing]);
        expect(ExportProblemCodes.paperRhinoMissing).toBe('export.paper.rhino-missing');
        expect(errors[0]?.message).toContain('script engine');
        expect(result.written).toEqual([]);
      },
    );

    it('refuses a jar with a script with export.transpiler-missing without a transpiler', async () => {
      const result = await run(gameFiles(), without('transpileScript'));
      const errors = result.problems.filter((problem) => problem.severity === 'error');
      expect(codes(errors)).toEqual([ExportProblemCodes.transpilerMissing]);
      expect(result.written).toEqual([]);
    });

    it('stops on a script that does not transpile, with its problems, and writes nothing', async () => {
      const syntax: Problem = { severity: 'error', code: 'ts.1005', message: 'Line 1: ; expected' };
      const failing = await run(gameFiles(), {
        ...HOST,
        transpileScript: async () => ({ problems: [syntax] }),
      });
      expect(failing.problems.filter((problem) => problem.severity === 'error')).toEqual([
        { ...syntax, file: 'msm/msm_sample/paper/rules/script/hello.ts' },
      ]);
      expect(failing.written).toEqual([]);
      const throwing = await run(gameFiles(), {
        ...HOST,
        transpileScript: async () => {
          throw new Error('no worker');
        },
      });
      expect(codes(throwing.problems.filter((problem) => problem.severity === 'error'))).toEqual([
        ExportProblemCodes.scriptTranspileFailed,
      ]);
      expect(throwing.written).toEqual([]);
    });

    it('applies the overlay: run functions in, their tags rewritten, the signal functions and the signal command out', async () => {
      const result = await run(functionFiles(), { loadPaperRuntimeJar: async () => runtimeJar });
      expect(above(result.problems)).toEqual([]);
      const entries = unzipSync(result.jar);
      const pack = Object.keys(entries).filter((path) => path.startsWith('msm_pack/'));
      expect(pack).toEqual([
        'msm_pack/data/msm_sample/function/arena/start.mcfunction',
        'msm_pack/data/msm_sample/function/msm_rules/run/arena_rules/area/arena/entered/join_red.mcfunction',
        'msm_pack/data/msm_sample/function/msm_rules/run/arena_rules/area/arena/entered/welcome.mcfunction',
        'msm_pack/data/msm_sample/function/msm_rules/run/arena_rules/area/arena/left/bye.mcfunction',
        'msm_pack/data/msm_sample/tags/function/msm_games/area/arena/entered.json',
        'msm_pack/data/msm_sample/tags/function/msm_games/area/arena/left.json',
        'msm_pack/pack.mcmeta',
      ]);
      const tag = JSON.parse(
        utf8.decode(
          entries[
            'msm_pack/data/msm_sample/tags/function/msm_games/area/arena/entered.json'
          ] as Uint8Array,
        ),
      );
      expect(tag).toEqual({
        values: [
          'msm_sample:arena/start',
          {
            id: 'msm_sample:msm_rules/run/arena_rules/area/arena/entered/join_red',
            required: false,
          },
          {
            id: 'msm_sample:msm_rules/run/arena_rules/area/arena/entered/welcome',
            required: false,
          },
        ],
      });
      // No function sends a signal any more, so the signal command is not registered.
      expect(indexOf(result.jar).commands).toEqual([]);
      expect(Object.keys(entries).filter((path) => path.startsWith('msm/'))).toEqual([
        'msm/paper/index.json',
      ]);
    });

    it('keeps the signal command while a carried function still sends a signal', () => {
      const check = checkPaperPlugin({ files: gameFiles(), target: paperTarget });
      expect(check.commands.map((command) => command.label)).toContain('msm_signal_msm_sample');
      const gone = checkPaperPlugin({ files: functionFiles(), target: paperTarget });
      expect(gone.commands).toEqual([]);
      expect(gone.ruleScripts).toEqual(['msm/msm_sample/script/rules/arena_rules.ts']);
      expect(gone.scripts).toEqual([]);
    });

    it('counts the rules that run with export.paper.rules-run, in the check and the export', async () => {
      const result = await run([
        ...gameFiles(),
        ...functionFiles().filter((file) => !gameFiles().some((one) => one.path === file.path)),
      ]);
      const info = result.problems.filter(
        (problem) => problem.code === ExportProblemCodes.paperRulesRun,
      );
      expect(ExportProblemCodes.paperRulesRun).toBe('export.paper.rules-run');
      expect(info).toEqual([
        {
          severity: 'info',
          code: 'export.paper.rules-run',
          message: '5 rules run on your server: 3 as data pack functions, 2 by the plugin.',
        },
      ]);
      const one = checkPaperPlugin({
        files: [
          sidecar('one', [
            { datapack: 'function', fabric: 'script', key: 'a', paper: 'function', sentence: 'A.' },
          ]),
        ],
        target: paperTarget,
      });
      expect(one.problems.map((problem) => problem.message)).toEqual([
        '1 rule runs on your server: 1 as a data pack function, 0 by the plugin.',
      ]);
      // A project without rules says nothing about them.
      const none = checkPaperPlugin({
        files: [json('data/ns/tags/function/x.json', { values: [] })],
        target: paperTarget,
      });
      expect(none.problems).toEqual([]);
      expect(none.rules).toEqual([]);
    });

    it('leaves out a rule that needs the mod with a warning naming it, and the export goes ahead', async () => {
      const files = [
        ...gameFiles().filter((file) => !file.path.endsWith('/paper/rules/hello.json')),
        sidecar('hello', [
          {
            datapack: 'left_out',
            fabric: 'script',
            key: 'greet',
            needs: DATAPACK_NEEDS,
            paper: 'script',
            sentence: 'When a player uses the command hello: show the message Hello.',
          },
          {
            datapack: 'left_out',
            fabric: 'script',
            key: 'glow',
            needs: "Playing an animation needs MSM's Fabric mod.",
            paper: 'left_out',
            sentence: 'When a player uses any mob: play an animation.',
          },
          {
            datapack: 'left_out',
            fabric: 'event',
            key: 'boom',
            paper: 'event',
            sentence: 'When a player uses the command boom: explode.',
          },
        ]),
        sidecar(
          'second',
          [
            {
              datapack: 'left_out',
              fabric: 'script',
              key: 'stat',
              needs: "A rule about your own statistics needs MSM's Fabric mod.",
              paper: 'left_out',
              sentence: 'When a player joins: add 1 to the statistic Visits.',
            },
          ],
          [],
          'aaa_other',
        ),
      ];
      const elementOf = (path: string) =>
        path.endsWith('/paper/rules/hello.json') ? ('msm_sample:hello' as const) : undefined;
      const check = checkPaperPlugin({ files, target: paperTarget, elementOf });
      expect(check.ok).toBe(true);
      // Book order is the sidecars' path order, then rule order.
      expect(check.rules).toEqual([
        {
          key: 'stat',
          needs: "A rule about your own statistics needs MSM's Fabric mod.",
          route: 'left_out',
          sentence: 'When a player joins: add 1 to the statistic Visits.',
        },
        {
          key: 'greet',
          route: 'script',
          sentence: 'When a player uses the command hello: show the message Hello.',
        },
        {
          key: 'glow',
          needs: "Playing an animation needs MSM's Fabric mod.",
          route: 'left_out',
          sentence: 'When a player uses any mob: play an animation.',
        },
        { key: 'boom', route: 'event', sentence: 'When a player uses the command boom: explode.' },
      ]);
      const warnings = check.problems.filter(
        (problem) => problem.code === ExportProblemCodes.paperRuleNeedsMod,
      );
      expect(ExportProblemCodes.paperRuleNeedsMod).toBe('export.paper.rule-needs-mod');
      expect(warnings).toEqual([
        {
          severity: 'warning',
          code: 'export.paper.rule-needs-mod',
          file: 'msm/aaa_other/paper/rules/second.json',
          message:
            "When a player joins: add 1 to the statistic Visits. A rule about your own statistics needs MSM's Fabric mod. It is left out on your server.",
        },
        {
          severity: 'warning',
          code: 'export.paper.rule-needs-mod',
          file: 'msm/msm_sample/paper/rules/hello.json',
          elementId: 'msm_sample:hello',
          message:
            "When a player uses any mob: play an animation. Playing an animation needs MSM's Fabric mod. It is left out on your server.",
        },
      ]);
      expect(
        check.problems.find((problem) => problem.code === ExportProblemCodes.paperRulesRun)
          ?.message,
      ).toBe('2 rules run on your server: 0 as data pack functions, 2 by the plugin.');
      const result = await run(files);
      expect(result.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
      expect(result.written.at(-1)).toBe('msm.export.json');
    });

    it('carries a command whose event holds only the actions the Paper runtime runs', async () => {
      const result = await run(gameFiles());
      const hello = indexOf(result.jar).commands.find((command) => command.label === 'hello');
      expect(hello?.runs).toEqual({
        event: {
          actions: [{ handler: 'msm_sample:rules/rules/hello/command_used', type: 'run_script' }],
          id: 'msm_sample:hello_rules_command_used',
        },
      });
      const plain = checkPaperPlugin({
        files: [
          json(
            'msm/ns/command/boom.json',
            {
              event: 'go',
              events: {
                go: {
                  actions: [
                    { power: 2, type: 'explode' },
                    { amount: 4, target: 'other', type: 'heal' },
                  ],
                },
              },
              format: 1,
              name: 'boom',
              permission: 2,
            },
            'msm',
          ),
        ],
        target: paperTarget,
      });
      expect(plain.problems).toEqual([]);
      // The actions are the definition's own; an id without a namespace is minecraft's, as the
      // Fabric runtime reads it.
      expect(plain.commands.map((command) => command.runs)).toEqual([
        {
          event: {
            id: 'minecraft:go',
            actions: [
              { power: 2, type: 'explode' },
              { amount: 4, target: 'other', type: 'heal' },
            ],
          },
        },
      ]);
    });

    it('refuses by name a command whose event holds another action, or that also runs a function', () => {
      const command = (name: string, more: Record<string, Json>): OutputFile =>
        json(`msm/ns/command/${name}.json`, { format: 1, name, ...more }, 'msm');
      const check = checkPaperPlugin({
        files: [
          command('dance', {
            event: 'ns:dance',
            events: {
              'ns:dance': {
                actions: [
                  { amount: 1, type: 'heal' },
                  { animation: 'a', controller: 'c', type: 'play_animation' },
                ],
              },
            },
          }),
          command('chain', {
            event: 'ns:chain',
            events: { 'ns:chain': { actions: [{ event: 'ns:other', type: 'trigger_event' }] } },
          }),
          command('both', {
            event: 'ns:both',
            events: { 'ns:both': { actions: [{ amount: 1, type: 'heal' }] } },
            function: 'ns:both',
          }),
          command('lost', { event: 'ns:lost', events: {} }),
        ],
        target: paperTarget,
      });
      expect(check.ok).toBe(false);
      expect(check.commands).toEqual([]);
      expect(codes(check.problems)).toEqual(Array(4).fill(ExportProblemCodes.paperFabricOnly));
      expect(check.problems.map((problem) => problem.message)).toEqual([
        expect.stringContaining('/both (ns:both) fires an event as well as running a function'),
        expect.stringContaining('/chain (ns:chain) fires an event with the action "trigger event"'),
        expect.stringContaining(
          '/dance (ns:dance) fires an event with the action "play animation"',
        ),
        expect.stringContaining('/lost (ns:lost) fires an event, which only MSM'),
      ]);
    });

    it('holds the same list of command event actions as the Rules catalogue (ADR 0144 D5)', () => {
      expect([...PAPER_COMMAND_EVENT_ACTIONS]).toEqual([...RULES_COMMAND_EVENT_ACTIONS]);
      expect(PAPER_COMMAND_EVENT_ACTIONS).toHaveLength(12);
    });

    it('still refuses a hand-written script by name', () => {
      const check = checkPaperPlugin({
        files: [...gameFiles(), script('msm/msm_sample/script/hello.ts', '// mine\n')],
        target: paperTarget,
      });
      expect(codes(check.problems.filter((problem) => problem.severity === 'error'))).toEqual([
        ExportProblemCodes.paperFabricOnly,
      ]);
      expect(check.problems[0]?.message).toContain('The script msm_sample:hello');
    });

    it('says the retired sentence only for a rule script that no sidecar speaks for', () => {
      const legacy = checkPaperPlugin({
        files: [SIGNAL_COMMAND, script('msm/msm_sample/script/rules/old.ts', '// rules\n')],
        target: paperTarget,
      });
      expect(above(legacy.problems).map((problem) => [problem.code, problem.file])).toEqual([
        ['export.paper.rules-not-run', 'msm/msm_sample/script/rules/old.ts'],
      ]);
      expect(legacy.ok).toBe(true);
      for (const files of [gameFiles(), functionFiles()]) {
        const check = checkPaperPlugin({ files, target: paperTarget });
        expect(codes(check.problems)).not.toContain('export.paper.rules-not-run');
      }
    });

    it('refuses with export.conflict an overlay file at a path the data pack already has', async () => {
      const result = await run([
        ...functionFiles(),
        text(
          'data/msm_sample/function/msm_rules/run/arena_rules/area/arena/left/bye.mcfunction',
          'say mine\n',
          'mcfunction',
        ),
      ]);
      expect(codes(result.problems.filter((problem) => problem.severity === 'error'))).toEqual([
        ExportProblemCodes.conflict,
      ]);
      expect(result.written).toEqual([]);
    });

    it('gives the same bytes for the same input, scripts and Rhino included', async () => {
      const files = [
        ...gameFiles(),
        ...functionFiles().filter((file) => !gameFiles().some((one) => one.path === file.path)),
      ];
      const first = await run(files);
      const second = await run([...files].reverse());
      expect(first.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
      expect(first.written.length).toBeGreaterThan(0);
      expect(Buffer.from(second.jar).equals(Buffer.from(first.jar))).toBe(true);
    });
  });

  it('is its own package entry, never reached from src/index.ts (first paint)', () => {
    const source = readFileSync(join(here, '..', 'src', 'index.ts'), 'utf8');
    expect(source).not.toMatch(/paper-plugin/);
    const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
    expect(pkg.exports['./paper-plugin']).toEqual({
      types: './src/paper-plugin/index.ts',
      default: './src/paper-plugin/index.ts',
    });
  });
});
