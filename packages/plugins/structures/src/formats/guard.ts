/**
 * The promise of every reader and writer in this folder: it never throws. Whatever goes wrong
 * inside becomes one error problem with a `structures.format-*` code.
 */
import type { Problem } from '@msm/plugin-api';
import { BAD_BLOCKS, FormatError, problem, TOO_LARGE, UNREADABLE } from './blocks';
import { UnpackError } from './compress';
import { NbtBytesError } from './nbt-bytes';

function failure(error: unknown, writing: boolean): Problem {
  if (error instanceof FormatError) return problem('error', error.code, error.message);
  if (error instanceof UnpackError) return problem('error', UNREADABLE, error.message);
  if (error instanceof NbtBytesError) {
    return writing
      ? problem('error', BAD_BLOCKS, `A block entity or entity is not valid NBT: ${error.message}`)
      : problem('error', UNREADABLE, `The file is not valid NBT: ${error.message}`);
  }
  // An array the machine has no room for.
  if (error instanceof RangeError) {
    return problem('error', TOO_LARGE, 'The building is too large to hold in memory.');
  }
  const message = error instanceof Error ? error.message : String(error);
  return problem('error', writing ? BAD_BLOCKS : UNREADABLE, message);
}

/** Runs a reader's body; a failure becomes the result's one error problem. */
export function reading<T extends { problems: Problem[] }>(
  body: () => T,
): T | { problems: Problem[] } {
  try {
    return body();
  } catch (error) {
    return { problems: [failure(error, false)] };
  }
}

/** Runs a writer's body; a failure becomes the result's one error problem. */
export function writing<T extends { problems: Problem[] }>(
  body: () => T,
): T | { problems: Problem[] } {
  try {
    return body();
  } catch (error) {
    return { problems: [failure(error, true)] };
  }
}
