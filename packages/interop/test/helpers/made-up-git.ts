/**
 * MSM's own made-up git repositories for the git reader's tests (ADR 0153 D8). Every object,
 * pack and index is written here by hand at test time from git's documented formats (loose
 * objects, gitformat-pack, pack index version 2, packed-refs): no repository of anyone else's.
 * Files live in memory, by absolute path with forward slashes, read through
 * {@link memoryGitReader}; {@link nodeGitReader} reads a real folder for the tests that let the
 * local `git` program make one.
 */

import { createHash } from 'node:crypto';
import { open, readdir, readFile, stat } from 'node:fs/promises';
import { constants, crc32, deflateSync, inflateSync } from 'node:zlib';
import type { GitDirEntry, GitFileReader, GitInflate } from '../../src/index';

const encoder = new TextEncoder();

/** Bytes of text. */
export function utf8(text: string): Uint8Array {
  return encoder.encode(text);
}

/** Node's zlib as the reader's inflate, as main uses it. */
export const nodeGitInflate: GitInflate = (bytes, options) => {
  const out =
    options?.partial === true
      ? inflateSync(bytes, { finishFlush: constants.Z_SYNC_FLUSH })
      : inflateSync(bytes);
  return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
};

/** A reader over files in memory. Folders are implied by the files under them. */
export function memoryGitReader(
  files: Map<string, Uint8Array>,
  sizes: Map<string, number> = new Map(),
): GitFileReader & { calls: string[] } {
  const calls: string[] = [];
  const isDir = (path: string): boolean => {
    const prefix = path.endsWith('/') ? path : `${path}/`;
    for (const key of files.keys()) if (key.startsWith(prefix)) return true;
    return false;
  };
  return {
    calls,
    async readFile(path) {
      calls.push(`read ${path}`);
      const bytes = files.get(path);
      if (bytes === undefined) throw new Error(`ENOENT: ${path}`);
      return bytes;
    },
    async readRange(path, offset, length) {
      calls.push(`range ${path} ${offset} ${length}`);
      const bytes = files.get(path);
      if (bytes === undefined) throw new Error(`ENOENT: ${path}`);
      return bytes.slice(offset, offset + length);
    },
    async exists(path) {
      calls.push(`exists ${path}`);
      return files.has(path) || isDir(path);
    },
    async list(path) {
      calls.push(`list ${path}`);
      const prefix = path.endsWith('/') ? path : `${path}/`;
      const found = new Map<string, GitDirEntry>();
      for (const [key, bytes] of files) {
        if (!key.startsWith(prefix)) continue;
        const rest = key.slice(prefix.length);
        const slash = rest.indexOf('/');
        const name = slash < 0 ? rest : rest.slice(0, slash);
        if (slash < 0)
          found.set(name, { name, kind: 'file', size: sizes.get(key) ?? bytes.length });
        else if (!found.has(name)) found.set(name, { name, kind: 'directory', size: 0 });
      }
      return [...found.values()];
    },
  };
}

/** A reader over a real folder, read only (`node:fs/promises`). */
export function nodeGitReader(): GitFileReader {
  return {
    async readFile(path) {
      const b = await readFile(path);
      return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    },
    async readRange(path, offset, length) {
      const handle = await open(path, 'r');
      try {
        const out = new Uint8Array(length);
        const { bytesRead } = await handle.read(out, 0, length, offset);
        return out.subarray(0, bytesRead);
      } finally {
        await handle.close();
      }
    },
    async exists(path) {
      try {
        await stat(path);
        return true;
      } catch {
        return false;
      }
    },
    async list(path) {
      try {
        const entries = await readdir(path, { withFileTypes: true });
        const out: GitDirEntry[] = [];
        for (const e of entries) {
          const size = e.isFile() ? (await stat(`${path}/${e.name}`)).size : 0;
          out.push({ name: e.name, kind: e.isDirectory() ? 'directory' : 'file', size });
        }
        return out;
      } catch {
        return [];
      }
    },
  };
}

/** The four object types. */
export type MadeUpType = 'commit' | 'tree' | 'blob' | 'tag';

