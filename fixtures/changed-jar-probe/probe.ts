/**
 * The B1341 spike's probe (ADR 0151 R2; plan `docs/PLAN-approved-reserves.md`, deleted at its close B1348 and folded
 * into ADR 0151): what the game does with a changed copy of a mod's jar, measured on one target. Answers in
 * `docs/reference/spikes/b1341/README.md`.
 *
 * Run from the repository root with JDK 25 as `JAVA_HOME` (Node >= 22.18 strips types; only erasable TypeScript and
 * `node:` imports, plus the run-fabric-server helpers, B1223's picture writer and this folder's jar writer):
 *
 *   node fixtures/changed-jar-probe/probe.ts --mc 26.3 [--steps jars,gametest,start,client,time] [--update]
 *
 * 1. `jars` (always built; its readings compared when named): under `engine-mod/parity/build/changed-jar-probe/<mc>/`,
 *    the made-up mod `msm_changed_jar_probe` (MSM's own words, one-colour pictures, a recipe, loot tables, a tag, a
 *    language file, block states, models, the class `ProbeInit` and the Mixin `ProbeMixin` from `mod/src/`, compiled
 *    against Fabric Loader and the Mixin library from Gradle's cache, and two nested mods, one stored and one deflated)
 *    as the JDK's `jar` tool writes it; a key made at this run's start and the mod signed with `jarsigner`; and every
 *    variant written by `changed-jar.ts` from the stored entries (see {@link VARIANTS}). Each variant is read back by
 *    Java's own readers (`JarCheck.java`) and `jarsigner -verify`.
 * 2. `gametest`: the parity jar and `tools/run-fabric-server` run `ChangedJarProbeTest` on a GameTest server with the
 *    changed copy: the copy, then the add-on's data pack enabled above it (CJ7).
 * 3. `start`: in the same run folder, one start of a plain Fabric dedicated server for each variant, the changed copy
 *    with the add-on's data pack in the world before the first start, and the original beside its changed copy; the
 *    parity mod's `server` entry point measures at the end of the first tick, or the run records that the server did
 *    not start.
 * 4. `client`: the variant in the parity build's `run/mods/` and `./gradlew -p parity runClient` with
 *    `client-probe.init.gradle` runs `ChangedJarProbeClientGameTest` under Xvfb with Mesa's EGL: the original, the
 *    changed copy with the add-on's resource pack above it, and the filter variant.
 * 5. `time` (not compared): the writer on a made-up 25 MB jar of incompressible entries, one entry replaced.
 *
 * The readings go to `<build>/measured.json`; the run passes when they equal this target's section of
 * `docs/reference/spikes/b1341/measured.json` (`--update` writes the section instead). Nothing of Minecraft's and no
 * mod or pack from anywhere else is read, copied or written.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { serverArguments } from '../../tools/run-fabric-server/index.ts';
import { png, readFacts } from '../change-minecraft-probe/probe.ts';
import { changedJar, type JarChanges, readStoredEntries } from './changed-jar.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const STEPS = ['jars', 'gametest', 'start', 'client', 'time'] as const;
type Step = (typeof STEPS)[number];
type Facts = Awaited<ReturnType<typeof readFacts>>;

export const NS = 'msm_changed_jar_probe';
const NESTED_STORED = `${NS}_stored`;
const NESTED_DEFLATED = `${NS}_deflated`;
const NESTED_STORED_PATH = 'META-INF/jars/msm-changed-jar-probe-stored.jar';
const NESTED_DEFLATED_PATH = 'META-INF/jars/msm-changed-jar-probe-deflated.jar';
/** The mod's file name, and its changed copy's as ADR 0151 R2 names it. */
const JAR = 'msm-changed-jar-probe-1.0.0.jar';
const CHANGED_JAR = 'msm-changed-jar-probe-1.0.0-changed.jar';
/** The signing key's alias: `jarsigner` names the signature files after it (`META-INF/MSMPROBE.SF`, `.RSA`). */
const ALIAS = 'msmprobe';
/** How many starts put the original and its changed copy side by side. */
const BOTH_RUNS = 6;
/** Readings reported in the build folder's `measured.json` but not compared (they are not fixed from run to run). */
const uncompared: Record<string, unknown> = {};
const STORE_PASS = 'msm-probe-key';

function log(message: string): void {
  process.stdout.write(`[changed-jar-probe] ${message}\n`);
}

// MSM's own generated files ------------------------------------------------------------------------------------------

const solid = (r: number, g: number, b: number) => (): number[] => [r, g, b, 255];

/**
 * JSON with sorted keys and two spaces, as MSM writes it; a `fabric.mod.json`'s `schemaVersion` stays first, where
 * Fabric Loader wants it (it warns otherwise).
 */
