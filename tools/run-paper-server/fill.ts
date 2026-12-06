/**
 * Paper from PaperMC's Fill v3 service (B780 P3): one call for the pinned build, the server jar
 * from the content-addressed URL it names, its SHA-256 compared with the one the caller gives
 * (the target's) before anything runs, and everything kept in a cache folder named by that
 * SHA-256.
 *
 * Hosts: `fill.papermc.io` (the build) and `fill-data.papermc.io` (the jar); Paper's own launcher
 * later fetches Mojang's server jar from `piston-data.mojang.com` (`server.ts`). Every request
 * sends {@link userAgent}: the tool's name, the app's version and the public repository, nothing
 * else (docs/PLAN-paper.md section 3, question 2).
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const FILL = 'https://fill.papermc.io/v3/projects/paper';
export const REPOSITORY = 'https://github.com/MEZTKING/MCSuperMods';

/** `MCSuperMods-ci/<version> (+<repository>)`. */
export function userAgent(version: string): string {
  return `MCSuperMods-ci/${version} (+${REPOSITORY})`;
}

/** The Fill call for one build of a Minecraft version. */
export function buildUrl(minecraft: string, build: number): string {
  return `${FILL}/versions/${encodeURIComponent(minecraft)}/builds/${build}`;
}

/** The server jar a build names. */
export interface PaperDownload {
  build: number;
  channel: string;
  name: string;
  sha256: string;
  size: number;
  url: string;
}

const SHA256 = /^[0-9a-f]{64}$/;

/** Reads a build answer: `{ id, channel, downloads: { "server:default": { name, checksums: { sha256 }, size, url } } }`. */
export function parseBuild(json: unknown, build: number): PaperDownload {
  const answer = json as {
    id?: unknown;
    channel?: unknown;
    downloads?: Record<
      string,
      { name?: unknown; checksums?: { sha256?: unknown }; size?: unknown; url?: unknown }
    >;
  } | null;
  if (answer === null || typeof answer !== 'object')
    throw new Error('the build answer is not an object');
  if (answer.id !== build) throw new Error(`asked for build ${build}, got ${String(answer.id)}`);
  const server = answer.downloads?.['server:default'];
  const sha256 = server?.checksums?.sha256;
  if (
    server === undefined ||
    typeof server.name !== 'string' ||
    typeof sha256 !== 'string' ||
    !SHA256.test(sha256) ||
    typeof server.url !== 'string' ||
    typeof server.size !== 'number'
  ) {
    throw new Error(`build ${build} has no server:default download with a SHA-256`);
  }
  const url = new URL(server.url);
  if (url.protocol !== 'https:' || !/(^|\.)papermc\.io$/.test(url.hostname)) {
    throw new Error(`build ${build} names a download outside PaperMC's service: ${server.url}`);
  }
  if (!/^[A-Za-z0-9._-]+\.jar$/.test(server.name)) {
    throw new Error(`build ${build} names an odd file: ${server.name}`);
  }
  return {
    build,
    channel: typeof answer.channel === 'string' ? answer.channel : 'unknown',
    name: server.name,
    sha256,
    size: server.size,
    url: server.url,
  };
}

/** The network the tool uses, replaced in tests. */
export interface FillDeps {
  getJson(url: string): Promise<unknown>;
  getBytes(url: string): Promise<Uint8Array>;
  log(message: string): void;
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** The cache folder of one Paper build: `<cache>/<sha256>`. */
export function paperDir(cacheDir: string, sha256: string): string {
  if (!SHA256.test(sha256))
    throw new Error(`--sha256 must be 64 lower-case hex digits, got ${sha256}`);
  return join(cacheDir, sha256);
}

/** The cached Paper jar's file name. */
export const PAPER_JAR = 'paper.jar';

/**
 * The Paper jar of `build`, in `<cache>/<sha256>/paper.jar`: kept when its bytes still have the
 * SHA-256, otherwise asked of Fill, refused when Fill's checksum or the downloaded bytes differ
 * from `sha256`, and written only once they match.
 */
export async function ensurePaperJar(
  options: { minecraft: string; build: number; sha256: string; cacheDir: string },
  deps: FillDeps,
): Promise<{ jar: string; dir: string; downloaded: boolean }> {
  const dir = paperDir(options.cacheDir, options.sha256);
  const jar = join(dir, PAPER_JAR);
  if (existsSync(jar) && sha256Hex(await readFile(jar)) === options.sha256) {
    deps.log(`cached Paper build ${options.build} (${options.sha256.slice(0, 12)}...)`);
    return { jar, dir, downloaded: false };
  }
  const download = parseBuild(
    await deps.getJson(buildUrl(options.minecraft, options.build)),
    options.build,
  );
  if (download.sha256 !== options.sha256) {
    throw new Error(
      `Fill says build ${options.build} has SHA-256 ${download.sha256}, not the expected ${options.sha256}`,
    );
  }
  if (download.channel !== 'STABLE') {
    deps.log(`note: build ${options.build} is on the ${download.channel} channel`);
  }
  deps.log(`downloading ${download.url} (${(download.size / 1e6).toFixed(1)} MB)`);
  const bytes = await deps.getBytes(download.url);
  const actual = sha256Hex(bytes);
  if (actual !== options.sha256) {
    throw new Error(
      `${download.url}: SHA-256 ${actual} does not match the expected ${options.sha256}`,
    );
  }
  await mkdir(dir, { recursive: true });
  const part = `${jar}.part`;
  await writeFile(part, bytes);
  await rename(part, jar);
  return { jar, dir, downloaded: true };
}
