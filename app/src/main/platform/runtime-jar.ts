/**
 * Finds and reads the `msm_runtime` jar the Fabric content jar nests, one per target
 * (ADR 0026 D4, ADR 0038 D4).
 *
 * - Packaged: `<process.resourcesPath>/runtime/msm_runtime-mc-<mc>.jar`, copied there by
 *   electron-builder's `extraResources` (see `electron-builder.yml` and
 *   `scripts/stage-runtime.mjs`).
 * - Development: the newest `msm_runtime-<version>+mc<mc>.jar` in `engine-mod/build/libs/` (by
 *   modification time, then name), skipping the `-sources` and `-dev` jars Gradle also writes.
 *
 * `<mc>` is the target's runtime version key ({@link runtimeVersionKey}): its `mcVersion` up to
 * the first `-` (`<major>.<minor>-snapshot-<n>` → `<major>.<minor>`). A missing jar is `null`, never an error: the
 * exporter then reports `export.runtime-missing` and the user can still choose "Separate
 * runtime and GeckoLib (for modpacks)".
 *
 * It also finds the Paper runtime an exported Paper plugin carries (ADR 0134, B788): the
 * packaged `<process.resourcesPath>/runtime/msm_paper-mc-<mc>.jar`, staged by
 * `scripts/stage-runtime.mjs`, or in development the newest `msm_paper-<version>+mc<mc>.jar` in
 * `engine-paper/build/libs/`. The two name patterns never match each other's jars: a Fabric
 * runtime name is never taken for the Paper runtime, nor the other way round. A missing Paper jar
 * is `null`; the renderer then reports `export.paper.runtime-missing` in plain words.
 *
 * And the script engine a Paper plugin with a rule script carries (ADR 0144 D7 and A7, B1103):
 * `rhino-<version>.jar`, written by `engine-paper`'s build beside the Paper runtime and staged
 * under the same name in `runtime/`. Its name never begins `msm_runtime` or `msm_paper`, so
 * neither runtime's pattern takes it. A missing jar is `null`; the exporter then reports
 * `export.paper.rhino-missing` when a script needs it.
 *
 * The NeoForge runtime (ADR 0159 D4, D6; B1411) is the same lookup with the loader as a
 * parameter (`'fabric'` by default, so every Fabric caller is unchanged): packaged,
 * `<process.resourcesPath>/runtime/msm_runtime-neoforge-mc-<mc>.jar`; in development the newest
 * `msm_runtime-<version>+mc<mc>-neoforge.jar` in `engine-mod/neoforge/build/libs/`
 * ({@link RuntimeJarLocation.devNeoForgeLibsDir}). The Fabric pattern never takes a NeoForge jar
 * (its `+mc<mc>` ends at `.jar`, and a NeoForge name has `-neoforge` before it), nor the NeoForge
 * pattern a Fabric one, so both may share a folder.
 *
 * Pure Node (no `@msm/targets`), so `scripts/stage-runtime.mjs` can import it.
 *
 * @packageDocumentation
 */

import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** The packaged runtime folder inside the app's resources folder. */
export const PACKAGED_RUNTIME_DIR = 'runtime';

/** The largest runtime jar read, in bytes (the real jar is well under 1 MB). */
export const MAX_RUNTIME_JAR_BYTES = 64 * 1024 * 1024;

/** A Gradle runtime jar name: `msm_runtime-<version>+mc<mc>.jar`, not `-sources` or `-dev`. */
const RUNTIME_JAR_NAME = /^msm_runtime-.+\+mc([0-9][0-9A-Za-z.]*)\.jar$/;
/** A Gradle NeoForge runtime jar name: `msm_runtime-<version>+mc<mc>-neoforge.jar` (B1408). */
const NEOFORGE_RUNTIME_JAR_NAME = /^msm_runtime-.+\+mc([0-9][0-9A-Za-z.]*)-neoforge\.jar$/;
const EXCLUDED_SUFFIX = /-(?:sources|dev)\.jar$/;
/** A runtime version key: digits and dots (`<major>.<minor>`). */
const VERSION_KEY = /^[0-9][0-9A-Za-z.]*$/;

/** The mod loader a runtime jar is built for (ADR 0159 D2). */
export type RuntimeLoader = 'fabric' | 'neoforge';