function json(value: unknown): string {
  const sort = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(sort);
    if (item !== null && typeof item === 'object') {
      return Object.fromEntries(
        Object.entries(item as Record<string, unknown>)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, inner]) => [key, sort(inner)]),
      );
    }
    return item;
  };
  const sorted = sort(value) as Record<string, unknown>;
  const first =
    sorted !== null && typeof sorted === 'object' && 'schemaVersion' in sorted
      ? { schemaVersion: sorted.schemaVersion, ...sorted }
      : sorted;
  return `${JSON.stringify(first, null, 2)}\n`;
}

function mcmeta(
  format: [number, number],
  description: string,
  filter?: [string, string][],
): string {
  const pack: Record<string, unknown> = {
    pack: { description, max_format: format, min_format: format, pack_format: format[0] },
  };
  if (filter !== undefined) {
    pack.filter = { block: filter.map(([namespace, path]) => ({ namespace, path })) };
  }
  return json(pack);
}

const shapeless = (ingredients: string[], result: string) => ({
  ingredients,
  result: { count: 1, id: result },
  type: 'minecraft:crafting_shapeless',
});
const lootOf = (item: string) => ({
  pools: [{ entries: [{ name: item, type: 'minecraft:item' }], rolls: 1 }],
});
const recipeAdvancement = (recipe: string) => ({
  criteria: {
    has_item: {
      conditions: { items: [{ items: 'minecraft:calcite' }] },
      trigger: 'minecraft:inventory_changed',
    },
    has_the_recipe: { conditions: { recipes: recipe }, trigger: 'minecraft:recipe_unlocked' },
  },
  parent: 'minecraft:recipes/root',
  requirements: [['has_item', 'has_the_recipe']],
  rewards: { recipes: [recipe] },
});
const cubeAll = (texture: string) => ({
  parent: 'minecraft:block/cube_all',
  textures: { all: texture },
});
const pillar = (model: string) => ({
  variants: Object.fromEntries(['x', 'y', 'z'].map((axis) => [`axis=${axis}`, { model }])),
});

/** The mod's own files (everything but the classes and the nested jars), by path in the jar. */
function modFiles(): Map<string, string | Buffer> {
  const files = new Map<string, string | Buffer>();
  files.set(
    'fabric.mod.json',
    json({
      depends: { fabricloader: '*', minecraft: '*' },
      description:
        "MSM's own files and code for the B1341 spike (fixtures/changed-jar-probe): what a changed copy of a mod's jar does in the game.",
      entrypoints: { main: ['dev.mcsupermods.changedjarprobe.ProbeInit'] },
      environment: '*',
      id: NS,
      jars: [{ file: NESTED_STORED_PATH }, { file: NESTED_DEFLATED_PATH }],
      license: 'MIT',
      mixins: [`${NS}.mixins.json`],
      name: 'MSM changed jar probe',
      schemaVersion: 1,
      version: '1.0.0',
    }),
  );
  files.set(
    `${NS}.mixins.json`,
    json({
      compatibilityLevel: 'JAVA_25',
      injectors: { defaultRequire: 1 },
      minVersion: '0.8',
      mixins: ['ProbeMixin'],
      package: 'dev.mcsupermods.changedjarprobe.mixin',
      required: true,
    }),
  );
  const data = `data/${NS}`;
  files.set(
    `${data}/recipe/probe_recipe.json`,
    json(shapeless(['minecraft:tuff', 'minecraft:calcite'], 'minecraft:stick')),
  );
  files.set(`${data}/loot_table/probe_table.json`, json(lootOf('minecraft:apple')));
  files.set(
    `${data}/tags/block/probe.json`,
    json({ values: ['minecraft:andesite', 'minecraft:stone'] }),
  );
  for (const [id, result] of [
    ['probe_removed', 'minecraft:flint'],
    ['probe_removed_alone', 'minecraft:clay_ball'],
  ]) {
    files.set(`${data}/recipe/${id}.json`, json(shapeless(['minecraft:calcite'], result)));
    files.set(
      `${data}/advancement/recipes/misc/${id}.json`,
      json(recipeAdvancement(`${NS}:${id}`)),
    );
  }
  files.set(`${data}/loot_table/probe_filtered.json`, json(lootOf('minecraft:egg')));
  const assets = `assets/${NS}`;
  files.set(
    `${assets}/lang/en_us.json`,
    json({ [`${NS}.changed`]: 'original', [`${NS}.kept`]: 'kept' }),
  );
  files.set(`${assets}/textures/block/probe_picture.png`, png(16, 16, solid(230, 120, 20)));
  files.set(`${assets}/textures/block/probe_filtered.png`, png(16, 16, solid(90, 90, 200)));
  files.set(`${assets}/textures/block/probe_model_original.png`, png(16, 16, solid(120, 40, 160)));
  files.set(`${assets}/textures/block/state_original.png`, png(16, 16, solid(40, 160, 40)));
  files.set(
    `${assets}/models/block/probe_model.json`,
    json(cubeAll(`${NS}:block/probe_model_original`)),
  );
  files.set(
    `${assets}/models/block/state_original.json`,
    json(cubeAll(`${NS}:block/state_original`)),
  );
  files.set(
    'assets/minecraft/blockstates/hay_block.json',
    json(pillar(`${NS}:block/state_original`)),
  );
  files.set('assets/minecraft/blockstates/deepslate.json', json(pillar(`${NS}:block/probe_model`)));
  return files;
}

