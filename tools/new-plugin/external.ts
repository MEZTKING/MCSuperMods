/**
 * The standalone plugin project of `tools/new-plugin --external <dir> [--with <points>]`: a
 * plugin a maker builds, checks, packs and tests with `@msm/plugin-kit` (`msm-plugin build`,
 * `check`, `pack`, and `createTestHost` in Vitest), as `fixtures/sample-plugin` and
 * `fixtures/sample-app-plugin` are.
 *
 * Without `--with` it is a content plugin (manifest version 1): one element kind
 * `<name>:example`, one template, an mcdoc type and a test. With `--with` it is an app plugin
 * (manifest version 2, ADR 0137): the same content plus one commented example and one test for
 * each chosen point (`points.ts`), and only the permissions those examples need.
 *
 * Only erasable TypeScript syntax and `node:` imports are allowed here.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { displayName, NewPluginError, validateExternalPluginName } from './names.ts';
import {
  DATA_POINTS,
  GERMAN_WORDS,
  planScaffold,
  pointData,
  pointModule,
  pointTest,
  type ScaffoldPlan,
  type ScaffoldPoint,
} from './points.ts';

const packageVersion = (folder: string): string =>
  (
    JSON.parse(
      readFileSync(
        join(
          dirname(fileURLToPath(import.meta.url)),
          '..',
          '..',
          'packages',
          folder,
          'package.json',
        ),
        'utf8',
      ),
    ) as { version: string }
  ).version;

/** The `@msm/plugin-api` package version, which names the release tarball. */
export const PLUGIN_API_PACKAGE_VERSION = packageVersion('plugin-api');

/** The `@msm/plugin-kit` package version. */
export const PLUGIN_KIT_PACKAGE_VERSION = packageVersion('plugin-kit');

/** The plugin API range of a content plugin (manifest version 1). */
export const CONTENT_API_RANGE = '^1.0.0';

/** The plugin API range of a plugin with app points: 1.31.0 added them. */
export const APP_API_RANGE = '^1.31.0';

/**
 * The devDependencies of a scaffolded external plugin, besides `@msm/plugin-api` (at the
 * plugin's API range). The versions follow the repository's pnpm catalog (a test compares
 * them); `@spyglassmc/mcdoc-cli` is pinned exactly, as the kit's schema export expects.
 */
export const EXTERNAL_DEV_DEPENDENCIES: Readonly<Record<string, string>> = {
  '@msm/plugin-kit': `^${PLUGIN_KIT_PACKAGE_VERSION}`,
  '@spyglassmc/mcdoc-cli': '0.1.63',
  typescript: '^6.0.3',
  vitest: '^5.1.0',
};

