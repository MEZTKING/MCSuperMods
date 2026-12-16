// Stages the msm_runtime jars for packaging (ADR 0026 D4, ADR 0038 D4): copies the newest
// `engine-mod/build/libs/msm_runtime-<version>+mc<mc>.jar` of every Minecraft version (not
// `-sources` or `-dev`) to `app/build/runtime/msm_runtime-mc-<mc>.jar`. `electron-builder.yml`
// ships the folder `build/runtime/` as the `extraResources` folder `runtime/`, where
// `src/main/platform/runtime-jar.ts` finds the jar of the project's target. Build each version
// first (`./gradlew build` and `./gradlew build -Pmc=<mc>` in `engine-mod/`). Without a jar for
// a version it only warns: the packaged app then reports `export.runtime-missing` for that
// target unless "Separate runtime and GeckoLib (for modpacks)" is chosen.
//
// It also stages the Gradle wrapper the Java project export copies (ADR 0033 D2):
// `engine-mod/gradle/wrapper/gradle-wrapper.jar`, `engine-mod/gradlew` and
// `engine-mod/gradlew.bat` to `app/build/runtime/gradle-wrapper/`, shipped as
// `runtime/gradle-wrapper/`. Without them the export writes projects without the wrapper.
//
// It also stages the Paper runtime (ADR 0134, B781): the newest
// `engine-paper/build/libs/msm_paper-<version>+mc<mc>.jar` of every Minecraft version to
// `app/build/runtime/msm_paper-mc-<mc>.jar` (never a name beginning `msm_runtime`, which the
// Fabric runtime's staging removes and `runtime-jar.ts` takes for its own). Build it first with
// `./gradlew build` (and `-Pmc=<mc>`) in `engine-paper/`. Without a jar it only warns.
//
// And the script engine a Paper plugin with a rule script carries (ADR 0144 D7 and A7, B1103):
// `engine-paper/build/libs/rhino-<version>.jar` (Rhino's classes with the vendored licence,
// written by the same `./gradlew build`) to `app/build/runtime/rhino-<version>.jar`, a name
// neither runtime's staging removes or takes for its own. Without it the packaged app reports
// `export.paper.rhino-missing` for a mod whose rules need a script on the server.
//
// And the NeoForge runtime (ADR 0159 D4, D6; B1411): the newest
// `engine-mod/neoforge/build/libs/msm_runtime-<version>+mc<mc>-neoforge.jar` of every Minecraft
// version to `app/build/runtime/msm_runtime-neoforge-mc-<mc>.jar`, a name the Fabric runtime's
// staging leaves alone and its lookup never takes. Build it first with
// `./gradlew -p neoforge build -Pmc=<mc>` in `engine-mod/`. Without a jar it only warns.
//
// `--require` (for release builds) fails instead of warning when any version listed in
// `engine-mod/versions/<mc>.properties` has no msm_runtime jar, any version there with a
// `neoforge_version` has no NeoForge msm_runtime jar, any version listed in
// `engine-paper/versions/<mc>.properties` has no msm_paper jar (PaperMC builds released versions
// only, so that folder may list fewer), `engine-paper/versions/` lists a version and there is no
// Rhino jar, or a wrapper file is missing.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isRhinoJarName,
  newestPaperRuntimeJars,
  newestRhinoJar,
  newestRuntimeJars,
  stagedPaperRuntimeJarName,
  stagedRuntimeJarName,
} from '../src/main/platform/runtime-jar.ts';

/** The Minecraft versions `engine-mod/versions/` lists (`<mc>.properties`), sorted. */
export function listedVersions(versionsDir) {
  let names;
  try {
    names = readdirSync(versionsDir);
  } catch {
    return [];
  }
  return names
    .filter((name) => name.endsWith('.properties'))
    .map((name) => name.slice(0, -'.properties'.length))
    .sort();
}

/**
 * The Minecraft versions `engine-mod/versions/` lists with a NeoForge build: a non-blank
 * `neoforge_version` in `<mc>.properties` (B1408), sorted.
 */
export function neoforgeVersions(versionsDir) {
  return listedVersions(versionsDir).filter((version) => {
    let text;
    try {
      text = readFileSync(join(versionsDir, `${version}.properties`), 'utf8');
    } catch {
      return false;
    }
    const line = text.split(/\r?\n/).find((entry) => /^\s*neoforge_version\s*=/.test(entry));
    return line !== undefined && line.slice(line.indexOf('=') + 1).trim() !== '';
  });
}

/** A jar this staging wrote for the NeoForge runtime: `msm_runtime-neoforge-mc-<mc>.jar`. */
const STAGED_NEOFORGE = /^msm_runtime-neoforge-.*\.jar$/;

