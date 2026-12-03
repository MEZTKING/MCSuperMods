/**
 * `msm-plugin build`: a plugin project into the folder the app installs, the steps of the
 * sample plugin's `build.ts` (and the scaffold's `scripts/build.mjs`):
 *
 * 1. The bundle: one classic script with every import (`@msm/plugin-api` too) inlined by
 *    esbuild, ending in `defineMsmPlugin(plugin)`, which the app's worker bootstrap provides.
 * 2. The schema export, when the manifest names one: every `mcdoc/*.mcdoc` file, exported with
 *    the project's own `@spyglassmc/mcdoc-cli` under the module named after the plugin's
 *    namespace (the id up to its first dot); types or dispatchers outside it fail the build.
 * 3. The manifest, unchanged, and for manifest version 2 its data file and locale files.
 *
 * @packageDocumentation
 */

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { validateManifest } from '@msm/plugin-api';
import { build } from 'esbuild';
import { MANIFEST_FILE } from './rules.ts';

const run = promisify(execFile);

/** A build that failed, with the reason in a sentence. */
export class BuildError extends Error {
  /** @param message - Why. */
  constructor(message: string) {
    super(message);
    this.name = 'BuildError';
  }
}

/** What to build. */
export interface BuildOptions {
  /** The project folder: `msm-plugin.json`, `src/` and, with schemas, `mcdoc/`. */
  root: string;
  /** The plugin's entry, relative to `root`; its default export is the plugin (default `src/index.ts`). */
  entry?: string;
  /** The output folder, relative to `root` or absolute (default `dist`); emptied first. */
  out?: string;
}

/** What was written. */
export interface BuildResult {
  /** The output folder. */
  out: string;
  /** The files written, relative to it. */
  files: string[];
}

/**
 * Builds a plugin project into its output folder.
 *
 * @throws {@link BuildError} for a missing or invalid manifest, a bundle that does not build, or
 * a schema export that is empty or leaves the namespace.
 */
