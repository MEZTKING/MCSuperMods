/** Test only: small helpers shared by the Bedrock reader's tests. */

import { BedrockReadError, type BedrockResult } from '../../src/bedrock/errors';
import { memoryBedrockFiles } from '../../src/bedrock/level';
import {
  type BedrockFiles,
  fflateBedrockInflate,
  LevelDb,
  type LevelDbOptions,
} from '../../src/bedrock/leveldb';

export const OPTIONS: LevelDbOptions = { inflate: fflateBedrockInflate };

/** Opens the database of a world held in memory (its files under `db/`). */
export function openDb(
  files: ReadonlyMap<string, Uint8Array>,
  options: Partial<LevelDbOptions> = {},
): Promise<LevelDb> {
  return LevelDb.open(memoryBedrockFiles(files, 'db/'), { ...OPTIONS, ...options });
}

/** Opens a database from its folder's files by name. */
export function openFolder(
  files: ReadonlyMap<string, Uint8Array>,
  options: Partial<LevelDbOptions> = {},
): Promise<LevelDb> {
  return LevelDb.open(memoryBedrockFiles(files), { ...OPTIONS, ...options });
}

export async function collect(db: LevelDb): Promise<{ key: Uint8Array; value: Uint8Array }[]> {
  const out: { key: Uint8Array; value: Uint8Array }[] = [];
  for await (const [key, value] of db.entries()) out.push({ key, value });
  return out;
}

/** The value of a result that must be one. */
export function value<T>(result: BedrockResult<T>): T {
  if (!result.ok)
    throw new Error(`expected a value, got ${result.error.code}: ${result.error.message}`);
  return result.value;
}

/** The error code of a result that must be a refusal. */
export function refusal<T>(result: BedrockResult<T>): string {
  if (result.ok) throw new Error('expected a refusal, got a value');
  return result.error.code;
}

/** The code a promise is rejected with; fails when it is not a reader's own refusal. */
export async function rejection(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (thrown) {
    if (thrown instanceof BedrockReadError) return thrown.code;
    throw thrown;
  }
  throw new Error('expected a refusal, got a value');
}

/** A {@link BedrockFiles} that notes every call made of it. */
export function watched(files: BedrockFiles): {
  files: BedrockFiles;
  reads: string[];
  ranges: { name: string; from: number; length: number }[];
} {
  const reads: string[] = [];
  const ranges: { name: string; from: number; length: number }[] = [];
  return {
    reads,
    ranges,
    files: {
      list: () => files.list(),
      read: (name) => {
        reads.push(name);
        return files.read(name);
      },
      readRange: (name, from, length) => {
        ranges.push({ name, from, length });
        return files.readRange(name, from, length);
      },
    },
  };
}

/** A small seeded generator, so a random test is the same on every run. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
