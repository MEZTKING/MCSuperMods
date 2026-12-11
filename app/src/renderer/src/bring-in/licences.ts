/**
 * Licences in words (ADR 0151 D13; B1253): each family of B1239's `licenceFamily` as a sentence,
 * the open licences D13 names by name with a line each, and the warning every export and share
 * route shows when the mod holds brought-in files whose licence does not allow sharing or asks
 * something of the user (the host check `import.licence-share`: a warning, never an error, one
 * per source). Pure: no DOM, no session, so it runs in Node tests and in any lazy chunk.
 *
 * The family decides; the words never block anything (vetoable default 7): MSM warns and names
 * the source, the author and the licence, and the user's own game is never stopped.
 *
 * @packageDocumentation
 */

import type { Json, Problem, Project } from '@msm/core';
import { type LicenceFamily, licenceFamily } from '@msm/interop';
import { readSourceRecord, SOURCE_SETTING, type SourceRecord } from './source-record';

/** Every licence family, in a fixed order (the tests walk them). */
export const LICENCE_FAMILIES: readonly LicenceFamily[] = Object.freeze([
  'public-domain',
  'open',
  'credit',
  'open-same-licence',
  'non-commercial',
  'no-derivatives',
  'all-rights-reserved',
  'own-terms',
  'none',
]);

/** Who a sentence names when the source names no author. */
export const NO_AUTHOR = 'its author';

/** The sentence of each family, given the author's name (D13). */
export const LICENCE_FAMILY_WORDS: Readonly<Record<LicenceFamily, (author: string) => string>> =
  Object.freeze({
    'public-domain': () => 'You may use, change and share it freely.',
    open: () => 'You may change and share it, keeping its licence notice.',
    credit: (author: string) => `You may change and share it, naming ${author}.`,
    'open-same-licence': () =>
      'You may change and share it. Share what you make from it under the same licence.',
    'non-commercial': (author: string) =>
      `You may change and share it, naming ${author}, but not for money.`,
    'no-derivatives': (author: string) =>
      `You may share it unchanged, naming ${author}. Ask ${author} before you share what you made from it.`,
    'all-rights-reserved': (author: string) =>
      `You may change it for your own game. Ask ${author} before you share what you made from it.`,
    'own-terms': () => 'Read the author’s own terms before you share what you made from it.',
    none: (author: string) =>
      `You may change it for your own game. Ask ${author} before you share what you made from it.`,
  });

/**
 * The line of each open licence D13 names, by the start of its upper-case SPDX id; the first
 * match wins, so the longer Creative Commons ids come first. Ids not listed take their family's
 * sentence.
 */
const LICENCE_LINES: readonly (readonly [string, (author: string) => string])[] = [
  ['MIT', () => 'You may change and share it, keeping its licence notice.'],
  [
    'APACHE-',
    () => 'You may change and share it, keeping its licence notice and saying what you changed.',
  ],
  [
    'AGPL-',
    () =>
      'You may change and share it. Share what you make from it under the AGPL too, with its source, even when it only runs on a server.',
  ],
  [
    'LGPL-',
    () =>
      'You may change and share it. Share changes to its own files under the LGPL too, with their source.',
  ],
  [
    'GPL-',
    () =>
      'You may change and share it. Share what you make from it under the GPL too, with its source.',
  ],
  ['MPL-', () => 'You may change and share it. Share changes to its own files under the MPL too.'],
  ['CC0-', () => 'You may use, change and share it freely: its author gave up every right.'],
  ['UNLICENSE', () => 'You may use, change and share it freely: it is given to everyone.'],
  [
    'CC-BY-NC-ND-',
    (author) =>
      `You may share it unchanged and not for money, naming ${author}. Ask ${author} before you share what you made from it.`,
  ],
  [
    'CC-BY-NC-SA-',
    (author) =>
      `You may change and share it, naming ${author}, not for money and under the same licence.`,
  ],
  ['CC-BY-NC-', (author) => `You may change and share it, naming ${author}, but not for money.`],
  [
    'CC-BY-ND-',
    (author) =>
      `You may share it unchanged, naming ${author}. Ask ${author} before you share what you made from it.`,
  ],
  [
    'CC-BY-SA-',
    (author) =>
      `You may change and share it, naming ${author} and sharing what you make from it under the same licence.`,
  ],
  ['CC-BY-', (author) => `You may change and share it, naming ${author}.`],
];

