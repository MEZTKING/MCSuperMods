/**
 * `msm-plugin build`, `check` and `pack` (B844): the sample plugin (`fixtures/sample-plugin`)
 * built, checked and packed by the kit, and the package read by the app's own reader
 * (`app/src/main/platform/plugin-packages.ts`); then the checks that fail, on small plugins
 * written to a temporary folder.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { readPluginPackage } from '../../../app/src/main/platform/plugin-packages.ts';
import {
  type CheckReport,
  checkPlugin,
  looksLikeId,
  main,
  PackError,
  packPlugin,
  sha256Hex,
} from '../src/index.ts';

const SAMPLE = fileURLToPath(new URL('../../../fixtures/sample-plugin/', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'msm-plugin-kit-'));
afterAll(() => rmSync(work, { recursive: true, force: true }));

/** Runs the command and keeps what it printed. */
async function cli(...argv: string[]): Promise<{ code: number; out: string; err: string }> {
  let out = '';
  let err = '';
  const code = await main(argv, {
    out: (text) => {
      out += `${text}\n`;
    },
    err: (text) => {
      err += `${text}\n`;
    },
    cwd: work,
  });
  return { code, out, err };
}

const codes = (report: CheckReport, severity?: string) =>
  report.problems
    .filter((problem) => severity === undefined || problem.severity === severity)
    .map((problem) => problem.code);

describe('the sample plugin with the kit', () => {
  const dist = join(work, 'sample-dist');

  it('builds, checks and packs, and the app reads the package', async () => {
    const built = await cli('build', SAMPLE, '--out', dist);
    expect(built.err).toBe('');
    expect(built.code).toBe(0);
    for (const file of ['main.js', 'msm-plugin.json', 'symbols.json']) {
      expect(readFileSync(join(dist, file)).length).toBeGreaterThan(0);
    }
    const symbols = JSON.parse(readFileSync(join(dist, 'symbols.json'), 'utf8')) as {
      ref: string;
      mcdoc: Record<string, unknown>;
    };
    expect(symbols.ref).toMatch(/^sample\.greetings@1\.0\.0:sha256:[0-9a-f]{64}$/);
    expect(Object.keys(symbols.mcdoc).every((path) => path.startsWith('::sample::'))).toBe(true);

    const checked = await cli('check', dist, '--json', '--report', 'report.json');
    expect(checked.code).toBe(0);
    const report = JSON.parse(checked.out) as CheckReport;
    expect(report).toMatchObject({
      reportVersion: 1,
      ok: true,
      plugin: { id: 'sample.greetings', version: '1.0.0', manifestVersion: 1 },
    });
    expect(codes(report, 'error')).toEqual([]);
    // Manifest version 1 cannot name a live view for its kind: a warning, not an error.
    expect(codes(report)).toContain('kit.no-live-view');
    expect(JSON.parse(readFileSync(join(work, 'report.json'), 'utf8'))).toEqual(report);

    // With the sources, the API members the plugin imports are listed.
    const withSources = checkPlugin({ folder: dist, sources: join(SAMPLE, 'src') });
    expect(withSources.ok).toBe(true);

    const packed = await cli('pack', dist, '--out', 'packages', '--json');
    expect(packed.err).toBe('');
    expect(packed.code).toBe(0);
    const result = JSON.parse(packed.out) as { file: string; sha256: string; files: string[] };
    expect(result.file).toBe(join(work, 'packages', 'sample.greetings-1.0.0.msmplugin'));
    expect(result.files[0]).toBe('msm-plugin.json');

    const bytes = new Uint8Array(readFileSync(result.file));
    expect(readFileSync(`${result.file}.sha256`, 'utf8')).toBe(
      `${sha256Hex(bytes)}  sample.greetings-1.0.0.msmplugin\n`,
    );
    const read = readPluginPackage(bytes);
    expect(read.sha256).toBe(result.sha256);
    expect(read.manifest).toEqual(
      JSON.parse(readFileSync(join(SAMPLE, 'msm-plugin.json'), 'utf8')),
    );
    expect([...read.files.keys()].sort()).toEqual(['main.js', 'msm-plugin.json', 'symbols.json']);
    expect(read.files.get('main.js')).toEqual(new Uint8Array(readFileSync(join(dist, 'main.js'))));
  });

  it('packs the same bytes twice', () => {
    const first = packPlugin({ folder: dist, out: join(work, 'again-1') });
    const second = packPlugin({ folder: dist, out: join(work, 'again-2') });
    expect(second.sha256).toBe(first.sha256);
  });
});

