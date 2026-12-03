import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  APP_POINT_NAMES,
  PLUGIN_PERMISSION_CODES,
  POINT_PERMISSIONS,
  validateManifest,
} from '@msm/plugin-api';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  buildPlugin,
  type CheckReport,
  checkPlugin,
  packPlugin,
} from '../../packages/plugin-kit/src/index.ts';
import {
  APP_API_RANGE,
  addTsconfigReference,
  CONTENT_API_RANGE,
  EXTERNAL_DEV_DEPENDENCIES,
  EXTERNAL_SCRIPTS,
  externalPluginFiles,
  NewPluginError,
  PERMISSION_ORDER,
  parsePoints,
  planScaffold,
  pluginFiles,
  SCAFFOLD_POINTS,
  type ScaffoldPoint,
  scaffoldExternalPlugin,
  scaffoldPlugin,
  validateExternalPluginName,
  validatePluginName,
} from './index.ts';

const REPO_ROOT = join(import.meta.dirname, '..', '..');

const ROOT_TSCONFIG = `{
  "files": [],
  "references": [
    { "path": "packages/plugin-api" },
    { "path": "packages/plugins/zeta" },
    { "path": "tools" }
  ]
}
`;

describe('validatePluginName', () => {
  it.each(['resourcepack', 'blocks-items', 'a1'])('accepts %j', (name) => {
    expect(() => validatePluginName(name)).not.toThrow();
  });

  it.each(['', 'Bad', '1x', '-x', 'a_b', 'a/b', '../x'])('rejects %j', (name) => {
    expect(() => validatePluginName(name)).toThrow(NewPluginError);
  });
});

describe('addTsconfigReference', () => {
  it('inserts the reference in sorted order and keeps one-line entries', () => {
    const result = addTsconfigReference(ROOT_TSCONFIG, 'packages/plugins/alpha');
    expect(result).toBe(`{
  "files": [],
  "references": [
    { "path": "packages/plugin-api" },
    { "path": "packages/plugins/alpha" },
    { "path": "packages/plugins/zeta" },
    { "path": "tools" }
  ]
}
`);
  });

  it('returns undefined when the reference already exists', () => {
    expect(addTsconfigReference(ROOT_TSCONFIG, 'tools')).toBeUndefined();
  });
});

describe('pluginFiles', () => {
  it('declares the package, id and API range', () => {
    const files = pluginFiles('demo');
    const pkg = JSON.parse(files['package.json'] ?? '{}') as {
      name: string;
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(pkg.name).toBe('@msm/plugin-demo');
    expect(Object.keys(pkg.dependencies)).toEqual(['@msm/plugin-api', '@msm/schemas']);
    expect(Object.keys(pkg.devDependencies)).toEqual(['@msm/targets', '@types/node', 'vitest']);
    expect(files['src/index.ts']).toContain("id: 'msm.demo'");
    expect(files['src/index.ts']).toContain("apiVersion: '^1.0.0'");
    expect(files['src/index.ts']).toContain('contributes: {}');
  });
});

describe('scaffoldPlugin', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'msm-new-plugin-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('creates the layout and adds the root tsconfig reference', () => {
    writeFileSync(join(root, 'tsconfig.json'), ROOT_TSCONFIG);
    const result = scaffoldPlugin(root, 'demo');
    expect(result.packageName).toBe('@msm/plugin-demo');
    expect(result.dir).toBe('packages/plugins/demo');
    expect(result.tsconfigUpdated).toBe(true);
    expect(result.files).toEqual([
      'packages/plugins/demo/package.json',
      'packages/plugins/demo/src/index.ts',
      'packages/plugins/demo/src/kinds/index.ts',
      'packages/plugins/demo/src/lowering/index.ts',
      'packages/plugins/demo/test/plugin.test.ts',
      'packages/plugins/demo/tsconfig.json',
      'packages/plugins/demo/vitest.config.ts',
    ]);
    for (const file of result.files) expect(existsSync(join(root, file))).toBe(true);
    expect(readFileSync(join(root, 'tsconfig.json'), 'utf8')).toContain(
      '{ "path": "packages/plugins/demo" },\n    { "path": "packages/plugins/zeta" }',
    );
  });

  it('works without a root tsconfig', () => {
    const result = scaffoldPlugin(root, 'demo');
    expect(result.tsconfigUpdated).toBe(false);
    expect(existsSync(join(root, 'packages/plugins/demo/src/index.ts'))).toBe(true);
  });

  it('refuses to overwrite an existing plugin', () => {
    scaffoldPlugin(root, 'demo');
    expect(() => scaffoldPlugin(root, 'demo')).toThrow(/refusing to overwrite/);
  });

  it('rejects an invalid name before writing anything', () => {
    expect(() => scaffoldPlugin(root, '../escape')).toThrow(NewPluginError);
    expect(existsSync(join(root, 'packages'))).toBe(false);
  });
});