/** The plain names of the licences sources use most, by upper-case SPDX id. */
const NAMES: Readonly<Record<string, string>> = {
  MIT: 'MIT',
  'APACHE-2.0': 'Apache 2.0',
  'CC0-1.0': 'CC0',
  UNLICENSE: 'the Unlicense',
  'CC-BY-4.0': 'CC BY 4.0',
  'CC-BY-SA-4.0': 'CC BY-SA 4.0',
  'CC-BY-NC-4.0': 'CC BY-NC 4.0',
  'CC-BY-NC-SA-4.0': 'CC BY-NC-SA 4.0',
  'CC-BY-ND-4.0': 'CC BY-ND 4.0',
  'CC-BY-NC-ND-4.0': 'CC BY-NC-ND 4.0',
  'MPL-2.0': 'MPL 2.0',
  'BSD-2-CLAUSE': 'BSD 2-Clause',
  'BSD-3-CLAUSE': 'BSD 3-Clause',
};

/** What a licence is called in words, from the source's own name or its SPDX id. */
export function licenceName(
  family: LicenceFamily,
  id: string | null | undefined,
  name?: string | null,
): string {
  if (family === 'none') return 'No licence found';
  if (family === 'all-rights-reserved') return 'All rights reserved';
  if (family === 'own-terms') {
    const own = name?.trim() ?? '';
    return own === '' || /^custom$/i.test(own) ? 'The author’s own terms' : own;
  }
  const given = name?.trim() ?? '';
  if (given !== '') return given;
  const raw = (id ?? '').trim();
  const known = NAMES[raw.toUpperCase()];
  if (known !== undefined) return known;
  // `GPL-3.0-or-later` gives "GPL 3.0 or later", `LGPL-2.1-only` gives "LGPL 2.1".
  return raw
    .replace(/-only$/i, '')
    .replace(/-or-later$/i, ' or later')
    .replace(/\+$/, ' or later')
    .replace(/-/g, ' ');
}

/** The sentence of one licence: its own line when D13 names it, else its family's. */
export function licenceSentence(
  family: LicenceFamily,
  id: string | null | undefined,
  author: string,
): string {
  // A single id only: an expression (`MIT OR Apache-2.0`) takes its family's sentence.
  const raw = (id ?? '').trim().toUpperCase();
  if (raw !== '' && !/\s/.test(raw)) {
    const line = LICENCE_LINES.find(([start]) => raw === start || raw.startsWith(start));
    // A line never contradicts the family (a `CC-BY-ND` id is always `no-derivatives`).
    if (line !== undefined) return line[1](author);
  }
  return LICENCE_FAMILY_WORDS[family](author);
}

/** The words of one licence line: its family, its name and its sentence. */
export interface LicenceWords {
  family: LicenceFamily;
  name: string;
  sentence: string;
}

/**
 * The words of a licence (D13): the family from the id, the name from the source's own name or
 * the id, and the sentence, naming the author (or "its author").
 */
export function licenceWords(
  id: string | null | undefined,
  options: { name?: string | null; author?: string | null } = {},
): LicenceWords {
  const family = licenceFamily(id);
  const author = options.author?.trim() || NO_AUTHOR;
  return {
    family,
    name: licenceName(family, id, options.name),
    sentence: licenceSentence(family, id, author),
  };
}

// Sharing ------------------------------------------------------------------------------------

/** The host check's problem code: the mod holds files whose licence asks something on sharing. */
export const LICENCE_SHARE_CODE = 'import.licence-share';

/** The families that let anyone share what was made, asking nothing more than the notice. */
const SHARE_FREELY: ReadonlySet<LicenceFamily> = new Set(['public-domain', 'open']);

/** Whether a family asks something of the user before or when they share (D13). */
export const licenceAsksOnShare = (family: LicenceFamily): boolean => !SHARE_FREELY.has(family);

/** What each family asks of the user when they share, given the author's name (D13). */
export const LICENCE_SHARE_ASKS: Readonly<
  Record<Exclude<LicenceFamily, 'public-domain' | 'open'>, (author: string) => string>