/** Where the host looks for the runtime jars. */
export interface RuntimeJarLocation {
  /** `app.isPackaged`. */
  isPackaged: boolean;
  /** `process.resourcesPath` (used when packaged). */
  resourcesPath: string;
  /** `engine-mod/build/libs/` of the source checkout (used in development). */
  devLibsDir: string;
  /**
   * `engine-mod/neoforge/build/libs/` of the source checkout, where the NeoForge build writes its
   * jars (used in development); when absent, the NeoForge jars are looked for in `devLibsDir`,
   * as in an e2e run's one folder.
   */
  devNeoForgeLibsDir?: string;
}

/**
 * The runtime version key of a target: its `mcVersion` up to the first `-`
 * (`<major>.<minor>-snapshot-<n>` → `<major>.<minor>`; a release version is its own key). It
 * also equals the target id without `mc-`.
 *
 * @param mcVersion - The target's `mcVersion`.
 */
export function runtimeVersionKey(mcVersion: string): string {
  const dash = mcVersion.indexOf('-');
  return dash < 0 ? mcVersion : mcVersion.slice(0, dash);
}

/**
 * The staged and packaged file name of the runtime for a version key and loader:
 * `msm_runtime-mc-<mc>.jar` for Fabric, `msm_runtime-neoforge-mc-<mc>.jar` for NeoForge.
 */
export function stagedRuntimeJarName(versionKey: string, loader: RuntimeLoader = 'fabric'): string {
  return loader === 'neoforge'
    ? `msm_runtime-neoforge-mc-${versionKey}.jar`
    : `msm_runtime-mc-${versionKey}.jar`;
}

/**
 * The version key of a Gradle runtime jar name for a loader, or `null` for anything else
 * (sources and dev jars, jars without `+mc<mc>`, the other loader's jars): Fabric's
 * `msm_runtime-<version>+mc<mc>.jar` → `<mc>`, NeoForge's
 * `msm_runtime-<version>+mc<mc>-neoforge.jar` → `<mc>`.
 */
export function runtimeJarVersionKey(
  name: string,
  loader: RuntimeLoader = 'fabric',
): string | null {
  if (EXCLUDED_SUFFIX.test(name)) return null;
  const pattern = loader === 'neoforge' ? NEOFORGE_RUNTIME_JAR_NAME : RUNTIME_JAR_NAME;
  return pattern.exec(name)?.[1] ?? null;
}

/** Whether `name` is a runtime jar Gradle built for a version and loader (not its sources or dev jar). */
export function isRuntimeJarName(name: string, loader: RuntimeLoader = 'fabric'): boolean {
  return runtimeJarVersionKey(name, loader) !== null;
}

/**
 * The newest runtime jar of every version key in `dir` for a loader (an empty map when there is
 * none or `dir` is missing).
 *
 * @param dir - `engine-mod/build/libs/` (`engine-mod/neoforge/build/libs/` for NeoForge).
 * @param loader - Whose jars: Fabric's by default.
 */
export function newestRuntimeJars(
  dir: string,
  loader: RuntimeLoader = 'fabric',
): Promise<Map<string, string>> {
  return newestJarsBy(dir, (name) => runtimeJarVersionKey(name, loader));
}

/**
 * The newest runtime jar for `versionKey` and a loader in `dir`, or `null` when there is none.
 *
 * @param dir - `engine-mod/build/libs/` (`engine-mod/neoforge/build/libs/` for NeoForge).
 * @param versionKey - The target's runtime version key ({@link runtimeVersionKey}).
 * @param loader - Whose jar: Fabric's by default.
 */
export async function newestRuntimeJar(
  dir: string,
  versionKey: string,
  loader: RuntimeLoader = 'fabric',
): Promise<string | null> {
  return (await newestRuntimeJars(dir, loader)).get(versionKey) ?? null;
}

/** The development folder of a loader's runtime jars. */
function devLibsDirOf(location: RuntimeJarLocation, loader: RuntimeLoader): string {
  return loader === 'neoforge'
    ? (location.devNeoForgeLibsDir ?? location.devLibsDir)
    : location.devLibsDir;
}

/**
 * The runtime jar's path for this run, target and loader, or `null` when there is none.
 *
 * @param location - Packaged or development facts.
 * @param versionKey - The target's runtime version key ({@link runtimeVersionKey}).
 * @param loader - Whose runtime: Fabric's by default.
 */
