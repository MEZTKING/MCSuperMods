/**
 * The catalogue's review of a pull request (ADR 0137 D9): what the pull request changes in the
 * community repository's `plugins/` folder, whether its author may change it, and, when a
 * fetcher is given (in CI only), each new version's package downloaded, its size and SHA-256
 * checked, read by main's own package reader, checked by `msm-plugin check` (the kit's
 * `checkPlugin`) and started in the kit's test host. It writes the summary a maintainer reads:
 * what each plugin adds, what it may do, what changed since the version before and whether it
 * asks for more.
 *
 * Each finding is an `error` (the pull request is refused), `review` (a maintainer approves it)
 * or a `note`. The verdict follows the worst: `refused`, `review`, or `auto` (it may merge by
 * itself; ADR 0137 question 1: a version that asks for the same or less). Only the data stage
 * (the files of the pull request, compared with the base) may ask for a maintainer; the package
 * stage only refuses or notes, so the merge job, which never runs a plugin, reaches the same
 * verdict from the data alone once the full check has passed.
 *
 * @packageDocumentation
 */

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { type PluginManifest, type PluginPermission, validateManifest } from '@msm/plugin-api';
import {
  PluginPackageError,
  readPluginPackage,
  sha256Hex,
} from '../../../app/src/main/platform/plugin-packages.ts';
import {
  capabilityLines,
  permissionLines,
} from '../../../app/src/renderer/src/components/plugins/permission-words.ts';
import {
  type CheckProblem,
  checkPlugin,
  createTestHost,
  looksLikeId,
  type PluginDescription,
} from '../../../packages/plugin-kit/src/index.ts';
import {
  type CatalogueEntry,
  CatalogueFormatError,
  type CatalogueVersion,
  canonicalJson,
  compareVersions,
  ENTRY_FILE,
  INDEX_FILE,
  idNamespace,
  isHttpsUrl,
  MAINTAINERS_FILE,
  megabytes,
  normalisePermissions,
  OPEN_LICENCES,
  PACKAGE_MAX_BYTES,
  PICTURES_DIR,
  PLUGINS_DIR,
  permissionsAdded,
  permissionText,
  RECALLED_FILE,
  readEntry,
  readMaintainers,
  readRecalled,
  SIGNATURE_FILE,
  sameLogin,
  samePermissions,
} from './format.ts';
import { type Catalogue, pluginOfPath, type RepoFiles, readCatalogue, textOf } from './index.ts';

// ---- Results ----------------------------------------------------------------------------------

/** How much a finding matters. */
export type Severity = 'error' | 'review' | 'note';

/** What the pull request may do: be refused, wait for a maintainer, or merge by itself. */
export type Verdict = 'refused' | 'review' | 'auto';

/** One thing the check found. */
export interface Finding {
  severity: Severity;
  /** A `catalogue.*` code (the README lists them). */
  code: string;
  /** What, in a sentence. */
  message: string;
  /** The plugin it is about. */
  plugin?: string;
  /** The version it is about. */
  version?: string;
}

/** What a downloaded package was found to hold. */
export interface PackageReview {
  /** Its SHA-256, as checked. */
  sha256: string;
  /** Its size. */
  size: number;
  /** Each file's SHA-256 by path. */
  files: Record<string, string>;
  /** Each point's entries by their id, as the plugin described itself in the kit's host. */
  contributions: Record<string, string[]>;
  /** The check's problems (`msm-plugin check`). */
  kit: CheckProblem[];
  /** Whether it started in the kit's host. */
  loaded: boolean;
  /** Whether each kind a player sees or hears has a live view, as the check found. */
  livePreview: boolean;
}

/** What changed from the version before, when both packages were read. */
export interface PackageChanges {
  added: string[];
  removed: string[];
  changed: string[];
  contributionsAdded: string[];
  contributionsRemoved: string[];
}

/** One new version under review. */
export interface VersionReview {
  version: CatalogueVersion;
  /** The version before it, when there is one. */
  previous: CatalogueVersion | null;
  /** The permissions it asks for that the version before did not. */
  added: PluginPermission[];
  /** The permissions the version before had that it drops. */
  dropped: PluginPermission[];
  /** The package, when the run downloaded it. */
  package: PackageReview | null;
  /** The changes from the version before's package, when both were read. */
  changes: PackageChanges | null;
}

/** One plugin the pull request touches. */
export interface PluginReview {
  id: string;
  /** `new`, `update` (new versions), `listing` (only its words or pictures) or `removed`. */
  kind: 'new' | 'update' | 'listing' | 'removed';
  /** Its entry after the pull request (before it, when removed). */
  entry: CatalogueEntry | null;
  /** The listing's fields that changed. */
  listingChanges: string[];
  versions: VersionReview[];
}

