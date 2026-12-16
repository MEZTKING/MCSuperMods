/**
 * Dependency-direction and version-fact check for the MSM monorepo.
 *
 * Run with `node tools/check-deps/index.ts` (Node >= 22.18 strips types).
 * Only erasable TypeScript syntax and `node:` imports are allowed here.
 *
 * 1. Every `@msm/*` entry in a workspace package's dependencies,
 *    devDependencies or peerDependencies must be allowed by `layers.json`.
 * 2. No `.ts`/`.tsx` file under `packages/<pkg>/src`, `packages/<pkg>/test`
 *    or `app/src` (excluding `packages/targets/**` but for the shared packages beside the
 *    targets, {@link SHARED_TARGET_DIRS}: the migration engine `packages/targets/migrate/` and
 *    the Java project generator `packages/targets/java-project/`) may contain a Minecraft version
 *    literal such as `26.3` or `'27.1'`, unless the line contains `msm-allow-version`. The
 *    runtime code `tools/sync-runtime-sources` copies into the Java project generator keeps the
 *    runtime's comments byte for byte, so a file of the shared packages that starts with that
 *    tool's header ({@link SYNCED_HEADER}) is not grepped (ADR 0157 D1 as amended after B1340). The
 *    Gradle projects `engine-mod/` and `engine-paper/` are never scanned: their
 *    `versions/<mc>.properties` files are the one copy of the version facts Gradle reads (ADR 0038
 *    D1, ADR 0134 D1), and they are no workspace packages, so `layers.json` needs no entry for them.
 * 3. The shared packages beside the targets ({@link SHARED_TARGET_DIRS}) import no target package
 *    and no file outside their own folder, so they reach no target fact.
 * 4. The same files, but for tests, hold no Bedrock version literal (`1.26.60` and the like) and
 *    no Chunker format name (`BEDROCK_R26_60`, `JAVA_26_3`): the conversion facts of ADR 0146
 *    A9 live only in the target packages and reach other code as arguments. Tests may use any
 *    value; the same marker lets a line through.
 * 5. The Fabric version facts of `engine-mod/parity/gradle.properties` (a separate Gradle build
 *    that reads only its own file) equal those of `engine-mod/gradle.properties`.
 * 6. Each target's Fabric facts (`packages/targets/mc-<line>/src/target.ts`: `mcVersion` and
 *    `fabric.loader`, `api`, `loom`, `minecraftDependency`) equal the runtime's Gradle facts for
 *    that line (`engine-mod/versions/<line>.properties`), which the target's exports name in their
 *    `fabric.mod.json` and the runtime is built against (B1211). Its NeoForge facts
 *    (`src/neoforge-facts.ts`: `version`, `buildTool.version`, `modsToml.minecraft` and
 *    `geckolib.file.versionId`) equal the same file's `neoforge_version`, `moddev_version`,
 *    `neoforge_minecraft_dependency` and `neoforge_geckolib_modrinth_version_id`, which the
 *    runtime's NeoForge build reads (B1408); a target without NeoForge facts leaves them blank.
 * 7. The published Bedrock packages `@minecraft/vanilla-data` and `@minecraft/bedrock-schemas`
 *    are dependencies of `@msm/tools` only (ADR 0155 A3 and A11): never of the app or any
 *    package, so no name list or schema of theirs is bundled. Their one version literal is the
 *    workspace catalog's line in `pnpm-workspace.yaml`, which this check reads only for its
 *    `packages:` list.
 * 8. The runtime's shared Java (`engine-mod/src/` outside `src/loader/<loader>/`) names no mod
 *    loader (ADR 0159 D2): no `net.fabricmc` or `net.neoforged` token, and none of the calls that
 *    compile only because Fabric API adds methods to Minecraft's types or opens their access
 *    ({@link LOADER_ONLY_CALLS}, the B1400 spike's list). A loader's folder names no other loader.
 *    No shared folder is allowed ({@link LOADER_ALLOWED_DIRS}, emptied by the GameTests' seam move).
 *    The parity GameTests (`engine-mod/parity/src/` outside `parity/src/loader/<loader>/`) follow
 *    the same rule since their seam move (B1413).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Allowed internal dependencies per package name or glob (`*` matches any suffix). */
export type LayerMap = Record<string, string[]>;

export interface WorkspacePackage {
  /** Package name from package.json. */
  name: string;
  /** Directory relative to the repository root, POSIX separators. */
  dir: string;
  /** Every dependency name across dependencies, devDependencies and peerDependencies. */
  dependencies: string[];
}