const TYPE_NUMBERS: Record<MadeUpType, number> = { commit: 1, tree: 2, blob: 3, tag: 4 };

/** SHA-1 of an object as git names it. */
export function objectId(type: MadeUpType, content: Uint8Array): string {
  return createHash('sha1')
    .update(utf8(`${type} ${content.length}\0`))
    .update(content)
    .digest('hex');
}

/** An entry of a made-up tree. */
export interface MadeUpTreeEntry {
  mode: string;
  name: string;
  id: string;
}

/** The bytes of a tree, entries in git's order (a folder sorts as its name plus `/`). */
export function treeBytes(entries: MadeUpTreeEntry[]): Uint8Array {
  const key = (e: MadeUpTreeEntry) => (e.mode === '40000' ? `${e.name}/` : e.name);
  const sorted = [...entries].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  const parts: Uint8Array[] = [];
  for (const e of sorted) {
    parts.push(utf8(`${e.mode} ${e.name}\0`));
    parts.push(Buffer.from(e.id, 'hex'));
  }
  return concat(parts);
}

/** Bytes joined. */
export function concat(parts: Uint8Array[]): Uint8Array {
  let length = 0;
  for (const p of parts) length += p.length;
  const out = new Uint8Array(length);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Options of a made-up commit. */
export interface MadeUpCommit {
  tree: string;
  parents?: string[];
  message: string;
  /** Seconds since 1970. */
  time: number;
  author?: string;
  /** Extra header lines (written as given, before the blank line). */
  extraHeaders?: string;
}

/** The bytes of a commit. */
export function commitBytes(c: MadeUpCommit): Uint8Array {
  const who = c.author ?? 'Made Up <made.up@example.invalid>';
  const lines = [`tree ${c.tree}`];
  for (const p of c.parents ?? []) lines.push(`parent ${p}`);
  lines.push(`author ${who} ${c.time} +0100`);
  lines.push(`committer ${who} ${c.time} +0100`);
  let head = lines.join('\n');
  if (c.extraHeaders !== undefined) head += `\n${c.extraHeaders}`;
  return utf8(`${head}\n\n${c.message}`);
}

function sizeVarint(n: number): number[] {
  const out: number[] = [];
  let v = n;
  do {
    let b = v & 0x7f;
    v = Math.floor(v / 128);
    if (v > 0) b |= 0x80;
    out.push(b);
  } while (v > 0);
  return out;
}

/**
 * A delta from `base` to `target`: the common start copied, the middle inserted, the common
 * end copied (copies split at 0x10000 bytes, inserts at 127).
 */
export function makeDelta(base: Uint8Array, target: Uint8Array): Uint8Array {
  const out: number[] = [...sizeVarint(base.length), ...sizeVarint(target.length)];
  let prefix = 0;
  while (prefix < base.length && prefix < target.length && base[prefix] === target[prefix])
    prefix++;
  let suffix = 0;
  while (
    suffix < base.length - prefix &&
    suffix < target.length - prefix &&
    base[base.length - 1 - suffix] === target[target.length - 1 - suffix]
  ) {
    suffix++;
  }
  const copy = (offset: number, size: number) => {
    let at = offset;
    let left = size;
    while (left > 0) {
      const n = Math.min(left, 0x10000);
      let op = 0x80;
      const bytes: number[] = [];
      for (let i = 0; i < 4; i++) {
        const b = (at >>> (8 * i)) & 0xff;
        if (b !== 0) {
          op |= 1 << i;
          bytes.push(b);
        }
      }
      if (n !== 0x10000) {
        for (let i = 0; i < 3; i++) {
          const b = (n >>> (8 * i)) & 0xff;
          if (b !== 0) {
            op |= 0x10 << i;
            bytes.push(b);
          }
        }
      }
      out.push(op, ...bytes);
      at += n;
      left -= n;
    }
  };
  copy(0, prefix);
  const middle = target.subarray(prefix, target.length - suffix);
  for (let i = 0; i < middle.length; i += 127) {
    const chunk = middle.subarray(i, i + 127);
    out.push(chunk.length, ...chunk);
  }
  copy(base.length - suffix, suffix);
  return Uint8Array.from(out);
}

/** An object to put in a made-up pack. */
export interface MadeUpPackEntry {
  type: MadeUpType;
  content: Uint8Array;
  /** Store as a delta against this object (written earlier in the pack, or anywhere for `ref`). */
  delta?: { kind: 'ofs' | 'ref'; base: string; baseContent: Uint8Array };
}

function entryHeader(type: number, size: number): number[] {
  const out: number[] = [];
  let b = (type << 4) | (size & 0x0f);
  let v = Math.floor(size / 16);
  while (v > 0) {
    out.push(b | 0x80);
    b = v & 0x7f;
    v = Math.floor(v / 128);
  }
  out.push(b);
  return out;
}

function ofsBytes(back: number): number[] {
  const out = [back & 0x7f];
  let v = Math.floor(back / 128);
  while (v > 0) {
    v -= 1;
    out.unshift(0x80 | (v & 0x7f));
    v = Math.floor(v / 128);
  }
  return out;
}

function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

/** A pack and its version 2 index. */
export function makePack(entries: MadeUpPackEntry[]): {
  pack: Uint8Array;
  index: Uint8Array;
  name: string;
  ids: string[];
} {
  const parts: Uint8Array[] = [
    Uint8Array.from([0x50, 0x41, 0x43, 0x4b, ...u32(2), ...u32(entries.length)]),
  ];
  let offset = 12;
  const offsets = new Map<string, number>();
  const rows: { id: string; offset: number; crc: number }[] = [];
  for (const e of entries) {
    const id = objectId(e.type, e.content);
    let raw: Uint8Array;
    if (e.delta === undefined) {
      raw = concat([
        Uint8Array.from(entryHeader(TYPE_NUMBERS[e.type], e.content.length)),
        deflateSync(e.content),
      ]);
    } else {
      const delta = makeDelta(e.delta.baseContent, e.content);
      if (e.delta.kind === 'ofs') {
        const baseOffset = offsets.get(e.delta.base);
        if (baseOffset === undefined)
          throw new Error('An offset delta needs its base earlier in the pack.');
        raw = concat([
          Uint8Array.from([...entryHeader(6, delta.length), ...ofsBytes(offset - baseOffset)]),
          deflateSync(delta),
        ]);
      } else {
        raw = concat([
          Uint8Array.from(entryHeader(7, delta.length)),
          Buffer.from(e.delta.base, 'hex'),
          deflateSync(delta),
        ]);
      }
    }
    offsets.set(id, offset);
    rows.push({ id, offset, crc: crc32(raw) });
    parts.push(raw);
    offset += raw.length;
  }
  const body = concat(parts);
  const checksum = createHash('sha1').update(body).digest();
  const pack = concat([body, checksum]);
  rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const fanout = new Array<number>(256).fill(0);
  for (const r of rows)
    fanout[Number.parseInt(r.id.slice(0, 2), 16)] =
      (fanout[Number.parseInt(r.id.slice(0, 2), 16)] ?? 0) + 1;
  for (let i = 1; i < 256; i++) fanout[i] = (fanout[i] ?? 0) + (fanout[i - 1] ?? 0);
  const idx: number[] = [0xff, 0x74, 0x4f, 0x63, ...u32(2)];
  for (const f of fanout) idx.push(...u32(f));
  for (const r of rows) idx.push(...Buffer.from(r.id, 'hex'));
  for (const r of rows) idx.push(...u32(r.crc));
  for (const r of rows) idx.push(...u32(r.offset));
  idx.push(...checksum);
  const idxBody = Uint8Array.from(idx);
  const index = concat([idxBody, createHash('sha1').update(idxBody).digest()]);
  return {
    pack,
    index,
    name: `pack-${checksum.toString('hex')}`,
    ids: entries.map((e) => objectId(e.type, e.content)),
  };
}

/** A made-up repository in memory: a working tree at `root` with `.git/` inside. */
export class MadeUpRepo {
  readonly files = new Map<string, Uint8Array>();
  readonly sizes = new Map<string, number>();
  readonly root: string;
  readonly gitDir: string;
  /** Every object written, loose or packed, by id. */
  readonly objects = new Map<string, { type: MadeUpType; content: Uint8Array }>();

  constructor(root = '/made-up/repo', gitDir = `${root}/.git`) {
    this.root = root;
    this.gitDir = gitDir;
    this.write('HEAD', 'ref: refs/heads/main\n');
    this.write('config', '[core]\n\trepositoryformatversion = 0\n\tbare = false\n');
    this.files.set(`${gitDir}/objects/info/.keep`, new Uint8Array());
  }

  /** Writes a file under the git directory. */
  write(path: string, content: string | Uint8Array): void {
    this.files.set(`${this.gitDir}/${path}`, typeof content === 'string' ? utf8(content) : content);
  }

  /** Writes an object loose (unless `loose` is false: then only remembered, for a pack). */
  object(type: MadeUpType, content: Uint8Array, loose = true): string {
    const id = objectId(type, content);
    this.objects.set(id, { type, content });
    if (loose) {
      const raw = concat([utf8(`${type} ${content.length}\0`), content]);
      this.files.set(`${this.gitDir}/objects/${id.slice(0, 2)}/${id.slice(2)}`, deflateSync(raw));
    }
    return id;
  }

  blob(text: string | Uint8Array, loose = true): string {
    return this.object('blob', typeof text === 'string' ? utf8(text) : text, loose);
  }

  tree(entries: MadeUpTreeEntry[], loose = true): string {
    return this.object('tree', treeBytes(entries), loose);
  }

  commit(c: MadeUpCommit, loose = true): string {
    return this.object('commit', commitBytes(c), loose);
  }

  /**
   * A tree from files by path (`content/a.json` to text), folders made as needed, each object
   * written loose unless `loose` is false.
   */
  treeOf(files: Record<string, string | Uint8Array>, loose = true): string {
    interface Folder {
      files: Map<string, string>;
      folders: Map<string, Folder>;
    }
    const top: Folder = { files: new Map(), folders: new Map() };
    for (const [path, content] of Object.entries(files)) {
      const parts = path.split('/');
      const name = parts.pop() as string;
      let folder = top;
      for (const p of parts) {
        let next = folder.folders.get(p);
        if (next === undefined) {
          next = { files: new Map(), folders: new Map() };
          folder.folders.set(p, next);
        }
        folder = next;
      }
      folder.files.set(name, this.blob(content, loose));
    }
    const write = (folder: Folder): string => {
      const entries: MadeUpTreeEntry[] = [];
      for (const [name, id] of folder.files) entries.push({ mode: '100644', name, id });
      for (const [name, sub] of folder.folders)
        entries.push({ mode: '40000', name, id: write(sub) });
      return this.tree(entries, loose);
    };
    return write(top);
  }

  /** Sets a loose ref (`refs/heads/main`). */
  ref(name: string, id: string): void {
    this.write(name, `${id}\n`);
  }

  /** Writes a pack and its index into `objects/pack/`. */
  pack(entries: MadeUpPackEntry[]): { name: string; ids: string[] } {
    const made = makePack(entries);
    for (const e of entries)
      this.objects.set(objectId(e.type, e.content), { type: e.type, content: e.content });
    this.write(`objects/pack/${made.name}.pack`, made.pack);
    this.write(`objects/pack/${made.name}.idx`, made.index);
    return { name: made.name, ids: made.ids };
  }

  /** A reader over this repository's files. */
  reader(): GitFileReader & { calls: string[] } {
    return memoryGitReader(this.files, this.sizes);
  }
}

/** A snapshot of a real folder: path to size and content hash, for "nothing was written". */
export async function folderSnapshot(root: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const walk = async (dir: string): Promise<void> => {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const path = `${dir}/${e.name}`;
      if (e.isDirectory()) {
        out.set(`${path}/`, 'dir');
        await walk(path);
      } else {
        const s = await stat(path);
        const bytes = await readFile(path);
        out.set(path, `${s.size}:${s.mtimeMs}:${createHash('sha1').update(bytes).digest('hex')}`);
      }
    }
  };
  await walk(root);
  return out;
}
