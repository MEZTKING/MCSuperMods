/**
 * The plugin catalogue in main (ADR 0137 D8, D9; B858): the community repository's signed
 * `plugins/index.json`, read over `https:` from the hosts in `plugin-catalogue-facts.ts`,
 * checked with the public key that ships in the app, and kept in `<msmHome>/plugin-catalogue/`.
 *
 * - **Never unsigned.** Without a key (the user has not made the key pair yet, HANDOFF 36) the
 *   catalogue is "not open yet" and nothing is read. An index whose signature does not check,
 *   whose `indexVersion` is unknown, whose shape is wrong, or that is older than the one kept
 *   (`updated`) is refused and the one kept stays; since B1456 (ADR 0161 D-m) a signature that
 *   does not match while a good index is kept reads as `updating` (the host's cache is between
 *   two versions), and a host that asks the app to wait (429) as offline. The kept index is
 *   checked again whenever it is read from disk. The hosts are read in the facts' order
 *   ({@link createSignedIndex}, which the templates catalogue shares).
 * - **At most once a day by itself**, and only while Settings > Plugins > Look for plugin
 *   updates is on (`refresh: 'auto'`; a failed try counts too). Opening Get more reads it again
 *   (`refresh: 'open'`, at most once a minute). Nothing is sent but the request.
 * - **Packages** of listed versions are downloaded, their size and SHA-256 compared with the
 *   signed index before anything else, and handed to the plugin service as staged packages that
 *   remember they came from the catalogue; nothing is installed without the user's click. A
 *   version recalled, needing a newer MCSuperMods or marked by the catalogue's re-check as not
 *   working with the newest release (its optional `checked`, ADR 0161 D9) is not offered.
 * - **Links**: a package from an `https:` address the user gave, staged as "Not checked by
 *   MCSuperMods".
 * - **Recall**: the plugin service reads {@link PluginCatalogue.recalls} from the kept index, so
 *   a recalled version is turned off at the next check, with its reason; nothing is removed.
 *
 * @packageDocumentation
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ElementKindRegistry, registerPlugin } from '@msm/core';
import { PLUGIN_PACKAGE_MAX_BYTES, PluginProblemCodes } from '../../shared/ipc-channels';
import { catalogueIndexSchema } from '../../shared/ipc-contract';
import type {
  CatalogueIndex,
  CatalogueRefresh,
  CatalogueView,
  StagePluginResult,
} from '../../shared/platform';
import type { Resolver } from './plugin-broker';
import {
  CATALOGUE_BASE_URL,
  CATALOGUE_BASE_URLS,
  CATALOGUE_CHECK_INTERVAL_MS,
  CATALOGUE_HOSTS,
  CATALOGUE_INDEX_MAX_BYTES,
  CATALOGUE_INDEX_VERSION,
  CATALOGUE_OPEN_REFRESH_MS,
  CATALOGUE_PICTURE_MAX_BYTES,
  CATALOGUE_SIGNATURE_MAX_BYTES,
  CATALOGUE_TIMEOUT_MS,
  CATALOGUE_USER_AGENT,
  PACKAGE_DOWNLOAD_TIMEOUT_MS,
} from './plugin-catalogue-facts';
import {
  type DownloadOptions,
  type DownloadResult,
  downloadHttps,
  downloadUrlProblem,
  isOfflineFailure,
  verifyIndexSignature,
} from './plugin-packages';
import type { InstallOptions, RecalledVersion } from './plugins';

/** The catalogue's folder under the MSM home. */
export const CATALOGUE_DIR = 'plugin-catalogue';

/** The kept index and its signature, and the catalogue's own settings, in that folder. */
const INDEX_FILE = 'index.json';
const SIGNATURE_FILE = 'index.json.sig';
const STATE_FILE = 'state.json';

