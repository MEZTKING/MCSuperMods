/**
 * **Selling** (ADR 0132 D2; the `selling` mechanic of batch 3). B881 made this file as a stub so
 * that the Game Studio's lists never change again; B888 fills it and sets {@link LISTED}. Until
 * then the mechanic is not offered by **Add something to this game**, and a game that has it
 * anyway shows this section with one plain line and **Take it out** under More options.
 *
 * @packageDocumentation
 */

import { Section } from '../../worldgen/parts';
import { type MechanicProps, TakeOut } from './fields';

/** Whether the Game Studio offers the mechanic: `false` until B888. */
export const LISTED = false;

/** **Selling**. */
export function SellingSection(props: MechanicProps) {
  return (
    <Section
      title="Selling"
      testId="game-selling"
      more={<TakeOut {...props} label="Take this part out of this game" />}
    >
      <p className="text-muted text-sm" data-testid="game-selling-not-ready">
        This part is not ready yet: it is kept, but does nothing in this version.
      </p>
    </Section>
  );
}
