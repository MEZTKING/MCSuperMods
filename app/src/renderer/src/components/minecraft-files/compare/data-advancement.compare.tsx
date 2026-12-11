/**
 * Compare an advancement (ADR 0150 D7, B1228): two advancement trees, Minecraft's advancement on
 * its tab and the user's change of it on the same tab, each the advancement's own live view
 * (`liveviews/data/advancement/`). The user's side follows each edit.
 *
 * @packageDocumentation
 */

import { KindViewsCompare } from './data-sides';
import type { CompareEntry, CompareSubject } from './index';

/** Two trees side by side. */
export function AdvancementCompare({ subject }: { subject: CompareSubject }) {
  return <KindViewsCompare subject={subject} testId="compare-advancement" />;
}

export const compare: CompareEntry = {
  id: 'advancement',
  place: 'side-by-side',
  order: 0,
  accepts: (subject) => subject.kindId === 'minecraft:advancement',
  component: AdvancementCompare,
};
