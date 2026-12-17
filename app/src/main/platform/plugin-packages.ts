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
 * And since B858 the download of a package, the catalogue's index or a picture
 * ({@link downloadHttps}): `https:` only, every resolved address checked before connecting as the
 * plugins' broker does, a size cap, a deadline, at most five redirects, no cookies, nothing sent
 * but the request.
 *
 * @packageDocumentation
 */

import { createHash, createPublicKey, verify } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { crc32, inflateRawSync } from 'node:zlib';
import {
  PLUGIN_PACKAGE_FILES_MAX,
  PLUGIN_PACKAGE_MAX_BYTES,
  PLUGIN_PACKAGE_UNPACKED_MAX_BYTES,
  PluginProblemCodes,
} from '../../shared/ipc-channels';
import { pluginManifestSchema } from '../../shared/ipc-contract';
import type { PluginManifest } from '../../shared/platform';
import { isNonPublicAddress, type Resolver } from './plugin-broker';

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

// --- Downloads (B858) ------------------------------------------------------------------------

/** Redirects a download follows. */
export const DOWNLOAD_MAX_REDIRECTS = 5;

/** How a download went wrong, for the plain sentence the caller shows. */
export type DownloadFailure =
  /** The computer is offline, or the host cannot be reached. */
  | 'unreachable'
  /** The address is not allowed (not `https:`, an address literal, a host not on the list). */
  | 'refused'
  /** The server answered with something other than 200. */
  | 'not-found'
  | 'too-large'
  | 'timeout';

/** The outcome of {@link downloadHttps}. */
export type DownloadResult =
  | { ok: true; bytes: Uint8Array; url: string }
  | {
      ok: false;
      failure: DownloadFailure;
      message: string;
      /** The server's answer for `not-found` (429: it asks the app to wait; B1456, D-m). */
      status?: number;
    };

/**
 * Whether a failed download means "offline for now": the host could not be reached, did not
 * answer in time, or asked the app to wait (429, ADR 0161 D1 as found).
 */
export function isOfflineFailure(result: DownloadResult): boolean {
  return (
    !result.ok &&
    (result.failure === 'unreachable' || result.failure === 'timeout' || result.status === 429)
  );
}

/** Options of {@link downloadHttps}. */
export interface DownloadOptions {
  /** The most bytes the answer may have. */
  maxBytes: number;
  /** The deadline of the whole download, redirects included. */
  timeoutMs: number;
  /** The hosts the address and every redirect must be on; `null`: any public host. */
  hosts: readonly string[] | null;
  /** The user agent. */
  userAgent: string;
  /** Name resolution (tests give their own). */
  resolve?: Resolver;
  /** Which resolved addresses are refused (tests let loopback stand for a public address). */
  isForbiddenAddress?: (address: string, hostname: string) => boolean;
  /** Extra certificate authorities (tests only). */
  ca?: string | Buffer;
}

/** Network errors that mean "offline, or the host cannot be reached". */
const UNREACHABLE = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNREFUSED',
  'ECONNRESET',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ETIMEDOUT',
  'ENETDOWN',
]);

/** A refusal raised in the lookup hook. */
class DownloadRefused extends Error {}

/** Why an address may not be downloaded from, or `null` when it may. */
export function downloadUrlProblem(text: string, hosts: readonly string[] | null): string | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return 'This is not a web address.';
  }
  if (url.protocol !== 'https:') return 'Only https: addresses can be used.';
  if (url.username !== '' || url.password !== '') {
    return 'The address may not carry a name or password.';
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) !== 0) return 'The address must name a host, not a number.';
  if (hosts !== null && !hosts.includes(host.toLowerCase())) {
    return `${host} is not where MCSuperMods reads its catalogue.`;
  }
  return null;
}

/**
 * Downloads one file over `https:`. Every address the name resolves to is checked before Node
 * connects (no loopback, private, link-local or other non-public address); redirects stay on
 * `https:` and, with `hosts`, on those hosts; the answer is capped at `maxBytes` and the whole
 * download at `timeoutMs`. No cookies or credentials are sent.
 *
 * @param address - The `https:` address.
 * @param options - Limits, hosts and test seams.
 */
