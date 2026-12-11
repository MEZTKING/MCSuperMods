/**
 * Licences in words and the licence warning (ADR 0151 D13, B1253): each family's sentence, a line
 * of its own for each open licence D13 names, the warning `import.licence-share` one per source
 * (never an error; none for an open licence or the public domain), its plain words in the lazy
 * chunk, the credit kept through a rename and a Move to another version, and Remove this credit
 * as one change of the settings that leaves the other sources.
 */

import { CommandStack, commands, createEmptyProject, type Json, type Project } from '@msm/core';
import { licenceFamily } from '@msm/interop';
import { describe, expect, it, vi } from 'vitest';
import { REMOVE_CREDIT_LABEL, removeCredit } from '../../src/renderer/src/bring-in/credit';
import {
  LICENCE_FAMILIES,
  LICENCE_FAMILY_WORDS,
  LICENCE_SHARE_ASKS,
  LICENCE_SHARE_CODE,
  licenceAsksOnShare,
  licenceShareLines,
  licenceShareProblems,
  licenceShareSentence,
  licenceWords,
  sourceRecordsIn,
  sourceSettingWithout,
} from '../../src/renderer/src/bring-in/licences';
import {
  SOURCE_SETTING,
  type SourceRecord,
  sourceRecordJson,
} from '../../src/renderer/src/bring-in/source-record';
import {
  importPlainProblemsLoaded,
  plainProblem,
} from '../../src/renderer/src/session/plain-problems';

/** A made-up record: MSM's own names and links, nobody's real pack. */
function record(id: string | undefined, overrides: Partial<SourceRecord> = {}): SourceRecord {
  return {
    name: 'Made-up Pack',
    authors: ['Test Author'],
    licence: id === undefined ? {} : { id },
    sha512: 'ab'.repeat(64),
    fileName: 'made-up-pack.zip',
    kind: 'datapack',
    broughtIn: '2026-12-11T12:00:00.000Z',
    ...overrides,
  };
}

const settingsOf = (...records: SourceRecord[]): Record<string, Json> => ({
  [SOURCE_SETTING]:
    records.length === 1
      ? sourceRecordJson(records[0] as SourceRecord)
      : records.map((each) => sourceRecordJson(each)),
});

/** One id of each family. */
const ID_OF: Record<(typeof LICENCE_FAMILIES)[number], string | undefined> = {
  'public-domain': 'CC0-1.0',
  open: 'MIT',
  credit: 'CC-BY-4.0',
  'open-same-licence': 'GPL-3.0-only',
  'non-commercial': 'CC-BY-NC-4.0',
  'no-derivatives': 'CC-BY-ND-4.0',
  'all-rights-reserved': 'LicenseRef-All-Rights-Reserved',
  'own-terms': 'LicenseRef-Custom',
  none: undefined,
};

describe('licences in words', () => {
  it('has a sentence for every family, naming the author where it asks for them', () => {
    expect(Object.keys(LICENCE_FAMILY_WORDS).sort()).toEqual([...LICENCE_FAMILIES].sort());
    for (const family of LICENCE_FAMILIES) {
      const id = ID_OF[family];
      expect(licenceFamily(id), String(id)).toBe(family);
      const words = licenceWords(id, { author: 'Ann Example' });
      expect(words.family).toBe(family);
      expect(words.sentence.trim(), family).not.toBe('');
      expect(words.sentence).not.toMatch(/LicenseRef|undefined/);
    }
    for (const family of [
      'credit',
      'non-commercial',
      'no-derivatives',
      'all-rights-reserved',
      'none',
    ] as const) {
      expect(LICENCE_FAMILY_WORDS[family]('Ann Example'), family).toContain('Ann Example');
    }
  });

  it('says all rights reserved and no licence as D13 words them', () => {
    expect(licenceWords('LicenseRef-All-Rights-Reserved', { author: 'Ann' })).toEqual({
      family: 'all-rights-reserved',
      name: 'All rights reserved',
      sentence:
        'You may change it for your own game. Ask Ann before you share what you made from it.',
    });
    expect(licenceWords(null)).toEqual({
      family: 'none',
      name: 'No licence found',
      sentence:
        'You may change it for your own game. Ask its author before you share what you made from it.',
    });
    expect(licenceWords('LicenseRef-Custom').name).toBe('The author’s own terms');
  });

  it('gives each open licence D13 names a line of its own', () => {
    const ids = [
      'MIT',
      'Apache-2.0',
      'GPL-3.0-only',
      'LGPL-2.1-only',
      'AGPL-3.0-only',
      'MPL-2.0',
      'CC0-1.0',
      'CC-BY-4.0',
      'CC-BY-SA-4.0',
      'CC-BY-NC-4.0',
      'CC-BY-ND-4.0',
      'Unlicense',
    ];
    const sentences = ids.map((id) => licenceWords(id, { author: 'Ann' }).sentence);
    expect(new Set(sentences).size).toBe(ids.length);
    expect(licenceWords('MIT').sentence).toBe(
      'You may change and share it, keeping its licence notice.',
    );
    expect(licenceWords('GPL-3.0-or-later').sentence).toContain('under the GPL too');
    expect(licenceWords('LGPL-2.1-only').sentence).toContain('under the LGPL too');
    expect(licenceWords('CC-BY-NC-SA-4.0', { author: 'Ann' }).sentence).toBe(
      'You may change and share it, naming Ann, not for money and under the same licence.',
    );
    // An expression takes its family's sentence.
    expect(licenceWords('MIT OR Apache-2.0').sentence).toBe(LICENCE_FAMILY_WORDS.open('x'));
  });
});

