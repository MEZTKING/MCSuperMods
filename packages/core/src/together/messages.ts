/**
 * The messages of working together, protocol 1 (ADR 0162 D3, D4, D5 and D6 as found). JSON
 * over the data channel; a file's bytes travel as binary chunks ({@link encodeChunk}). Every
 * message received is checked by `validate.ts` before anything reads it.
 *
 * A message never carries anything about a person's computer (ADR 0162 D8 as found): no
 * computer or account name, no local path or address, no launcher, settings, keys or tokens.
 * A person is a short id the host gives, a shown name and a colour.
 *
 * @packageDocumentation
 */

import type { AddressedOperation, ElementKey } from './address';
import { TOGETHER_LIMITS } from './limits';

/** A person in a session: `host` for the host, an id the host gives each guest. */
export type PersonId = string;

/** A plugin a copy has, with its version. */
export interface PluginVersion {
  /** The plugin's id. */
  id: string;
  /** Its version. */
  version: string;
}

/** Each side's first message (ADR 0162 D4, D-k): what the other must match. */
export interface HelloMessage {
  type: 'hello';
  /** The protocol version, {@link TOGETHER_PROTOCOL_VERSION}. */
  protocol: number;
  /** The MCSuperMods version. */
  app: string;
  /** The name the person chose to be shown. */
  name: string;
  /** The target ids the copy knows. */
  targets: string[];
  /** The plugins the copy has (the host: the ones the mod uses). */
  plugins: PluginVersion[];
}

/** One file of the mod's own (ADR 0153's `inPoint`), by its bytes' SHA-256. */
export interface FileEntry {
  /** The project-relative path. */
  path: string;
  /** The SHA-256 of its bytes, lower-case hex. */
  sha256: string;
  /** Its size in bytes. */
  size: number;
}

/** The host's list of the mod's files at a version, sent after **Let them in**. */
export interface FilesMessage {
  type: 'files';
  /** The host's version the files are at. */
  version: number;
  /** The id the host gives the guest. */
  you: PersonId;
  /** Whether the guest may change things or only look. */
  can: 'change' | 'look';
  /** Every file of the mod's own, sorted by path. */
  files: FileEntry[];
}

/** Bytes asked for by SHA-256; each comes back as chunks. */
export interface BytesRequestMessage {
  type: 'bytes-request';
  /** The SHA-256s asked for. */
  sha256: string[];
}

/** Bytes asked for that the sender no longer holds. */
export interface BytesGoneMessage {
  type: 'bytes-gone';
  /** The SHA-256 not found. */
  sha256: string;
}

/** A file's bytes written with a change: the bytes follow by their SHA-256 (D-n). */
export interface AssetWrite {
  /** The project-relative path, `assets/<ns>/<path>`. */
  path: string;
  /** The SHA-256 of the new bytes. */
  sha256: string;
  /** Their size. */
  size: number;
}

/** What a change carries, from whoever made it. */
export interface ChangeBody {
  /** The change's id, given by the person who made it, unique for them. */
  id: string;
  /** The person who made it. */
  author: PersonId;
  /** The undo label, in words. */
  label: string;
  /** The addressed operations; empty for a byte write with no command (D-n). */
  ops: AddressedOperation[];
  /** The files written with it. */
  assets: AssetWrite[];
  /** Set on a big change (D-l), which the host runs only after its **Allow**. */
  big?: true;
}

/** A change sent to the host, made on the host's version `base`. */
export interface ChangeMessage extends ChangeBody {
  type: 'change';
  /** The host's version the change was made on. */
  base: number;
}

/** The host's answer to the change's sender: kept, as number `number`. */
export interface AcceptMessage {
  type: 'accept';
  /** The change's id. */
  change: string;
  /** The host's version after it. */
  number: number;
}

/** Why the host did not keep a change. */
export type RefuseReason =
  /** Someone else changed the same thing since the change's version (D5). */
  | 'clash'
  /** The guest may only look. */
  | 'look-only'
  /** A big change without the host's **Allow** (D-l). */
  | 'needs-allow'
  /** Made on a version older than the host's clash log keeps. */
  | 'too-old'
  /** Malformed, too big, or outside what a guest may change (D-i). */
  | 'invalid'
  /** It does not fit the host's copy. */
  | 'does-not-fit';

/** The host's answer to the change's sender: not kept. */
export interface RefuseMessage {
  type: 'refuse';
  /** The change's id. */
  change: string;
  /** Why. */
  reason: RefuseReason;
  /** For a clash: who changed the same thing first. */
  by?: PersonId;
}

/** A kept change, sent by the host to everyone but its sender, in the host's order. */
export interface OrderedMessage extends ChangeBody {
  type: 'ordered';
  /** The host's version after it. */
  number: number;
}

