/**
 * Shared by `sample-mod.java.golden.test.ts` and `sample-mob.java.golden.test.ts`: loads a
 * committed sample project from `fixtures/`, exports it as a Java project into memory, hashes
 * the file list and contents, and writes the project to disk with the real Gradle wrapper
 * from `engine-mod/` (for CI's ejected builds, B139).
 */
import { createHash } from 'node:crypto';
import { chmod, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type DirEntry,
  type ElementKindRegistry,
  loadProject,
  type ProjectFileSystem,
  utf8,
} from '@msm/core';
import type { Problem, Target } from '@msm/plugin-api';
import type { TargetBundle } from '@msm/targets';
import ts from 'typescript';
import {
  createJavaProjectExporter,
  createMemorySink,
  type GradleWrapper,
  runExport,
  type ScriptTranspileResult,
} from '../src/index';
import { indexesFor } from './helpers';

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = join(here, '..', '..', '..');

/** A read-only project file system over a fixture folder. */
export function fixtureFs(root: string): ProjectFileSystem {
  const resolve = (path: string): string => join(root, ...path.split('/'));
  const readOnly = async (): Promise<never> => {
    throw new Error('The sample project is read-only in tests.');
  };
  return {
    readFile: async (path) => new Uint8Array(await readFile(resolve(path))),
    async readDir(path) {
      const entries = await readdir(resolve(path), { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() || entry.isDirectory())
        .map(
          (entry): DirEntry => ({
            name: entry.name,
            kind: entry.isDirectory() ? 'directory' : 'file',
          }),
        );
    },
    async exists(path) {
      try {
        await stat(resolve(path));
        return true;
      } catch {
        return false;
      }
    },
    writeFile: readOnly,
    mkdirp: readOnly,
    remove: readOnly,
  };
}

/** The engine-mod Gradle wrapper, as the app serves it. */
export async function engineModWrapper(): Promise<GradleWrapper> {
  const engine = join(repoRoot, 'engine-mod');
  return {
    jar: new Uint8Array(await readFile(join(engine, 'gradle', 'wrapper', 'gradle-wrapper.jar'))),
    gradlew: await readFile(join(engine, 'gradlew'), 'utf8'),
    gradlewBat: await readFile(join(engine, 'gradlew.bat'), 'utf8'),
  };
}

/** A small stand-in wrapper, so the pinned hash does not follow the engine-mod wrapper. */
export const STUB_WRAPPER: GradleWrapper = {
  jar: utf8.encode('PK stub gradle-wrapper.jar'),
  gradlew: '#!/bin/sh\necho stub gradlew\n',
  gradlewBat: '@echo stub gradlew.bat\r\n',
};

/**
 * The transpiler of ADR 0031 D2, as the app's main process runs it: TypeScript to ES5 CommonJS;
 * syntax errors as problems. The Java project eject takes it since B1013.
 */
export async function typescriptTranspile(
  source: string,
  name: string,
): Promise<ScriptTranspileResult> {
  const output = ts.transpileModule(source, {
    fileName: name,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES5,
      module: ts.ModuleKind.CommonJS,
      downlevelIteration: true,
      ignoreDeprecations: '6.0',
    },
  });
  const diagnostics = (output.diagnostics ?? []).filter(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  );
  if (diagnostics.length > 0) {
    return {
      problems: diagnostics.map((diagnostic) => ({
        severity: 'error',
        code: 'scripting.syntax',
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
        file: name,
      })),
    };
  }
  return { js: output.outputText };
}

/**
 * Exports a fixture as a Java project; returns the files and problems. Scripts are transpiled
 * with {@link typescriptTranspile} and ejected unless `transpile` is `false` (a host without a
 * transpiler, which leaves them out).
 */
export async function exportJavaProject(input: {
  root: string;
  registry: ElementKindRegistry;
  bundle: TargetBundle;
  target?: Target;
  meta: { msmVersion: string; plugins: string[] };
  wrapper: GradleWrapper | undefined;
  transpile?: boolean;
}): Promise<{ files: Map<string, Uint8Array>; problems: Problem[]; ok: boolean }> {
  const fs = fixtureFs(input.root);
  const { project, problems: loadProblems } = await loadProject(fs, input.registry);
  if (loadProblems.length > 0) throw new Error(JSON.stringify(loadProblems));
  const { schemaIndex, registries } = await indexesFor(input.bundle);
  const sink = createMemorySink();
  const report = await runExport({
    project,
    registry: input.registry,
    target: input.target ?? input.bundle.target,
    schemaIndex,
    registries,
    exporter: createJavaProjectExporter({
      loadGradleWrapper: async () => input.wrapper,
      ...(input.transpile === false ? {} : { transpileScript: typescriptTranspile }),
    }),
    sink,
    readAsset: (namespace, path) => fs.readFile(`assets/${namespace}/${path}`),
    meta: input.meta,
  });
  return { files: sink.files(), problems: report.problems, ok: report.ok };
}

/**
 * Whether an eject's mobs are drawn by the runtime's renderer copied into it (ADR 0157 D5) rather
 * than by GeckoLib: on a target without GeckoLib facts, and on one whose seam keeps GeckoLib for
 * projects with a `renderer: geckolib` mob (ADR 0157's amendment G2, B1219), which no sample has.
 * The seam is not a target fact, so the tests read it from the files; the tree hashes pin them.
 */
export function drawnByRuntime(files: ReadonlyMap<string, Uint8Array>): boolean {
  return [...files.keys()].some((path) =>
    path.endsWith('/msm/client/vanilla/MsmVanillaRenderer.java'),
  );
}

/** SHA-256 over the sorted paths and contents: `<path>\0<length>\0<bytes>` per file. */
export function treeHash(files: Map<string, Uint8Array>): string {
  const hash = createHash('sha256');
  for (const path of [...files.keys()].sort()) {
    const data = files.get(path) as Uint8Array;
    hash.update(`${path}\0${data.length}\0`);
    hash.update(data);
  }
  return hash.digest('hex');
}

/** Writes a project to `folder/<mod id>/` and makes `gradlew` executable. */
export async function writeTree(files: Map<string, Uint8Array>, folder: string): Promise<void> {
  for (const [path, data] of files) {
    const file = join(folder, ...path.split('/'));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  }
  if (files.has('gradlew')) await chmod(join(folder, 'gradlew'), 0o755);
}
