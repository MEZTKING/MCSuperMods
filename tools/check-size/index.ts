/**
 * Size budgets for the desktop app.
 *
 * Run with `node tools/check-size/index.ts [--root <repo-root>]` after `pnpm build` and
 * `pnpm --filter @msm/app dist:dir`. Only erasable TypeScript syntax and `node:` imports are
 * allowed here (Node >= 22.18 strips types).
 *
 * Enforced (thresholds in {@link BUDGETS}, rationale in README.md):
 *
 * 1. `app.asar` in the unpacked build is at most 36 MB (ADR 0037: room for two targets'
 *    vendored data; ADR 0079: that data is compacted at build, and ADR 0123: gzipped; raised
 *    from 32 MB by ADR 0126's amendment of 2026-12-09 for Copy a building, Convert a world
 *    and Rules on Paper, and from 34 MB by its amendment of 2026-12-11 for the seven open
 *    plans; stop line 35 MB).
 * 2. The renderer output (`app/out/renderer`) is at most 23 MB in total (ADR 0031 D6: the
 *    lazy Monaco TypeScript worker is about 7 MB on its own; ADR 0091 D5, ADR 0123 D4 and
 *    ADR 0126 D4's amendments: lazy chunks cost disk only, which the asar budget covers; raised
 *    from 21 MB on 2026-12-09 and from 22 MB on 2026-12-11, stop line 22.8 MB), and
 *    its first-paint set (`index.html` plus every file it names: the entry script, its
 *    `modulepreload` chunks and CSS) is at most 6 MB, which is what start-up feels.
 * 3. No `*.json` file in the renderer output is larger than 100 kB (vendored data belongs in
 *    main, not in the renderer bundle).
 * 4. The Monaco TypeScript worker is a chunk of its own (a file whose name contains
 *    `ts.worker`), so it loads only with the script editor.
 * 5. `app/out/main/vendor` exists whenever `app/out/main` does; it holds no plain `*.json` file
 *    (ADR 0123: the vendored JSON is stored as `*.json.gz`), and every `*.json.gz` file under it
 *    gunzips to compact JSON: no line feed byte (0x0A). Compact `JSON.stringify` output never
 *    has one, since line breaks inside strings are escaped (ADR 0079 D1, D3).
 * 6. Every vendored folder whose upstream licence must travel with it (`vanilla-mcdoc`, MIT)
 *    has its `LICENSE` beside the data in `app/out/main/vendor`.
 *
 * Reported only: the largest renderer chunks, the main-process bundle (`app/out/main/index.js`,
 * the `app/out/main` total and its largest chunks, such as the lazy TypeScript service) and
 * the vendored target data total (`app/out/main/vendor`), the unpacked app total (dominated by the Electron binary,
 * which MSM does not control). The 150 MB installer budget is checked on the
 * Windows installer in `.github/workflows/release.yml`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const MB = 1024 * 1024;
const KB = 1024;

/** Size thresholds in bytes. */
export const BUDGETS = {
  asarBytes: 36 * MB,
  rendererBytes: 23 * MB,
  /** The first-paint set of the renderer (ADR 0126 D4, amended). */
  firstPaintBytes: 6 * MB,
  rendererJsonBytes: 100 * KB,
} as const;

export type Budgets = { [K in keyof typeof BUDGETS]: number };

/** A file and its size; `path` is relative to the folder it was listed from, POSIX separators. */
export interface FileSize {
  path: string;
  bytes: number;
}

/** What the check measures. `null` means the file or folder does not exist. */
export interface Measurements {
  asarBytes: number | null;
  rendererFiles: FileSize[] | null;
  /** The renderer's first-paint set: `index.html` and the files it names. `null` without a renderer. */
  firstPaintFiles: FileSize[] | null;
  /** Files of the main-process build output (`app/out/main`). Reported, never budgeted. */
  mainFiles: FileSize[] | null;
  /** Files under `app/out/main/vendor` (the vendored target data, ADR 0079). */
  vendorFiles: FileSize[] | null;
  /** Plain `*.json` files under `app/out/main/vendor` (not gzipped, ADR 0123). */
  plainVendorJson: string[];
  /**
   * `*.json.gz` files under `app/out/main/vendor` that do not gunzip, or whose JSON contains a
   * line feed (not compacted, ADR 0079).
   */
  looseVendorJson: string[];
  /** Licensed vendored folders under `app/out/main/vendor` that lack their `LICENSE`. */
  missingVendorLicences: string[];
  unpackedBytes: number | null;
}