/** The words of each refusal and state (ADR 0137 D14: plain, no "signature" or "hash"). */
export const CATALOGUE_WORDS = Object.freeze({
  notOpen:
    'The catalogue of plugins is not open yet. You can still add a plugin from a file or a link.',
  offline: 'You are offline. Get more needs the internet; your own plugins work as before.',
  refused:
    'The list of plugins MCSuperMods received did not pass its check, so it was not used. Try again later.',
  older:
    'The list of plugins MCSuperMods received is older than the one it has, so it was not used.',
  unknownVersion:
    'The list of plugins is in a newer form than this MCSuperMods reads. Update MCSuperMods to see it.',
  notListed: 'That version is not in the catalogue.',
  needsNewer: 'This plugin needs a newer MCSuperMods.',
  wrongFile: 'The downloaded file is not the one the catalogue checked, so it was not added.',
  notChecked: 'MCSuperMods has not read the catalogue yet. Open Get more to read it.',
  updating: 'The catalogue is being updated; try again in a few minutes.',
});

/**
 * The words of a version the catalogue's re-check found not working with the MCSuperMods release
 * it ran against (ADR 0161 D9); the renderer's card says the same.
 */
export function doesNotWorkWords(msm: string): string {
  return `Does not work with MCSuperMods ${msm} yet.`;
}

/** What the catalogue needs of the plugin service. */
export interface CatalogueInstaller {
  stageBytes(
    bytes: Uint8Array,
    fileName: string,
    options: InstallOptions,
  ): Promise<StagePluginResult>;
  discardStaged(stageId: string): Promise<void>;
}

/** Fetches one file (tests and the e2e can hand in their own). */
export type CatalogueDownload = (url: string, options: DownloadOptions) => Promise<DownloadResult>;

/** Dependencies of {@link createPluginCatalogue}. */
export interface PluginCatalogueDeps {
  /** The MSM home. */
  msmHome: string;
  /** The public key's 32 bytes, or `null` while none ships ("not open yet"). */
  publicKey: Uint8Array | null;
  /** The plugin service, set once both exist (they need each other). */
  installer: () => CatalogueInstaller;
  /** Whether the app may use the network at all (false in test runs). */
  network?: boolean;
  /**
   * Where the index lives; tests point at a local server. `baseUrls` are the folders in the
   * order they are read (default the facts'); `indexUrl`, `signatureUrl` and `baseUrl` name one.
   */
  baseUrls?: readonly string[];
  indexUrl?: string;
  signatureUrl?: string;
  baseUrl?: string;
  hosts?: readonly string[];
  /** The download (default {@link downloadHttps}). */
  download?: CatalogueDownload;
  /** Test seams of the default download. */
  resolve?: Resolver;
  isForbiddenAddress?: (address: string, hostname: string) => boolean;
  ca?: string | Buffer;
  /** Whether this MCSuperMods' plugin API satisfies a range (default core's check). */
  apiSupported?: (range: string) => boolean;
  /** The clock. */
  now?: () => Date;
}

/** The catalogue main serves over IPC. */
export interface PluginCatalogue {
  /** The kept index, read again first when `refresh` says it is due. */
  view(refresh: CatalogueRefresh): Promise<CatalogueView>;
  /** One picture of a listed plugin (a PNG, base64), or `null`. */
  picture(id: string, path: string): Promise<string | null>;
  /** Downloads a listed version, checks it against the signed index and stages it. */
  stage(id: string, version: string): Promise<StagePluginResult>;
  /** Downloads a package from a link and stages it ("Not checked by MCSuperMods"). */
  stageLink(url: string): Promise<StagePluginResult>;
  /** Settings > Plugins > Look for plugin updates. */
  setLookForUpdates(on: boolean): Promise<void>;
  /** The versions recalled by the kept index (for the plugin service). */
  recalls(): Promise<readonly RecalledVersion[]>;
}

/** The catalogue's own settings and marks. */
interface CatalogueState {
  lookForUpdates: boolean;
  /** The last index accepted (ISO 8601). */
  checkedAt: string | null;
  /** The last time main tried to read it by itself or for Get more (ISO 8601). */
  triedAt: string | null;
}

const DEFAULT_STATE: CatalogueState = { lookForUpdates: true, checkedAt: null, triedAt: null };

/** Whether this MCSuperMods' plugin API satisfies `range` (core's semver check). */
export function apiRangeSupported(range: string): boolean {
  try {
    registerPlugin(new ElementKindRegistry(), {
      id: 'catalogue.check',
      apiVersion: range,
      contributes: {},
    });
    return true;
  } catch {
    return false;
  }
}

/** The outcome of checking an index's bytes. */
type IndexCheck =
  | { ok: true; index: CatalogueIndex }
  | { ok: false; reason: 'signature' | 'version' | 'shape' };

