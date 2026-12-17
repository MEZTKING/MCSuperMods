/**
 * The re-check of listed plugins (ADR 0137 D13, ADR 0161 D9; B1455): every listed plugin's
 * newest offered version run against the plugin kit of the newest published MCSuperMods release,
 * as the pull request's check runs it (main's package reader, `msm-plugin check`, the kit's test
 * host), and the outcome written as one mark a plugin into `plugins/checked.json`, which the index
 * build folds into the version's optional `checked` field (`index.ts`), so the mark is signed with
 * the index and Get more can say "Does not work with MCSuperMods <version> yet".
 *
 * The release is read from GitHub's public release page of MCSuperMods, never with a token: its
 * `msm-plugin-kit-<v>.tgz` and `msm-plugin-api-<v>.tgz` assets (attached by `release.yml`,
 * ADR 0137 F13) are downloaded here and installed by the workflow with npm into a folder of their
 * own, and {@link loadKit} imports the kit from there. A run that cannot find the release changes
 * nothing.
 *
 * It runs plugins' code, so the workflow runs it in a job that holds no secret and cannot write;
 * a second job checks `checked.json` again (`checked` command) and commits it.
 *
 * @packageDocumentation
 */

import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type PluginManifest, validateManifest } from '@msm/plugin-api';
import {
  PluginPackageError,
  readPluginPackage,
} from '../../../app/src/main/platform/plugin-packages.ts';
import type {
  CheckProblem,
  checkPlugin,
  createTestHost,
} from '../../../packages/plugin-kit/src/index.ts';
import { downloadPackage, type Fetcher, PackageDownloadError } from './check.ts';
import {
  type CatalogueEntry,
  type CatalogueVersion,
  CHECKED_FILE,
  type CheckedFile,
  type CheckedLine,
  canonicalJson,
  compareVersions,
  PLUGINS_DIR,
  type RecalledFile,
} from './format.ts';
import { type RepoFiles, readCatalogue } from './index.ts';

/** MCSuperMods' own repository, whose newest release the re-check runs against. */
export const MSM_REPOSITORY = 'MEZTKING/MCSuperMods';

/** GitHub's public address of that repository's newest release (no drafts, no pre-releases). */
export const LATEST_RELEASE_URL = `https://api.github.com/repos/${MSM_REPOSITORY}/releases/latest`;

/** The release's two tarballs: `release.yml` attaches them to every release. */
const KIT_ASSET = /^msm-plugin-kit-\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\.tgz$/;
const API_ASSET = /^msm-plugin-api-\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\.tgz$/;

/** The largest tarball the re-check downloads. */
export const TARBALL_MAX_BYTES = 50 * 1024 * 1024;

/** The path of `checked.json` in the repository. */
export const CHECKED_PATH = `${PLUGINS_DIR}/${CHECKED_FILE}`;

/** Fetches a URL as `fetch` does (the CLI passes the global `fetch`; tests answer from fixtures). */
export type ReleaseFetcher = (
  url: string,
  init: { signal: AbortSignal; redirect: 'follow'; headers: Record<string, string> },
) => Promise<Response>;

/** Why the re-check could not run. */
export class RecheckError extends Error {
  /** `release.missing`, `release.no-kit`, `release.download-failed` or `kit.unreadable`. */
  readonly code: string;

  /** @param code - What failed. @param message - What happened, in a sentence. */
  constructor(code: string, message: string) {
    super(message);
    this.name = 'RecheckError';
    this.code = code;
  }
}

/** The newest release's version and its tarballs' public addresses. */
export interface PublishedKit {
  /** MCSuperMods' version, from the release's tag `v<version>`. */
  msm: string;
  kit: { name: string; url: string };
  api: { name: string; url: string };
}

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

/**
 * Reads the newest MCSuperMods release from GitHub's public address, without a token.
 *
 * @throws {@link RecheckError} `release.missing` when there is none (or it cannot be read), or
 * `release.no-kit` when it lacks either tarball.
 */
