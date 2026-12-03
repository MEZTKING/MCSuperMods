/**
 * `msm-plugin pack`: the `.msmplugin` the app installs (ADR 0137 D8, D9) and its `.sha256`. The
 * package is a zip of the plugin folder with `msm-plugin.json` at its root, written so that
 * main's reader (`app/src/main/platform/plugin-packages.ts`, B843) accepts it: the check passes
 * first, then every path is one main allows, no two paths differ only in case, and the package
 * keeps main's limits (2,000 files, 20 MB packed, 60 MB unpacked). Hidden files and earlier
 * packages in the folder are left out.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type CheckReport, checkPlugin, listFiles } from './check.ts';
import {
  isSafePackagePath,
  MANIFEST_FILE,
  PACKAGE_EXTENSION,
  PLUGIN_FILE_LIMITS,
} from './rules.ts';
import { writeZip, type ZipEntry } from './zip.ts';

/** A package that could not be made; `report` holds the check's problems when it failed. */
export class PackError extends Error {
  /** The check's report, when the check refused the plugin. */
  readonly report: CheckReport | null;

  /**
   * @param message - Why, in a sentence.
   * @param report - The check's report.
   */
  constructor(message: string, report: CheckReport | null = null) {
    super(message);
    this.name = 'PackError';
    this.report = report;
  }
}

/** What to pack and where. */
export interface PackOptions {
  /** The plugin folder (a built `dist/`). */
  folder: string;
  /** The folder the package is written to. */
  out: string;
  /** The plugin's sources, for the check's API scan. */
  sources?: string;
}

/** A package written. */
export interface PackResult {
  /** The package's path. */
  file: string;
  /** The path of its `.sha256`. */
  sha256File: string;
  /** The SHA-256 of the package, 64 lower-case hex characters. */
  sha256: string;
  /** Its size, packed. */
  packedBytes: number;
  /** Every file's size together. */
  unpackedBytes: number;
  /** The paths inside it, in order. */
  files: string[];
  /** The check's report (no errors; warnings may stand). */
  report: CheckReport;
}

/** The SHA-256 of some bytes, as hex. */
export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** The package's file name for a plugin: `<id>-<version>.msmplugin`. */
export function packageFileName(id: string, version: string): string {
  return `${id}-${version}.${PACKAGE_EXTENSION}`;
}

/** The entries of a package for a plugin folder, manifest first; throws a {@link PackError} past a limit. */
export function packageEntries(folder: string): ZipEntry[] {
  const paths = listFiles(
    folder,
    (path) =>
      !path.endsWith(`.${PACKAGE_EXTENSION}`) && !path.endsWith(`.${PACKAGE_EXTENSION}.sha256`),
  );
  if (!paths.includes(MANIFEST_FILE)) {
    throw new PackError(`There is no ${MANIFEST_FILE} at the top of ${folder}.`);
  }
  const ordered = [MANIFEST_FILE, ...paths.filter((path) => path !== MANIFEST_FILE)];
  // Folders count towards main's limit as it reads them from the paths.
  const folders = new Set<string>();
  const seen = new Map<string, string>();
  for (const path of ordered) {
    if (!isSafePackagePath(path)) {
      throw new PackError(
        `${path} is a path the app refuses in a package (a name Windows cannot hold, or too long).`,
      );
    }
    const segments = path.split('/');
    for (let depth = 1; depth < segments.length; depth += 1) {
      const folderKey = segments.slice(0, depth).join('/').toLowerCase();
      const file = seen.get(folderKey);
      if (file !== undefined) {
        throw new PackError(`${file} is a file and a folder of ${path}; Windows would hold one.`);
      }
      folders.add(folderKey);
    }
    const key = path.toLowerCase();
    const before = seen.get(key);
    if (before !== undefined || folders.has(key)) {
      throw new PackError(
        `${path} and ${before ?? 'a folder'} differ only in case; Windows would hold one.`,
      );
    }
    seen.set(key, path);
  }
  if (ordered.length > PLUGIN_FILE_LIMITS.packageFiles) {
    throw new PackError(
      `The plugin holds ${ordered.length} files; a package holds at most ${PLUGIN_FILE_LIMITS.packageFiles}.`,
    );
  }
  const entries = ordered.map((path) => ({
    path,
    bytes: new Uint8Array(readFileSync(join(folder, path))),
  }));
  const unpacked = entries.reduce((sum, entry) => sum + entry.bytes.byteLength, 0);
  if (unpacked > PLUGIN_FILE_LIMITS.unpackedBytes) {
    throw new PackError(
      `The plugin's files come to ${unpacked} bytes; a package unpacks to at most ${PLUGIN_FILE_LIMITS.unpackedBytes}.`,
    );
  }
  return entries;
}

/**
 * Checks a plugin folder and writes its package and the package's `.sha256` (the hash, two
 * spaces and the file name, as `sha256sum` writes it).
 *
 * @throws {@link PackError} when the check finds an error or the package would break a limit.
 */
export function packPlugin(options: PackOptions): PackResult {
  const report = checkPlugin({
    folder: options.folder,
    ...(options.sources === undefined ? {} : { sources: options.sources }),
  });
  if (!report.ok || report.plugin === null) {
    throw new PackError(
      `The check found ${report.counts.error} error(s); the plugin is not packed.`,
      report,
    );
  }
  const entries = packageEntries(options.folder);
  const bytes = writeZip(entries);
  if (bytes.byteLength > PLUGIN_FILE_LIMITS.packageBytes) {
    throw new PackError(
      `The package is ${bytes.byteLength} bytes; the most is ${PLUGIN_FILE_LIMITS.packageBytes}.`,
      report,
    );
  }
  const name = packageFileName(report.plugin.id, report.plugin.version);
  mkdirSync(options.out, { recursive: true });
  const file = join(options.out, name);
  const sha256File = `${file}.sha256`;
  const sha256 = sha256Hex(bytes);
  writeFileSync(file, bytes);
  writeFileSync(sha256File, `${sha256}  ${name}\n`);
  return {
    file,
    sha256File,
    sha256,
    packedBytes: bytes.byteLength,
    unpackedBytes: entries.reduce((sum, entry) => sum + entry.bytes.byteLength, 0),
    files: entries.map((entry) => entry.path),
    report,
  };
}
