/**
 * **Disguises** (ADR 0132 D2; the `disguise` mechanic of batch 2). B741 made this file as a stub so
 * that the Game Studio's lists never change again; B748 fills it and sets {@link LISTED}. Until
 * then the mechanic is not offered by **Add something to this game**, and a game that has it
 * anyway shows this section with one plain line and **Take it out** under More options.
 *
 * @packageDocumentation
 */

import { Section } from '../../worldgen/parts';
import { type MechanicProps, TakeOut } from './fields';

/** Whether the Game Studio offers the mechanic: `false` until B748. */
export const LISTED = false;

/** **Disguises**. */
export function DisguiseSection(props: MechanicProps) {
  return (
    <Section
      title="Disguises"
      testId="game-disguise"
      more={<TakeOut {...props} label="Take this part out of this game" />}
    >
      <p className="text-muted text-sm" data-testid="game-disguise-not-ready">
        This part is not ready yet: it is kept, but does nothing in this version.
      </p>
    </Section>
  );
}
