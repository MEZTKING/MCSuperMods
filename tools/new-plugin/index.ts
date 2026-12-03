/**
 * Scaffolds a built-in MSM plugin package, or a standalone external plugin project.
 *
 * Usage:
 *   node tools/new-plugin/index.ts <name> [--root <repo-root>]
 *   node tools/new-plugin/index.ts <name> --external <dir> [--with <points>|all]
 *
 * Creates `packages/plugins/<name>/` as the package `@msm/plugin-<name>` with the layout
 * from `packages/plugins/CLAUDE.md` (`src/index.ts`, `src/kinds/`, `src/lowering/`,
 * `test/plugin.test.ts`, `package.json`, `tsconfig.json`, `vitest.config.ts`), refuses to
 * overwrite an existing folder, adds the package to the root `tsconfig.json` references
 * (sorted by path) and prints the next steps. `--root` defaults to this repository; tests
 * pass a temporary directory.
 *
 * With `--external <dir>` it instead writes a standalone third-party plugin project into
 * `<dir>` (which must not exist), built, checked, packed and tested with `@msm/plugin-kit`;
 * `--with` adds app points (ADR 0137). See `external.ts` and `points.ts`.
 *
 * Only erasable TypeScript syntax and `node:` imports are allowed here.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { scaffoldExternalPlugin } from './external.ts';
import { NewPluginError, validatePluginName } from './names.ts';
import { parsePoints, type ScaffoldPoint } from './points.ts';

export {
  APP_API_RANGE,
  CONTENT_API_RANGE,
  EXTERNAL_DEV_DEPENDENCIES,
  EXTERNAL_SCRIPTS,
  type ExternalScaffoldResult,
  externalPluginFiles,
  PLUGIN_API_PACKAGE_VERSION,
  PLUGIN_KIT_PACKAGE_VERSION,
  scaffoldExternalPlugin,
} from './external.ts';
export {
  displayName,
  NewPluginError,
  PLUGIN_NAME_PATTERN,
  RESERVED_EXTERNAL_NAMES,
  validateExternalPluginName,
  validatePluginName,
} from './names.ts';
export {
  PERMISSION_ORDER,
  parsePoints,
  planScaffold,
  SCAFFOLD_POINTS,
  type ScaffoldPlan,
  type ScaffoldPoint,
} from './points.ts';

/** The plugin API range a freshly scaffolded plugin declares. */
export const SCAFFOLD_API_RANGE = '^1.0.0';

export interface ScaffoldResult {
  /** Package name, e.g. `@msm/plugin-resourcepack`. */
  packageName: string;
  /** Plugin directory relative to the root, POSIX separators. */
  dir: string;
  /** Every file written, relative to the root, POSIX separators, sorted. */
  files: string[];
  /** Whether the root `tsconfig.json` gained a reference (false when it has none to edit). */
  tsconfigUpdated: boolean;
}

const VITEST_CONFIG = `import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['test/**/*.test.ts'], environment: 'node' } });
`;

/** The files of a new plugin, keyed by path relative to the plugin folder. */
export function pluginFiles(name: string): Record<string, string> {
  const packageName = `@msm/plugin-${name}`;
  const id = `msm.${name}`;
  const packageJson = {
    name: packageName,
    version: '0.0.0',
    private: true,
    license: 'MIT',
    type: 'module',
    exports: { '.': { types: './src/index.ts', default: './src/index.ts' } },
    scripts: { test: 'vitest run' },
    dependencies: { '@msm/plugin-api': 'workspace:*', '@msm/schemas': 'workspace:*' },
    devDependencies: {
      '@msm/targets': 'workspace:*',
      '@types/node': 'catalog:',
      vitest: 'catalog:',
    },
  };
  const tsconfig = `{
  "extends": "../../../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": ".",
    "outDir": "dist-types",
    "types": ["node"]
  },
  "include": ["src", "test", "vitest.config.ts"],
  "references": [
    { "path": "../../plugin-api" },
    { "path": "../../schemas" },
    { "path": "../../targets/all" }
  ]
}
`;
  return {
    'package.json': `${JSON.stringify(packageJson, null, 2)}\n`,
    'tsconfig.json': tsconfig,
    'vitest.config.ts': VITEST_CONFIG,
    'src/index.ts': `/**
 * \`${packageName}\`: built-in MSM plugin.
 */
import { definePlugin } from '@msm/plugin-api';

export default definePlugin({
  id: '${id}',
  apiVersion: '${SCAFFOLD_API_RANGE}',
  contributes: {},
});
`,
    'src/kinds/index.ts': `/**
 * Element kinds contributed by \`${packageName}\`. One module per kind; none yet.
 */
export {};
`,
    'src/lowering/index.ts': `/**
 * Pure lowering functions (\`lower(element, target) -> OutputFile[]\`) for
 * \`${packageName}\`. None yet.
 */
export {};
`,
    'test/plugin.test.ts': `import { describe, expect, it } from 'vitest';
import plugin from '../src/index';

describe('${packageName}', () => {
  it('declares its id and API range', () => {
    expect(plugin.id).toBe('${id}');
    expect(plugin.apiVersion).toBe('${SCAFFOLD_API_RANGE}');
    expect(Object.isFrozen(plugin)).toBe(true);
  });
});
`,
  };
}