/** What a person has open (ADR 0162 D4): an element, a section and a field. */
export interface PresenceMessage {
  type: 'presence';
  /** The person. */
  who: PersonId;
  /** Their shown name. */
  name: string;
  /** Their colour, `#rrggbb`. */
  colour: string;
  /** The element open, if any. */
  element?: ElementKey;
  /** The Studio's section open, if any. */
  section?: string;
  /** The path of the field being edited inside the element, if any. */
  field?: string[];
}

/** A long text inside an element (ADR 0162 D5): the element and the path to the text. */
export interface HoldTarget {
  /** The element. */
  element: ElementKey;
  /** The path to the text inside it, for example `['data', 'lines']`. */
  path: string[];
}

/** A person starts or goes on writing a long text. */
export interface HoldMessage extends HoldTarget {
  type: 'hold';
  /** The person. */
  who: PersonId;
}

/** A person lets a long text go. */
export interface ReleaseMessage extends HoldTarget {
  type: 'release';
  /** The person. */
  who: PersonId;
}

/** A guest asks to make one big change (D-l). */
export interface BigRequestMessage {
  type: 'big-request';
  /** The id the change will carry. */
  change: string;
  /** What it is, in words. */
  label: string;
}

/** The host allows one big change. */
export interface AllowMessage {
  type: 'allow';
  /** The change's id. */
  change: string;
}

/** A guest's Save: a request to the host (D-m). */
export interface SaveRequestMessage {
  type: 'save-request';
}

/** The host saved: "Saved on Ann's computer at 14:02". */
export interface SavedMessage {
  type: 'saved';
  /** When, in milliseconds since 1970. */
  at: number;
}

/** What a guest may do, set by the host per guest. */
export interface RoleMessage {
  type: 'role';
  /** The guest. */
  who: PersonId;
  /** **Can change things** or **Can only look**. */
  can: 'change' | 'look';
}

/** A guest leaves. */
export interface LeaveMessage {
  type: 'leave';
}

/** The host sends a guest out: by its choice, or for a malformed change (D-i). */
export interface SendOutMessage {
  type: 'send-out';
  /** Why. */
  reason: 'host' | 'invalid';
}

/** The host stops sharing. */
export interface StopMessage {
  type: 'stop';
}

/** The words' commitment, step 1 (D-j as found): the host's hash of its random value. */
export interface CommitMessage {
  type: 'commit';
  /** The SHA-256 of the host's value, lower-case hex. */
  hash: string;
}

/** Step 2: the guest's random value. */
export interface ValueMessage {
  type: 'value';
  /** 32 bytes, lower-case hex. */
  value: string;
}

/** Step 3: the host reveals its value. */
export interface RevealMessage {
  type: 'reveal';
  /** 32 bytes, lower-case hex. */
  value: string;
}

/** Every message of protocol 1. */
export type TogetherMessage =
  | HelloMessage
  | FilesMessage
  | BytesRequestMessage
  | BytesGoneMessage
  | ChangeMessage
  | AcceptMessage
  | RefuseMessage
  | OrderedMessage
  | PresenceMessage
  | HoldMessage
  | ReleaseMessage
  | BigRequestMessage
  | AllowMessage
  | SaveRequestMessage
  | SavedMessage
  | RoleMessage
  | LeaveMessage
  | SendOutMessage
  | StopMessage
  | CommitMessage
  | ValueMessage
  | RevealMessage;

/** A message's `type`. */
export type TogetherMessageType = TogetherMessage['type'];

/** What a guest's hello is missing against the host's, for the words of D4. */
export type HelloMismatch =
  /** A different MCSuperMods version: "Ann has MCSuperMods 1.5.40; you have 1.5.38." */
  | { reason: 'app'; host: string; guest: string }
  /** A different protocol version. */
  | { reason: 'protocol'; host: number; guest: number }
  /** Targets the guest's copy lacks. */
  | { reason: 'targets'; missing: string[] }
  /** Plugins both have at different versions. */
  | { reason: 'plugin-version'; plugins: { id: string; host: string; guest: string }[] };

/** How a guest's hello compares with the host's (ADR 0162 D-k). */
export type HelloComparison =
  /** The guest may join; it lacks these plugins, whose things are read-only for it (D7). */
  | { ok: true; missingPlugins: string[] }
  /** The join stops, with these words. */
  | ({ ok: false } & HelloMismatch);

/**
 * Compares the host's hello with a guest's (D-k): the same MCSuperMods version, the same
 * protocol, every target of the host's, and every plugin both have at the same version; a
 * plugin the guest lacks makes that plugin's things read-only for it instead of stopping.
 *
 * @param host - The host's hello.
 * @param guest - The guest's hello.
 */
