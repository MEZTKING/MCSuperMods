// Throwaway (B1138): print a gzipped (or plain) Java NBT file as SNBT-like text, long arrays cut short.
import { readFileSync } from 'node:fs';
import { NbtFile, type NbtTag } from 'deepslate/nbt';

export function text(tag: NbtTag, depth = 0, max = 6): string {
  const pad = '  '.repeat(depth);
  if (tag.isCompound()) {
    const keys = [...tag.keys()].sort();
    if (keys.length === 0) return '{}';
    if (depth >= max) return `{${keys.join(',')}}`;
    return `{\n${keys.map((k) => `${pad}  ${k}: ${text(tag.get(k) as NbtTag, depth + 1, max)}`).join('\n')}\n${pad}}`;
  }
  if (tag.isList()) {
    const items = tag.getItems();
    if (items.length === 0) return '[]';
    if (items.length > 40) return `list[${items.length}] of ${text(items[0] as NbtTag, depth + 1, max)}`;
    return `[${items.map((i) => text(i, depth + 1, max)).join(', ')}]`;
  }
  if (tag.isLongArray() || tag.isByteArray() || tag.isIntArray()) {
    const a = tag.toSimplifiedJson() as unknown[];
    return a.length > 8 ? `${tag.constructor.name}[${a.length}]` : `${tag.constructor.name}${JSON.stringify(a, (_, v) => (typeof v === 'bigint' ? String(v) : v))}`;
  }
  if (tag.isString()) return JSON.stringify(tag.getAsString());
  if (tag.isNumber()) return String(tag.getAsNumber());
  return String(tag);
}

export function readNbt(path: string) {
  const bytes = new Uint8Array(readFileSync(path));
  const gz = bytes[0] === 0x1f && bytes[1] === 0x8b;
  return NbtFile.read(bytes, { compression: gz ? 'gzip' : 'none' }).root;
}

if (process.argv[1]?.endsWith('nbtdump.ts')) {
  const [path, depth] = process.argv.slice(2);
  console.log(text(readNbt(path as string), 0, Number(depth ?? 6)));
}
