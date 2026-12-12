/**
 * The vanilla facts of the generation under way (ADR 0157 D2): the target's
 * `JavaSeams.vanilla`, which the definition readers check projectiles, mob effects and particle
 * options against. Generation is synchronous: `generateJavaProject` sets them before it reads any
 * definition, so a reader deep in an action or a component reads the facts of the target it
 * generates for, without the seams passed down to it.
 *
 * @packageDocumentation
 */

import type { VanillaSeams } from './seams';

let current: VanillaSeams | undefined;

/** Sets the facts the readers check against, for one generation. */
export function useVanillaFacts(facts: VanillaSeams): void {
  current = facts;
}

/** The facts of the generation under way; throws outside one. */
export function vanillaFacts(): VanillaSeams {
  if (current === undefined) {
    throw new Error(
      'no vanilla facts: definitions are read only while a Java project is generated',
    );
  }
  return current;
}
