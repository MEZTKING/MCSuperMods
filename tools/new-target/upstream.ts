/**
 * What `new-target` reads from outside: Mojang's version manifest (for `--check` and the Java
 * version), the vendoring tools it runs, and the newest vanilla-mcdoc commit. Every reader is
 * injectable, so the tests run offline on fixtures; only a run by hand fetches.
 *
 * Everything fetched is untrusted data: parsed and checked, never executed.
 *
 * @packageDocumentation
 */

import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { syncFeatureOrder } from '../sync-feature-order/index.ts';
import { syncMcdoc } from '../sync-mcdoc/index.ts';
import {
  type FetchFile,
  type ReadTree,
  syncMcmeta,
  syncPackHistory,
} from '../sync-mcmeta/index.ts';
import { onLine, releaseLine, VERSION_PATTERN } from './derive.ts';

const run = promisify(execFile);

/**
 * The client name sent with every request this tool makes: the app and its repository only,
 * nothing of the person running it.
 */
export const USER_AGENT = 'MCSuperMods-new-target (+https://github.com/MEZTKING/MCSuperMods)';

/** Mojang's version manifest. */
export const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';

/** The vanilla-mcdoc repository whose export the targets vendor. */
export const VANILLA_MCDOC_URL = 'https://github.com/SpyglassMC/vanilla-mcdoc';

/** Fetches a URL as text; throws on a failure. Injectable for tests. */
export type FetchText = (url: string) => Promise<string>;

/** The default fetcher: global `fetch` with the tool's client name. */
export const fetchText: FetchText = async (url) => {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    redirect: 'follow',
  });
  if (!response.ok) throw new Error(`GET ${url} returned HTTP ${response.status}`);
  return await response.text();
};

/** One version in Mojang's manifest. */
export interface ManifestVersion {
  id: string;
  type: string;
  url: string;
  releaseTime: string;
}

/** Mojang's version manifest, as far as this tool reads it. */
export interface Manifest {
  latest: { release: string; snapshot: string };
  versions: ManifestVersion[];
}

/** Parses and checks the manifest's text. */
export function parseManifest(text: string): Manifest {
  const value = JSON.parse(text) as Partial<Manifest>;
  if (!Array.isArray(value.versions) || typeof value.latest !== 'object' || !value.latest) {
    throw new Error('the version manifest has no "versions" list or "latest" object');
  }
  for (const v of value.versions) {
    if (typeof v?.id !== 'string' || typeof v.releaseTime !== 'string') {
      throw new Error('the version manifest has a version without an id or release time');
    }
  }
  return value as Manifest;
}

export async function readManifest(fetcher: FetchText): Promise<Manifest> {
  return parseManifest(await fetcher(MANIFEST_URL));
}

/** The Java major version a Minecraft version's own JSON asks for. */
export async function javaVersionOf(
  manifest: Manifest,
  version: string,
  fetcher: FetchText,
): Promise<number | undefined> {
  const entry = manifest.versions.find((v) => v.id === version);
  if (entry === undefined || typeof entry.url !== 'string') return undefined;
  const json = JSON.parse(await fetcher(entry.url)) as { javaVersion?: { majorVersion?: unknown } };
  const major = json.javaVersion?.majorVersion;
  return typeof major === 'number' ? major : undefined;
}

/** A target as `--check` sees it: its id and the version it is pinned to. */
export interface PinnedTarget {
  id: string;
  version: string;
  /** An older target (`support: 'older'`, ADR 0158 D3): its line is final. */
  older?: boolean;
}

/** Whether a target folder's identity or facts say `support: 'older'`. */
async function isOlderFolder(folder: string): Promise<boolean> {
  for (const rel of ['src/identity.ts', 'src/target.ts']) {
    try {
      if (/^\s*support: 'older',/m.test(await readFile(join(folder, rel), 'utf8'))) return true;
    } catch {
      // Not there: the next one.
    }
  }
  return false;
}

/** Every `packages/targets/mc-*` folder with its pinned version, newest id last. */
export async function pinnedTargets(root: string): Promise<PinnedTarget[]> {
  const folder = join(root, 'packages', 'targets');
  const out: PinnedTarget[] = [];
  for (const name of (await readdir(folder)).sort()) {
    if (!name.startsWith('mc-')) continue;
    try {
      const text = await readFile(join(folder, name, 'vendor', 'mcmeta', 'version.json'), 'utf8');
      const id = (JSON.parse(text) as { id?: unknown }).id;
      if (typeof id === 'string') {
        const older = await isOlderFolder(join(folder, name));
        out.push({ id: name, version: id, ...(older ? { older } : {}) });
      }
    } catch {
      // A folder without vendored data is not a target yet.
    }
  }
  return out;
}

