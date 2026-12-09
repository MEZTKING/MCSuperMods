/**
 * Measures one target's building facts on its own dedicated server (ADR 0145 D8 as amended by
 * A4; the method of the B1112 spike). Four starts of the server in a scratch folder:
 *
 * 1. The server makes a flat world. A finished chunk of it gives the save's own words (the
 *    status key, the full status, the height map names, the region folder).
 * 2. The tool adds region files: the 1.12.2 chunks of `legacy.ts`, and one chunk for each release
 *    from 1.18 on holding every block name of that release, stamped with its data version. The
 *    server upgrades them all with `--forceUpgrade` and then runs, frozen (`tick freeze`), while
 *    the tool places the templates (`strict`, so no block is updated): every 1.12 named state
 *    stamped 1343, the names of 1.13 and of each release up to 1.17 stamped with theirs, and
 *    every block of the target once. The old block entity chunks are loaded and saved.
 * 3. A third start, with time running: the full blocks found in step 2, each alone in the air,
 *    mined with Silk Touch by the loot command and then left for six hundred ticks of very fast
 *    random ticks, which shows what falls, what changes by itself and what cannot be had.
 *
 * Every answer is read back from the save's region files. Nothing is kept from the scratch
 * folder.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */
import { access, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BLOCK_ENTITY_PROBES,
  type BlockEntityProbe,
  blockEntityProbes,
  caseProbes,
  LAST_NUMERIC_DATA_VERSION,
  layOut,
  type Placed,
  pairProbes,
} from './legacy.ts';
import {
  type CompoundTag,
  compound,
  compoundAt,
  listAt,
  member,
  numberAt,
  stringAt,
  type Tag,
  toSnbt,
} from './nbt.ts';
import { buildRegion, chunkInRegion, regionFileName } from './region.ts';
import {
  FIRST_CHUNK_ROUTE_DATA_VERSION,
  LAST_1_13_DATA_VERSION,
  type Release,
} from './releases.ts';
import {
  ANSWER,
  type Console,
  DONE,
  mustRun,
  prepareServer,
  runJava,
  startServer,
  stopServer,
  unpackGameClasses,
} from './server.ts';
import { stampedChunk, templateFile, templateGrid } from './stamped.ts';
import { type BlockList, parseState, TargetStates } from './states.ts';
import { SavedWorld } from './world.ts';

/** What the tool needs to know about the target it measures. */
export interface MeasureTarget {
  id: string;
  mcVersion: string;
  dataVersion: number;
  /** The data pack format, as `pack.mcmeta` takes it. */
  packFormat: { major: number; minor: number };
  /** The data pack folders of structure templates and functions. */
  structureFolder: string;
  functionFolder: string;
  blocks: BlockList;
}

export interface MeasureOptions {
  /** The scratch folder; made, and removed afterwards unless `keep`. */
  workDir: string;
  /** The vanilla server jar of the target. */
  jar: string;
  java: string;
  releases: readonly Release[];
  keep: boolean;
  echo: boolean;
  log(message: string): void;
}

/** Why a full block is not a building block. */
export type LeftOutReason =
  | 'block_entity'
  | 'glows'
  | 'falls'
  | 'needs_support'
  | 'burns_out'
  | 'not_obtainable';

/** One measured rename: `to` is `null` when the game has no block for the old name. */
export interface MeasuredRename {
  from: string;
  to: string | null;
  lastDataVersion: number;
}

/** What became of one field of an old block entity. */
export interface MeasuredField {
  /** The old value, as SNBT. */
  from: string;
  /** The members of today's block entity the field changed, as SNBT; `null` when none. */
  to: string | null;
  /** The block's state, when the field changed it. */
  state?: string;
}

/** Everything measured, before it is packed into the facts file. */
export interface Measured {
  /** 4,096 states, index `id * 16 + data`. */
  legacyTable: string[];
  /** The case probes' answers, by the keys of `caseProbes`. */
  cases: Record<string, string>;
  /** Every 1.12 named state and the target's state, sorted by the named state. */
  namedStates: [string, string][];
  renames: MeasuredRename[];
  blockEntityIds: Record<string, { id: string | null; fields: Record<string, MeasuredField> }>;
  save: { statusKey: string; fullStatus: string; heightmaps: string[]; regionFolder: string };
  buildingBlocks: { blocks: string[]; leftOut: Record<string, LeftOutReason> };
}

