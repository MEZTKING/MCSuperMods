/**
 * A closed Bedrock world's pack lists (ADR 0160 D5 and its amendment, B1430; B1426 BPQ10):
 * `world_behavior_packs.json` and `world_resource_packs.json` in the world folder, each a list
 * of entries `{ "pack_id": <the manifest header's UUID>, "version": <the header's version> }`
 * (the MIT "World Packs" document; hosting providers' guides add that the UUID is the header's,
 * not a module's, and that the version must equal the header's).
 *
 * - An entry is added, or updated in place, by its UUID; no other entry is removed or changed,
 *   and its fields keep their order. A new entry's keys are sorted, and it goes at the list's end.
 * - The files keep their own layout: the indentation, the space around `:`, a list of numbers on
 *   one line with or without inner spaces, the line ends, a byte order mark and a final line end
 *   are read from each file and written back the same way. A list Bedrock wrote, read and
 *   written unchanged, comes out byte for byte.
 * - Before the first change, both files (or the note that one is missing) are copied into a
 *   backup folder the caller names (ADR 0145 D11's backup before a write into a save).
 * - A world Bedrock has open is refused when its database's lock says so (`db/LOCK`, held by a
 *   running game on Windows, as ADR 0146 D8 checks it); when the lock cannot tell, the lists are
 *   written and the answer says in words to close the world first.
 *
 * No other file of the world is read or written. Everything goes through the injected
 * {@link InstallFileSystem}; never throws.
 *
 * @packageDocumentation
 */

import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import { BEDROCK_DB_FOLDER } from './level';

/** The world's list of behaviour packs. */
export const BEDROCK_WORLD_BEHAVIOUR_PACKS = 'world_behavior_packs.json';
/** The world's list of resource packs. */
export const BEDROCK_WORLD_RESOURCE_PACKS = 'world_resource_packs.json';
/** The database's lock file a running Bedrock holds, inside `db/` (as ADR 0146 D8 reads it). */
export const BEDROCK_DB_LOCK_FILE = 'LOCK';
/** The note in a backup folder saying which of the two lists were missing before the write. */
export const BEDROCK_WORLD_PACKS_BACKUP_NOTE = 'msm-world-packs-backup.json';

/** One pack to put in a world's list. */
export interface BedrockWorldPackRef {
  /** The manifest header's UUID. */
  uuid: string;
  /** The manifest header's version. */
  version: readonly [number, number, number];
}

/** One entry of a world's pack list as read. */
export interface BedrockWorldPackEntry {
  packId: string | null;
  version: readonly number[] | null;
}

/** Whether Bedrock has the world open, as far as its lock tells. */
export type BedrockWorldOpenState = 'open' | 'closed' | 'unknown';

/** What the lock check asks of the machine. */
export interface BedrockWorldLock {
  /** The machine's platform, as `process.platform` names it. */
  platform: string;
  /**
   * Reads a whole file; resolves `null` when it does not exist. When the system refuses the read
   * because a running game holds the file, the rejection carries the system's `code` (`EBUSY`,
   * `EPERM`), as Node's errors do.
   */
  readFile(path: string): Promise<Uint8Array | null>;
}

const LOCKED_READ_CODES: ReadonlySet<string> = new Set(['EBUSY', 'EPERM']);

/**
 * Whether Bedrock has the world open. Windows: reading `db/LOCK` fails with `EBUSY` or `EPERM`
 * while the game holds it (verify at implementation); a read that works, or no lock file, is
 * `closed`. Elsewhere, and when the check itself fails, `unknown`.
 */
export async function bedrockWorldOpenState(
  lock: BedrockWorldLock,
  worldDir: string,
): Promise<BedrockWorldOpenState> {
  if (lock.platform !== 'win32') return 'unknown';
  try {
    await lock.readFile(joinInstallPath(worldDir, BEDROCK_DB_FOLDER, BEDROCK_DB_LOCK_FILE));
    return 'closed';
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    return typeof code === 'string' && LOCKED_READ_CODES.has(code) ? 'open' : 'unknown';
  }
}

