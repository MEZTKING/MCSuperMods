/**
 * The licence line of Bring in a pack or mod (ADR 0151 D13; B1245): the licence a pack or mod
 * gives, in words, on every result card of **Find online** and in the review. The family comes
 * from `@msm/interop`'s `licenceFamily` (B1239); the name from the source's own name, else from
 * the SPDX id in plain words; the author's own terms and a licence with a link get **Read the
 * licence**.
 *
 * The sentences here are placeholders, one a family, held by a test; B1253 writes the final words
 * in `bring-in/licences.ts` and this line takes them from there. No licence is "No licence found",
 * treated as all rights reserved.
 *
 * @packageDocumentation
 */

import { type LicenceFamily, licenceFamily } from '@msm/interop';
import { Scale } from 'lucide-react';

/** Every licence family, in a fixed order (the test walks them). */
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
const NO_AUTHOR = 'its author';

/**
 * The placeholder sentence of each family (B1253 replaces them), given the author's name. Every
 * family has one; a test holds that none is empty and that the closed ones name the author.
 */
export const LICENCE_PLACEHOLDER_WORDS: Readonly<
  Record<LicenceFamily, (author: string) => string>
> = Object.freeze({
  'public-domain': () => 'You may use, change and share it freely.',
  open: () => 'You may change and share it, keeping its licence notice.',
  credit: (author: string) => `You may change and share it, naming ${author}.`,
  'open-same-licence': () => 'You may change it. Share what you make under the same licence.',
  'non-commercial': () => 'You may change and share it, but not for money.',
  'no-derivatives': (author: string) =>
    `You may change it for your own game. Ask ${author} before you share what you made from it.`,
  'all-rights-reserved': (author: string) =>
    `You may change it for your own game. Ask ${author} before you share what you made from it.`,
  'own-terms': () => 'Read the author’s own terms before you share what you made from it.',
  none: (author: string) =>
    `You may change it for your own game. Ask ${author} before you share what you made from it.`,
});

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

/** The words of one licence line: its name and the family's sentence. */
export interface LicenceWords {
  family: LicenceFamily;
  name: string;
  sentence: string;
}

/** The words of a licence line (pure; the component and the review share it). */
export function licenceWords(
  id: string | null | undefined,
  options: { name?: string | null; author?: string | null } = {},
): LicenceWords {
  const family = licenceFamily(id);
  const author = options.author?.trim() || NO_AUTHOR;
  return {
    family,
    name: licenceName(family, id, options.name),
    sentence: LICENCE_PLACEHOLDER_WORDS[family](author),
  };
}

/** Props of {@link LicenceLine}. */
export interface LicenceLineProps {
  /** The SPDX id or `LicenseRef-…` the source gives; empty or missing is No licence found. */
  licenceId: string | null | undefined;
  /** The source's own name for it, when it gives one. */
  licenceName?: string | null;
  /** Where its words are (`https:` only), for **Read the licence**. */
  licenceUrl?: string | null;
  /** Who made it, named in the sentence. */
  author?: string | null;
  /** Shorter: the name and the sentence on one line (a result card). */
  compact?: boolean;
  testId?: string;
}

/** A safe `https:` link, else `null`. */
function httpsLink(url: string | null | undefined): string | null {
  if (url === null || url === undefined) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** The licence in words: its name, what it lets the user do and, where there is one, its link. */
export function LicenceLine(props: LicenceLineProps) {
  const words = licenceWords(props.licenceId, {
    name: props.licenceName ?? null,
    author: props.author ?? null,
  });
  const link = httpsLink(props.licenceUrl);
  return (
    <p
      className={`flex items-start gap-1.5 text-sm ${props.compact === true ? 'text-muted' : ''}`}
      data-testid={props.testId ?? 'licence-line'}
      data-family={words.family}
    >
      <Scale size={14} aria-hidden className="mt-0.5 shrink-0" />
      <span>
        <span className="font-medium">{words.name}.</span> {words.sentence}
        {link !== null && (
          <>
            {' '}
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              className="text-accent underline-offset-2 hover:underline"
            >
              Read the licence
            </a>
          </>
        )}
      </span>
    </p>
  );
}
