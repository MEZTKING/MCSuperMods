// Throwaway (B1112, CQ1): a .litematic writer and an independent reader, written from the format
// as Litematica 26.3 saves it (read, not copied): gzip NBT with MinecraftDataVersion, Version 7,
// SubVersion 1, Metadata, and Regions; each region a Position and Size (either may be negative),
// BlockStatePalette ({ Name, Properties }, air first), BlockStates (bits = max(2, ceil(log2 n)),
// entries packed tightly and spanning longs, longs = ceil(volume * bits / 64)), index
// (y * sizeX * sizeZ) + z * sizeX + x from the region's minimum corner, TileEntities (x, y, z from
// the minimum corner), Entities (Pos from the region's Position corner), PendingBlockTicks and
// PendingFluidTicks.
import { NbtCompound, NbtFile, NbtInt, NbtList, NbtLong, NbtLongArray, NbtString, NbtTag } from 'deepslate/nbt';
import { parseState } from './writer.ts';

export interface LitRegion {
  name: string;
  position: [number, number, number];
  size: [number, number, number];
  /** Block states by (x, y, z) from the region's minimum corner; air where missing. */
  blocks: Map<string, string>;
  tileEntities: NbtCompound[];
  entities: NbtCompound[];
}

const vec = (v: [number, number, number]) => {
  const c = new NbtCompound();
  c.set('x', new NbtInt(v[0])); c.set('y', new NbtInt(v[1])); c.set('z', new NbtInt(v[2]));
  return c;
};
export const dims = (size: [number, number, number]) => size.map(Math.abs) as [number, number, number];
export const minCorner = (pos: [number, number, number], size: [number, number, number]) =>
  pos.map((p, i) => (size[i] as number) >= 0 ? p : p + (size[i] as number) + 1) as [number, number, number];

/** Writer: sets each bit on its own (a different path from the reader's word arithmetic). */
export function packBits(indexes: number[], bits: number): bigint[] {
  const longs: bigint[] = new Array(Math.ceil((indexes.length * bits) / 64)).fill(0n);
  indexes.forEach((v, i) => {
    for (let b = 0; b < bits; b++) {
      if ((v >> b) & 1) {
        const bit = i * bits + b;
        longs[bit >> 6] = (longs[bit >> 6] as bigint) | (1n << BigInt(bit & 63));
      }
    }
  });
  return longs.map((l) => BigInt.asIntN(64, l));
}

/** Reader: the entry from one long, or the low part of one and the high part of the next. */
export function unpackAt(longs: bigint[], bits: number, i: number): number {
  const mask = (1n << BigInt(bits)) - 1n;
  const start = i * bits;
  const s = start >> 6, e = (start + bits - 1) >> 6, off = BigInt(start & 63);
  const a = BigInt.asUintN(64, longs[s] as bigint);
  if (s === e) return Number((a >> off) & mask);
  const b = BigInt.asUintN(64, longs[e] as bigint);
  return Number(((a >> off) | (b << (64n - off))) & mask);
}

export const bitsFor = (n: number) => Math.max(2, 32 - Math.clz32(n - 1));

