/**
 * Headless vanilla server check of a building written straight into a save (B1130; ADR 0145
 * D11, A1, A3): the sample buildings' cottage, built once by the game from MSM's lowered
 * function and once by the app's own region writer, must come out the same.
 *
 * Run with `node tools/run-fabric-server/vanilla-buildings.ts [--target mc-26.3]` (Node >= 22.18
 * strips types). The fixture is `fixtures/sample-buildings` (`make_fixture.ts`): its lowered data
 * pack for the target and its project's cottage (`content/`). The game version is the target's own
 * (`packages/targets`); no version is written here.
 *
 * 1. Run 1, a new flat world with the data pack: `forceload add` over three spots of the same
 *    chunk offsets (A, B and C, 256 blocks apart), the building's function at A, and the world
 *    lock checked while the server has it open and again once it stopped.
 * 2. Between runs, through the app's copy-building jobs (`app/src/main/copy-building/jobs.ts`,
 *    which call `writeWorldBox`): a write onto land never made and one into a chunk the game
 *    left unfinished are refused, and the files are not changed; then the cottage, from the
 *    project's building and pieces (`content/`), is written at B. No point-of-interest section under it is left marked valid (the
 *    writer marks those it touches for the game to look at again).
 * 3. Run 2: `execute if blocks` compares B with A, block entities included; a villager at each
 *    house claims its own bed and bell. After the save, the light and the height maps of B's
 *    chunks match A's.
 * 4. **Take it back out** (the `putBack` job with what the write covered); run 3 compares B with
 *    the untouched C, and B's light and height maps match C's, the chunks beside the box's own
 *    included (the job marks them for the game to light again, B1130b).
 *
 * Downloads are untrusted data: written to disk and run only as the server they claim to be.
 */
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type CompoundTag,
  compoundAt,
  listAt,
  numberAt,
  stringAt,
  TAG,
} from '../measure-building-facts/nbt.ts';
import { chunkInRegion, RegionFolder } from '../measure-building-facts/region.ts';
import { type AnswerForm, type Answers, consoleAnswers, detectAnswers } from './console-answers.ts';
import { describeError, freePort, serverProperties } from './index.ts';
import {
  type Console,
  DONE,
  KNOWN_VANILLA_ERRORS,
  LOG_FAILURE,
  serverJar,
  startServer,
} from './vanilla-datapack.ts';
import { ANY_ANSWER, BLOCK_TEST } from './vanilla-templates.ts';

type Vec3 = [number, number, number];

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

/** Everything a check needs. */
export interface BuildingsOptions {
  targetId: string;
  fixture: string;
  workDir: string;
  cacheDir: string;
  java: string;
  timeoutSeconds: number;
  memory: string;
  keep: boolean;
}

export const BUILDINGS_USAGE = `Usage: node tools/run-fabric-server/vanilla-buildings.ts [options]

  --target <id>         target id (default: mc-26.3)
  --fixture <dir>       the sample buildings fixture (default: fixtures/sample-buildings)
  --work <dir>          run folder (default: <tmp>/msm-vanilla-buildings)
  --cache <dir>         download cache (default: ~/.cache/msm-fabric-server)
  --java <path>         java executable (default: $JAVA_HOME/bin/java, else java)
  --timeout <seconds>   limit of each server run (default: 600)
  --memory <size>       -Xmx value (default: 2G)
  --keep                keep the world afterwards (default: it is deleted)`;

/** Reads the command line. */
export function parseBuildingsArgs(
  argv: readonly string[],
  env: Record<string, string | undefined> = {},
): BuildingsOptions {
  const flags = new Map<string, string>();
  let keep = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === '--keep') {
      keep = true;
      continue;
    }
    if (!arg.startsWith('--')) throw new Error(`Unexpected argument ${arg}\n\n${BUILDINGS_USAGE}`);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`${arg} needs a value`);
    i++;
    flags.set(arg.slice(2), value);
  }
  const known = new Set(['target', 'fixture', 'work', 'cache', 'java', 'timeout', 'memory']);
  for (const name of flags.keys()) {
    if (!known.has(name)) throw new Error(`Unknown option --${name}\n\n${BUILDINGS_USAGE}`);
  }
  const timeout = flags.get('timeout');
  const seconds = timeout === undefined ? 600 : Number(timeout);
  if (!Number.isInteger(seconds) || seconds < 1) {
    throw new Error(`--timeout needs a whole number of 1 or more, got ${String(timeout)}`);
  }
  const javaHome = env.JAVA_HOME;
  return {
    targetId: flags.get('target') ?? 'mc-26.3',
    fixture: flags.get('fixture') ?? join(root, 'fixtures', 'sample-buildings'),
    workDir: flags.get('work') ?? join(tmpdir(), 'msm-vanilla-buildings'),
    cacheDir: flags.get('cache') ?? join(homedir(), '.cache', 'msm-fabric-server'),
    java:
      flags.get('java') ??
      (javaHome === undefined || javaHome === '' ? 'java' : join(javaHome, 'bin', 'java')),
    timeoutSeconds: seconds,
    memory: flags.get('memory') ?? '2G',
    keep,
  };
}