/**
 * Checks an index: its signature by `publicKey` over the exact bytes, then its version and
 * shape. Nothing of an index that fails is used.
 *
 * @param bytes - The exact bytes of `index.json`.
 * @param signature - The text of `index.json.sig`.
 * @param publicKey - The catalogue's 32-byte key.
 */
export function checkIndex(
  bytes: Uint8Array,
  signature: string,
  publicKey: Uint8Array,
): IndexCheck {
  if (!verifyIndexSignature(bytes, signature, publicKey)) return { ok: false, reason: 'signature' };
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, reason: 'shape' };
  }
  const version = (json as { indexVersion?: unknown } | null)?.indexVersion;
  if (version !== CATALOGUE_INDEX_VERSION) return { ok: false, reason: 'version' };
  const parsed = catalogueIndexSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'shape' };
  return { ok: true, index: parsed.data as CatalogueIndex };
}

// --- One signed index, kept (B1456: the plugins' and the templates' alike) --------------------

/** One place an index and its signature are read from. */
export interface IndexSource {
  indexUrl: string;
  signatureUrl: string;
}

/** The sources of the folders `baseUrls`, in their order. */
export function indexSources(baseUrls: readonly string[]): IndexSource[] {
  return baseUrls.map((base) => ({
    indexUrl: `${base}index.json`,
    signatureUrl: `${base}index.json.sig`,
  }));
}

/** The outcome of checking an index's bytes, for any index's shape. */
export type SignedIndexCheck<T> =
  | { ok: true; index: T }
  | { ok: false; reason: 'signature' | 'version' | 'shape' };

/** The sentences of a signed index's states. */
export interface SignedIndexWords {
  offline: string;
  refused: string;
  older: string;
  unknownVersion: string;
  updating: string;
}

/** What one read of the network came to. */
export interface SignedIndexOutcome {
  state: 'ok' | 'offline' | 'refused' | 'updating';
  message: string | null;
}

/** Dependencies of {@link createSignedIndex}. */
export interface SignedIndexDeps<T> {
  /** The folder the kept `index.json` and `index.json.sig` are in. */
  dir: string;
  /** The key, or `null` while none ships: nothing is kept or read. */
  publicKey: Uint8Array | null;
  /** Where the index is read from, in order. */
  sources: readonly IndexSource[];
  /** The largest index read, in bytes. */
  indexMaxBytes: number;
  /** Reads one file of the catalogue (hosts, limits and seams already given). */
  fetch(url: string, maxBytes: number): Promise<DownloadResult>;
  /** Checks an index's signature, version and shape. */
  check(bytes: Uint8Array, signature: string, key: Uint8Array): SignedIndexCheck<T>;
  /** The index's newest date, to refuse an older one than the kept. */
  updated(index: T): string | null;
  words: SignedIndexWords;
  /** Called when a newer good index replaced the kept one. */
  onAccepted?(index: T): void;
}

/** A signed index read from the catalogue's hosts and kept on disk. */
export interface SignedIndex<T> {
  /** The kept index, checked again with the key; `null` when there is none or it fails. */
  kept(): Promise<T | null>;
  /** Reads the index from the hosts in order; the kept one is replaced only by a newer good one. */
  readRemote(key: Uint8Array): Promise<SignedIndexOutcome>;
}

/** Writes a file through a temporary one, so a reader never sees half of it. */
export async function writeAtomically(path: string, data: string | Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, data);
  await rename(temporary, path);
}

/**
 * A signed index (ADR 0137 D8; ADR 0161 D1 as found, D-m): read from each host in order until one
 * answers, checked with the one key, kept when it is good and not older than the kept one. With
 * a good index kept, a fresh index whose signature does not match is `updating` (the raw host's
 * cache can pair an index with an older signature for a few minutes), not refused; a host that
 * asks the app to wait (429) reads as offline.
 */
