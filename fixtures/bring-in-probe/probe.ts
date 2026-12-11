/**
 * The B1247 spike's probe (ADR 0151; `docs/PLAN-import-packs-and-mods.md`): how the game takes a pack over a mod,
 * measured on one target. Answers in `docs/reference/spikes/b1247/README.md`.
 *
 * Run from the repository root with JDK 25 as `JAVA_HOME` (Node >= 22.18 strips types; only erasable TypeScript and
 * `node:` imports, plus the run-fabric-server helpers and B1223's generators):
 *
 *   node fixtures/bring-in-probe/probe.ts --mc 26.3 [--steps reload,start,client] [--update]
 *
 * 1. Builds, under `engine-mod/parity/build/bring-in-probe/<mc>/`, the two made-up mods `msm_bring_probe_a` (from
 *    `mod-a/`, its jar named `zz-...` so that file names and mod ids sort the other way round) and `msm_bring_probe_b`
 *    (`mod-b/`, `aa-...`), a copy of A that asks to load after B (`fabric:resource_load_order`), and every pack, adding
 *    MSM's own one-colour pictures, structure templates, a placeholder sound file and each `pack.mcmeta` (formats from
 *    `packages/targets`; no version is written here). Nothing of Minecraft's is read or copied.
 * 2. `reload`: the parity jar (`./gradlew -p parity jar`) and `tools/run-fabric-server` run `ModOverrideProbeTest` on a
 *    GameTest server with both mods (`--no-runtime`): the mods alone, then each data pack enabled on top in turn.
 * 3. `start`: in the same run folder, a plain Fabric dedicated server (the parity mod's `server` entry point
 *    `ModOverrideProbeTest`) on a new world whose `datapacks/` holds the data pack and the 1.20 folders' pack
 *    before the first start: five starts as they are, one with the jar file names swapped, one with A's ordered copy.
 * 4. `client`: the mods in the parity build's `run/mods/` and `./gradlew -p parity runClient` with
 *    `client-probe.init.gradle` runs `ModOverrideProbeClientGameTest` under Xvfb with Mesa's EGL: once in full, four
 *    more times for the mods' order alone, once with the file names swapped and once with A's ordered copy.
 *
 * The readings go to `<build>/measured.json`; the run passes when they equal this target's section of
 * `docs/reference/spikes/b1247/measured.json` (`--update` writes the section instead).
 */
import { spawn } from 'node:child_process';
import { copyFile, cp, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { serverArguments } from '../../tools/run-fabric-server/index.ts';
import { png, readFacts, template } from '../change-minecraft-probe/probe.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const STEPS = ['reload', 'start', 'client'] as const;
type Step = (typeof STEPS)[number];
type Facts = Awaited<ReturnType<typeof readFacts>>;

const A = 'msm_bring_probe_a';
const B = 'msm_bring_probe_b';
const SHARED = 'msm_bring_probe_shared';
/** The jar file names: A's sorts after B's although its mod id sorts first. */
const JAR_A = 'zz-msm-bring-probe-a.jar';
const JAR_B = 'aa-msm-bring-probe-b.jar';
/** The same jars with the names the other way round (the `swapped` runs). */
const SWAPPED_A = 'aa-msm-bring-probe-a.jar';
const SWAPPED_B = 'zz-msm-bring-probe-b.jar';
const JAR_A_ORDERED = 'zz-msm-bring-probe-a-ordered.jar';
const RESTARTS = 5;

function log(message: string): void {
  process.stdout.write(`[bring-in-probe] ${message}\n`);
}

// MSM's own generated files ------------------------------------------------------------------------------------------

const solid = (r: number, g: number, b: number) => (): number[] => [r, g, b, 255];

/** MSM's placeholder for a sound file: the game only checks that it is there until it is played. */
const TONE = Buffer.from('OggS MSM bring-in probe placeholder: never played\n', 'utf8');

async function put(file: string, bytes: Buffer | string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, bytes);
}