/** A nested mod: its `fabric.mod.json` and one recipe. */
function nestedFiles(id: string): Map<string, string> {
  return new Map([
    [
      'fabric.mod.json',
      json({
        description: "MSM's own nested mod for the B1341 spike.",
        environment: '*',
        id,
        license: 'MIT',
        name: `MSM changed jar probe, nested (${id})`,
        schemaVersion: 1,
        version: '1.0.0',
      }),
    ],
    [`data/${id}/recipe/nested.json`, json(shapeless(['minecraft:gravel'], 'minecraft:flint'))],
  ]);
}

const utf8 = (text: string | Buffer): Buffer =>
  typeof text === 'string' ? Buffer.from(text, 'utf8') : text;

/**
 * The changed copy's changes (ADR 0151 R2's rules): CJ1 a picture, a model and a whole block state replaced (with a
 * picture and a model added); CJ2 a recipe and a loot table replaced; CJ3 a tag written whole with an addition and an
 * entry taken out; CJ4 the language file with one line changed and one added over the mod's; CJ5 a recipe taken out
 * with its recipe advancement.
 */
export function changes(): JarChanges {
  const data = `data/${NS}`;
  const assets = `assets/${NS}`;
  return {
    put: new Map<string, Uint8Array>([
      [`${assets}/textures/block/probe_picture.png`, png(32, 32, solid(20, 120, 230))],
      [`${assets}/textures/block/probe_model_changed.png`, png(16, 16, solid(20, 160, 160))],
      [
        `${assets}/models/block/probe_model.json`,
        utf8(json(cubeAll(`${NS}:block/probe_model_changed`))),
      ],
      [`${assets}/textures/block/state_changed.png`, png(16, 16, solid(160, 160, 20))],
      [
        `${assets}/models/block/state_changed.json`,
        utf8(json(cubeAll(`${NS}:block/state_changed`))),
      ],
      [
        'assets/minecraft/blockstates/hay_block.json',
        utf8(json(pillar(`${NS}:block/state_changed`))),
      ],
      [
        `${data}/recipe/probe_recipe.json`,
        utf8(json(shapeless(['minecraft:tuff', 'minecraft:calcite'], 'minecraft:blaze_rod'))),
      ],
      [`${data}/loot_table/probe_table.json`, utf8(json(lootOf('minecraft:golden_apple')))],
      [
        `${data}/tags/block/probe.json`,
        utf8(json({ values: ['minecraft:cobblestone', 'minecraft:stone'] })),
      ],
      [
        `${assets}/lang/en_us.json`,
        utf8(
          json({ [`${NS}.added`]: 'added', [`${NS}.changed`]: 'changed', [`${NS}.kept`]: 'kept' }),
        ),
      ],
    ]),
    remove: new Set([
      `${data}/recipe/probe_removed.json`,
      `${data}/advancement/recipes/misc/probe_removed.json`,
    ]),
  };
}

/** CJ6: the jar's own `pack.mcmeta`, added, with an anchored filter over its own files and one of Minecraft's. */
function filterChanges(facts: Facts): JarChanges {
  return {
    put: new Map([
      [
        'pack.mcmeta',
        utf8(
          mcmeta(facts.data, 'MSM changed jar probe (a filter in the jar)', [
            [`^${NS}$`, '^loot_table/probe_filtered(\\.json)?$'],
            [`^${NS}$`, '^textures/block/probe_filtered(\\.png)?$'],
            ['^minecraft$', '^loot_table/blocks/calcite(\\.json)?$'],
          ]),
        ),
      ],
    ]),
    remove: new Set(),
  };
}

/** The add-on's packs above the changed copy (CJ7), at the mod's own paths. */
async function addonPacks(facts: Facts, packs: string): Promise<void> {
  const dataPack = join(packs, 'addon-data');
  await put(
    join(dataPack, 'pack.mcmeta'),
    mcmeta(facts.data, 'MSM changed jar probe add-on (data)'),
  );
  await put(
    join(dataPack, `data/${NS}/recipe/probe_recipe.json`),
    json(shapeless(['minecraft:tuff', 'minecraft:calcite'], 'minecraft:diamond')),
  );
  await put(
    join(dataPack, `data/${NS}/loot_table/probe_table.json`),
    json(lootOf('minecraft:diamond')),
  );
  await put(
    join(dataPack, `data/${NS}/tags/block/probe.json`),
    json({ values: ['minecraft:diamond_block'] }),
  );
  const resourcePack = join(packs, 'addon-resources');
  await put(
    join(resourcePack, 'pack.mcmeta'),
    mcmeta(facts.resource, 'MSM changed jar probe add-on (resources)'),
  );
  await put(
    join(resourcePack, `assets/${NS}/textures/block/probe_picture.png`),
    png(64, 64, solid(200, 30, 30)),
  );
  await put(
    join(resourcePack, `assets/${NS}/lang/en_us.json`),
    json({ [`${NS}.changed`]: 'pack' }),
  );
}

