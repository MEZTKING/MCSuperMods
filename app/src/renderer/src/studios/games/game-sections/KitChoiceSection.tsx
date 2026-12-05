/**
 * **Choosing a kit** (ADR 0132 D2; the `kit_choice` mechanic of batch 3). B881 made this file as a stub so
 * that the Game Studio's lists never change again; B885 fills it and sets {@link LISTED}. Until
 * then the mechanic is not offered by **Add something to this game**, and a game that has it
 * anyway shows this section with one plain line and **Take it out** under More options.
 *
 * @packageDocumentation
 */

import { Section } from '../../worldgen/parts';
import { type MechanicProps, TakeOut } from './fields';

/** Whether the Game Studio offers the mechanic: `false` until B885. */
export const LISTED = false;

/** **Choosing a kit**. */
export function KitChoiceSection(props: MechanicProps) {
  return (
    <Section
      title="Choosing a kit"
      testId="game-kit-choice"
      more={<TakeOut {...props} label="Take this part out of this game" />}
    >
      <p className="text-muted text-sm" data-testid="game-kit-choice-not-ready">
        This part is not ready yet: it is kept, but does nothing in this version.
      </p>
    </Section>
  );
}