export function writeLitematic(regions: LitRegion[], dataVersion: number, name: string, author: string): Uint8Array {
  const regionsTag = new NbtCompound();
  let totalBlocks = 0, totalVolume = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const r of regions) {
    const [sx, sy, sz] = dims(r.size);
    const min = minCorner(r.position, r.size);
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i] as number, min[i] as number); hi[i] = Math.max(hi[i] as number, (min[i] as number) + ([sx, sy, sz][i] as number) - 1); }
    const palette = ['minecraft:air'];
    const ids: number[] = [];
    for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      const st = r.blocks.get(`${x},${y},${z}`) ?? 'minecraft:air';
      let id = palette.indexOf(st);
      if (id < 0) { id = palette.length; palette.push(st); }
      if (st !== 'minecraft:air') totalBlocks++;
      ids.push(id);
    }
    totalVolume += sx * sy * sz;
    const tag = new NbtCompound();
    tag.set('BlockStatePalette', new NbtList(palette.map((s) => {
      const { name: n, props } = parseState(s);
      const c = new NbtCompound();
      c.set('Name', new NbtString(n));
      if (props.length) { const p = new NbtCompound(); for (const [k, v] of props) p.set(k, new NbtString(v)); c.set('Properties', p); }
      return c;
    })));
    tag.set('BlockStates', new NbtLongArray(packBits(ids, bitsFor(palette.length))));
    tag.set('TileEntities', new NbtList(r.tileEntities));
    tag.set('Entities', new NbtList(r.entities));
    tag.set('PendingBlockTicks', new NbtList([]));
    tag.set('PendingFluidTicks', new NbtList([]));
    tag.set('Position', vec(r.position));
    tag.set('Size', vec(r.size));
    regionsTag.set(r.name, tag);
  }
  const meta = new NbtCompound();
  meta.set('Name', new NbtString(name));
  meta.set('Author', new NbtString(author));
  meta.set('Description', new NbtString(''));
  meta.set('RegionCount', new NbtInt(regions.length));
  meta.set('TotalVolume', new NbtInt(totalVolume));
  meta.set('TotalBlocks', new NbtInt(totalBlocks));
  meta.set('TimeCreated', new NbtLong(0n));
  meta.set('TimeModified', new NbtLong(0n));
  meta.set('EnclosingSize', vec([(hi[0] as number) - (lo[0] as number) + 1, (hi[1] as number) - (lo[1] as number) + 1, (hi[2] as number) - (lo[2] as number) + 1]));
  const root = new NbtCompound();
  root.set('MinecraftDataVersion', new NbtInt(dataVersion));
  root.set('Version', new NbtInt(7));
  root.set('SubVersion', new NbtInt(1));
  root.set('Metadata', meta);
  root.set('Regions', regionsTag);
  return new NbtFile('', root, 'gzip', false, undefined).write();
}

export interface ReadLitematic {
  version: number; subVersion: number; dataVersion: number; name: string; author: string;
  regions: LitRegion[];
}

export function readLitematic(bytes: Uint8Array): ReadLitematic {
  const root = NbtFile.read(bytes).root;
  const regions: LitRegion[] = [];
  const rt = root.getCompound('Regions');
  const v3 = (c: NbtCompound) => [c.getNumber('x'), c.getNumber('y'), c.getNumber('z')] as [number, number, number];
  for (const name of rt.keys()) {
    const t = rt.getCompound(name);
    const position = v3(t.getCompound('Position')), size = v3(t.getCompound('Size'));
    const [sx, sy, sz] = dims(size);
    const palette = t.getList('BlockStatePalette').getItems().map((e) => {
      const c = e as NbtCompound;
      const n = c.has('Name') ? c.getString('Name') : c.getString('id');
      const p = c.has('Properties') ? c.getCompound('Properties') : c.has('properties') ? c.getCompound('properties') : null;
      return p && p.size ? `${n}[${[...p.keys()].sort().map((k) => `${k}=${p.getString(k)}`).join(',')}]` : n;
    });
    const longs = (t.get('BlockStates') as NbtLongArray).getItems().map((l) => NbtLong.pairToBigint(l.getAsPair()));
    const bits = bitsFor(palette.length);
    const blocks = new Map<string, string>();
    let i = 0;
    for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      const st = palette[unpackAt(longs, bits, i++)] as string;
      if (st !== 'minecraft:air') blocks.set(`${x},${y},${z}`, st);
    }
    regions.push({ name, position, size, blocks, tileEntities: t.getList('TileEntities').getItems() as NbtCompound[], entities: t.getList('Entities').getItems() as NbtCompound[] });
  }
  const meta = root.getCompound('Metadata');
  return { version: root.getNumber('Version'), subVersion: root.getNumber('SubVersion'), dataVersion: root.getNumber('MinecraftDataVersion'), name: meta.getString('Name'), author: meta.getString('Author'), regions };
}
export { NbtTag };