async function put(file: string, bytes: Buffer | string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, bytes);
}

// Building the jars --------------------------------------------------------------------------------------------------

/**
 * The variants, each a jar for `mods/`: `original` as the `jar` tool wrote it; `copied` every entry copied as stored
 * with a fresh central directory (CJ8); `changed` with {@link changes} (CJ1 to CJ5, CJ8, CJ10); `removed_alone` a
 * recipe taken out without its recipe advancement (CJ5); `filter` a `pack.mcmeta` with a filter added (CJ6); `signed`
 * the original signed with `jarsigner`; `signed_copied` that copied as stored; `signed_changed` with its recipe
 * replaced; `signed_changed_stripped` the same with the signature files taken out (CJ9).
 */
export const VARIANTS = [
  'original',
  'copied',
  'changed',
  'removed_alone',
  'filter',
  'signed',
  'signed_copied',
  'signed_changed',
  'signed_changed_stripped',
] as const;
type Variant = (typeof VARIANTS)[number];

export interface Built {
  jars: Record<Variant, string>;
  packs: string;
  readings: Record<string, unknown>;
}

function javaHome(): string {
  const home = process.env.JAVA_HOME;
  if (home === undefined || home === '') throw new Error('set JAVA_HOME to a JDK 25');
  return home;
}

const tool = (name: string): string => join(javaHome(), 'bin', name);

/** A jar of the libraries the probe mod compiles against, from Gradle's cache (never downloaded here). */
async function library(group: string, name: string, version?: string): Promise<string> {
  const base = join(homedir(), '.gradle/caches/modules-2/files-2.1', group, name);
  const versions = (await readdir(base))
    .filter((v) => version === undefined || v === version)
    .sort();
  for (const v of versions.reverse()) {
    for (const hash of await readdir(join(base, v))) {
      for (const file of await readdir(join(base, v, hash))) {
        if (file === `${name}-${v}.jar`) return join(base, v, hash, file);
      }
    }
  }
  throw new Error(
    `no ${group}:${name}${version === undefined ? '' : `:${version}`} in Gradle's cache`,
  );
}

async function writeTree(folder: string, files: Map<string, string | Buffer>): Promise<void> {
  for (const [path, bytes] of files) await put(join(folder, path), bytes);
}

