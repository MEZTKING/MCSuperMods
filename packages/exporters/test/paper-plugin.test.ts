/**
 * The `paper-plugin` exporter (ADR 0134 D2, D4; B786), on hand-made lowered files: the target and
 * runtime refusals, the Fabric-only refusals with their names, the three warnings, the jar's
 * layout, `paper-plugin.yml`'s keys, the index against the shared fixture, determinism, and that
 * the entry stays out of `src/index.ts` (first paint).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stableStringify, utf8 } from '@msm/core';
import type { Json, OutputFile, Problem, Target } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createMemorySink, createZipSink, ExportProblemCodes, modOnlyIdsOf } from '../src/index';
import {
  checkPaperPlugin,
  createPaperPluginExporter,
  PAPER_BOOTSTRAPPER_CLASS,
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

/** A small game: its functions, a tag, its Paper settings, one command and the Rules bridge. */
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
    json(
      'msm/msm_sample/command/msm_signal.json',
      {
        arguments: [{ name: 'signal', type: 'word' }],
        format: 1,
        name: 'msm_signal_msm_sample',
        permission: 2,
      },
      'msm',
    ),
    {
      path: 'msm/msm_sample/script/rules/arena_rules.ts',
      contents: utf8.encode('// rules\n'),
      layer: 'msm',
      language: 'typescript',
    },
  ];
}

async function run(
  files: OutputFile[],
  options: Parameters<typeof createPaperPluginExporter>[0] = {
    loadPaperRuntimeJar: async () => runtimeJar,
  },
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

  const RUNTIME_CASES: [string, PaperPluginOptions][] = [
    ['no loader', {}],
    ['a loader with nothing', { loadPaperRuntimeJar: async () => undefined }],
    [
      'a loader that throws',
      {
        loadPaperRuntimeJar: async (): Promise<Uint8Array | undefined> => {
          throw new Error('gone');
        },
      },
    ],
    ['bytes that are not a jar', { loadPaperRuntimeJar: async () => utf8.encode('not a zip') }],
  ];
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
      loadPaperRuntimeJar: async () => runtimeJar,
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

  it('warns about Rules once, resource pack files with their count and each command with plain arguments', async () => {
    const files = [
      ...gameFiles(),
      json('assets/msm_sample/lang/en_us.json', { a: 'b' }, 'resourcepack'),
      json('assets/msm_sample/models/item/x.json', {}, 'resourcepack'),
      json('pack.mcmeta', { pack: {} }, 'resourcepack'),
    ];
    const result = await run(files);
    expect(above(result.problems).map((problem) => [problem.severity, problem.code])).toEqual([
      ['warning', ExportProblemCodes.paperRulesNotRun],
      ['warning', ExportProblemCodes.paperResourcePackApart],
      ['warning', ExportProblemCodes.paperPlainArgument],
    ]);
    const [rules, resources, plain] = result.problems;
    expect(rules?.message).toBe(
      'Rules do not run on a Paper server yet. The game itself plays from its data pack, and the plugin passes the Rules’ signals on, but nothing acts on them until a later version of MCSuperMods.',
    );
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
      'dev/mcsupermods/paper/MsmPaperBootstrap.class',
      'dev/mcsupermods/paper/MsmPaperPlugin.class',
      'msm.export.json',
      'msm/msm_sample/paper/arena/game.json',
      'msm/paper/index.json',
      'msm_pack/data/minecraft/tags/function/load.json',
      'msm_pack/data/msm_sample/function/arena/start.mcfunction',
      'msm_pack/data/msm_sample/function/msm_rules/signal/area/arena/enter.mcfunction',
      'msm_pack/pack.mcmeta',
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
      fileCount: 11,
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
    await createPaperPluginExporter({ loadPaperRuntimeJar: async () => runtimeJar }).run({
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
