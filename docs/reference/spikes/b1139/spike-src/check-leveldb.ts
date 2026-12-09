/**
 * B1139 spike, throwaway: compares the TypeScript LevelDB reader with the Java library's own view
 * of a database that has several tables on several levels and writes still in its log
 * (`DbExercise.java` makes it and the truth file).
 *
 *   node check-leveldb.ts <db folder> <truth file>
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { hex } from './bedrock.ts';
import { LevelDb } from './leveldb.ts';
import { folderFiles, inflate } from './open.ts';

const [dbDir, truthFile] = process.argv.slice(2);
const truth = new Map<string, string>();
const deleted: string[] = [];
for (const line of readFileSync(truthFile, 'utf8').split('\n')) {
  if (line === '') continue;
  const [a, b] = line.split(' ');
  if (a === 'deleted') deleted.push(b);
  else truth.set(a, b);
}
const sha1 = (bytes: Uint8Array): string => createHash('sha1').update(bytes).digest('hex');
const fromHex = (text: string): Uint8Array => Uint8Array.from(Buffer.from(text, 'hex'));

const timed = (verifyChecksums: boolean, cacheBlocks = 0): Record<string, unknown> => {
  const started = performance.now();
  const db = LevelDb.open(folderFiles(dbDir), { inflate, verifyChecksums, cacheBlocks });
  let scanned = 0;
  let scanRight = 0;
  let inOrder = true;
  let previous = '';
  const seen = new Set<string>();
  for (const [key, value] of db.entries()) {
    const id = hex(key);
    scanned += 1;
    if (truth.get(id) === sha1(value)) scanRight += 1;
    if (previous !== '' && Buffer.compare(Buffer.from(previous, 'hex'), Buffer.from(id, 'hex')) >= 0) inOrder = false;
    previous = id;
    seen.add(id);
  }
  const scanMs = performance.now() - started;
  const getStarted = performance.now();
  let getRight = 0;
  for (const [id, hash] of truth) {
    const value = db.get(fromHex(id));
    if (value !== undefined && sha1(value) === hash) getRight += 1;
  }
  let deletedAbsent = 0;
  for (const id of deleted) if (db.get(fromHex(id)) === undefined) deletedAbsent += 1;
  return {
    verifyChecksums,
    cacheBlocks,
    truthKeys: truth.size,
    scanned,
    scanRight,
    scanMissing: [...truth.keys()].filter((id) => !seen.has(id)).length,
    inOrder,
    getRight,
    deletedKeysChecked: deleted.length,
    deletedAbsent,
    scanMilliseconds: Math.round(scanMs),
    getMilliseconds: Math.round(performance.now() - getStarted),
    stats: db.stats,
  };
};
console.log(JSON.stringify({ db: dbDir.split('/').slice(-2).join('/'), plain: timed(false), checked: timed(true), cached: timed(false, 16) }, null, 1));