export async function buildPlugin(options: BuildOptions): Promise<BuildResult> {
  const root = resolve(options.root);
  const manifestPath = join(root, MANIFEST_FILE);
  if (!existsSync(manifestPath)) throw new BuildError(`There is no ${MANIFEST_FILE} in ${root}.`);
  const validation = validateManifest(JSON.parse(await readFile(manifestPath, 'utf8')) as unknown);
  if (!validation.ok) {
    const first = validation.problems[0];
    throw new BuildError(
      `${MANIFEST_FILE}${first?.path === '' || first === undefined ? '' : ` ${first.path}`}: ${first?.message ?? 'not a plugin manifest'}`,
    );
  }
  const manifest = validation.manifest;
  const entry = options.entry ?? 'src/index.ts';
  if (!existsSync(join(root, entry))) throw new BuildError(`The entry ${entry} is not in ${root}.`);
  const out = resolve(root, options.out ?? 'dist');
  const outside = relative(root, out);
  if (outside === '' || outside === '.')
    throw new BuildError('The output folder must not be the project folder.');
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  // 1. The bundle.
  const specifier = `./${entry.split(sep).join('/')}`;
  try {
    await build({
      stdin: {
        contents: [
          `import plugin from ${JSON.stringify(specifier)};`,
          "if (typeof defineMsmPlugin !== 'function') {",
          "  throw new Error('This bundle runs inside MCSuperMods only: defineMsmPlugin is missing.');",
          '}',
          'defineMsmPlugin(plugin);',
          '',
        ].join('\n'),
        resolveDir: root,
        sourcefile: 'msm-plugin-entry.js',
        loader: 'js',
      },
      // Paths in the bundle's comments are the project's own, wherever the command runs.
      absWorkingDir: root,
      bundle: true,
      format: 'iife',
      target: 'es2022',
      platform: 'neutral',
      charset: 'utf8',
      legalComments: 'none',
      outfile: join(out, manifest.main),
      logLevel: 'silent',
    });
  } catch (error) {
    throw new BuildError(
      `The bundle did not build: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const files = [manifest.main];

  // 2. The schema export.
  if (manifest.schemas.length > 0) {
    await exportSchemas(root, out, manifest.id, manifest.version, manifest.schemas[0] as string);
    files.push(manifest.schemas[0] as string);
  }

  // 3. The manifest and, for version 2, its data and words.
  await copyFile(manifestPath, join(out, MANIFEST_FILE));
  files.push(MANIFEST_FILE);
  if (manifest.manifestVersion === 2) {
    for (const path of [
      ...(manifest.data === undefined ? [] : [manifest.data]),
      ...(manifest.locales ?? []),
    ]) {
      const from = join(root, path);
      if (!existsSync(from))
        throw new BuildError(`${MANIFEST_FILE} names ${path}, which is not in ${root}.`);
      await mkdir(dirname(join(out, path)), { recursive: true });
      await copyFile(from, join(out, path));
      files.push(path);
    }
  }
  for (const file of files) {
    if (!existsSync(join(out, file))) throw new BuildError(`${file} was not written.`);
  }
  return { out, files: files.sort() };
}

/** Exports `mcdoc/*.mcdoc` with the project's mcdoc-cli into `out/<file>`. */
async function exportSchemas(
  root: string,
  out: string,
  id: string,
  version: string,
  file: string,
): Promise<void> {
  const namespace = id.replace(/\..*$/, '');
  const folder = join(root, 'mcdoc');
  const names = existsSync(folder)
    ? (await readdir(folder)).filter((name) => name.endsWith('.mcdoc')).sort()
    : [];
  if (names.length === 0)
    throw new BuildError('The manifest names a schema file, but mcdoc/ holds no .mcdoc files.');
  let cli: string;
  try {
    const require = createRequire(join(root, 'package.json'));
    const cliManifest = require.resolve('@spyglassmc/mcdoc-cli/package.json');
    const bin = (JSON.parse(await readFile(cliManifest, 'utf8')) as { bin: { mcdoc: string } }).bin
      .mcdoc;
    cli = join(dirname(cliManifest), bin);
  } catch {
    throw new BuildError(
      'The schema export needs @spyglassmc/mcdoc-cli in the project: add it to devDependencies.',
    );
  }
  const hash = createHash('sha256');
  const work = await mkdtemp(join(tmpdir(), 'msm-plugin-mcdoc-'));
  try {
    // Spyglass lowercases a Windows drive letter when it normalises a file URI.
    const source = join(work, 'src').replace(/^[A-Z]:/, (drive) => drive.toLowerCase());
    await mkdir(join(source, namespace), { recursive: true });
    for (const name of names) {
      const text = (await readFile(join(folder, name), 'utf8')).replaceAll('\r\n', '\n');
      hash.update(`${name}\u0000${text}\u0000`);
      await writeFile(join(source, namespace, name), text);
    }
    let sourceUrl = pathToFileURL(source).toString();
    if (!sourceUrl.endsWith('/')) sourceUrl += '/';
    // mcdoc-cli lists no project-root files without a file watcher, so the source folder is
    // named as a directory dependency.
    await writeFile(
      join(source, 'spyglass.json'),
      `${JSON.stringify({ env: { dependencies: [sourceUrl] } })}\n`,
    );
    const output = join(work, 'symbols.json');
    await run(process.execPath, [cli, 'export', output, '--source', source], { cwd: work });
    const exported = JSON.parse(await readFile(output, 'utf8')) as {
      mcdoc?: Record<string, unknown>;
      'mcdoc/dispatcher'?: Record<string, unknown>;
    };
    const types = Object.keys(exported.mcdoc ?? {});
    if (types.length === 0) throw new BuildError('The mcdoc export has no types.');
    const outside = [
      ...types.filter((path) => !path.startsWith(`::${namespace}::`)),
      ...Object.keys(exported['mcdoc/dispatcher'] ?? {}).filter(
        (registry) => !registry.startsWith(`${namespace}:`),
      ),
    ];
    if (outside.length > 0) {
      throw new BuildError(
        `The mcdoc export leaves the namespace ${namespace}: ${outside.join(', ')}`,
      );
    }
    const symbols = {
      ref: `${id}@${version}:sha256:${hash.digest('hex')}`,
      mcdoc: exported.mcdoc,
      'mcdoc/dispatcher': exported['mcdoc/dispatcher'] ?? {},
    };
    await mkdir(dirname(join(out, file)), { recursive: true });
    await writeFile(join(out, file), `${JSON.stringify(symbols, null, 2)}\n`);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
