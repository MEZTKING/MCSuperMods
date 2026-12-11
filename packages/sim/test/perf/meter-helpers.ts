/**
 * Helpers for the meter's tests (B1290): a target with the folders, blocks and mobs a measuring
 * run reads, and MSM's own made-up mods as lowered files (the block and mob test projects beside
 * the functions).
 */
import type { PerfRunTarget, SimFiles } from '../../src/index.js';
import { FAKE_TARGET, testFiles } from '../blocks/helpers.js';
import { mobFiles } from '../entities/helpers.js';
import { files } from './made-up.js';

/** A target with the game's limits as a target gives them, other limits, or none (`null`). */
export function runTarget(
  defaults: Readonly<Record<string, number>> | null = {
    max_block_modifications: 32_768,
    max_command_sequence_length: 65_536,
  },
): PerfRunTarget {
  return {
    ...(FAKE_TARGET as object),
    folders: {
      ...(FAKE_TARGET.folders as object),
      data: { tags: 'tags', function: 'function', predicate: 'predicate' },
    },
    ...(defaults === null ? {} : { gameRules: { defaults } }),
  } as unknown as PerfRunTarget;
}

/** The block and mob test projects with these functions and tags (`made-up.ts`'s `files`). */
export function modFiles(entries: Readonly<Record<string, string | object>>): SimFiles {
  const out = new Map<string, string | Uint8Array>([...testFiles(), ...mobFiles()]);
  for (const [path, text] of files(entries)) out.set(path, text);
  return out;
}
