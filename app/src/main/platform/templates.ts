/**
 * My templates and the templates catalogue in main (ADR 0161 D3, D4, D8; B1456). Loaded on first
 * use (`templates-lazy.ts`), so main's first chunk does not carry the template format.
 *
 * - **The store**, `<msmHome>/templates/<id>/<version>/`: the package as `template.msmtemplate`
 *   (a zip written as `@msm/exporters`' deterministic writer writes one, so the same template gives the same
 *   bytes) and `record.json` with its SHA-256, size, where it came from (made here, a file, the
 *   catalogue) and when, and its checked `template.json`. A package is read back only when its
 *   bytes still give the recorded SHA-256. The window never reads the folder.
 * - **Reading a package**, from the store, a file or the catalogue: at most 5 MB zipped, read by
 *   `@msm/interop`'s archive reader under the format's limits (2,000 entries, 16 MB unzipped),
 *   then checked by `@msm/core/template`'s `readTemplateEntries`. Nothing in it runs.
 * - **The catalogue**: `templates/index.json` and its signature read from the facts' hosts in
 *   order through the plugins' signed index ({@link createSignedIndex}), checked with the one key
 *   (ADR 0161 D-d), kept in `<msmHome>/template-catalogue/`, read again by the plugins' rules
 *   (once a day while Look for plugin updates is on, at most once a minute on opening Get more).
 *   Without a key nothing is read and the catalogue is "not open yet". A package is downloaded
 *   only when the user opens a template's page or adds it, its size and SHA-256 compared with the
 *   signed index first; a picture only for a card on screen, kept by the SHA-256 its entry names.
 *   A recalled version, or one the re-check marked as not working, is not offered; updates are
 *   offered, never added by themselves.
 * - **Share it…** writes `<id>-<version>.zip` and opens the issue form in the browser with the
 *   title, sentence and licence in the address: no request, no token (ADR 0161 D5).
 *
 * @packageDocumentation
 */

import { randomUUID } from 'node:crypto';
import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { basename, isAbsolute, join } from 'node:path';
import {
  readTemplateEntries,
  readTemplateIndex,
  readTemplateManifest,
  TEMPLATE_INDEX_VERSION,
  type TemplateCatalogueVersion,
  type TemplateEntry,
  TemplateFormatError,
  type TemplateIndex,
  type TemplateManifest,
  type TemplatePackage,
  templatePackageFile,
  templatePictureFile,
} from '@msm/core/template';
import { openPackArchive, PackReadError } from '@msm/interop';
import { type Zippable, zipSync } from 'fflate';
import type { CatalogueRefresh, FileFilter } from '../../shared/platform';
import type {
  TemplateAnswer,
  TemplateCatalogueView,
  TemplateListItem,
  TemplateOpened,
  TemplateProblem,
  TemplateProblemCode,
  TemplateRecallInfo,
  TemplateRecord,
  TemplateRef,
  TemplateSource,
  TemplatesPlatform,
  TemplateUpdate,
} from '../../shared/templates';
import type { Resolver } from './plugin-broker';
import {
  CATALOGUE_WORDS,
  type CatalogueDownload,
  createSignedIndex,
  doesNotWorkWords,
  indexSources,
  type SignedIndexCheck,
  writeAtomically,
} from './plugin-catalogue';
import {
  CATALOGUE_CHECK_INTERVAL_MS,
  CATALOGUE_HOSTS,
  CATALOGUE_OPEN_REFRESH_MS,
  CATALOGUE_TIMEOUT_MS,
  CATALOGUE_USER_AGENT,
  PACKAGE_DOWNLOAD_TIMEOUT_MS,
  TEMPLATE_CATALOGUE_BASE_URLS,
  TEMPLATE_ENTRIES_MAX,
  TEMPLATE_INDEX_MAX_BYTES,
  TEMPLATE_PACKAGE_MAX_BYTES,
  TEMPLATE_PICTURE_MAX_BYTES,
  TEMPLATE_UNPACKED_MAX_BYTES,
  templateShareAddress,
} from './plugin-catalogue-facts';
import { downloadHttps, sha256Hex, verifyIndexSignature } from './plugin-packages';

/** My templates' folder under the MSM home. */
export const TEMPLATES_STORE_DIR = 'templates';
/** The templates catalogue's kept index, its state and its pictures, under the MSM home. */
export const TEMPLATE_CATALOGUE_DIR = 'template-catalogue';
/** A kept package's file name in its version's folder. */
export const TEMPLATE_PACKAGE_NAME = 'template.msmtemplate';
/** A kept package's record in its version's folder. */
export const TEMPLATE_RECORD_NAME = 'record.json';

