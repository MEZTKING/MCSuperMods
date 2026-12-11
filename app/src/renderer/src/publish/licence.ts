/**
 * The mod's licence on Modrinth (ADR 0152 D6): the `msm:mod` licence (an SPDX id) to Modrinth's
 * `license_id` and `license_url`, and the picker's common licences in words, with **All rights
 * reserved** and **Something else** (an SPDX id and a link).
 *
 * @packageDocumentation
 */

/** Modrinth's id for a mod whose author keeps every right. */
export const ALL_RIGHTS_RESERVED = 'LicenseRef-All-Rights-Reserved';

/** The picker's **Something else**. */
export const OTHER_LICENCE = 'other';

/** One choice of the picker. */
export interface LicenceChoice {
  /** An SPDX id, {@link ALL_RIGHTS_RESERVED} or {@link OTHER_LICENCE}. */
  readonly id: string;
  readonly words: string;
}

/** The picker's list, in its order. */
export const LICENCE_CHOICES: readonly LicenceChoice[] = [
  { id: 'MIT', words: 'MIT (anyone may use it, keeping your name)' },
  { id: 'Apache-2.0', words: 'Apache 2.0 (anyone may use it, keeping your name)' },
  { id: 'LGPL-3.0-only', words: 'LGPL 3.0 (changes to it stay open)' },
  { id: 'GPL-3.0-only', words: 'GPL 3.0 (changes and mods using it stay open)' },
  { id: 'MPL-2.0', words: 'MPL 2.0 (changed files stay open)' },
  { id: 'CC0-1.0', words: 'CC0 (anyone may use it for anything)' },
  { id: 'CC-BY-4.0', words: 'CC BY 4.0 (anyone may use it, giving you credit)' },
  { id: 'CC-BY-SA-4.0', words: 'CC BY-SA 4.0 (credit, and changes under the same licence)' },
  { id: ALL_RIGHTS_RESERVED, words: 'All rights reserved' },
  { id: OTHER_LICENCE, words: 'Something else' },
];

/** An SPDX id or expression, or `LicenseRef-…`, as Modrinth takes it. */
const LICENCE_ID = /^[A-Za-z0-9.+\-() ]{1,128}$/;

/** The licence in words: the picker's name for a common one, else the id itself. */
export function licenceWords(id: string): string {
  const choice = LICENCE_CHOICES.find((entry) => entry.id.toLowerCase() === id.toLowerCase());
  return choice === undefined || choice.id === OTHER_LICENCE
    ? id
    : (choice.words.split(' (')[0] ?? id);
}

/** What Modrinth is sent for the licence. */
export interface ModrinthLicenceFields {
  readonly licenceId: string;
  readonly licenceUrl: string | null;
}

/**
 * Modrinth's licence fields for `licence` (the `msm:mod` licence or the picker's choice) and the
 * link given with **Something else**, or a sentence saying what is missing.
 */
export function modrinthLicence(
  licence: string | null | undefined,
  link: string | null = null,
): { ok: true; fields: ModrinthLicenceFields } | { ok: false; problem: string } {
  const id = licence?.trim() ?? '';
  if (id === '' || id === OTHER_LICENCE) {
    return id === ''
      ? { ok: false, problem: 'Choose a licence: it tells players what they may do with your mod.' }
      : { ok: false, problem: 'Type the SPDX id of your licence, such as MIT.' };
  }
  if (!LICENCE_ID.test(id)) {
    return { ok: false, problem: `${id} is not a licence id Modrinth knows, such as MIT.` };
  }
  const url = link?.trim() ?? '';
  let licenceUrl: string | null = null;
  if (url !== '') {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('scheme');
      licenceUrl = parsed.href;
    } catch {
      return { ok: false, problem: 'The link to your licence is not a web address.' };
    }
  }
  const common = LICENCE_CHOICES.find((entry) => entry.id.toLowerCase() === id.toLowerCase());
  if (
    licenceUrl === null &&
    common === undefined &&
    id.startsWith('LicenseRef-') &&
    id !== ALL_RIGHTS_RESERVED
  ) {
    return { ok: false, problem: 'Give a link to your own licence’s words.' };
  }
  return { ok: true, fields: { licenceId: common?.id ?? id, licenceUrl } };
}
