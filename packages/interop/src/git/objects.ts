/**
 * The object store: loose objects (`objects/<2 hex>/<38 hex>`, a zlib stream of
 * `<type> <size>\0<content>`) and version 2 packs with their index, deltas resolved by offset
 * (`OFS_DELTA`) and by name (`REF_DELTA`) without recursion and with a depth limit. Inflate is
 * injected (Node's `zlib` in main, fflate by default). Nothing is written; resolved objects are
 * kept in a small cache by bytes.
 *
 * @packageDocumentation
 */

import { Unzlib, unzlibSync } from 'fflate';
import { applyDelta, readDeltaHeader } from './delta';
import { GitReadError } from './errors';
import {
  entryEnd,
  findInPackIndex,
  type GitObjectType,
  type GitPack,
  openPack,
  PACK_TYPES,
  type PackEntryHeader,
  packTypeName,
  parseEntryHeader,
} from './pack';
import { type GitFileReader, joinPath } from './paths';

/**
 * Inflates a zlib stream. With `partial`, `bytes` may be only the stream's first bytes: answer
 * what they inflate to (at least the first few dozen bytes when there are that many), never
 * throw for the missing rest. Node: `inflateSync(bytes, { finishFlush: constants.Z_SYNC_FLUSH })`
 * for partial, `inflateSync(bytes)` otherwise. Bytes after the stream's end are ignored.
 */
export type GitInflate = (bytes: Uint8Array, options?: { partial?: boolean }) => Uint8Array;

/** The default {@link GitInflate}, over fflate. */
export const fflateGitInflate: GitInflate = (bytes, options) => {
  if (options?.partial !== true) return unzlibSync(bytes);
  const chunks: Uint8Array[] = [];
  const stream = new Unzlib((chunk) => {
    chunks.push(chunk);
  });
  try {
    stream.push(bytes, false);
  } catch {
    // A prefix that cannot be inflated further: answer what came out.
  }
  let length = 0;
  for (const c of chunks) length += c.length;
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
};

/** The largest object read: 64 MB. */
export const MAX_OBJECT_BYTES = 64 * 1024 * 1024;
/** The longest delta chain followed (git's own `pack.depth` stops at 4095). */
export const MAX_DELTA_DEPTH = 4095;

/** Limits of the store. */
export interface GitObjectLimits {
  /** The largest object, in bytes ({@link MAX_OBJECT_BYTES}). */
  maxObjectBytes: number;
  /** The longest delta chain ({@link MAX_DELTA_DEPTH}). */
  maxDeltaDepth: number;
  /** How many bytes of resolved objects the cache keeps (32 MB). */
  cacheBytes: number;
}

/** The default {@link GitObjectLimits}. */
export const DEFAULT_GIT_OBJECT_LIMITS: Readonly<GitObjectLimits> = Object.freeze({
  maxObjectBytes: MAX_OBJECT_BYTES,
  maxDeltaDepth: MAX_DELTA_DEPTH,
  cacheBytes: 32 * 1024 * 1024,
});

/** An object read whole. */
export interface GitObject {
  id: string;
  type: GitObjectType;
  bytes: Uint8Array;
}

/** An object's type and size, read without inflating it whole where the format allows. */
export interface GitObjectHeader {
  type: GitObjectType;
  size: number;
}

/** What the store has done so far. */
export interface GitObjectStats {
  objectsRead: number;
  looseRead: number;
  packEntriesInflated: number;
  deltasApplied: number;
  cacheHits: number;
  bytesInflated: number;
}

const ID = /^[0-9a-f]{40}$/;

/** True for a full SHA-1 object name in lower-case hex. */
export function isObjectId(id: string): boolean {
  return ID.test(id);
}

/** Refuses anything but a full SHA-1 name in lower-case hex. */
export function assertObjectId(id: string): void {
  if (!ID.test(id)) throw new GitReadError('damaged', `Not an object name: ${JSON.stringify(id)}.`);
}

/** The 20 bytes of a hex name. */
export function idToBytes(id: string): Uint8Array {
  const out = new Uint8Array(20);
  for (let i = 0; i < 20; i++) out[i] = Number.parseInt(id.slice(i * 2, i * 2 + 2), 16);
  return out;
}

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

/** The hex name of 20 bytes from `at`. */
export function bytesToId(bytes: Uint8Array, at = 0): string {
  let s = '';
  for (let i = 0; i < 20; i++) s += HEX[bytes[at + i] as number];
  return s;
}

