/**
 * How the Bedrock reader says no (ADR 0146 D5, A7). Inside `bedrock/` a failure is a thrown
 * {@link BedrockReadError}; the functions a caller uses (`readBedrockLevel`, `listBedrockChunks`,
 * `readBedrockChunk`, `countBedrockWorld`, `readMcworld`, `writeMcworld` and the rest of the
 * world-level calls) catch everything and answer a {@link BedrockResult}, so nothing throws to
 * the caller: not a reader's refusal, not a failing file call, not a broken record.
 *
 * @packageDocumentation
 */

/** Why a Bedrock world, database or `.mcworld` cannot be read. */
export type BedrockReadErrorCode =
  /** The folder or zip has no `level.dat`, so it is not a Bedrock world. */
  | 'no-level-dat'
  /** `level.dat` is there but is not a header and one little-endian compound. */
  | 'bad-level-dat'
  /** `db/CURRENT` is missing: not a LevelDB folder. */
  | 'no-current'
  /** `db/CURRENT` names a manifest that is missing or not a manifest name. */
  | 'no-manifest'
  /** The manifest holds something this reader does not know. */
  | 'bad-manifest'
  /** The database orders its keys with something other than LevelDB's bytewise comparator. */
  | 'comparator'
  /** The manifest lists a table the folder does not hold. */
  | 'missing-table'
  /** A table's footer or index cannot be read. */
  | 'bad-table'
  /** A block of a table is cut short or broken. */
  | 'bad-block'
  /** A block's stored checksum does not match its bytes. */
  | 'checksum'
  /** A block is compressed with something Bedrock does not write (Snappy is named). */
  | 'compression'
  /** A sub-chunk stores network runtime ids instead of a palette of names. */
  | 'runtime-ids'
  /** A sub-chunk has a layout version this reader does not know (the old numeric one too). */
  | 'sub-chunk-version'
  /** A chunk record (a sub-chunk, a biome record) is cut short or points outside its palette. */
  | 'bad-chunk'
  /** Little-endian NBT that is cut short, too deep or holds an unknown tag. */
  | 'bad-nbt'
  /** Something is over a stated limit: a block, a log, an entry count, a total size. */
  | 'too-large'
  /** A `.mcworld` that is not a readable zip (no directory, encrypted, an unknown method). */
  | 'bad-zip'
  /** A zip entry's path would leave the folder it is unpacked into. */
  | 'unsafe-path'
  /** An injected file call failed (the file is missing, locked or unreadable). */
  | 'read-failed'
  /** The caller's signal stopped the work. */
  | 'cancelled';

/** A refusal of the Bedrock reader; `message` is a plain sentence. */
export class BedrockReadError extends Error {
  readonly code: BedrockReadErrorCode;
  constructor(code: BedrockReadErrorCode, message: string) {
    super(message);
    this.name = 'BedrockReadError';
    this.code = code;
  }
}

/** What a world-level call answers: the value, or why there is none. It never throws. */
export type BedrockResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: BedrockReadError };

/** A {@link BedrockReadError} for anything thrown: a reader's own refusal is kept as it is. */
export function toBedrockReadError(
  thrown: unknown,
  fallback: BedrockReadErrorCode = 'read-failed',
): BedrockReadError {
  if (thrown instanceof BedrockReadError) return thrown;
  // A typed array or a view read past its end: the bytes are not what the format says.
  if (thrown instanceof RangeError) {
    return new BedrockReadError('bad-chunk', 'A record of this world is cut short.');
  }
  const detail = thrown instanceof Error ? thrown.message : String(thrown);
  return new BedrockReadError(fallback, `A file of this world could not be read: ${detail}`);
}

/** Runs `work` and answers a {@link BedrockResult}: the one place errors stop being thrown. */
export async function bedrockAttempt<T>(
  work: () => Promise<T> | T,
  fallback: BedrockReadErrorCode = 'read-failed',
): Promise<BedrockResult<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (thrown) {
    return { ok: false, error: toBedrockReadError(thrown, fallback) };
  }
}

/** What stops a long read: an `AbortSignal`, or anything with its `aborted` flag. */
export interface BedrockStopSignal {
  readonly aborted: boolean;
}

/** Throws `cancelled` when the caller's signal has fired. */
export function checkStop(signal: BedrockStopSignal | undefined): void {
  if (signal?.aborted === true) {
    throw new BedrockReadError('cancelled', 'Reading this world was stopped.');
  }
}
