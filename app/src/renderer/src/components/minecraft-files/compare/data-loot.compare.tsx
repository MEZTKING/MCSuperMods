/**
 * Compare a loot table (ADR 0150 D7, B1228): **Roll it** and **The odds** on Minecraft's table and
 * on the user's, side by side, each the loot table's own live view (`liveviews/data/loot/`). The
 * user's side follows each edit, 150 ms after it, as the view does in the Studio.
 *
 * @packageDocumentation
 */

import { KindViewsCompare } from './data-sides';
import type { CompareEntry, CompareSubject } from './index';

/** Roll it and The odds on both tables. */
export function LootCompare({ subject }: { subject: CompareSubject }) {
  return <KindViewsCompare subject={subject} testId="compare-loot" />;
}

export const compare: CompareEntry = {
  id: 'loot-table',
  place: 'side-by-side',
  order: 0,
  accepts: (subject) => subject.kindId === 'minecraft:loot_table',
  component: LootCompare,
};