// The layout ---------------------------------------------------------------------------------

/** The building this check writes: the sample's cottage, with its origin and size. */
export const COTTAGE = {
  name: 'cottage',
  function: 'msm_sample_buildings:build/cottage',
  origin: [6, 0, 6] as Vec3,
  size: [12, 9, 12] as Vec3,
  /** In the box: the bed's head (a home), the bell (a meeting point), a spot inside for a villager. */
  bed: [7, 1, 5] as Vec3,
  bell: [9, 1, 9] as Vec3,
  inside: [5, 1, 7] as Vec3,
};

/** The flat world's ground: the first block of air above the grass. */
export const GROUND_Y = -60;
/** How far apart the spots are along x: a whole number of regions' chunks, out of each other's reach. */
export const SPOT_STEP = 256;
/** Where the game builds (A), where MSM writes (B) and the land left alone (C). */
export const SPOTS = {
  a: [1003, GROUND_Y, 1005] as Vec3,
  b: [1003 + SPOT_STEP, GROUND_Y, 1005] as Vec3,
  c: [1003 + 2 * SPOT_STEP, GROUND_Y, 1005] as Vec3,
};
/** The flat world's layers (the game's default flat land), as `generator-settings`. */
export const FLAT = JSON.stringify({
  biome: 'minecraft:plains',
  layers: [
    { block: 'minecraft:bedrock', height: 1 },
    { block: 'minecraft:dirt', height: 2 },
    { block: 'minecraft:grass_block', height: 1 },
  ],
});
/** Land a write may not go to: never made. */
export const NEVER_MADE: Vec3 = [50_008, GROUND_Y, 50_008];
/** How long the villagers have to claim their bed and bell. */
export const CLAIM_SECONDS = 120;
/** Blocks around a box whose light and height maps are compared. */
export const MARGIN = 16;

/** The lowest corner of the box a building with `origin` takes when placed at `spot`. */
export function boxMin(spot: Vec3, origin: Vec3 = COTTAGE.origin): Vec3 {
  return [spot[0] - origin[0], spot[1] - origin[1], spot[2] - origin[2]];
}

