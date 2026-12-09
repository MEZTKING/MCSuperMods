/**
 * The measuring half of limits.test.ts, run in a Node process of its own under a small heap
 * (`--max-old-space-size`), so a reader or writer that built a JavaScript value a position would
 * run out of memory instead of passing slowly. Prints one line of JSON.
 *
 * Modes: `town` (the 500,000-block town as a Sponge schematic: time and heap growth), `dense` (a
 * box of 2,000,000 positions, every one a block, through every format) and `tree` (the control).
 */
import {
  type CopiedBlocks,
  type FormatReadResult,
  type LegacyBlockFacts,
  readLegacySchematic,
  readLitematic,
  readSchem,
  readStructureNbt,
  writeLitematic,
  writeSchem,
} from '../../../src/formats/index';
import { NbtWriter, TAG } from '../../../src/formats/nbt-bytes';
import { parseBlockState } from '../../../src/nbt/block-state';
import { denseBox, makeTown } from './town';

const collect = (globalThis as { gc?: () => void }).gc;
if (collect === undefined) throw new Error('Run with --expose-gc.');
const MB = 1024 * 1024;
const DATA_VERSION = 5023;

interface Measure<T> {
  value: T;
  ms: number;
  /** Growth of the JavaScript heap, as the B1113 spike measured it: collected before, not after. */
  heapMb: number;
  /** Growth of the memory typed arrays hold outside the heap. */
  arraysMb: number;
}

function measure<T>(body: () => T): Measure<T> {
  (collect as () => void)();
  const before = process.memoryUsage();
  const started = performance.now();
  const value = body();
  const ms = performance.now() - started;
  const after = process.memoryUsage();
  return {
    value,
    ms: Math.round(ms),
    heapMb: Math.round(((after.heapUsed - before.heapUsed) / MB) * 10) / 10,
    arraysMb: Math.round((after.arrayBuffers - before.arrayBuffers) / MB),
  };
}

function blocksOf(result: FormatReadResult, what: string): CopiedBlocks {
  if (result.blocks === undefined) {
    throw new Error(`${what}: ${result.problems.map((problem) => problem.message).join(' ')}`);
  }
  return result.blocks;
}

/** Whether two buildings hold the same block at every position, whatever their palettes' order. */
function same(a: CopiedBlocks, b: CopiedBlocks): boolean {
  if (a.blocks.length !== b.blocks.length || a.size.join() !== b.size.join()) return false;
  for (let at = 0; at < a.blocks.length; at += 4) {
    if (a.blocks[at] !== b.blocks[at] || a.blocks[at + 1] !== b.blocks[at + 1]) return false;
    if (a.blocks[at + 2] !== b.blocks[at + 2]) return false;
    if (a.palette[a.blocks[at + 3] as number] !== b.palette[b.blocks[at + 3] as number])
      return false;
  }
  return true;
}

function town(): unknown {
  const source = makeTown(500_000);
  const rounds: { writeMs: number; readMs: number; writeHeapMb: number; readHeapMb: number }[] = [];
  let fileBytes = 0;
  let arraysMb = 0;
  let equal = true;
  // The best of three rounds, and up to three more when another job held the machine.
  for (let round = 0; round < 6; round += 1) {
    const written = measure(() => writeSchem(source, { dataVersion: DATA_VERSION }));
    if (written.value.bytes === undefined) throw new Error('The town was not written.');
    fileBytes = written.value.bytes.length;
    const bytes = written.value.bytes;
    const read = measure(() => readSchem(bytes, { targetDataVersion: DATA_VERSION }));
    const back = blocksOf(read.value, 'town');
    equal &&= same(back, source) && back.blockEntities.length === source.blockEntities.length;
    arraysMb = Math.max(arraysMb, read.arraysMb);
    rounds.push({
      writeMs: written.ms,
      readMs: read.ms,
      writeHeapMb: written.heapMb,
      readHeapMb: read.heapMb,
    });
    const best = (key: 'writeMs' | 'readMs') => Math.min(...rounds.map((entry) => entry[key]));
    if (round >= 2 && best('writeMs') <= 2000 && best('readMs') <= 1000) break;
  }
  return {
    blocks: source.blocks.length / 4,
    size: source.size,
    palette: source.palette.length,
    blockEntities: source.blockEntities.length,
    fileBytes,
    equal,
    writeMs: Math.min(...rounds.map((entry) => entry.writeMs)),
    readMs: Math.min(...rounds.map((entry) => entry.readMs)),
    writeHeapMb: Math.max(...rounds.map((entry) => entry.writeHeapMb)),
    readHeapMb: Math.max(...rounds.map((entry) => entry.readHeapMb)),
    readArraysMb: arraysMb,
    rounds: rounds.length,
  };
}