export async function findRelease(
  fetcher: ReleaseFetcher,
  options: { url?: string; timeoutMs?: number } = {},
): Promise<PublishedKit> {
  const url = options.url ?? LATEST_RELEASE_URL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000);
  let json: unknown;
  try {
    const response = await fetcher(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'msm-catalogue-recheck' },
    });
    if (!response.ok) {
      throw new RecheckError(
        'release.missing',
        `MCSuperMods' newest release could not be read: ${url} answered ${response.status}.`,
      );
    }
    json = await response.json();
  } catch (error) {
    if (error instanceof RecheckError) throw error;
    throw new RecheckError(
      'release.missing',
      `MCSuperMods' newest release could not be read: ${(error as Error).message}`,
    );
  } finally {
    clearTimeout(timer);
  }
  const release = (json ?? {}) as { tag_name?: unknown; assets?: unknown };
  const tag = typeof release.tag_name === 'string' ? release.tag_name : '';
  const msm = tag.startsWith('v') ? tag.slice(1) : tag;
  if (!SEMVER.test(msm)) {
    throw new RecheckError('release.missing', `The newest release's tag ${tag} names no version.`);
  }
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const find = (pattern: RegExp): { name: string; url: string } | null => {
    for (const asset of assets) {
      const { name, browser_download_url: href } = (asset ?? {}) as Record<string, unknown>;
      if (typeof name === 'string' && pattern.test(name) && typeof href === 'string') {
        if (href.startsWith('https:')) return { name, url: href };
      }
    }
    return null;
  };
  const kit = find(KIT_ASSET);
  const api = find(API_ASSET);
  if (kit === null || api === null) {
    throw new RecheckError(
      'release.no-kit',
      `MCSuperMods ${msm} has no ${kit === null ? 'plugin kit' : 'plugin API'} tarball.`,
    );
  }
  return { msm, kit, api };
}

