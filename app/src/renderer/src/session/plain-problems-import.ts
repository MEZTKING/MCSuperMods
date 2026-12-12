/**
 * The plain words of Bring in a pack or mod's host checks (ADR 0151 D13; B1253): the warning
 * `import.licence-share`, one per source whose licence asks something before or when the user
 * shares what they made. Its own message already names the source, the author, the licence and
 * what it asks in plain words (`bring-in/licences.ts`), so the entry shows it (`own`); `words` is
 * the line without them. A chunk of its own, merged into `PLAIN_PROBLEMS` by `plain-problems.ts`
 * once that module loads, so it stays out of the first paint (ADR 0126 D4).
 *
 * @packageDocumentation
 */

import type { PlainProblemEntry } from './plain-problems';

/** An entry whose problem's message is the sentence to show. */
const own = (words: (thing: string) => string): PlainProblemEntry => ({ words, own: true });

/** The entries of Bring in a pack or mod, keyed by problem code. */
export const IMPORT_PLAIN_PROBLEMS: Readonly<Record<string, PlainProblemEntry>> = {
  // ADR 0151 R2 (B1258): why a changed copy of the mod `t` has no **Save it as a file…**; only an
  // open, same-licence, credit or public domain licence lets one be shared. The user's own game
  // is never refused. Shown by the part **A copy for my game**.
  'import.changed-copy-not-shared': {
    words: (t) =>
      `Your changed copy of ${t} goes only into your own games: its licence does not let a changed copy be saved or shared as a file. Ask its author if you want to share it.`,
  },
  'import.licence-share': own(
    (t) =>
      `${t} holds files from a pack or mod whose licence asks something of you before you share what you made.`,
  ),
};
