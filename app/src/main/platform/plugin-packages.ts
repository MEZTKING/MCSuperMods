/**
 * Plugin packages (ADR 0137 D8, D9; B843): a `.msmplugin` is a zip with `msm-plugin.json` at its
 * root. Main reads it here without running anything: the zip's own directory is parsed by hand
 * (no symbolic links, no paths that leave the folder, no names Windows cannot hold, at most
 * {@link PLUGIN_PACKAGE_FILES_MAX} files, {@link PLUGIN_PACKAGE_MAX_BYTES} packed and
 * {@link PLUGIN_PACKAGE_UNPACKED_MAX_BYTES} unpacked, deflate output bounded by the size the
 * directory states, every CRC checked), the manifest is checked with main's schema, and the
 * files it names must be in the package.
 *
 * Also the catalogue index's signature (S8): `index.json.sig` is the base64 of the raw 64-byte
 * Ed25519 signature over the exact bytes of `index.json`, checked with Node's `crypto` against
 * the 32 bytes of the public key that ship in the app.
 *
 * @packageDocumentation
 */

import { createHash, createPublicKey, verify } from 'node:crypto';
import { crc32, inflateRawSync } from 'node:zlib';
import {
  PLUGIN_PACKAGE_FILES_MAX,
  PLUGIN_PACKAGE_MAX_BYTES,
  PLUGIN_PACKAGE_UNPACKED_MAX_BYTES,
  PluginProblemCodes,
} from '../../shared/ipc-channels';
import { pluginManifestSchema } from '../../shared/ipc-contract';
import type { PluginManifest } from '../../shared/platform';

/** The manifest's file name, at the package's root. */
export const PACKAGE_MANIFEST_FILE = 'msm-plugin.json';

/** The largest manifest a package may hold, in bytes (as a folder's). */
const PACKAGE_MANIFEST_MAX_BYTES = 64 * 1024;

/** The longest path inside a package, in characters. */
export const PACKAGE_PATH_MAX = 512;

/** A package main refuses, with a plain sentence. */
export class PluginPackageError extends Error {
  readonly code = PluginProblemCodes.packageInvalid;

  /** @param message - What is wrong, in a sentence. */
  constructor(message: string) {
    super(message);
    this.name = 'PluginPackageError';
  }
}

/** A package read and checked; nothing of it has run. */
export interface PluginPackage {
  /** The checked manifest. */
  manifest: PluginManifest;
  /** Every file by its `/`-separated path, in the zip's order. */
  files: Map<string, Uint8Array>;
  /** The SHA-256 (hex) of the package's bytes. */
  sha256: string;
  /** Its size, packed. */
  packedBytes: number;
  /** Every file's size together. */
  unpackedBytes: number;
}

/** The SHA-256 of some bytes, as 64 lower-case hex characters. */
export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\..*)?$/i;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses.
const BAD_CHARACTERS = /[\u0000-\u001f\u007f<>:"|?*\\]/;

/**
 * Whether a zip entry's name is a path main may write inside a plugin folder: relative, `/`
 * separated, no `.` or `..` or empty segment, no character or name Windows refuses, no segment
 * ending in a dot or a space. A trailing `/` marks a folder.
 */
export function isSafePackagePath(name: string): boolean {
  if (name.length === 0 || name.length > PACKAGE_PATH_MAX) return false;
  const path = name.endsWith('/') ? name.slice(0, -1) : name;
  if (path.length === 0 || path.startsWith('/') || BAD_CHARACTERS.test(path)) return false;
  return path
    .split('/')
    .every(
      (segment) =>
        segment.length > 0 &&
        segment !== '.' &&
        segment !== '..' &&
        !segment.endsWith('.') &&
        !segment.endsWith(' ') &&
        !WINDOWS_RESERVED.test(segment),
    );
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const EOCD_MIN = 22;
const UNIX_HOST = 3;
const S_IFMT = 0o170000;
const S_IFREG = 0o100000;
const S_IFDIR = 0o040000;

const utf8 = new TextDecoder('utf-8', { fatal: true });

/** Finds the end-of-central-directory record (the last one, within the comment's reach). */
function findEndRecord(view: DataView): number {
  const last = view.byteLength - EOCD_MIN;
  const first = Math.max(0, last - 0xffff);
  for (let offset = last; offset >= first; offset -= 1) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) return offset;
  }
  throw new PluginPackageError('The file is not a plugin package (it is not a zip).');
}

interface CentralEntry {
  name: string;
  method: number;
  crc: number;
  compressedSize: number;
  size: number;
  localOffset: number;
  folder: boolean;
}

