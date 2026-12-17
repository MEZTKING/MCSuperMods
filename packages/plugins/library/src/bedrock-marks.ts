/**
 * **Works on Bedrock** (ADR 0160 D2 as found, B1435): which of the library's starters and examples
 * Bedrock takes with nothing left out, by target id, as `tools/check-bedrock-addon --library
 * --write-marks` measured them with the real exporter (the library may not import the exporter,
 * so the marks are data, and the tool's floor test fails when they drift).
 *
 * Imported as `@msm/plugin-library/bedrock-marks`, never from the package's index: the index is
 * in the window's first paint and the marks are read on use only (BPQ13).
 *
 * @packageDocumentation
 */

import marks from './bedrock-marks.json' with { type: 'json' };

/**
 * The marks of one target. Keys are `starter:<id>` or `example:<id>`, sorted. Together the two
 * lists are the entries Bedrock takes with nothing left out (**Works on Bedrock**); none is in
 * both.
 */
export interface TargetBedrockMarks {
  /**
   * Entries with nothing left out and no change beyond a name: an entry whose only change is a
   * name keeps to Bedrock's rule in a Bedrock project and goes whole.
   */
  readonly works: readonly string[];
  /** Entries with nothing left out and changes beyond a name (**Goes with changes**). */
  readonly withChanges: readonly string[];
}

/** The marks by target id. */
export type BedrockMarks = Readonly<Record<string, TargetBedrockMarks>>;

/** How one library entry fares on Bedrock, by its marks. */
export type BedrockEntryMark =
  /** Nothing left out and no change beyond a name. */
  | 'works'
  /** Nothing left out, with changes beyond a name. */
  | 'changes'
  /** Not marked: some or all of it left out, or not measured on this target. */
  | 'none';

/** The marks as the tool last wrote them. */
export const bedrockMarks: BedrockMarks = marks as BedrockMarks;

/** The key of a starter (Creator flows are starters) in the marks. */
export const starterMarkKey = (id: string): string => `starter:${id}`;

/** The key of an example in the marks. */
export const exampleMarkKey = (id: string): string => `example:${id}`;

/** How an entry fares on a target, by its key; `none` for a target with no marks. */
export function bedrockMarkOf(
  key: string,
  targetId: string,
  from: BedrockMarks = bedrockMarks,
): BedrockEntryMark {
  const target = from[targetId];
  if (target === undefined) return 'none';
  if (target.withChanges.includes(key)) return 'changes';
  if (target.works.includes(key)) return 'works';
  return 'none';
}

/** How many entries work on Bedrock on a target (the floor's nothing-left-out count). */
export function nothingLeftOutCount(targetId: string, from: BedrockMarks = bedrockMarks): number {
  const target = from[targetId];
  return target === undefined ? 0 : target.works.length + target.withChanges.length;
}

/** Whether an entry works on Bedrock on a target (nothing left out, with or without changes). */
export function worksOnBedrock(
  key: string,
  targetId: string,
  from: BedrockMarks = bedrockMarks,
): boolean {
  const mark = bedrockMarkOf(key, targetId, from);
  return mark === 'works' || mark === 'changes';
}