export interface SourceFile {
  /** Path relative to the repository root, POSIX separators. */
  path: string;
  content: string;
}

export interface Violation {
  kind:
    | 'layer'
    | 'version-fact'
    | 'conversion-fact'
    | 'unknown-package'
    | 'gradle-facts'
    | 'target-fabric-facts'
    | 'target-neoforge-facts'
    | 'engine-import'
    | 'tools-only'
    | 'loader-name';
  message: string;
}

/** Matches a name against a pattern where `*` matches any sequence of characters. */
export function matchesPattern(name: string, pattern: string): boolean {
  if (!pattern.includes('*')) return name === pattern;
  const escaped = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\/-]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${escaped}$`).test(name);
}

/**
 * Finds the layer rule for a package name. An exact key wins over a glob;
 * among globs the longest (most specific) pattern wins.
 */
export function ruleFor(name: string, layers: LayerMap): string[] | undefined {
  const exact = layers[name];
  if (exact !== undefined) return exact;
  let best: string | undefined;
  for (const pattern of Object.keys(layers)) {
    if (pattern.includes('*') && matchesPattern(name, pattern)) {
      if (best === undefined || pattern.length > best.length) best = pattern;
    }
  }
  return best === undefined ? undefined : layers[best];
}

/** Checks every internal dependency against the layer map. */
export function checkLayers(packages: readonly WorkspacePackage[], layers: LayerMap): Violation[] {
  const violations: Violation[] = [];
  for (const pkg of packages) {
    if (!pkg.name.startsWith('@msm/')) continue;
    const allowed = ruleFor(pkg.name, layers);
    if (allowed === undefined) {
      violations.push({
        kind: 'unknown-package',
        message: `${pkg.dir}: package ${pkg.name} has no entry in layers.json`,
      });
      continue;
    }
    for (const dep of pkg.dependencies) {
      if (!dep.startsWith('@msm/') || dep === pkg.name) continue;
      if (!allowed.some((pattern) => matchesPattern(dep, pattern))) {
        violations.push({
          kind: 'layer',
          message: `${pkg.dir}: ${pkg.name} must not depend on ${dep} (allowed: ${allowed.length === 0 ? 'none' : allowed.join(', ')})`,
        });
      }
    }
  }
  return violations;
}

/** Third-party packages only these workspace packages may depend on (check 7). */
export const TOOLS_ONLY: Readonly<Record<string, readonly string[]>> = {
  '@minecraft/bedrock-schemas': ['@msm/tools'],
  '@minecraft/vanilla-data': ['@msm/tools'],
};

/** Reports every dependency on a package of {@link TOOLS_ONLY} outside the packages it allows. */
export function checkToolsOnly(packages: readonly WorkspacePackage[]): Violation[] {
  const violations: Violation[] = [];
  for (const pkg of packages) {
    for (const dep of pkg.dependencies) {
      const allowed = TOOLS_ONLY[dep];
      if (allowed !== undefined && !allowed.includes(pkg.name)) {
        violations.push({
          kind: 'tools-only',
          message: `${pkg.dir}: ${pkg.name} must not depend on ${dep} (only ${allowed.join(', ')} may)`,
        });
      }
    }
  }
  return violations;
}

/**
 * A Minecraft version literal: `26.3` or `26.3.1` anywhere (not the tail of a longer dotted
 * version such as the plugin API's `1.26.0`), and from 27 to 89 a version written as a string
 * (`'27.1'`, `"27.1.1"`, `'27.2-snapshot-3'`) or in a target id (`mc-27.1`). Minecraft's own
 * numbering (year, drop from 1, hotfix from 1) has no `.0` part, so Java's `31.0.1` and a
 * loader's `47.2.0` are not matched; versions from 90 on are left free for invented test
 * versions (`99.0`).
 *
 * An older Minecraft release (ADR 0158 D13): one with a two-digit patch written as a string
 * (`'1.21.11'`, `"1.21.11"`), and any `1.<12 to 89>` release in a target id (`mc-1.21.11`,
 * `mc-1.21`). As a string only a two-digit patch is matched, neither digit 0: the one-digit patches
 * (`'1.21.5'`) are the schemas' gate fixtures, the plugin API's own versions end in `.0`
 * (`1.21.0`), Bedrock's are three digits (`1.21.130`) and Blockbench's format numbers end in 0
 * (`1.21.20`). `1.90.1` (and `mc-1.90.1`) is left free as the invented older test version, as
 * 90 and above are for newer ones; `mc-1.0` and `mc-1.2` stay free for the tests' made-up ids.
 */
export const VERSION_FACT =
  /(?<![0-9.])\b26\.[0-9]+(\.[0-9]+)?\b|(?:['"`]|\bmc-)(?:2[7-9]|[3-8][0-9])\.[1-9][0-9]*(?:\.[1-9][0-9]*)?(?:-[a-z]+(?:-[0-9]+)?)?(?=['"`]|[^0-9.a-z-]|$)|['"`]1\.(?:1[2-9]|[2-8][0-9])\.[1-9][1-9](?:-[a-z]+(?:-[0-9]+)?)?['"`]|\bmc-1\.(?:1[2-9]|[2-8][0-9])(?:\.[1-9][0-9]*)?(?:-[a-z]+(?:-[0-9]+)?)?(?=['"`]|[^0-9.a-z-]|$)/;