const STATE_FILE = 'state.json';
const PICTURES_DIR = 'pictures';
/** Packages held open for the card, See it and Keep it, at most. */
const OPENED_MAX = 8;

/** The words of each refusal and state (plain; no "signature" or "hash", ADR 0137 D14). */
export const TEMPLATE_WORDS = Object.freeze({
  notOpen: 'The catalogue is not open yet. You can still open a template from a file.',
  offline: 'You are offline. Get more needs the internet; your own templates work as before.',
  refused:
    'The list of templates MCSuperMods received did not pass its check, so it was not used. Try again later.',
  older:
    'The list of templates MCSuperMods received is older than the one it has, so it was not used.',
  unknownVersion:
    'The list of templates is in a newer form than this MCSuperMods reads. Update MCSuperMods to see it.',
  updating: CATALOGUE_WORDS.updating,
  notChecked: 'MCSuperMods has not read the catalogue yet. Open Get more to read it.',
  notListed: 'That version is not in the catalogue.',
  wrongFile: 'The downloaded file is not the one the catalogue checked, so it was not added.',
  notFound: 'That template is not in My templates.',
  exists: 'My templates already has this version of the template.',
  changed: "The template's file in My templates has changed since it was kept, so it was not used.",
  tooLarge: 'The template is larger than 5 MB, the most a template may be.',
  tooManyFiles: `The template holds more than ${TEMPLATE_ENTRIES_MAX.toLocaleString('en-GB')} files, the most a template may hold.`,
  tooLargeUnpacked: 'The template unpacks to more than 16 MB, the most a template may be.',
  notTemplate: 'This file is not a template MCSuperMods can read.',
  openedGone: 'That template is no longer open. Open it again.',
  notChosen: 'No file was chosen.',
});

/** The sentence of a recalled version. */
export function recalledWords(reason: string): string {
  return `MCSuperMods turned this version off: ${reason}`;
}

/** A template package main refuses, with a plain sentence. */
export class TemplatePackageError extends Error {
  /** @param message - What is wrong, in a sentence. */
  constructor(message: string) {
    super(message);
    this.name = 'TemplatePackageError';
  }
}

/** A package read and checked. */
export interface ReadPackage {
  package: TemplatePackage;
  entries: TemplateEntry[];
  sha256: string;
  size: number;
}

/**
 * Reads and checks a template package: at most 5 MB, a zip MSM reads, at most 2,000 entries and
 * 16 MB unpacked, then the format's own checks. Nothing in it runs.
 *
 * @param bytes - The `.msmtemplate` or template `.zip`.
 * @throws {@link TemplatePackageError} with a plain sentence.
 */
export async function readTemplatePackage(bytes: Uint8Array): Promise<ReadPackage> {
  if (bytes.byteLength > TEMPLATE_PACKAGE_MAX_BYTES) {
    throw new TemplatePackageError(TEMPLATE_WORDS.tooLarge);
  }
  const entries: TemplateEntry[] = [];
  try {
    const archive = await openPackArchive(
      async (offset, length) => bytes.subarray(offset, offset + length),
      bytes.byteLength,
      {
        limits: {
          maxFileBytes: TEMPLATE_PACKAGE_MAX_BYTES,
          maxEntries: TEMPLATE_ENTRIES_MAX,
          maxEntryBytes: TEMPLATE_UNPACKED_MAX_BYTES,
          maxTotalBytes: TEMPLATE_UNPACKED_MAX_BYTES,
        },
      },
    );
    for (const entry of archive.listing.entries) {
      if (entry.nested) throw new TemplatePackageError(TEMPLATE_WORDS.notTemplate);
      entries.push({ path: entry.path, bytes: await archive.read(entry.path) });
    }
  } catch (error) {
    if (error instanceof TemplatePackageError) throw error;
    if (error instanceof PackReadError) {
      if (error.code === 'too-many-entries') {
        throw new TemplatePackageError(TEMPLATE_WORDS.tooManyFiles);
      }
      if (error.code === 'too-large-in-all' || error.code === 'entry-too-large') {
        throw new TemplatePackageError(TEMPLATE_WORDS.tooLargeUnpacked);
      }
    }
    throw new TemplatePackageError(TEMPLATE_WORDS.notTemplate);
  }
  let read: TemplatePackage;
  try {
    read = readTemplateEntries(entries);
  } catch (error) {
    if (error instanceof TemplateFormatError) {
      throw new TemplatePackageError(`${TEMPLATE_WORDS.notTemplate} ${error.message}`);
    }
    throw new TemplatePackageError(TEMPLATE_WORDS.notTemplate);
  }
  return { package: read, entries, sha256: sha256Hex(bytes), size: bytes.byteLength };
}

