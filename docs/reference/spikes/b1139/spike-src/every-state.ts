/**
 * B1139 spike, throwaway: WQ16's second half. Can the Java to Bedrock block table of ADR 0146 D7
 * be measured from what Chunker makes of a world holding every block state?
 *
 *   node every-state.ts plan <blocks.json> <java server folder>
 *       writes a data pack into `<folder>/world/datapacks/` whose functions place every state of
 *       the report at its own position, the list of positions, and the console commands.
 *   node every-state.ts read <java world> <bedrock world> <java world converted back> <positions> <out folder>
 *       reads all three worlds at every position and writes the tables and the rates.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { javaBlockAt, javaState, readJavaChunk } from './anvil.ts';
import { openFolder } from './open.ts';
import { BedrockWorld, bedrockStateTyped as bedrockState } from './world.ts';

const GRID = 48; // positions a row and rows a layer
const STEP = 2; // one free block between neighbours
const LAYER_STEP = 4;
const BASE_Y = 200;
const FILES = 8;

interface Position {
  state: string;
  /** True for the block's default state: 26.x saves that one as the bare block name. */
  isDefault: boolean;
  x: number;
  y: number;
  z: number;
}

/** How large the forward table is as a file: one line a state, and coded by block. */
function tableSizes(
  forward: Map<string, { bedrock: string; second: string; back: string }>,
  positions: Position[],
): Record<string, number> {
  const lines = [...forward.entries()].map(([state, row]) => `${state}\t${row.bedrock}\t${row.second}`).join('\n');
  // Coded: every distinct Bedrock state once, and for each Java block the indices of its states
  // in the report's own order (the order is a target fact already).
  const strings = new Map<string, number>();
  const byBlock: Record<string, number[]> = {};
  for (const { state } of positions) {
    const row = forward.get(state);
    if (row === undefined) continue;
    const text = row.second === '' ? row.bedrock : `${row.bedrock}+`;
    if (!strings.has(text)) strings.set(text, strings.size);
    (byBlock[state.split('[')[0].replace('minecraft:', '')] ??= []).push(strings.get(text) as number);
  }
  const coded = JSON.stringify({ states: [...strings.keys()].map((text) => text.replace('minecraft:', '')), blocks: byBlock });
  return {
    linesBytes: lines.length,
    linesGzipBytes: gzipSync(lines).length,
    codedBytes: coded.length,
    codedGzipBytes: gzipSync(coded).length,
  };
}

const [mode, ...rest] = process.argv.slice(2);

/** Where the every-biome strip is: one 4 by 4 by 4 cell a biome, 24 cells a row. */
const biomeCell = (i: number): { x: number; y: number; z: number } => ({
  x: (i % 24) * 4,
  y: 200,
  z: 100 + Math.floor(i / 24) * 4,
});

