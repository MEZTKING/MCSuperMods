/**
 * Measures the block tables between a target's Java states and the paired Bedrock version's
 * (ADR 0146 A8):
 *
 * 1. The target's own dedicated server builds a world holding every state of its block list,
 *    each at a place of its own (`setblock ... strict` under `tick freeze`, so nothing updates
 *    and the game itself confirms each state), and a strip of every biome.
 * 2. The pinned converter turns the world into the paired Bedrock format; `@msm/interop`'s
 *    Bedrock reader reads what stands at every place, both layers and the block entity.
 * 3. The converter turns that Bedrock world back into the target's format; the tool reads it
 *    as it reads the first world.
 *
 * Nothing is copied from another tool's table: every answer is the game's or the converter's.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */
import { spawn } from 'node:child_process';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BedrockBlockState, BedrockFacts, ConversionFacts } from '@msm/plugin-api';
import {
  type BedrockChunk,
  type BedrockLayoutFacts,
  type BedrockNbtCompound,
  type BedrockPaletteBlock,
  bedrockBiomeAt,
  bedrockBlockAt,
  type ChunkerRunFacts,
  chunkerArguments,
  fflateBedrockInflate,
  nbtPlain,
  openBedrockWorld,
  readBedrockChunk,
  runChunker,
  type StartProcess,
} from '../../packages/interop/src/index.ts';
import {
  createNodeInstallFileSystem,
  nodeBedrockWorldFiles,
} from '../../packages/interop/src/node.ts';
import {
  type CompoundTag,
  compoundAt,
  listAt,
  stringAt,
  type Tag,
} from '../measure-building-facts/nbt.ts';
import {
  ANSWER,
  type Console,
  DONE,
  mustRun,
  prepareServer,
  startServer,
  stopServer,
} from '../measure-building-facts/server.ts';
import { type BlockList, chunkSections, TargetStates } from '../measure-building-facts/states.ts';
import { SavedWorld } from '../measure-building-facts/world.ts';
import { biomeCell, type Place, places, plan } from './plan.ts';

export interface MeasureTarget {
  id: string;
  /** The data pack format, as `pack.mcmeta` takes it. */
  packFormat: { major: number; minor: number };
  /** The data pack folder of functions. */
  functionFolder: string;
  blocks: BlockList;
  /** Every biome of the target, namespaced, sorted. */
  biomes: string[];
  facts: ConversionFacts;
}

export interface MeasureOptions {
  /** The scratch folder; made, and removed afterwards unless `keep`. */
  workDir: string;
  /** The vanilla server jar of the target. */
  serverJar: string;
  /** The pinned converter's jar, its SHA-256 already checked. */
  chunkerJar: string;
  /** The `java` of a JDK the server and the converter run on. */
  java: string;
  keep: boolean;
  echo: boolean;
  log: (message: string) => void;
}

/** What stands at one place of the every-state world in each of the three worlds. */
export interface MeasuredRow {
  /** The Java state placed, in the facts' form. */
  java: string;
  /** What the Bedrock world holds there. */
  bedrock: BedrockBlockState;
  /** The Java state there after the way back, in the facts' form. */
  back: string;
  /** The Bedrock block entity there, as plain values (a long as text), when there is one. */
  blockEntity?: Record<string, unknown>;
}

export interface MeasuredBiome {
  /** The Java biome set, namespaced. */
  java: string;
  /** The number the Bedrock world holds in the middle of the biome's cell. */
  bedrock: number;
  /** The Java biome there after the way back. */
  back: string;
}

export interface Measured {
  rows: MeasuredRow[];
  biomes: MeasuredBiome[];
}

const NAMESPACE = 'msm_measure';
const AIR = 'minecraft:air';

/**
 * The reader's layout facts from the target's Bedrock facts. The finalized-state record and
 * its "done" value are not among the target's facts yet; a converted world's chunks are all
 * finished, and this tool reads each by its position, so neither is consulted here.
 */