describe('validateExternalPluginName', () => {
  it('accepts a plugin name that is not a reserved namespace', () => {
    expect(() => validateExternalPluginName('greetings')).not.toThrow();
  });

  it.each(['minecraft', 'msm', 'Bad', '../x'])('rejects %j', (name) => {
    expect(() => validateExternalPluginName(name)).toThrow(NewPluginError);
  });
});

describe('the app points', () => {
  it('follow the plugin API: the fifteen points and the nine permissions, in order', () => {
    expect([...SCAFFOLD_POINTS]).toEqual([...APP_POINT_NAMES]);
    expect([...PERMISSION_ORDER]).toEqual([...PLUGIN_PERMISSION_CODES]);
  });

  it('reads --with: a list, all, or a refusal', () => {
    expect(parsePoints('views, commands')).toEqual(['commands', 'views']);
    expect(parsePoints('all')).toEqual([...SCAFFOLD_POINTS]);
    expect(() => parsePoints('')).toThrow(NewPluginError);
    expect(() => parsePoints('commands,editors')).toThrow(/Unknown point "editors"/);
  });

  it('adds what a point needs and asks only for the permissions the examples use', () => {
    expect(planScaffold(['views'])).toEqual({
      chosen: ['views'],
      points: ['views', 'liveViews'],
      content: ['elementKinds', 'elementTemplates'],
      permissions: [],
    });
    expect(planScaffold(['shortcuts']).points).toEqual(['commands', 'shortcuts', 'liveViews']);
    expect(planScaffold(['homeRows']).content).toContain('examples');
    expect(planScaffold(['fixes']).content).toContain('validators');
    const all = planScaffold(SCAFFOLD_POINTS);
    expect(all.points).toEqual([...SCAFFOLD_POINTS]);
    expect(all.permissions).toEqual(['project:write', 'ai:tools', 'game:hooks']);
    // The points that cannot work without a permission get it.
    for (const [point, permission] of Object.entries(POINT_PERMISSIONS)) {
      expect(planScaffold([point as ScaffoldPoint]).permissions).toContain(permission);
    }
  });
});

