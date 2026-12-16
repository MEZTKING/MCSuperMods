import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/**
 * A vendored file as emitted: `.json` compacted (ADR 0079 D1) and gzipped at level 9 under the
 * name `<file>.gz` (ADR 0123), anything else as is under its own name. The gzip header carries
 * no modification time, so rebuilding the same source on one platform gives the same bytes.
 */
export function vendoredAsset(path: string, file: string): { file: string; source: Uint8Array } {
  const bytes = readFileSync(path);
  if (!path.endsWith('.json')) return { file, source: bytes };
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Vendored file ${path} is not valid JSON: ${message}`);
  }
  const compact = new TextEncoder().encode(JSON.stringify(parsed));
  return { file: `${file}.gz`, source: new Uint8Array(gzipSync(compact, { level: 9 })) };
}

/** Emitted bytes by source path, so a build compresses each source once. */
const emittedBytes = new Map<string, Uint8Array>();

/** `vendoredAsset(path, file).source`, computed once a build. */
function bytesOf(path: string, file: string): Uint8Array {
  let bytes = emittedBytes.get(path);
  if (bytes === undefined) {
    bytes = vendoredAsset(path, file).source;
    emittedBytes.set(path, bytes);
  }
  return bytes;
}

/** Whether two emitted files have the same bytes. */
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * The target folder under whose name the vendored file `file` of target folder `folder` is
 * emitted (ADR 0158 A3: one file written once by content). Every target folder in `targetsDir`
 * with a `vendor/<file>` whose emitted bytes equal this one's shares one emitted file, named by
 * the first of those folders in sorted order, so the choice does not depend on the order the
 * build reads the targets in. A file no other target has with the same bytes keeps its own
 * folder: when two targets' copies differ (a later re-pin of one), the build writes both.
 */
export function sharedVendoredFolder(targetsDir: string, folder: string, file: string): string {
  const own = bytesOf(join(targetsDir, folder, 'vendor', ...file.split('/')), file);
  const folders = readdirSync(targetsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== folder)
    .map((entry) => entry.name)
    .sort();
  for (const other of folders) {
    if (other > folder) break;
    const path = join(targetsDir, other, 'vendor', ...file.split('/'));
    if (existsSync(path) && sameBytes(bytesOf(path, file), own)) return other;
  }
  return folder;
}