/** Reads the zip's central directory and checks every entry's name and kind. */
function readCentralDirectory(bytes: Uint8Array): CentralEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < EOCD_MIN) throw new PluginPackageError('The package is empty.');
  const end = findEndRecord(view);
  const disk = view.getUint16(end + 4, true);
  const cdDisk = view.getUint16(end + 6, true);
  const onDisk = view.getUint16(end + 8, true);
  const total = view.getUint16(end + 10, true);
  const cdSize = view.getUint32(end + 12, true);
  const cdOffset = view.getUint32(end + 16, true);
  if (disk !== 0 || cdDisk !== 0 || onDisk !== total) {
    throw new PluginPackageError('The package is split over several files.');
  }
  if (total === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new PluginPackageError('The package uses the large zip format, which is not allowed.');
  }
  if (total > PLUGIN_PACKAGE_FILES_MAX) {
    throw new PluginPackageError(
      `The package holds ${total} files and folders; the most is ${PLUGIN_PACKAGE_FILES_MAX}.`,
    );
  }
  if (cdOffset + cdSize > end) throw new PluginPackageError('The package is damaged.');
  const entries: CentralEntry[] = [];
  let offset = cdOffset;
  for (let index = 0; index < total; index += 1) {
    if (offset + 46 > end || view.getUint32(offset, true) !== CENTRAL_SIGNATURE) {
      throw new PluginPackageError('The package is damaged.');
    }
    const madeBy = view.getUint16(offset + 4, true);
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const crc = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const external = view.getUint32(offset + 38, true);
    const localOffset = view.getUint32(offset + 42, true);
    const next = offset + 46 + nameLength + extraLength + commentLength;
    if (next > end) throw new PluginPackageError('The package is damaged.');
    let name: string;
    try {
      name = utf8.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    } catch {
      throw new PluginPackageError('A file name in the package is not readable text.');
    }
    if ((flags & 0x1) !== 0) {
      throw new PluginPackageError(`${name} is locked with a password, which is not allowed.`);
    }
    if (!isSafePackagePath(name)) {
      throw new PluginPackageError(
        `The package holds ${JSON.stringify(name.slice(0, 80))}, a path that would leave the plugin's folder or that Windows cannot hold.`,
      );
    }
    const mode = (external >>> 16) & S_IFMT;
    const folder = name.endsWith('/');
    if (madeBy >>> 8 === UNIX_HOST && mode !== 0) {
      if (mode !== S_IFREG && mode !== S_IFDIR) {
        throw new PluginPackageError(
          `${name} is a link or a special file; a package may hold only files and folders.`,
        );
      }
      if ((mode === S_IFDIR) !== folder) {
        throw new PluginPackageError(`${name} is not what its name says (a file or a folder).`);
      }
    }
    if (!folder && method !== 0 && method !== 8) {
      throw new PluginPackageError(`${name} is packed in a way MCSuperMods cannot read.`);
    }
    entries.push({ name, method, crc, compressedSize, size, localOffset, folder });
    offset = next;
  }
  return entries;
}

/**
 * Reads and checks a package. Nothing is written and nothing runs.
 *
 * @param bytes - The `.msmplugin` file.
 * @throws {@link PluginPackageError} with a plain sentence for anything refused.
 */