/** Adds two positions. */
export function plus(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

/** The chunks under a box widened by `margin` blocks, as `[cx, cz]`. */
export function chunksUnder(min: Vec3, size: Vec3, margin: number): [number, number][] {
  const chunks: [number, number][] = [];
  for (let cx = (min[0] - margin) >> 4; cx <= (min[0] + size[0] - 1 + margin) >> 4; cx++) {
    for (let cz = (min[2] - margin) >> 4; cz <= (min[2] + size[2] - 1 + margin) >> 4; cz++) {
      chunks.push([cx, cz]);
    }
  }
  return chunks;
}

/** `forceload add` over a box widened by `margin` blocks. */
export function forceloadCommand(min: Vec3, size: Vec3, margin: number): string {
  return `forceload add ${min[0] - margin} ${min[2] - margin} ${min[0] + size[0] - 1 + margin} ${min[2] + size[2] - 1 + margin}`;
}

/** `execute if blocks` comparing the box at `from` with the same box at `to`, every block. */
export function compareCommand(from: Vec3, size: Vec3, to: Vec3): string {
  const end = plus(from, [size[0] - 1, size[1] - 1, size[2] - 1]);
  return `execute if blocks ${from.join(' ')} ${end.join(' ')} ${to.join(' ')} all`;
}

/** The position a `data get entity ... value.pos` answer gives, or `undefined` when it gives none. */
export function answeredPos(line: string | undefined): Vec3 | undefined {
  const found = /\[I;\s*(-?\d+),\s*(-?\d+),\s*(-?\d+)\]/.exec(line ?? '');
  return found === null ? undefined : [Number(found[1]), Number(found[2]), Number(found[3])];
}

/** `execute if blocks`' answer: passed, with its count. */
export function passedCount(line: string | undefined): number | undefined {
  const found = /Test passed[.,] [Cc]ount: (\d+)/.exec(line ?? '');
  return found === null ? undefined : Number(found[1]);
}

// The save -----------------------------------------------------------------------------------

/** Every chunk of a folder of region files with its status (the member `statusKey`). */
export async function chunkStatuses(
  regionDir: string,
  statusKey: string,
): Promise<{ cx: number; cz: number; status: string | undefined }[]> {
  const out: { cx: number; cz: number; status: string | undefined }[] = [];
  let names: string[] = [];
  try {
    names = await readdir(regionDir);
  } catch {
    return out;
  }
  for (const name of names) {
    const found = /^r\.(-?\d+)\.(-?\d+)\.mca$/.exec(name);
    if (found === null) continue;
    const file = new Uint8Array(await readFile(join(regionDir, name)));
    if (file.length < 8192) continue;
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    for (let index = 0; index < 1024; index++) {
      if (view.getUint32(index * 4) === 0) continue;
      const cx = Number(found[1]) * 32 + (index % 32);
      const cz = Number(found[2]) * 32 + Math.floor(index / 32);
      const chunk = chunkInRegion(file, cx, cz);
      out.push({ cx, cz, status: chunk === null ? undefined : stringAt(chunk, statusKey) });
    }
  }
  return out;
}

/** A hash of every file of a folder (names and bytes), to show a refused write changed nothing. */
export async function folderHash(dir: string): Promise<string> {
  const hash = createHash('sha256');
  let names: string[] = [];
  try {
    names = (await readdir(dir)).sort();
  } catch {
    return 'none';
  }
  for (const name of names) {
    hash.update(name);
    hash.update(new Uint8Array(await readFile(join(dir, name))));
  }
  return hash.digest('hex');
}

/**
 * What a chunk of the point-of-interest file says about a position: the type it records there,
 * and whether the section holding it is marked valid (`Valid`). The region writer marks every
 * section it touches as not valid, so that the game looks at its blocks again when it loads it.
 */
export function poiAt(
  chunk: CompoundTag | null,
  pos: Vec3,
): { type: string | undefined; valid: boolean | undefined } {
  const section = compoundAt(compoundAt(chunk ?? undefined, 'Sections'), String(pos[1] >> 4));
  let type: string | undefined;
  for (const record of listAt(section, 'Records')) {
    const at = record.type === TAG.compound ? record.value.get('pos') : undefined;
    if (at?.type === TAG.intArray && [...at.value].join(',') === pos.join(','))
      type = stringAt(record, 'type');
  }
  const valid = numberAt(section, 'Valid');
  return { type, valid: valid === undefined ? undefined : valid !== 0 };
}

/** A section's light as text; a section without `BlockLight` has none (all 0). */
function lightText(tag: { type: number; value: unknown } | undefined, kind: string): string {
  if (tag === undefined && kind === 'BlockLight') return new Array(2048).fill(0).join(',');
  return arrayText(tag);
}

function arrayText(tag: { type: number; value: unknown } | undefined): string {
  if (tag === undefined) return 'none';
  if (tag.type === TAG.byteArray || tag.type === TAG.longArray || tag.type === TAG.intArray) {
    return [...(tag.value as Iterable<number | bigint>)].join(',');
  }
  return 'other';
}

/**
 * Compares the light and the height maps of the chunks under a box at `from` with the chunks
 * under the same box at `to` (the same chunk offsets): each height map, and each section's
 * `BlockLight` and `SkyLight`. Returns what differs: `beside` holds the block light of the
 * chunks next to the box's own, `differ` everything else.
 */
export async function compareLand(
  regionDir: string,
  from: Vec3,
  to: Vec3,
  size: Vec3,
): Promise<{ chunks: number; sections: number; differ: string[]; beside: string[] }> {
  const regions = new RegionFolder(regionDir);
  const dx = (to[0] >> 4) - (from[0] >> 4);
  const dz = (to[2] >> 4) - (from[2] >> 4);
  const differ: string[] = [];
  const beside: string[] = [];
  let sections = 0;
  const chunks = chunksUnder(from, size, MARGIN);
  const under = new Set(chunksUnder(from, size, 0).map((chunk) => chunk.join(',')));
  const top = from[1] + size[1] + MARGIN;
  for (const [cx, cz] of chunks) {
    const a = await regions.chunk(cx, cz);
    const b = await regions.chunk(cx + dx, cz + dz);
    if (a === null || b === null) {
      differ.push(`chunk ${cx},${cz} or ${cx + dx},${cz + dz} is not in the save`);
      continue;
    }
    const mapsA = compoundAt(a, 'Heightmaps');
    const mapsB = compoundAt(b, 'Heightmaps');
    const names = new Set([...(mapsA?.value.keys() ?? []), ...(mapsB?.value.keys() ?? [])]);
    for (const name of names) {
      if (arrayText(mapsA?.value.get(name)) !== arrayText(mapsB?.value.get(name))) {
        differ.push(`chunk ${cx},${cz}: height map ${name}`);
      }
    }
    const byY = (chunk: CompoundTag) =>
      new Map(listAt(chunk, 'sections').map((section) => [numberAt(section, 'Y'), section]));
    const sectionsA = byY(a);
    const sectionsB = byY(b);
    for (let y = -4; y <= top >> 4; y++) {
      const sa = sectionsA.get(y);
      const sb = sectionsB.get(y);
      sections++;
      for (const kind of ['BlockLight', 'SkyLight']) {
        const la = sa?.type === TAG.compound ? sa.value.get(kind) : undefined;
        const lb = sb?.type === TAG.compound ? sb.value.get(kind) : undefined;
        if (lightText(la, kind) === lightText(lb, kind)) continue;
        const text = `chunk ${cx},${cz} section ${y}: ${kind}`;
        if (kind === 'BlockLight' && !under.has(`${cx},${cz}`)) beside.push(text);
        else differ.push(text);
      }
    }
  }
  return { chunks: chunks.length, sections, differ, beside };
}

// Running ------------------------------------------------------------------------------------

function log(message: string): void {
  process.stdout.write(`[vanilla-buildings] ${message}\n`);
}

/** What a check run showed. */
export interface BuildingsOutcome {
  ok: boolean;
  failures: string[];
  notes: string[];
}

interface Run {
  server: Console;
  /** The form the server answers in (`console-answers.ts`). */
  form: AnswerForm;
  /** The answer to `datapack list enabled`, when this start read the form from it. */
  enabled: string | undefined;
  /** A command's answer, in the `System chat:` form on every version. */
  ask(command: string, pattern?: RegExp, seconds?: number): Promise<string | undefined>;
  stop(): Promise<number | null>;
}

/**
 * Starts the server in `runDir` and waits until it is done starting. Without `form` it runs
 * `datapack list enabled` and reads the form from its answer; a later start of the same server
 * jar is given the form.
 */
async function start(
  options: BuildingsOptions,
  runDir: string,
  failures: string[],
  label: string,
  form?: AnswerForm,
): Promise<Run | undefined> {
  const server = startServer(options, runDir, false);
  const timer = setTimeout(() => {
    log(`${label}: timed out after ${options.timeoutSeconds} s; stopping the server`);
    server.send('stop');
  }, options.timeoutSeconds * 1000);
  let answers: Answers | undefined;
  const run: Run = {
    server,
    form: form ?? 'system-chat',
    enabled: undefined,
    async ask(command, pattern = ANY_ANSWER, seconds = 30) {
      if (answers === undefined) throw new Error(`${label}: asked before the server started`);
      return answers.ask(command, pattern, seconds);
    },
    async stop() {
      server.send('stop');
      const code = await server.exited;
      clearTimeout(timer);
      await writeFile(
        join(runDir, `vanilla-buildings-${label}.log`),
        `${server.lines.join('\n')}\n`,
      );
      for (const line of server.lines) {
        if (!LOG_FAILURE.test(line)) continue;
        if (KNOWN_VANILLA_ERRORS.some((known) => known.test(line.trim()))) continue;
        failures.push(`${label}, log: ${line.trim()}`);
      }
      if (code !== 0) failures.push(`${label}: the server exited with status ${String(code)}`);
      return code;
    },
  };
  if ((await server.waitFor(DONE, 0, options.timeoutSeconds)) === undefined) {
    failures.push(`${label}: the server never logged "Done (" (it did not finish starting)`);
    await run.stop();
    return undefined;
  }
  if (form === undefined) {
    const detected = await detectAnswers(server);
    if (detected === undefined) {
      failures.push(
        `${label}: no answer to datapack list enabled, so the form of the answers is unknown`,
      );
      await run.stop();
      return undefined;
    }
    run.enabled = detected.enabled;
    run.form = detected.answers.form;
    answers = detected.answers;
  } else {
    answers = consoleAnswers(server, form);
  }
  return run;
}

/** Runs the whole check. */
export async function runBuildingsCheck(options: BuildingsOptions): Promise<BuildingsOutcome> {
  await import('../shared/workspace-hooks.ts');
  const { builtInTargets } = await import(join(root, 'packages/targets/all/src/index.ts'));
  const { createJobRunner } = await import(join(root, 'app/src/main/copy-building/jobs.ts'));
  const { nodeLockFileSystem } = await import(
    join(root, 'app/src/main/copy-building/world-files.ts')
  );
  const { isWorldOpen } = await import(join(root, 'packages/interop/src/world/lock.ts'));
  const { dimensionFolders } = await import(join(root, 'packages/interop/src/world/box.ts'));
  const bundle = (
    builtInTargets as {
      target: {
        id: string;
        mcVersion: string;
        loadBuildingFacts(): Promise<{ save: { statusKey: string; fullStatus: string } }>;
      };
    }[]
  ).find((entry) => entry.target.id === options.targetId);
  if (bundle === undefined) throw new Error(`no target ${options.targetId}`);
  const minecraft = bundle.target.mcVersion;
  // The Overworld's folders and the chunk status in the target's own layout (the facts', not
  // written here).
  const save = (await bundle.target.loadBuildingFacts()).save;
  const folders = dimensionFolders(save, 'minecraft:overworld')[0] as {
    region: string;
    poi: string;
  };
  const failures: string[] = [];
  const notes: string[] = [];
  const note = (message: string) => {
    notes.push(message);
    log(message);
  };

  const jar = await serverJar({ minecraft, cacheDir: options.cacheDir });
  const runDir = resolve(options.workDir);
  await mkdir(runDir, { recursive: true });
  for (const stale of ['world', 'logs', 'crash-reports']) {
    await rm(join(runDir, stale), { recursive: true, force: true });
  }
  const worldDir = join(runDir, 'world');
  const regionDir = join(worldDir, folders.region);
  await mkdir(join(worldDir, 'datapacks'), { recursive: true });
  await cp(
    join(options.fixture, 'lowered', options.targetId),
    join(worldDir, 'datapacks', 'sample-buildings'),
    {
      recursive: true,
    },
  );
  await cp(jar, join(runDir, 'server.jar'));
  await writeFile(join(runDir, 'eula.txt'), 'eula=true\n');
  await writeFile(
    join(runDir, 'server.properties'),
    `${serverProperties(await freePort())}level-type=minecraft\\:flat\ngenerator-settings=${FLAT}\ndifficulty=peaceful\nspawn-npcs=false\nspawn-animals=false\n`,
  );
  const [a, b, c] = [SPOTS.a, SPOTS.b, SPOTS.c].map((spot) => boxMin(spot)) as [Vec3, Vec3, Vec3];

  // Run 1: the game builds A; the lock while open and once closed.
  const first = await start(options, runDir, failures, 'run-1');
  if (first === undefined) return { ok: false, failures, notes };
  const enabled = first.enabled;
  if (!(enabled ?? '').includes('file/sample-buildings')) {
    failures.push(`run 1: the data pack is not enabled: ${enabled ?? 'no answer'}`);
  }
  for (const min of [a, b, c]) {
    const answer = await first.ask(forceloadCommand(min, COTTAGE.size, MARGIN));
    if (!/System chat: /.test(answer ?? ''))
      failures.push(`run 1: forceload: ${answer ?? 'no answer'}`);
  }
  await first.ask('time set noon');
  const built = await first.ask(
    `execute positioned ${SPOTS.a.join(' ')} run function ${COTTAGE.function}`,
    ANY_ANSWER,
  );
  note(`run 1: ${COTTAGE.function} at A: ${built?.replace(/^.*System chat: /, '') ?? 'no answer'}`);
  // The entry keeps the spot; the part runs a tick later and the last step a tick after that.
  await new Promise((done) => setTimeout(done, 2000));
  const bedAtA = await first.ask(
    `execute if block ${plus(a, COTTAGE.bed).join(' ')} minecraft:red_bed[part=head]`,
    BLOCK_TEST,
  );
  if (!/Test passed/.test(bedAtA ?? ''))
    failures.push(`run 1: the game built no bed at A: ${bedAtA ?? 'no answer'}`);
  // A's chunk was forceloaded before the function ran: its last step leaves it so (B1130b, F5).
  const forced = await first.ask(`forceload query ${SPOTS.a[0]} ${SPOTS.a[2]}`);
  note(
    `run 1: after the function, the chunk at A, forceloaded before it ran: ${forced?.replace(/^.*System chat: /, '') ?? 'no answer'}`,
  );
  if (!/is marked for force loading/.test(forced ?? '')) {
    failures.push(
      `run 1: the building's last step let go of A's chunk, forceloaded before it ran: ${forced ?? 'no answer'}`,
    );
  }
  const whileOpen = await isWorldOpen(nodeLockFileSystem, worldDir);
  await first.ask('save-all flush', /Saved the game|System chat: /, 60);
  await first.stop();
  const afterStop = await isWorldOpen(nodeLockFileSystem, worldDir);
  note(`the world lock: ${whileOpen} while the server ran, ${afterStop} once it stopped`);
  if (whileOpen !== 'open' && process.platform === 'linux')
    failures.push(`isWorldOpen gave ${whileOpen} while the server ran`);
  if (afterStop !== 'closed')
    failures.push(`isWorldOpen gave ${afterStop} once the server stopped`);

  // Between runs: the app's jobs.
  const runner = createJobRunner();
  let jobNumber = 0;
  let covered: Uint8Array | undefined;
  const job = async (request: Record<string, unknown>) => {
    jobNumber += 1;
    const out = await runner.run(
      { kind: 'job', job: jobNumber, targetId: options.targetId, colours: null, request },
      {
        ask: async (need: { need: string; covered?: Uint8Array }) => {
          if (need.need === 'beforeWrite') {
            covered = need.covered === undefined ? undefined : new Uint8Array(need.covered);
            return { ok: true };
          }
          if (need.need === 'pictures') return { pictures: [] };
          return { files: [] };
        },
      },
    );
    return out.result as Record<string, unknown>;
  };
  const world = { dir: worldDir, beside: [] as string[] };
  // The building as the project keeps it: its element and its pieces' structure templates.
  const content = join(options.fixture, 'content', 'msm_sample_buildings');
  const element = JSON.parse(
    await readFile(join(content, 'building', `${COTTAGE.name}.json`), 'utf8'),
  ) as {
    data: { size: Vec3; pieces: { offset: Vec3; structure: string }[] };
  };
  const pieces: { key: string; offset: Vec3; data: Uint8Array }[] = [];
  for (const piece of element.data.pieces) {
    const path = piece.structure.slice(piece.structure.indexOf(':') + 1);
    const template = JSON.parse(
      await readFile(join(content, 'structure', `${path}.json`), 'utf8'),
    ) as { data: unknown };
    pieces.push({
      key: piece.structure,
      offset: piece.offset,
      data: new TextEncoder().encode(JSON.stringify(template.data)),
    });
  }
  const place = (spot: Vec3) =>
    job({
      type: 'place',
      world,
      dimension: 'minecraft:overworld',
      spot,
      what: { type: 'pieces', size: element.data.size, pieces },
      origin: COTTAGE.origin,
      turns: 0,
      check: false,
    });
  const refused = async (label: string, spot: Vec3, reason: string) => {
    const before = await folderHash(regionDir);
    const answer = await place(spot);
    const after = await folderHash(regionDir);
    const chunks = (answer.chunks as { x: number; z: number; reason: string }[] | undefined) ?? [];
    note(
      `a write ${label}: ${answer.ok === true ? 'written' : `refused (${String(answer.reason)}: ${chunks.map((chunk) => `${chunk.x},${chunk.z} ${chunk.reason}`).join('; ')})`}; the region files ${before === after ? 'unchanged' : 'changed'}`,
    );
    if (
      answer.ok !== false ||
      answer.reason !== 'chunks' ||
      !chunks.some((chunk) => chunk.reason === reason)
    ) {
      failures.push(`a write ${label} was not refused as ${reason}: ${JSON.stringify(answer)}`);
    }
    if (before !== after) failures.push(`a refused write ${label} changed the region files`);
  };
  await refused('onto land never made', NEVER_MADE, 'missing');
  const statuses = await chunkStatuses(regionDir, save.statusKey);
  const unfinished = statuses.find(
    (chunk) => chunk.status !== undefined && chunk.status !== save.fullStatus,
  );
  note(
    `the save after run 1: ${statuses.length} chunks, ${statuses.filter((chunk) => chunk.status === save.fullStatus).length} full`,
  );
  if (unfinished === undefined) {
    failures.push('run 1 left no unfinished chunk in the save to write into');
  } else {
    note(`an unfinished chunk: ${unfinished.cx},${unfinished.cz} (${String(unfinished.status)})`);
    await refused(
      'into an unfinished chunk',
      [unfinished.cx * 16 + 8, GROUND_Y, unfinished.cz * 16 + 8],
      'not_full',
    );
  }
  const written = await place(SPOTS.b);
  if (written.ok !== true || written.checked !== false || covered === undefined) {
    failures.push(`writing the cottage at B: ${JSON.stringify(written)}`);
    return { ok: false, failures, notes };
  }
  note(`MSM wrote ${String(written.blocks)} blocks at B ${(written.at as Vec3).join(' ')}`);
  const poi = async (min: Vec3) => {
    const regions = new RegionFolder(join(worldDir, folders.poi));
    const out: Record<string, { type: string | undefined; valid: boolean | undefined }> = {};
    for (const [name, at] of [
      ['bed', plus(min, COTTAGE.bed)],
      ['bell', plus(min, COTTAGE.bell)],
    ] as const) {
      out[name] = poiAt(await regions.chunk(at[0] >> 4, at[2] >> 4), at);
    }
    return out;
  };
  const poiText = (found: Awaited<ReturnType<typeof poi>>) =>
    Object.entries(found)
      .map(
        ([name, entry]) =>
          `${name} ${entry.type ?? 'not recorded'} (section ${entry.valid === false ? 'to be checked again' : entry.valid === true ? 'valid' : 'absent'})`,
      )
      .join(', ');
  const writtenPoi = await poi(b);
  note(`points of interest at B after the write: ${poiText(writtenPoi)}`);
  // A section the game has not saved yet is looked at when it loads; a valid one must say so.
  if (writtenPoi.bed?.valid === true || writtenPoi.bell?.valid === true) {
    failures.push(
      `the write left B's point-of-interest sections marked valid: ${poiText(writtenPoi)}`,
    );
  }

  // Run 2: B against A, the villagers, then the light and the height maps.
  const second = await start(options, runDir, failures, 'run-2', first.form);
  if (second === undefined) return { ok: false, failures, notes };
  // The function's last step let A's chunks go; the villagers need all three spots ticking.
  for (const min of [a, b, c]) await second.ask(forceloadCommand(min, COTTAGE.size, MARGIN));
  const same = await second.ask(compareCommand(a, COTTAGE.size, b), BLOCK_TEST);
  note(`run 2: B against A: ${same?.replace(/^.*System chat: /, '') ?? 'no answer'}`);
  if (passedCount(same) === undefined)
    failures.push(`run 2: B is not the same as A: ${same ?? 'no answer'}`);
  await second.ask('time set noon');
  for (const [tag, min] of [
    ['msm_a', a],
    ['msm_b', b],
  ] as const) {
    await second.ask(
      `summon minecraft:villager ${plus(min, COTTAGE.inside).join(' ')} {Tags:["${tag}"]}`,
    );
  }
  const claims = [
    ['msm_a', a, 'A', 'home', COTTAGE.bed],
    ['msm_a', a, 'A', 'meeting_point', COTTAGE.bell],
    ['msm_b', b, 'B', 'home', COTTAGE.bed],
    ['msm_b', b, 'B', 'meeting_point', COTTAGE.bell],
  ] as const;
  const claimed = new Map<number, Vec3>();
  const until = Date.now() + CLAIM_SECONDS * 1000;
  while (claimed.size < claims.length && Date.now() < until) {
    for (const [index, [tag, , , memory]] of claims.entries()) {
      if (claimed.has(index)) continue;
      const found = answeredPos(
        await second.ask(
          `data get entity @e[type=minecraft:villager,tag=${tag},limit=1] Brain.memories."minecraft:${memory}".value.pos`,
          /System chat: /,
        ),
      );
      if (found !== undefined) claimed.set(index, found);
    }
    await new Promise((done) => setTimeout(done, 1000));
  }
  for (const [index, [, min, label, memory, part]] of claims.entries()) {
    const found = claimed.get(index);
    const wanted = plus(min, part);
    note(
      `run 2: the villager at ${label} has ${memory} ${found?.join(' ') ?? 'none'} (the house's ${wanted.join(' ')})`,
    );
    if (found?.join(',') !== wanted.join(',')) {
      failures.push(
        `run 2: the villager at ${label} did not claim the house's ${memory === 'home' ? 'bed' : 'bell'}`,
      );
    }
  }
  await second.ask('kill @e[type=minecraft:villager]');
  await second.ask('save-all flush', /Saved the game|System chat: /, 60);
  await second.stop();
  const gamePoi = await poi(b);
  note(`points of interest at B after run 2: ${poiText(gamePoi)}`);
  if (gamePoi.bed?.type !== 'minecraft:home' || gamePoi.bell?.type !== 'minecraft:meeting') {
    failures.push(`after run 2 the game has not recorded B's bed and bell: ${poiText(gamePoi)}`);
  }
  const landB = await compareLand(regionDir, b, a, COTTAGE.size);
  const textB = [...landB.differ, ...landB.beside];
  note(
    `after run 2: light and height maps of B against A: ${landB.chunks} chunks, ${landB.sections} sections, ${textB.length} differ${textB.length > 0 ? ` (${textB.slice(0, 8).join('; ')})` : ''}`,
  );
  if (textB.length > 0)
    failures.push(
      `after run 2: B's light or height maps differ from A's: ${textB.slice(0, 8).join('; ')}`,
    );

  // Take it back out.
  const back = await job({
    type: 'putBack',
    world,
    dimension: 'minecraft:overworld',
    at: written.at,
    box: covered,
    removeEntities: written.addedEntities,
  });
  note(
    `Take it back out: ${back.ok === true ? `wrote back ${String(back.blocks)} blocks` : JSON.stringify(back)}`,
  );
  if (back.ok !== true) failures.push(`Take it back out: ${JSON.stringify(back)}`);
  const backPoi = await poi(b);
  note(`points of interest at B after Take it back out: ${poiText(backPoi)}`);
  if (backPoi.bed?.valid === true || backPoi.bell?.valid === true) {
    failures.push(
      `Take it back out left B's point-of-interest sections marked valid: ${poiText(backPoi)}`,
    );
  }

  // Run 3: B is the land again.
  const third = await start(options, runDir, failures, 'run-3', first.form);
  if (third === undefined) return { ok: false, failures, notes };
  const again = await third.ask(compareCommand(c, COTTAGE.size, b), BLOCK_TEST);
  note(
    `run 3: B against the untouched C: ${again?.replace(/^.*System chat: /, '') ?? 'no answer'}`,
  );
  if (passedCount(again) === undefined)
    failures.push(`run 3: B is not the land it was: ${again ?? 'no answer'}`);
  await third.ask('save-all flush', /Saved the game|System chat: /, 60);
  await third.stop();
  const clearedPoi = await poi(b);
  note(`points of interest at B after run 3: ${poiText(clearedPoi)}`);
  if (clearedPoi.bed?.type !== undefined || clearedPoi.bell?.type !== undefined) {
    failures.push(`after run 3 the game still records a bed or bell at B: ${poiText(clearedPoi)}`);
  }
  const landC = await compareLand(regionDir, b, c, COTTAGE.size);
  note(
    `after run 3: light and height maps of B against C: ${landC.chunks} chunks, ${landC.sections} sections, ${landC.differ.length} differ${landC.differ.length > 0 ? ` (${landC.differ.slice(0, 8).join('; ')})` : ''}`,
  );
  if (landC.differ.length > 0)
    failures.push(
      `after run 3: B's light or height maps differ from C's: ${landC.differ.slice(0, 8).join('; ')}`,
    );
  // Take it back out marks the chunks beside the box for the game to light again (B1130b, F6),
  // so no block light the building shed beside its chunks stays.
  note(
    `after run 3: block light beside the box's chunks against C: ${landC.beside.length} sections differ`,
  );
  if (landC.beside.length > 0) {
    failures.push(
      `after run 3: block light the building shed beside its chunks is still there: ${landC.beside.slice(0, 8).join('; ')}`,
    );
  }

  if (!options.keep) await rm(worldDir, { recursive: true, force: true });
  return { ok: failures.length === 0, failures, notes };
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    process.stdout.write(`${BUILDINGS_USAGE}\n`);
    return 0;
  }
  const outcome = await runBuildingsCheck(parseBuildingsArgs(argv, process.env));
  if (outcome.ok) {
    log('PASS');
    return 0;
  }
  for (const failure of outcome.failures) log(`FAIL: ${failure}`);
  return 1;
}

const invokedPath = process.argv[1];
if (invokedPath !== undefined && resolve(invokedPath) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(`${describeError(error)}\n`);
      process.exitCode = 1;
    },
  );
}