export function layoutFacts(bedrock: BedrockFacts): BedrockLayoutFacts {
  const [indexed] = bedrock.subChunk.withIndex;
  const [single] = bedrock.subChunk.withoutLayerCount;
  const layered = bedrock.subChunk.versions.find(
    (version) => version !== indexed && version !== single,
  );
  const [shifted] = bedrock.subChunk.shiftedChunkVersions;
  if (indexed === undefined || single === undefined || layered === undefined) {
    throw new Error("the target's Bedrock facts name no sub-chunk layout");
  }
  const dimensionNumber = (name: string): number => bedrock.dimensions[name] ?? 0;
  const finalizedState = 54;
  return {
    storageVersions: bedrock.storageVersions,
    chunkTags: {
      data3d: bedrock.tags.data3d,
      version: bedrock.tags.version,
      data2d: bedrock.tags.data2d,
      subChunk: bedrock.tags.subChunk,
      blockEntity: bedrock.tags.blockEntity,
      entity: bedrock.tags.entity,
      finalizedState,
      legacyVersion: bedrock.tags.legacyVersion,
    },
    knownChunkTags: [
      ...Object.values(bedrock.tags).filter((tag): tag is number => typeof tag === 'number'),
      ...bedrock.tags.other,
    ],
    subChunkVersions: { indexed, layered, single },
    subChunkShift: {
      belowChunkVersion: shifted === undefined ? 0 : shifted + 1,
      aboveIndex: 15,
      amount: bedrock.subChunk.shift,
    },
    finalizedDone: 2,
    dimensions: Object.entries(bedrock.sections).map(([name, { minIndex, count }]) => ({
      id: dimensionNumber(name),
      minSubChunk: minIndex,
      subChunks: count,
    })),
    keys: {
      actorPrefix: bedrock.keys.actor,
      actorDigestPrefix: bedrock.keys.actorDigest,
      localPlayer: bedrock.keys.localPlayer,
      playerPrefixes: bedrock.keys.players.filter((prefix) => prefix !== 'player_'),
      accountPrefixes: bedrock.keys.players.filter((prefix) => prefix === 'player_'),
      mapPrefix: bedrock.keys.map,
      other: [
        {
          family: 'other',
          exact: [bedrock.keys.portals, ...bedrock.keys.other],
          prefixes: bedrock.keys.otherPrefixes,
        },
      ],
    },
    air: AIR,
  };
}

/** The runner's facts from the target's: the console lines and the exit status it reads. */
export function runFacts(facts: ConversionFacts): ChunkerRunFacts {
  const lines = facts.run.console;
  return {
    console: {
      start: lines.firstLine,
      progress: lines.progress,
      compacting: lines.compactionStart,
      compacted: lines.compactionEnd,
      missing: lines.missing,
      done: lines.lastLine,
    },
    exit: { done: facts.run.exit.done },
  };
}

