/**
 * The library's counts on an older target (ADR 0158 D2, D6 and E2; B1394). `library.test.ts` makes
 * every starter, example, wizard alternative, template and flow the library offers on each
 * built-in target and, on an older one (`support: 'older'`), checks what each gives there against
 * `fixtures/<target id>/library-outcomes.json`: nothing (it lowers, validates and exports with
 * zero problems, as on the current targets) or its reasons. This file pins the counts of that
 * file against `fixtures/<target id>/library-counts.json`, so a change in what the library offers or what an older target takes shows as a count.
 *
 * Every reason is said to the user in words (a folder the version lacks, a part that cannot come
 * or is left out) or names the brief that waits on it. Since B1396 a starter or example made on
 * the older target is made as on the default target and moved down through the chain before it
 * opens (ADR 0158 A6, as New project does): the move's own "cannot come" lines count with the
 * rest, so 29 cases that the folders refused (`not in this version`) also say `cannot come`.
 */
import { readFileSync } from 'node:fs';
import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';

/** Whether a starter or example is offered on `target` (`supports`, ADR 0036 D4). */
const offered = (
  entry: { supports?: (target: never) => boolean },
  target: (typeof builtInTargets)[number]['target'],
): boolean => entry.supports?.(target as never) ?? true;

/** Each reason a case may give on an older target, and who answers for it. */
const REASONS: readonly string[] = [
  // Said in words to the user (ADR 0158 D6, A5).
  'refused in words: not in this version',
  'refused in words: cannot come',
  'a part left out in words',
  // Waiting on a brief, named.
  'needs Fabric (B1382)',
  "waits for a trader's vanilla trade sets left out in words (B1377b)",
  "waits for the games' data forms measured on this version",
  "waits for an asset's metadata converted (B1377b)",
  'waits for a block state provider inside an enchantment converted (B1377b)',
  'waits for a command naming a newer component converted (B1377b)',
];

const older = builtInTargets.filter((bundle) => bundle.target.support === 'older');

describe('the library on an older target', () => {
  it('has an older built-in target, each with its counts pinned', () => {
    expect(older.length).toBeGreaterThan(0);
  });

  describe.each(older.map((bundle) => [bundle.target.id, bundle] as const))('%s', (id, bundle) => {
    const outcomes = JSON.parse(
      readFileSync(new URL(`./fixtures/${id}/library-outcomes.json`, import.meta.url), 'utf8'),
    ) as Record<string, string[]>;
    // The counts pinned for this target (B1394, re-pinned after the move down by B1396,
    // 2026-12-16), beside its outcomes (target ids
    // are written in the fixtures, never in a test file).
    const pinned = JSON.parse(
      readFileSync(new URL(`./fixtures/${id}/library-counts.json`, import.meta.url), 'utf8'),
    ) as unknown;
    const cases = Object.entries(outcomes);
    const named = (word: string) => cases.filter(([name]) => name.includes(` > ${word} `));

    it('gives every case only reasons said in words or waiting on a named brief', () => {
      for (const [name, reasons] of cases) {
        for (const reason of reasons) expect(REASONS, name).toContain(reason);
      }
    });

    it('has a case for every starter and example it offers, and none for one it does not', () => {
      const starters = libraryStarters.filter((starter) => offered(starter, bundle.target));
      const examples = libraryExamples.filter((example) => offered(example, bundle.target));
      const caseOf = (word: string, entryId: string): string =>
        `library content (${id}) > ${word} ${entryId} loads, validates and exports with zero problems`;
      expect(
        named('starter')
          .map(([name]) => name)
          .sort(),
      ).toEqual(starters.map((starter) => caseOf('starter', starter.id)).sort());
      expect(
        named('example')
          .map(([name]) => name)
          .sort(),
      ).toEqual(examples.map((example) => caseOf('example', example.id)).sort());
    });

    it('pins the counts: passing, and each reason', () => {
      const reasons: Record<string, number> = {};
      for (const [, found] of cases) {
        for (const reason of found) reasons[reason] = (reasons[reason] ?? 0) + 1;
      }
      const passing = (list: [string, string[]][]) =>
        list.filter(([, found]) => found.length === 0).length;
      expect({
        cases: cases.length,
        passing: passing(cases),
        starters: { offered: named('starter').length, passing: passing(named('starter')) },
        examples: { offered: named('example').length, passing: passing(named('example')) },
        reasons,
      }).toEqual(pinned);
    });
  });
});