export function readPluginPackage(bytes: Uint8Array): PluginPackage {
  if (bytes.byteLength > PLUGIN_PACKAGE_MAX_BYTES) {
    throw new PluginPackageError(
      `The package is ${bytes.byteLength} bytes; the most is ${PLUGIN_PACKAGE_MAX_BYTES}.`,
    );
  }
  const entries = readCentralDirectory(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const declared = entries.reduce((sum, entry) => sum + (entry.folder ? 0 : entry.size), 0);
  if (declared > PLUGIN_PACKAGE_UNPACKED_MAX_BYTES) {
    throw new PluginPackageError(
      `The package unpacks to ${declared} bytes; the most is ${PLUGIN_PACKAGE_UNPACKED_MAX_BYTES}.`,
    );
  }
  // Paths compared as Windows and macOS compare them: a file and a folder of the same name, or
  // two names that differ only in case, would land on one another.
  const seen = new Map<string, 'file' | 'folder'>();
  const claim = (path: string, kind: 'file' | 'folder'): void => {
    const key = path.toLowerCase();
    const before = seen.get(key);
    if (before !== undefined && (before === 'file' || kind === 'file')) {
      throw new PluginPackageError(`The package holds ${path} twice.`);
    }
    seen.set(key, kind);
  };
  const files = new Map<string, Uint8Array>();
  let unpacked = 0;
  for (const entry of entries) {
    const path = entry.folder ? entry.name.slice(0, -1) : entry.name;
    const segments = path.split('/');
    for (let depth = 1; depth < segments.length; depth += 1) {
      claim(segments.slice(0, depth).join('/'), 'folder');
    }
    claim(path, entry.folder ? 'folder' : 'file');
    if (entry.folder) continue;
    const local = entry.localOffset;
    if (local + 30 > bytes.byteLength || view.getUint32(local, true) !== LOCAL_SIGNATURE) {
      throw new PluginPackageError('The package is damaged.');
    }
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const stop = start + entry.compressedSize;
    if (stop > bytes.byteLength) throw new PluginPackageError('The package is damaged.');
    const packed = bytes.subarray(start, stop);
    let data: Uint8Array;
    if (entry.method === 0) {
      if (entry.compressedSize !== entry.size) {
        throw new PluginPackageError('The package is damaged.');
      }
      data = packed;
    } else {
      try {
        // The output may not grow past the size the directory states: a zip bomb stops here.
        data = inflateRawSync(packed, { maxOutputLength: Math.max(1, entry.size) });
      } catch {
        throw new PluginPackageError(`${entry.name} is damaged or larger than it says.`);
      }
      if (data.byteLength !== entry.size) {
        throw new PluginPackageError(`${entry.name} is damaged or larger than it says.`);
      }
    }
    if (crc32(data) >>> 0 !== entry.crc) {
      throw new PluginPackageError(`${entry.name} is damaged (its check sum is wrong).`);
    }
    unpacked += data.byteLength;
    files.set(entry.name, new Uint8Array(data));
  }

  const manifestBytes = files.get(PACKAGE_MANIFEST_FILE);
  if (manifestBytes === undefined) {
    throw new PluginPackageError(`The package has no ${PACKAGE_MANIFEST_FILE} at its top level.`);
  }
  if (manifestBytes.byteLength > PACKAGE_MANIFEST_MAX_BYTES) {
    throw new PluginPackageError(`${PACKAGE_MANIFEST_FILE} is larger than 64 KB.`);
  }
  let json: unknown;
  try {
    json = JSON.parse(utf8.decode(manifestBytes));
  } catch {
    throw new PluginPackageError(`${PACKAGE_MANIFEST_FILE} is not valid JSON.`);
  }
  const parsed = pluginManifestSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue === undefined || issue.path.length === 0 ? '' : ` /${issue.path.join('/')}`;
    throw new PluginPackageError(
      `${PACKAGE_MANIFEST_FILE}${where}: ${issue?.message ?? 'not a plugin manifest'}`,
    );
  }
  const manifest: PluginManifest = parsed.data;
  if (manifest.id.endsWith('.') || manifest.id.endsWith('-')) {
    throw new PluginPackageError('The plugin id must not end with "." or "-".');
  }
  for (const needed of manifestFiles(manifest)) {
    if (!files.has(needed)) {
      throw new PluginPackageError(
        `${PACKAGE_MANIFEST_FILE} names ${needed}, which the package lacks.`,
      );
    }
  }
  return {
    manifest,
    files,
    sha256: sha256Hex(bytes),
    packedBytes: bytes.byteLength,
    unpackedBytes: unpacked,
  };
}

/** Every file a manifest names: `main`, its schemas, and for version 2 its data and locales. */
export function manifestFiles(manifest: PluginManifest): string[] {
  const out = [manifest.main, ...manifest.schemas];
  if (manifest.manifestVersion === 2) {
    if (manifest.data !== undefined) out.push(manifest.data);
    out.push(...(manifest.locales ?? []));
  }
  return out;
}

/** The size of a raw Ed25519 public key and of a signature, in bytes. */
const ED25519_KEY_BYTES = 32;
const ED25519_SIGNATURE_BYTES = 64;

/**
 * Whether `index.json.sig` is a good signature of `index.json` by the catalogue's key (ADR 0137
 * D8, S8). The signature file is the base64 of the raw 64-byte Ed25519 signature (made by
 * `openssl pkeyutl -sign -rawin`), whitespace around it allowed.
 *
 * @param index - The exact bytes of `index.json`.
 * @param signatureFile - The text of `index.json.sig`.
 * @param publicKey - The catalogue's 32-byte Ed25519 public key.
 */
export function verifyIndexSignature(
  index: Uint8Array,
  signatureFile: string,
  publicKey: Uint8Array,
): boolean {
  if (publicKey.byteLength !== ED25519_KEY_BYTES) return false;
  const text = signatureFile.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return false;
  const signature = Buffer.from(text, 'base64');
  if (signature.byteLength !== ED25519_SIGNATURE_BYTES) return false;
  try {
    const key = createPublicKey({
      key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(publicKey).toString('base64url') },
      format: 'jwk',
    });
    return verify(null, index, key, signature);
  } catch {
    return false;
  }
}
