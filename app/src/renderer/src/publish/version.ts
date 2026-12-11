/**
 * The version number of a publish (ADR 0152 D5): the last number MCSuperMods published, the next
 * patch, minor and major numbers, Modrinth's own rule for a number, its wish for semantic
 * versions ("ideally"), and the numbers the project already has.
 *
 * @packageDocumentation
 */

import { DEFAULT_MOD_VERSION } from '@msm/exporters';
import { MODRINTH_VERSION_NUMBER } from '@msm/interop';
import type { PublishRecord } from './record';

/** The three next numbers after one. */
export interface NextNumbers {
  /** A small fix: `1.2.3` to `1.2.4` (suggested). */
  readonly patch: string;
  /** **New features**: `1.2.3` to `1.3.0`. */
  readonly minor: string;
  /** **Bigger change**: `1.2.3` to `2.0.0`. */
  readonly major: string;
}

const NUMBERS = /^(v?)(\d{1,9})(?:\.(\d{1,9}))?(?:\.(\d{1,9}))?/;

/** A semantic version, loosely: `1.2.3`, with `-beta.1` or `+build` after it allowed. */
const SEMVER_LIKE = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** The newest number MCSuperMods published to Modrinth for this mod, or `null`. */
export function lastPublishedNumber(record: PublishRecord): string | null {
  const versions = record.modrinth?.versions ?? [];
  let newest: { number: string; at: number } | null = null;
  for (const version of versions) {
    const at = Date.parse(version.publishedAt);
    if (newest === null || at >= newest.at) newest = { number: version.number, at };
  }
  return newest?.number ?? null;
}

/**
 * The next numbers after `number`: its first three whole numbers (missing ones as 0) bumped, a
 * leading `v` kept, anything after them dropped. `null` when it does not start with a number.
 */
export function nextNumbers(number: string): NextNumbers | null {
  const match = NUMBERS.exec(number.trim());
  if (match === null) return null;
  const v = match[1] ?? '';
  const major = Number(match[2]);
  const minor = Number(match[3] ?? 0);
  const patch = Number(match[4] ?? 0);
  return {
    patch: `${v}${major}.${minor}.${patch + 1}`,
    minor: `${v}${major}.${minor + 1}.0`,
    major: `${v}${major + 1}.0.0`,
  };
}

/**
 * The number the Version step starts with: the next patch after the last published one; for a
 * first publish, the mod's own version (`msm:mod`), else MCSuperMods' default.
 */
export function suggestedNumber(record: PublishRecord, modVersion: string | null): string {
  const last = lastPublishedNumber(record);
  if (last !== null) return nextNumbers(last)?.patch ?? last;
  const own = modVersion?.trim() ?? '';
  return own === '' ? DEFAULT_MOD_VERSION : own;
}

/** Whether `number` is a semantic version, as Modrinth would like it ("ideally"). */
export function isSemverLike(number: string): boolean {
  return SEMVER_LIKE.test(number.trim());
}

/**
 * The numbers the project already has: its versions as **Find my project** read them, and the
 * ones the record holds (the project may not have been read yet).
 */
export function takenNumbers(
  record: PublishRecord,
  found: { readonly versions: readonly { readonly versionNumber: string }[] } | null,
): Set<string> {
  const taken = new Set<string>();
  for (const version of record.modrinth?.versions ?? []) taken.add(version.number);
  for (const version of found?.versions ?? []) taken.add(version.versionNumber);
  return taken;
}

/** What is wrong with a number: a sentence that blocks the publish, or `null`. */
export function versionNumberProblem(number: string, taken: ReadonlySet<string>): string | null {
  const trimmed = number.trim();
  if (trimmed === '') return 'Give this version a number, such as 1.0.0.';
  if (!MODRINTH_VERSION_NUMBER.test(trimmed)) {
    return 'Modrinth takes a version number of up to 32 letters, digits, dots and dashes, with no spaces.';
  }
  if (taken.has(trimmed)) {
    return `Your project on Modrinth already has a version ${trimmed}. Choose another number.`;
  }
  return null;
}
