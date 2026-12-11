/**
 * The licence line of Bring in a pack or mod (ADR 0151 D13; B1245): the licence a pack or mod
 * gives, in words, on every result card of **Find online** and in the review. The family comes
 * from `@msm/interop`'s `licenceFamily` (B1239); the name from the source's own name, else from
 * the SPDX id in plain words; the author's own terms and a licence with a link get **Read the
 * licence**.
 *
 * The words are `bring-in/licences.ts`'s (B1253): each family's sentence, and a line of its own
 * for each open licence D13 names. No licence is "No licence found", treated as all rights
 * reserved.
 *
 * @packageDocumentation
 */

import { Scale } from 'lucide-react';
import { licenceWords } from '../../bring-in/licences';

export {
  LICENCE_FAMILIES,
  LICENCE_FAMILY_WORDS,
  type LicenceWords,
  licenceName,
  licenceWords,
} from '../../bring-in/licences';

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
