/**
 * B1139 spike, throwaway: WQ14. Packs a Bedrock world folder as a `.mcworld` and reads it back
 * without unpacking it to disk.
 *
 *   node mcworld.ts <bedrock world folder> <out folder> [out.json]
 *
 * A `.mcworld` is a zip whose root holds the world's own files (`level.dat`, `levelname.txt`,
 * `db/...`), with no folder around them. The spike writes it three ways to compare sizes.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hex, readLevelDat, summariseLevel } from './bedrock.ts';
import { fflate } from './deps.ts';
import { openFolder, openMcworld } from './open.ts';

const [worldDir, outDir, out] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });

function gather(dir: string, prefix = ''): Record<string, Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) Object.assign(files, gather(path, `${prefix}${name}/`));
    else files[`${prefix}${name}`] = new Uint8Array(readFileSync(path));
  }
  return files;
}

const files = gather(worldDir);
// Bedrock keeps the world's name in `levelname.txt` too; Chunker does not write the file.
const level = readLevelDat(files['level.dat']);
const name = String(summariseLevel(level).name);
const hadLevelName = files['levelname.txt'] !== undefined;
if (!hadLevelName) files['levelname.txt'] = new TextEncoder().encode(name);

const digest = (world: ReturnType<typeof openFolder>): { keys: number; sha1: string } => {
  const hash = createHash('sha1');
  let keys = 0;
  for (const [key, value] of world.db.entries()) {
    hash.update(hex(key));
    hash.update(value);
    keys += 1;
  }
  return { keys, sha1: hash.digest('hex') };
};
const truth = digest(openFolder(worldDir));

const folderBytes = Object.values(files).reduce((sum, bytes) => sum + bytes.length, 0);
const variants: Record<string, unknown> = {};
const fixedDate = new Date('2026-01-01T00:00:00Z');
const write = (label: string, zip: Record<string, unknown>): void => {
  const started = performance.now();
  const bytes: Uint8Array = fflate.zipSync(zip);
  const packMs = Math.round(performance.now() - started);
  const path = join(outDir, `spike-${label}.mcworld`);
  writeFileSync(path, bytes);
  const readStarted = performance.now();
  const back = openMcworld(new Uint8Array(readFileSync(path)));
  const read = digest(back);
  variants[label] = {
    file: `spike-${label}.mcworld`,
    bytes: bytes.length,
    packMilliseconds: packMs,
    entries: back.files,
    readBackKeys: read.keys,
    readBackSame: read.keys === truth.keys && read.sha1 === truth.sha1,
    readMilliseconds: Math.round(performance.now() - readStarted),
    levelName: back.levelName,
  };
};
// 1. Everything deflated at level 6.
write('deflate', Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, [bytes, { level: 6, mtime: fixedDate }]])));
// 2. Everything stored: the tables are zlib inside already.
write('stored', Object.fromEntries(Object.entries(files).map(([path, bytes]) => [path, [bytes, { level: 0, mtime: fixedDate }]])));
// 3. The world inside one folder, as some tools pack it: the reader finds `level.dat` one level down.
write('nested', Object.fromEntries(Object.entries(files).map(([path, bytes]) => [`world/${path}`, [bytes, { level: 6, mtime: fixedDate }]])));

const result = {
  world: worldDir.split('/').pop(),
  levelName: name,
  chunkerWroteLevelNameTxt: hadLevelName,
  folderFiles: Object.keys(files),
  folderBytes,
  dbKeys: truth.keys,
  variants,
};
if (out) writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 1));