// Where things go (chunk coordinates, far from spawn and from each other) -------------------------

const PAIRS = { cx: 512, cz: 512, width: 8 };
const CASES = { cx: 512, cz: 528, width: 16 };
const RELEASES = { cx: 576, cz: 512 };
const ENTITIES_NEW = { cx: 640, cz: 512, width: 16 };
const ENTITIES_OLD = { cx: 640, cz: 516, width: 16 };
/** The corner of the templates, in blocks. */
const TEMPLATES = { x: 704 * 16, z: 512 * 16 };
/** Every block of the target, beside the templates. */
const EVERY_BLOCK = { x: TEMPLATES.x, z: TEMPLATES.z + 256 };
/** The full blocks of step 3. */
const FULL_BLOCKS = { x: TEMPLATES.x, z: TEMPLATES.z + 1024 };
const NAMESPACE = 'measure';
/** A flat world's first air block; the blocks of step 3 hang five above it. */
const GROUND_AIR_Y = -60;
const HANG_Y = GROUND_AIR_Y + 5;
const SILK_TOUCH_TOOL =
  'minecraft:netherite_pickaxe[minecraft:enchantments={"minecraft:silk_touch":1}]';
const SPRINT_TICKS = 600;
const FAST_RANDOM_TICKS = 4096;

const HERE = dirname(fileURLToPath(import.meta.url));

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/** The lines of the server's log that tell of a problem the measurement must not ignore. */
function problems(server: Console): string[] {
  return server.lines.filter(
    (line) => /\/(ERROR|FATAL)\]/.test(line) && !/authenticate|online-mode|OFFLINE/.test(line),
  );
}

async function writeRegions(
  regionDir: string,
  chunks: readonly { cx: number; cz: number; root: CompoundTag }[],
): Promise<void> {
  const byFile = new Map<string, { cx: number; cz: number; root: CompoundTag }[]>();
  for (const chunk of chunks) {
    const name = regionFileName(chunk.cx, chunk.cz);
    byFile.set(name, [...(byFile.get(name) ?? []), chunk]);
  }
  for (const [name, list] of byFile) {
    const path = join(regionDir, name);
    if (await exists(path))
      throw new Error(`${path} already exists: the scratch world is not fresh`);
    await writeFile(path, buildRegion(list));
  }
}

/** The save's own words, from the first finished chunk of the world the server made. */
async function saveWords(worldDir: string): Promise<Measured['save']> {
  const candidates = [join('dimensions', 'minecraft', 'overworld', 'region'), 'region'];
  for (const regionFolder of candidates) {
    const dir = join(worldDir, ...regionFolder.split(/[\\/]/));
    if (!(await exists(dir))) continue;
    for (const name of (await readdir(dir)).sort()) {
      const file = new Uint8Array(await readFile(join(dir, name)));
      const [, rx, rz] = /^r\.(-?\d+)\.(-?\d+)\.mca$/.exec(name) ?? [];
      if (rx === undefined || rz === undefined) continue;
      for (let i = 0; i < 1024; i++) {
        const chunk = chunkInRegion(file, Number(rx) * 32 + (i & 31), Number(rz) * 32 + (i >> 5));
        if (chunk === null) continue;
        for (const statusKey of ['Status', 'status']) {
          const status = stringAt(chunk, statusKey);
          const heightmaps = compoundAt(chunk, 'Heightmaps');
          if (status?.endsWith('full') === true && heightmaps !== undefined) {
            return {
              statusKey,
              fullStatus: status,
              heightmaps: [...heightmaps.value.keys()].sort(),
              regionFolder: regionFolder.split(/[\\/]/).join('/'),
            };
          }
        }
      }
    }
  }
  throw new Error("the world the server made has no finished chunk to read the save's words from");
}

interface FlatteningTables {
  /** Every 1.12 named state the game upgrades, sorted. */
  namedStates: string[];
  /** The block names of 1.13, as the flattening made them, sorted. */
  flattenedNames: string[];
  /** The 1.12 block names, sorted. */
  oldNames: string[];
  /** Block entity ids from before 1.11 and their 1.11 ids. */
  entityIds: Map<string, string>;
}