export async function resolveRuntimeJarPath(
  location: RuntimeJarLocation,
  versionKey: string,
  loader: RuntimeLoader = 'fabric',
): Promise<string | null> {
  if (!VERSION_KEY.test(versionKey)) return null;
  if (!location.isPackaged) {
    return newestRuntimeJar(devLibsDirOf(location, loader), versionKey, loader);
  }
  const path = join(
    location.resourcesPath,
    PACKAGED_RUNTIME_DIR,
    stagedRuntimeJarName(versionKey, loader),
  );
  const info = await stat(path).catch(() => null);
  return info?.isFile() === true ? path : null;
}

/**
 * Reads the runtime jar's bytes for a target and loader, or `null` when there is no jar or it
 * cannot be read.
 *
 * @param location - Packaged or development facts.
 * @param versionKey - The target's runtime version key ({@link runtimeVersionKey}).
 * @param loader - Whose runtime: Fabric's by default.
 */
export async function readRuntimeJar(
  location: RuntimeJarLocation,
  versionKey: string,
  loader: RuntimeLoader = 'fabric',
): Promise<Uint8Array | null> {
  const path = await resolveRuntimeJarPath(location, versionKey, loader);
  if (path === null) return null;
  try {
    const info = await stat(path);
    if (info.size > MAX_RUNTIME_JAR_BYTES) return null;
    const buffer = await readFile(path);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  } catch {
    return null;
  }
}

// The Paper runtime (ADR 0134, B788) ---------------------------------------------------------

/** A Gradle Paper runtime jar name: `msm_paper-<version>+mc<mc>.jar`, not `-sources` or `-dev`. */
const PAPER_RUNTIME_JAR_NAME = /^msm_paper-.+\+mc([0-9][0-9A-Za-z.]*)\.jar$/;

/** The staged and packaged file name of the Paper runtime for a version key: `msm_paper-mc-<mc>.jar`. */
export function stagedPaperRuntimeJarName(versionKey: string): string {
  return `msm_paper-mc-${versionKey}.jar`;
}

/**
 * The version key of a Gradle Paper runtime jar name (`msm_paper-<version>+mc<mc>.jar` → `<mc>`),
 * or `null` for anything else (sources and dev jars, Fabric runtime jars, staged names).
 */
export function paperRuntimeJarVersionKey(name: string): string | null {
  if (EXCLUDED_SUFFIX.test(name)) return null;
  return PAPER_RUNTIME_JAR_NAME.exec(name)?.[1] ?? null;
}

/** Whether `name` is a Paper runtime jar Gradle built for a version (not its sources or dev jar). */
export function isPaperRuntimeJarName(name: string): boolean {
  return paperRuntimeJarVersionKey(name) !== null;
}

/**
 * The newest jar of every version key in `dir` whose name `versionKeyOf` accepts (an empty map
 * when there is none or `dir` is missing).
 */
async function newestJarsBy(
  dir: string,
  versionKeyOf: (name: string) => string | null,
): Promise<Map<string, string>> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return new Map();
  }
  const best = new Map<string, { path: string; name: string; mtime: number }>();
  for (const name of names) {
    const key = versionKeyOf(name);
    if (key === null) continue;
    const path = join(dir, name);
    const info = await stat(path).catch(() => null);
    if (info === null || !info.isFile()) continue;
    const mtime = info.mtimeMs;
    const current = best.get(key);
    if (
      current === undefined ||
      mtime > current.mtime ||
      (mtime === current.mtime && name > current.name)
    ) {
      best.set(key, { path, name, mtime });
    }
  }
  return new Map([...best].map(([key, entry]) => [key, entry.path]));
}

/**
 * The newest Paper runtime jar of every version key in `dir` (by modification time, then name,
 * as {@link newestRuntimeJars}).
 *
 * @param dir - `engine-paper/build/libs/`.
 */
export function newestPaperRuntimeJars(dir: string): Promise<Map<string, string>> {
  return newestJarsBy(dir, paperRuntimeJarVersionKey);
}