/** A vanilla structure file of the building, unpacked, written straight into bytes. */
function structureFile(blocks: CopiedBlocks): Uint8Array {
  const count = blocks.blocks.length / 4;
  const writer = new NbtWriter(count * 36 + blocks.palette.length * 96 + 256);
  writer.compound('').int('DataVersion', DATA_VERSION);
  writer.tag(TAG.List, 'size').u8(TAG.Int).i32(3);
  for (const axis of blocks.size) writer.i32(axis);
  writer.list('palette', TAG.Compound, blocks.palette.length);
  for (const text of blocks.palette) {
    const state = parseBlockState(text);
    writer.string('Name', state.name).compound('Properties');
    for (const [key, value] of Object.entries(state.properties)) writer.string(key, value);
    writer.end().end();
  }
  writer.list('blocks', TAG.Compound, count);
  for (let at = 0; at < blocks.blocks.length; at += 4) {
    writer.tag(TAG.List, 'pos').u8(TAG.Int).i32(3);
    writer.i32(blocks.blocks[at] as number);
    writer.i32(blocks.blocks[at + 1] as number);
    writer.i32(blocks.blocks[at + 2] as number);
    writer.int('state', blocks.blocks[at + 3] as number).end();
  }
  writer.list('entities', TAG.Compound, 0).end();
  return writer.finish();
}

/** A legacy schematic of the building, unpacked: palette index `i` as block id `i + 1`. */
function legacyFile(blocks: CopiedBlocks): { file: Uint8Array; facts: LegacyBlockFacts } {
  const [sx, sy, sz] = blocks.size;
  const volume = sx * sy * sz;
  const writer = new NbtWriter(volume * 2 + 256);
  writer.compound('Schematic').short('Width', sx).short('Height', sy).short('Length', sz);
  writer.string('Materials', 'Alpha');
  writer.tag(TAG.ByteArray, 'Blocks').i32(volume);
  const ids = writer.reserve(volume);
  writer.tag(TAG.ByteArray, 'Data').i32(volume);
  const data = writer.reserve(volume);
  for (let at = 0; at < blocks.blocks.length; at += 4) {
    const index =
      ((blocks.blocks[at + 1] as number) * sz + (blocks.blocks[at + 2] as number)) * sx +
      (blocks.blocks[at] as number);
    const state = blocks.blocks[at + 3] as number;
    writer.bytes[ids + index] = (state >> 2) + 1;
    writer.bytes[data + index] = state & 3;
  }
  writer.end();
  const table: Record<string, string> = {};
  for (const [state, text] of blocks.palette.entries())
    table[`${(state >> 2) + 1}:${state & 3}`] = text;
  return { file: writer.finish(), facts: { table, blockEntityCases: [], blockEntityIds: {} } };
}

function dense(): unknown {
  // 2,000,000 positions, every one a block.
  const source = denseBox([125, 128, 125]);
  const out: Record<string, unknown> = { positions: source.blocks.length / 4 };
  const check = <T extends FormatReadResult>(name: string, read: Measure<T>) => {
    const back = blocksOf(read.value, name);
    if (!same(back, source))
      throw new Error(`${name}: the blocks read differ from the blocks written.`);
    return { readMs: read.ms, readHeapMb: read.heapMb, readArraysMb: read.arraysMb };
  };

  const schem = measure(() => writeSchem(source, { dataVersion: DATA_VERSION }));
  const schemBytes = schem.value.bytes as Uint8Array;
  out.schem = {
    writeMs: schem.ms,
    writeHeapMb: schem.heapMb,
    ...check(
      'schem',
      measure(() => readSchem(schemBytes)),
    ),
  };
  const litematic = measure(() => writeLitematic(source, { dataVersion: DATA_VERSION }));
  const litematicBytes = litematic.value.bytes as Uint8Array;
  out.litematic = {
    writeMs: litematic.ms,
    writeHeapMb: litematic.heapMb,
    ...check(
      'litematic',
      measure(() => readLitematic(litematicBytes)),
    ),
  };
  const structure = structureFile(source);
  out.nbt = {
    fileMb: Math.round(structure.length / MB),
    ...check(
      'nbt',
      measure(() => readStructureNbt(structure)),
    ),
  };
  const legacy = legacyFile(source);
  out.schematic = check(
    'schematic',
    measure(() => readLegacySchematic(legacy.file, legacy.facts)),
  );
  return out;
}

/**
 * The control: what deepslate's tree alone costs over the same 2,000,000-position Sponge file,
 * before anything is made of it. Run without a cap.
 */
async function tree(): Promise<unknown> {
  const { readNbt } = await import('../../../src/nbt/binary');
  const written = writeSchem(denseBox([125, 128, 125]), { dataVersion: DATA_VERSION });
  const bytes = written.bytes as Uint8Array;
  const read = measure(() => readNbt(bytes));
  return { readMs: read.ms, heapMb: read.heapMb, entries: read.value.root.size };
}

const mode = process.argv[2];
const result =
  mode === 'town'
    ? town()
    : mode === 'dense'
      ? dense()
      : mode === 'tree'
        ? await tree()
        : undefined;
if (result === undefined) throw new Error(`Unknown mode ${mode}.`);
process.stdout.write(`${JSON.stringify(result)}\n`);