function mcmeta(
  format: [number, number],
  description: string,
  filter?: [string, string][],
  comment = false,
): string {
  const pack: Record<string, unknown> = {
    pack: { description, max_format: format, min_format: format, pack_format: format[0] },
  };
  if (filter !== undefined) {
    pack.filter = { block: filter.map(([namespace, path]) => ({ namespace, path })) };
  }
  const text = `${JSON.stringify(pack, null, 2)}\n`;
  return comment ? text.replace('{\n', "{\n  // MSM's own comment in pack.mcmeta (G7)\n") : text;
}

/**
 * Filters as a whole-path pattern that matches the file with or without its extension. The game matches a filter's
 * pattern anywhere in the path (B1247's G5): without the anchors `recipe/probe_unlocked` also hides
 * `recipe/probe_unlocked_alone`.
 */
const filtered = (path: string): string => `^${path.replaceAll('.', '\\.')}(\\.json)?$`;

const DATA_PACKS = [
  'datapack',
  'datapack-filter-alone',
  'datapack-g7-recipe-comment',
  'datapack-g7-recipe-comma',
  'datapack-g7-loot-comment',
  'datapack-g7-loot-comma',
  'datapack-g7-tag-comment',
  'datapack-g7-tag-comma',
  'datapack-g7-mcmeta',
  'datapack-g9',
];
const RESOURCE_PACKS = ['resourcepack', 'resourcepack-g7', 'resourcepack-g10'];

interface Jars {
  a: string;
  b: string;
  aOrdered: string;
}

