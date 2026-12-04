/**
 * Who a command can run as or find (B728, ADR 0132 D10): the player and a mob as events know
 * them ({@link Actor}), and a practice player by name. Only commands see practice players
 * (`commands/`); events, rules and scripts keep the narrower {@link Actor}.
 */

import type { Actor } from '../events/actions.js';

/** A practice player as a command sees it: by its name, which is also its score holder key. */
export interface PracticeActor {
  readonly kind: 'practice';
  readonly name: string;
}

/** Someone a command runs as or finds: the player, a mob or thing, or a practice player. */
export type CommandActor = Actor | PracticeActor;

/** A practice player as a {@link CommandActor}. */
export function practiceActor(name: string): PracticeActor {
  return Object.freeze({ kind: 'practice', name });
}

/** Whether an actor is a player (Try it's own or a practice player). */
export function isPlayerActor(actor: CommandActor): boolean {
  return actor.kind === 'player' || actor.kind === 'practice';
}

/**
 * A practice player's UUID (B745: written into an interaction's `attack` and `interaction`
 * records): made from the name, so it is the same every run, in the version 4 form.
 */
export function practiceUuid(name: string): string {
  let hash = 0x811c9dc5;
  for (const char of name) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `00000000-0000-4000-8000-0000${hash.toString(16).padStart(8, '0')}`;
}