/** How a file is laid out, read from its text so it is written back the same way. */
export interface BedrockJsonLayout {
  /** One level of indentation; `''` for a file on one line. */
  indent: string;
  /** What goes between a key and its value (`': '`, `' : '`, `':'`). */
  colon: string;
  /** Whether a list of numbers is written `[ 1, 0, 0 ]` rather than `[1, 0, 0]`. */
  padNumberLists: boolean;
  /** What goes between the numbers of a list (`', '`, `','`). */
  numberSeparator: string;
  /** `'\r\n'` or `'\n'`. */
  lineEnd: string;
  /** Whether the file ends with a line end. */
  finalLineEnd: boolean;
  /** Whether the file starts with a byte order mark. */
  byteOrderMark: boolean;
}

/** The layout of a new list: two spaces, `": "`, `[1, 0, 0]`, a final line end. */
export const DEFAULT_WORLD_PACKS_LAYOUT: BedrockJsonLayout = {
  indent: '  ',
  colon: ': ',
  padNumberLists: false,
  numberSeparator: ', ',
  lineEnd: '\n',
  finalLineEnd: true,
  byteOrderMark: false,
};

/** Reads a file's layout from its text; what the text does not show is the default's. */
export function readJsonLayout(text: string): BedrockJsonLayout {
  const byteOrderMark = text.charCodeAt(0) === 0xfeff;
  const body = byteOrderMark ? text.slice(1) : text;
  const lineEnd = body.includes('\r\n') ? '\r\n' : '\n';
  const lines = body.split(/\r?\n/);
  let indent = '';
  if (lines.length > 1) {
    indent = DEFAULT_WORLD_PACKS_LAYOUT.indent;
    let shortest: string | undefined;
    for (const line of lines) {
      const lead = /^[ \t]+(?=\S)/.exec(line)?.[0];
      if (lead !== undefined && (shortest === undefined || lead.length < shortest.length)) {
        shortest = lead;
      }
    }
    if (shortest !== undefined) indent = shortest;
  }
  const colonMatch = /"(\s*:\s*)/.exec(body);
  const listMatch = /\[(\s*)-?\d[\d.eE+-]*(\s*,\s*)-?\d/.exec(body);
  return {
    indent,
    colon: colonMatch?.[1] ?? (indent === '' ? ':' : DEFAULT_WORLD_PACKS_LAYOUT.colon),
    padNumberLists: listMatch === null ? false : listMatch[1] !== '',
    numberSeparator: listMatch?.[2] ?? (indent === '' ? ',' : ', '),
    lineEnd,
    finalLineEnd: /\r?\n$/.test(body),
    byteOrderMark,
  };
}

function isNumberList(value: unknown): value is number[] {
  return Array.isArray(value) && value.length > 0 && value.every((n) => typeof n === 'number');
}

/** Writes a JSON value in a layout (keys in the order they are in). */
export function writeJsonInLayout(value: unknown, layout: BedrockJsonLayout): string {
  const multiline = layout.indent !== '';
  const write = (item: unknown, depth: number): string => {
    if (isNumberList(item)) {
      const pad = layout.padNumberLists ? ' ' : '';
      return `[${pad}${item.map((n) => JSON.stringify(n)).join(layout.numberSeparator)}${pad}]`;
    }
    const inner = layout.indent.repeat(depth + 1);
    const outer = layout.indent.repeat(depth);
    const open = multiline ? layout.lineEnd + inner : '';
    const between = multiline ? `,${layout.lineEnd}${inner}` : ',';
    const close = multiline ? layout.lineEnd + outer : '';
    if (Array.isArray(item)) {
      if (item.length === 0) return '[]';
      return `[${open}${item.map((element) => write(element, depth + 1)).join(between)}${close}]`;
    }
    if (typeof item === 'object' && item !== null) {
      const entries = Object.entries(item);
      if (entries.length === 0) return '{}';
      const fields = entries.map(
        ([key, field]) => `${JSON.stringify(key)}${layout.colon}${write(field, depth + 1)}`,
      );
      return `{${open}${fields.join(between)}${close}}`;
    }
    return JSON.stringify(item) ?? 'null';
  };
  return `${layout.byteOrderMark ? '﻿' : ''}${write(value, 0)}${
    layout.finalLineEnd ? layout.lineEnd : ''
  }`;
}

/** A list's text read: its entries as they are, and its layout. */
interface ReadList {
  entries: unknown[];
  layout: BedrockJsonLayout;
  text: string | null;
}

class ListError extends Error {}

function readList(text: string | null, file: string): ReadList {
  if (text === null) return { entries: [], layout: DEFAULT_WORLD_PACKS_LAYOUT, text };
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  if (body.trim() === '') return { entries: [], layout: DEFAULT_WORLD_PACKS_LAYOUT, text };
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    throw new ListError(`This world's ${file} is not JSON MSM can read, so MSM left it alone.`);
  }
  if (!Array.isArray(value)) {
    throw new ListError(`This world's ${file} is not a list of packs, so MSM left it alone.`);
  }
  return { entries: value, layout: readJsonLayout(text), text };
}

