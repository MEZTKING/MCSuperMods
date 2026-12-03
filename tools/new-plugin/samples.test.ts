/**
 * The two sample plugins with the kit (B860): `fixtures/sample-plugin` (content, manifest
 * version 1) and `fixtures/sample-app-plugin` (every app point and every permission) build,
 * pass `msm-plugin check` and pack, and the sample app plugin passes the catalogue's review as a
 * pull request adding it to the community repository would (`tools/community-repo/plugins`).
 * Everything is written to a temporary folder; nothing uses the network.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildPlugin,
  type CheckReport,
  checkPlugin,
  type PackResult,
  packPlugin,
} from '../../packages/plugin-kit/src/index.ts';
import { checkPullRequest, describePackage } from '../community-repo/plugins/check.ts';
import { canonicalJson } from '../community-repo/plugins/format.ts';

const REPO_ROOT = join(import.meta.dirname, '..', '..');
const encoder = new TextEncoder();

interface Built {
  report: CheckReport;
  pack: PackResult;
}

const SAMPLES = ['sample-plugin', 'sample-app-plugin'] as const;
const built = new Map<string, Built>();
let work: string;

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), 'msm-samples-'));
  for (const sample of SAMPLES) {
    const root = join(REPO_ROOT, 'fixtures', sample);
    const out = join(work, sample, 'dist');
    await buildPlugin({ root, out });
    const sources = join(root, 'src');
    built.set(sample, {
      report: checkPlugin({ folder: out, sources }),
      pack: await packPlugin({ folder: out, out: join(work, sample, 'release'), sources }),
    });
  }
}, 120_000);

afterAll(async () => {
  if (work !== undefined) await rm(work, { recursive: true, force: true });
});

describe('the sample plugins with the kit', () => {
  it.each(SAMPLES)('%s builds, passes msm-plugin check and packs', (sample) => {
    const result = built.get(sample);
    expect(result?.report.ok).toBe(true);
    expect(result?.report.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
    expect(result?.pack.file).toMatch(/\.msmplugin$/);
  });

  it('the sample app plugin has nothing to warn about', () => {
    expect(built.get('sample-app-plugin')?.report.counts.warning).toBe(0);
  });

  it('the sample app plugin passes the catalogue check of a pull request adding it', async () => {
    const pack = built.get('sample-app-plugin')?.pack;
    if (pack === undefined) throw new Error('not packed');
    const bytes = new Uint8Array(await readFile(pack.file));
    const url = 'https://example.org/releases/sample.welcome-1.0.0.msmplugin';
    const version = await describePackage(bytes, {
      url,
      changelog: 'First version.',
      date: '2026-12-03',
    });
    expect(version.permissions).toHaveLength(9);
    expect(version.experimental).toHaveLength(15);
    expect(version.livePreview).toBe(true);
    const base = new Map<string, Uint8Array>([
      [
        'plugins/maintainers.json',
        encoder.encode(canonicalJson({ formatVersion: 1, maintainers: ['maya'] })),
      ],
      ['plugins/recalled.json', encoder.encode(canonicalJson({ formatVersion: 1, recalled: [] }))],
    ]);
    const head = new Map(base);
    head.set(
      'plugins/sample.welcome/plugin.json',
      encoder.encode(
        canonicalJson({
          author: 'MCSuperMods',
          formatVersion: 1,
          id: 'sample.welcome',
          licence: 'MIT',
          name: 'Welcome kit',
          owner: 'ann',
          pictures: [],
          sentence: 'A welcome message for every player, with a board, a Studio and a theme.',
          source: 'https://github.com/ann/sample.welcome',
          versions: [version],
        }),
      ),
    );
    const result = await checkPullRequest({
      base,
      head,
      author: 'ann',
      fetcher: async (asked) =>
        asked === url
          ? new Response(new Uint8Array(bytes))
          : new Response('missing', { status: 404 }),
    });
    expect(result.packagesChecked).toBe(true);
    expect(result.findings.filter((finding) => finding.severity === 'error')).toEqual([]);
    // A new plugin is always read by a maintainer: the verdict is review, never refused.
    expect(result.verdict).toBe('review');
  });
});