export const ALLOW_MARKER = 'msm-allow-version';

/**
 * The Gradle projects, free to hold the version literals their `versions/` files need (the Fabric
 * runtime, ADR 0038 D1; the Paper runtime, ADR 0134 D1).
 */
export const GRADLE_PROJECT_DIRS: readonly string[] = ['engine-mod/', 'engine-paper/'];

/**
 * The shared packages beside the targets, which hold no version fact and import no target: the
 * migration engine (ADR 0136 D3) and the Java project generator (ADR 0157 D1).
 */
export const SHARED_TARGET_DIRS: readonly { readonly dir: string; readonly name: string }[] = [
  { dir: 'packages/targets/migrate/', name: 'the migration engine' },
  { dir: 'packages/targets/java-project/', name: 'the shared Java project generator' },
];

/**
 * The first two lines of the modules `tools/sync-runtime-sources` writes: a shared package's file
 * that starts with them is the runtime's code copied byte for byte, comments and all, and is not
 * grepped for version literals (ADR 0157 D1 as amended after B1340).
 */
export const SYNCED_HEADER = '/**\n * Generated by `node tools/sync-runtime-sources/index.ts`';

/** Whether a file is one `tools/sync-runtime-sources` wrote into a shared package. */
export function isSyncedRuntimeCopy(file: SourceFile): boolean {
  return (
    SHARED_TARGET_DIRS.some(({ dir }) => file.path.startsWith(dir)) &&
    file.content.replaceAll('\r\n', '\n').startsWith(SYNCED_HEADER)
  );
}

/** Whether a file path is subject to the version-fact grep. */
export function isVersionCheckedPath(path: string): boolean {
  if (!/\.tsx?$/.test(path)) return false;
  if (GRADLE_PROJECT_DIRS.some((dir) => path.startsWith(dir))) return false;
  // Version facts live in the target packages; the shared packages beside them hold none.
  if (
    path.startsWith('packages/targets/') &&
    !SHARED_TARGET_DIRS.some(({ dir }) => path.startsWith(dir))
  ) {
    return false;
  }
  if (path.split('/').includes('node_modules')) return false;
  if (path.startsWith('app/src/')) return true;
  return /^packages\/.+\/(src|test)\//.test(path);
}

/** Reports every line holding a version literal outside the target packages. */
export function findVersionFacts(files: readonly SourceFile[]): Violation[] {
  const violations: Violation[] = [];
  for (const file of files) {
    if (!isVersionCheckedPath(file.path) || isSyncedRuntimeCopy(file)) continue;
    const lines = file.content.split(/\r?\n/);
    lines.forEach((line, index) => {
      if (VERSION_FACT.test(line) && !line.includes(ALLOW_MARKER)) {
        violations.push({
          kind: 'version-fact',
          message: `${file.path}:${index + 1}: version-specific literal outside the target packages: ${line.trim()}`,
        });
      }
    });
  }
  return violations;
}

/**
 * A conversion fact (ADR 0146 A9): a Chunker format name (`BEDROCK_R26_60`, `BEDROCK_1_26_60`,
 * `JAVA_1_21_11`, `JAVA_26_3`: a Java format has at least two numbers, so a name such as
 * `JAVA_25` is free) or a Bedrock version (`1.26.60`, `1.21.130`: from 1.12 on, with a patch of
 * two digits or more). A patch of one digit cannot be told from the plugin API's own versions
 * (`1.26.0`) and is not matched, and a Java release numbered the same way (`1.21.11`) is a
 * version fact too.
 */
export const CONVERSION_FACT =
  /\bBEDROCK_(?:R\d+(?:_\d+)?|\d+_\d+(?:_\d+)?)\b|\bJAVA_\d+_\d+(?:_\d+)?\b|(?<![0-9.])1\.(?:1[2-9]|2[0-9])\.[1-9][0-9]+(?![0-9.])/;