/**
 * Stages every runtime jar of `libsDir` into `outDir` as `msm_runtime-mc-<mc>.jar`, after
 * removing any runtime jar an earlier run staged there (it may be another version). The NeoForge
 * runtime's staged jars are left alone.
 *
 * @returns `{ staged: { version, from, to }[], missing: string[] }`: `missing` lists the
 *   versions of `versionsDir` without a jar.
 */
export async function stageRuntimeJars({ libsDir, versionsDir, outDir }) {
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    if (/^msm_runtime.*\.jar$/.test(name) && !STAGED_NEOFORGE.test(name)) {
      rmSync(join(outDir, name), { force: true });
    }
  }
  const jars = await newestRuntimeJars(libsDir);
  const staged = [];
  for (const [version, from] of [...jars].sort(([a], [b]) => a.localeCompare(b))) {
    const to = join(outDir, stagedRuntimeJarName(version));
    copyFileSync(from, to);
    staged.push({ version, from, to });
  }
  const missing = listedVersions(versionsDir).filter((version) => !jars.has(version));
  return { staged, missing };
}

/**
 * Stages every NeoForge runtime jar of `libsDir` (`engine-mod/neoforge/build/libs/`) into
 * `outDir` as `msm_runtime-neoforge-mc-<mc>.jar`, after removing any NeoForge runtime jar an
 * earlier run staged there. The Fabric and Paper runtimes' jars are left alone; a Fabric jar in
 * `libsDir` is never taken.
 *
 * @returns `{ staged: { version, from, to }[], missing: string[] }`: `missing` lists the
 *   versions of `versionsDir` (`engine-mod/versions/`) with a `neoforge_version` and no jar.
 */
export async function stageNeoForgeRuntimeJars({ libsDir, versionsDir, outDir }) {
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    if (STAGED_NEOFORGE.test(name)) rmSync(join(outDir, name), { force: true });
  }
  const jars = await newestRuntimeJars(libsDir, 'neoforge');
  const staged = [];
  for (const [version, from] of [...jars].sort(([a], [b]) => a.localeCompare(b))) {
    const to = join(outDir, stagedRuntimeJarName(version, 'neoforge'));
    copyFileSync(from, to);
    staged.push({ version, from, to });
  }
  const missing = neoforgeVersions(versionsDir).filter((version) => !jars.has(version));
  return { staged, missing };
}

/**
 * Stages every Paper runtime jar of `libsDir` into `outDir` as `msm_paper-mc-<mc>.jar`, after
 * removing any Paper runtime jar an earlier run staged there. The Fabric runtime's jars are left
 * alone.
 *
 * @returns `{ staged: { version, from, to }[], missing: string[] }`: `missing` lists the
 *   versions of `versionsDir` (`engine-paper/versions/`) without a jar.
 */
export async function stagePaperJars({ libsDir, versionsDir, outDir }) {
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    if (/^msm_paper.*\.jar$/.test(name)) rmSync(join(outDir, name), { force: true });
  }
  const jars = await newestPaperRuntimeJars(libsDir);
  const staged = [];
  for (const [version, from] of [...jars].sort(([a], [b]) => a.localeCompare(b))) {
    const to = join(outDir, stagedPaperRuntimeJarName(version));
    copyFileSync(from, to);
    staged.push({ version, from, to });
  }
  const missing = listedVersions(versionsDir).filter((version) => !jars.has(version));
  return { staged, missing };
}

/**
 * Stages the script engine of a Paper plugin (ADR 0144 D7, A7): the newest
 * `rhino-<version>.jar` of `libsDir` into `outDir` under its own name, after removing any Rhino
 * jar an earlier run staged there (it may be another version). Both runtimes' jars are left
 * alone.
 *
 * @returns `{ staged: { from, to } | null }`: `null` when `libsDir` has no Rhino jar.
 */
export async function stageRhinoJar({ libsDir, outDir }) {
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    if (isRhinoJarName(name)) rmSync(join(outDir, name), { force: true });
  }
  const from = await newestRhinoJar(libsDir);
  if (from === null) return { staged: null };
  const to = join(outDir, basename(from));
  copyFileSync(from, to);
  return { staged: { from, to } };
}

/** Copies the Gradle wrapper; returns the missing source files (nothing is copied then). */
function stageWrapper(engineModDir, wrapperDir) {
  const files = [
    [join(engineModDir, 'gradle', 'wrapper', 'gradle-wrapper.jar'), 'gradle-wrapper.jar'],
    [join(engineModDir, 'gradlew'), 'gradlew'],
    [join(engineModDir, 'gradlew.bat'), 'gradlew.bat'],
  ];
  rmSync(wrapperDir, { recursive: true, force: true });
  const missing = files.filter(([from]) => !existsSync(from)).map(([from]) => from);
  if (missing.length > 0) return missing;
  mkdirSync(wrapperDir, { recursive: true });
  for (const [from, name] of files) copyFileSync(from, join(wrapperDir, name));
  return [];
}