interface Resolved {
  type: GitObjectType;
  bytes: Uint8Array;
}

class ByteCache {
  private readonly map = new Map<string, Resolved>();
  private bytes = 0;
  private readonly limit: number;

  constructor(limit: number) {
    this.limit = limit;
  }

  get(key: string): Resolved | undefined {
    const v = this.map.get(key);
    if (v !== undefined) {
      this.map.delete(key);
      this.map.set(key, v);
    }
    return v;
  }

  set(key: string, value: Resolved): void {
    if (value.bytes.length > this.limit / 4 || this.map.has(key)) return;
    this.map.set(key, value);
    this.bytes += value.bytes.length;
    while (this.bytes > this.limit) {
      const oldest = this.map.keys().next();
      if (oldest.done === true) break;
      const v = this.map.get(oldest.value);
      this.map.delete(oldest.value);
      this.bytes -= v?.bytes.length ?? 0;
    }
  }
}

interface PackLocation {
  pack: GitPack;
  offset: number;
}

const PACK_NAME = /^pack-[0-9a-f]{40}\.pack$/;

/** Reads objects of one repository's `objects/` folder. Read only. */
export class GitObjectStore {
  readonly stats: GitObjectStats = {
    objectsRead: 0,
    looseRead: 0,
    packEntriesInflated: 0,
    deltasApplied: 0,
    cacheHits: 0,
    bytesInflated: 0,
  };
  private packs: GitPack[] | undefined;
  private readonly cache: ByteCache;
  private readonly limits: GitObjectLimits;
  private readonly reader: GitFileReader;
  private readonly objectsDir: string;
  private readonly inflate: GitInflate;

  constructor(
    reader: GitFileReader,
    objectsDir: string,
    inflate: GitInflate,
    limits: Partial<GitObjectLimits> = {},
  ) {
    this.reader = reader;
    this.objectsDir = objectsDir;
    this.inflate = inflate;
    this.limits = { ...DEFAULT_GIT_OBJECT_LIMITS, ...limits };
    this.cache = new ByteCache(this.limits.cacheBytes);
  }

  /** The largest object this store reads, in bytes. */
  get maxObjectBytes(): number {
    return this.limits.maxObjectBytes;
  }

  /** The packs of `objects/pack/`, opened once (each checked; a pack over 2 GB is refused). */
  async listPacks(): Promise<GitPack[]> {
    if (this.packs !== undefined) return this.packs;
    const dir = joinPath(this.objectsDir, 'pack');
    const entries = await this.reader.list(dir);
    const names = new Set(entries.filter((e) => e.kind === 'file').map((e) => e.name));
    const packs: GitPack[] = [];
    for (const entry of entries) {
      if (entry.kind !== 'file' || !PACK_NAME.test(entry.name)) continue;
      const indexName = `${entry.name.slice(0, -5)}.idx`;
      if (!names.has(indexName)) continue; // Being written by git right now: not yet a pack.
      packs.push(
        await openPack(
          this.reader,
          entry.name,
          joinPath(dir, entry.name),
          joinPath(dir, indexName),
          entry.size,
        ),
      );
    }
    packs.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    this.packs = packs;
    return packs;
  }

  private async findPacked(id: string): Promise<PackLocation | undefined> {
    const bytes = idToBytes(id);
    for (const pack of await this.listPacks()) {
      const offset = findInPackIndex(pack.index, bytes);
      if (offset >= 0) return { pack, offset };
    }
    return undefined;
  }

  private loosePath(id: string): string {
    return joinPath(this.objectsDir, id.slice(0, 2), id.slice(2));
  }

  /** True when the repository holds the object. */
  async has(id: string): Promise<boolean> {
    assertObjectId(id);
    if ((await this.findPacked(id)) !== undefined) return true;
    return this.reader.exists(this.loosePath(id));
  }

  private inflateChecked(bytes: Uint8Array, partial: boolean): Uint8Array {
    let out: Uint8Array;
    try {
      out = partial ? this.inflate(bytes, { partial: true }) : this.inflate(bytes);
    } catch (error) {
      throw new GitReadError('damaged', `Inflate failed: ${String(error)}.`);
    }
    this.stats.bytesInflated += out.length;
    return out;
  }