export function createSignedIndex<T>(deps: SignedIndexDeps<T>): SignedIndex<T> {
  let kept: T | null | undefined;

  const keptIndex = async (): Promise<T | null> => {
    if (kept !== undefined) return kept;
    const key = deps.publicKey;
    if (key === null) {
      kept = null;
      return null;
    }
    try {
      const [bytes, signature] = await Promise.all([
        readFile(join(deps.dir, INDEX_FILE)),
        readFile(join(deps.dir, SIGNATURE_FILE), 'utf8'),
      ]);
      const check = deps.check(new Uint8Array(bytes), signature, key);
      kept = check.ok ? check.index : null;
    } catch {
      kept = null;
    }
    return kept;
  };

  const failed = (answer: DownloadResult): SignedIndexOutcome =>
    isOfflineFailure(answer)
      ? { state: 'offline', message: deps.words.offline }
      : { state: 'refused', message: deps.words.refused };

  /** One host: `accepted` when its index replaced the kept one. */
  const fromSource = async (
    source: IndexSource,
    key: Uint8Array,
  ): Promise<SignedIndexOutcome & { final: boolean }> => {
    const indexAnswer = await deps.fetch(source.indexUrl, deps.indexMaxBytes);
    if (!indexAnswer.ok) return { ...failed(indexAnswer), final: false };
    const signatureAnswer = await deps.fetch(source.signatureUrl, CATALOGUE_SIGNATURE_MAX_BYTES);
    if (!signatureAnswer.ok) return { ...failed(signatureAnswer), final: false };
    let signature: string;
    try {
      signature = new TextDecoder('utf-8', { fatal: true }).decode(signatureAnswer.bytes);
    } catch {
      return { state: 'refused', message: deps.words.refused, final: false };
    }
    const check = deps.check(indexAnswer.bytes, signature, key);
    if (!check.ok) {
      if (check.reason === 'signature' && (await keptIndex()) !== null) {
        return { state: 'updating', message: deps.words.updating, final: false };
      }
      return {
        state: 'refused',
        message: check.reason === 'version' ? deps.words.unknownVersion : deps.words.refused,
        final: false,
      };
    }
    const before = await keptIndex();
    const beforeDate = before === null ? null : deps.updated(before);
    const freshDate = deps.updated(check.index);
    if (before !== null && beforeDate !== null && (freshDate === null || freshDate < beforeDate)) {
      return { state: 'refused', message: deps.words.older, final: true };
    }
    await writeAtomically(join(deps.dir, INDEX_FILE), indexAnswer.bytes);
    await writeAtomically(join(deps.dir, SIGNATURE_FILE), signature);
    kept = check.index;
    deps.onAccepted?.(check.index);
    return { state: 'ok', message: null, final: true };
  };

  return {
    kept: keptIndex,
    async readRemote(key) {
      let first: SignedIndexOutcome | null = null;
      for (const source of deps.sources) {
        const { final, ...outcome } = await fromSource(source, key);
        if (final) return outcome;
        first ??= outcome;
      }
      return first ?? { state: 'offline', message: deps.words.offline };
    },
  };
}

/**
 * The catalogue.
 *
 * @param deps - The MSM home, the key, the plugin service and test seams.
 */