async function main() {
  const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const engineModDir = join(appDir, '..', 'engine-mod');
  const outDir = join(appDir, 'build', 'runtime');
  const required = process.argv.includes('--require');
  const fail = (message) => {
    if (required) {
      console.error(message);
      process.exit(1);
    }
    console.warn(message);
  };

  const wrapperDir = join(outDir, 'gradle-wrapper');
  const missingWrapper = stageWrapper(engineModDir, wrapperDir);
  if (missingWrapper.length > 0) {
    fail(
      `MSM stage-runtime: Gradle wrapper file(s) missing: ${missingWrapper.join(', ')}; the app is packaged without the wrapper.`,
    );
  } else {
    console.log(`MSM stage-runtime: staged the Gradle wrapper in ${wrapperDir}.`);
  }

  const libsDir = join(engineModDir, 'build', 'libs');
  const { staged, missing } = await stageRuntimeJars({
    libsDir,
    versionsDir: join(engineModDir, 'versions'),
    outDir,
  });
  const { version } = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8'));
  for (const entry of staged) {
    const expected = `msm_runtime-${version}+mc${entry.version}.jar`;
    if (basename(entry.from) !== expected) {
      // ADR 0026 D4: the runtime carries the app's version.
      console.warn(
        `MSM stage-runtime: ${basename(entry.from)} does not match the app version (${expected}).`,
      );
    }
    console.log(`MSM stage-runtime: staged ${entry.from} as ${entry.to}.`);
  }
  if (missing.length > 0) {
    fail(
      `MSM stage-runtime: no msm_runtime jar for Minecraft ${missing.join(', ')} in ${libsDir}; the app is packaged without it. Build it with ./gradlew build -Pmc=<version> in engine-mod/.`,
    );
  }

  // The NeoForge runtime (ADR 0159 D4, D6): staged beside the Fabric runtime, checked the same
  // way, for every version with a NeoForge build.
  const neoforgeLibsDir = join(engineModDir, 'neoforge', 'build', 'libs');
  const neoforge = await stageNeoForgeRuntimeJars({
    libsDir: neoforgeLibsDir,
    versionsDir: join(engineModDir, 'versions'),
    outDir,
  });
  for (const entry of neoforge.staged) {
    const expected = `msm_runtime-${version}+mc${entry.version}-neoforge.jar`;
    if (basename(entry.from) !== expected) {
      console.warn(
        `MSM stage-runtime: ${basename(entry.from)} does not match the app version (${expected}).`,
      );
    }
    console.log(`MSM stage-runtime: staged ${entry.from} as ${entry.to}.`);
  }
  if (neoforge.missing.length > 0) {
    fail(
      `MSM stage-runtime: no NeoForge msm_runtime jar for Minecraft ${neoforge.missing.join(', ')} in ${neoforgeLibsDir}; the app is packaged without it. Build it with ./gradlew -p neoforge build -Pmc=<version> in engine-mod/.`,
    );
  }

  // The Paper runtime (ADR 0134): staged beside the Fabric runtime, checked the same way.
  const enginePaperDir = join(appDir, '..', 'engine-paper');
  const paperLibsDir = join(enginePaperDir, 'build', 'libs');
  const paper = await stagePaperJars({
    libsDir: paperLibsDir,
    versionsDir: join(enginePaperDir, 'versions'),
    outDir,
  });
  for (const entry of paper.staged) {
    const expected = `msm_paper-${version}+mc${entry.version}.jar`;
    if (basename(entry.from) !== expected) {
      console.warn(
        `MSM stage-runtime: ${basename(entry.from)} does not match the app version (${expected}).`,
      );
    }
    console.log(`MSM stage-runtime: staged ${entry.from} as ${entry.to}.`);
  }
  if (paper.missing.length > 0) {
    fail(
      `MSM stage-runtime: no msm_paper jar for Minecraft ${paper.missing.join(', ')} in ${paperLibsDir}; the app is packaged without it. Build it with ./gradlew build -Pmc=<version> in engine-paper/.`,
    );
  }

  // The script engine of a Paper plugin (ADR 0144 D7): needed wherever a Paper runtime is.
  const rhino = await stageRhinoJar({ libsDir: paperLibsDir, outDir });
  if (rhino.staged !== null) {
    console.log(`MSM stage-runtime: staged ${rhino.staged.from} as ${rhino.staged.to}.`);
  } else if (listedVersions(join(enginePaperDir, 'versions')).length > 0) {
    fail(
      `MSM stage-runtime: no rhino jar in ${paperLibsDir}; the app is packaged without it, and a Paper plugin whose rules need a script cannot be exported. Build it with ./gradlew build in engine-paper/.`,
    );
  }
}

/** Whether this file is the script node was started with (not imported by a test). */
function isEntryPoint() {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  const self = fileURLToPath(import.meta.url);
  const started = resolve(entry);
  return process.platform === 'win32'
    ? self.toLowerCase() === started.toLowerCase()
    : self === started;
}

if (isEntryPoint()) {
  await main();
}