function packIdOf(entry: unknown): string | null {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return null;
  const id = (entry as { pack_id?: unknown }).pack_id;
  return typeof id === 'string' ? id : null;
}

function sameVersion(a: unknown, b: readonly number[]): boolean {
  return isNumberList(a) && a.length === b.length && a.every((n, i) => n === b[i]);
}

/**
 * The list with `packs` in it: an entry of the same UUID (matched without case) gets the new
 * version and keeps its other fields in their order; a pack not in the list is added at its end
 * as `{ "pack_id", "version" }`. Nothing else changes.
 *
 * @returns The new entries and whether anything changed.
 */
export function withBedrockWorldPacks(
  entries: readonly unknown[],
  packs: readonly BedrockWorldPackRef[],
): { entries: unknown[]; changed: boolean } {
  const out = [...entries];
  let changed = false;
  for (const pack of packs) {
    let found = false;
    for (const [index, entry] of out.entries()) {
      const id = packIdOf(entry);
      if (id === null || id.toLowerCase() !== pack.uuid.toLowerCase()) continue;
      found = true;
      const current = (entry as { version?: unknown }).version;
      if (sameVersion(current, pack.version)) continue;
      out[index] = { ...(entry as object), version: [...pack.version] };
      changed = true;
    }
    if (!found) {
      out.push({ pack_id: pack.uuid, version: [...pack.version] });
      changed = true;
    }
  }
  return { entries: out, changed };
}

/** Reads a world's two lists; a missing list reads as empty. */
export async function readBedrockWorldPacks(
  fs: InstallFileSystem,
  worldDir: string,
): Promise<
  | { ok: true; behaviour: BedrockWorldPackEntry[]; resources: BedrockWorldPackEntry[] }
  | { ok: false; message: string }