  /** Reads an object whole. Refuses a missing one with "Git's history ends here". */
  async read(id: string): Promise<GitObject> {
    assertObjectId(id);
    this.stats.objectsRead++;
    const cached = this.cache.get(id);
    if (cached !== undefined) {
      this.stats.cacheHits++;
      return { id, ...cached };
    }
    const location = await this.findPacked(id);
    const resolved =
      location !== undefined ? await this.readPacked(location) : await this.readLoose(id);
    this.cache.set(id, resolved);
    return { id, ...resolved };
  }

  /** Reads an object of an expected type. */
  async readTyped(id: string, type: GitObjectType): Promise<Uint8Array> {
    const object = await this.read(id);
    if (object.type !== type) {
      throw new GitReadError('damaged', `${id} is a ${object.type}, not a ${type}.`);
    }
    return object.bytes;
  }

  /** An object's type and size, inflating as little as the format allows. */
  async header(id: string): Promise<GitObjectHeader> {
    assertObjectId(id);
    const cached = this.cache.get(id);
    if (cached !== undefined) return { type: cached.type, size: cached.bytes.length };
    const location = await this.findPacked(id);
    if (location !== undefined) return this.packedHeader(location);
    const path = this.loosePath(id);
    if (!(await this.reader.exists(path))) throw new GitReadError('missing-object', id);
    const prefix = await this.reader.readRange(path, 0, 64);
    const head = parseLooseHeader(this.inflateChecked(prefix, true), id, false);
    if (head !== undefined) return { type: head.type, size: head.size };
    const whole = parseLooseHeader(
      this.inflateChecked(await this.reader.readFile(path), false),
      id,
      true,
    );
    if (whole === undefined) throw new GitReadError('damaged', `${id} has no header.`);
    return { type: whole.type, size: whole.size };
  }

  private async readLoose(id: string): Promise<Resolved> {
    const path = this.loosePath(id);
    if (!(await this.reader.exists(path))) throw new GitReadError('missing-object', id);
    this.stats.looseRead++;
    const compressed = await this.reader.readFile(path);
    const head = parseLooseHeader(this.inflateChecked(compressed.subarray(0, 64), true), id, false);
    if (head !== undefined && head.size > this.limits.maxObjectBytes) {
      throw new GitReadError('object-too-large', `${id} is ${head.size} bytes.`);
    }
    const all = this.inflateChecked(compressed, false);
    const full = parseLooseHeader(all, id, true);
    if (full === undefined) throw new GitReadError('damaged', `${id} has no header.`);
    if (full.size > this.limits.maxObjectBytes) {
      throw new GitReadError('object-too-large', `${id} is ${full.size} bytes.`);
    }
    const bytes = all.subarray(full.contentStart);
    if (bytes.length !== full.size) {
      throw new GitReadError('damaged', `${id} is ${bytes.length} bytes, not ${full.size}.`);
    }
    return { type: full.type, bytes };
  }

  private async entryHeader(
    location: PackLocation,
  ): Promise<{ header: PackEntryHeader; end: number }> {
    const { pack, offset } = location;
    if (offset < 12 || offset >= pack.size - 20) {
      throw new GitReadError('damaged', `Offset ${offset} outside ${pack.name}.`);
    }
    const end = entryEnd(pack.index, offset, pack.size);
    const head = await this.reader.readRange(pack.path, offset, Math.min(32, end - offset));
    const header = parseEntryHeader(head, offset);
    if (offset + header.headerLength > end) {
      throw new GitReadError('damaged', `Entry at ${offset} of ${pack.name} cut short.`);
    }
    return { header, end };
  }

  private async entryData(
    location: PackLocation,
    header: PackEntryHeader,
    end: number,
  ): Promise<Uint8Array> {
    const start = location.offset + header.headerLength;
    const span = await this.reader.readRange(location.pack.path, start, end - start);
    if (span.length !== end - start) {
      throw new GitReadError('damaged', `Entry at ${location.offset} cut short.`);
    }
    const data = this.inflateChecked(span, false);
    this.stats.packEntriesInflated++;
    if (data.length !== header.size) {
      throw new GitReadError(
        'damaged',
        `Entry at ${location.offset} of ${location.pack.name} is ${data.length} bytes, not ${header.size}.`,
      );
    }
    return data;
  }