/**
 * Zips entries exactly as `@msm/exporters`' `createZipBytes` does (sorted by path, DEFLATE level
 * 6, every entry stamped 2000-01-01 00:00 local time with `os` 0 and no attributes; a test holds
 * the bytes equal). Written here because importing `@msm/exporters` would bring its whole barrel
 * into main's chunks (+47 KB measured); the format has already refused a path given twice.
 */
export function zipEntries(entries: readonly TemplateEntry[]): Uint8Array {
  const files: Zippable = {};
  for (const entry of [...entries].sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  )) {
    files[entry.path] = [entry.bytes, { level: 6, mtime: new Date(2000, 0, 1), os: 0, attrs: 0 }];
  }
  return zipSync(files);
}

/**
 * The package's bytes for some entries: checked by the format first, then zipped with fixed
 * times and sorted entries, so the same entries always give the same bytes and SHA-256.
 *
 * @throws {@link TemplatePackageError} when they are not a template or the zip is over 5 MB.
 */
export function templatePackageBytes(entries: readonly TemplateEntry[]): Uint8Array {
  try {
    readTemplateEntries(entries);
  } catch (error) {
    throw new TemplatePackageError(
      error instanceof TemplateFormatError
        ? `${TEMPLATE_WORDS.notTemplate} ${error.message}`
        : TEMPLATE_WORDS.notTemplate,
    );
  }
  const bytes = zipEntries(entries);
  if (bytes.byteLength > TEMPLATE_PACKAGE_MAX_BYTES) {
    throw new TemplatePackageError(TEMPLATE_WORDS.tooLarge);
  }
  return bytes;
}

/**
 * Checks a templates index: its signature by the one key over the exact bytes, then its version
 * and shape (`@msm/core/template`'s strict reader).
 */
export function checkTemplateIndex(
  bytes: Uint8Array,
  signature: string,
  publicKey: Uint8Array,
): SignedIndexCheck<TemplateIndex> {
  if (!verifyIndexSignature(bytes, signature, publicKey)) return { ok: false, reason: 'signature' };
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, reason: 'shape' };
  }
  const version = (json as { indexVersion?: unknown } | null)?.indexVersion;
  if (version !== TEMPLATE_INDEX_VERSION) return { ok: false, reason: 'version' };
  try {
    return { ok: true, index: readTemplateIndex(json) };
  } catch {
    return { ok: false, reason: 'shape' };
  }
}

/** -1, 0 or 1 by semver precedence (a pre-release before its release; build metadata unused). */
export function compareTemplateVersions(a: string, b: string): number {
  const parse = (text: string) => {
    const [core = '', pre] = text.split('+')[0]?.split(/-(.*)/s) ?? [];
    return { parts: core.split('.').map((part) => Number(part)), pre: pre ?? null };
  };
  const left = parse(a);
  const right = parse(b);
  for (let at = 0; at < 3; at += 1) {
    const diff = (left.parts[at] ?? 0) - (right.parts[at] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  if (left.pre === right.pre) return 0;
  if (left.pre === null) return 1;
  if (right.pre === null) return -1;
  const x = left.pre.split('.');
  const y = right.pre.split('.');
  for (let at = 0; at < Math.max(x.length, y.length); at += 1) {
    const p = x[at];
    const q = y[at];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    if (pn && qn) return Number(p) < Number(q) ? -1 : 1;
    if (pn !== qn) return pn ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

/** Dependencies of {@link createTemplatesService}. */
export interface TemplatesDeps {
  /** The MSM home. */
  msmHome: string;
  /** The one catalogue key's 32 bytes, or `null` while none ships ("not open yet"). */
  publicKey: Uint8Array | null;
  /** Whether the app may use the network at all (false in test runs). */
  network?: boolean;
  /** The templates' folders on each host, in order (default the facts'). */
  baseUrls?: readonly string[];
  hosts?: readonly string[];
  /** The download (default `downloadHttps`). */
  download?: CatalogueDownload;
  resolve?: Resolver;
  isForbiddenAddress?: (address: string, hostname: string) => boolean;
  ca?: string | Buffer;
  /** Settings > Plugins > Look for plugin updates (default on). */
  lookForUpdates?: () => Promise<boolean>;
  /** The system's open and save dialogs. */
  openFiles(opts: { title: string; filters?: FileFilter[] }): Promise<string[]>;
  saveFilePath(opts: {
    title: string;
    defaultName: string;
    filters?: FileFilter[];
  }): Promise<string | null>;
  /** Opens an address in the user's browser. */
  openExternal(url: string): Promise<void>;
  /** The clock. */
  now?: () => Date;
}

/** The templates catalogue's own marks. */
interface CatalogueState {
  checkedAt: string | null;
  triedAt: string | null;
}

interface Held {
  read: ReadPackage;
  bytes: Uint8Array;
  fileName: string;
  source: 'file' | 'catalogue';
  from: string;
}

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,80}$/;

const problem = (code: TemplateProblemCode, message: string): TemplateProblem => ({
  ok: false,
  code,
  message,
});

/** The record's text: keys sorted, two spaces, a final newline. */
function recordText(record: TemplateRecord): string {
  const sorted = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sorted);
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(
        Object.keys(value as Record<string, unknown>)
          .sort()
          .map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
      );
    }
    return value;
  };
  return `${JSON.stringify(sorted({ formatVersion: 1, ...record }), null, 2)}\n`;
}