/** The review of a pull request. */
export interface CheckResult {
  verdict: Verdict;
  findings: Finding[];
  plugins: PluginReview[];
  /** Whether the packages were downloaded and checked (CI), or only the files read. */
  packagesChecked: boolean;
  /** The summary a maintainer reads, Markdown. */
  summary: string;
}

/**
 * Fetches a URL as `fetch` does (the CI passes the global `fetch`; tests pass a function that
 * answers from fixture files). It must follow redirects and honour the signal.
 */
export type Fetcher = (
  url: string,
  init: { signal: AbortSignal; redirect: 'follow' },
) => Promise<Response>;

/** A package that could not be fetched or was not what its entry says. */
export class PackageDownloadError extends Error {
  /** The finding's code. */
  readonly code: string;

  /** @param code - The finding's code. @param message - What happened. */
  constructor(code: string, message: string) {
    super(message);
    this.name = 'PackageDownloadError';
    this.code = code;
  }
}

// ---- Downloading (CI only) --------------------------------------------------------------------

/**
 * Downloads a version's package and checks it is the one its entry names: no larger than
 * `expected.size` (refused unread when that is past the catalogue's limit, and stopped as soon
 * as the download passes it), exactly that size, and with that SHA-256.
 *
 * @throws {@link PackageDownloadError} with the code `catalogue.download-failed`,
 * `catalogue.package-too-large`, `catalogue.size-differs` or `catalogue.hash-differs`.
 */
export async function downloadPackage(
  url: string,
  expected: { size: number; sha256: string },
  fetcher: Fetcher,
  options: { maxBytes?: number; timeoutMs?: number } = {},
): Promise<Uint8Array> {
  const maxBytes = options.maxBytes ?? PACKAGE_MAX_BYTES;
  if (!isHttpsUrl(url)) {
    throw new PackageDownloadError('catalogue.download-failed', `${url} is not an https: URL.`);
  }
  if (expected.size > maxBytes) {
    throw new PackageDownloadError(
      'catalogue.package-too-large',
      `The package is ${expected.size} bytes; the catalogue lists packages of at most ${maxBytes} bytes (${megabytes(maxBytes)}).`,
    );
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 120_000);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    let response: Response;
    try {
      response = await fetcher(url, { signal: controller.signal, redirect: 'follow' });
    } catch (error) {
      throw new PackageDownloadError(
        'catalogue.download-failed',
        `${url} could not be downloaded: ${(error as Error).message}`,
      );
    }
    if (!response.ok) {
      throw new PackageDownloadError(
        'catalogue.download-failed',
        `${url} answered ${response.status}.`,
      );
    }
    if (response.url !== '' && !response.url.startsWith('https:')) {
      throw new PackageDownloadError(
        'catalogue.download-failed',
        `${url} sent the download to ${response.url}, which is not https:.`,
      );
    }
    const limit = expected.size;
    // The size the entry states is at most the limit (checked above), so it is the bound.
    const tooBig = (): PackageDownloadError =>
      new PackageDownloadError(
        'catalogue.size-differs',
        `The package is larger than the ${expected.size} bytes its entry says; the download was stopped.`,
      );
    const announced = Number(response.headers.get('content-length') ?? Number.NaN);
    if (Number.isFinite(announced) && announced > limit) throw tooBig();
    const reader = response.body?.getReader();
    if (reader !== undefined) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > limit) {
          await reader.cancel().catch(() => undefined);
          throw tooBig();
        }
        chunks.push(value);
      }
    }
  } finally {
    clearTimeout(timer);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (total !== expected.size) {
    throw new PackageDownloadError(
      'catalogue.size-differs',
      `The package is ${total} bytes; its entry says ${expected.size}.`,
    );
  }
  const hash = sha256Hex(bytes);
  if (hash !== expected.sha256) {
    throw new PackageDownloadError(
      'catalogue.hash-differs',
      `The package's SHA-256 is ${hash}; its entry says ${expected.sha256}. The file at the URL is not the one that was listed.`,
    );
  }
  return bytes;
}

// ---- Reading a package --------------------------------------------------------------------------

/** A package read and checked: its manifest, files and what the kit made of it. */
interface ReadPackage {
  manifest: PluginManifest;
  review: PackageReview;
}

/** The key that names a point's entry: its id, kind, name, code or command. */
function entryKey(data: Record<string, unknown>, index: number): string {
  for (const field of ['id', 'kind', 'name', 'code', 'command', 'title']) {
    const value = data[field];
    if (typeof value === 'string' && value !== '') return value;
  }
  return `#${index + 1}`;
}

