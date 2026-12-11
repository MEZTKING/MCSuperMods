/**
 * Pack settings' **Remove this credit** (ADR 0151 D13; B1253): the source record goes only on
 * the user's word, as one undo step through the session's `applyChangeset` (its `settings`
 * option), so Undo puts it back. The window's session registers itself here once, lazily from
 * `main.tsx`; until it has (a test, a preview), the Credit section shows no Remove button.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type { ProjectSession } from '../session/project-session';
import { sourceSettingWithout } from './licences';
import { SOURCE_SETTING } from './source-record';

/** What Remove this credit needs of the session. */
export type CreditSession = Pick<ProjectSession, 'applyChangeset'>;

/** The undo label of Remove this credit. */
export const REMOVE_CREDIT_LABEL = 'Remove the credit';

let session: CreditSession | null = null;

/** Registers the window's session (`null` takes it away). */
export function setCreditSession(next: CreditSession | null): void {
  session = next;
}

/** The registered session, or `null`. */
export const creditSession = (): CreditSession | null => session;

/**
 * Removes the record of the file `sha512` from the mod's settings as one undo step; the other
 * records stay. Resolves once applied.
 *
 * @param settings - The mod's settings as they are now.
 * @param sha512 - The record's file hash.
 * @param to - The session to apply it through (default: the registered one).
 * @throws Error When no session is registered.
 */
export async function removeCredit(
  settings: Readonly<Record<string, Json>>,
  sha512: string,
  to: CreditSession | null = session,
): Promise<void> {
  if (to === null) throw new Error('No mod is open.');
  await to.applyChangeset([], REMOVE_CREDIT_LABEL, {
    settings: { [SOURCE_SETTING]: sourceSettingWithout(settings, sha512) },
  });
}