async function downloadTarball(url: string, fetcher: ReleaseFetcher): Promise<Uint8Array> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetcher(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'user-agent': 'msm-catalogue-recheck' },
    });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > TARBALL_MAX_BYTES) throw new Error(`${url} is too large`);
    return bytes;
  } catch (error) {
    throw new RecheckError(
      'release.download-failed',
      `A tarball of the release could not be downloaded: ${(error as Error).message}.`,
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Downloads the release's two tarballs into `out` (by their own names), for `npm install`.
 *
 * @returns The release and the two files written.
 */
export async function downloadRelease(
  release: PublishedKit,
  fetcher: ReleaseFetcher,
  out: string,
): Promise<{ kit: string; api: string }> {
  await mkdir(out, { recursive: true });
  const files = { kit: join(out, release.kit.name), api: join(out, release.api.name) };
  await writeFile(files.api, await downloadTarball(release.api.url, fetcher));
  await writeFile(files.kit, await downloadTarball(release.kit.url, fetcher));
  return files;
}

/** What the re-check uses of the kit: the same two functions the pull request's check uses. */
export interface Kit {
  checkPlugin: typeof checkPlugin;
  createTestHost: typeof createTestHost;
}

/**
 * Imports the plugin kit installed in `folder` (the package's own folder, such as
 * `<dir>/node_modules/@msm/plugin-kit`) by its `package.json`'s entry.
 *
 * @throws {@link RecheckError} `kit.unreadable` when it is not there or lacks the two functions.
 */
export async function loadKit(folder: string): Promise<Kit> {
  try {
    const manifest = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')) as {
      exports?: { '.'?: { default?: string } | string };
      module?: string;
      main?: string;
    };
    const dot = manifest.exports?.['.'];
    const entry =
      (typeof dot === 'string' ? dot : dot?.default) ??
      manifest.module ??
      manifest.main ??
      'index.js';
    const kit = (await import(pathToFileURL(join(folder, entry)).href)) as Partial<Kit>;
    if (typeof kit.checkPlugin !== 'function' || typeof kit.createTestHost !== 'function') {
      throw new Error('it has no checkPlugin or createTestHost');
    }
    return { checkPlugin: kit.checkPlugin, createTestHost: kit.createTestHost };
  } catch (error) {
    throw new RecheckError(
      'kit.unreadable',
      `The plugin kit in ${folder} could not be loaded: ${(error as Error).message}.`,
    );
  }
}

/** What one package did in the kit. */
export interface PackageRun {
  works: boolean;
  /** Why it does not work, in sentences; empty when it works. */
  problems: string[];
}

/**
 * Runs a package as the pull request's check does: main's package reader, the manifest's rules,
 * `msm-plugin check` in a folder of its own and a start in the kit's host. It works when none of
 * them refuses it, the kit's check finds no error and it makes no call without its permission.
 */
export async function runPackage(
  bytes: Uint8Array,
  kit: Kit,
  options: { loadTimeoutMs?: number } = {},
): Promise<PackageRun> {
  let read: ReturnType<typeof readPluginPackage>;
  try {
    read = readPluginPackage(bytes);
  } catch (error) {
    const message = error instanceof PluginPackageError ? error.message : String(error);
    return { works: false, problems: [`The app refuses it: ${message}`] };
  }
  let manifest: PluginManifest;
  try {
    const validated = validateManifest(
      JSON.parse(new TextDecoder().decode(read.files.get('msm-plugin.json') ?? new Uint8Array())),
    );
    if (!validated.ok) {
      return {
        works: false,
        problems: [
          `Its msm-plugin.json is refused: ${validated.problems.map((p) => p.message).join(' ')}`,
        ],
      };
    }
    manifest = validated.manifest;
  } catch (error) {
    return { works: false, problems: [`Its msm-plugin.json is not JSON: ${String(error)}`] };
  }
  const folder = await mkdtemp(join(tmpdir(), 'msm-recheck-'));
  const problems: string[] = [];
  try {
    for (const [path, content] of read.files) {
      const target = join(folder, ...path.split('/'));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content);
    }
    let kitProblems: CheckProblem[];
    try {
      kitProblems = kit.checkPlugin({ folder }).problems;
    } catch (error) {
      kitProblems = [];
      problems.push(`msm-plugin check stopped: ${(error as Error).message}`);
    }
    for (const problem of kitProblems) {
      if (problem.severity === 'error' || problem.code === 'kit.permission-undeclared') {
        problems.push(`msm-plugin check: ${problem.code}: ${problem.message}`);
      }
    }
    const main = read.files.get(manifest.main);
    if (main === undefined) problems.push(`It has no ${manifest.main}.`);
    else {
      const started = await startInHost(
        kit,
        new TextDecoder().decode(main),
        manifest,
        options.loadTimeoutMs ?? 10_000,
      );
      problems.push(...started);
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  return { works: problems.length === 0, problems };
}

/** Starts a plugin in the kit's host: the problems, empty when it started and was refused nothing. */
async function startInHost(
  kit: Kit,
  code: string,
  manifest: PluginManifest,
  timeoutMs: number,
): Promise<string[]> {
  let host: ReturnType<Kit['createTestHost']>;
  try {
    host = kit.createTestHost({ code, filename: manifest.main }, { manifest });
  } catch (error) {
    return [`It did not start in the kit's host: ${(error as Error).message}`];
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      host.ready,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`it did not start in ${timeoutMs} ms`)),
          timeoutMs,
        );
      }),
    ]);
    return host.calls
      .filter((call) => call.outcome === 'plugin.permission-denied')
      .map((call) => `While starting it called ${call.name} without the permission.`);
  } catch (error) {
    return [`It did not start in the kit's host: ${(error as Error).message}`];
  } finally {
    clearTimeout(timer);
    host.terminate();
  }
}

/** The newest version of a plugin that is not recalled, or `null` when every one is. */
export function newestOffered(
  entry: CatalogueEntry,
  recalled: RecalledFile,
): CatalogueVersion | null {
  const isRecalled = (version: string): boolean =>
    recalled.recalled.some(
      (line) => line.id === entry.id && (line.version === '*' || line.version === version),
    );
  return (
    [...entry.versions]
      .sort((a, b) => compareVersions(b.version, a.version))
      .find((version) => !isRecalled(version.version)) ?? null
  );
}

/** One plugin's outcome. */
export interface RecheckResult {
  id: string;
  version: string;
  /** `works`, `does-not-work`, or `unread` (its package could not be downloaded: no new mark). */
  outcome: 'works' | 'does-not-work' | 'unread';
  problems: string[];
}