function parseFlattening(text: string): FlatteningTables {
  const named = new Set<string>();
  const flattened = new Set<string>();
  const old = new Set<string>();
  const entityIds = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const [kind, first, second] = line.split('\t');
    if (first === undefined || second === undefined) continue;
    if (kind === 'old') named.add(second);
    else if (kind === 'new') flattened.add(parseState(second).name);
    else if (kind === 'name') old.add(second);
    else if (kind === 'entity') entityIds.set(first, second);
  }
  if (named.size < 4000 || flattened.size < 400 || old.size < 200 || entityIds.size < 20) {
    throw new Error("the game's flattening tables came out too small: has the class changed?");
  }
  return {
    namedStates: [...named].sort(),
    flattenedNames: [...flattened].sort(),
    oldNames: [...old].sort(),
    entityIds,
  };
}

async function place(
  server: Console,
  template: string,
  x: number,
  y: number,
  z: number,
  strict: boolean,
): Promise<void> {
  const answer = await mustRun(
    server,
    `place template ${NAMESPACE}:${template} ${x} ${y} ${z}${strict ? ' none none 1.0 0 strict' : ''}`,
    ANSWER,
    120,
  );
  if (
    /not loaded|Invalid|Unknown|Incorrect|Failed|<--\[HERE\]|no template|not found/i.test(answer)
  ) {
    throw new Error(`placing ${template} failed: ${answer}`);
  }
}