  private async readPacked(start: PackLocation): Promise<Resolved> {
    const chain: { location: PackLocation; header: PackEntryHeader; end: number }[] = [];
    let base: Resolved | undefined;
    let current: PackLocation = start;
    for (let depth = 0; base === undefined; depth++) {
      if (depth > this.limits.maxDeltaDepth) {
        throw new GitReadError('delta-too-deep', `More than ${this.limits.maxDeltaDepth} deltas.`);
      }
      const key = offsetKey(current);
      const cached = this.cache.get(key);
      if (cached !== undefined) {
        this.stats.cacheHits++;
        base = cached;
        break;
      }
      const { header, end } = await this.entryHeader(current);
      if (header.size > this.limits.maxObjectBytes) {
        throw new GitReadError('object-too-large', `Entry of ${header.size} bytes.`);
      }
      const type = packTypeName(header.type);
      if (type !== undefined) {
        base = { type, bytes: await this.entryData(current, header, end) };
        this.cache.set(key, base);
        break;
      }
      chain.push({ location: current, header, end });
      if (header.type === PACK_TYPES.ofsDelta) {
        current = { pack: current.pack, offset: header.baseOffset as number };
      } else {
        const baseId = bytesToId(header.baseId as Uint8Array);
        const packed = await this.findPacked(baseId);
        if (packed !== undefined) {
          current = packed;
        } else {
          base = this.cache.get(baseId) ?? (await this.readLoose(baseId));
        }
      }
    }
    for (let i = chain.length - 1; i >= 0; i--) {
      const link = chain[i] as (typeof chain)[number];
      const delta = await this.entryData(link.location, link.header, link.end);
      base = { type: base.type, bytes: applyDelta(base.bytes, delta, this.limits.maxObjectBytes) };
      this.stats.deltasApplied++;
      this.cache.set(offsetKey(link.location), base);
    }
    return base;
  }

  private async packedHeader(start: PackLocation): Promise<GitObjectHeader> {
    let size: number | undefined;
    let current = start;
    for (let depth = 0; ; depth++) {
      if (depth > this.limits.maxDeltaDepth) {
        throw new GitReadError('delta-too-deep', `More than ${this.limits.maxDeltaDepth} deltas.`);
      }
      const cached = this.cache.get(offsetKey(current));
      if (cached !== undefined) return { type: cached.type, size: size ?? cached.bytes.length };
      const { header, end } = await this.entryHeader(current);
      const type = packTypeName(header.type);
      if (type !== undefined) return { type, size: size ?? header.size };
      if (size === undefined) {
        const dataStart = current.offset + header.headerLength;
        const prefix = await this.reader.readRange(
          current.pack.path,
          dataStart,
          Math.min(64, end - dataStart),
        );
        let inflated = this.inflateChecked(prefix, true);
        if (inflated.length < 20 && inflated.length < header.size) {
          inflated = await this.entryData(current, header, end);
        }
        size = readDeltaHeader(inflated).resultSize;
      }
      if (header.type === PACK_TYPES.ofsDelta) {
        current = { pack: current.pack, offset: header.baseOffset as number };
      } else {
        const baseId = bytesToId(header.baseId as Uint8Array);
        const packed = await this.findPacked(baseId);
        if (packed === undefined) return { type: (await this.header(baseId)).type, size };
        current = packed;
      }
    }
  }
}

function offsetKey(location: PackLocation): string {
  return `${location.pack.name}:${location.offset}`;
}

const LOOSE_TYPES = new Set<string>(['commit', 'tree', 'blob', 'tag']);

/**
 * Parses `<type> <size>\0`. Answers `undefined` when the bytes end before the NUL and `complete`
 * is false; refuses anything else that is not a header.
 */
function parseLooseHeader(
  bytes: Uint8Array,
  id: string,
  complete: boolean,
): { type: GitObjectType; size: number; contentStart: number } | undefined {
  const nul = bytes.indexOf(0);
  if (nul < 0 || nul > 32) {
    if (!complete && bytes.length < 32) return undefined;
    throw new GitReadError('damaged', `${id} has no header.`);
  }
  const text = new TextDecoder().decode(bytes.subarray(0, nul));
  const match = /^([a-z]+) (0|[1-9][0-9]*)$/.exec(text);
  if (match === null || !LOOSE_TYPES.has(match[1] as string)) {
    throw new GitReadError('damaged', `${id} has the header ${JSON.stringify(text)}.`);
  }
  return {
    type: match[1] as GitObjectType,
    size: Number(match[2]),
    contentStart: nul + 1,
  };
}