/** Writes a small version 2 plugin and returns its folder. */
function plugin(
  name: string,
  source: string,
  manifest: Record<string, unknown> = {},
  files: Record<string, string> = {},
): string {
  const folder = join(work, name);
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, 'msm-plugin.json'),
    JSON.stringify({
      apiVersion: '^1.31.0',
      capabilities: ['commands'],
      description: 'A test plugin.',
      experimental: ['commands'],
      id: 'test.kit',
      main: 'main.js',
      manifestVersion: 2,
      name: 'Kit test',
      permissions: [],
      schemas: [],
      version: '1.0.0',
      ...manifest,
    }),
  );
  writeFileSync(join(folder, 'main.js'), source);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(folder, path, '..'), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  return folder;
}

const commandSource = (body: string, title = 'Say hello') => `
defineMsmPlugin({
  id: 'test.kit',
  apiVersion: '^1.31.0',
  contributes: { commands: [{ id: 'test.hello', title: ${JSON.stringify(title)}, run: ${body} }] },
});
`;

describe('the check', () => {
  it('passes a small plugin, and packs it so the app reads it', () => {
    const folder = plugin(
      'good',
      commandSource('() => 1'),
      {},
      { 'locales/en.json': '{"hi":"Hello"}' },
    );
    writeFileSync(
      join(folder, 'msm-plugin.json'),
      JSON.stringify({
        ...JSON.parse(readFileSync(join(folder, 'msm-plugin.json'), 'utf8')),
        locales: ['locales/en.json'],
      }),
    );
    const report = checkPlugin({ folder });
    expect(codes(report, 'error')).toEqual([]);
    expect(report.ok).toBe(true);
    const packed = packPlugin({ folder, out: join(work, 'good-out') });
    const read = readPluginPackage(new Uint8Array(readFileSync(packed.file)));
    expect([...read.files.keys()]).toEqual(['msm-plugin.json', 'locales/en.json', 'main.js']);
  });

  it('fails a manifest the app would refuse, with exit code 1', async () => {
    const folder = plugin('bad-manifest', commandSource('() => 1'), { id: 'Not An Id' });
    const result = await cli('check', folder);
    expect(result.code).toBe(1);
    expect(result.out).toContain('plugin.manifest-invalid');
    expect(() => packPlugin({ folder, out: join(work, 'never') })).toThrow(PackError);
  });

  it('fails a missing bundle, and one that throws as it loads', () => {
    const missing = plugin('missing', '', { main: 'other.js' });
    expect(codes(checkPlugin({ folder: missing }), 'error')).toContain('kit.file-missing');
    const crashing = plugin('crashing', 'throw new Error("no");');
    expect(codes(checkPlugin({ folder: crashing }), 'error')).toContain('plugin.crashed');
  });

  it('fails a contribution whose capability is not declared, and notes one declared unused', () => {
    const undeclared = plugin('undeclared', commandSource('() => 1'), {
      capabilities: ['fixes'],
      experimental: ['fixes'],
    });
    const report = checkPlugin({ folder: undeclared });
    expect(report.ok).toBe(false);
    expect(codes(report, 'error')).toContain('plugin.capability-missing');
    expect(codes(report)).toContain('kit.capability-unused');
  });

  it('warns of a call whose permission is not declared, and of a label that looks like an id', () => {
    const folder = plugin(
      'labels',
      commandSource('(ctx) => ctx.project.info()', 'test.hello_world'),
    );
    const report = checkPlugin({ folder });
    expect(report.ok).toBe(true);
    expect(codes(report, 'warning')).toEqual(
      expect.arrayContaining(['kit.permission-undeclared', 'kit.label-looks-like-id']),
    );
    expect(looksLikeId('test.hello_world')).toBe(true);
    expect(looksLikeId('Say hello')).toBe(false);
  });

  it('names the experimental members the sources import', () => {
    const folder = plugin(
      'experimental',
      commandSource('() => 1'),
      {},
      {
        'src/index.ts': "import { definePlugin, type AppContributions } from '@msm/plugin-api';\n",
      },
    );
    const report = checkPlugin({ folder, sources: join(folder, 'src') });
    expect(report.api.experimental).toContain('AppContributions');
    expect(codes(report, 'info')).toContain('kit.experimental-api');
  });

  it('answers an unknown command or option with exit code 2', async () => {
    expect((await cli('lint')).code).toBe(2);
    expect((await cli('check', '--out', 'x')).code).toBe(2);
    expect((await cli()).code).toBe(2);
    expect((await cli('--version')).out.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