export function compareHello(host: HelloMessage, guest: HelloMessage): HelloComparison {
  if (host.protocol !== guest.protocol) {
    return { ok: false, reason: 'protocol', host: host.protocol, guest: guest.protocol };
  }
  if (host.app !== guest.app) return { ok: false, reason: 'app', host: host.app, guest: guest.app };
  const missingTargets = host.targets.filter((target) => !guest.targets.includes(target));
  if (missingTargets.length > 0) return { ok: false, reason: 'targets', missing: missingTargets };
  const guestPlugins = new Map(guest.plugins.map((plugin) => [plugin.id, plugin.version]));
  const missingPlugins: string[] = [];
  const differing: { id: string; host: string; guest: string }[] = [];
  for (const plugin of host.plugins) {
    const version = guestPlugins.get(plugin.id);
    if (version === undefined) missingPlugins.push(plugin.id);
    else if (version !== plugin.version) {
      differing.push({ id: plugin.id, host: plugin.version, guest: version });
    }
  }
  if (differing.length > 0) return { ok: false, reason: 'plugin-version', plugins: differing };
  return { ok: true, missingPlugins };
}

/** One binary chunk of a file's bytes. */
export interface Chunk {
  /** The SHA-256 of the whole file, lower-case hex. */
  sha256: string;
  /** Where these bytes start in the file. */
  offset: number;
  /** The whole file's size. */
  size: number;
  /** The bytes, at most {@link TOGETHER_LIMITS.chunkBytes}. */
  bytes: Uint8Array;
}

/** A chunk's header: a mark byte, 32 bytes of SHA-256, the offset and the size (4 bytes each). */
export const CHUNK_HEADER_BYTES = 41;

/** The first byte of a chunk, so a binary frame is never taken for anything else. */
const CHUNK_MARK = 0x43;

/** Thrown for a binary chunk that is not one. */
export class ChunkError extends Error {
  constructor(reason: string) {
    super(`Not a chunk of a file: ${reason}.`);
    this.name = 'ChunkError';
  }
}

const HEX = /^[0-9a-f]{64}$/;

/**
 * A chunk as bytes: {@link CHUNK_HEADER_BYTES} of header, then the bytes.
 *
 * @throws {@link ChunkError} When the chunk breaks the limits.
 */
export function encodeChunk(chunk: Chunk): Uint8Array {
  checkChunk(chunk.sha256, chunk.offset, chunk.size, chunk.bytes.length);
  const out = new Uint8Array(CHUNK_HEADER_BYTES + chunk.bytes.length);
  const view = new DataView(out.buffer);
  out[0] = CHUNK_MARK;
  for (let index = 0; index < 32; index++) {
    out[1 + index] = Number.parseInt(chunk.sha256.slice(index * 2, index * 2 + 2), 16);
  }
  view.setUint32(33, chunk.offset);
  view.setUint32(37, chunk.size);
  out.set(chunk.bytes, CHUNK_HEADER_BYTES);
  return out;
}

/**
 * The chunk in a binary frame. The bytes are a view into `frame`.
 *
 * @throws {@link ChunkError} When the frame is not a chunk within the limits.
 */
export function decodeChunk(frame: Uint8Array): Chunk {
  if (frame.length < CHUNK_HEADER_BYTES || frame[0] !== CHUNK_MARK) {
    throw new ChunkError('no chunk header');
  }
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
  let sha256 = '';
  for (let index = 0; index < 32; index++) {
    sha256 += (frame[1 + index] as number).toString(16).padStart(2, '0');
  }
  const offset = view.getUint32(33);
  const size = view.getUint32(37);
  const bytes = frame.subarray(CHUNK_HEADER_BYTES);
  checkChunk(sha256, offset, size, bytes.length);
  return { sha256, offset, size, bytes };
}

function checkChunk(sha256: string, offset: number, size: number, length: number): void {
  if (!HEX.test(sha256)) throw new ChunkError('the SHA-256 is not 64 lower-case hex characters');
  if (!Number.isInteger(size) || size < 0 || size > TOGETHER_LIMITS.fileBytes) {
    throw new ChunkError(`the size must be a whole number up to ${TOGETHER_LIMITS.fileBytes}`);
  }
  if (length > TOGETHER_LIMITS.chunkBytes) {
    throw new ChunkError(`a chunk holds at most ${TOGETHER_LIMITS.chunkBytes} bytes`);
  }
  if (!Number.isInteger(offset) || offset < 0 || offset + length > size) {
    throw new ChunkError('the bytes run past the file');
  }
  if (length === 0 && size !== 0) throw new ChunkError('an empty chunk of a file with bytes');
}

/** The chunks a file's bytes travel in, in order (one empty chunk for an empty file). */
export function chunksOf(sha256: string, bytes: Uint8Array): Chunk[] {
  const chunks: Chunk[] = [];
  const step = TOGETHER_LIMITS.chunkBytes;
  for (let offset = 0; offset < bytes.length || offset === 0; offset += step) {
    chunks.push({
      sha256,
      offset,
      size: bytes.length,
      bytes: bytes.subarray(offset, Math.min(bytes.length, offset + step)),
    });
    if (bytes.length === 0) break;
  }
  return chunks;
}