/** Whether a checked file is a test: a `test` folder's file or a `.test.ts(x)` file. */
export function isTestPath(path: string): boolean {
  return /(?:^|\/)test\//.test(path) || /\.test\.tsx?$/.test(path);
}

/**
 * Reports every line holding a Bedrock version or a Chunker format name outside the target
 * packages and the tests.
 */
export function findConversionFacts(files: readonly SourceFile[]): Violation[] {
  const violations: Violation[] = [];
  for (const file of files) {
    if (!isVersionCheckedPath(file.path) || isTestPath(file.path)) continue;
    const lines = file.content.split(/\r?\n/);
    lines.forEach((line, index) => {
      if (CONVERSION_FACT.test(line) && !line.includes(ALLOW_MARKER)) {
        violations.push({
          kind: 'conversion-fact',
          message: `${file.path}:${index + 1}: Bedrock version or Chunker format name outside the target packages: ${line.trim()}`,
        });
      }
    });
  }
  return violations;
}

/** The folder of the shared migration engine, which holds no version fact (ADR 0136 D3). */
export const ENGINE_DIR = 'packages/targets/migrate/';

/** Module specifiers of `import … from`, `export … from` and `import(…)` in a line. */
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/g;

/**
 * Reports every import in a shared package's sources ({@link SHARED_TARGET_DIRS}) of a target
 * package (`@msm/target-*`, `@msm/targets`) or of a file outside the package's folder.
 */
export function findEngineImports(files: readonly SourceFile[]): Violation[] {
  const violations: Violation[] = [];
  for (const file of files) {
    const shared = SHARED_TARGET_DIRS.find(({ dir }) => file.path.startsWith(dir));
    if (shared === undefined) continue;
    file.content.split(/\r?\n/).forEach((line, index) => {
      for (const match of line.matchAll(SPECIFIER)) {
        const specifier = match[1] as string;
        const target = specifier.startsWith('@msm/target');
        const outside =
          specifier.startsWith('.') &&
          !posix.join(posix.dirname(file.path), specifier).startsWith(shared.dir);
        if (target || outside) {
          violations.push({
            kind: 'engine-import',
            message: `${file.path}:${index + 1}: ${shared.name} must not import ${specifier}`,
          });
        }
      }
    });
  }
  return violations;
}

/**
 * Where a mod loader's seams live (ADR 0159 D2): `engine-mod/src/loader/<loader>/`, and the parity
 * GameTests' `engine-mod/parity/src/loader/<loader>/` (B1413).
 */
export const LOADER_DIR = /^engine-mod\/(?:parity\/)?src\/loader\/([a-z0-9_-]+)\//;

/** The Java folders check 8 reads: the runtime's and the parity GameTests'. */
export const LOADER_CHECKED_ROOTS: readonly string[] = [
  'engine-mod/src/',
  'engine-mod/parity/src/',
];

/** A name of a mod loader's packages. */
export const LOADER_TOKEN = /\bnet\.(fabricmc|neoforged)\b/;

/** Each loader folder's own package root, which only that folder may name. */
export const LOADER_PACKAGES: Readonly<Record<string, string>> = {
  fabric: 'fabricmc',
  neoforge: 'neoforged',
};

/**
 * Calls on Minecraft's own types that compile only on Fabric (the B1400 spike's mode B, S2):
 * methods Fabric API injects (data attachments, `addValidBlock`) and registrations whose access
 * Fabric API widens. The shared code reaches them through the loader seams.
 */
