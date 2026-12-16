/**
 * Where Copy a building's code may run (B1123, B1113's points 2 and 7):
 *
 *   - the window holds no line of `@msm/buildings` or of `@msm/plugin-structures/formats`: both
 *     run in main's worker, and the window only names their types;
 *   - the worker's entry reaches no `electron` and no `platform/` module but itself, so its
 *     bundle (a utility process of its own) holds nothing of main's services;
 *   - a box read from a save and a copy read from a file are one shape, each way.
 *
 * The sources are read as text, whatever their line endings.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { WorldBox } from '@msm/interop';
import type { CopiedBlocks } from '@msm/plugin-structures/formats';
import { describe, expect, it } from 'vitest';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const repo = resolve(app, '..');
const slashes = (path: string): string => path.split(sep).join('/');

interface Import {
  specifier: string;
  /** False for `import type` and `export type`, which leave nothing in the built file. */
  value: boolean;
}

/**
 * Every module a source names: static imports, re-exports and `import()` calls. Only a
 * statement that begins `import type` or `export type` is free: with `verbatimModuleSyntax`
 * an import whose every name is marked `type` still loads its module.
 */
function importsOf(source: string): Import[] {
  const text = source
    .replace(/\r\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const found: Import[] = [];
  const statement =
    /(?:^|[\n;])\s*(import|export)(\s+type\b)?(?:\s*[\w*{][^;'"]*?\bfrom)?\s*['"]([^'"\n]+)['"]/g;
  for (const match of text.matchAll(statement)) {
    found.push({ specifier: match[3] as string, value: match[2] === undefined });
  }
  for (const match of text.matchAll(/\bimport\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g)) {
    found.push({ specifier: match[1] as string, value: true });
  }
  return found;
}

function sourcesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sourcesUnder(path));
    else if (/\.(?:ts|tsx|mts|cts)$/.test(name) && !name.endsWith('.d.ts')) out.push(path);
  }
  return out;
}

/** The source file a relative specifier names, or null. */
function fileOf(from: string, specifier: string): string | null {
  const base = resolve(dirname(from), specifier.replace(/\?.*$/, ''));
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, 'index.ts'),
    join(base, 'index.tsx'),
  ]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

describe('importsOf', () => {
  it('tells a value import from a type import, on one line or many, with either line ending', () => {
    const source = [
      "import type { A } from 'only-types';",
      "import { type B } from 'still-loaded';",
      'import {',
      '  c,',
      '  type D,',
      "} from 'many-lines';",
      "import e from 'default-import';",
      "import * as f from 'namespace';",
      "import 'side-effect';",
      "export { g } from 'value-export';",
      "export type { H } from 'type-export';",
      "export * from 'star-export';",
      "// import { no } from 'in-a-comment';",
      "/* import { no } from 'in-a-block'; */",
      "const lazy = () => import('lazy');",
      "const text = 'import nothing from here';",
    ];
    const expected = [
      ['only-types', false],
      ['still-loaded', true],
      ['many-lines', true],
      ['default-import', true],
      ['namespace', true],
      ['side-effect', true],
      ['value-export', true],
      ['type-export', false],
      ['star-export', true],
      ['lazy', true],
    ];
    for (const ending of ['\n', '\r\n']) {
      expect(importsOf(source.join(ending)).map((entry) => [entry.specifier, entry.value])).toEqual(
        expected,
      );
    }
  });
});

describe('the window holds no building code', () => {
  const banned = (specifier: string): boolean =>
    specifier === '@msm/buildings' ||
    specifier.startsWith('@msm/buildings/') ||
    specifier === '@msm/plugin-structures/formats' ||
    specifier.startsWith('@msm/plugin-structures/formats/');

  // The window, and the two folders whose code it loads or that load before it.
  for (const folder of ['renderer', 'shared', 'preload']) {
    it(`no value import of @msm/buildings or @msm/plugin-structures/formats under app/src/${folder}/`, () => {
      const offenders: string[] = [];
      const files = sourcesUnder(join(app, 'src', folder));
      expect(files.length).toBeGreaterThan(0);
      for (const file of files) {
        for (const entry of importsOf(readFileSync(file, 'utf8'))) {
          if (entry.value && banned(entry.specifier)) {
            offenders.push(`${slashes(relative(app, file))} imports ${entry.specifier}`);
          }
        }
      }
      expect(offenders).toEqual([]);
    });
  }

  it('the app does not depend on them by another name', () => {
    // A copy of a file under the window's sources would pass the test above.
    const web = JSON.parse(readFileSync(join(app, 'tsconfig.web.json'), 'utf8')) as {
      compilerOptions?: { paths?: Record<string, string[]> };
    };
    const paths = Object.keys(web.compilerOptions?.paths ?? {});
    expect(paths.filter(banned)).toEqual([]);
  });
});