if (mode === 'plan') {
  const [blocksJson, serverDir, biomesFile] = rest;
  const report = JSON.parse(readFileSync(blocksJson, 'utf8')) as Record<
    string,
    { states: { properties?: Record<string, string>; default?: boolean }[] }
  >;
  const positions: Position[] = [];
  for (const [name, block] of Object.entries(report)) {
    for (const state of block.states) {
      const keys = Object.keys(state.properties ?? {}).sort();
      const text =
        keys.length === 0 ? name : `${name}[${keys.map((key) => `${key}=${state.properties?.[key]}`).join(',')}]`;
      const i = positions.length;
      const inLayer = i % (GRID * GRID);
      positions.push({
        state: text,
        isDefault: state.default === true,
        x: (inLayer % GRID) * STEP,
        y: BASE_Y + Math.floor(i / (GRID * GRID)) * LAYER_STEP,
        z: Math.floor(inLayer / GRID) * STEP,
      });
    }
  }
  const pack = join(serverDir, 'world', 'datapacks', 'spike');
  mkdirSync(join(pack, 'data', 'spike', 'function'), { recursive: true });
  writeFileSync(
    join(pack, 'pack.mcmeta'),
    JSON.stringify({ pack: { description: 'B1139 spike', min_format: 121, max_format: 121 } }),
  );
  const perFile = Math.ceil(positions.length / FILES);
  const commands = ['gamerule random_tick_speed 0', 'forceload add 0 0 95 127', 'tick freeze'];
  const biomes = biomesFile === undefined ? [] : readFileSync(biomesFile, 'utf8').split('\n').filter((line) => line !== '');
  biomes.forEach((name, i) => {
    const { x, y, z } = biomeCell(i);
    commands.push(`fillbiome ${x} ${y} ${z} ${x + 3} ${y + 3} ${z + 3} minecraft:${name}`);
  });
  writeFileSync(join(serverDir, 'biomes.json'), JSON.stringify(biomes));
  for (let file = 0; file < FILES; file += 1) {
    const lines = positions
      .slice(file * perFile, (file + 1) * perFile)
      .map(({ state, x, y, z }) => `setblock ${x} ${y} ${z} ${state} strict`);
    writeFileSync(join(pack, 'data', 'spike', 'function', `place_${file}.mcfunction`), `${lines.join('\n')}\n`);
    commands.push(`function spike:place_${file}`);
  }
  writeFileSync(join(serverDir, 'positions.json'), JSON.stringify(positions));
  writeFileSync(join(serverDir, 'commands.txt'), `${commands.join('\n')}\n`);
  console.log(JSON.stringify({ states: positions.length, blocks: Object.keys(report).length, files: FILES }));
} else if (mode === 'read') {
  const [javaDir, bedrockDir, backDir, positionsFile, outDir] = rest;
  const positions = JSON.parse(readFileSync(positionsFile, 'utf8')) as Position[];
  const bedrock = new BedrockWorld(openFolder(bedrockDir, { cacheBlocks: 16 }).db);
  const chunkCache = new Map<string, ReturnType<typeof readJavaChunk>>();
  // 26.x saves a block's default state as the bare block name: give it its properties back.
  const defaults = new Map<string, string>();
  for (const { state, isDefault } of positions) if (isDefault) defaults.set(state.split('[')[0], state);
  let bareDefaults = 0;
  const javaAt = (dir: string, x: number, y: number, z: number): string => {
    const id = `${dir}/${x >> 4}/${z >> 4}`;
    if (!chunkCache.has(id)) chunkCache.set(id, readJavaChunk(dir, 0, x >> 4, z >> 4));
    const chunk = chunkCache.get(id);
    const block = chunk === undefined ? undefined : javaBlockAt(chunk, x, y, z);
    if (block === undefined) return 'minecraft:air';
    const text = javaState(block);
    const expanded = text.includes('[') ? text : (defaults.get(text) ?? text);
    if (expanded !== text && dir === javaDir) bareDefaults += 1;
    return expanded;
  };

  /** Java state as saved -> what Bedrock holds there (both layers) and what came back. */
  const forward = new Map<string, { bedrock: string; second: string; back: string }>();
  const notPlaced: string[] = [];
  for (const { state, x, y, z } of positions) {
    const saved = javaAt(javaDir, x, y, z);
    if (saved !== state) {
      notPlaced.push(`${state} (saved as ${saved})`);
      continue;
    }
    const first = bedrock.block(0, x, y, z);
    const second = bedrock.block(0, x, y, z, 1);
    forward.set(state, {
      bedrock: first === undefined ? 'minecraft:air' : bedrockState(first),
      second: second === undefined || second.name === 'minecraft:air' ? '' : bedrockState(second),
      back: javaAt(backDir, x, y, z),
    });
  }

  // Which NBT types do Bedrock's state values have (a `.mcstructure` writer must keep them)?
  const valueTypes = { byte: 0, int: 0, string: 0 };
  const seenStates = new Set<string>();
  for (const row of forward.values()) {
    if (seenStates.has(row.bedrock)) continue;
    seenStates.add(row.bedrock);
    for (const pair of (row.bedrock.split('[')[1]?.slice(0, -1) ?? '').split(',')) {
      const value = pair.split('=')[1];
      if (value === undefined) continue;
      if (value.startsWith('"')) valueTypes.string += 1;
      else if (value.endsWith('b')) valueTypes.byte += 1;
      else valueTypes.int += 1;
    }
  }
  const nameOf = (state: string): string => state.split('[')[0];
  const air = (state: string): boolean => nameOf(state) === 'minecraft:air';
  const becameAir: string[] = [];
  const backSame: string[] = [];
  const backSameBlock: string[] = [];
  const backOtherBlock: [string, string][] = [];
  const inverse = new Map<string, Set<string>>();
  const inverseChoice = new Map<string, Set<string>>();
  const bedrockBlocks = new Set<string>();
  const withSecondLayer: string[] = [];
  for (const [state, row] of forward) {
    const key = row.second === '' ? row.bedrock : `${row.bedrock} + ${row.second}`;
    if (air(row.bedrock) && !air(state)) becameAir.push(state);
    else {
      (inverse.get(key) ?? inverse.set(key, new Set()).get(key))?.add(state);
      (inverseChoice.get(key) ?? inverseChoice.set(key, new Set()).get(key))?.add(row.back);
      bedrockBlocks.add(nameOf(row.bedrock));
    }
    if (row.second !== '') withSecondLayer.push(state);
    if (row.back === state) backSame.push(state);
    else if (nameOf(row.back) === nameOf(state)) backSameBlock.push(state);
    else backOtherBlock.push([state, row.back]);
  }
  // Is the way back a function of the Bedrock state alone (so a table by Bedrock state works)?
  const ambiguousBack = [...inverseChoice.entries()].filter(([, set]) => set.size > 1);
  const javaBlocks = new Set([...forward.keys()].map(nameOf));
  const blocksAllSame = [...javaBlocks].filter((name) =>
    [...forward.entries()].every(([state, row]) => nameOf(state) !== name || row.back === state),
  );
  const lossByProperty: Record<string, number> = {};
  for (const state of backSameBlock) {
    const before = Object.fromEntries((state.split('[')[1]?.slice(0, -1) ?? '').split(',').map((pair) => pair.split('=')));
    const back = (forward.get(state) as { back: string }).back;
    const after = Object.fromEntries((back.split('[')[1]?.slice(0, -1) ?? '').split(',').map((pair) => pair.split('=')));
    for (const key of Object.keys(before)) {
      if (before[key] !== after[key]) lossByProperty[key] = (lossByProperty[key] ?? 0) + 1;
    }
  }
  const summary = {
    statesInTheReport: positions.length,
    statesSavedAsAsked: forward.size,
    statesTheServerSavedDifferently: notPlaced.length,
    defaultStatesSavedAsABareName: bareDefaults,
    javaBlocks: javaBlocks.size,
    forward: {
      distinctBedrockStates: inverse.size,
      distinctBedrockBlocks: bedrockBlocks.size,
      javaStatesThatBecameAir: becameAir.length,
      javaBlocksThatBecameAir: new Set(becameAir.map(nameOf)).size,
      javaStatesWithASecondLayer: withSecondLayer.length,
      javaStatesAloneOnTheirBedrockState: [...inverse.values()].filter((set) => set.size === 1).length,
      bedrockStatesSharedByJavaStates: [...inverse.values()].filter((set) => set.size > 1).length,
    },
    roundTrip: {
      sameState: backSame.length,
      sameStateShare: backSame.length / forward.size,
      sameBlockOtherState: backSameBlock.length,
      otherBlock: backOtherBlock.length,
      javaBlocksWithEveryStateBack: blocksAllSame.length,
      propertiesLostMostOften: Object.fromEntries(
        Object.entries(lossByProperty)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 20),
      ),
    },
    inverse: {
      bedrockStatesWithOneJavaAnswer: inverseChoice.size - ambiguousBack.length,
      bedrockStatesWithSeveralJavaAnswers: ambiguousBack.length,
      // Where the Java answer hangs on the block entity (a colour, a facing, a chest's other half).
      severalJavaAnswersByBedrockBlock: ambiguousBack.reduce<Record<string, number>>((counts, [key]) => {
        counts[nameOf(key)] = (counts[nameOf(key)] ?? 0) + 1;
        return counts;
      }, {}),
    },
    bedrockStateValueTypes: valueTypes,
    tableSize: tableSizes(forward, positions),
  };
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'every-state-summary.json'), `${JSON.stringify(summary, null, 2)}\n`);

  // The every-biome strip: Bedrock stores numbers, so the table is Java name -> Bedrock number.
  const biomesPath = join(positionsFile, '..', 'biomes.json');
  const biomeNames = JSON.parse(readFileSync(biomesPath, 'utf8')) as string[];
  const biomeRows: Record<string, { bedrockId: number | null; javaBefore: string; javaAfter: string }> = {};
  const javaBiomeAt = (dir: string, x: number, y: number, z: number): string => {
    const chunk = readJavaChunk(dir, 0, x >> 4, z >> 4);
    const section = chunk?.sections.get(y >> 4);
    if (section === undefined) return '';
    return section.biomePalette[section.biomeIndices[(((y & 15) >> 2) << 4) | (((z & 15) >> 2) << 2) | ((x & 15) >> 2)]] ?? '';
  };
  biomeNames.forEach((name, i) => {
    const { x, y, z } = biomeCell(i);
    biomeRows[`minecraft:${name}`] = {
      bedrockId: bedrock.biome(0, x + 1, y + 1, z + 1) ?? null,
      javaBefore: javaBiomeAt(javaDir, x + 1, y + 1, z + 1),
      javaAfter: javaBiomeAt(backDir, x + 1, y + 1, z + 1),
    };
  });
  const ids = Object.values(biomeRows).map((row) => row.bedrockId);
  writeFileSync(
    join(outDir, 'every-biome.json'),
    `${JSON.stringify(
      {
        biomes: biomeNames.length,
        setAsAsked: Object.entries(biomeRows).filter(([name, row]) => row.javaBefore === name).length,
        distinctBedrockIds: new Set(ids).size,
        sameBiomeAfterTheWayBack: Object.entries(biomeRows).filter(([name, row]) => row.javaAfter === name).length,
        notTheSameAfterTheWayBack: Object.fromEntries(Object.entries(biomeRows).filter(([name, row]) => row.javaAfter !== name)),
        javaNameToBedrockId: Object.fromEntries(Object.entries(biomeRows).map(([name, row]) => [name, row.bedrockId])),
      },
      null,
      2,
    )}\n`,
  );
  const sample = (list: string[], n: number): string[] => list.filter((_v, i) => i % Math.max(1, Math.floor(list.length / n)) === 0).slice(0, n);
  writeFileSync(
    join(outDir, 'every-state-examples.json'),
    `${JSON.stringify(
      {
        notSavedAsAsked: sample(notPlaced, 40),
        becameAirBlocks: [...new Set(becameAir.map(nameOf))].sort(),
        otherBlockOnTheWayBack: sample(backOtherBlock.map(([a, b]) => `${a} -> ${b}`), 60),
        otherBlockOnTheWayBackBlocks: [...new Set(backOtherBlock.map(([a, b]) => `${nameOf(a)} -> ${nameOf(b)}`))].sort(),
        sameBlockOtherState: sample(backSameBlock.map((state) => `${state} -> ${(forward.get(state) as { back: string }).back}`), 40),
        severalJavaAnswers: ambiguousBack.slice(0, 40).map(([key, set]) => ({ bedrock: key, java: [...set] })),
        forwardExamples: sample([...forward.entries()].map(([state, row]) => `${state} -> ${row.bedrock}${row.second === '' ? '' : ` + ${row.second}`}`), 60),
      },
      null,
      2,
    )}\n`,
  );
  // The whole forward table, one line a Java state, for whoever wants to look (not a product file).
  const lines = [...forward.entries()].map(
    ([state, row]) => `${state}\t${row.bedrock}\t${row.second}\t${row.back === state ? '=' : row.back}`,
  );
  writeFileSync(join(outDir, 'every-state-table.tsv'), `java\tbedrock\tbedrock second layer\tjava after the way back\n${lines.join('\n')}\n`);
  console.log(JSON.stringify(summary, null, 1));
} else {
  console.error('usage: node every-state.ts plan|read ...');
  process.exit(2);
}