describe('externalPluginFiles', () => {
  const content = externalPluginFiles('greetings');
  const app = externalPluginFiles('greetings', ['commands', 'views', 'text']);
  const manifestOf = (files: Record<string, string>) =>
    JSON.parse(files['msm-plugin.json'] ?? '{}') as Record<string, unknown>;

  it('writes a version 1 manifest without --with, with the capabilities the scaffold uses', () => {
    const manifest = manifestOf(content);
    expect(validateManifest(manifest).ok).toBe(true);
    expect(manifest.manifestVersion).toBe(1);
    expect(manifest.apiVersion).toBe(CONTENT_API_RANGE);
    expect(manifest.capabilities).toEqual(['elementKinds', 'elementTemplates']);
    expect(Object.keys(manifest)).toEqual([...Object.keys(manifest)].sort());
  });

  it('writes a version 2 manifest with --with: experimental, viewKit, locales, permissions', () => {
    const manifest = manifestOf(app);
    expect(validateManifest(manifest).ok).toBe(true);
    expect(manifest).toMatchObject({
      manifestVersion: 2,
      apiVersion: APP_API_RANGE,
      capabilities: ['elementKinds', 'elementTemplates', 'commands', 'views', 'liveViews', 'text'],
      experimental: ['commands', 'views', 'liveViews', 'text'],
      permissions: ['project:write'],
      viewKit: 1,
      locales: ['locales/de.json'],
    });
    expect(manifest.data).toBeUndefined();
    expect(Object.keys(manifest)).toEqual([...Object.keys(manifest)].sort());
    expect(Object.keys(app).filter((path) => path.startsWith('src/points/'))).toEqual([
      'src/points/commands.ts',
      'src/points/views.ts',
      'src/points/live-views.ts',
    ]);
  });

  it('declares a public module package that builds, checks, packs and tests with the kit', () => {
    const pkg = JSON.parse(content['package.json'] ?? '{}') as {
      name: string;
      private: boolean;
      type: string;
      scripts: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(pkg.name).toBe('msm-plugin-greetings');
    expect(pkg.private).toBe(false);
    expect(pkg.type).toBe('module');
    expect(pkg.scripts).toEqual(EXTERNAL_SCRIPTS);
    expect(pkg.scripts.build).toBe('msm-plugin build');
    expect(Object.keys(pkg.devDependencies)).toEqual([
      '@msm/plugin-api',
      '@msm/plugin-kit',
      '@spyglassmc/mcdoc-cli',
      'typescript',
      'vitest',
    ]);
    expect(pkg.devDependencies['@msm/plugin-api']).toBe('^1.0.0');
    const appPkg = JSON.parse(app['package.json'] ?? '{}') as {
      devDependencies: Record<string, string>;
    };
    expect(appPkg.devDependencies['@msm/plugin-api']).toBe(APP_API_RANGE);
  });

  it('follows the repository catalog for its tool versions', () => {
    const workspace = readFileSync(join(REPO_ROOT, 'pnpm-workspace.yaml'), 'utf8');
    const catalog = (name: string): string | undefined =>
      new RegExp(`^  "?${name.replace(/[/.@]/g, '\\$&')}"?: (\\S+)$`, 'm').exec(workspace)?.[1];
    expect(EXTERNAL_DEV_DEPENDENCIES['@spyglassmc/mcdoc-cli']).toBe(
      catalog('@spyglassmc/mcdoc-cli'),
    );
    for (const name of ['typescript', 'vitest']) {
      expect(EXTERNAL_DEV_DEPENDENCIES[name]).toBe(`^${catalog(name) ?? '?'}`);
    }
    const kit = JSON.parse(
      readFileSync(join(REPO_ROOT, 'packages/plugin-kit/package.json'), 'utf8'),
    ) as { version: string };
    expect(EXTERNAL_DEV_DEPENDENCIES['@msm/plugin-kit']).toBe(`^${kit.version}`);
  });

  it('compiles strictly without DOM or Node types', () => {
    const tsconfig = JSON.parse(content['tsconfig.json'] ?? '{}') as {
      compilerOptions: Record<string, unknown>;
    };
    expect(tsconfig.compilerOptions.strict).toBe(true);
    expect(tsconfig.compilerOptions.moduleResolution).toBe('bundler');
    expect(tsconfig.compilerOptions.lib).toEqual(['ES2022']);
    expect(tsconfig.compilerOptions.types).toEqual([]);
  });

  it('contributes one kind and one template under its own namespace', () => {
    const source = content['src/example.ts'] ?? '';
    expect(source).toContain("export const EXAMPLE_KIND = 'greetings:example';");
    expect(source).toContain("export const EXAMPLE_SCHEMA = '::greetings::greetings::Example';");
    expect(source).toContain("id: 'greetings-example'");
    const index = content['src/index.ts'] ?? '';
    expect(index).toContain("apiVersion: '^1.0.0'");
    expect(index).not.toContain('\\`');
    // The search data example stays a comment: the template builds on any 1.x plugin API.
    expect(index).toContain("//       opens: { type: 'template', id: 'greetings-example' },");
    expect(index).not.toMatch(/^\s*searchData:/m);
    // devState is only offered as a comment with app points (it needs 1.32.0).
    expect(index).not.toContain('devState');
    expect(app['src/index.ts']).toContain('// devState: {');
    expect(content['mcdoc/greetings.mcdoc']).toContain('struct Example {');
    expect(content['scripts/build.mjs']).toBeUndefined();
  });
});

describe('scaffoldExternalPlugin', () => {
  let parent: string;

  beforeEach(() => {
    parent = mkdtempSync(join(tmpdir(), 'msm-new-plugin-external-'));
  });

  afterEach(() => {
    rmSync(parent, { recursive: true, force: true });
  });

  it('writes the project into a new folder', () => {
    const dir = join(parent, 'msm-plugin-greetings');
    const result = scaffoldExternalPlugin(dir, 'greetings');
    expect(result.packageName).toBe('msm-plugin-greetings');
    expect(result.dir).toBe(dir);
    expect(result.files).toEqual([
      '.gitignore',
      'README.md',
      'mcdoc/greetings.mcdoc',
      'msm-plugin.json',
      'package.json',
      'pnpm-workspace.yaml',
      'src/example.ts',
      'src/index.ts',
      'test/plugin.test.ts',
      'tsconfig.json',
    ]);
    expect(result.points).toEqual([]);
    for (const file of result.files) expect(existsSync(join(dir, file))).toBe(true);
  });

  it('writes every point with --with all', () => {
    const result = scaffoldExternalPlugin(join(parent, 'all'), 'greetings', [...SCAFFOLD_POINTS]);
    expect(result.points).toEqual([...SCAFFOLD_POINTS]);
    expect(result.permissions).toEqual(['project:write', 'ai:tools', 'game:hooks']);
    expect(result.files).toContain('data.json');
    expect(result.files).toContain('locales/de.json');
    expect(result.files.filter((file) => file.startsWith('src/points/'))).toHaveLength(11);
  });

  it('refuses a folder that exists', () => {
    expect(() => scaffoldExternalPlugin(parent, 'greetings')).toThrow(/refusing to overwrite/);
  });

  it('rejects a reserved name before writing anything', () => {
    const dir = join(parent, 'x');
    expect(() => scaffoldExternalPlugin(dir, 'minecraft')).toThrow(NewPluginError);
    expect(existsSync(dir)).toBe(false);
  });
});

/**
 * The exit criterion of B860: every point alone, all together and none (a content plugin), each
 * scaffolded, built with the kit, passing `msm-plugin check` and its own tests. The scaffolds
 * share one `node_modules` with links to the workspace's kit, plugin API, mcdoc-cli and Vitest,
 * as a maker's `pnpm install` would give them.
 */
describe('every scaffold builds, checks and passes its own tests with the kit', () => {
  const choices: [string, ScaffoldPoint[]][] = [
    ['content', []],
    ...SCAFFOLD_POINTS.map((point): [string, ScaffoldPoint[]] => [point.toLowerCase(), [point]]),
    ['all', [...SCAFFOLD_POINTS]],
  ];
  const reports = new Map<string, CheckReport>();
  let parent: string;

  beforeAll(async () => {
    parent = mkdtempSync(join(tmpdir(), 'msm-new-plugin-points-'));
    const modules = join(parent, 'node_modules');
    const link = (name: string, target: string): void => {
      mkdirSync(join(modules, name, '..'), { recursive: true });
      symlinkSync(realpathSync(target), join(modules, name), 'junction');
    };
    link('@msm/plugin-api', join(REPO_ROOT, 'packages/plugin-api'));
    link('@msm/plugin-kit', join(REPO_ROOT, 'packages/plugin-kit'));
    link(
      '@spyglassmc/mcdoc-cli',
      join(import.meta.dirname, '..', 'node_modules/@spyglassmc/mcdoc-cli'),
    );
    link('vitest', join(import.meta.dirname, '..', 'node_modules/vitest'));
    for (const [folder, points] of choices) {
      const dir = join(parent, folder);
      scaffoldExternalPlugin(dir, 'greetings', points);
      await buildPlugin({ root: dir });
      reports.set(folder, checkPlugin({ folder: join(dir, 'dist'), sources: join(dir, 'src') }));
    }
  }, 240_000);

  afterAll(() => {
    if (parent !== undefined) rmSync(parent, { recursive: true, force: true });
  });

  it.each(choices.map(([folder]) => folder))('%s passes msm-plugin check', (folder) => {
    const report = reports.get(folder);
    const errors = report?.problems.filter((problem) => problem.severity === 'error');
    expect(errors).toEqual([]);
    // With app points the scaffold names its kind's live view, so nothing is even a warning.
    // A content plugin (manifest version 1) cannot, which the check says.
    const warnings = report?.problems.filter((problem) => problem.severity === 'warning');
    expect(warnings?.map((problem) => problem.code)).toEqual(
      folder === 'content' ? ['kit.no-live-view'] : [],
    );
  });

  it('packs the plugin with every point', async () => {
    const dir = join(parent, 'all');
    const result = await packPlugin({
      folder: join(dir, 'dist'),
      out: join(dir, 'release'),
      sources: join(dir, 'src'),
    });
    expect(result.file.endsWith('greetings-0.1.0.msmplugin')).toBe(true);
    expect(result.files).toEqual([
      'msm-plugin.json',
      'data.json',
      'locales/de.json',
      'main.js',
      'symbols.json',
    ]);
  });

  it('each passes its own tests, one test per point', () => {
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !key.startsWith('VITEST')),
    );
    const report = join(parent, 'vitest-report.json');
    const run = spawnSync(
      process.execPath,
      [
        join(parent, 'node_modules/vitest/vitest.mjs'),
        'run',
        '--reporter=json',
        `--outputFile=${report}`,
      ],
      { cwd: parent, env, encoding: 'utf8', timeout: 240_000 },
    );
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0);
    const results = JSON.parse(readFileSync(report, 'utf8')) as {
      numFailedTests: number;
      testResults: { name: string; assertionResults: { title: string; status: string }[] }[];
    };
    expect(results.numFailedTests).toBe(0);
    const byFolder = new Map(
      results.testResults.map((file) => [
        file.name.slice(parent.length + 1).split(/[\\/]/)[0],
        file.assertionResults,
      ]),
    );
    for (const [folder, points] of choices) {
      const tests = byFolder.get(folder) ?? [];
      expect(tests.every((test) => test.status === 'passed')).toBe(true);
      // Three tests of the content, and one for each point in the plugin.
      expect(tests).toHaveLength(
        3 + (points.length === 0 ? 0 : planScaffold(points).points.length),
      );
      for (const point of points) {
        expect(tests.some((test) => test.title.startsWith(`${point}:`))).toBe(true);
      }
    }
  }, 240_000);
});