export interface Summary {
  totalBytes: number;
  /** The largest files, biggest first (ties by path). */
  largest: FileSize[];
}

/** Lists every file under `dir` with its size, sorted by path. */
export function listFiles(dir: string): FileSize[] {
  const files: FileSize[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        files.push({ path: relative(dir, full).split(sep).join('/'), bytes: statSync(full).size });
      }
    }
  };
  walk(dir);
  return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** Totals `files` and picks the `top` largest. */
export function summarise(files: readonly FileSize[], top = 8): Summary {
  const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const largest = [...files]
    .sort((a, b) => b.bytes - a.bytes || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .slice(0, top);
  return { totalBytes, largest };
}

/**
 * The first-paint set of the renderer: `index.html` and every file its `src` and `href`
 * attributes name (the entry script, `modulepreload` chunks, CSS, icons) that is in `files`.
 * Lazy chunks, which only dynamic imports name, are not in it. Links with a scheme (`https:`,
 * `data:`) and fragments are skipped.
 */
export function firstPaintSet(html: string, files: readonly FileSize[]): FileSize[] {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const set = new Map<string, FileSize>();
  const index = byPath.get('index.html');
  if (index !== undefined) set.set(index.path, index);
  for (const match of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)) {
    const raw = (match[1] as string).split(/[?#]/)[0] as string;
    if (raw === '' || /^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('//')) continue;
    const file = byPath.get(raw.replace(/^(?:\.?\/)+/, ''));
    if (file !== undefined) set.set(file.path, file);
  }
  return [...set.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** Formats a byte count as `12.3 MB`, `45.6 kB` or `789 B` (binary units). */
export function formatBytes(bytes: number): string {
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  if (bytes >= KB) return `${(bytes / KB).toFixed(1)} kB`;
  return `${bytes} B`;
}

/** The Monaco TypeScript worker's file name marker (Vite names `?worker` chunks after it). */
export const TS_WORKER_MARKER = 'ts.worker';

/** The renderer files that hold the Monaco TypeScript worker. */
export function typescriptWorkerChunks(files: readonly FileSize[]): FileSize[] {
  return files.filter((file) => {
    const name = file.path.slice(file.path.lastIndexOf('/') + 1);
    return name.includes(TS_WORKER_MARKER) && name.endsWith('.js');
  });
}

/** Vendored folder names whose upstream `LICENSE` must ship beside the data. */
export const LICENSED_VENDOR_FOLDERS = ['vanilla-mcdoc'] as const;

/** The file name suffix of gzipped vendored JSON (ADR 0123). */
export const GZIPPED_JSON_SUFFIX = '.json.gz';

/** Paths of the plain `*.json` files in `files`: vendored JSON must be gzipped (ADR 0123). */
export function plainJsonFiles(files: readonly FileSize[]): string[] {
  return files.filter((file) => file.path.endsWith('.json')).map((file) => file.path);
}

/**
 * Paths of the `*.json.gz` files in `files` (relative to `vendorDir`) that do not gunzip or
 * whose contents contain a line feed.
 */
export function looseJsonFiles(vendorDir: string, files: readonly FileSize[]): string[] {
  const loose = (path: string): boolean => {
    try {
      return gunzipSync(readFileSync(join(vendorDir, ...path.split('/')))).includes(0x0a);
    } catch {
      return true;
    }
  };
  return files
    .filter((file) => file.path.endsWith(GZIPPED_JSON_SUFFIX))
    .filter((file) => loose(file.path))
    .map((file) => file.path);
}

/** Folders (relative paths) in `files` named in {@link LICENSED_VENDOR_FOLDERS} with no `LICENSE`. */
export function missingLicences(files: readonly FileSize[]): string[] {
  const paths = new Set(files.map((file) => file.path));
  const folders = new Set<string>();
  for (const file of files) {
    const slash = file.path.lastIndexOf('/');
    if (slash < 0) continue;
    const folder = file.path.slice(0, slash);
    const name = folder.slice(folder.lastIndexOf('/') + 1);
    if ((LICENSED_VENDOR_FOLDERS as readonly string[]).includes(name)) folders.add(folder);
  }
  return [...folders].filter((folder) => !paths.has(`${folder}/LICENSE`)).sort();
}

/** Returns one message per broken budget or missing input; empty when everything passes. */
export function checkBudgets(measured: Measurements, budgets: Budgets = BUDGETS): string[] {
  const violations: string[] = [];
  if (measured.asarBytes === null) {
    violations.push('app.asar not found: run `pnpm --filter @msm/app dist:dir` first.');
  } else if (measured.asarBytes > budgets.asarBytes) {
    violations.push(
      `app.asar is ${formatBytes(measured.asarBytes)}, over the ${formatBytes(budgets.asarBytes)} budget.`,
    );
  }
  if (measured.rendererFiles === null) {
    violations.push('app/out/renderer not found: run `pnpm build` first.');
  } else {
    const total = summarise(measured.rendererFiles, 0).totalBytes;
    if (measured.firstPaintFiles === null || measured.firstPaintFiles.length === 0) {
      violations.push(
        'app/out/renderer/index.html not found or names no files: the first-paint set cannot be measured.',
      );
    } else {
      const first = summarise(measured.firstPaintFiles, 0).totalBytes;
      if (first > budgets.firstPaintBytes) {
        violations.push(
          `Renderer first paint is ${formatBytes(first)}, over the ${formatBytes(budgets.firstPaintBytes)} budget.`,
        );
      }
    }
    if (total > budgets.rendererBytes) {
      violations.push(
        `Renderer output is ${formatBytes(total)}, over the ${formatBytes(budgets.rendererBytes)} budget.`,
      );
    }
    for (const file of measured.rendererFiles) {
      if (file.path.endsWith('.json') && file.bytes > budgets.rendererJsonBytes) {
        violations.push(
          `Renderer JSON ${file.path} is ${formatBytes(file.bytes)}, over the ${formatBytes(budgets.rendererJsonBytes)} per-file budget.`,
        );
      }
    }
    if (typescriptWorkerChunks(measured.rendererFiles).length === 0) {
      violations.push(
        `No separate Monaco TypeScript worker chunk (a file named *${TS_WORKER_MARKER}*.js) in app/out/renderer: the script editor's worker must stay lazy.`,
      );
    }
  }
  if (measured.mainFiles !== null && measured.vendorFiles === null) {
    violations.push(
      'app/out/main/vendor not found: the main build lost the vendored target data (ADR 0079).',
    );
  }
  for (const path of measured.plainVendorJson) {
    violations.push(
      `Vendored JSON out/main/vendor/${path} is not gzipped: bundleVendoredData must store it as ${path}.gz (ADR 0123).`,
    );
  }
  for (const path of measured.looseVendorJson) {
    violations.push(
      `Vendored JSON out/main/vendor/${path} is not compact gzipped JSON (does not gunzip, or has line breaks): bundleVendoredData must compact and gzip it (ADRs 0079, 0123).`,
    );
  }
  for (const folder of measured.missingVendorLicences) {
    violations.push(
      `Vendored folder out/main/vendor/${folder} has no LICENSE: bundleVendoredData must copy the upstream licence beside the data.`,
    );
  }
  return violations;
}

/** The unpacked electron-builder folder for the current platform, if it exists. */
function unpackedDir(appDir: string): string | null {
  const candidates = ['linux-unpacked', 'win-unpacked', 'mac/MCSuperMods.app'];
  for (const candidate of candidates) {
    const dir = join(appDir, 'dist', candidate);
    if (existsSync(dir)) return dir;
  }
  return null;
}

/** Measures the built app under `root` (the repository root). */
export function measure(root: string): Measurements {
  const appDir = join(root, 'app');
  const rendererDir = join(appDir, 'out', 'renderer');
  const mainDir = join(appDir, 'out', 'main');
  const vendorDir = join(mainDir, 'vendor');
  const unpacked = unpackedDir(appDir);
  let asarBytes: number | null = null;
  let unpackedBytes: number | null = null;
  if (unpacked !== null) {
    const asar = unpacked.endsWith('.app')
      ? join(unpacked, 'Contents', 'Resources', 'app.asar')
      : join(unpacked, 'resources', 'app.asar');
    if (existsSync(asar)) asarBytes = statSync(asar).size;
    unpackedBytes = summarise(listFiles(unpacked), 0).totalBytes;
  }
  const vendorFiles = existsSync(vendorDir) ? listFiles(vendorDir) : null;
  const rendererFiles = existsSync(rendererDir) ? listFiles(rendererDir) : null;
  const indexHtml = join(rendererDir, 'index.html');
  return {
    asarBytes,
    rendererFiles,
    firstPaintFiles:
      rendererFiles === null
        ? null
        : firstPaintSet(
            existsSync(indexHtml) ? readFileSync(indexHtml, 'utf8') : '',
            rendererFiles,
          ),
    mainFiles: existsSync(mainDir) ? listFiles(mainDir) : null,
    vendorFiles,
    plainVendorJson: vendorFiles === null ? [] : plainJsonFiles(vendorFiles),
    looseVendorJson: vendorFiles === null ? [] : looseJsonFiles(vendorDir, vendorFiles),
    missingVendorLicences: vendorFiles === null ? [] : missingLicences(vendorFiles),
    unpackedBytes,
  };
}

/** The human-readable report printed before the verdict. */
export function report(measured: Measurements, budgets: Budgets = BUDGETS): string[] {
  const lines: string[] = [];
  if (measured.rendererFiles !== null) {
    const summary = summarise(measured.rendererFiles);
    lines.push(
      `Renderer output: ${formatBytes(summary.totalBytes)} (budget ${formatBytes(budgets.rendererBytes)}), largest files:`,
    );
    for (const file of summary.largest) {
      lines.push(`  ${formatBytes(file.bytes).padStart(9)}  ${file.path}`);
    }
    if (measured.firstPaintFiles !== null) {
      lines.push(
        `Renderer first paint: ${formatBytes(summarise(measured.firstPaintFiles, 0).totalBytes)} in ${measured.firstPaintFiles.length} files (budget ${formatBytes(budgets.firstPaintBytes)}; index.html and the files it names)`,
      );
    }
    const workers = typescriptWorkerChunks(measured.rendererFiles);
    lines.push(
      workers.length === 0
        ? 'TypeScript worker chunk: missing'
        : `TypeScript worker chunk: ${workers.map((file) => `${file.path} (${formatBytes(file.bytes)})`).join(', ')}`,
    );
  }
  if (measured.mainFiles !== null) {
    const entry = measured.mainFiles.find((file) => file.path === 'index.js');
    const total = summarise(measured.mainFiles, 0).totalBytes;
    lines.push(
      `Main output: index.js ${entry === undefined ? 'missing' : formatBytes(entry.bytes)}, ${formatBytes(total)} in total (reported only), largest files:`,
    );
    for (const file of summarise(measured.mainFiles, 5).largest) {
      lines.push(`  ${formatBytes(file.bytes).padStart(9)}  ${file.path}`);
    }
  }
  if (measured.vendorFiles !== null) {
    lines.push(
      `Vendored target data: ${formatBytes(summarise(measured.vendorFiles, 0).totalBytes)} in app/out/main/vendor (compact JSON, gzipped; ADRs 0079, 0123)`,
    );
  }
  if (measured.asarBytes !== null) {
    lines.push(
      `app.asar: ${formatBytes(measured.asarBytes)} (budget ${formatBytes(budgets.asarBytes)})`,
    );
  }
  if (measured.unpackedBytes !== null) {
    lines.push(
      `Unpacked app: ${formatBytes(measured.unpackedBytes)} (reported only; mostly the Electron binary)`,
    );
  }
  return lines;
}

function main(): void {
  const args = process.argv.slice(2);
  const rootIndex = args.indexOf('--root');
  const root =
    rootIndex >= 0 && args[rootIndex + 1] !== undefined
      ? resolve(args[rootIndex + 1] as string)
      : resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const measured = measure(root);
  for (const line of report(measured)) console.log(line);
  const violations = checkBudgets(measured);
  if (violations.length > 0) {
    console.error(`check-size: ${violations.length} violation(s)`);
    for (const violation of violations) console.error(`  ${violation}`);
    process.exit(1);
  }
  console.log('check-size: within budget');
}

const invokedPath = process.argv[1];
if (invokedPath !== undefined && resolve(invokedPath) === fileURLToPath(import.meta.url)) {
  main();
}