/** A spawn with an array and no shell; both streams as one text. */
const start: StartProcess = (command) => {
  const child = spawn(command.program, command.args, {
    cwd: command.cwd,
    env: command.env,
    shell: false,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const listeners: ((text: string) => void)[] = [];
  const tell = (text: string): void => {
    for (const listener of listeners) listener(text);
  };
  child.stdout.setEncoding('utf8').on('data', tell);
  child.stderr.setEncoding('utf8').on('data', tell);
  return {
    onOutput: (listener) => void listeners.push(listener),
    exited: new Promise((resolveExit, reject) => {
      child.once('error', reject);
      child.once('close', (code) => resolveExit({ code }));
    }),
    write: (text) => void child.stdin.write(text),
    kill: () => void child.kill(),
  };
};

/** One run of the pinned converter from `input` to a new folder `output`, both in `scratch`. */
async function convert(
  target: MeasureTarget,
  options: MeasureOptions,
  input: string,
  output: string,
  format: string,
): Promise<void> {
  const { run } = target.facts;
  const args = chunkerArguments({
    jar: options.chunkerJar,
    input,
    output,
    format,
    heapMb: run.heap.megabytes,
    settings: run.settings,
  });
  const result = await runChunker(start, args, {
    java: options.java,
    scratch: options.workDir,
    files: createNodeInstallFileSystem(),
    facts: runFacts(target.facts),
    env: process.env,
  });
  if (!result.ok) {
    throw new Error(
      `the converter did not finish (${result.reason}: ${result.message}); its last lines:\n${result.lastLines.join('\n')}`,
    );
  }
  const missing = Object.entries(result.missing).filter(([, kinds]) => kinds.length > 0);
  options.log(
    `converted to ${format} in ${(result.durationMs / 1000).toFixed(1)} s${
      missing.length === 0
        ? ''
        : `; no mapping for ${missing.map(([kind, kinds]) => `${kind} ${kinds.join(' ')}`).join(', ')}`
    }`,
  );
}

/** The folder of the Overworld's region files inside a Java world folder. */
async function regionDir(worldDir: string): Promise<string> {
  for (const candidate of [join('dimensions', 'minecraft', 'overworld', 'region'), 'region']) {
    const dir = join(worldDir, candidate);
    const found = await stat(dir).then(
      (entry) => entry.isDirectory(),
      () => false,
    );
    if (found && (await readdir(dir)).some((name) => name.endsWith('.mca'))) return dir;
  }
  throw new Error(`${worldDir} holds no region files of the Overworld`);
}

/** The biome of a block's 4 by 4 by 4 cell, as a section saves it. */
function javaBiomeAt(chunk: CompoundTag | null, x: number, y: number, z: number): string {
  const section = chunk === null ? undefined : chunkSections(chunk).get(y >> 4);
  const biomes = compoundAt(section, 'biomes');
  const palette = listAt(biomes, 'palette').map((entry: Tag) =>
    entry.type === 8 ? entry.value : (stringAt(entry, '') ?? ''),
  );
  if (palette.length === 0) throw new Error(`no biomes saved at ${x} ${y} ${z}`);
  const data = biomes?.value.get('data');
  if (palette.length === 1 || data?.type !== 12) return palette[0] as string;
  const bits = Math.ceil(Math.log2(palette.length));
  const perLong = Math.floor(64 / bits);
  const cell = (((y & 15) >> 2) << 4) | (((z & 15) >> 2) << 2) | ((x & 15) >> 2);
  const word = BigInt.asUintN(64, data.value[Math.floor(cell / perLong)] ?? 0n);
  const index = Number((word >> BigInt((cell % perLong) * bits)) & ((1n << BigInt(bits)) - 1n));
  const name = palette[index];
  if (name === undefined) throw new Error(`a biome index outside its palette at ${x} ${y} ${z}`);
  return name;
}

function blockState(block: BedrockPaletteBlock | null): {
  name: string;
  states: BedrockBlockState['states'];
} {
  if (block === null) return { name: AIR, states: [] };
  return { name: block.name, states: block.states.map(([key, type, value]) => [key, type, value]) };
}

/** Plain values for the dump: a long as text, so the dump is JSON. */
function jsonValues(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (Array.isArray(value)) return value.map(jsonValues);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([key, inner]) => [key, jsonValues(inner)]),
    );
  }
  return value;
}

/** Runs the server until it has built and saved the plan's world. */
async function buildWorld(
  target: MeasureTarget,
  options: MeasureOptions,
  runDir: string,
  placed: readonly Place[],
): Promise<void> {
  const built = plan(placed, target.biomes);
  await prepareServer(runDir, options.serverJar);
  const pack = join(runDir, 'world', 'datapacks', NAMESPACE);
  const functions = join(pack, 'data', NAMESPACE, target.functionFolder);
  await mkdir(functions, { recursive: true });
  const format = [target.packFormat.major, target.packFormat.minor];
  await writeFile(
    join(pack, 'pack.mcmeta'),
    JSON.stringify({
      pack: { description: 'tools/measure-bedrock-blocks', min_format: format, max_format: format },
    }),
  );
  for (const [name, text] of Object.entries(built.functions)) {
    await writeFile(join(functions, `${name}.mcfunction`), text);
  }
  const server: Console = startServer(options.java, runDir, [], options.echo);
  try {
    if ((await server.waitFor(DONE, 0, 600)) === undefined) {
      throw new Error(
        `the server did not start; its last lines:\n${server.lines.slice(-15).join('\n')}`,
      );
    }
    for (const command of [...built.setup, ...built.biomeCommands]) {
      const answer = await mustRun(server, command, ANSWER, 120);
      if (/<--\[HERE\]|Unknown or incomplete|Incorrect argument/.test(answer)) {
        throw new Error(`the server refused "${command}": ${answer}`);
      }
    }
    // A function's own answer says only that it runs; every state is checked in the save.
    for (const name of Object.keys(built.functions)) {
      await mustRun(
        server,
        `function ${NAMESPACE}:${name}`,
        new RegExp(`Running function ${NAMESPACE}:${name}\\b`),
        300,
      );
    }
    await mustRun(server, 'save-all flush', /Saved the game/, 300);
    const code = await stopServer(server);
    if (code !== 0) throw new Error(`the server exited with ${code}`);
  } catch (error) {
    server.kill();
    throw error;
  }
}