/** Builds every pack and jar under `out`; returns the jars. */
export async function build(facts: Facts, out: string): Promise<Jars> {
  await rm(out, { recursive: true, force: true });
  const packs = join(out, 'packs');
  for (const folder of DATA_PACKS) {
    await mkdir(join(packs, folder), { recursive: true });
    await cp(join(HERE, folder), join(packs, folder), { recursive: true }).catch(() => undefined);
  }
  for (const folder of RESOURCE_PACKS) {
    await cp(join(HERE, folder), join(packs, folder), { recursive: true });
  }
  // The data packs' pack.mcmeta: G5's filters (the mod's recipe with its recipe advancement, a hidden recipe without
  // one, a loot table), and the recipe filtered alone with its recipe advancement left in.
  await put(
    join(packs, 'datapack', 'pack.mcmeta'),
    mcmeta(facts.data, 'MSM bring-in probe (a data pack over a mod)', [
      [A, filtered('recipe/probe_hidden')],
      [A, filtered('recipe/probe_unlocked')],
      [A, filtered('advancement/recipes/misc/probe_unlocked')],
      [A, filtered('loot_table/probe_table_hidden')],
      // Not anchored, on purpose: does it hide recipe/probe_prefix_more too?
      [A, 'recipe/probe_prefix'],
    ]),
  );
  await put(
    join(packs, 'datapack-filter-alone', 'pack.mcmeta'),
    mcmeta(facts.data, "MSM bring-in probe (a mod's recipe taken out alone)", [
      [A, filtered('recipe/probe_unlocked_alone')],
    ]),
  );
  for (const folder of DATA_PACKS.filter((name) => name.startsWith('datapack-g'))) {
    await put(
      join(packs, folder, 'pack.mcmeta'),
      mcmeta(
        facts.data,
        `MSM bring-in probe (${folder})`,
        undefined,
        folder === 'datapack-g7-mcmeta',
      ),
    );
  }
  for (const name of ['old', 'new']) {
    const folder = name === 'old' ? 'structures' : 'structure';
    await put(
      join(packs, 'datapack-g9', `data/msm_bring_probe_g9/${folder}/${name}.nbt`),
      template([2, 2, 2], 'minecraft:stone', facts.dataVersion),
    );
  }
  for (const folder of RESOURCE_PACKS) {
    await put(
      join(packs, folder, 'pack.mcmeta'),
      mcmeta(facts.resource, `MSM bring-in probe (${folder})`),
    );
  }
  const rp = join(packs, 'resourcepack', 'assets', A, 'textures');
  await put(join(rp, 'block/probe_picture.png'), png(32, 32, solid(20, 120, 230)));
  await put(join(rp, 'block/probe_model_pack.png'), png(16, 16, solid(20, 160, 160)));
  await put(join(rp, 'block/probe_state_pack.png'), png(16, 16, solid(160, 160, 20)));
  await put(join(rp, 'item/probe_item_pack.png'), png(16, 16, solid(160, 20, 160)));
  await put(
    join(packs, 'resourcepack-g10', 'assets/minecraft/optifine/ctm/msm_probe/0.png'),
    png(16, 16, solid(90, 90, 90)),
  );
  // The mods.
  const mods = join(out, 'mods');
  const modA = join(mods, 'a');
  await cp(join(HERE, 'mod-a'), modA, { recursive: true });
  const textures = join(modA, 'assets', A, 'textures');
  await put(join(textures, 'block/probe_picture.png'), png(16, 16, solid(230, 120, 20)));
  await put(join(textures, 'block/probe_model_mod.png'), png(16, 16, solid(120, 40, 160)));
  await put(join(textures, 'block/probe_state_mod.png'), png(16, 16, solid(40, 160, 40)));
  await put(join(textures, 'item/probe_item_mod.png'), png(16, 16, solid(160, 40, 40)));
  await put(join(modA, 'assets', A, 'sounds/probe/tone.ogg'), TONE);
  await put(
    join(modA, 'assets', SHARED, 'textures/block/shared.png'),
    png(16, 16, solid(200, 200, 40)),
  );
  const modB = join(mods, 'b');
  await cp(join(HERE, 'mod-b'), modB, { recursive: true });
  await put(
    join(modB, 'assets', SHARED, 'textures/block/shared.png'),
    png(32, 32, solid(40, 200, 200)),
  );
  // A's copy that asks Fabric to put its packs after B's.
  const ordered = join(mods, 'a-ordered');
  await cp(modA, ordered, { recursive: true });
  const meta = JSON.parse(await readFile(join(ordered, 'fabric.mod.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  meta.custom = { 'fabric:resource_load_order': { after: [B] } };
  await put(join(ordered, 'fabric.mod.json'), `${JSON.stringify(meta, null, 2)}\n`);
  const jars: Jars = {
    a: join(out, JAR_A),
    b: join(out, JAR_B),
    aOrdered: join(out, JAR_A_ORDERED),
  };
  await jar(modA, jars.a);
  await jar(modB, jars.b);
  await jar(ordered, jars.aOrdered);
  return jars;
}

async function jar(folder: string, file: string): Promise<void> {
  const tool = join(javaHome(), 'bin', 'jar');
  const code = await exec(
    tool,
    ['--create', '--no-manifest', '--file', file, '-C', folder, '.'],
    ROOT,
  );
  if (code !== 0) throw new Error(`jar exited with ${code} for ${folder}`);
}

function javaHome(): string {
  const home = process.env.JAVA_HOME;
  if (home === undefined || home === '') throw new Error('set JAVA_HOME to a JDK 25');
  return home;
}

function exec(
  command: string,
  args: string[],
  cwd: string,
  env: Record<string, string> = {},
  lines?: string[],
): Promise<number | null> {
  return new Promise((resolveExit, reject) => {
    log(`running ${command} ${args.join(' ')}`);
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const take = (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      process.stdout.write(text);
      if (lines !== undefined) lines.push(...text.split('\n'));
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.once('error', reject);
    child.once('close', (code) => resolveExit(code));
  });
}

// The steps ----------------------------------------------------------------------------------------------------------

/** Log lines that name the probe's packs, files or the blocks it changes and say something went wrong. */
export function problems(lines: readonly string[]): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    if (line.includes('[msm_bring_probe]')) continue;
    if (!/WARN|ERROR|Exception|Couldn't|Failed|Unknown|Missing|Invalid|not found/i.test(line))
      continue;
    if (
      !/msm_bring_probe|optifine|\.jem|hay_block|bone_block|purpur_pillar|quartz_pillar|deepslate|pack\.mcmeta/i.test(
        line,
      )
    )
      continue;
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

async function reloadStep(facts: Facts, out: string, jars: Jars): Promise<unknown> {
  const readings = join(out, 'reload.json');
  const lines: string[] = [];
  const code = await exec(
    'node',
    [
      'tools/run-fabric-server/index.ts',
      '--jar',
      jars.a,
      '--extra',
      jars.b,
      '--no-runtime',
      '--gametest',
      await parityJar(facts.mc),
      '--gametest-filter',
      'msm_parity_tests:mod_override_probe_test_*',
      '--minecraft',
      facts.mc,
      '--loader',
      facts.loader,
      '--fabric-api',
      facts.fabricApi,
      '--work',
      join(out, 'server-run'),
      '--report',
      join(out, 'reload-report.xml'),
    ],
    ROOT,
    {
      MSM_BRING_PROBE_PACKS: join(out, 'packs'),
      MSM_BRING_PROBE_OUT: readings,
      MSM_BRING_PROBE_STAGE: 'reload',
    },
    lines,
  );
  log(
    `the GameTest server's check ended with ${code} (its log rules fail on the broken packs' lines by design)`,
  );
  const report = await readFile(join(out, 'reload-report.xml'), 'utf8').catch(() => '');
  return {
    readings: JSON.parse(await readFile(readings, 'utf8')),
    test: /mod_override_probe_test_probe/.test(report)
      ? /<failure/.test(report)
        ? 'failed'
        : 'passed'
      : 'not run',
    log: problems(lines),
  };
}

/**
 * One start of a plain Fabric dedicated server in the reload step's run folder (its launcher, libraries and mods), on a
 * new world with the data pack and the 1.20 folders' pack in `world/datapacks/`; `mods` names the probe jars to put in
 * `mods/` under the given file names.
 */
async function startOnce(
  out: string,
  name: string,
  mods: [string, string][],
): Promise<{ readings: unknown; log: string[] }> {
  const runDir = join(out, 'server-run');
  for (const stale of ['world', 'logs', 'crash-reports']) {
    await rm(join(runDir, stale), { recursive: true, force: true });
  }
  const modsDir = join(runDir, 'mods');
  for (const file of await readdir(modsDir)) {
    if (file.includes('msm-bring-probe')) await rm(join(modsDir, file));
  }
  for (const [from, as] of mods) await copyFile(from, join(modsDir, as));
  for (const pack of ['datapack', 'datapack-g9']) {
    await cp(
      join(out, 'packs', pack),
      join(runDir, 'world/datapacks', `msm_bring_probe_${pack.replace('-', '_')}`),
      {
        recursive: true,
      },
    );
  }
  const readings = join(out, `start-${name}.json`);
  await rm(readings, { force: true });
  const args = serverArguments('2G', 'fabric-server-launch.jar');
  log(`start ${name}: ${args.join(' ')} in ${runDir}`);
  const child = spawn(join(javaHome(), 'bin', 'java'), args, {
    cwd: runDir,
    env: {
      ...process.env,
      MSM_BRING_PROBE_PACKS: join(out, 'packs'),
      MSM_BRING_PROBE_OUT: readings,
      MSM_BRING_PROBE_STAGE: 'start',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const lines: string[] = [];
  let stopping = false;
  const onLine = (line: string): void => {
    lines.push(line);
    process.stdout.write(`  | ${line}\n`);
    if (!stopping && /\[msm_bring_probe\] wrote \d+ readings/.test(line)) {
      stopping = true;
      child.stdin.write('stop\n');
    }
  };
  createInterface({ input: child.stdout }).on('line', onLine);
  createInterface({ input: child.stderr }).on('line', onLine);
  const timer = setTimeout(() => child.kill('SIGKILL'), 400_000);
  await new Promise<void>((done) => child.once('close', () => done()));
  clearTimeout(timer);
  const text = await readFile(readings, 'utf8').catch(() => undefined);
  if (text === undefined) throw new Error(`start ${name}: no readings (the server did not start?)`);
  return { readings: JSON.parse(text), log: problems(lines) };
}

async function startStep(out: string, jars: Jars): Promise<unknown> {
  const result: Record<string, unknown> = {};
  for (let run = 1; run <= RESTARTS; run++) {
    result[`run${run}`] = await startOnce(out, `run${run}`, [
      [jars.a, JAR_A],
      [jars.b, JAR_B],
    ]);
  }
  result.swapped = await startOnce(out, 'swapped', [
    [jars.a, SWAPPED_A],
    [jars.b, SWAPPED_B],
  ]);
  result.ordered = await startOnce(out, 'ordered', [
    [jars.aOrdered, JAR_A_ORDERED],
    [jars.b, JAR_B],
  ]);
  return result;
}

/** One `runClient` with the probe mods in the parity build's `run/mods/` under the given names. */
async function clientOnce(
  facts: Facts,
  out: string,
  name: string,
  stage: 'full' | 'order',
  mods: [string, string][],
): Promise<{ readings: unknown; log: string[] }> {
  const engine = join(ROOT, 'engine-mod');
  const modsDir = join(engine, 'parity/run/mods');
  await mkdir(modsDir, { recursive: true });
  const clear = async () => {
    for (const file of await readdir(modsDir)) {
      if (file.includes('msm-bring-probe')) await rm(join(modsDir, file));
    }
  };
  await clear();
  for (const [from, as] of mods) await copyFile(from, join(modsDir, as));
  const readings = join(out, `client-${name}.json`);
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
        MSM_BRING_PROBE_PACKS: join(out, 'packs'),
        MSM_BRING_PROBE_OUT: readings,
        MSM_BRING_PROBE_CLIENT_STAGE: stage,
        SDL_VIDEO_FORCE_EGL: '1',
        LIBGL_ALWAYS_SOFTWARE: '1',
      },
      lines,
    );
    if (code !== 0) throw new Error(`the client probe ${name} ended with ${code}`);
  } finally {
    await clear();
  }
  return { readings: JSON.parse(await readFile(readings, 'utf8')), log: problems(lines) };
}

async function clientStep(facts: Facts, out: string, jars: Jars): Promise<unknown> {
  const plain: [string, string][] = [
    [jars.a, JAR_A],
    [jars.b, JAR_B],
  ];
  const result: Record<string, unknown> = {};
  result.run1 = await clientOnce(facts, out, 'run1', 'full', plain);
  for (let run = 2; run <= RESTARTS; run++) {
    result[`run${run}`] = await clientOnce(facts, out, `run${run}`, 'order', plain);
  }
  result.swapped = await clientOnce(facts, out, 'swapped', 'order', [
    [jars.a, SWAPPED_A],
    [jars.b, SWAPPED_B],
  ]);
  result.ordered = await clientOnce(facts, out, 'ordered', 'order', [
    [jars.aOrdered, JAR_A_ORDERED],
    [jars.b, JAR_B],
  ]);
  return result;
}

// Main ---------------------------------------------------------------------------------------------------------------

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const mcAt = argv.indexOf('--mc');
  if (mcAt < 0 || argv[mcAt + 1] === undefined) {
    process.stdout.write(
      'Usage: node fixtures/bring-in-probe/probe.ts --mc <version> [--steps a,b] [--update]\n',
    );
    return 2;
  }
  const mc = argv[mcAt + 1];
  const stepsAt = argv.indexOf('--steps');
  const steps = (stepsAt >= 0 ? argv[stepsAt + 1].split(',') : [...STEPS]) as Step[];
  const update = argv.includes('--update');
  const facts = await readFacts(mc);
  const out = join(ROOT, 'engine-mod/parity/build/bring-in-probe', mc);
  const keep = join(dirname(out), `${mc}-server-run`);
  // The run folder of an earlier reload step (its launcher and libraries) survives the rebuild for the start step.
  await rm(keep, { recursive: true, force: true });
  await rename(join(out, 'server-run'), keep).catch(() => undefined);
  const jars = await build(facts, out);
  await rename(keep, join(out, 'server-run')).catch(() => undefined);
  const measured: Record<string, unknown> = {};
  if (steps.includes('reload')) measured.reload = await reloadStep(facts, out, jars);
  if (steps.includes('start')) measured.start = await startStep(out, jars);
  if (steps.includes('client')) measured.client = await clientStep(facts, out, jars);
  await writeFile(join(out, 'measured.json'), `${JSON.stringify(measured, null, 2)}\n`);
  const answersFile = join(ROOT, 'docs/reference/spikes/b1247/measured.json');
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
    log(`wrote ${steps.join(', ')} of ${key} to ${answersFile}`);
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