/** Each point's entries, by key, from a plugin's description. */
function contributionsOf(description: PluginDescription): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const point of Object.keys(description.contributes).sort()) {
    const entries = description.contributes[point] ?? [];
    if (entries.length > 0) out[point] = entries.map((entry, i) => entryKey(entry.data, i));
  }
  return out;
}

/** A plugin started in the kit's test host: its description, or why it did not start. */
async function loadInHost(
  code: string,
  filename: string,
  manifest: PluginManifest,
  timeoutMs: number,
): Promise<{ description: PluginDescription | null; problem: string | null; denied: string[] }> {
  let host: ReturnType<typeof createTestHost>;
  try {
    host = createTestHost({ code, filename }, { manifest });
  } catch (error) {
    return { description: null, problem: (error as Error).message, denied: [] };
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const description = await Promise.race([
      host.ready,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`it did not start in ${timeoutMs} ms`)),
          timeoutMs,
        );
      }),
    ]);
    const denied = host.calls
      .filter((call) => call.outcome === 'plugin.permission-denied')
      .map((call) => call.name);
    return { description, problem: null, denied };
  } catch (error) {
    return { description: null, problem: (error as Error).message, denied: [] };
  } finally {
    clearTimeout(timer);
    host.terminate();
  }
}

/**
 * Reads a package as the app will (main's reader), checks it with `msm-plugin check` in a
 * folder of its own, and starts it in the kit's host.
 *
 * @throws {@link PackageDownloadError} (`catalogue.package-invalid`) when main would refuse it.
 */