/** Builds the mod, its signed copy and every variant under `out`; reads each back (the `jars` readings). */
export async function build(facts: Facts, out: string): Promise<Built> {
  await rm(join(out, 'jars'), { recursive: true, force: true });
  await rm(join(out, 'work'), { recursive: true, force: true });
  await rm(join(out, 'packs'), { recursive: true, force: true });
  const work = join(out, 'work');
  const jarsDir = join(out, 'jars');
  await mkdir(jarsDir, { recursive: true });
  // The classes: javac against Fabric Loader and the Mixin library.
  const classpath = [
    await library('net.fabricmc', 'fabric-loader', facts.loader),
    await library('net.fabricmc', 'sponge-mixin'),
  ].join(':');
  const modDir = join(work, 'mod');
  const sources = join(HERE, 'mod/src/dev/mcsupermods/changedjarprobe');
  const javac = await exec(
    tool('javac'),
    [
      '--release',
      '25',
      '-proc:none',
      '-cp',
      classpath,
      '-d',
      modDir,
      join(sources, 'ProbeInit.java'),
      join(sources, 'mixin/ProbeMixin.java'),
    ],
    ROOT,
  );
  if (javac !== 0) throw new Error('the probe mod did not compile');
  await writeTree(modDir, modFiles());
  // The nested mods, the deflated one inside the mod's folder, the stored one added with `jar --update --no-compress`.
  for (const [id, path] of [
    [NESTED_STORED, NESTED_STORED_PATH],
    [NESTED_DEFLATED, NESTED_DEFLATED_PATH],
  ]) {
    const folder = join(work, id);
    await writeTree(folder, nestedFiles(id));
    const target = path === NESTED_DEFLATED_PATH ? join(modDir, path) : join(work, 'stored', path);
    await mkdir(dirname(target), { recursive: true });
    await jarTool(['--create', '--no-manifest', '--file', target, '-C', folder, '.']);
  }
  const original = join(jarsDir, 'original', JAR);
  await mkdir(dirname(original), { recursive: true });
  await jarTool(['--create', '--file', original, '-C', modDir, '.']);
  await jarTool([
    '--update',
    '--no-compress',
    '--file',
    original,
    '-C',
    join(work, 'stored'),
    NESTED_STORED_PATH,
  ]);
  // The signed copy: a key made now, in the work folder, deleted with it.
  const keystore = join(work, 'probe.p12');
  const keytool = await exec(
    tool('keytool'),
    [
      '-genkeypair',
      '-alias',
      ALIAS,
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '2',
      '-dname',
      'CN=MSM changed jar probe',
      '-storetype',
      'PKCS12',
      '-keystore',
      keystore,
      '-storepass',
      STORE_PASS,
      '-keypass',
      STORE_PASS,
    ],
    ROOT,
  );
  if (keytool !== 0) throw new Error('keytool failed');
  const signed = join(jarsDir, 'signed', JAR);
  await mkdir(dirname(signed), { recursive: true });
  const jarsigner = await exec(
    tool('jarsigner'),
    ['-keystore', keystore, '-storepass', STORE_PASS, '-signedjar', signed, original, ALIAS],
    ROOT,
  );
  if (jarsigner !== 0) throw new Error('jarsigner failed');

  const originalBytes = await readFile(original);
  const signedBytes = await readFile(signed);
  const none: JarChanges = { put: new Map(), remove: new Set() };
  const recipe = changes().put.get(`data/${NS}/recipe/probe_recipe.json`);
  if (recipe === undefined) throw new Error('no changed recipe');
  const signedChange: JarChanges = {
    put: new Map([[`data/${NS}/recipe/probe_recipe.json`, recipe]]),
    remove: new Set(),
  };
  const signatureFiles = readStoredEntries(signedBytes)
    .map((entry) => entry.name)
    .filter((name) => /^META-INF\/[^/]+\.(SF|RSA|DSA|EC)$/i.test(name));
  const written: [Variant, Buffer, JarChanges][] = [
    ['copied', originalBytes, none],
    ['changed', originalBytes, changes()],
    [
      'removed_alone',
      originalBytes,
      { put: new Map(), remove: new Set([`data/${NS}/recipe/probe_removed_alone.json`]) },
    ],
    ['filter', originalBytes, filterChanges(facts)],
    ['signed_copied', signedBytes, none],
    ['signed_changed', signedBytes, signedChange],
    [
      'signed_changed_stripped',
      signedBytes,
      { put: signedChange.put, remove: new Set(signatureFiles) },
    ],
  ];
  const jars = { original, signed } as Record<Variant, string>;
  const readings: Record<string, unknown> = {};
  const describe = (bytes: Buffer) => {
    const entries = readStoredEntries(bytes);
    return {
      entries: entries.length,
      directories: entries.filter((entry) => entry.name.endsWith('/')).length,
      storedFiles: entries.filter((entry) => entry.method === 0 && !entry.name.endsWith('/'))
        .length,
      deflated: entries.filter((entry) => entry.method === 8).length,
      withDataDescriptor: entries.filter((entry) => entry.descriptorLength > 0).length,
      signatureFiles: entries.filter((entry) =>
        /^META-INF\/[^/]+\.(SF|RSA|DSA|EC)$/i.test(entry.name),
      ).length,
    };
  };
  readings.original = { layout: describe(originalBytes) };
  readings.signed = { layout: describe(signedBytes), signatureFiles };
  for (const [variant, from, change] of written) {
    const { bytes, stats } = changedJar(from, change);
    const file = join(jarsDir, variant, variant === 'changed' ? CHANGED_JAR : JAR);
    await put(file, bytes);
    jars[variant] = file;
    readings[variant] = { layout: describe(bytes), writer: stats };
  }
  for (const variant of VARIANTS) {
    const java = await javaView(jars[variant]);
    readings[variant] = { ...(readings[variant] as object), ...java };
  }
  const packs = join(out, 'packs');
  await addonPacks(facts, packs);
  return { jars, packs, readings };
}

async function jarTool(args: string[]): Promise<void> {
  const code = await exec(tool('jar'), args, ROOT);
  if (code !== 0) throw new Error(`jar ${args.join(' ')} exited with ${code}`);
}

/** Java's own readers (`JarCheck.java`) and `jarsigner -verify` on one jar. */
async function javaView(jar: string): Promise<Record<string, unknown>> {
  const lines: string[] = [];
  const code = await exec(tool('java'), [join(HERE, 'JarCheck.java'), jar], ROOT, {}, lines, true);
  if (code !== 0) throw new Error(`JarCheck exited with ${code}`);
  const text = lines.find((line) => line.startsWith('{'));
  if (text === undefined) throw new Error('JarCheck printed nothing');
  const verify: string[] = [];
  await exec(tool('jarsigner'), ['-verify', jar], ROOT, {}, verify, true);
  const said = verify
    .map((line) => line.trim())
    .filter(
      (line) =>
        line !== '' &&
        !line.startsWith('Picked up') &&
        !line.startsWith('Warning') &&
        !line.startsWith('-'),
    )
    .map((line) => line.replaceAll(dirname(jar), '<jar folder>'));
  return { java: JSON.parse(text), jarsignerVerify: said[0] ?? 'no output' };
}