/** The measurement; see the module comment. */
export async function measure(target: MeasureTarget, options: MeasureOptions): Promise<Measured> {
  const { log } = options;
  const { formats, bedrock } = target.facts;
  if (!formats.javaIsOwn) {
    throw new Error(`the converter has no format of ${target.id}: its tables are differences`);
  }
  const placed = places(target.blocks);
  const states = new TargetStates(target.blocks);
  await mkdir(options.workDir, { recursive: true });
  const runDir = join(options.workDir, 'server');
  try {
    log(`placing ${placed.length} states of ${Object.keys(target.blocks).length} blocks`);
    await buildWorld(target, options, runDir, placed);
    const javaDir = join(runDir, 'world');
    const bedrockDir = join(options.workDir, 'bedrock');
    const backDir = join(options.workDir, 'back');
    await convert(target, options, javaDir, bedrockDir, formats.bedrock.format);
    await convert(target, options, bedrockDir, backDir, formats.java.format);

    const before = new SavedWorld(await regionDir(javaDir), states);
    const after = new SavedWorld(await regionDir(backDir), states);
    const layout = layoutFacts(bedrock);
    const files = nodeBedrockWorldFiles(bedrockDir);
    const opened = await openBedrockWorld(files, layout, {
      inflate: fflateBedrockInflate,
      cacheBlocks: 64,
    });
    if (!opened.ok) throw new Error(`the Bedrock world cannot be read: ${opened.error.message}`);
    const world = opened.value;
    const chunks = new Map<string, BedrockChunk>();
    const entities = new Map<string, Map<string, BedrockNbtCompound>>();
    const chunkAt = async (x: number, z: number): Promise<BedrockChunk> => {
      const key = `${x >> 4},${z >> 4}`;
      let chunk = chunks.get(key);
      if (chunk === undefined) {
        const read = await readBedrockChunk(world.db, layout, {
          dimension: 0,
          x: x >> 4,
          z: z >> 4,
        });
        if (!read.ok) throw new Error(`Bedrock chunk ${key} cannot be read: ${read.error.message}`);
        if (read.value === null) throw new Error(`the Bedrock world has no chunk ${key}`);
        chunk = read.value;
        chunks.set(key, chunk);
        const byPlace = new Map<string, BedrockNbtCompound>();
        for (const entity of chunk.blockEntities) {
          const at = nbtPlain(entity) as Record<string, unknown>;
          byPlace.set(`${at.x},${at.y},${at.z}`, entity);
        }
        entities.set(key, byPlace);
      }
      return chunk;
    };

    const rows: MeasuredRow[] = [];
    const wrong: string[] = [];
    try {
      for (const { state, x, y, z } of placed) {
        const saved = await before.stateAt(x, y, z);
        if (saved !== state) {
          wrong.push(`${state} was saved as ${saved}`);
          continue;
        }
        const chunk = await chunkAt(x, z);
        const first = blockState(bedrockBlockAt(chunk, x & 15, y, z & 15, 0));
        const second = blockState(bedrockBlockAt(chunk, x & 15, y, z & 15, 1));
        const row: MeasuredRow = {
          java: state,
          bedrock: second.name === AIR ? first : { ...first, layer2: second },
          back: await after.stateAt(x, y, z),
        };
        const entity = entities.get(`${x >> 4},${z >> 4}`)?.get(`${x},${y},${z}`);
        if (entity !== undefined) {
          row.blockEntity = jsonValues(nbtPlain(entity)) as Record<string, unknown>;
        }
        rows.push(row);
      }
      if (wrong.length > 0) {
        throw new Error(
          `${wrong.length} states were not saved as placed, for example:\n${wrong.slice(0, 10).join('\n')}`,
        );
      }
      const biomes: MeasuredBiome[] = [];
      for (const [i, java] of target.biomes.entries()) {
        const cell = biomeCell(i);
        const [x, y, z] = [cell.x + 1, cell.y + 1, cell.z + 1];
        const set = javaBiomeAt(await before.chunk(x >> 4, z >> 4), x, y, z);
        if (set !== java) throw new Error(`the biome ${java} was saved as ${set}`);
        const id = bedrockBiomeAt(await chunkAt(x, z), x & 15, y, z & 15);
        if (id === null) throw new Error(`the Bedrock world has no biome at ${x} ${y} ${z}`);
        biomes.push({
          java,
          bedrock: id,
          back: javaBiomeAt(await after.chunk(x >> 4, z >> 4), x, y, z),
        });
      }
      log(`read ${rows.length} states and ${biomes.length} biomes in the three worlds`);
      return { rows, biomes };
    } finally {
      await world.close();
    }
  } finally {
    if (!options.keep) await rm(options.workDir, { recursive: true, force: true });
  }
}