describe('the licence warning on export and share', () => {
  it('asks something of the user for every family but open and the public domain', () => {
    expect(LICENCE_FAMILIES.filter((family) => !licenceAsksOnShare(family))).toEqual([
      'public-domain',
      'open',
    ]);
    expect(Object.keys(LICENCE_SHARE_ASKS).sort()).toEqual(
      LICENCE_FAMILIES.filter(licenceAsksOnShare).sort(),
    );
  });

  it('names the source, the author and the licence and what it asks', () => {
    expect(licenceShareSentence(record('LicenseRef-All-Rights-Reserved'))).toBe(
      'This mod holds files from Made-up Pack by Test Author (All rights reserved). Ask Test Author before you share what you made from it.',
    );
    expect(licenceShareSentence(record(undefined, { authors: [] }))).toBe(
      'This mod holds files from Made-up Pack (No licence found). No licence was found, so ask its author before you share what you made from it.',
    );
    expect(licenceShareSentence(record('CC-BY-4.0', { authors: ['Ann', 'Bo', 'Cy'] }))).toBe(
      'This mod holds files from Made-up Pack by Ann, Bo and Cy (CC BY 4.0). Its licence asks you to name Ann wherever you share it.',
    );
    expect(licenceShareSentence(record('GPL-3.0-only'))).toContain('under the same licence');
    expect(licenceShareSentence(record('CC-BY-ND-4.0'))).toContain('only unchanged');
    expect(licenceShareSentence(record('LicenseRef-Custom'))).toContain('own terms');
  });

  it('warns once per source, never as an error, and not for an open licence', () => {
    expect(licenceShareProblems(null)).toEqual([]);
    expect(licenceShareProblems({ settings: {} })).toEqual([]);
    expect(licenceShareProblems({ settings: settingsOf(record('MIT')) })).toEqual([]);
    expect(licenceShareProblems({ settings: settingsOf(record('CC0-1.0')) })).toEqual([]);
    const arr = record('LicenseRef-All-Rights-Reserved');
    const other = record('CC-BY-SA-4.0', { name: 'Second Pack', sha512: 'cd'.repeat(64) });
    const problems = licenceShareProblems({
      settings: settingsOf(arr, arr, other, record('MIT', { sha512: 'ef'.repeat(64) })),
    });
    expect(problems.map((problem) => [problem.severity, problem.code])).toEqual([
      ['warning', LICENCE_SHARE_CODE],
      ['warning', LICENCE_SHARE_CODE],
    ]);
    expect(licenceShareLines({ settings: settingsOf(arr, other) })).toEqual(
      problems.map((problem) => problem.message),
    );
  });

  it('shows the warning’s own words in Things to fix once the lazy chunk has loaded', async () => {
    await importPlainProblemsLoaded;
    const [problem] = licenceShareProblems({
      settings: settingsOf(record('LicenseRef-All-Rights-Reserved')),
    });
    if (problem === undefined) throw new Error('no warning');
    const plain = plainProblem(problem, 'My mod');
    expect(plain.known).toBe(true);
    expect(plain.text).toBe(problem.message);
  });
});

describe('the credit', () => {
  function project(): Project {
    const base = createEmptyProject('Made-up Mod', { targets: ['mc-26.3'] });
    return { ...base, settings: settingsOf(record('LicenseRef-All-Rights-Reserved')) };
  }

  it('is kept when the mod is renamed and when it moves to another Minecraft version', () => {
    const stack = new CommandStack(project());
    stack.execute(commands.renameProject('Another Name'));
    stack.execute(commands.setTargets(['mc-26.4']));
    expect(stack.state.name).toBe('Another Name');
    expect(sourceRecordsIn(stack.state.settings)).toEqual([
      record('LicenseRef-All-Rights-Reserved'),
    ]);
    expect(licenceShareProblems(stack.state)).toHaveLength(1);
  });

  it('removes one source only on the user’s word, as one change of the settings', async () => {
    const first = record('LicenseRef-All-Rights-Reserved');
    const second = record('MIT', { name: 'Second Pack', sha512: 'cd'.repeat(64) });
    const settings = settingsOf(first, second);
    expect(sourceSettingWithout(settings, first.sha512)).toEqual([sourceRecordJson(second)]);
    expect(sourceSettingWithout(settingsOf(first), first.sha512)).toEqual([]);
    const applyChangeset = vi.fn(async () => ({}) as never);
    await removeCredit(settings, first.sha512, { applyChangeset });
    expect(applyChangeset).toHaveBeenCalledWith([], REMOVE_CREDIT_LABEL, {
      settings: { [SOURCE_SETTING]: [sourceRecordJson(second)] },
    });
    await expect(removeCredit(settings, first.sha512, null)).rejects.toThrow('No mod is open.');
  });
});