/** The scripts of a scaffolded external plugin. */
export const EXTERNAL_SCRIPTS: Readonly<Record<string, string>> = {
  build: 'msm-plugin build',
  check: 'msm-plugin check',
  pack: 'msm-plugin pack --out release',
  test: 'vitest run',
  typecheck: 'tsc --noEmit',
};

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** Sorts an object's keys, for the manifest (project files keep sorted keys). */
const sorted = (value: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/** The point modules a plan writes, in point order. */
function modulesOf(plan: ScaffoldPlan, names: { name: string; title: string }) {
  return plan.points.flatMap((point) => {
    const module = pointModule(point, names);
    return module === undefined ? [] : [module];
  });
}

function contentSource(name: string, title: string, plan: ScaffoldPlan | undefined): string {
  const kind = `${name}:example`;
  const schema = `::${name}::${name}::Example`;
  const examples = plan?.content.includes('examples') === true;
  const validators = plan?.content.includes('validators') === true;
  const types = [
    'Element',
    'ElementKind',
    'ElementTemplate',
    ...(examples ? ['ExampleProject'] : []),
    'Json',
    'OutputFile',
    ...(validators ? ['Problem', 'ProjectValidator'] : []),
    'TargetFacts',
  ];
  return `/**
 * The content of \`${name}\`: the element kind \`${kind}\`, its lowering and a template${examples ? ', an example' : ''}${validators ? ' and a validator' : ''}.
 */
import type {
${types.map((type) => `  ${type},`).join('\n')}
} from '@msm/plugin-api';

/** The kind id: the namespace must be neither \`minecraft\` nor \`msm\`. */
export const EXAMPLE_KIND = '${kind}';

/** The mcdoc type of the kind's data, exported to \`dist/symbols.json\` from \`mcdoc/${name}.mcdoc\`. */
export const EXAMPLE_SCHEMA = '${schema}';

/** The text a new example starts with. */
export const DEFAULT_TEXT = 'Hello';
${
  validators
    ? `
/** The problem code of an example without text; \`src/points/fixes.ts\` fixes it. */
export const EMPTY_TEXT = '${name}.empty-text';
`
    : ''
}
/** The text of an example's data, or \`''\`. */
export function textOf(data: Json | undefined): string {
  return typeof data === 'object' && data !== null && !Array.isArray(data) && typeof data.text === 'string'
    ? data.text
    : '';
}

/**
 * Lowers an example element to one language key, \`<ns>.example.<path>\`, in
 * \`assets/<ns>/lang/en_us.json\` (declared \`merge: 'object'\`, so several elements share the
 * file). Folder names come from the target, never from a version literal.
 */
export function lowerExample(element: Element, target: TargetFacts): OutputFile[] {
  const colon = element.id.indexOf(':');
  const namespace = element.id.slice(0, colon);
  const path = element.id.slice(colon + 1);
  return [
    {
      path: \`assets/\${namespace}/\${target.folders.resource.lang}/en_us.json\`,
      contents: { [\`\${namespace}.example.\${path.replaceAll('/', '.')}\`]: textOf(element.data) },
      layer: 'resourcepack',
      schema: '::java::assets::lang::Lang',
      merge: 'object',
    },
  ];
}

export const exampleKind: ElementKind = {
  id: EXAMPLE_KIND,
  schema: EXAMPLE_SCHEMA,
  folder: '${name}_example',
  defaultData: { text: DEFAULT_TEXT },
  lower: lowerExample,
};

export const exampleTemplate: ElementTemplate = {
  id: '${name}-example',
  kind: EXAMPLE_KIND,
  title: 'Example',
  description: 'One language key with a short text.',
  category: '${title}',
  data: ({ path }) => ({ text: \`Hello from \${path}\` }),
};
${
  examples
    ? `
/** A finished example to start from; the Home row's card opens it. */
export const helloExample: ExampleProject = {
  id: '${name}-hello',
  title: 'Hello example',
  description: 'One language key that says hello.',
  kind: EXAMPLE_KIND,
  category: '${title}',
  tags: ['language'],
  requiresKinds: [EXAMPLE_KIND],
  build: ({ namespace }) => ({
    elements: [{ id: \`\${namespace}:hello\`, kind: EXAMPLE_KIND, data: { text: DEFAULT_TEXT } }],
    assets: [],
  }),
};
`
    : ''
}${
  validators
    ? `
/** Reports an example without text; Things to fix offers the plugin's fix for it. */
export const emptyTextValidator: ProjectValidator = {
  id: '${name}.empty-text',
  kinds: [EXAMPLE_KIND],
  validate: ({ elements }) => {
    const problems: Problem[] = [];
    for (const element of elements) {
      if (element.kind !== EXAMPLE_KIND || textOf(element.data).trim() !== '') continue;
      problems.push({
        severity: 'warning',
        code: EMPTY_TEXT,
        message: \`The example \${element.id} has no text.\`,
        elementId: element.id,
        path: '/text',
      });
    }
    return problems;
  },
};
`
    : ''
}`;
}

function indexSource(name: string, plan: ScaffoldPlan | undefined, title: string): string {
  const range = plan === undefined ? CONTENT_API_RANGE : APP_API_RANGE;
  const content = ['exampleKind', 'exampleTemplate'];
  const entries = ['    elementKinds: [exampleKind],', '    elementTemplates: [exampleTemplate],'];
  if (plan?.content.includes('examples') === true) {
    content.push('helloExample');
    entries.push('    examples: [helloExample],');
  }
  if (plan?.content.includes('validators') === true) {
    content.push('emptyTextValidator');
    entries.push('    validators: [emptyTextValidator],');
  }
  const modules = plan === undefined ? [] : modulesOf(plan, { name, title });
  const imports = [
    "import { definePlugin } from '@msm/plugin-api';",
    `import { ${content.sort().join(', ')} } from './example';`,
    ...modules.map(
      (module) =>
        `import { ${module.exports.join(', ')} } from './${module.path.slice('src/'.length, -'.ts'.length)}';`,
    ),
  ];
  const appEntries = modules.flatMap((module) => module.exports.map((name) => `    ${name},`));
  const dataPoints = plan?.points.filter((point) => DATA_POINTS.includes(point)) ?? [];
  return `/**
 * \`${name}\`: a plugin for MCSuperMods.
 *
 * The app runs the bundle (\`dist/main.js\`, written by \`msm-plugin build\`) in a sandboxed
 * worker: no Node, DOM, network or storage of its own, and every function must return plain
 * data.${plan === undefined ? '' : ' Everything else it reaches goes through the `context` each call gets, within the permissions in `msm-plugin.json`.'} Import nothing but \`@msm/plugin-api\`; the build inlines it.
 */
${imports.join('\n')}

export default definePlugin({
  id: '${name}',
  apiVersion: '${range}',
  contributes: {
${entries.join('\n')}
${
  plan === undefined
    ? ''
    : `    // App points (plugin API 1.31.0)${dataPoints.length === 0 ? '' : `; ${dataPoints.join(', ')} ${dataPoints.length === 1 ? 'is' : 'are'} in data.json`}.
${appEntries.join('\n')}
    // Dev mode's state handover (plugin API 1.32.0: raise apiVersion here and in msm-plugin.json
    // to ^1.32.0): what the plugin keeps in memory, handed to the new worker each time
    // **Load a plugin I am building…** starts it again after a change.
    // devState: { save: () => state, restore: (value) => { state = value; } },
`
}    // Search data (plugin API 1.23.0): plain data that lets the app's search find this plugin's
    // things by the words people type. It needs no capability. The app checks it with
    // validateSearchContributions; an entry may open only this plugin's own templates,
    // starters, examples and kinds.
    // searchData: () => ({
    //   entries: [
    //     {
    //       id: 'short-text',
    //       title: 'Short text',
    //       sentence: 'One language key with a short text.',
    //       words: ['language key', 'translation'],
    //       opens: { type: 'template', id: '${name}-example' },
    //     },
    //   ],
    // }),
  },
});
`;
}

function testSource(name: string, title: string, plan: ScaffoldPlan | undefined): string {
  const tests =
    plan === undefined ? [] : plan.points.map((point) => pointTest(point, { name, title }));
  const imports = new Map<string, Set<string>>([
    [
      '@msm/plugin-api',
      new Set(['type Element', 'type PluginManifest', 'type TargetFacts', 'validateManifest']),
    ],
    ['@msm/plugin-kit', new Set(['createTestHost', 'type TestHostOptions', 'testProject'])],
    ['../src/example', new Set(['EXAMPLE_KIND', 'lowerExample'])],
  ]);
  for (const test of tests) {
    for (const [from, names] of Object.entries(test.imports)) {
      const set = imports.get(from) ?? new Set<string>();
      for (const item of names) set.add(item);
      imports.set(from, set);
    }
  }
  const named = (from: string): string => {
    const items = [...(imports.get(from) ?? [])].sort((a, b) => {
      const key = (item: string) => item.replace(/^type /, '').toLowerCase();
      return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
    });
    return `import { ${items.join(', ')} } from '${from}';`;
  };
  const hasData = plan?.points.some((point) => DATA_POINTS.includes(point)) === true;
  const hasText = plan?.points.includes('text') === true;
  const header = [
    named('@msm/plugin-api'),
    named('@msm/plugin-kit'),
    "import { describe, expect, it } from 'vitest';",
    ...(hasData ? ["import data from '../data.json' with { type: 'json' };"] : []),
    ...(hasText ? ["import german from '../locales/de.json' with { type: 'json' };"] : []),
    "import manifestJson from '../msm-plugin.json' with { type: 'json' };",
    named('../src/example'),
    "import plugin from '../src/index';",
    ...[...imports.keys()]
      .filter((from) => from.startsWith('../src/points/'))
      .sort()
      .map(named),
  ];
  return `/**
 * \`${name}\` in the kit's test host (\`createTestHost\` from \`@msm/plugin-kit\`), which runs the
 * plugin the way the app runs it: the manifest's permissions, the user action, the deadlines.
${plan === undefined ? '' : ' * One test for each app point the plugin uses.\n'} */
${header.join('\n')}

const validation = validateManifest(manifestJson);
if (!validation.ok) throw new Error(JSON.stringify(validation.problems));
const manifest: PluginManifest = validation.manifest;

/** A hand-written target: only the facts the plugin reads need realistic values. */
const TARGET = {
  id: 'mc-test',
  folders: { resource: { lang: 'lang' }, data: { function: 'function', tags: 'tags' } },
} as unknown as TargetFacts;

const element: Element = {
  formatVersion: 1,
  id: 'demo:greeting',
  kind: EXAMPLE_KIND,
  data: { text: 'Hello' },
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
};

const project = testProject({
  name: 'Demo mod',
  elements: [{ id: 'demo:greeting', kind: EXAMPLE_KIND, data: { text: 'Hello' } }],
});

const host = (options: TestHostOptions = {}) =>
  createTestHost(plugin, { manifest, project, target: TARGET, ...options });

describe('${name}', () => {
  it('declares its id and API range, in the code and in msm-plugin.json', () => {
    expect(plugin.id).toBe('${name}');
    expect(plugin.apiVersion).toBe(manifest.apiVersion);
  });

  it('starts in the test host as the app starts it', async () => {
    const description = await host().ready;
    expect(description.id).toBe('${name}');
  });

  it('lowers an element to a language key', () => {
    const files = lowerExample(element, TARGET);
    expect(files.map((file) => file.path)).toEqual(['assets/demo/lang/en_us.json']);
    expect(files[0]?.contents).toEqual({ 'demo.example.greeting': 'Hello' });
  });
${tests.map((test) => `\n${test.body}`).join('')}});
`;
}

function manifestOf(name: string, title: string, plan: ScaffoldPlan | undefined): string {
  const base: Record<string, unknown> = {
    apiVersion: plan === undefined ? CONTENT_API_RANGE : APP_API_RANGE,
    capabilities:
      plan === undefined ? ['elementKinds', 'elementTemplates'] : [...plan.content, ...plan.points],
    description: `${title}: a plugin for MCSuperMods.`,
    id: name,
    licence: 'MIT',
    main: 'main.js',
    manifestVersion: plan === undefined ? 1 : 2,
    name: title,
    schemas: ['symbols.json'],
    version: '0.1.0',
  };
  if (plan !== undefined) {
    base.experimental = [...plan.points];
    if (plan.permissions.length > 0) base.permissions = [...plan.permissions];
    if (plan.points.some((point) => DATA_POINTS.includes(point))) base.data = 'data.json';
    if (plan.points.includes('text')) base.locales = ['locales/de.json'];
    if (plan.points.includes('views')) base.viewKit = 1;
  }
  return json(sorted(base));
}

function readmeOf(name: string, title: string, plan: ScaffoldPlan | undefined): string {
  const kind = `${name}:example`;
  const appPart =
    plan === undefined
      ? `Add app points (commands, views, a Studio, a theme and more; plugin API 1.31.0) by scaffolding again with \`--with\`, or by hand following [the sample app plugin](https://github.com/MEZTKING/MCSuperMods/tree/main/fixtures/sample-app-plugin).`
      : `It also uses these app points (ADR 0137), each with a commented example and a test:

${plan.points
  .map((point) => {
    const module = pointModule(point, { name, title });
    const where =
      module !== undefined
        ? `\`${module.path}\``
        : point === 'text'
          ? '`locales/de.json`'
          : '`data.json`';
    return `- \`${point}\`: ${where}${plan.chosen.includes(point) ? '' : ' (added with the points you chose)'}`;
  })
  .join('\n')}

Permissions (the smallest list for these examples; the app asks the user before installing):
${plan.permissions.length === 0 ? 'none.' : plan.permissions.map((permission) => `\`${permission}\``).join(', ')}.`;
  return `# ${title}

A plugin for [MCSuperMods](https://github.com/MEZTKING/MCSuperMods), made with \`tools/new-plugin --external\`. It adds the element kind \`${kind}\` (one language key) and the template "Example" in the "${title}" group of Add element.

${appPart}

## Files

- \`msm-plugin.json\`: the manifest (version ${plan === undefined ? 1 : 2}). \`main\` and \`schemas\` are relative to the built folder, \`dist/\`; \`capabilities\` lists every contribution point the plugin uses${plan === undefined ? '' : ', `experimental` every app point, `permissions` what the plugin may reach'}.
- \`src/index.ts\`: the plugin. Ids start with your own namespace (\`${name}\`), never \`minecraft\` or \`msm\`. \`src/example.ts\`: the kind and its lowering.${plan === undefined ? '' : ' `src/points/`: one file per app point.'}
- \`mcdoc/${name}.mcdoc\`: the data types; the app draws the element form from them. Types live under \`::${name}\`.
- \`test/plugin.test.ts\`: the tests, in the kit's \`createTestHost\`.

## Set up

\`@msm/plugin-api\` and \`@msm/plugin-kit\` are not on npm yet. Until they are, download \`msm-plugin-api-<version>.tgz\` and \`msm-plugin-kit-<version>.tgz\` from the MCSuperMods Releases page, put them next to this folder and point the dependencies at them:

\`\`\`sh
pnpm add -D ../msm-plugin-api-${PLUGIN_API_PACKAGE_VERSION}.tgz ../msm-plugin-kit-${PLUGIN_KIT_PACKAGE_VERSION}.tgz
\`\`\`

Then install the rest with \`pnpm install\` (or \`npm install\`).

## Build, check, pack, test

\`\`\`sh
pnpm build      # msm-plugin build: dist/main.js, dist/symbols.json, dist/msm-plugin.json
pnpm check      # msm-plugin check: the app's checks and the catalogue's
pnpm run pack   # msm-plugin pack (pnpm pack alone is pnpm's own command): release/${name}-0.1.0.msmplugin
pnpm test       # vitest
pnpm typecheck  # tsc --noEmit
\`\`\`

## Try it in MCSuperMods

Load the built \`dist/\` folder with **Settings > Plugins > Load a plugin I am building…** (under More options): run \`pnpm build\` again after a change and the app starts the plugin again. To install it, add \`release/${name}-0.1.0.msmplugin\` with **Add a plugin from a file…**.

Plugins run in a sandboxed worker with time limits per call; a plugin that is too slow or crashes is marked failed until the next restart.
`;
}

/**
 * The files of a new external plugin project, keyed by path relative to its folder.
 *
 * @param points - The app points to scaffold (`--with`); none for a content plugin.
 */
export function externalPluginFiles(
  name: string,
  points: readonly ScaffoldPoint[] = [],
): Record<string, string> {
  validateExternalPluginName(name);
  const title = displayName(name);
  const plan = points.length === 0 ? undefined : planScaffold(points);
  const range = plan === undefined ? CONTENT_API_RANGE : APP_API_RANGE;
  const packageJson = {
    name: `msm-plugin-${name}`,
    version: '0.1.0',
    description: `${title}: a plugin for MCSuperMods.`,
    license: 'MIT',
    private: false,
    type: 'module',
    scripts: { ...EXTERNAL_SCRIPTS },
    devDependencies: sorted({ '@msm/plugin-api': range, ...EXTERNAL_DEV_DEPENDENCIES }),
  };
  const tsconfig = {
    compilerOptions: {
      strict: true,
      target: 'es2022',
      lib: ['ES2022'],
      module: 'esnext',
      moduleResolution: 'bundler',
      types: [],
      noEmit: true,
      isolatedModules: true,
      verbatimModuleSyntax: true,
      noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true,
      resolveJsonModule: true,
      skipLibCheck: true,
    },
    include: ['src', 'test'],
  };
  const files: Record<string, string> = {
    '.gitignore': 'node_modules/\ndist/\nrelease/\n',
    // pnpm refuses unreviewed install scripts; esbuild's (a dependency of the kit) only fetches
    // a binary that its platform package already provides.
    'pnpm-workspace.yaml': 'allowBuilds:\n  esbuild: false\n',
    'package.json': json(packageJson),
    'tsconfig.json': json(tsconfig),
    'msm-plugin.json': manifestOf(name, title, plan),
    'src/index.ts': indexSource(name, plan, title),
    'src/example.ts': contentSource(name, title, plan),
    [`mcdoc/${name}.mcdoc`]: `// The data of a \`${name}:example\` element. \`msm-plugin build\` exports this folder to
// \`dist/symbols.json\` under the module folder \`${name}\` (the plugin id up to the first dot),
// so the type is \`::${name}::${name}::Example\`.

/// One language key.
struct Example {
	/// The text of the key.
	text: string,
}
`,
    'test/plugin.test.ts': testSource(name, title, plan),
    'README.md': readmeOf(name, title, plan),
  };
  if (plan !== undefined) {
    for (const module of modulesOf(plan, { name, title })) files[module.path] = module.source;
    const data: Record<string, unknown> = {};
    for (const point of plan.points) {
      if (DATA_POINTS.includes(point)) data[point] = pointData(point, { name, title });
    }
    if (Object.keys(data).length > 0) files['data.json'] = json(sorted(data));
    if (plan.points.includes('text')) files['locales/de.json'] = json(GERMAN_WORDS);
  }
  return files;
}

export interface ExternalScaffoldResult {
  /** Package name, e.g. `msm-plugin-greetings`. */
  packageName: string;
  /** The absolute project folder. */
  dir: string;
  /** Every file written, relative to {@link ExternalScaffoldResult.dir}, POSIX separators, sorted. */
  files: string[];
  /** The app points in the plugin, in order (empty for a content plugin). */
  points: ScaffoldPoint[];
  /** The permissions its manifest asks for. */
  permissions: string[];
}

/** Creates a standalone external plugin project in `dir`, which must not exist. */
export function scaffoldExternalPlugin(
  dir: string,
  name: string,
  points: readonly ScaffoldPoint[] = [],
): ExternalScaffoldResult {
  validateExternalPluginName(name);
  const absoluteDir = resolve(dir);
  if (existsSync(absoluteDir)) {
    throw new NewPluginError(`${absoluteDir} already exists; refusing to overwrite it.`);
  }
  const files = externalPluginFiles(name, points);
  for (const [relativePath, content] of Object.entries(files)) {
    const target = join(absoluteDir, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, { flag: 'wx' });
  }
  const plan = points.length === 0 ? undefined : planScaffold(points);
  return {
    packageName: `msm-plugin-${name}`,
    dir: absoluteDir,
    files: Object.keys(files).sort(),
    points: plan?.points ?? [],
    permissions: plan?.permissions ?? [],
  };
}
