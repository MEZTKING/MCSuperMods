// Throwaway (B1112): small NBT helpers over deepslate and the interop region reader.
import { readFile } from 'node:fs/promises';
import { NbtFile, type NbtCompound, type NbtTag } from 'deepslate/nbt';
import { decompressChunk, locateChunk, regionFileName } from '../../../../../packages/interop/src/world/region.ts';

export async function readChunkNbt(regionDir: string, cx: number, cz: number): Promise<NbtCompound | null> {
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await readFile(`${regionDir}/${regionFileName(cx, cz)}`));
  } catch {
    return null;
  }
  const stored = locateChunk(bytes, cx, cz);
  if (stored === null) return null;
  return NbtFile.read(decompressChunk(stored.compression, stored.payload), { compression: 'none' }).root;
}

/** A short outline of a tag: compound keys with types, lists with their length. */
export function outline(tag: NbtTag, depth = 0, max = 3): string {
  const pad = '  '.repeat(depth);
  if (tag.isCompound()) {
    if (depth >= max) return `{${[...tag.keys()].join(',')}}`;
    return `{\n${[...tag.keys()].map((k) => `${pad}  ${k}: ${outline(tag.get(k) as NbtTag, depth + 1, max)}`).join('\n')}\n${pad}}`;
  }
  if (tag.isList()) {
    const first = tag.getItems()[0];
    return `list[${tag.length}]${first ? ` of ${outline(first, depth + 1, max)}` : ''}`;
  }
  if (tag.isLongArray()) return `long[${tag.length}]`;
  if (tag.isByteArray()) return `byte[${tag.length}]`;
  if (tag.isIntArray()) return `int[${tag.length}]`;
  if (tag.isString()) return JSON.stringify(tag.getAsString());
  if (tag.isNumber()) return String(tag.getAsNumber());
  return tag.constructor.name;
}