describe('the worker runs without Electron', () => {
  const entry = join(app, 'src', 'main', 'platform', 'copy-building-worker.ts');

  /** The worker's own sources, and every other module they load. */
  function graph(): { files: string[]; modules: Map<string, string> } {
    const files = new Set<string>([entry]);
    const modules = new Map<string, string>();
    const queue = [entry];
    for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
      for (const found of importsOf(readFileSync(file, 'utf8'))) {
        if (!found.value) continue;
        if (!found.specifier.startsWith('.')) {
          modules.set(found.specifier, slashes(relative(app, file)));
          continue;
        }
        const target = fileOf(file, found.specifier);
        if (target === null) throw new Error(`${file} imports ${found.specifier}: no such file.`);
        if (!files.has(target)) {
          files.add(target);
          queue.push(target);
        }
      }
    }
    return { files: [...files].map((file) => slashes(relative(app, file))).sort(), modules };
  }

  it('its import graph holds no electron and no platform/ module but its entry', () => {
    const { files, modules } = graph();
    expect(files.length).toBeGreaterThan(3);
    expect(files.filter((file) => file.includes('/platform/'))).toEqual([
      'src/main/platform/copy-building-worker.ts',
    ]);
    // Everything else it runs is its own folder and the channels' limits: nothing of main's
    // services.
    expect(
      files.filter(
        (file) => !file.includes('/platform/') && !file.startsWith('src/main/copy-building/'),
      ),
    ).toEqual(['src/shared/copy-building.ts']);
    const names = [...modules.keys()].sort();
    expect(names).not.toContain('electron');
    expect(names.filter((name) => name.startsWith('electron'))).toEqual([]);
    // Node's own modules, the workspace's pure packages and the NBT reader, nothing else.
    expect(
      names.filter(
        (name) =>
          !name.startsWith('node:') &&
          name !== 'deepslate/nbt' &&
          !/^@msm\/[a-z-]+(?:\/[a-z-]+)*$/.test(name),
      ),
    ).toEqual([]);
    // Not the structures plugin's root: it would bring the plugin's templates, validators and
    // search data into main (about 150 KB, measured by B1123).
    expect(names).not.toContain('@msm/plugin-structures');
  });

  it('the workspace packages it loads do not depend on Electron either', () => {
    const { modules } = graph();
    const packageDirs = new Map<string, string>();
    for (const group of ['packages', 'packages/plugins', 'packages/targets']) {
      for (const name of readdirSync(join(repo, group))) {
        const manifest = join(repo, group, name, 'package.json');
        if (!existsSync(manifest)) continue;
        const parsed = JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string };
        if (parsed.name !== undefined) packageDirs.set(parsed.name, join(repo, group, name));
      }
    }
    const seen = new Set<string>();
    const queue = [...modules.keys()]
      .filter((name) => name.startsWith('@msm/'))
      .map((name) => name.split('/').slice(0, 2).join('/'));
    expect(queue.length).toBeGreaterThan(0);
    for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
      if (seen.has(name)) continue;
      seen.add(name);
      const dir = packageDirs.get(name);
      if (dir === undefined) throw new Error(`${name} is not a package of this workspace.`);
      const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
        peerDependencies?: Record<string, string>;
        optionalDependencies?: Record<string, string>;
      };
      const needs = Object.keys({
        ...manifest.dependencies,
        ...manifest.peerDependencies,
        ...manifest.optionalDependencies,
      });
      expect(
        needs.filter((need) => need === 'electron' || need.startsWith('electron-')),
        name,
      ).toEqual([]);
      queue.push(...needs.filter((need) => need.startsWith('@msm/')));
    }
  });

  it('main starts it as a utility process with its heap cap, and stops it with kill', () => {
    const service = readFileSync(
      join(app, 'src', 'main', 'platform', 'copy-building.ts'),
      'utf8',
    ).replace(/\r\n/g, '\n');
    // The entry is main's second entry, started by its path beside main's own files.
    expect(service).toContain("COPY_BUILDING_WORKER_ENTRY = 'copy-building-worker.js'");
    expect(service).toContain('join(import.meta.dirname, COPY_BUILDING_WORKER_ENTRY)');
    expect(service).toContain('utilityProcess.fork(entry');
    // V8's own flag: a utility process ignores a plain `--max-old-space-size`.
    expect(service).toMatch(
      /execArgv: \[`--js-flags=--max-old-space-size=\$\{options\.heapMb\}`\]/,
    );
    expect(service).toMatch(/heapMb:\s*COPY_BUILDING_WORKER_HEAP_MB/);
    expect(service).toMatch(/terminate: \(\) => child\.kill\(\)/);
    expect(service).not.toContain('?nodeWorker');
    const config = readFileSync(join(app, 'electron.vite.config.ts'), 'utf8').replace(
      /\r\n/g,
      '\n',
    );
    expect(config).toContain("'copy-building-worker': 'src/main/platform/copy-building-worker.ts'");
    // The entry takes the process's port, not a thread's.
    const entry = readFileSync(
      join(app, 'src', 'main', 'platform', 'copy-building-worker.ts'),
      'utf8',
    );
    expect(entry).toContain('process.parentPort');
    expect(entry).not.toContain('worker_threads');
    // Its file is minified with the two other large chunks of main.
    expect(config).toMatch(/MINIFIED_CHUNK_PREFIXES = \[[^\]]*'copy-building-worker'[^\]]*\]/);
    // B1401 (ADR 0158 F3): four more lazy chunks of main are minified for room in `app.asar`,
    // the shared plan of Copy a building among them; two are named so the minifier finds them.
    for (const prefix of ['mcfunction', 'java-project', 'auto-updater', 'plan']) {
      expect(config).toMatch(new RegExp(`MINIFIED_CHUNK_PREFIXES = \\[[^\\]]*'${prefix}'`));
    }
    expect(config).toContain("return 'java-project-generator-[hash].js';");
    expect(config).toContain("return 'auto-updater-[hash].js';");
    // B1414 (ADR 0159 D6): main's NeoForge half, loaded on first use, minified too; its module
    // is reached only by `import()`, so the chunk keeps the module's name.
    expect(config).toMatch(/MINIFIED_CHUNK_PREFIXES = \[[^\]]*'neoforge-host'/);
    const platform = join(app, 'src', 'main', 'platform');
    for (const file of readdirSync(platform)) {
      if (!file.endsWith('.ts') || file.startsWith('neoforge-')) continue;
      const source = readFileSync(join(platform, file), 'utf8');
      // Types only: a value import would pull NeoForge's half onto main's start path.
      expect(source, file).not.toMatch(
        /^import \{[^}]*\} from '\.\/neoforge-(?:host|installer)';/m,
      );
    }
    for (const file of [
      'local-server.ts',
      'test-in-minecraft.ts',
      'node-platform.ts',
      'play.ts',
      'instances.ts',
    ]) {
      const source = readFileSync(join(platform, file), 'utf8');
      expect(source, file).toContain("import('./neoforge-host')");
    }
    // The lazy half value-imports no module of main's start path (only the installer beside it):
    // one that did would split the start path into shared chunks (measured: a 742 KB one).
    const host = readFileSync(join(platform, 'neoforge-host.ts'), 'utf8');
    for (const [, from] of host.matchAll(/^import \{[^}]*\} from '(\.[^']*)';/gm)) {
      expect(from).toBe('./neoforge-installer');
    }
  });
});

describe('a box from a save and a copy from a file are one shape', () => {
  it('each is assignable to the other', () => {
    // Checked by the compiler (`pnpm typecheck` covers this folder): were a member added to
    // one and not to the other, one of these two lines would not compile.
    const asCopy = (box: WorldBox): CopiedBlocks => box;
    const asBox = (copy: CopiedBlocks): WorldBox => copy;
    const copy: CopiedBlocks = {
      size: [1, 1, 1],
      palette: ['minecraft:stone'],
      blocks: Int32Array.of(0, 0, 0, 0),
      blockEntities: [],
      entities: [],
      dataVersion: 1,
    };
    expect(asCopy(asBox(copy))).toBe(copy);
  });
});