export async function downloadHttps(
  address: string,
  options: DownloadOptions,
): Promise<DownloadResult> {
  const forbidden = options.isForbiddenAddress ?? isNonPublicAddress;
  const resolve =
    options.resolve ??
    (async (hostname: string) => {
      const { lookup } = await import('node:dns/promises');
      return lookup(hostname, { all: true, verbatim: true });
    });
  const checkedLookup: LookupFunction = (hostname, lookupOptions, callback) => {
    resolve(hostname).then(
      (addresses) => {
        const bad = addresses.find((entry) => forbidden(entry.address, hostname));
        if (addresses.length === 0 || bad !== undefined) {
          callback(
            new DownloadRefused(
              `${hostname} leads to an address inside this computer or its network.`,
            ) as NodeJS.ErrnoException,
            '',
            0,
          );
          return;
        }
        if (lookupOptions.all) callback(null, addresses);
        else {
          const first = addresses[0];
          if (first === undefined) callback(new Error('No address.'), '', 0);
          else callback(null, first.address, first.family);
        }
      },
      (error: NodeJS.ErrnoException) => callback(error, '', 0),
    );
  };
  const deadline = Date.now() + options.timeoutMs;
  let current = address;
  for (let hop = 0; hop <= DOWNLOAD_MAX_REDIRECTS; hop += 1) {
    const problem = downloadUrlProblem(current, options.hosts);
    if (problem !== null) return { ok: false, failure: 'refused', message: problem };
    const answer = await new Promise<DownloadResult | { redirect: string | null; status: number }>(
      (settle) => {
        let done = false;
        const finish = (value: DownloadResult | { redirect: string | null; status: number }) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          settle(value);
        };
        const request = httpsRequest(
          new URL(current),
          {
            method: 'GET',
            headers: { 'user-agent': options.userAgent, 'accept-encoding': 'identity' },
            lookup: checkedLookup,
            agent: false,
            ...(options.ca === undefined ? {} : { ca: options.ca }),
          },
          (response: IncomingMessage) => {
            const status = response.statusCode ?? 0;
            if (status >= 300 && status < 400 && status !== 304) {
              response.resume();
              request.destroy();
              const location = response.headers.location;
              finish({ redirect: typeof location === 'string' ? location : null, status });
              return;
            }
            if (status !== 200) {
              response.resume();
              request.destroy();
              finish({
                ok: false,
                failure: 'not-found',
                message: `The server answered ${status}.`,
                status,
              });
              return;
            }
            const tooLarge: DownloadResult = {
              ok: false,
              failure: 'too-large',
              message: `The file is larger than ${options.maxBytes} bytes.`,
            };
            const declared = Number(response.headers['content-length']);
            if (Number.isFinite(declared) && declared > options.maxBytes) {
              request.destroy();
              finish(tooLarge);
              return;
            }
            const chunks: Buffer[] = [];
            let received = 0;
            response.on('data', (chunk: Buffer) => {
              received += chunk.byteLength;
              if (received > options.maxBytes) {
                request.destroy();
                finish(tooLarge);
                return;
              }
              chunks.push(chunk);
            });
            response.on('error', () =>
              finish({ ok: false, failure: 'unreachable', message: 'The download broke off.' }),
            );
            response.on('end', () =>
              finish({ ok: true, bytes: new Uint8Array(Buffer.concat(chunks)), url: current }),
            );
          },
        );
        const timer = setTimeout(
          () => {
            request.destroy();
            finish({
              ok: false,
              failure: 'timeout',
              message: `No answer within ${Math.round(options.timeoutMs / 1000)} s.`,
            });
          },
          Math.max(0, deadline - Date.now()),
        );
        request.on('error', (error: NodeJS.ErrnoException) => {
          if (error instanceof DownloadRefused) {
            finish({ ok: false, failure: 'refused', message: error.message });
          } else if (error.code !== undefined && UNREACHABLE.has(error.code)) {
            finish({ ok: false, failure: 'unreachable', message: 'It could not be reached.' });
          } else {
            finish({ ok: false, failure: 'unreachable', message: `It failed: ${error.message}` });
          }
        });
        request.end();
      },
    );
    if ('ok' in answer) return answer;
    let next: URL;
    try {
      next = new URL(answer.redirect ?? '', current);
    } catch {
      return { ok: false, failure: 'refused', message: 'The redirect is not an address.' };
    }
    current = next.href;
  }
  return { ok: false, failure: 'refused', message: 'Too many redirects.' };
}