interface TsconfigReference {
  path: string;
  [key: string]: unknown;
}

/**
 * Returns the root `tsconfig.json` text with `path` added to `references`, sorted by path,
 * or `undefined` when the reference is already present.
 */
export function addTsconfigReference(text: string, path: string): string | undefined {
  const config = JSON.parse(text) as { references?: TsconfigReference[] } & Record<string, unknown>;
  const references = config.references ?? [];
  if (references.some((reference) => reference.path === path)) return undefined;
  config.references = [...references, { path }].sort((a, b) =>
    a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
  );
  // Keep `{ "path": "…" }` entries on one line, as Biome formats them.
  return `${JSON.stringify(config, null, 2).replace(/\{\n\s+"path": ("[^"\n]*")\n\s+\}/g, '{ "path": $1 }')}\n`;
}

/** Creates the plugin package under `root`. */
export function scaffoldPlugin(root: string, name: string): ScaffoldResult {
  validatePluginName(name);
  const dir = `packages/plugins/${name}`;
  const absoluteDir = join(root, dir);
  if (existsSync(absoluteDir)) {
    throw new NewPluginError(`${dir} already exists; refusing to overwrite it.`);
  }
  const files = pluginFiles(name);
  for (const [relativePath, content] of Object.entries(files)) {
    const target = join(absoluteDir, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, { flag: 'wx' });
  }
  let tsconfigUpdated = false;
  const tsconfigPath = join(root, 'tsconfig.json');
  if (existsSync(tsconfigPath)) {
    const updated = addTsconfigReference(readFileSync(tsconfigPath, 'utf8'), dir);
    if (updated !== undefined) {
      writeFileSync(tsconfigPath, updated);
      tsconfigUpdated = true;
    }
  }
  return {
    packageName: `@msm/plugin-${name}`,
    dir,
    files: Object.keys(files)
      .map((file) => `${dir}/${file}`)
      .sort(),
    tsconfigUpdated,
  };
}

// --- The command ------------------------------------------------------------------------------

const USAGE =
  'Usage: node tools/new-plugin/index.ts <name> [--root <repo-root>]\n' +
  '       node tools/new-plugin/index.ts <name> --external <dir> [--with <points>|all]\n' +
  '  points: commands, shortcuts, homeRows, settingsPages, studioLayouts, studioSections, views,\n' +
  '          liveViews, fixes, aiTools, themes, tryItTools, exportSteps, hooks, text';

function mainExternal(name: string, dir: string, points: readonly ScaffoldPoint[]): void {
  const result = scaffoldExternalPlugin(dir, name, points);
  console.log(`new-plugin: created the external plugin ${result.packageName} in ${result.dir}`);
  for (const file of result.files) console.log(`  ${file}`);
  if (result.points.length > 0) {
    console.log(`App points: ${result.points.join(', ')}`);
    console.log(
      `Permissions: ${result.permissions.length === 0 ? 'none' : result.permissions.join(', ')}`,
    );
  }
  console.log('Next steps (in that folder):');
  console.log(
    '  1. Add @msm/plugin-api and @msm/plugin-kit from their release tarballs (README.md)',
  );
  console.log('  2. pnpm install');
  console.log('  3. pnpm build && pnpm check && pnpm test');
  console.log('  4. Load dist/ with Settings > Plugins > Load a plugin I am building…');
}

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      root: { type: 'string' },
      external: { type: 'string' },
      with: { type: 'string' },
    },
  });
  const name = positionals[0];
  if (name === undefined || positionals.length !== 1) {
    console.error(USAGE);
    process.exit(2);
  }
  if (values.external !== undefined && values.root !== undefined) {
    console.error(`new-plugin: --root and --external cannot be combined.\n${USAGE}`);
    process.exit(2);
  }
  if (values.with !== undefined && values.external === undefined) {
    console.error(`new-plugin: --with needs --external.\n${USAGE}`);
    process.exit(2);
  }
  try {
    if (values.external !== undefined) {
      const points = values.with === undefined ? [] : parsePoints(values.with);
      mainExternal(name, values.external, points);
      return;
    }
    const root = resolve(values.root ?? fileURLToPath(new URL('../..', import.meta.url)));
    const result = scaffoldPlugin(root, name);
    console.log(`new-plugin: created ${result.packageName} in ${result.dir}`);
    for (const file of result.files) console.log(`  ${file}`);
    console.log(
      result.tsconfigUpdated
        ? '  tsconfig.json (reference added)'
        : '  tsconfig.json not changed (missing, or reference already present)',
    );
    console.log('Next steps:');
    console.log('  1. pnpm install');
    console.log(`  2. pnpm --filter ${result.packageName} test`);
    console.log('  3. pnpm typecheck && pnpm lint');
    console.log('  4. Add element kinds under src/kinds/ and lowering under src/lowering/.');
  } catch (error) {
    if (error instanceof NewPluginError) {
      console.error(`new-plugin: ${error.message}`);
      process.exit(1);
    }
    throw error;
  }
}

const invokedPath = process.argv[1];
if (invokedPath !== undefined && resolve(invokedPath) === fileURLToPath(import.meta.url)) {
  main();
}
