import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildUrl,
  ensurePaperJar,
  type FillDeps,
  PAPER_JAR,
  paperDir,
  parseBuild,
  sha256Hex,
  userAgent,
} from './fill.ts';

const JAR = new TextEncoder().encode('not really a jar');
const SHA = sha256Hex(JAR);

/** A build answer as Fill gives one, for invented values. */
function answer(build: number, sha256 = SHA, url?: string): unknown {
  return {
    id: build,
    time: '2026-12-01T00:00:00Z',
    channel: 'STABLE',
    downloads: {
      'server:default': {
        name: `paper-99.1-${build}.jar`,
        checksums: { sha256 },
        size: JAR.length,
        url: url ?? `https://fill-data.papermc.io/v1/objects/${sha256}/paper-99.1-${build}.jar`,
      },
    },
  };
}

/** Fill with no network: answers from `json`, bytes from `bytes`, every URL asked kept. */
function fakeFill(
  json: unknown,
  bytes: Uint8Array = JAR,
): FillDeps & { asked: string[]; said: string[] } {
  const asked: string[] = [];
  const said: string[] = [];
  return {
    asked,
    said,
    getJson: async (url) => {
      asked.push(url);
      return json;
    },
    getBytes: async (url) => {
      asked.push(url);
      return bytes;
    },
    log: (m) => said.push(m),
  };
}

describe('the Fill calls', () => {
  it('names the tool, its version and the repository, nothing else', () => {
    expect(userAgent('1.5.20')).toBe(
      'MCSuperMods-ci/1.5.20 (+https://github.com/MEZTKING/MCSuperMods)',
    );
  });

  it('asks for one pinned build', () => {
    expect(buildUrl('99.1', 12)).toBe(
      'https://fill.papermc.io/v3/projects/paper/versions/99.1/builds/12',
    );
  });

  it('reads the server download of a build', () => {
    expect(parseBuild(answer(12), 12)).toEqual({
      build: 12,
      channel: 'STABLE',
      name: 'paper-99.1-12.jar',
      sha256: SHA,
      size: JAR.length,
      url: `https://fill-data.papermc.io/v1/objects/${SHA}/paper-99.1-12.jar`,
    });
  });

  it('refuses another build, a missing checksum and a download outside PaperMC', () => {
    expect(() => parseBuild(answer(13), 12)).toThrow(/asked for build 12, got 13/);
    expect(() => parseBuild(answer(12, 'abc'), 12)).toThrow(/SHA-256/);
    expect(() => parseBuild(answer(12, SHA, 'https://example.com/paper.jar'), 12)).toThrow(
      /outside PaperMC/,
    );
    expect(() => parseBuild(answer(12, SHA, 'http://fill-data.papermc.io/x.jar'), 12)).toThrow(
      /outside PaperMC/,
    );
    expect(() => parseBuild(null, 12)).toThrow(/not an object/);
  });

  it('keys the cache by the SHA-256 and refuses anything else', () => {
    expect(paperDir('/cache', SHA)).toBe(join('/cache', SHA));
    expect(() => paperDir('/cache', '../x')).toThrow(/64 lower-case hex/);
  });
});

describe('ensurePaperJar', () => {
  it('downloads, checks and caches the jar, then uses the cache with no network', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'msm-paper-fill-'));
    const fill = fakeFill(answer(12));
    const first = await ensurePaperJar(
      { minecraft: '99.1', build: 12, sha256: SHA, cacheDir },
      fill,
    );
    expect(first.downloaded).toBe(true);
    expect(first.jar).toBe(join(cacheDir, SHA, PAPER_JAR));
    expect(new Uint8Array(await readFile(first.jar))).toEqual(JAR);
    expect(fill.asked).toEqual([
      buildUrl('99.1', 12),
      `https://fill-data.papermc.io/v1/objects/${SHA}/paper-99.1-12.jar`,
    ]);

    const offline = fakeFill(undefined);
    const second = await ensurePaperJar(
      { minecraft: '99.1', build: 12, sha256: SHA, cacheDir },
      offline,
    );
    expect(second.downloaded).toBe(false);
    expect(offline.asked).toEqual([]);
  });

  it('downloads again when the cached bytes no longer match', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'msm-paper-fill-'));
    await mkdir(join(cacheDir, SHA), { recursive: true });
    await writeFile(join(cacheDir, SHA, PAPER_JAR), 'damaged');
    const fill = fakeFill(answer(12));
    const result = await ensurePaperJar(
      { minecraft: '99.1', build: 12, sha256: SHA, cacheDir },
      fill,
    );
    expect(result.downloaded).toBe(true);
    expect(new Uint8Array(await readFile(result.jar))).toEqual(JAR);
  });

  it("refuses a build whose checksum is not the target's, before downloading", async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'msm-paper-fill-'));
    const other = 'f'.repeat(64);
    const fill = fakeFill(answer(12, other));
    await expect(
      ensurePaperJar({ minecraft: '99.1', build: 12, sha256: SHA, cacheDir }, fill),
    ).rejects.toThrow(/not the expected/);
    expect(fill.asked).toEqual([buildUrl('99.1', 12)]);
  });

  it('refuses downloaded bytes that do not match, and keeps nothing', async () => {
    const cacheDir = await mkdtemp(join(tmpdir(), 'msm-paper-fill-'));
    const fill = fakeFill(answer(12), new TextEncoder().encode('tampered'));
    await expect(
      ensurePaperJar({ minecraft: '99.1', build: 12, sha256: SHA, cacheDir }, fill),
    ).rejects.toThrow(/does not match the expected/);
    await expect(readFile(join(cacheDir, SHA, PAPER_JAR))).rejects.toThrow();
  });
});
