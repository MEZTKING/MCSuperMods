/**
 * B1139 spike, throwaway: WQ9. Does deepslate's NBT module read Bedrock's little-endian NBT, and
 * how does it compare with the spike's own reader?
 *
 *   node check-nbt.ts <bedrock world folder> [out.json]
 */
import { writeFileSync } from 'node:fs';
import { parseKey, TAG_BLOCK_ENTITY, TAG_SUBCHUNK } from './bedrock.ts';
import { deepslateNbt } from './deps.ts';
import { plain, readNbt, readNbtSequence, writeNbt } from './nbt-le.ts';
import { openFolder } from './open.ts';

const { NbtFile, NbtCompound, RawDataInput } = deepslateNbt;
const [dir, out] = process.argv.slice(2);
const world = openFolder(dir);

// level.dat through deepslate, with the 8-byte header.
const viaDeepslate = NbtFile.read(world.levelDat, { bedrockHeader: true });
const own = readNbt(world.levelDat, 8);
const ownPlain = plain(own.root) as Record<string, unknown>;
const longs: Record<string, { bytesHex: string; own: string; deepslate: string; deepslateSwapped: string }> = {};
const view = new DataView(new ArrayBuffer(8));
for (const [key, tag] of Object.entries(own.root.v)) {
  if (tag.t !== 4) continue;
  const theirs = viaDeepslate.root.get(key);
  const pair: [number, number] = theirs.getAsPair();
  view.setBigInt64(0, tag.v, true);
  view.setInt32(0, pair[1]);
  view.setInt32(4, pair[0]);
  const swapped = view.getBigInt64(0);
  view.setBigInt64(0, tag.v, true);
  longs[key] = {
    bytesHex: Buffer.from(view.buffer).toString('hex'),
    own: String(tag.v),
    deepslate: String(theirs.toBigInt()),
    deepslateSwapped: String(swapped),
  };
}
let sameOtherValues = 0;
let otherValues = 0;
for (const [key, value] of Object.entries(ownPlain)) {
  if (typeof value === 'bigint' || typeof value === 'object') continue;
  otherValues += 1;
  const theirs = viaDeepslate.root.get(key);
  const simple = theirs.isString() ? theirs.getAsString() : theirs.getAsNumber();
  if (simple === value) sameOtherValues += 1;
}

// Write back: is the file byte for byte the same?
const deepslateBytes: Uint8Array = viaDeepslate.write();
const ownBytes = writeNbt(own.root);
const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

// Several compounds in one value: block entities and palettes.
const readSequenceWithDeepslate = (bytes: Uint8Array): unknown[] => {
  const input = new RawDataInput(bytes, { littleEndian: true });
  const roots: unknown[] = [];
  while (input.offset < bytes.length) {
    if (input.readByte() !== 10) throw new Error('not a compound');
    input.readString();
    roots.push(NbtCompound.fromBytes(input));
  }
  return roots;
};
const blockEntityValues: Uint8Array[] = [];
const subChunkValues: Uint8Array[] = [];
for (const [key, value] of world.db.entries()) {
  const parsed = parseKey(key);
  if (parsed.kind !== 'chunk') continue;
  if (parsed.tag === TAG_BLOCK_ENTITY && value.length > 0) blockEntityValues.push(value.slice());
  if (parsed.tag === TAG_SUBCHUNK) subChunkValues.push(value.slice());
}
let sequences = 0;
let sequencesSameCount = 0;
for (const value of blockEntityValues) {
  sequences += 1;
  if (readSequenceWithDeepslate(value).length === readNbtSequence(value).length) sequencesSameCount += 1;
}

// Speed: every palette entry of every sub-chunk, located once, read with both.
const paletteSpans: { bytes: Uint8Array; at: number }[] = [];
for (const value of subChunkValues) {
  let pos = 3; // version 9: version, layers, y index
  if (value[0] === 8) pos = 2;
  for (let layer = 0; layer < value[1]; layer += 1) {
    const bits = value[pos] >> 1;
    pos += 1 + Math.ceil(4096 / Math.floor(32 / bits)) * 4;
    const size = new DataView(value.buffer, value.byteOffset).getInt32(pos, true);
    pos += 4;
    for (let i = 0; i < size; i += 1) {
      paletteSpans.push({ bytes: value, at: pos });
      pos = readNbt(value, pos).end;
    }
  }
}
const time = (run: () => void): number => {
  const started = performance.now();
  for (let round = 0; round < 5; round += 1) run();
  return Math.round((performance.now() - started) / 5);
};
const ownMs = time(() => {
  for (const span of paletteSpans) readNbt(span.bytes, span.at);
});
const deepslateMs = time(() => {
  for (const span of paletteSpans) {
    const input = new RawDataInput(span.bytes, { littleEndian: true, offset: span.at });
    input.readByte();
    input.readString();
    NbtCompound.fromBytes(input);
  }
});

const result = {
  world: dir.split('/').pop(),
  levelDat: {
    deepslateReadsWithBedrockHeader: true,
    deepslateHeader: viaDeepslate.bedrockHeader,
    deepslateLittleEndian: viaDeepslate.littleEndian,
    keys: Object.keys(own.root.v).length,
    deepslateKeys: viaDeepslate.root.size,
    plainValuesCompared: otherValues,
    plainValuesSame: sameOtherValues,
    longs,
    longsDeepslateRight: Object.values(longs).filter((row) => row.own === row.deepslate).length,
    longsRightAfterSwappingThePair: Object.values(longs).filter((row) => row.own === row.deepslateSwapped).length,
    deepslateWritesTheSameBytes: sameBytes(deepslateBytes, world.levelDat),
    ownWriterWritesTheSameNbt: sameBytes(ownBytes, world.levelDat.subarray(8)),
  },
  sequences: { blockEntityValues: sequences, sameCountWithBoth: sequencesSameCount },
  speed: { paletteEntries: paletteSpans.length, ownMilliseconds: ownMs, deepslateMilliseconds: deepslateMs },
};
if (out) writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 1));