/** Reads a `record.json`, or `null` when it is not one. */
function parseRecord(text: string, id: string, version: string): TemplateRecord | null {
  try {
    const json = JSON.parse(text) as Record<string, unknown>;
    const manifest = readTemplateManifest(json.manifest);
    const source = json.source;
    if (
      json.formatVersion !== 1 ||
      json.id !== id ||
      json.version !== version ||
      manifest.id !== id ||
      manifest.version !== version ||
      typeof json.sha256 !== 'string' ||
      !/^[0-9a-f]{64}$/.test(json.sha256) ||
      typeof json.size !== 'number' ||
      (source !== 'made-here' && source !== 'file' && source !== 'catalogue') ||
      (json.from !== null && typeof json.from !== 'string') ||
      typeof json.savedAt !== 'string' ||
      typeof json.hasPicture !== 'boolean'
    ) {
      return null;
    }
    return {
      id,
      version,
      sha256: json.sha256,
      size: json.size,
      source: source as TemplateSource,
      from: json.from as string | null,
      savedAt: json.savedAt,
      manifest,
      hasPicture: json.hasPicture,
    };
  } catch {
    return null;
  }
}

/**
 * My templates and the templates catalogue.
 *
 * @param deps - The MSM home, the key, the dialogs and test seams.
 */