/** What `--check` found for one target or one release line. */
export interface CheckFinding {
  /**
   * `repin`: a newer version on a target's own line; `new`: a line no target covers; `older`: a
   * newer patch release of an older target's line (listed only: an older line is final, ADR 0158).
   */
  kind: 'repin' | 'new' | 'older';
  target: string;
  /** The version the target is pinned to (repin), or the newest target's (new). */
  current: string;
  newer: ManifestVersion;
  /** Whether `newer` is a release (else a snapshot, pre-release or release candidate). */
  release: boolean;
  /** The command that would act on it. */
  command: string;
}

/** An older target's release line: its first two numbers (`1.21.11` is on `1.21`). */
export function olderLineOf(version: string): string {
  return releaseLine(version).split('.').slice(0, 2).join('.');
}

/** A target's line: its id without `mc-` (`mc-26.4` is the line `26.4`). */
export function lineOfTarget(id: string): string {
  return id.replace(/^mc-/, '');
}

/**
 * Compares the pinned targets with the manifest: for each target, the newest version on its own
 * line released after its pin, patch releases of the line included (`26.3.1` re-pins `mc-26.3`,
 * ADR 0136 F16); for each newer line no target covers, its newest version.
 */
export function checkTargets(manifest: Manifest, targets: readonly PinnedTarget[]): CheckFinding[] {
  const time = (id: string): string | undefined =>
    manifest.versions.find((v) => v.id === id)?.releaseTime;
  const findings: CheckFinding[] = [];
  const lines = targets.map((t) => lineOfTarget(t.id));
  const newest = (versions: ManifestVersion[]) =>
    versions.reduce<ManifestVersion | undefined>(
      (best, v) => (best === undefined || v.releaseTime > best.releaseTime ? v : best),
      undefined,
    );
  const current = targets.filter((t) => t.older !== true);
  for (const t of targets.filter((x) => x.older === true)) {
    const pinned = time(t.version);
    if (pinned === undefined) continue;
    const line = olderLineOf(t.version);
    const oldest = current[0];
    for (const v of manifest.versions) {
      if (v.type !== 'release' || !onLine(v.id, line) || v.releaseTime <= pinned) continue;
      if (!VERSION_PATTERN.test(v.id)) continue;
      findings.push({
        kind: 'older',
        target: t.id,
        current: t.version,
        newer: v,
        release: true,
        command:
          oldest === undefined
            ? ''
            : `node tools/new-target/index.ts --older --from ${oldest.id} --version ${v.id}`,
      });
    }
  }
  for (const t of current) {
    const pinned = time(t.version);
    if (pinned === undefined) continue;
    const newer = newest(
      manifest.versions.filter(
        (v) =>
          onLine(v.id, lineOfTarget(t.id)) && VERSION_PATTERN.test(v.id) && v.releaseTime > pinned,
      ),
    );
    if (newer !== undefined) {
      findings.push({
        kind: 'repin',
        target: t.id,
        current: t.version,
        newer,
        release: newer.type === 'release',
        command: `node tools/new-target/index.ts --repin ${t.id} --version ${newer.id}`,
      });
    }
  }
  const latest = [...current]
    .filter((t) => time(t.version) !== undefined)
    .sort((a, b) => ((time(a.version) as string) < (time(b.version) as string) ? -1 : 1))
    .at(-1);
  if (latest !== undefined) {
    const after = time(latest.version) as string;
    const byLine = new Map<string, ManifestVersion[]>();
    for (const v of manifest.versions) {
      const line = releaseLine(v.id);
      if (lines.some((l) => onLine(v.id, l)) || v.releaseTime <= after) continue;
      if (v.type !== 'release' && v.type !== 'snapshot') continue;
      if (!VERSION_PATTERN.test(v.id)) continue;
      byLine.set(line, [...(byLine.get(line) ?? []), v]);
    }
    for (const [, versions] of [...byLine].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const v = newest(versions) as ManifestVersion;
      findings.push({
        kind: 'new',
        target: `mc-${releaseLine(v.id)}`,
        current: latest.version,
        newer: v,
        release: v.type === 'release',
        command: `node tools/new-target/index.ts --from ${latest.id} --version ${v.id}`,
      });
    }
  }
  return findings;
}