/**
 * The Paper runtime jar's path for this run and Minecraft version, or `null` when there is none.
 *
 * @param location - Packaged or development facts; `devLibsDir` is `engine-paper/build/libs/`.
 * @param mcVersion - The target's `mcVersion` (its runtime version key is taken here).
 */
export async function resolvePaperRuntimeJarPath(
  location: RuntimeJarLocation,
  mcVersion: string,
): Promise<string | null> {
  const versionKey = runtimeVersionKey(mcVersion);
  if (!VERSION_KEY.test(versionKey)) return null;
  if (!location.isPackaged) {
    return (await newestPaperRuntimeJars(location.devLibsDir)).get(versionKey) ?? null;
  }
  const path = join(
    location.resourcesPath,
    PACKAGED_RUNTIME_DIR,
    stagedPaperRuntimeJarName(versionKey),
  );
  const info = await stat(path).catch(() => null);
  return info?.isFile() === true ? path : null;
}

/**
 * Reads the Paper runtime jar's bytes for a Minecraft version, or `null` when there is no jar or
 * it cannot be read (the renderer then shows `export.paper.runtime-missing`).
 *
 * @param location - Packaged or development facts; `devLibsDir` is `engine-paper/build/libs/`.
 * @param mcVersion - The target's `mcVersion`.
 */
export async function readPaperRuntimeJar(
  location: RuntimeJarLocation,
  mcVersion: string,
): Promise<Uint8Array | null> {
  const path = await resolvePaperRuntimeJarPath(location, mcVersion);
  if (path === null) return null;
  try {
    const info = await stat(path);
    if (info.size > MAX_RUNTIME_JAR_BYTES) return null;
    const buffer = await readFile(path);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  } catch {
    return null;
  }
}

// The script engine of a Paper plugin (ADR 0144 D7, A7; B1103) -------------------------------

/** The staged Rhino jar's name, in `engine-paper/build/libs/` and in `runtime/`: `rhino-<version>.jar`. */
const RHINO_JAR_NAME = /^rhino-([0-9][0-9A-Za-z.]*)\.jar$/;

/**
 * The Rhino version of a staged Rhino jar name (`rhino-<version>.jar` → `<version>`), or `null`
 * for anything else (a sources jar, either runtime's jar).
 */
export function rhinoJarVersion(name: string): string | null {
  return RHINO_JAR_NAME.exec(name)?.[1] ?? null;
}

/** Whether `name` is a staged Rhino jar (`rhino-<version>.jar`). */
export function isRhinoJarName(name: string): boolean {
  return rhinoJarVersion(name) !== null;
}

/**
 * The newest Rhino jar in `dir` (by modification time, then name), or `null` when there is none
 * or `dir` is missing. `engine-paper` writes one (`rhino_version` in its `gradle.properties`);
 * an older one may linger after that version moves.
 *
 * @param dir - `engine-paper/build/libs/`, or the packaged `runtime/` folder.
 */
export async function newestRhinoJar(dir: string): Promise<string | null> {
  const jars = await newestJarsBy(dir, (name) => (isRhinoJarName(name) ? 'rhino' : null));
  return jars.get('rhino') ?? null;
}

/**
 * The Rhino jar's path for this run, or `null` when there is none: packaged,
 * `<resourcesPath>/runtime/rhino-<version>.jar`; in development, the one in `devLibsDir`.
 *
 * @param location - Packaged or development facts; `devLibsDir` is `engine-paper/build/libs/`.
 */
export function resolveRhinoJarPath(location: RuntimeJarLocation): Promise<string | null> {
  return newestRhinoJar(
    location.isPackaged ? join(location.resourcesPath, PACKAGED_RUNTIME_DIR) : location.devLibsDir,
  );
}

/**
 * Reads the Rhino jar's bytes, or `null` when there is no jar or it cannot be read (the export
 * then reports `export.paper.rhino-missing` when a rule script needs it).
 *
 * @param location - Packaged or development facts; `devLibsDir` is `engine-paper/build/libs/`.
 */
export async function readRhinoJar(location: RuntimeJarLocation): Promise<Uint8Array | null> {
  const path = await resolveRhinoJarPath(location);
  if (path === null) return null;
  try {
    const info = await stat(path);
    if (info.size > MAX_RUNTIME_JAR_BYTES) return null;
    const buffer = await readFile(path);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  } catch {
    return null;
  }
}