> = Object.freeze({
  credit: (author: string) => `Its licence asks you to name ${author} wherever you share it.`,
  'open-same-licence': (author: string) =>
    `Its licence asks you to name ${author} and to share what you made under the same licence.`,
  'non-commercial': (author: string) =>
    `Its licence asks you to name ${author} and not to share it for money.`,
  'no-derivatives': (author: string) =>
    `Its licence lets it be shared only unchanged: ask ${author} before you share what you made from it.`,
  'all-rights-reserved': (author: string) =>
    `Ask ${author} before you share what you made from it.`,
  'own-terms': () => 'Read the author’s own terms before you share what you made from it.',
  none: (author: string) =>
    `No licence was found, so ask ${author} before you share what you made from it.`,
});

/** Names in words: "Ann", "Ann and Bo", "Ann, Bo and Cy". */
function namesInWords(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * The warning sentence for one source, or `null` when its licence asks nothing on sharing:
 * "This mod holds files from <name> by <author> (<licence>)." and what the licence asks.
 */
export function licenceShareSentence(record: SourceRecord): string | null {
  const family = licenceFamily(record.licence.id);
  if (!licenceAsksOnShare(family)) return null;
  const authors = namesInWords(record.authors);
  const name = licenceName(family, record.licence.id, record.licence.name);
  const by = authors === '' ? '' : ` by ${authors}`;
  const asks = LICENCE_SHARE_ASKS[family as keyof typeof LICENCE_SHARE_ASKS](
    record.authors[0] ?? NO_AUTHOR,
  );
  return `This mod holds files from ${record.name}${by} (${name}). ${asks}`;
}

/**
 * Every source record in a mod's settings: one record for a mod brought in whole, a list once
 * packs have been added to it (D7). Records that do not read are left out (the same reading as
 * `add-to-mod.ts`'s, kept here so the export dialogs' chunks stay small).
 */
export function sourceRecordsIn(settings: Readonly<Record<string, Json>>): SourceRecord[] {
  const value = settings[SOURCE_SETTING];
  if (value === undefined) return [];
  const entries = Array.isArray(value) ? value : [value];
  const out: SourceRecord[] = [];
  for (const entry of entries) {
    const read = readSourceRecord({ [SOURCE_SETTING]: entry });
    if (read.state === 'ok') out.push(read.record);
  }
  return out;
}

/** The sources of a mod one each: two records of the same file count once. */
function distinct(records: readonly SourceRecord[]): SourceRecord[] {
  const seen = new Set<string>();
  return records.filter((record) => {
    if (seen.has(record.sha512)) return false;
    seen.add(record.sha512);
    return true;
  });
}

/**
 * The host check `import.licence-share` (D13): one warning for each source of the mod whose
 * licence does not allow sharing (all rights reserved, no licence, the author's own terms, no
 * changes) or asks for credit or the same licence; none for public domain or an open licence.
 * Never an error: it never blocks an export.
 *
 * @param project - The mod, or `null` when none is open.
 */
export function licenceShareProblems(project: Pick<Project, 'settings'> | null): Problem[] {
  if (project === null) return [];
  const out: Problem[] = [];
  for (const record of distinct(sourceRecordsIn(project.settings))) {
    const message = licenceShareSentence(record);
    if (message !== null) out.push({ severity: 'warning', code: LICENCE_SHARE_CODE, message });
  }
  return out;
}

/** The warning sentences of {@link licenceShareProblems}, for a dialog's lines. */
export function licenceShareLines(project: Pick<Project, 'settings'> | null): string[] {
  return licenceShareProblems(project).map((problem) => problem.message);
}

// Credit -------------------------------------------------------------------------------------

/**
 * The value of `settings['msm.source']` without the record of the file `sha512` (Remove this
 * credit, only on the user's word): the other records as a list, an empty list when none is
 * left. Records that do not read are kept as they are.
 */
export function sourceSettingWithout(
  settings: Readonly<Record<string, Json>>,
  sha512: string,
): Json[] {
  const value = settings[SOURCE_SETTING];
  if (value === undefined) return [];
  const entries = Array.isArray(value) ? value : [value];
  return entries.filter((entry) => {
    const read = readSourceRecord({ [SOURCE_SETTING]: entry });
    return read.state !== 'ok' || read.record.sha512 !== sha512;
  });
}