/** The lines `--check` prints. */
export function checkLines(targets: readonly PinnedTarget[], findings: CheckFinding[]): string[] {
  const out: string[] = [];
  for (const t of targets) {
    if (t.older === true) {
      const patches = findings.filter((x) => x.kind === 'older' && x.target === t.id);
      out.push(
        patches.length === 0
          ? `${t.id} (${t.version}, older version): no newer patch release of ${olderLineOf(t.version)}.`
          : `${t.id} (${t.version}, older version): newer patch releases of ${olderLineOf(t.version)}: ${patches.map((p) => `${p.newer.id} (${p.newer.releaseTime.slice(0, 10)})`).join(', ')}. An older line is final (ADR 0158); a new older target only on the user's word: ${patches.at(-1)?.command}`,
      );
      continue;
    }
    const f = findings.find((x) => x.kind === 'repin' && x.target === t.id);
    out.push(
      f === undefined
        ? `${t.id} (${t.version}): nothing newer on its line.`
        : `${t.id} (${t.version}): ${f.newer.id} (${f.release ? 'release' : 'test version'}, ${f.newer.releaseTime.slice(0, 10)}) is newer. Re-pin: ${f.command}`,
    );
  }
  for (const f of findings.filter((x) => x.kind === 'new')) {
    out.push(
      `${f.target}: no target yet; newest ${f.newer.id} (${f.release ? 'release' : 'test version'}, ${f.newer.releaseTime.slice(0, 10)}). Make it: ${f.command}`,
    );
  }
  return out;
}

/** The vendoring steps a run takes; each writes into the folder it is given. */
export interface Syncers {
  /** `tools/sync-mcmeta` into `<target>/vendor/mcmeta`. */
  mcmeta(version: string, out: string, log: (line: string) => void): Promise<void>;
  /** `tools/sync-mcdoc` (build mode) into `<target>/vendor/vanilla-mcdoc`. */
  mcdoc(ref: string, out: string, log: (line: string) => void): Promise<void>;
  /**
   * `tools/sync-mcmeta --only versions` into `<target>/vendor/mcmeta`: the pack history cut at
   * the version (an older target's own, never the source's copy; ADR 0158 A1, OQ2).
   */
  packHistory(version: string, out: string, log: (line: string) => void): Promise<void>;
  /** `tools/sync-feature-order` into `<target>/vendor/worldgen/feature-order.json`. */
  featureOrder(version: string, outFile: string, log: (line: string) => void): Promise<void>;
  /** The newest commit of vanilla-mcdoc's default branch, when no `--mcdoc-ref` is given. */
  latestMcdocRef(log: (line: string) => void): Promise<string>;
}

/**
 * The real vendoring steps; `fetchFile` reaches `sync-mcmeta` and `sync-feature-order`, and
 * `readTree` reaches `sync-mcmeta`'s file index (`files.json`), which a run given only
 * `fetchFile` skips.
 */
export function defaultSyncers(
  options: { fetchFile?: FetchFile; readTree?: ReadTree } = {},
): Syncers {
  const fetchFile = options.fetchFile === undefined ? {} : { fetchFile: options.fetchFile };
  const readTree = options.readTree === undefined ? {} : { readTree: options.readTree };
  return {
    async mcmeta(version, out, log) {
      await syncMcmeta({ version, out, log, ...fetchFile, ...readTree });
    },
    async packHistory(version, out, log) {
      await syncPackHistory({ version, out, log, ...fetchFile });
    },
    async mcdoc(ref, out, log) {
      await syncMcdoc({ ref, out, fromGenerated: false, log });
    },
    async featureOrder(version, outFile, log) {
      await syncFeatureOrder({ version, out: outFile, log, ...fetchFile });
    },
    async latestMcdocRef(log) {
      log(`reading the newest commit of ${VANILLA_MCDOC_URL}`);
      const { stdout } = await run('git', ['ls-remote', VANILLA_MCDOC_URL, 'HEAD'], {
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      });
      const sha = stdout.trim().split(/\s+/)[0] ?? '';
      if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`git ls-remote gave no commit: ${stdout}`);
      return sha;
    },
  };
}