/** Options of {@link recheckCatalogue}. */
export interface RecheckOptions {
  /** The community repository's files. */
  files: RepoFiles;
  /** The kit of the release, loaded by {@link loadKit}. */
  kit: Kit;
  /** The release's MCSuperMods version. */
  msm: string;
  /** Downloads the packages (the CI passes `fetch`). */
  fetcher: Fetcher;
  loadTimeoutMs?: number;
}

/**
 * Runs every listed plugin's newest offered version in the kit and gives the new `checked.json`:
 * one line a plugin, by id. A plugin whose package could not be downloaded keeps its line as it
 * was (nothing new was learnt); a plugin no longer listed, or whose versions are all recalled,
 * loses its line.
 */
export async function recheckCatalogue(
  options: RecheckOptions,
): Promise<{ checked: CheckedFile; results: RecheckResult[] }> {
  const catalogue = readCatalogue(options.files);
  const before = new Map(catalogue.checked.checked.map((line) => [line.id, line]));
  const lines: CheckedLine[] = [];
  const results: RecheckResult[] = [];
  for (const entry of catalogue.entries) {
    const version = newestOffered(entry, catalogue.recalled);
    if (version === null) continue;
    let bytes: Uint8Array;
    try {
      bytes = await downloadPackage(version.url, version, options.fetcher);
    } catch (error) {
      const message = error instanceof PackageDownloadError ? error.message : String(error);
      results.push({
        id: entry.id,
        version: version.version,
        outcome: 'unread',
        problems: [message],
      });
      const kept = before.get(entry.id);
      if (kept !== undefined) lines.push(kept);
      continue;
    }
    const run = await runPackage(
      bytes,
      options.kit,
      options.loadTimeoutMs === undefined ? {} : { loadTimeoutMs: options.loadTimeoutMs },
    );
    results.push({
      id: entry.id,
      version: version.version,
      outcome: run.works ? 'works' : 'does-not-work',
      problems: run.problems,
    });
    lines.push({ id: entry.id, version: version.version, msm: options.msm, works: run.works });
  }
  lines.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { checked: { formatVersion: 1, checked: lines }, results };
}

/**
 * Writes `plugins/checked.json` under `root` when its bytes differ.
 *
 * @returns Whether the file changed.
 */
export async function writeChecked(root: string, checked: CheckedFile): Promise<boolean> {
  const path = join(root, CHECKED_PATH);
  const bytes = canonicalJson(checked);
  let current: string | null = null;
  try {
    current = await readFile(path, 'utf8');
  } catch {
    current = null;
  }
  if (current === bytes) return false;
  await writeFile(path, bytes);
  return true;
}

/**
 * Checks a repository's `checked.json` before it is committed: its format, and that every line
 * names a version the catalogue lists.
 *
 * @returns Plain sentences; empty when it may be committed.
 */
export function checkCheckedFile(files: RepoFiles): string[] {
  let catalogue: ReturnType<typeof readCatalogue>;
  try {
    catalogue = readCatalogue(files);
  } catch (error) {
    return [(error as Error).message];
  }
  const problems: string[] = [];
  for (const line of catalogue.checked.checked) {
    const entry = catalogue.entries.find((item) => item.id === line.id);
    if (entry?.versions.some((version) => version.version === line.version) !== true) {
      problems.push(`${CHECKED_PATH} marks ${line.id} ${line.version}, which is not listed.`);
    }
  }
  return problems;
}

/** The run's summary for the workflow's page, Markdown. */
export function recheckSummary(msm: string, results: readonly RecheckResult[]): string {
  const lines = [`## Plugin re-check against MCSuperMods ${msm}`, ''];
  if (results.length === 0) lines.push('No plugin is listed.');
  for (const result of results) {
    const words =
      result.outcome === 'works'
        ? 'works'
        : result.outcome === 'does-not-work'
          ? `does not work with MCSuperMods ${msm} yet`
          : 'could not be downloaded; its mark is unchanged';
    lines.push(`- **${result.id} ${result.version}**: ${words}.`);
    for (const problem of result.problems) lines.push(`  - ${problem}`);
  }
  return `${lines.join('\n')}\n`;
}