export function createTemplatesService(deps: TemplatesDeps): TemplatesPlatform {
  const storeDir = join(deps.msmHome, TEMPLATES_STORE_DIR);
  const catalogueDir = join(deps.msmHome, TEMPLATE_CATALOGUE_DIR);
  const now = deps.now ?? (() => new Date());
  const network = deps.network !== false;
  const baseUrls = deps.baseUrls ?? TEMPLATE_CATALOGUE_BASE_URLS;
  const hosts = deps.hosts ?? CATALOGUE_HOSTS;
  const download: CatalogueDownload = deps.download ?? downloadHttps;
  const seams = {
    ...(deps.resolve === undefined ? {} : { resolve: deps.resolve }),
    ...(deps.isForbiddenAddress === undefined
      ? {}
      : { isForbiddenAddress: deps.isForbiddenAddress }),
    ...(deps.ca === undefined ? {} : { ca: deps.ca }),
  };
  const fromCatalogue = (url: string, maxBytes: number, timeoutMs = CATALOGUE_TIMEOUT_MS) =>
    download(url, {
      maxBytes,
      timeoutMs,
      hosts,
      userAgent: CATALOGUE_USER_AGENT,
      ...seams,
    });
  const signedIndex = createSignedIndex<TemplateIndex>({
    dir: catalogueDir,
    publicKey: deps.publicKey,
    sources: indexSources(baseUrls),
    indexMaxBytes: TEMPLATE_INDEX_MAX_BYTES,
    fetch: (url, maxBytes) => fromCatalogue(url, maxBytes),
    check: checkTemplateIndex,
    updated: (index) => index.updated,
    words: TEMPLATE_WORDS,
  });
  const opened = new Map<string, Held>();

  // One write to the store and one read of the network at a time.
  let queue: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  const folderOf = (ref: TemplateRef): string | null =>
    SAFE_SEGMENT.test(ref.id) && SAFE_SEGMENT.test(ref.version)
      ? join(storeDir, ref.id, ref.version)
      : null;

  const readRecord = async (ref: TemplateRef): Promise<TemplateRecord | null> => {
    const folder = folderOf(ref);
    if (folder === null) return null;
    try {
      return parseRecord(
        await readFile(join(folder, TEMPLATE_RECORD_NAME), 'utf8'),
        ref.id,
        ref.version,
      );
    } catch {
      return null;
    }
  };

  /** Every record in the store, unreadable ones left out. */
  const records = async (): Promise<TemplateRecord[]> => {
    const out: TemplateRecord[] = [];
    let ids: string[];
    try {
      ids = await readdir(storeDir);
    } catch {
      return out;
    }
    for (const id of ids.sort()) {
      let versions: string[];
      try {
        versions = await readdir(join(storeDir, id));
      } catch {
        continue;
      }
      for (const version of versions.sort()) {
        const record = await readRecord({ id, version });
        if (record !== null) out.push(record);
      }
    }
    return out;
  };

  /** A kept package's bytes, only while they still give the recorded SHA-256. */
  const keptBytes = async (
    ref: TemplateRef,
  ): Promise<{ record: TemplateRecord; bytes: Uint8Array } | TemplateProblem> => {
    const record = await readRecord(ref);
    const folder = folderOf(ref);
    if (record === null || folder === null) return problem('not-found', TEMPLATE_WORDS.notFound);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await readFile(join(folder, TEMPLATE_PACKAGE_NAME)));
    } catch {
      return problem('not-found', TEMPLATE_WORDS.notFound);
    }
    if (bytes.byteLength !== record.size || sha256Hex(bytes) !== record.sha256) {
      return problem('refused', TEMPLATE_WORDS.changed);
    }
    return { record, bytes };
  };

  /** Writes a package and its record into the store. */
  const store = async (
    read: ReadPackage,
    bytes: Uint8Array,
    source: TemplateSource,
    from: string | null,
    replace: boolean,
  ): Promise<TemplateAnswer<{ record: TemplateRecord }>> =>
    exclusive(async () => {
      const { manifest } = read.package;
      const ref = { id: manifest.id, version: manifest.version };
      const folder = folderOf(ref);
      if (folder === null) return problem('refused', TEMPLATE_WORDS.notTemplate);
      const before = await readRecord(ref);
      if (before !== null && !replace && before.sha256 !== read.sha256) {
        return problem('exists', TEMPLATE_WORDS.exists);
      }
      const record: TemplateRecord = {
        id: ref.id,
        version: ref.version,
        sha256: read.sha256,
        size: read.size,
        source,
        from,
        savedAt: now().toISOString(),
        manifest,
        hasPicture: read.package.picture !== null,
      };
      await writeAtomically(join(folder, TEMPLATE_PACKAGE_NAME), bytes);
      await writeAtomically(join(folder, TEMPLATE_RECORD_NAME), recordText(record));
      return { ok: true, record };
    });

  const hold = (held: Held, keptAlready: boolean): TemplateOpened => {
    const handle = randomUUID();
    opened.set(handle, held);
    while (opened.size > OPENED_MAX) {
      const oldest = opened.keys().next().value;
      if (oldest === undefined) break;
      opened.delete(oldest);
    }
    const { manifest, picture } = held.read.package;
    return {
      handle,
      fileName: held.fileName,
      sha256: held.read.sha256,
      size: held.read.size,
      source: held.source,
      manifest,
      picture: picture === null ? null : Buffer.from(picture).toString('base64'),
      kept: keptAlready,
    };
  };

  // --- The catalogue ----------------------------------------------------------------------------

  const readState = async (): Promise<CatalogueState> => {
    try {
      const json = JSON.parse(await readFile(join(catalogueDir, STATE_FILE), 'utf8')) as Record<
        string,
        unknown
      >;
      const time = (value: unknown): string | null =>
        typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null;
      return { checkedAt: time(json.checkedAt), triedAt: time(json.triedAt) };
    } catch {
      return { checkedAt: null, triedAt: null };
    }
  };

  const writeState = (state: CatalogueState): Promise<void> =>
    writeAtomically(
      join(catalogueDir, STATE_FILE),
      `${JSON.stringify({ checkedAt: state.checkedAt, triedAt: state.triedAt }, null, 2)}\n`,
    );

  const due = async (state: CatalogueState, refresh: CatalogueRefresh, at: number) => {
    if (refresh === 'never') return false;
    const tried = state.triedAt === null ? null : Date.parse(state.triedAt);
    if (refresh === 'open') return tried === null || at - tried >= CATALOGUE_OPEN_REFRESH_MS;
    const on = deps.lookForUpdates === undefined ? true : await deps.lookForUpdates();
    return on && (tried === null || at - tried >= CATALOGUE_CHECK_INTERVAL_MS);
  };

  const recallOf = (index: TemplateIndex | null, ref: TemplateRef): TemplateRecallInfo | null => {
    const line = index?.recalled.find(
      (recall) =>
        recall.id === ref.id && (recall.version === '*' || recall.version === ref.version),
    );
    return line === undefined
      ? null
      : { reason: line.reason, date: line.date, note: line.note ?? null };
  };

  /** The versions of a template the catalogue offers: not recalled, not marked as not working. */
  const offered = (index: TemplateIndex, id: string): TemplateCatalogueVersion[] => {
    const template = index.templates.find((entry) => entry.id === id);
    return (template?.versions ?? []).filter(
      (version) =>
        recallOf(index, { id, version: version.version }) === null &&
        version.checked?.works !== false,
    );
  };

  const updatesOf = (index: TemplateIndex | null, kept: TemplateRecord[]): TemplateUpdate[] => {
    if (index === null) return [];
    const newestKept = new Map<string, string>();
    for (const record of kept) {
      const before = newestKept.get(record.id);
      if (before === undefined || compareTemplateVersions(record.version, before) > 0) {
        newestKept.set(record.id, record.version);
      }
    }
    const out: TemplateUpdate[] = [];
    for (const [id, from] of [...newestKept].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const newest = offered(index, id).sort((a, b) =>
        compareTemplateVersions(b.version, a.version),
      )[0];
      if (newest !== undefined && compareTemplateVersions(newest.version, from) > 0) {
        out.push({ id, from, to: newest.version, changelog: newest.changelog });
      }
    }
    return out;
  };

  const catalogue = (refresh: CatalogueRefresh): Promise<TemplateCatalogueView> =>
    exclusive(async () => {
      const key = deps.publicKey;
      if (key === null) {
        return {
          open: false,
          state: 'not-open',
          message: TEMPLATE_WORDS.notOpen,
          checkedAt: null,
          index: null,
          updates: [],
        };
      }
      const state = await readState();
      const at = now();
      let outcome: { state: TemplateCatalogueView['state']; message: string | null } | null = null;
      if (await due(state, refresh, at.getTime())) {
        if (!network) {
          outcome = { state: 'offline', message: TEMPLATE_WORDS.offline };
        } else {
          outcome = await signedIndex.readRemote(key);
          state.triedAt = at.toISOString();
          if (outcome.state === 'ok') state.checkedAt = at.toISOString();
          await writeState(state);
        }
      }
      const index = await signedIndex.kept();
      if (outcome === null) {
        outcome =
          index === null
            ? { state: 'not-checked', message: TEMPLATE_WORDS.notChecked }
            : { state: 'ok', message: null };
      }
      return {
        open: true,
        state: outcome.state,
        message: outcome.message,
        checkedAt: index === null ? null : state.checkedAt,
        index,
        updates: updatesOf(index, await records()),
      };
    });

  const listedVersion = async (
    ref: TemplateRef,
  ): Promise<{ index: TemplateIndex; version: TemplateCatalogueVersion } | null> => {
    const index = await signedIndex.kept();
    const version = index?.templates
      .find((entry) => entry.id === ref.id)
      ?.versions.find((entry) => entry.version === ref.version);
    return index === null || index === undefined || version === undefined
      ? null
      : { index, version };
  };

  const cataloguePicture = async (ref: TemplateRef): Promise<string | null> => {
    const listed = await listedVersion(ref);
    if (listed === null) return null;
    const hash = listed.version.picture;
    const path = join(catalogueDir, PICTURES_DIR, `${hash}.png`);
    try {
      const bytes = new Uint8Array(await readFile(path));
      if (sha256Hex(bytes) === hash) return Buffer.from(bytes).toString('base64');
    } catch {
      // Not kept yet.
    }
    if (!network) return null;
    for (const base of baseUrls) {
      const answer = await fromCatalogue(
        `${base}${templatePictureFile(ref.id, ref.version)}`,
        TEMPLATE_PICTURE_MAX_BYTES,
      );
      if (!answer.ok) continue;
      // Only the picture the signed index names: its SHA-256, a PNG.
      if (sha256Hex(answer.bytes) !== hash) return null;
      if (![0x89, 0x50, 0x4e, 0x47].every((byte, at) => answer.bytes[at] === byte)) return null;
      await writeAtomically(path, answer.bytes);
      return Buffer.from(answer.bytes).toString('base64');
    }
    return null;
  };

  const fromCatalogueVersion = async (
    ref: TemplateRef,
  ): Promise<TemplateAnswer<{ opened: TemplateOpened }>> => {
    if (deps.publicKey === null) return problem('not-open', TEMPLATE_WORDS.notOpen);
    const listed = await listedVersion(ref);
    if (listed === null) return problem('not-listed', TEMPLATE_WORDS.notListed);
    const recall = recallOf(listed.index, ref);
    if (recall !== null) return problem('recalled', recalledWords(recall.reason));
    if (listed.version.checked?.works === false) {
      return problem('does-not-work', doesNotWorkWords(listed.version.checked.msm));
    }
    if (!network) return problem('offline', TEMPLATE_WORDS.offline);
    const file = templatePackageFile(ref.id, ref.version);
    let lastProblem: TemplateProblem = problem('offline', TEMPLATE_WORDS.offline);
    for (const base of baseUrls) {
      const url = `${base}${file}`;
      const answer = await fromCatalogue(
        url,
        Math.min(listed.version.size, TEMPLATE_PACKAGE_MAX_BYTES),
        PACKAGE_DOWNLOAD_TIMEOUT_MS,
      );
      if (!answer.ok) {
        lastProblem =
          answer.failure === 'too-large'
            ? problem('wrong-file', TEMPLATE_WORDS.wrongFile)
            : answer.failure === 'unreachable' || answer.failure === 'timeout'
              ? problem('offline', TEMPLATE_WORDS.offline)
              : problem('offline', `The template could not be downloaded. ${answer.message}`);
        continue;
      }
      // The size and the SHA-256 the catalogue's check saw, before anything reads the package.
      if (
        answer.bytes.byteLength !== listed.version.size ||
        sha256Hex(answer.bytes) !== listed.version.sha256
      ) {
        return problem('wrong-file', TEMPLATE_WORDS.wrongFile);
      }
      let read: ReadPackage;
      try {
        read = await readTemplatePackage(answer.bytes);
      } catch {
        return problem('wrong-file', TEMPLATE_WORDS.wrongFile);
      }
      const { manifest } = read.package;
      if (manifest.id !== ref.id || manifest.version !== ref.version) {
        return problem('wrong-file', TEMPLATE_WORDS.wrongFile);
      }
      const keptAlready = (await readRecord(ref))?.sha256 === read.sha256;
      return {
        ok: true,
        opened: hold(
          {
            read,
            bytes: answer.bytes,
            fileName: `${ref.id}-${ref.version}.msmtemplate`,
            source: 'catalogue',
            from: url,
          },
          keptAlready,
        ),
      };
    }
    return lastProblem;
  };

  // --- Files ------------------------------------------------------------------------------------

  const TEMPLATE_FILTERS: FileFilter[] = [
    { name: 'MCSuperMods template', extensions: ['msmtemplate', 'zip'] },
  ];

  const openFile = async (request: {
    path?: string;
  }): Promise<TemplateAnswer<{ opened: TemplateOpened }>> => {
    let path = request.path;
    if (path === undefined) {
      const [chosen] = await deps.openFiles({
        title: 'Open a template',
        filters: TEMPLATE_FILTERS,
      });
      if (chosen === undefined) return problem('cancelled', TEMPLATE_WORDS.notChosen);
      path = chosen;
    }
    if (!isAbsolute(path)) return problem('not-found', TEMPLATE_WORDS.notTemplate);
    let bytes: Uint8Array;
    try {
      const info = await stat(path);
      if (!info.isFile()) return problem('refused', TEMPLATE_WORDS.notTemplate);
      if (info.size > TEMPLATE_PACKAGE_MAX_BYTES)
        return problem('refused', TEMPLATE_WORDS.tooLarge);
      bytes = new Uint8Array(await readFile(path));
    } catch {
      return problem('not-found', TEMPLATE_WORDS.notTemplate);
    }
    let read: ReadPackage;
    try {
      read = await readTemplatePackage(bytes);
    } catch (error) {
      return problem(
        'refused',
        error instanceof TemplatePackageError ? error.message : TEMPLATE_WORDS.notTemplate,
      );
    }
    const { manifest } = read.package;
    const keptAlready =
      (await readRecord({ id: manifest.id, version: manifest.version }))?.sha256 === read.sha256;
    const fileName = basename(path);
    return {
      ok: true,
      opened: hold({ read, bytes, fileName, source: 'file', from: fileName }, keptAlready),
    };
  };

  const writeAs = async (
    ref: TemplateRef,
    extension: 'msmtemplate' | 'zip',
    title: string,
  ): Promise<TemplateAnswer<{ path: string; manifest: TemplateManifest }>> => {
    const kept = await keptBytes(ref);
    if (!('bytes' in kept)) return kept;
    const path = await deps.saveFilePath({
      title,
      defaultName: `${ref.id}-${ref.version}.${extension}`,
      filters:
        extension === 'zip'
          ? [{ name: 'Zip file', extensions: ['zip'] }]
          : [{ name: 'MCSuperMods template', extensions: ['msmtemplate'] }],
    });
    if (path === null) return problem('cancelled', TEMPLATE_WORDS.notChosen);
    await writeAtomically(path, kept.bytes);
    return { ok: true, path, manifest: kept.record.manifest };
  };

  return {
    async list() {
      const kept = await records();
      const index = deps.publicKey === null ? null : await signedIndex.kept();
      return kept
        .map(
          (record): TemplateListItem => ({
            ...record,
            recall: record.source === 'catalogue' ? recallOf(index, record) : null,
          }),
        )
        .sort((a, b) =>
          a.savedAt === b.savedAt ? (a.id < b.id ? -1 : 1) : a.savedAt < b.savedAt ? 1 : -1,
        );
    },
    async picture(ref) {
      const kept = await keptBytes(ref);
      if (!('bytes' in kept)) return null;
      try {
        const read = await readTemplatePackage(kept.bytes);
        return read.package.picture === null
          ? null
          : Buffer.from(read.package.picture).toString('base64');
      } catch {
        return null;
      }
    },
    async read(ref) {
      const kept = await keptBytes(ref);
      if (!('bytes' in kept)) return kept;
      if (kept.record.source === 'catalogue') {
        const recall = recallOf(deps.publicKey === null ? null : await signedIndex.kept(), ref);
        if (recall !== null) return problem('recalled', recalledWords(recall.reason));
      }
      try {
        const read = await readTemplatePackage(kept.bytes);
        return { ok: true, record: kept.record, entries: read.entries };
      } catch (error) {
        return problem(
          'refused',
          error instanceof TemplatePackageError ? error.message : TEMPLATE_WORDS.notTemplate,
        );
      }
    },
    async save(request) {
      let bytes: Uint8Array;
      let read: ReadPackage;
      try {
        bytes = templatePackageBytes(request.entries);
        read = await readTemplatePackage(bytes);
      } catch (error) {
        return problem(
          'refused',
          error instanceof TemplatePackageError ? error.message : TEMPLATE_WORDS.notTemplate,
        );
      }
      return store(read, bytes, 'made-here', null, request.replace === true);
    },
    async remove(ref) {
      const folder = folderOf(ref);
      if (folder === null) return;
      await exclusive(async () => {
        await rm(folder, { recursive: true, force: true });
        // The template's own folder goes when its last version does.
        const parent = join(storeDir, ref.id);
        try {
          if ((await readdir(parent)).length === 0) await rm(parent, { recursive: true });
        } catch {
          // Already gone.
        }
      });
    },
    async saveAsFile(ref) {
      const written = await writeAs(ref, 'msmtemplate', 'Save the template as a file');
      return written.ok ? { ok: true, path: written.path } : written;
    },
    async share(ref) {
      const written = await writeAs(ref, 'zip', 'Save the template to share');
      if (!written.ok) return written;
      const address = templateShareAddress(written.manifest);
      await deps.openExternal(address);
      return { ok: true, path: written.path, address };
    },
    openFile,
    async openedEntries(request) {
      const held = opened.get(request.handle);
      if (held === undefined) return problem('not-found', TEMPLATE_WORDS.openedGone);
      return { ok: true, entries: held.read.entries };
    },
    async keep(request) {
      const held = opened.get(request.handle);
      if (held === undefined) return problem('not-found', TEMPLATE_WORDS.openedGone);
      return store(held.read, held.bytes, held.source, held.from, false);
    },
    catalogue: (request) => catalogue(request.refresh),
    cataloguePicture,
    fromCatalogue: fromCatalogueVersion,
  };
}
