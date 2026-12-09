/**
 * B1139 spike, throwaway: a small reader of Java region files (the 26.x layout), only so the spike
 * can compare what Chunker wrote with what the Java world held. The product uses `@msm/interop`
 * `world/` instead.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { type Nbt, type NbtCompound, readNbt } from './nbt-le.ts';

export interface JavaBlock {
  name: string;
  properties: Record<string, string>;
}

export interface JavaSection {
  y: number;
  palette: JavaBlock[];
  /** 4096 palette indices, `(y << 8) | (z << 4) | x`. */
  indices: Uint16Array;
  biomePalette: string[];
  /** 64 palette indices, `(y << 4) | (z << 2) | x` in 4-block cells. */
  biomeIndices: Uint8Array;
}

export interface JavaChunk {
  x: number;
  z: number;
  status: string;
  dataVersion: number;
  sections: Map<number, JavaSection>;
  blockEntities: NbtCompound[];
}

const DIMENSION_FOLDERS = ['overworld', 'the_nether', 'the_end'];

export function javaRegionDir(worldDir: string, dimension: number, kind = 'region'): string {
  return join(worldDir, 'dimensions', 'minecraft', DIMENSION_FOLDERS[dimension], kind);
}

const regions = new Map<string, Uint8Array | null>();

function regionChunk(dir: string, x: number, z: number): Uint8Array | undefined {
  const path = join(dir, `r.${x >> 5}.${z >> 5}.mca`);
  let region = regions.get(path);
  if (region === undefined) {
    region = existsSync(path) ? new Uint8Array(readFileSync(path)) : null;
    regions.set(path, region);
  }
  if (region === null || region.length < 8192) return undefined;
  const at = 4 * ((x & 31) + (z & 31) * 32);
  const offset = (region[at] << 16) | (region[at + 1] << 8) | region[at + 2];
  if (offset === 0) return undefined;
  const start = offset * 4096;
  const length = (region[start] << 24) | (region[start + 1] << 16) | (region[start + 2] << 8) | region[start + 3];
  const compression = region[start + 4];
  const data = region.subarray(start + 5, start + 4 + length);
  if (compression === 2) return new Uint8Array(inflateSync(data));
  if (compression === 3) return data;
  throw new Error(`region compression ${compression} is not read by the spike`);
}

function unpackLongs(longs: BigInt64Array, bits: number, count: number): Uint16Array {
  const out = new Uint16Array(count);
  const perLong = Math.floor(64 / bits);
  const mask = (1n << BigInt(bits)) - 1n;
  let i = 0;
  for (const long of longs) {
    let word = BigInt.asUintN(64, long);
    for (let k = 0; k < perLong && i < count; k += 1) {
      out[i] = Number(word & mask);
      word >>= BigInt(bits);
      i += 1;
    }
  }
  return out;
}

const text = (tag: Nbt | undefined): string => (tag?.t === 8 ? tag.v : '');

export function readJavaChunkNbt(dir: string, x: number, z: number): NbtCompound | undefined {
  const bytes = regionChunk(dir, x, z);
  return bytes === undefined ? undefined : readNbt(bytes, 0, false).root;
}

export function readJavaChunk(worldDir: string, dimension: number, x: number, z: number): JavaChunk | undefined {
  const root = readJavaChunkNbt(javaRegionDir(worldDir, dimension), x, z);
  if (root === undefined) return undefined;
  const sections = new Map<number, JavaSection>();
  const list = root.v.sections;
  for (const section of list?.t === 9 ? list.v : []) {
    if (section.t !== 10) continue;
    const y = (section.v.Y as { v: number }).v;
    const states = section.v.block_states;
    if (states?.t !== 10) continue;
    const paletteTag = states.v.palette;
    const palette: JavaBlock[] = [];
    for (const entry of paletteTag?.t === 9 ? paletteTag.v : []) {
      // 26.x writes a block with no properties as a bare string (a list of strings when the whole
      // palette is such, wrapped as `{"": name}` in a mixed list) and the others as
      // `{ id, properties }`; older versions wrote Name, Properties.
      if (entry.t === 8) {
        palette.push({ name: entry.v, properties: {} });
        continue;
      }
      if (entry.t !== 10) continue;
      const properties: Record<string, string> = {};
      const props = entry.v.properties ?? entry.v.Properties;
      if (props?.t === 10) for (const [key, value] of Object.entries(props.v)) properties[key] = text(value);
      palette.push({ name: text(entry.v[''] ?? entry.v.id ?? entry.v.Name), properties });
    }
    const data = states.v.data;
    const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
    const indices = data?.t === 12 ? unpackLongs(data.v, bits, 4096) : new Uint16Array(4096);
    const biomes = section.v.biomes;
    const biomePalette: string[] = [];
    let biomeIndices = new Uint8Array(64);
    if (biomes?.t === 10) {
      const names = biomes.v.palette;
      for (const name of names?.t === 9 ? names.v : []) biomePalette.push(text(name));
      const biomeData = biomes.v.data;
      if (biomeData?.t === 12) {
        const biomeBits = Math.max(1, Math.ceil(Math.log2(biomePalette.length)));
        biomeIndices = Uint8Array.from(unpackLongs(biomeData.v, biomeBits, 64));
      }
    }
    sections.set(y, { y, palette, indices, biomePalette, biomeIndices });
  }
  const blockEntities = root.v.block_entities;
  return {
    x,
    z,
    status: text(root.v.Status),
    dataVersion: (root.v.DataVersion as { v: number } | undefined)?.v ?? 0,
    sections,
    blockEntities: blockEntities?.t === 9 ? (blockEntities.v.filter((tag) => tag.t === 10) as NbtCompound[]) : [],
  };
}

export function javaBlockAt(chunk: JavaChunk, x: number, y: number, z: number): JavaBlock | undefined {
  const section = chunk.sections.get(y >> 4);
  if (section === undefined) return undefined;
  return section.palette[section.indices[((y & 15) << 8) | ((z & 15) << 4) | (x & 15)]];
}

export function javaState(block: JavaBlock): string {
  const keys = Object.keys(block.properties).sort();
  return keys.length === 0
    ? block.name
    : `${block.name}[${keys.map((key) => `${key}=${block.properties[key]}`).join(',')}]`;
}