export const LOADER_ONLY_CALLS: readonly { readonly pattern: RegExp; readonly name: string }[] = [
  { pattern: /\bgetAttached\s*\(/, name: 'getAttached (a Fabric data attachment)' },
  { pattern: /\bgetAttachedOrElse\s*\(/, name: 'getAttachedOrElse (a Fabric data attachment)' },
  { pattern: /\bsetAttached\s*\(/, name: 'setAttached (a Fabric data attachment)' },
  { pattern: /\bremoveAttached\s*\(/, name: 'removeAttached (a Fabric data attachment)' },
  { pattern: /\bglobalAttachments\s*\(/, name: "globalAttachments (Fabric's global attachments)" },
  { pattern: /\baddValidBlock\s*\(/, name: "addValidBlock (Fabric's block entity type extension)" },
  {
    pattern: /\bEntityRenderers\.register\s*\(/,
    name: 'EntityRenderers.register (access Fabric widens)',
  },
  {
    pattern: /\bBlockEntityRenderers\.register\s*\(/,
    name: 'BlockEntityRenderers.register (access Fabric widens)',
  },
  { pattern: /\bMenuScreens\.register\s*\(/, name: 'MenuScreens.register (access Fabric widens)' },
];

/**
 * Shared folders still allowed to name a loader (`*` is one path segment). The GameTests' were
 * allowed until their seam move (B1405), which emptied this list; it may only shrink, so it stays
 * empty.
 */
export const LOADER_ALLOWED_DIRS: readonly string[] = [];

/** Whether `path` is in an allowed folder of {@link LOADER_ALLOWED_DIRS}. */
export function isLoaderAllowedPath(path: string): boolean {
  return LOADER_ALLOWED_DIRS.some((dir) =>
    new RegExp(`^${dir.replaceAll('.', '\\.').replaceAll('*', '[^/]+')}`).test(path),
  );
}

/**
 * Reports every line of the runtime's Java under `engine-mod/src/`, and the parity GameTests' under
 * `engine-mod/parity/src/`, that names a mod loader outside that loader's folder, or calls a
 * loader-only method in the shared code (check 8).
 */
export function findLoaderNames(files: readonly SourceFile[]): Violation[] {
  const violations: Violation[] = [];
  for (const file of files) {
    if (!LOADER_CHECKED_ROOTS.some((root) => file.path.startsWith(root))) continue;
    if (!file.path.endsWith('.java')) continue;
    const loader = LOADER_DIR.exec(file.path)?.[1];
    if (loader === undefined && isLoaderAllowedPath(file.path)) continue;
    const parity = file.path.startsWith('engine-mod/parity/');
    const code = parity ? 'the shared parity code' : 'the shared runtime code';
    const seams = parity
      ? 'engine-mod/parity/src/loader/<loader>/'
      : 'engine-mod/src/loader/<loader>/';
    file.content.split(/\r?\n/).forEach((line, index) => {
      const at = `${file.path}:${index + 1}`;
      const token = LOADER_TOKEN.exec(line);
      if (token !== null && (loader === undefined || LOADER_PACKAGES[loader] !== token[1])) {
        violations.push({
          kind: 'loader-name',
          message:
            loader === undefined
              ? `${at}: ${code} names a mod loader (put the call behind a seam in ${seams}): ${line.trim()}`
              : `${at}: the ${loader} seams name another loader: ${line.trim()}`,
        });
      }
      if (loader !== undefined) return;
      for (const call of LOADER_ONLY_CALLS) {
        if (call.pattern.test(line)) {
          violations.push({
            kind: 'loader-name',
            message: `${at}: ${code} calls ${call.name}; put it behind a seam in ${seams}: ${line.trim()}`,
          });
        }
      }
    });
  }
  return violations;
}

/** Every Java file under `start` (`engine-mod/src`, `engine-mod/parity/src`), for check 8. */
function collectRuntimeJava(root: string, start: string, out: SourceFile[]): void {
  const absolute = join(root, start);
  if (!existsSync(absolute)) return;
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const path = `${start}/${entry.name}`;
    if (entry.isDirectory()) collectRuntimeJava(root, path, out);
    else if (entry.isFile() && entry.name.endsWith('.java')) {
      out.push({ path, content: readFileSync(join(root, path), 'utf8') });
    }
  }
}

const toPosix = (path: string): string => path.split(sep).join('/');

/** Reads the `packages:` list from pnpm-workspace.yaml (simple block-list form only). */
export function parseWorkspaceGlobs(yaml: string): string[] {
  const globs: string[] = [];
  let inPackages = false;
  for (const raw of yaml.split(/\r?\n/)) {
    if (/^packages:\s*$/.test(raw)) {
      inPackages = true;
      continue;
    }
    if (!inPackages) continue;
    const item = /^\s+-\s+['"]?([^'"#]+?)['"]?\s*$/.exec(raw);
    if (item?.[1] !== undefined) {
      globs.push(item[1]);
    } else if (/^\S/.test(raw)) {
      inPackages = false;
    }
  }
  return globs;
}

/** Expands workspace globs of the forms `dir` and `dir/*` into package directories. */
function expandGlobs(root: string, globs: readonly string[]): string[] {
  const dirs = new Set<string>();
  for (const glob of globs) {
    if (glob.endsWith('/*')) {
      const parent = join(root, glob.slice(0, -2));
      if (!existsSync(parent)) continue;
      for (const entry of readdirSync(parent, { withFileTypes: true })) {
        if (entry.isDirectory() && existsSync(join(parent, entry.name, 'package.json'))) {
          dirs.add(toPosix(relative(root, join(parent, entry.name))));
        }
      }
    } else if (existsSync(join(root, glob, 'package.json'))) {
      dirs.add(toPosix(glob));
    }
  }
  return [...dirs].sort();
}

function loadPackages(root: string): WorkspacePackage[] {
  const globs = parseWorkspaceGlobs(readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8'));
  return expandGlobs(root, globs).map((dir) => {
    const json = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8')) as {
      name?: string;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    const dependencies = [
      ...Object.keys(json.dependencies ?? {}),
      ...Object.keys(json.devDependencies ?? {}),
      ...Object.keys(json.peerDependencies ?? {}),
    ];
    return { name: json.name ?? dir, dir, dependencies };
  });
}

const SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-types', 'out', 'vendor', '.turbo']);

function collectSources(root: string, start: string, out: SourceFile[]): void {
  const absolute = join(root, start);
  if (!existsSync(absolute)) return;
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const path = start === '' ? entry.name : `${start}/${entry.name}`;
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) collectSources(root, path, out);
    } else if (entry.isFile() && isVersionCheckedPath(path)) {
      out.push({ path, content: readFileSync(join(root, path), 'utf8') });
    }
  }
}

/** The keys `engine-mod/parity/gradle.properties` must share with `engine-mod/gradle.properties`. */
export const SHARED_GRADLE_KEYS = [
  'minecraft_version',
  'loader_version',
  'loom_version',
  'fabric_api_version',
] as const;

/** Parses `key=value` lines of a `.properties` file (comments and blank lines skipped). */
export function parseProperties(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#') || line.startsWith('!')) continue;
    const at = line.search(/[=:]/);
    if (at <= 0) continue;
    out.set(line.slice(0, at).trim(), line.slice(at + 1).trim());
  }
  return out;
}

/** Reports every shared key that is missing from either file or differs between them. */
export function compareGradleFacts(engine: string, parity: string): Violation[] {
  const a = parseProperties(engine);
  const b = parseProperties(parity);
  const violations: Violation[] = [];
  for (const key of SHARED_GRADLE_KEYS) {
    const left = a.get(key);
    const right = b.get(key);
    if (left === undefined || right === undefined || left !== right) {
      violations.push({
        kind: 'gradle-facts',
        message: `${key}: engine-mod/gradle.properties has ${left ?? '(missing)'}, engine-mod/parity/gradle.properties has ${right ?? '(missing)'}`,
      });
    }
  }
  return violations;
}

/** The `target.ts` members and the `engine-mod/versions/<line>.properties` keys that must agree. */
export const TARGET_FABRIC_KEYS = [
  ['mcVersion', 'minecraft_version'],
  ['fabric.loader', 'loader_version'],
  ['fabric.api', 'fabric_api_version'],
  ['fabric.loom', 'loom_version'],
  ['fabric.minecraftDependency', 'minecraft_dependency'],
  // The game's Java: the runtime is compiled for it and its fabric.mod.json asks for it
  // (`depends.java`), so a target's content jar runs only where its runtime does (B1382).
  ['java', 'java_release'],
] as const;

/**
 * Reads a string member of a target's source: a quoted literal, a whole number written as a
 * literal (as text), or a name bound by a top-level `const NAME = '...'`. `fabric.<member>` is
 * read inside the target's `fabric: {` block only.
 */
export function readTargetString(source: string, member: string): string | undefined {
  let scope = source;
  let name = member;
  if (member.startsWith('fabric.')) {
    const start = source.search(/\n {2}fabric: \{\n/);
    if (start < 0) return undefined;
    const end = source.indexOf('\n  },', start);
    scope = source.slice(start, end < 0 ? undefined : end);
    name = member.slice('fabric.'.length);
  }
  const value = new RegExp(`\\n\\s*${name}: (?:'([^']*)'|([A-Z_][A-Z0-9_]*)|(\\d+))[,\\n]`).exec(
    scope,
  );
  if (value === null) return undefined;
  if (value[1] !== undefined) return value[1];
  if (value[3] !== undefined) return value[3];
  const bound = new RegExp(`^const ${value[2]} = '([^']*)';`, 'm').exec(source);
  return bound?.[1];
}

/** Reports every Fabric fact of a target that is missing or differs from the runtime's properties. */
export function compareTargetFabricFacts(
  targetLabel: string,
  targetSource: string,
  propertiesLabel: string,
  properties: string,
): Violation[] {
  const props = parseProperties(properties);
  const violations: Violation[] = [];
  for (const [member, key] of TARGET_FABRIC_KEYS) {
    const left = readTargetString(targetSource, member);
    const right = props.get(key);
    if (left === undefined || right === undefined || left !== right) {
      violations.push({
        kind: 'target-fabric-facts',
        message: `${member}: ${targetLabel} has ${left ?? '(missing)'}, ${key} in ${propertiesLabel} has ${right ?? '(missing)'}`,
      });
    }
  }
  return violations;
}

/** A target's `fabric: {` block, as `src/target.ts` writes it at the top level of the target. */
export const FABRIC_BLOCK = /^ {2}fabric: \{/m;

/**
 * A target's source with its identity module appended, when it has one (an older target spreads
 * `./identity.ts`, ADR 0158 A2): its top-level members, `mcVersion` among them, are read from
 * either file, and the `fabric` block stays the target's own.
 */
export function withIdentity(targetSource: string, identitySource: string | undefined): string {
  return identitySource === undefined ? targetSource : `${targetSource}\n${identitySource}`;
}

/**
 * Check 6 over every `packages/targets/mc-<line>/` with a `src/target.ts` that has a `fabric`
 * block.
 */
function targetFabricFacts(root: string): Violation[] {
  const targets = join(root, 'packages', 'targets');
  if (!existsSync(targets)) return [];
  const violations: Violation[] = [];
  for (const entry of readdirSync(targets, { withFileTypes: true })) {
    const line = /^mc-(.+)$/.exec(entry.name)?.[1];
    const source = join(targets, entry.name, 'src', 'target.ts');
    if (!entry.isDirectory() || line === undefined || !existsSync(source)) continue;
    const targetLabel = `packages/targets/${entry.name}/src/target.ts`;
    // An older target keeps its identity (`mcVersion` among it) in `src/identity.ts`, which
    // `target.ts` spreads (ADR 0158 A2), so the two are read as one source.
    const identity = join(targets, entry.name, 'src', 'identity.ts');
    const targetSource = withIdentity(
      readFileSync(source, 'utf8'),
      existsSync(identity) ? readFileSync(identity, 'utf8') : undefined,
    );
    // A target without a `fabric` block has nothing to compare; its runtime pin in
    // `engine-mod/versions/` rules meanwhile.
    if (!FABRIC_BLOCK.test(targetSource)) continue;
    const propertiesLabel = `engine-mod/versions/${line}.properties`;
    const properties = join(root, propertiesLabel);
    if (!existsSync(properties)) {
      violations.push({
        kind: 'target-fabric-facts',
        message: `${targetLabel} has no ${propertiesLabel}: the runtime is built for every target`,
      });
      continue;
    }
    violations.push(
      ...compareTargetFabricFacts(
        targetLabel,
        targetSource,
        propertiesLabel,
        readFileSync(properties, 'utf8'),
      ),
    );
  }
  return violations;
}

/**
 * The `src/neoforge-facts.ts` members and the `engine-mod/versions/<line>.properties` keys that
 * must agree (B1408): the NeoForge build's version, its ModDevGradle version, the Minecraft range
 * of its `neoforge.mods.toml` and the GeckoLib build it compiles against.
 */
export const TARGET_NEOFORGE_KEYS = [
  ['version', 'neoforge_version'],
  ['buildTool.version', 'moddev_version'],
  ['modsToml.minecraft', 'neoforge_minecraft_dependency'],
  ['geckolib.file.versionId', 'neoforge_geckolib_modrinth_version_id'],
] as const;

/**
 * Reads a quoted member of a target's NeoForge facts: `version` at the top level of the object,
 * or a dotted member inside its block (`buildTool.version`, `geckolib.file.versionId`).
 */
export function readNeoForgeFact(source: string, member: string): string | undefined {
  const parts = member.split('.');
  let scope = source;
  let indent = 2;
  for (const block of parts.slice(0, -1)) {
    const start = new RegExp(`\\n {${indent}}${block}: \\{`).exec(scope);
    if (start === null) return undefined;
    scope = scope.slice(start.index + 1);
    // A block on one line ends at its first `}`, one over several lines at its closing line.
    const firstLine = scope.slice(0, scope.indexOf('\n') < 0 ? undefined : scope.indexOf('\n'));
    const close = firstLine.includes('}')
      ? scope.indexOf('}') + 1
      : scope.search(new RegExp(`\\n {${indent}}\\}`));
    scope = scope.slice(0, close < 0 ? undefined : close);
    indent += 2;
  }
  const name = parts[parts.length - 1];
  // A top-level member only by its indentation; a block's also inline (`{ a: '1', b: '2' }`).
  const lead = parts.length === 1 ? `\\n {${indent}}` : `(?:\\n {${indent}}|[{,] )`;
  const value = new RegExp(`${lead}${name}: '([^']*)'`).exec(scope);
  return value?.[1];
}

/**
 * Reports every NeoForge fact of a target that differs from the runtime's properties; a target
 * without NeoForge facts (`facts` undefined) must leave the keys blank.
 */
export function compareTargetNeoForgeFacts(
  factsLabel: string,
  facts: string | undefined,
  propertiesLabel: string,
  properties: string,
): Violation[] {
  const props = parseProperties(properties);
  const violations: Violation[] = [];
  for (const [member, key] of TARGET_NEOFORGE_KEYS) {
    const left = facts === undefined ? '' : (readNeoForgeFact(facts, member) ?? '');
    const right = props.get(key) ?? '';
    if (left !== right) {
      violations.push({
        kind: 'target-neoforge-facts',
        message: `${member}: ${factsLabel} has ${left || '(none)'}, ${key} in ${propertiesLabel} has ${right || '(none)'}`,
      });
    }
  }
  return violations;
}

/** Check 6's NeoForge half over every `packages/targets/mc-<line>/` with a `src/target.ts`. */
function targetNeoForgeFacts(root: string): Violation[] {
  const targets = join(root, 'packages', 'targets');
  if (!existsSync(targets)) return [];
  const violations: Violation[] = [];
  for (const entry of readdirSync(targets, { withFileTypes: true })) {
    const line = /^mc-(.+)$/.exec(entry.name)?.[1];
    if (!entry.isDirectory() || line === undefined) continue;
    if (!existsSync(join(targets, entry.name, 'src', 'target.ts'))) continue;
    const propertiesLabel = `engine-mod/versions/${line}.properties`;
    const properties = join(root, propertiesLabel);
    // A missing properties file is check 6's Fabric half's to report.
    if (!existsSync(properties)) continue;
    const factsLabel = `packages/targets/${entry.name}/src/neoforge-facts.ts`;
    const facts = join(root, factsLabel);
    violations.push(
      ...compareTargetNeoForgeFacts(
        factsLabel,
        existsSync(facts) ? readFileSync(facts, 'utf8') : undefined,
        propertiesLabel,
        readFileSync(properties, 'utf8'),
      ),
    );
  }
  return violations;
}

/** Runs every check against a repository root. */
export function run(root: string): Violation[] {
  const layers = JSON.parse(
    readFileSync(join(root, 'tools', 'check-deps', 'layers.json'), 'utf8'),
  ) as LayerMap;
  const sources: SourceFile[] = [];
  collectSources(root, 'packages', sources);
  collectSources(root, 'app/src', sources);
  const engine = join(root, 'engine-mod', 'gradle.properties');
  const parity = join(root, 'engine-mod', 'parity', 'gradle.properties');
  const gradle =
    existsSync(engine) && existsSync(parity)
      ? compareGradleFacts(readFileSync(engine, 'utf8'), readFileSync(parity, 'utf8'))
      : [];
  const packages = loadPackages(root);
  const runtimeJava: SourceFile[] = [];
  collectRuntimeJava(root, 'engine-mod/src', runtimeJava);
  collectRuntimeJava(root, 'engine-mod/parity/src', runtimeJava);
  return [
    ...checkLayers(packages, layers),
    ...checkToolsOnly(packages),
    ...findVersionFacts(sources),
    ...findConversionFacts(sources),
    ...findEngineImports(sources),
    ...gradle,
    ...targetFabricFacts(root),
    ...targetNeoForgeFacts(root),
    ...findLoaderNames(runtimeJava),
  ];
}

function main(): void {
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const violations = run(root);
  if (violations.length > 0) {
    console.error(`check-deps: ${violations.length} violation(s)`);
    for (const violation of violations) console.error(`  [${violation.kind}] ${violation.message}`);
    process.exit(1);
  }
  console.log(
    "check-deps: dependency direction, version facts, conversion facts, the shared target packages, Gradle facts, the targets' Fabric and NeoForge facts, the tools-only packages and the loader seams of the runtime and the parity GameTests OK",
  );
}

const invokedPath = process.argv[1];
if (invokedPath !== undefined && resolve(invokedPath) === fileURLToPath(import.meta.url)) {
  main();
}
