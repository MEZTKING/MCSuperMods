/**
 * Fabric API's GameTest module on an obfuscated game (ADR 0158 D8; B1383).
 *
 * On Minecraft 1.21.11 the game runs in intermediary names, so the module's `@GameTest`
 * annotation (`fabric-gametest-api-v1` 3.x) keeps the default of its `rotation()` element as the
 * intermediary field of `Rotation.NONE`, `field_11467`. The JVM reads an enum default by the
 * constant's `name()`, and an enum of an obfuscated game keeps its own names there (`NONE`), so
 * the first look at any `@GameTest` method fails with `AnnotationFormatError: Invalid default`
 * and no GameTest runs on a production server. Before the module goes into `mods/`, this copy
 * names that default by the constant's own name, `NONE`, which is the same constant, and is
 * unsigned (Fabric signs its jars). A module whose annotation already says `NONE` (26.x, which is
 * not obfuscated) is used as it is.
 *
 * Only `node:` imports and erasable TypeScript (see `index.ts`).
 */

import { crc32, inflateRawSync } from 'node:zlib';

/** The class whose enum default is renamed. */
export const GAMETEST_ANNOTATION = 'net/fabricmc/fabric/api/gametest/v1/GameTest.class';

/** The default's intermediary field name and the constant's own name (`Rotation.NONE`). */
export const ROTATION_DEFAULT: readonly [string, string] = ['field_11467', 'NONE'];

/** A class file's `CONSTANT_Utf8` entry for `text` (tag 1, a two-byte length, the bytes). */
function utf8Entry(text: string): Uint8Array {
  const bytes = new TextEncoder().encode(text);
  const out = new Uint8Array(3 + bytes.length);
  out[0] = 1;
  out[1] = bytes.length >> 8;
  out[2] = bytes.length & 0xff;
  out.set(bytes, 3);
  return out;
}

/** Where `needle` starts in `haystack`, or -1. */
function indexOf(haystack: Uint8Array, needle: Uint8Array, from = 0): number {
  outer: for (let i = from; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

/**
 * The class with its one `CONSTANT_Utf8` entry `from` replaced by `to`, or undefined when it has
 * none. A constant pool entry has no offsets pointing past it, so the entry can change length.
 */
export function renameUtf8(
  classFile: Uint8Array,
  from: string,
  to: string,
): Uint8Array | undefined {
  const old = utf8Entry(from);
  const at = indexOf(classFile, old);
  if (at < 0) return undefined;
  if (indexOf(classFile, old, at + 1) >= 0)
    throw new Error(`${from} is in the class more than once`);
  const replacement = utf8Entry(to);
  const out = new Uint8Array(classFile.length - old.length + replacement.length);
  out.set(classFile.subarray(0, at), 0);
  out.set(replacement, at);
  out.set(classFile.subarray(at + old.length), at + replacement.length);
  return out;
}

/**
 * The files of a zip in the order of its central directory (stored or deflated; folders left
 * out). `vanilla-packs.ts` has the same reader, but it imports `index.ts`, which imports this.
 */
export function zipFiles(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('not a zip: no end of central directory');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const out = new Map<string, Uint8Array>();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('bad zip central directory');
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith('/')) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method === 0) out.set(name, data);
    else if (method === 8) out.set(name, new Uint8Array(inflateRawSync(data)));
    else throw new Error(`zip entry ${name} uses compression method ${method}`);
  }
  return out;
}

/** A zip of `entries` in order, every entry stored. */
export function storedZip(entries: ReadonlyMap<string, Uint8Array>): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const nameBytes = encoder.encode(name);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 10, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 10, true);
    entry.setUint16(6, 10, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, nameBytes.length, true);
    entry.setUint32(42, offset, true);
    parts.push(new Uint8Array(local.buffer), nameBytes, data);
    central.push(new Uint8Array(entry.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.size, true);
  end.setUint16(10, entries.size, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of all) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** A manifest's main section alone: its lines up to the first blank line, without the digests. */
function mainSection(manifest: Uint8Array): Uint8Array {
  const text = new TextDecoder().decode(manifest);
  const end = text.search(/\r?\n\r?\n/);
  return new TextEncoder().encode(`${end < 0 ? text.trimEnd() : text.slice(0, end)}\r\n\r\n`);
}

/**
 * The GameTest module with its `@GameTest` rotation default named `NONE`, or undefined when the
 * module already names it so (nothing to change).
 */
export function gametestModuleForRun(jar: Uint8Array): Uint8Array | undefined {
  const entries = zipFiles(jar);
  const annotation = entries.get(GAMETEST_ANNOTATION);
  if (annotation === undefined)
    throw new Error(`the GameTest module has no ${GAMETEST_ANNOTATION}`);
  const renamed = renameUtf8(annotation, ...ROTATION_DEFAULT);
  if (renamed === undefined) return undefined;
  // Fabric signs its jars: a changed class fails the signature's digest, so the copy is unsigned
  // (the signature files left out, the manifest kept to its main section).
  const out = new Map<string, Uint8Array>();
  for (const [name, data] of entries) {
    if (/^META-INF\/[^/]+\.(SF|RSA|DSA|EC)$/i.test(name)) continue;
    out.set(name, name === 'META-INF/MANIFEST.MF' ? mainSection(data) : data);
  }
  out.set(GAMETEST_ANNOTATION, renamed);
  return storedZip(out);
}
