/**
 * **An island each** (ADR 0132 D2; the `own_islands` mechanic of batch 3). B881 made this file as a stub so
 * that the Game Studio's lists never change again; B887 fills it and sets {@link LISTED}. Until
 * then the mechanic is not offered by **Add something to this game**, and a game that has it
 * anyway shows this section with one plain line and **Take it out** under More options.
 *
 * @packageDocumentation
 */

import { Section } from '../../worldgen/parts';
import { type MechanicProps, TakeOut } from './fields';

/** Whether the Game Studio offers the mechanic: `false` until B887. */
export const LISTED = false;

/** **An island each**. */
export function OwnIslandsSection(props: MechanicProps) {
  return (
    <Section
      title="An island each"
      testId="game-own-islands"
      more={<TakeOut {...props} label="Take this part out of this game" />}
    >
      <p className="text-muted text-sm" data-testid="game-own-islands-not-ready">
        This part is not ready yet: it is kept, but does nothing in this version.
      </p>
    </Section>
  );
}