function exec(
  command: string,
  args: string[],
  cwd: string,
  env: Record<string, string> = {},
  lines?: string[],
  quiet = false,
): Promise<number | null> {
  return new Promise((resolveExit, reject) => {
    if (!quiet) log(`running ${command} ${args.join(' ')}`);
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    // Whole lines only: a chunk can end in the middle of one. stdout and stderr each keep their own unfinished line.
    const reader = () => {
      let rest = '';
      return {
        take: (chunk: Buffer) => {
          const text = chunk.toString('utf8');
          if (!quiet) process.stdout.write(text);
          const parts = (rest + text).split('\n');
          rest = parts.pop() ?? '';
          lines?.push(...parts);
        },
        end: () => {
          if (rest !== '') lines?.push(rest);
        },
      };
    };
    const out = reader();
    const err = reader();
    child.stdout.on('data', out.take);
    child.stderr.on('data', err.take);
    child.once('error', reject);
    child.once('close', (code) => {
      out.end();
      err.end();
      resolveExit(code);
    });
  });
}

// The steps ----------------------------------------------------------------------------------------------------------

/** Log lines that name the probe mod, its classes, signatures or digests and say something went wrong. */
export function problems(lines: readonly string[]): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    if (line.includes('[msm_changed_jar_probe]')) continue;
    if (
      !/WARN|ERROR|Exception|Couldn't|Failed|Unknown|Missing|Invalid|not found|Unbound/i.test(line)
    )
      continue;
    if (
      !/msm_changed_jar_probe|msm-changed-jar-probe|changedjarprobe|Probe(Init|Mixin)|MSMPROBE|signature|signer|digest|SecurityException|datapack/i.test(
        line,
      )
    ) {
      continue;
    }
    found.add(
      line
        .replace(/^\s*\| /, '')
        .replace(/^\[[^\]]*\] \[[^\]]*\]( \([^)]*\))?:? ?/, '')
        .replace(/^.*?(WARN|ERROR)\]:? ?/, '$1 ')
        .replace(/\/(tmp|home|root)\/\S+/g, '<path>')
        .slice(0, 300),
    );
  }
  return [...found].sort();
}

async function parityJar(mc: string): Promise<string> {
  const engine = join(ROOT, 'engine-mod');
  const gradle = await exec(
    './gradlew',
    ['-p', 'parity', 'jar', `-Pmc=${mc}`, '-q', '--offline'],
    engine,
  );
  if (gradle !== 0) throw new Error('the parity jar did not build');
  const libs = join(engine, 'parity/build/libs');
  const found = (await readdir(libs)).find((name) => name.endsWith(`+mc${mc}.jar`));
  if (found === undefined) throw new Error(`no parity jar for ${mc} in ${libs}`);
  return join(libs, found);
}

async function gametestStep(facts: Facts, out: string, built: Built): Promise<unknown> {
  const readings = join(out, 'gametest.json');
  await rm(readings, { force: true });
  const lines: string[] = [];
  const code = await exec(
    'node',
    [
      'tools/run-fabric-server/index.ts',
      '--jar',
      built.jars.changed,
      '--no-runtime',
      '--gametest',
      await parityJar(facts.mc),
      '--gametest-filter',
      'msm_parity_tests:changed_jar_probe_test_*',
      '--minecraft',
      facts.mc,
      '--loader',
      facts.loader,
      '--fabric-api',
      facts.fabricApi,
      '--work',
      join(out, 'server-run'),
      '--report',
      join(out, 'gametest-report.xml'),
    ],
    ROOT,
    {
      MSM_CHANGED_JAR_PROBE_PACKS: built.packs,
      MSM_CHANGED_JAR_PROBE_OUT: readings,
      MSM_CHANGED_JAR_PROBE_STAGE: 'gametest',
    },
    lines,
  );
  log(`the GameTest server's check ended with ${code}`);
  const report = await readFile(join(out, 'gametest-report.xml'), 'utf8').catch(() => '');
  return {
    check: code === 0 ? 'passed' : `exit ${code}`,
    readings: JSON.parse(await readFile(readings, 'utf8')),
    test: /changed_jar_probe_test_probe/.test(report)
      ? /<failure/.test(report)
        ? 'failed'
        : 'passed'
      : 'not run',
    log: problems(lines),
  };
}

/**
 * One start of a plain Fabric dedicated server in the GameTest step's run folder (its launcher, libraries, Fabric API
 * and the parity mod) with `jars` as the probe mod, on a new world (with the add-on's data pack in `world/datapacks/`
 * when `addon`).
 */