> {
  try {
    const shape = (list: ReadList): BedrockWorldPackEntry[] =>
      list.entries.map((entry) => {
        const version = (entry as { version?: unknown } | null)?.version;
        return { packId: packIdOf(entry), version: isNumberList(version) ? version : null };
      });
    const behaviour = readList(
      await textAt(fs, joinInstallPath(worldDir, BEDROCK_WORLD_BEHAVIOUR_PACKS)),
      BEDROCK_WORLD_BEHAVIOUR_PACKS,
    );
    const resources = readList(
      await textAt(fs, joinInstallPath(worldDir, BEDROCK_WORLD_RESOURCE_PACKS)),
      BEDROCK_WORLD_RESOURCE_PACKS,
    );
    return { ok: true, behaviour: shape(behaviour), resources: shape(resources) };
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
}

async function textAt(fs: InstallFileSystem, path: string): Promise<string | null> {
  if (!(await fs.exists(path))) return null;
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(await fs.readFile(path));
}

function messageOf(error: unknown): string {
  if (error instanceof ListError) return error.message;
  const detail = error instanceof Error ? error.message : String(error);
  return `This world's pack lists could not be read or written: ${detail}`;
}

/** What {@link writeBedrockWorldPacks} is asked to do. */
export interface WriteBedrockWorldPacksOptions {
  /** The world folder (the one that holds `level.dat`). */
  worldDir: string;
  /** The behaviour pack to switch on, when the add-on has one. */
  behaviour?: BedrockWorldPackRef;
  /** The resource pack to switch on, when the add-on has one. */
  resources?: BedrockWorldPackRef;
  /** Where the two lists are copied before the first change; made when missing. */
  backupDir: string;
  /** How the lock is read; see {@link bedrockWorldOpenState}. */
  lock: BedrockWorldLock;
}

/** What {@link writeBedrockWorldPacks} answers. It never throws. */
export type WriteBedrockWorldPacksResult =
  | {
      ok: true;
      /** The lists written (their file names); none when both already held the packs. */
      written: readonly string[];
      /** Whether the backup was made (only when something was written). */
      backedUp: boolean;
      /** A sentence to show when the lock could not tell whether the world is open. */
      notice?: string;
    }
  | { ok: false; code: 'open' | 'bad-list' | 'write-failed'; message: string };

/** The sentence when Bedrock has the world open. */
export const BEDROCK_WORLD_OPEN_SENTENCE =
  'Bedrock has this world open. Leave the world in Bedrock, then try again.';
/** The sentence when the lock cannot tell. */
export const BEDROCK_WORLD_MAYBE_OPEN_SENTENCE =
  'MSM could not tell whether Bedrock has this world open. If it does, leave the world and open it again so Bedrock reads the new lists.';

/**
 * Switches an add-on's packs on in a closed world: adds or updates their entries in
 * `world_behavior_packs.json` and `world_resource_packs.json`, after copying both files into
 * `backupDir`. Both lists are read and checked before anything is written; a list that is not
 * a JSON list is refused and nothing is written.
 */
export async function writeBedrockWorldPacks(
  fs: InstallFileSystem,
  options: WriteBedrockWorldPacksOptions,
): Promise<WriteBedrockWorldPacksResult> {
  const state = await bedrockWorldOpenState(options.lock, options.worldDir);
  if (state === 'open') return { ok: false, code: 'open', message: BEDROCK_WORLD_OPEN_SENTENCE };
  const plans: { file: string; text: string | null; next: string | null }[] = [];
  try {
    for (const [file, pack] of [
      [BEDROCK_WORLD_BEHAVIOUR_PACKS, options.behaviour],
      [BEDROCK_WORLD_RESOURCE_PACKS, options.resources],
    ] as const) {
      const text = await textAt(fs, joinInstallPath(options.worldDir, file));
      const list = readList(text, file);
      if (pack === undefined) {
        plans.push({ file, text, next: null });
        continue;
      }
      const { entries, changed } = withBedrockWorldPacks(list.entries, [pack]);
      plans.push({ file, text, next: changed ? writeJsonInLayout(entries, list.layout) : null });
    }
  } catch (error) {
    return { ok: false, code: 'bad-list', message: messageOf(error) };
  }
  const changes = plans.filter((plan) => plan.next !== null);
  const notice = state === 'unknown' ? { notice: BEDROCK_WORLD_MAYBE_OPEN_SENTENCE } : {};
  if (changes.length === 0) return { ok: true, written: [], backedUp: false, ...notice };
  const encoder = new TextEncoder();
  try {
    await fs.mkdirp(options.backupDir);
    const missing: string[] = [];
    for (const plan of plans) {
      if (plan.text === null) missing.push(plan.file);
      else {
        await fs.writeFile(
          joinInstallPath(options.backupDir, plan.file),
          await fs.readFile(joinInstallPath(options.worldDir, plan.file)),
        );
      }
    }
    await fs.writeFile(
      joinInstallPath(options.backupDir, BEDROCK_WORLD_PACKS_BACKUP_NOTE),
      encoder.encode(`${JSON.stringify({ generator: 'MCSuperMods', missing }, null, 2)}\n`),
    );
    for (const plan of changes) {
      await fs.writeFile(
        joinInstallPath(options.worldDir, plan.file),
        encoder.encode(plan.next as string),
      );
    }
  } catch (error) {
    return { ok: false, code: 'write-failed', message: messageOf(error) };
  }
  return { ok: true, written: changes.map((plan) => plan.file), backedUp: true, ...notice };
}
