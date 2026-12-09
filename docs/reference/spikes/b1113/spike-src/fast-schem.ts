/**
 * B1113 spike (throwaway): how fast a Sponge v3 file of D9's size can be read when the big arrays
 * stay typed arrays, against the plugin's tree reader (deepslate's NBT classes).
 *
 * A minimal big-endian NBT walker: compounds become plain objects, lists arrays, and byte, int
 * and long arrays stay views over the inflated bytes (no copy). Then `BlockData`'s varints are
 * decoded straight into a `Uint32Array` and the blocks that are not air are kept as one
 * `Int32Array` of `x, y, z, palette` quadruples, the shape a worker can transfer without a copy.
 *
 * Usage: node --expose-gc fast-schem.mjs <file.schem>
 */

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

type Tag =
  | number
  | bigint
  | string
  | Uint8Array
  | Int32Array
  | BigInt64Array
  | Tag[]
  | { [key: string]: Tag };

class Reader {
  offset = 0;
  readonly view: DataView;
  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  u8() {
    return this.bytes[this.offset++] as number;
  }
  i16() {
    const v = this.view.getInt16(this.offset);
    this.offset += 2;
    return v;
  }
  i32() {
    const v = this.view.getInt32(this.offset);
    this.offset += 4;
    return v;
  }
  str() {
    const length = this.view.getUint16(this.offset);
    this.offset += 2;
    const text = new TextDecoder().decode(this.bytes.subarray(this.offset, this.offset + length));
    this.offset += length;
    return text;
  }
  payload(type: number): Tag {
    switch (type) {
      case 1: {
        const v = this.view.getInt8(this.offset);
        this.offset += 1;
        return v;
      }
      case 2:
        return this.i16();
      case 3:
        return this.i32();
      case 4: {
        const v = this.view.getBigInt64(this.offset);
        this.offset += 8;
        return v;
      }
      case 5: {
        const v = this.view.getFloat32(this.offset);
        this.offset += 4;
        return v;
      }
      case 6: {
        const v = this.view.getFloat64(this.offset);
        this.offset += 8;
        return v;
      }
      case 7: {
        const length = this.i32();
        const v = this.bytes.subarray(this.offset, this.offset + length);
        this.offset += length;
        return v;
      }
      case 8:
        return this.str();
      case 9: {
        const inner = this.u8();
        const length = this.i32();
        const items: Tag[] = [];
        for (let i = 0; i < length; i += 1) items.push(this.payload(inner));
        return items;
      }
      case 10: {
        const record: { [key: string]: Tag } = {};
        for (;;) {
          const inner = this.u8();
          if (inner === 0) return record;
          const name = this.str();
          record[name] = this.payload(inner);
        }
      }
      case 11: {
        const length = this.i32();
        const v = new Int32Array(length);
        for (let i = 0; i < length; i += 1) v[i] = this.i32();
        return v;
      }
      case 12: {
        const length = this.i32();
        const v = new BigInt64Array(length);
        for (let i = 0; i < length; i += 1) {
          v[i] = this.view.getBigInt64(this.offset);
          this.offset += 8;
        }
        return v;
      }
      default:
        throw new Error(`Unknown tag ${type} at ${this.offset}`);
    }
  }
}

export function readSchemFast(file: Uint8Array): {
  size: [number, number, number];
  palette: string[];
  blocks: Int32Array;
  timings: Record<string, number>;
} {
  const t0 = performance.now();
  const raw = new Uint8Array(gunzipSync(file));
  const t1 = performance.now();
  const reader = new Reader(raw);
  const rootType = reader.u8();
  reader.str();
  const root = reader.payload(rootType) as Record<string, Tag>;
  const t2 = performance.now();
  const schematic = (root.Schematic ?? root) as Record<string, Tag>;
  const size: [number, number, number] = [
    schematic.Width as number,
    schematic.Height as number,
    schematic.Length as number,
  ];
  const blocksTag = schematic.Blocks as Record<string, Tag>;
  const paletteTag = blocksTag.Palette as Record<string, number>;
  const palette: string[] = [];
  for (const [state, index] of Object.entries(paletteTag)) palette[index] = state;
  // MSM's writer stores positions outside the building as structure void (`STRUCTURE_VOID`).
  const air = palette.indexOf('minecraft:air');
  const voidIndex = palette.indexOf('minecraft:structure_void');
  const data = blocksTag.Data as Uint8Array;
  const volume = size[0] * size[1] * size[2];
  // D9's cap of 500,000 blocks that are not air, with room to say "too many".
  const out = new Int32Array(4 * Math.min(volume, 500_001));
  let count = 0;
  let offset = 0;
  for (let i = 0; i < volume; i += 1) {
    let value = 0;
    let shift = 0;
    for (;;) {
      const byte = data[offset++] as number;
      value |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) break;
      shift += 7;
    }
    if (value === air || value === voidIndex) continue;
    const x = i % size[0];
    const z = Math.floor(i / size[0]) % size[2];
    const y = Math.floor(i / (size[0] * size[2]));
    if (count > 500_000) throw new Error('More than 500,000 blocks');
    out[count * 4] = x;
    out[count * 4 + 1] = y;
    out[count * 4 + 2] = z;
    out[count * 4 + 3] = value;
    count += 1;
  }
  const t3 = performance.now();
  return {
    size,
    palette,
    blocks: out.subarray(0, count * 4),
    timings: {
      inflateMs: Math.round(t1 - t0),
      walkMs: Math.round(t2 - t1),
      decodeMs: Math.round(t3 - t2),
      inflatedBytes: raw.length,
    },
  };
}

if (process.argv[1]?.endsWith('fast-schem.mjs')) {
  const gc = (globalThis as { gc?: () => void }).gc ?? (() => {});
  gc();
  const before = process.memoryUsage();
  const file = new Uint8Array(readFileSync(process.argv[2] as string));
  const t = performance.now();
  const result = readSchemFast(file);
  const total = performance.now() - t;
  const after = process.memoryUsage();
  console.log(
    JSON.stringify(
      {
        node: process.version,
        size: result.size,
        palette: result.palette.length,
        blocks: result.blocks.length / 4,
        totalMs: Math.round(total),
        ...result.timings,
        heapDeltaMb: Math.round((after.heapUsed - before.heapUsed) / 1048576),
        externalDeltaMb: Math.round(
          (after.external + after.arrayBuffers - before.external - before.arrayBuffers) / 1048576,
        ),
      },
      null,
      2,
    ),
  );
}