export function createPluginCatalogue(deps: PluginCatalogueDeps): PluginCatalogue {
  const dir = join(deps.msmHome, CATALOGUE_DIR);
  const now = deps.now ?? (() => new Date());
  const baseUrl = deps.baseUrls?.[0] ?? deps.baseUrl ?? CATALOGUE_BASE_URL;
  const sources: IndexSource[] =
    deps.indexUrl !== undefined && deps.signatureUrl !== undefined
      ? [{ indexUrl: deps.indexUrl, signatureUrl: deps.signatureUrl }]
      : indexSources(
          deps.baseUrls ?? (deps.baseUrl === undefined ? CATALOGUE_BASE_URLS : [deps.baseUrl]),
        );
  const hosts = deps.hosts ?? CATALOGUE_HOSTS;
  const apiSupported = deps.apiSupported ?? apiRangeSupported;
  const network = deps.network !== false;
  const download: CatalogueDownload = deps.download ?? downloadHttps;
  const seams = {
    ...(deps.resolve === undefined ? {} : { resolve: deps.resolve }),
    ...(deps.isForbiddenAddress === undefined
      ? {}
      : { isForbiddenAddress: deps.isForbiddenAddress }),
    ...(deps.ca === undefined ? {} : { ca: deps.ca }),
  };
  const fromCatalogue = (url: string, maxBytes: number) =>
    download(url, {
      maxBytes,
      timeoutMs: CATALOGUE_TIMEOUT_MS,
      hosts,
      userAgent: CATALOGUE_USER_AGENT,
      ...seams,
    });

  const pictures = new Map<string, string | null>();
  const signedIndex = createSignedIndex<CatalogueIndex>({
    dir,
    publicKey: deps.publicKey,
    sources,
    indexMaxBytes: CATALOGUE_INDEX_MAX_BYTES,
    fetch: fromCatalogue,
    check: checkIndex,
    updated: (index) => index.updated,
    words: CATALOGUE_WORDS,
    onAccepted: () => pictures.clear(),
  });

  // One read of the network at a time.
  let queue: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  const readState = async (): Promise<CatalogueState> => {
    try {
      const json = JSON.parse(await readFile(join(dir, STATE_FILE), 'utf8')) as Partial<
        Record<keyof CatalogueState, unknown>
      >;
      const time = (value: unknown): string | null =>
        typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null;
      return {
        lookForUpdates: json.lookForUpdates !== false,
        checkedAt: time(json.checkedAt),
        triedAt: time(json.triedAt),
      };
    } catch {
      return { ...DEFAULT_STATE };
    }
  };

  const writeState = (state: CatalogueState): Promise<void> =>
    writeAtomically(
      join(dir, STATE_FILE),
      `${JSON.stringify(
        {
          checkedAt: state.checkedAt,
          lookForUpdates: state.lookForUpdates,
          triedAt: state.triedAt,
        },
        null,
        2,
      )}\n`,
    );

  const keptIndex = signedIndex.kept;

  const due = (state: CatalogueState, refresh: CatalogueRefresh, at: number): boolean => {
    if (refresh === 'never') return false;
    const tried = state.triedAt === null ? null : Date.parse(state.triedAt);
    if (refresh === 'open') return tried === null || at - tried >= CATALOGUE_OPEN_REFRESH_MS;
    return state.lookForUpdates && (tried === null || at - tried >= CATALOGUE_CHECK_INTERVAL_MS);
  };

  const view = (refresh: CatalogueRefresh): Promise<CatalogueView> =>
    exclusive(async () => {
      const state = await readState();
      const key = deps.publicKey;
      if (key === null) {
        return {
          open: false,
          state: 'not-open',
          message: CATALOGUE_WORDS.notOpen,
          lookForUpdates: state.lookForUpdates,
          checkedAt: null,
          index: null,
        };
      }
      const at = now();
      let outcome: { state: CatalogueView['state']; message: string | null } | null = null;
      if (due(state, refresh, at.getTime())) {
        if (!network) {
          outcome = { state: 'offline', message: CATALOGUE_WORDS.offline };
        } else {
          outcome = await signedIndex.readRemote(key);
          state.triedAt = at.toISOString();
          if (outcome.state === 'ok') state.checkedAt = at.toISOString();
          await writeState(state);
        }
      }
      const index = await keptIndex();
      if (outcome === null) {
        outcome =
          index === null
            ? { state: 'not-checked', message: CATALOGUE_WORDS.notChecked }
            : { state: 'ok', message: null };
      }
      return {
        open: true,
        state: outcome.state,
        message: outcome.message,
        lookForUpdates: state.lookForUpdates,
        checkedAt: index === null ? null : state.checkedAt,
        index,
      };
    });

  const refuse = (message: string, code: string = PluginProblemCodes.refused) => ({
    ok: false as const,
    code,
    message,
  });

  const stage = async (id: string, version: string): Promise<StagePluginResult> => {
    if (deps.publicKey === null) return refuse(CATALOGUE_WORDS.notOpen);
    const index = await keptIndex();
    const plugin = index?.plugins.find((entry) => entry.id === id);
    const listed = plugin?.versions.find((entry) => entry.version === version);
    if (index === null || plugin === undefined || listed === undefined) {
      return refuse(CATALOGUE_WORDS.notListed);
    }
    const recall = index.recalled.find(
      (line) => line.id === id && (line.version === '*' || line.version === version),
    );
    if (recall !== undefined) {
      return refuse(
        `MCSuperMods turned this version off: ${recall.reason}`,
        PluginProblemCodes.recalled,
      );
    }
    if (!apiSupported(listed.api)) {
      return refuse(CATALOGUE_WORDS.needsNewer, PluginProblemCodes.apiIncompatible);
    }
    if (listed.checked?.works === false) {
      return refuse(doesNotWorkWords(listed.checked.msm));
    }
    if (!network) return refuse(CATALOGUE_WORDS.offline, PluginProblemCodes.unavailable);
    const answer = await download(listed.url, {
      maxBytes: Math.min(listed.size, PLUGIN_PACKAGE_MAX_BYTES),
      timeoutMs: PACKAGE_DOWNLOAD_TIMEOUT_MS,
      hosts: null,
      userAgent: CATALOGUE_USER_AGENT,
      ...seams,
    });
    if (!answer.ok) {
      return answer.failure === 'unreachable' || answer.failure === 'timeout'
        ? refuse(CATALOGUE_WORDS.offline, PluginProblemCodes.unavailable)
        : refuse(
            answer.failure === 'too-large'
              ? CATALOGUE_WORDS.wrongFile
              : `The plugin could not be downloaded. ${answer.message}`,
            PluginProblemCodes.packageInvalid,
          );
    }
    // The size and the SHA-256 the review saw, before anything reads the package.
    if (answer.bytes.byteLength !== listed.size) {
      return refuse(CATALOGUE_WORDS.wrongFile, PluginProblemCodes.packageInvalid);
    }
    const installer = deps.installer();
    const result = await installer.stageBytes(answer.bytes, `${id}-${version}.msmplugin`, {
      source: 'catalogue',
      sourceUrl: listed.url,
      expectedSha256: listed.sha256,
    });
    if (!result.ok) return result;
    const manifest = result.staged.manifest;
    if (manifest.id !== id || manifest.version !== version) {
      await installer.discardStaged(result.staged.stageId);
      return refuse(CATALOGUE_WORDS.wrongFile, PluginProblemCodes.packageInvalid);
    }
    return result;
  };

  const stageLink = async (url: string): Promise<StagePluginResult> => {
    const problem = downloadUrlProblem(url.trim(), null);
    if (problem !== null) return refuse(problem, PluginProblemCodes.packageInvalid);
    if (!network) return refuse(CATALOGUE_WORDS.offline, PluginProblemCodes.unavailable);
    const answer = await download(url.trim(), {
      maxBytes: PLUGIN_PACKAGE_MAX_BYTES,
      timeoutMs: PACKAGE_DOWNLOAD_TIMEOUT_MS,
      hosts: null,
      userAgent: CATALOGUE_USER_AGENT,
      ...seams,
    });
    if (!answer.ok) {
      return refuse(
        answer.failure === 'unreachable' || answer.failure === 'timeout'
          ? `It could not be downloaded: you may be offline, or the address may be wrong. ${answer.message}`
          : `It could not be downloaded. ${answer.message}`,
        PluginProblemCodes.packageInvalid,
      );
    }
    const last = new URL(answer.url).pathname.split('/').pop() ?? '';
    const fileName = /^[A-Za-z0-9._-]{1,200}$/.test(last) ? last : 'plugin.msmplugin';
    return deps.installer().stageBytes(answer.bytes, fileName, {
      source: 'link',
      sourceUrl: url.trim(),
    });
  };

  const picture = async (id: string, path: string): Promise<string | null> => {
    const index = await keptIndex();
    const plugin = index?.plugins.find((entry) => entry.id === id);
    if (plugin === undefined || !plugin.pictures.includes(path) || !path.startsWith(`${id}/`)) {
      return null;
    }
    const held = pictures.get(path);
    if (held !== undefined) return held;
    if (!network) return null;
    const answer = await fromCatalogue(`${baseUrl}${path}`, CATALOGUE_PICTURE_MAX_BYTES);
    const png = answer.ok ? answer.bytes : null;
    const ok =
      png !== null &&
      png.byteLength > 24 &&
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, at) => png[at] === byte);
    const value = ok && png !== null ? Buffer.from(png).toString('base64') : null;
    // Failures that may pass (offline) are not remembered.
    if (value !== null || answer.ok) pictures.set(path, value);
    return value;
  };

  return {
    view,
    picture,
    stage,
    stageLink,
    async setLookForUpdates(on) {
      await exclusive(async () => {
        const state = await readState();
        state.lookForUpdates = on;
        await writeState(state);
      });
    },
    async recalls() {
      const index = await keptIndex();
      return index?.recalled ?? [];
    },
  };
}