export async function readPackage(
  bytes: Uint8Array,
  options: { loadTimeoutMs?: number } = {},
): Promise<ReadPackage & { problems: string[] }> {
  let read: ReturnType<typeof readPluginPackage>;
  try {
    read = readPluginPackage(bytes);
  } catch (error) {
    const message = error instanceof PluginPackageError ? error.message : String(error);
    throw new PackageDownloadError('catalogue.package-invalid', `The app refuses it: ${message}`);
  }
  const manifestBytes = read.files.get('msm-plugin.json') ?? new Uint8Array();
  const validated = validateManifest(JSON.parse(new TextDecoder().decode(manifestBytes)));
  if (!validated.ok) {
    throw new PackageDownloadError(
      'catalogue.package-invalid',
      `Its msm-plugin.json is refused: ${validated.problems.map((p) => p.message).join(' ')}`,
    );
  }
  const manifest = validated.manifest;
  const folder = await mkdtemp(join(tmpdir(), 'msm-catalogue-'));
  const problems: string[] = [];
  try {
    const files: Record<string, string> = {};
    for (const [path, content] of read.files) {
      files[path] = sha256Hex(content);
      const target = join(folder, ...path.split('/'));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content);
    }
    const report = checkPlugin({ folder });
    const main = read.files.get(manifest.main);
    const loaded =
      main === undefined
        ? { description: null, problem: `it has no ${manifest.main}`, denied: [] }
        : await loadInHost(
            new TextDecoder().decode(main),
            manifest.main,
            manifest,
            options.loadTimeoutMs ?? 10_000,
          );
    if (loaded.problem !== null)
      problems.push(`It did not start in the kit's host: ${loaded.problem}`);
    for (const call of loaded.denied) {
      problems.push(`While starting it called ${call} without the permission.`);
    }
    return {
      manifest,
      problems,
      review: {
        sha256: read.sha256,
        size: read.packedBytes,
        files,
        contributions: loaded.description === null ? {} : contributionsOf(loaded.description),
        kit: report.problems,
        loaded: loaded.description !== null,
        livePreview: !report.problems.some((problem) => problem.code === 'kit.no-live-view'),
      },
    };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/**
 * The version entry of a package, for its maker to put in `plugin.json` (the `describe`
 * command): every field the check compares with the package, from the package itself.
 */
export async function describePackage(
  bytes: Uint8Array,
  listing: { url: string; changelog: string; date: string },
): Promise<CatalogueVersion> {
  const { manifest, review } = await readPackage(bytes);
  return {
    version: manifest.version,
    url: listing.url,
    sha256: review.sha256,
    size: review.size,
    api: manifest.apiVersion,
    permissions: normalisePermissions(
      manifest.manifestVersion === 2 ? (manifest.permissions ?? []) : [],
    ),
    capabilities: [...manifest.capabilities].sort(),
    experimental: manifest.manifestVersion === 2 ? [...(manifest.experimental ?? [])].sort() : [],
    livePreview: review.livePreview,
    changelog: listing.changelog,
    date: listing.date,
  };
}

// ---- The data stage -----------------------------------------------------------------------------

const same = (a: Uint8Array | undefined, b: Uint8Array | undefined): boolean =>
  a !== undefined && b !== undefined && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

/** The paths that differ between two trees. */
export function changedPaths(base: RepoFiles, head: RepoFiles): string[] {
  const paths = new Set<string>([...base.keys(), ...head.keys()]);
  return [...paths].filter((path) => !same(base.get(path), head.get(path))).sort();
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const isPng = (bytes: Uint8Array): boolean => PNG_SIGNATURE.every((byte, i) => bytes[i] === byte);

/** The fields of an entry a reader of the catalogue sees, beside its versions. */
const LISTING_FIELDS = ['name', 'sentence', 'author', 'source', 'licence', 'pictures'] as const;

/** Options of {@link checkPullRequest}. */
export interface CheckOptions {
  /** The repository before the pull request (its base branch). */
  base: RepoFiles;
  /** The repository with the pull request. */
  head: RepoFiles;
  /** The GitHub account that opened the pull request. */
  author: string;
  /** Downloads packages (CI only); without one only the files are checked. */
  fetcher?: Fetcher | null;
  /** The catalogue's package limit (default the app's, 20 MB). */
  maxPackageBytes?: number;
  /** How long a plugin may take to start in the kit's host (default 10 s). */
  loadTimeoutMs?: number;
}

/**
 * Reviews a pull request to the community repository.
 *
 * @returns The verdict, every finding, each plugin's review and the summary.
 */
export async function checkPullRequest(options: CheckOptions): Promise<CheckResult> {
  const { base, head, author } = options;
  const maxBytes = options.maxPackageBytes ?? PACKAGE_MAX_BYTES;
  const findings: Finding[] = [];
  const add = (
    severity: Severity,
    code: string,
    message: string,
    about: { plugin?: string; version?: string } = {},
  ): void => {
    findings.push({ severity, code, message, ...about });
  };

  let baseCatalogue: Catalogue;
  try {
    baseCatalogue = readCatalogue(base);
  } catch (error) {
    add(
      'error',
      'catalogue.base-invalid',
      `The base branch's catalogue cannot be read (${(error as Error).message}); a maintainer fixes it first.`,
    );
    return finish(findings, [], false);
  }
  const maintainers = baseCatalogue.maintainers?.maintainers ?? [];
  const isMaintainer = maintainers.some((login) => sameLogin(login, author));
  const baseEntries = new Map(baseCatalogue.entries.map((entry) => [entry.id, entry]));

  // ---- Which files changed, and may this author change them ----
  const touched = new Map<string, string[]>();
  for (const path of changedPaths(base, head)) {
    const parts = path.split('/');
    if (parts[0] !== PLUGINS_DIR) {
      add(
        'review',
        'catalogue.outside-plugins',
        `${path} is outside ${PLUGINS_DIR}/; a maintainer reviews it.`,
      );
      continue;
    }
    if (parts.length === 2) {
      const name = parts[1] ?? '';
      if (name === INDEX_FILE || name === SIGNATURE_FILE) {
        add(
          'error',
          'catalogue.index-by-hand',
          `${path} is written and signed only by the catalogue's workflow; leave it out of the pull request.`,
        );
      } else if (isMaintainer) {
        add('review', 'catalogue.maintainers-only', `${path} changes; a maintainer reviews it.`);
        checkMaintainerFile(path, head, add);
      } else {
        add(
          'error',
          'catalogue.maintainers-only',
          `${path} is changed only by a maintainer (${maintainers.join(', ') || 'none named'}).`,
        );
      }
      continue;
    }
    const id = pluginOfPath(path) ?? '';
    const inside = parts.slice(2).join('/');
    if (inside !== ENTRY_FILE && !(parts.length === 4 && parts[2] === PICTURES_DIR)) {
      add(
        'error',
        'catalogue.file-not-allowed',
        `${path}: a plugin's folder holds only ${ENTRY_FILE} and ${PICTURES_DIR}/<name>.png.`,
        { plugin: id },
      );
      continue;
    }
    touched.set(id, [...(touched.get(id) ?? []), path]);
  }

  // ---- Each plugin ----
  const plugins: PluginReview[] = [];
  for (const id of [...touched.keys()].sort()) {
    const entryPath = `${PLUGINS_DIR}/${id}/${ENTRY_FILE}`;
    const before = baseEntries.get(id) ?? null;
    const headBytes = head.get(entryPath);
    const about = { plugin: id };
    if (headBytes === undefined) {
      if (before === null) {
        add(
          'error',
          'catalogue.file-not-allowed',
          `${id} has pictures but no ${ENTRY_FILE}.`,
          about,
        );
      } else if (sameLogin(before.owner, author) || isMaintainer) {
        add(
          'review',
          'catalogue.plugin-removed',
          `${id} leaves the catalogue; people who have it keep it. A maintainer approves.`,
          about,
        );
        plugins.push({ id, kind: 'removed', entry: before, listingChanges: [], versions: [] });
      } else {
        add(
          'error',
          'catalogue.not-owner',
          `${id} belongs to ${before.owner}; ${author} cannot remove it.`,
          about,
        );
      }
      continue;
    }
    let after: CatalogueEntry;
    try {
      after = readEntry(entryPath, textOf(entryPath, headBytes));
      if (after.id !== id) {
        throw new CatalogueFormatError(
          `${entryPath} says its id is ${after.id}; its folder is ${id}.`,
        );
      }
    } catch (error) {
      add('error', 'catalogue.entry-invalid', (error as Error).message, about);
      continue;
    }

    // Who owns it.
    if (before === null) {
      const namespace = idNamespace(id);
      const holder = baseCatalogue.entries.find(
        (other) => idNamespace(other.id) === namespace && !sameLogin(other.owner, after.owner),
      );
      if (holder !== undefined) {
        add(
          'error',
          'catalogue.id-taken',
          `The namespace ${namespace} belongs to ${holder.owner}, who listed ${holder.id} first; choose an id of your own.`,
          about,
        );
      }
      if (!sameLogin(after.owner, author)) {
        if (isMaintainer) {
          add(
            'review',
            'catalogue.owner-other',
            `${author} adds ${id} for ${after.owner}; a maintainer approves.`,
            about,
          );
        } else {
          add(
            'error',
            'catalogue.not-owner',
            `${id} names ${after.owner} as its owner, but ${author} opened this pull request; the owner is the account that adds a plugin.`,
            about,
          );
        }
      }
      add(
        'review',
        'catalogue.new-plugin',
        `${id} is new; a maintainer approves each new plugin.`,
        about,
      );
    } else {
      if (!sameLogin(before.owner, author)) {
        if (isMaintainer) {
          add(
            'review',
            'catalogue.maintainer-change',
            `${author} changes ${id}, which belongs to ${before.owner}; a maintainer approves.`,
            about,
          );
        } else {
          add(
            'error',
            'catalogue.not-owner',
            `${id} belongs to ${before.owner}, the account that added it; ${author} cannot change it.`,
            about,
          );
        }
      }
      if (!sameLogin(before.owner, after.owner)) {
        add(
          sameLogin(before.owner, author) || isMaintainer ? 'review' : 'error',
          'catalogue.owner-changed',
          `${id} moves from ${before.owner} to ${after.owner}; a maintainer approves.`,
          about,
        );
      }
    }

    // What it lists.
    const listingChanges =
      before === null
        ? []
        : LISTING_FIELDS.filter(
            (field) => canonicalJson(before[field]) !== canonicalJson(after[field]),
          );
    for (const picture of after.pictures) {
      const path = `${PLUGINS_DIR}/${id}/${picture}`;
      const bytes = head.get(path);
      if (before !== null && !same(bytes, base.get(path)) && !listingChanges.includes('pictures')) {
        listingChanges.push('pictures');
      }
      if (bytes === undefined) {
        add('error', 'catalogue.picture-invalid', `${picture} is not in ${id}'s folder.`, about);
      } else if (!isPng(bytes) || bytes.byteLength > 512 * 1024) {
        add(
          'error',
          'catalogue.picture-invalid',
          `${picture} must be a PNG of at most 512 KB.`,
          about,
        );
      }
    }
    for (const path of touched.get(id) ?? []) {
      const picture = path.split('/').slice(2).join('/');
      if (picture !== ENTRY_FILE && head.has(path) && !after.pictures.includes(picture)) {
        add(
          'error',
          'catalogue.file-not-allowed',
          `${path} is not one of the pictures ${ENTRY_FILE} names.`,
          about,
        );
      }
    }
    if (listingChanges.length > 0) {
      add(
        'review',
        'catalogue.listing-changed',
        `${id} changes its ${listingChanges.join(', ')}; a maintainer approves what people read.`,
        about,
      );
    }
    if (
      (before === null || listingChanges.includes('licence')) &&
      !OPEN_LICENCES.has(after.licence)
    ) {
      add(
        'review',
        'catalogue.licence-unknown',
        `${after.licence} is not a licence the catalogue knows as open; a maintainer checks it (only free plugins with their source open are listed).`,
        about,
      );
    }
    for (const field of ['name', 'sentence'] as const) {
      if (looksLikeId(after[field])) {
        add('note', 'catalogue.words', `Its ${field} reads like an id; use plain words.`, about);
      }
    }

    // Its versions.
    const oldVersions = new Map((before?.versions ?? []).map((v) => [v.version, v]));
    for (const old of oldVersions.values()) {
      const now = after.versions.find((v) => v.version === old.version);
      if (now === undefined) {
        add(
          'review',
          'catalogue.version-removed',
          `${old.version} leaves the listing; to stop people using it, recall it instead.`,
          { ...about, version: old.version },
        );
      } else if (canonicalJson(now) !== canonicalJson(old)) {
        add(
          'error',
          'catalogue.version-changed',
          `${old.version} is already listed and cannot change; publish a new version.`,
          { ...about, version: old.version },
        );
      }
    }
    const sorted = [...after.versions].sort((a, b) => compareVersions(a.version, b.version));
    const newestBefore = [...oldVersions.values()].sort((a, b) =>
      compareVersions(b.version, a.version),
    )[0];
    const reviews: VersionReview[] = [];
    for (const [index, version] of sorted.entries()) {
      if (oldVersions.has(version.version)) continue;
      const at = { ...about, version: version.version };
      if (
        newestBefore !== undefined &&
        compareVersions(version.version, newestBefore.version) <= 0
      ) {
        add(
          'error',
          'catalogue.version-order',
          `${version.version} is not newer than ${newestBefore.version}, the newest listed.`,
          at,
        );
      }
      if (version.size > maxBytes) {
        add(
          'error',
          'catalogue.package-too-large',
          `The package is ${version.size} bytes; the catalogue lists packages of at most ${maxBytes} bytes (${megabytes(maxBytes)}).`,
          at,
        );
      }
      const previous = index > 0 ? (sorted[index - 1] ?? null) : null;
      const added =
        previous === null ? [] : permissionsAdded(version.permissions, previous.permissions);
      const dropped =
        previous === null ? [] : permissionsAdded(previous.permissions, version.permissions);
      if (added.length > 0) {
        add(
          'review',
          'catalogue.permissions-grown',
          `${version.version} asks for more than ${previous?.version}: ${added.map(permissionText).join(', ')}. A maintainer approves.`,
          at,
        );
      }
      reviews.push({ version, previous, added, dropped, package: null, changes: null });
    }
    const kind = before === null ? 'new' : reviews.length > 0 ? 'update' : 'listing';
    plugins.push({ id, kind, entry: after, listingChanges, versions: reviews });
  }

  // ---- The packages (CI only) ----
  const fetcher = options.fetcher ?? null;
  if (fetcher !== null) {
    for (const plugin of plugins) {
      for (const review of plugin.versions) {
        const at = { plugin: plugin.id, version: review.version.version };
        if (
          findings.some(
            (f) => f.severity === 'error' && f.plugin === plugin.id && f.version === at.version,
          )
        ) {
          continue;
        }
        await reviewPackage(plugin, review, fetcher, maxBytes, options.loadTimeoutMs, add, at);
      }
    }
  }
  return finish(findings, plugins, fetcher !== null);
}

/** Checks a maintainer's edit of a catalogue file is still readable. */
function checkMaintainerFile(
  path: string,
  head: RepoFiles,
  add: (severity: Severity, code: string, message: string) => void,
): void {
  const bytes = head.get(path);
  if (bytes === undefined) return;
  try {
    if (path === `${PLUGINS_DIR}/${RECALLED_FILE}`) readRecalled(path, textOf(path, bytes));
    if (path === `${PLUGINS_DIR}/${MAINTAINERS_FILE}`) readMaintainers(path, textOf(path, bytes));
  } catch (error) {
    add('error', 'catalogue.entry-invalid', (error as Error).message);
  }
}

/** Downloads, reads and compares one new version's package with its entry. */
async function reviewPackage(
  plugin: PluginReview,
  review: VersionReview,
  fetcher: Fetcher,
  maxBytes: number,
  loadTimeoutMs: number | undefined,
  add: (
    severity: Severity,
    code: string,
    message: string,
    about?: { plugin?: string; version?: string },
  ) => void,
  at: { plugin: string; version: string },
): Promise<void> {
  const version = review.version;
  let read: Awaited<ReturnType<typeof readPackage>>;
  try {
    const bytes = await downloadPackage(version.url, version, fetcher, { maxBytes });
    read = await readPackage(bytes, loadTimeoutMs === undefined ? {} : { loadTimeoutMs });
  } catch (error) {
    if (error instanceof PackageDownloadError) add('error', error.code, error.message, at);
    else add('error', 'catalogue.package-invalid', String(error), at);
    return;
  }
  review.package = read.review;
  const manifest = read.manifest;
  const differs = (what: string, listed: string, inPackage: string): void => {
    add(
      'error',
      'catalogue.manifest-differs',
      `${what}: the entry says ${listed}, the package's msm-plugin.json ${inPackage}.`,
      at,
    );
  };
  if (manifest.id !== plugin.id) differs('The id', plugin.id, manifest.id);
  if (manifest.version !== version.version)
    differs('The version', version.version, manifest.version);
  if (manifest.apiVersion !== version.api)
    differs('The API range', version.api, manifest.apiVersion);
  const permissions = manifest.manifestVersion === 2 ? (manifest.permissions ?? []) : [];
  if (!samePermissions(permissions, version.permissions)) {
    differs(
      'What it may do',
      version.permissions.map(permissionText).join(', ') || 'nothing',
      permissions.map(permissionText).join(', ') || 'nothing',
    );
  }
  const capabilities = [...manifest.capabilities].sort().join(', ');
  if (capabilities !== [...version.capabilities].sort().join(', ')) {
    differs('What it adds', version.capabilities.join(', '), capabilities);
  }
  const experimental =
    manifest.manifestVersion === 2 ? [...(manifest.experimental ?? [])].sort().join(', ') : '';
  if (experimental !== [...version.experimental].sort().join(', ')) {
    differs('The experimental points', version.experimental.join(', '), experimental);
  }
  if (
    manifest.licence !== undefined &&
    plugin.entry !== null &&
    manifest.licence !== plugin.entry.licence
  ) {
    differs('The licence', plugin.entry.licence, manifest.licence);
  }
  if (read.review.livePreview !== version.livePreview) {
    add(
      'error',
      'catalogue.live-preview-differs',
      `The entry says livePreview ${version.livePreview}, but the check found ${read.review.livePreview ? 'a live view for every kind' : 'a kind a player sees or hears without a live view'}.`,
      at,
    );
  }
  for (const problem of read.review.kit) {
    if (problem.severity === 'error') {
      add(
        'error',
        'catalogue.kit-check',
        `msm-plugin check: ${problem.code}: ${problem.message}`,
        at,
      );
    } else if (problem.code === 'kit.permission-undeclared') {
      add('error', 'catalogue.permission-undeclared', problem.message, at);
    } else if (problem.code !== 'kit.no-live-view') {
      add(
        'note',
        'catalogue.kit-check',
        `msm-plugin check: ${problem.code}: ${problem.message}`,
        at,
      );
    }
  }
  for (const problem of read.problems) {
    add(
      'error',
      problem.includes('without the permission')
        ? 'catalogue.permission-undeclared'
        : 'catalogue.load-failed',
      problem,
      at,
    );
  }

  // What changed since the version before, when its package can be read too.
  const previous = review.previous;
  if (previous === null) return;
  try {
    const bytes = await downloadPackage(previous.url, previous, fetcher, { maxBytes });
    const before = await readPackage(bytes, loadTimeoutMs === undefined ? {} : { loadTimeoutMs });
    review.changes = packageChanges(before.review, read.review);
  } catch (error) {
    add(
      'note',
      'catalogue.previous-unread',
      `The package of ${previous.version} could not be read to compare (${(error as Error).message}).`,
      at,
    );
  }
}

/** The files and contributions that differ between two packages. */
export function packageChanges(before: PackageReview, after: PackageReview): PackageChanges {
  const added = Object.keys(after.files).filter((path) => !(path in before.files));
  const removed = Object.keys(before.files).filter((path) => !(path in after.files));
  const changed = Object.keys(after.files).filter(
    (path) => path in before.files && before.files[path] !== after.files[path],
  );
  const flat = (contributions: Record<string, string[]>): Set<string> =>
    new Set(
      Object.entries(contributions).flatMap(([point, keys]) =>
        keys.map((key) => `${point} ${key}`),
      ),
    );
  const a = flat(before.contributions);
  const b = flat(after.contributions);
  return {
    added: added.sort(),
    removed: removed.sort(),
    changed: changed.sort(),
    contributionsAdded: [...b].filter((key) => !a.has(key)).sort(),
    contributionsRemoved: [...a].filter((key) => !b.has(key)).sort(),
  };
}

// ---- The verdict and the summary --------------------------------------------------------------

function finish(
  findings: Finding[],
  plugins: PluginReview[],
  packagesChecked: boolean,
): CheckResult {
  const verdict: Verdict = findings.some((f) => f.severity === 'error')
    ? 'refused'
    : findings.some((f) => f.severity === 'review')
      ? 'review'
      : 'auto';
  const result = { verdict, findings, plugins, packagesChecked, summary: '' };
  result.summary = summaryOf(result);
  return result;
}

const VERDICT_LINE: Record<Verdict, string> = {
  refused: '**Refused.** Fix the errors below and push again.',
  review:
    '**Waits for a maintainer.** The checks found nothing wrong, but what is below needs a person to approve it.',
  auto: '**Merges by itself** once every check is green: it asks for nothing more than the version before.',
};

const list = (items: readonly string[]): string => (items.length === 0 ? 'none' : items.join(', '));

/** The Markdown summary a maintainer reads. */
export function summaryOf(result: Omit<CheckResult, 'summary'>): string {
  const lines: string[] = ['# Plugin check', '', VERDICT_LINE[result.verdict], ''];
  if (!result.packagesChecked) {
    lines.push('_Only the files were read in this run; the packages were not downloaded._', '');
  }
  for (const plugin of result.plugins) {
    const entry = plugin.entry;
    const name = entry === null ? plugin.id : `${entry.name} (\`${plugin.id}\`)`;
    const kind = {
      new: 'a new plugin',
      update: 'new version',
      listing: 'listing only',
      removed: 'leaves the catalogue',
    }[plugin.kind];
    lines.push(`## ${name}: ${kind}`, '');
    if (entry !== null) {
      lines.push(
        `- Owner: ${entry.owner}; made by ${entry.author}; licence ${entry.licence}; source ${entry.source}`,
      );
      lines.push(`- In one sentence: ${entry.sentence}`);
    }
    if (plugin.listingChanges.length > 0)
      lines.push(`- Listing changes: ${plugin.listingChanges.join(', ')}`);
    lines.push('');
    for (const review of plugin.versions) {
      const version = review.version;
      lines.push(`### ${version.version}`, '');
      lines.push(`**What it adds:** ${list(capabilityLines(version.capabilities))}`);
      if (review.package !== null) {
        for (const [point, keys] of Object.entries(review.package.contributions)) {
          lines.push(`- ${point}: ${keys.join(', ')}`);
        }
      }
      lines.push('', '**What it may do:**');
      const may = permissionLines(version.permissions);
      if (may.length === 0) lines.push('- Nothing more than adding things to your mods.');
      for (const line of may) lines.push(`- ${line.text}`);
      lines.push('');
      if (review.previous === null) {
        lines.push(
          `**Permissions:** ${plugin.kind === 'new' ? 'first version' : 'no version before it'}.`,
        );
      } else if (review.added.length > 0) {
        lines.push(
          `**Permissions: grown** since ${review.previous.version}: ${review.added.map(permissionText).join(', ')}.`,
        );
      } else {
        lines.push(
          `**Permissions:** not grown since ${review.previous.version}${review.dropped.length > 0 ? `; dropped ${review.dropped.map(permissionText).join(', ')}` : ''}.`,
        );
      }
      lines.push(
        '',
        `**What changed${review.previous ? ` since ${review.previous.version}` : ''}:** ${version.changelog}`,
      );
      if (review.changes !== null) {
        const c = review.changes;
        lines.push(
          `- Files added: ${list(c.added)}; removed: ${list(c.removed)}; changed: ${list(c.changed)}`,
          `- Contributions added: ${list(c.contributionsAdded)}; removed: ${list(c.contributionsRemoved)}`,
        );
      }
      lines.push(
        '',
        '**Checks:**',
        `- Package: ${version.url}, ${version.size} bytes, SHA-256 \`${version.sha256}\`${review.package === null ? ' (not downloaded in this run)' : ' (checked)'}.`,
      );
      if (review.package !== null) {
        const kit = review.package.kit;
        const count = (severity: string) => kit.filter((p) => p.severity === severity).length;
        lines.push(
          `- msm-plugin check: ${count('error')} error(s), ${count('warning')} warning(s), ${count('info')} note(s); ${review.package.loaded ? 'started in the kit’s host' : 'did not start in the kit’s host'}.`,
        );
      }
      if (version.experimental.length > 0) {
        lines.push(
          `- Experimental points: ${version.experimental.join(', ')} (labelled in the app).`,
        );
      }
      if (!version.livePreview)
        lines.push('- No live preview for a kind a player sees or hears (labelled in the app).');
      lines.push('');
    }
  }
  const order: Severity[] = ['error', 'review', 'note'];
  const heading: Record<Severity, string> = {
    error: 'Errors',
    review: 'For a maintainer',
    note: 'Notes',
  };
  for (const severity of order) {
    const found = result.findings.filter((f) => f.severity === severity);
    if (found.length === 0) continue;
    lines.push(`## ${heading[severity]}`, '');
    for (const f of found) {
      const where =
        f.plugin === undefined ? '' : ` ${f.plugin}${f.version ? ` ${f.version}` : ''}:`;
      lines.push(`- \`${f.code}\`${where} ${f.message}`);
    }
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}