/** Forceloads the chunks under a box of blocks, at most 256 chunks a command. */
async function forceload(
  server: Console,
  x: number,
  z: number,
  sizeX: number,
  sizeZ: number,
): Promise<void> {
  const lastChunkX = (x + sizeX - 1) >> 4;
  const lastChunkZ = (z + sizeZ - 1) >> 4;
  for (let cz = z >> 4; cz <= lastChunkZ; cz += 16) {
    for (let cx = x >> 4; cx <= lastChunkX; cx += 16) {
      const toX = Math.min(cx + 15, lastChunkX);
      const toZ = Math.min(cz + 15, lastChunkZ);
      const answer = await mustRun(
        server,
        `forceload add ${cx * 16} ${cz * 16} ${toX * 16} ${toZ * 16}`,
        ANSWER,
        300,
      );
      if (!/Marked/.test(answer)) throw new Error(`forceload failed: ${answer}`);
    }
  }
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Measures `target`. See the module's description for the steps. */
export async function measure(target: MeasureTarget, options: MeasureOptions): Promise<Measured> {
  const { log } = options;
  const states = new TargetStates(target.blocks);
  const runDir = join(options.workDir, 'server');
  const worldDir = join(runDir, 'world');
  await rm(options.workDir, { recursive: true, force: true });
  await mkdir(options.workDir, { recursive: true });
  let server: Console | undefined;
  try {
    // The names to ask about, from the game's own tables.
    log('reading the flattening tables of the game');
    const classPath = await unpackGameClasses(options.jar, join(options.workDir, 'classes'));
    const tables = parseFlattening(
      await runJava(options.java, classPath, join(HERE, 'Flattening.java'), options.workDir),
    );
    await rm(join(options.workDir, 'classes'), { recursive: true, force: true });
    for (const [oldId, id] of tables.entityIds) {
      const probe = BLOCK_ENTITY_PROBES.find((candidate) => candidate.oldId === oldId);
      if (probe === undefined || probe.id !== id) {
        throw new Error(
          `the game renames the block entity ${oldId} to ${id}, which legacy.ts does not ask about`,
        );
      }
    }

    // Step 1: the world.
    log('step 1: the server makes a flat world');
    await prepareServer(runDir, options.jar);
    server = startServer(options.java, runDir, [], options.echo);
    if ((await server.waitFor(DONE, 0, 600)) === undefined)
      throw new Error('the server did not start');
    await stopServer(server);
    const save = await saveWords(worldDir);
    const regionDir = join(worldDir, ...save.regionFolder.split('/'));
    log(`the save: ${JSON.stringify(save)}`);

    // Step 2: old chunks and templates.
    const pairs = layOut(pairProbes(), PAIRS.cx, PAIRS.cz, PAIRS.width, LAST_NUMERIC_DATA_VERSION);
    const cases = layOut(
      caseProbes(tables.oldNames),
      CASES.cx,
      CASES.cz,
      CASES.width,
      LAST_NUMERIC_DATA_VERSION,
    );
    const entitiesNew = layOut(
      blockEntityProbes(false),
      ENTITIES_NEW.cx,
      ENTITIES_NEW.cz,
      ENTITIES_NEW.width,
      LAST_NUMERIC_DATA_VERSION,
    );
    const entitiesOld = layOut(
      blockEntityProbes(true),
      ENTITIES_OLD.cx,
      ENTITIES_OLD.cz,
      ENTITIES_OLD.width,
      null,
    );
    const chunkReleases = options.releases.filter(
      (release) => release.dataVersion >= FIRST_CHUNK_ROUTE_DATA_VERSION,
    );
    const stamped = chunkReleases.map((release, i) => ({
      release,
      cx: RELEASES.cx + i,
      cz: RELEASES.cz,
      ...stampedChunk(RELEASES.cx + i, RELEASES.cz, release.dataVersion, release.names),
    }));
    await writeRegions(regionDir, [
      ...pairs.chunks,
      ...cases.chunks,
      ...entitiesNew.chunks,
      ...entitiesOld.chunks,
      ...stamped.map(({ cx, cz, root }) => ({ cx, cz, root })),
    ]);

    const templateGroups: { name: string; label: string; dataVersion: number; states: string[] }[] =
      [
        {
          name: 'named',
          label: '1.12 named states',
          dataVersion: LAST_NUMERIC_DATA_VERSION,
          states: tables.namedStates,
        },
        {
          name: 'flattened',
          label: '1.13',
          dataVersion: LAST_1_13_DATA_VERSION,
          states: tables.flattenedNames,
        },
        ...options.releases
          .filter((release) => release.dataVersion < FIRST_CHUNK_ROUTE_DATA_VERSION)
          .map((release) => ({
            name: `r${release.dataVersion}`,
            label: release.id,
            dataVersion: release.dataVersion,
            states: release.names,
          })),
      ];
    const PER_ROW = 128;
    const templates = templateGroups.map((group, i) => ({
      ...group,
      y: i * 2,
      ...templateGrid(group.states, PER_ROW),
    }));
    const everyBlock = { states: states.names(), ...templateGrid(states.names(), 64) };
    const pack = join(worldDir, 'datapacks', NAMESPACE);
    const structures = join(pack, 'data', NAMESPACE, target.structureFolder);
    await mkdir(structures, { recursive: true });
    await writeFile(
      join(pack, 'pack.mcmeta'),
      JSON.stringify({
        pack: {
          description: 'tools/measure-building-facts',
          min_format: [target.packFormat.major, target.packFormat.minor],
          max_format: [target.packFormat.major, target.packFormat.minor],
        },
      }),
    );
    for (const template of templates) {
      await writeFile(
        join(structures, `${template.name}.nbt`),
        templateFile(template.dataVersion, template.blocks),
      );
    }
    await writeFile(
      join(structures, 'every_block.nbt'),
      templateFile(target.dataVersion, everyBlock.blocks),
    );

    log(
      `step 2: ${pairs.chunks.length + cases.chunks.length + entitiesNew.chunks.length + entitiesOld.chunks.length} old chunks, ${stamped.length} stamped chunks, ${templates.length} templates`,
    );
    server = startServer(options.java, runDir, ['--forceUpgrade'], options.echo);
    if ((await server.waitFor(DONE, 0, 1800)) === undefined)
      throw new Error('the server did not finish upgrading');
    await mustRun(server, 'tick freeze', ANSWER);
    const depth = Math.max(
      ...templates.map((template) => Math.ceil(template.states.length / PER_ROW) * 2),
    );
    await forceload(server, TEMPLATES.x, TEMPLATES.z, PER_ROW * 2, depth);
    await forceload(
      server,
      EVERY_BLOCK.x,
      EVERY_BLOCK.z,
      128,
      Math.ceil(everyBlock.states.length / 64) * 2,
    );
    for (const template of templates) {
      await place(server, template.name, TEMPLATES.x, template.y, TEMPLATES.z, true);
    }
    await place(server, 'every_block', EVERY_BLOCK.x, 0, EVERY_BLOCK.z, true);
    const entityChunks = [...entitiesNew.chunks, ...entitiesOld.chunks];
    for (const chunk of entityChunks) {
      await forceload(server, chunk.cx * 16, chunk.cz * 16, 16, 16);
      // A changed block makes the server save the chunk, block entities and all.
      const answer = await mustRun(
        server,
        `setblock ${chunk.cx * 16 + 15} 120 ${chunk.cz * 16 + 15} minecraft:stone`,
        ANSWER,
      );
      if (!/Changed the block/.test(answer)) throw new Error(`could not mark a chunk: ${answer}`);
    }
    await sleep(4000);
    await mustRun(server, 'forceload remove all', ANSWER);
    await mustRun(server, 'save-all flush', /Saved the game/, 300);
    await stopServer(server);
    const upgradeProblems = problems(server);
    if (upgradeProblems.length > 0)
      log(`the server logged ${upgradeProblems.length} errors, the first: ${upgradeProblems[0]}`);

    let world = new SavedWorld(regionDir, states);
    const answersOf = async (placed: readonly Placed[]): Promise<Record<string, string>> => {
      const out: Record<string, string> = {};
      for (const probe of placed) out[probe.key] = await world.stateAt(probe.x, probe.y, probe.z);
      return out;
    };

    const pairAnswers = await answersOf(pairs.placed);
    const legacyTable: string[] = [];
    for (let pair = 0; pair < 4096; pair++)
      legacyTable.push(pairAnswers[`${pair >> 4}:${pair & 15}`] as string);
    const caseAnswers = await answersOf(cases.placed);

    // Named states and renames from the templates.
    const namedStates: [string, string][] = [];
    /** Every old name the game was asked about: [data version, name, answer]. */
    const asked: [number, string, string][] = [];
    for (const template of templates) {
      let air = 0;
      for (const [i, state] of template.states.entries()) {
        const [dx, , dz] = template.offsets[i] as [number, number, number];
        const answer = await world.stateAt(TEMPLATES.x + dx, template.y, TEMPLATES.z + dz);
        if (answer === 'minecraft:air') air += 1;
        if (template.name === 'named') namedStates.push([state, answer]);
        else asked.push([template.dataVersion, state, answer]);
      }
      log(
        `${template.label} (${template.dataVersion}): ${template.states.length} asked, ${air} came back as air`,
      );
      if (template.name !== 'flattened' && air * 2 > template.states.length) {
        throw new Error(
          `${template.label}: most names came back as air; the template was not read`,
        );
      }
    }
    for (const chunk of stamped) {
      let air = 0;
      for (const probe of chunk.placed) {
        const answer = await world.stateAt(probe.x, probe.y, probe.z);
        if (answer === 'minecraft:air') air += 1;
        asked.push([chunk.release.dataVersion, probe.key, answer]);
      }
      log(
        `${chunk.release.id} (${chunk.release.dataVersion}): ${chunk.placed.length} asked, ${air} came back as air`,
      );
      if (air * 2 > chunk.placed.length) {
        throw new Error(
          `${chunk.release.id}: most names came back as air; the chunk was not upgraded`,
        );
      }
    }
    const renames = renamesOf(asked);

    // Old block entities.
    const blockEntityIds: Measured['blockEntityIds'] = {};
    for (const [old, layout] of [
      [false, entitiesNew],
      [true, entitiesOld],
    ] as const) {
      const at = new Map(layout.placed.map((probe) => [probe.key, probe]));
      for (const probe of BLOCK_ENTITY_PROBES) {
        const id = old ? probe.oldId : probe.id;
        if (id === null) continue;
        blockEntityIds[id] = await blockEntityAnswer(world, at, id, old, probe);
      }
    }

    // Every block: which are full, which glow, which have a block entity.
    const solid: string[] = [];
    const leftOut: Record<string, LeftOutReason> = {};
    const light = async (kind: 'SkyLight' | 'BlockLight', name: string): Promise<number> => {
      const [dx, , dz] = everyBlock.offsets[everyBlock.states.indexOf(name)] as [
        number,
        number,
        number,
      ];
      const level = await world.lightAt(kind, EVERY_BLOCK.x + dx, 0, EVERY_BLOCK.z + dz);
      if (level === undefined) throw new Error(`the save holds no ${kind} for ${name}`);
      return level;
    };
    if (
      (await light('SkyLight', 'minecraft:stone')) !== 0 ||
      (await light('SkyLight', 'minecraft:air')) !== 15
    ) {
      throw new Error('the light of the survey was not worked out: stone should read 0 and air 15');
    }
    for (const [i, name] of everyBlock.states.entries()) {
      const [dx, , dz] = everyBlock.offsets[i] as [number, number, number];
      const x = EVERY_BLOCK.x + dx;
      const z = EVERY_BLOCK.z + dz;
      const placed = parseState(await world.stateAt(x, 0, z)).name;
      if (placed !== name) throw new Error(`the survey placed ${name} and found ${placed}`);
      if ((await world.lightAt('SkyLight', x, 0, z)) !== 0) continue;
      if ((await world.blockEntityAt(x, 0, z)) !== undefined) leftOut[name] = 'block_entity';
      else if (((await world.lightAt('BlockLight', x, 0, z)) ?? 0) > 0) leftOut[name] = 'glows';
      else solid.push(name);
    }
    log(
      `${solid.length + Object.keys(leftOut).length} full blocks, ${solid.length} of them to try in step 3`,
    );

    // Step 3: the full blocks, with time running.
    const SPACING = 6;
    const hang = templateGrid(solid, 32, SPACING);
    await writeFile(
      join(structures, 'full_blocks.nbt'),
      templateFile(target.dataVersion, hang.blocks),
    );
    const chest = (i: number): [number, number, number] => [
      FULL_BLOCKS.x + Math.floor(i / 27) * 2,
      HANG_Y,
      FULL_BLOCKS.z - 8,
    ];
    const loot: string[] = [];
    solid.forEach((_, i) => {
      const [cx, cy, cz] = chest(i);
      const [dx, , dz] = hang.offsets[i] as [number, number, number];
      if (i % 27 === 0) loot.push(`setblock ${cx} ${cy} ${cz} minecraft:chest`);
      loot.push(
        `loot replace block ${cx} ${cy} ${cz} container.${i % 27} 1 mine ${FULL_BLOCKS.x + dx} ${HANG_Y} ${FULL_BLOCKS.z + dz} ${SILK_TOUCH_TOOL}`,
      );
    });
    const functions = join(pack, 'data', NAMESPACE, target.functionFolder);
    await mkdir(functions, { recursive: true });
    await writeFile(join(functions, 'loot.mcfunction'), `${loot.join('\n')}\n`);

    log('step 3: the full blocks, mined and left to themselves');
    server = startServer(options.java, runDir, [], options.echo);
    if ((await server.waitFor(DONE, 0, 600)) === undefined)
      throw new Error('the server did not start again');
    await mustRun(server, 'weather clear', ANSWER);
    await mustRun(server, 'tick freeze', ANSWER);
    await forceload(
      server,
      FULL_BLOCKS.x,
      FULL_BLOCKS.z - 16,
      32 * SPACING,
      Math.ceil(solid.length / 32) * SPACING + 16,
    );
    await place(server, 'full_blocks', FULL_BLOCKS.x, HANG_Y, FULL_BLOCKS.z, false);
    const ran = await mustRun(server, `function ${NAMESPACE}:loot`, ANSWER);
    if (!/Running function|Executed/.test(ran))
      throw new Error(`the loot function did not run: ${ran}`);
    await mustRun(server, 'tick unfreeze', ANSWER);
    const rule = await mustRun(server, `gamerule random_tick_speed ${FAST_RANDOM_TICKS}`, ANSWER);
    if (!/is now set to/.test(rule))
      throw new Error(`could not set the random tick speed: ${rule}`);
    await mustRun(server, `tick sprint ${SPRINT_TICKS}`, /Sprint completed/, 900);
    await mustRun(server, 'tick freeze', ANSWER);
    await mustRun(server, 'forceload remove all', ANSWER);
    await mustRun(server, 'save-all flush', /Saved the game/, 300);
    await stopServer(server);

    world = new SavedWorld(regionDir, states);
    const blocks: string[] = [];
    for (const [i, name] of solid.entries()) {
      const [dx, , dz] = hang.offsets[i] as [number, number, number];
      const x = FULL_BLOCKS.x + dx;
      const z = FULL_BLOCKS.z + dz;
      const now = parseState(await world.stateAt(x, HANG_Y, z)).name;
      const below = parseState(await world.stateAt(x, GROUND_AIR_Y, z)).name;
      const [cx, cy, cz] = chest(i);
      const items = listAt(await world.blockEntityAt(cx, cy, cz), 'Items');
      const mined = items.find((entry) => numberAt(entry, 'Slot') === i % 27);
      if (now !== name) {
        leftOut[name] =
          below === name ? 'falls' : now === 'minecraft:air' ? 'needs_support' : 'burns_out';
      } else if (stringAt(mined, 'id') !== name) leftOut[name] = 'not_obtainable';
      else blocks.push(name);
    }
    const sortedLeftOut: Record<string, LeftOutReason> = {};
    for (const name of Object.keys(leftOut).sort())
      sortedLeftOut[name] = leftOut[name] as LeftOutReason;
    log(`${blocks.length} building blocks, ${Object.keys(leftOut).length} full blocks left out`);

    return {
      legacyTable,
      cases: caseAnswers,
      namedStates,
      renames,
      blockEntityIds,
      save,
      buildingBlocks: { blocks, leftOut: sortedLeftOut },
    };
  } finally {
    server?.kill();
    if (!options.keep) await rm(options.workDir, { recursive: true, force: true });
  }
}

/**
 * The renames in what the game answered. A name that came back as another block at some data
 * version is a rename; its `lastDataVersion` is the newest data version at which it still did.
 * A name that came back as air from a release's own list is gone. The 1.13 names (asked at
 * 1.13.2's data version from the flattening's results, some of which only snapshots had) are
 * dropped when they come back as air.
 */
export function renamesOf(asked: readonly (readonly [number, string, string])[]): MeasuredRename[] {
  const found = new Map<string, MeasuredRename>();
  for (const [dataVersion, name, answer] of [...asked].sort((a, b) => a[0] - b[0])) {
    const to = parseState(answer).name;
    if (to === name) continue;
    if (to === 'minecraft:air' && dataVersion === LAST_1_13_DATA_VERSION) continue;
    const earlier = found.get(name);
    const target = to === 'minecraft:air' ? null : to;
    if (earlier !== undefined && earlier.to !== target) {
      throw new Error(
        `${name} became ${earlier.to} at ${earlier.lastDataVersion} and ${target} at ${dataVersion}: one rename cannot say both`,
      );
    }
    found.set(name, { from: name, to: target, lastDataVersion: dataVersion });
  }
  return [...found.values()].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

const POSITION_KEYS = new Set(['id', 'x', 'y', 'z']);

async function blockEntityAnswer(
  world: SavedWorld,
  at: ReadonlyMap<string, Placed>,
  id: string,
  old: boolean,
  probe: BlockEntityProbe,
): Promise<Measured['blockEntityIds'][string]> {
  const read = async (key: string): Promise<{ state: string; entity: CompoundTag | undefined }> => {
    const placed = at.get(key);
    if (placed === undefined) throw new Error(`no probe ${key}`);
    return {
      state: await world.stateAt(placed.x, placed.y, placed.z),
      entity: await world.blockEntityAt(placed.x, placed.y, placed.z),
    };
  };
  const bare = await read(id);
  const fields: Record<string, MeasuredField> = {};
  const asked = old ? (probe.oldFields ?? probe.fields) : probe.fields;
  for (const [field, value] of Object.entries(asked).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const answer = await read(`${id}|${field}`);
    const changed: Record<string, Tag> = {};
    for (const [key, tag] of answer.entity?.value ?? []) {
      if (POSITION_KEYS.has(key)) continue;
      const before = member(bare.entity, key);
      if (before === undefined || toSnbt(before) !== toSnbt(tag)) changed[key] = tag;
    }
    fields[field] = {
      from: toSnbt(value),
      to: Object.keys(changed).length === 0 ? null : toSnbt(compound(changed)),
      ...(answer.state === bare.state ? {} : { state: answer.state }),
    };
  }
  const today = bare.entity === undefined ? null : (stringAt(bare.entity, 'id') ?? null);
  return { id: today, fields };
}