async function startOnce(
  out: string,
  built: Built,
  name: string,
  jars: string[],
  addon: boolean,
): Promise<unknown> {
  const runDir = join(out, 'server-run');
  for (const stale of ['world', 'logs', 'crash-reports']) {
    await rm(join(runDir, stale), { recursive: true, force: true });
  }
  const modsDir = join(runDir, 'mods');
  for (const file of await readdir(modsDir)) {
    if (file.startsWith('msm-changed-jar-probe')) await rm(join(modsDir, file));
  }
  for (const jar of jars) await copyFile(jar, join(modsDir, basename(jar)));
  if (addon) {
    await copyTreeTo(
      join(built.packs, 'addon-data'),
      join(runDir, 'world/datapacks/msm_changed_jar_probe_addon'),
    );
  }
  const readings = join(out, `start-${name}.json`);
  await rm(readings, { force: true });
  const args = serverArguments('2G', 'fabric-server-launch.jar');
  log(`start ${name}: ${args.join(' ')} in ${runDir}`);
  const child = spawn(tool('java'), args, {
    cwd: runDir,
    env: {
      ...process.env,
      MSM_CHANGED_JAR_PROBE_PACKS: built.packs,
      MSM_CHANGED_JAR_PROBE_OUT: readings,
      MSM_CHANGED_JAR_PROBE_STAGE: 'start',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const lines: string[] = [];
  let stopping = false;
  let started = false;
  const onLine = (line: string): void => {
    lines.push(line);
    process.stdout.write(`  | ${line}\n`);
    if (/Done \(/.test(line)) started = true;
    if (!stopping && /\[msm_changed_jar_probe\] wrote \d+ readings/.test(line)) {
      stopping = true;
      child.stdin.write('stop\n');
    }
  };
  createInterface({ input: child.stdout }).on('line', onLine);
  createInterface({ input: child.stderr }).on('line', onLine);
  const timer = setTimeout(() => child.kill('SIGKILL'), 400_000);
  const exit = await new Promise<number | null>((done) =>
    child.once('close', (code) => done(code)),
  );
  clearTimeout(timer);
  const text = await readFile(readings, 'utf8').catch(() => undefined);
  return {
    started: started ? 'yes' : 'no',
    exit: stopping ? 'stopped' : `exit ${exit}`,
    readings: text === undefined ? 'none' : JSON.parse(text),
    log: problems(lines),
  };
}

async function copyTreeTo(from: string, to: string): Promise<void> {
  for (const entry of await readdir(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    if (entry.isDirectory()) await copyTreeTo(source, join(to, entry.name));
    else {
      await mkdir(to, { recursive: true });
      await copyFile(source, join(to, entry.name));
    }
  }
}

async function startStep(out: string, built: Built): Promise<unknown> {
  const result: Record<string, unknown> = {};
  for (const variant of VARIANTS) {
    result[variant] = await startOnce(out, built, variant, [built.jars[variant]], false);
  }
  result.changed_addon = await startOnce(out, built, 'changed_addon', [built.jars.changed], true);
  // The original and its changed copy side by side in mods/, as a game folder would have them if the original were
  // not moved aside: several starts, since which copy Fabric Loader keeps is not fixed. Which one it kept each time
  // (by the recipe: a stick is the original's, a blaze rod the copy's) is reported but not compared.
  const runs: { started: string; readings: unknown; log: string[] }[] = [];
  for (let run = 1; run <= BOTH_RUNS; run++) {
    runs.push(
      (await startOnce(
        out,
        built,
        `both-${run}`,
        [built.jars.original, built.jars.changed],
        false,
      )) as {
        started: string;
        readings: unknown;
        log: string[];
      },
    );
  }
  const recipeKey = `start.recipe.${NS}:probe_recipe`;
  uncompared.bothKept = runs.map((run) => {
    const recipe = (run.readings as Record<string, unknown>)[recipeKey];
    return recipe === 'makes 1 minecraft:stick'
      ? 'original'
      : recipe === 'makes 1 minecraft:blaze_rod'
        ? 'changed'
        : String(recipe);
  });
  result.both = {
    runs: BOTH_RUNS,
    started: runs.every((run) => run.started === 'yes') ? 'every run' : 'not every run',
    oneCopyLoaded: runs.every(
      (run) => (run.readings as Record<string, unknown>)[`start.mod.${NS}`] === 'loaded 1.0.0',
    )
      ? 'every run'
      : 'not every run',
    log: [...new Set(runs.flatMap((run) => run.log))].sort(),
  };
  return result;
}

/** One `runClient` with the variant in the parity build's `run/mods/`. */
async function clientOnce(
  facts: Facts,
  out: string,
  built: Built,
  variant: Variant,
  stage: 'mods' | 'addon',
): Promise<unknown> {
  const engine = join(ROOT, 'engine-mod');
  const modsDir = join(engine, 'parity/run/mods');
  await mkdir(modsDir, { recursive: true });
  const clear = async () => {
    for (const file of await readdir(modsDir)) {
      if (file.startsWith('msm-changed-jar-probe')) await rm(join(modsDir, file));
    }
  };
  await clear();
  const jar = built.jars[variant];
  await copyFile(jar, join(modsDir, basename(jar)));
  const readings = join(out, `client-${variant}.json`);
  await rm(readings, { force: true });
  const lines: string[] = [];
  try {
    const code = await exec(
      'xvfb-run',
      [
        '-a',
        '-s',
        '-screen 0 1280x720x24',
        './gradlew',
        '-p',
        'parity',
        'runClient',
        `-Pmc=${facts.mc}`,
        '--offline',
        '--init-script',
        join(HERE, 'client-probe.init.gradle'),
      ],
      engine,
      {
        MSM_CHANGED_JAR_PROBE_PACKS: built.packs,
        MSM_CHANGED_JAR_PROBE_OUT: readings,
        MSM_CHANGED_JAR_PROBE_CLIENT_STAGE: stage,
        SDL_VIDEO_FORCE_EGL: '1',
        LIBGL_ALWAYS_SOFTWARE: '1',
      },
      lines,
    );
    if (code !== 0) throw new Error(`the client probe ${variant} ended with ${code}`);
  } finally {
    await clear();
  }
  return { readings: JSON.parse(await readFile(readings, 'utf8')), log: problems(lines) };
}

async function clientStep(facts: Facts, out: string, built: Built): Promise<unknown> {
  return {
    original: await clientOnce(facts, out, built, 'original', 'mods'),
    changed: await clientOnce(facts, out, built, 'changed', 'addon'),
    filter: await clientOnce(facts, out, built, 'filter', 'mods'),
  };
}

/** The writer on a made-up 25 MB jar: 400 entries of 64 KiB of random bytes, one replaced (not compared). */
async function timeStep(out: string): Promise<unknown> {
  const folder = join(out, 'work/big');
  await rm(folder, { recursive: true, force: true });
  for (let i = 0; i < 400; i++) {
    await put(
      join(folder, `data/${NS}/blob/${String(i).padStart(3, '0')}.bin`),
      randomBytes(64 * 1024),
    );
  }
  const jar = join(out, 'work/big.jar');
  await jarTool(['--create', '--file', jar, '-C', folder, '.']);
  const bytes = await readFile(jar);
  const started = performance.now();
  const { bytes: copy, stats } = changedJar(bytes, {
    put: new Map([[`data/${NS}/blob/000.bin`, randomBytes(64 * 1024)]]),
    remove: new Set(),
  });
  const ms = Math.round(performance.now() - started);
  await rm(folder, { recursive: true, force: true });
  await rm(jar, { force: true });
  return { jarBytes: bytes.length, copyBytes: copy.length, ms, stats };
}

// Main ---------------------------------------------------------------------------------------------------------------

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const mcAt = argv.indexOf('--mc');
  if (mcAt < 0 || argv[mcAt + 1] === undefined) {
    process.stdout.write(
      'Usage: node fixtures/changed-jar-probe/probe.ts --mc <version> [--steps a,b] [--update]\n',
    );
    return 2;
  }
  const mc = argv[mcAt + 1];
  const stepsAt = argv.indexOf('--steps');
  const steps = (stepsAt >= 0 ? argv[stepsAt + 1].split(',') : [...STEPS]) as Step[];
  const update = argv.includes('--update');
  const facts = await readFacts(mc);
  const out = join(ROOT, 'engine-mod/parity/build/changed-jar-probe', mc);
  await mkdir(out, { recursive: true });
  const built = await build(facts, out);
  const measured: Record<string, unknown> = {};
  if (steps.includes('jars')) measured.jars = built.readings;
  if (steps.includes('gametest')) measured.gametest = await gametestStep(facts, out, built);
  if (steps.includes('start')) measured.start = await startStep(out, built);
  if (steps.includes('client')) measured.client = await clientStep(facts, out, built);
  const time = steps.includes('time') ? await timeStep(out) : undefined;
  if (time !== undefined) log(`time: ${JSON.stringify(time)}`);
  if (Object.keys(uncompared).length > 0) log(`not compared: ${JSON.stringify(uncompared)}`);
  await writeFile(
    join(out, 'measured.json'),
    `${JSON.stringify({ ...measured, time, uncompared }, null, 2)}\n`,
  );
  await rm(join(out, 'work'), { recursive: true, force: true });
  const answersFile = join(ROOT, 'docs/reference/spikes/b1341/measured.json');
  let all: Record<string, Record<string, unknown>> = {};
  try {
    all = JSON.parse(await readFile(answersFile, 'utf8')) as Record<
      string,
      Record<string, unknown>
    >;
  } catch {
    all = {};
  }
  const key = `mc-${mc}`;
  if (update) {
    all[key] = { ...(all[key] ?? {}), ...measured };
    const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
    await mkdir(dirname(answersFile), { recursive: true });
    await writeFile(answersFile, `${JSON.stringify(sorted, null, 2)}\n`);
    log(`wrote ${Object.keys(measured).join(', ')} of ${key} to ${answersFile}`);
    return 0;
  }
  let failed = 0;
  for (const step of Object.keys(measured)) {
    const want = JSON.stringify(all[key]?.[step]);
    const got = JSON.stringify(measured[step]);
    if (want === got) {
      log(`${step}: as measured before`);
    } else {
      failed++;
      log(`${step}: differs from ${key} in ${answersFile} (see ${join(out, 'measured.json')})`);
    }
  }
  return failed === 0 ? 0 : 1;
}

const invoked = process.argv[1];
if (invoked !== undefined && resolve(invoked) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(
        `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
      );
      process.exitCode = 1;
    },
  );
}
