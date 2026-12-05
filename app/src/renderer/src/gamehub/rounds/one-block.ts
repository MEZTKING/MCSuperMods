/**
 * One block's practice round (ADR 0132 D10; B887): an endless game that starts with the world, so
 * there is no lobby and no win; the practice players join one after another on the shared magic
 * block, and each breaks the block under them in turn, so the block refills from its phase (in
 * Try it, where the mod's magic block is placed; the Game tab's live round has no world, and the
 * **The magic block** section shows the phases ticking by instead). With **An island each** the
 * players get islands of their own as Skyblock's do, and the magic block stays one shared block
 * (K43; the check says so).
 */

import { mechanicOf, type RoundFacts } from './facts';
import type { RoundScript, RoundScriptStep } from './script';
import { SKYBLOCK_ROUND } from './skyblock';

/** Whether the round is registered: `true` since B887 makes One block a game type. */
export const ONE_BLOCK_ROUND_LISTED = true;

/** Ticks between two players joining. */
const JOIN_EVERY = 40;

/** Ticks between two breaks. */
const BREAK_EVERY = 20;

/** The practice players, in the order they join. */
const PLAYERS = ['Ann', 'Sam', 'Kai', 'Lee'] as const;

export const ONE_BLOCK_ROUND: RoundScript = {
  type: 'one_block',
  starter: 'one-block',
  players: [...PLAYERS],
  focus: (facts: RoundFacts) => SKYBLOCK_ROUND.focus?.(facts) ?? [],
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    // With an island each the players are on their own islands, away from the block.
    if (mechanicOf(facts, 'own_islands') !== undefined) return SKYBLOCK_ROUND.steps(facts);
    const steps: RoundScriptStep[] = PLAYERS.map((who, k) => ({
      at: k * JOIN_EVERY,
      action: { do: 'join', who },
      caption: `${who} joins by the magic block`,
    }));
    if (facts.round.start === 'command') steps.unshift({ at: 0, action: { do: 'start' } });
    let t = PLAYERS.length * JOIN_EVERY;
    for (const who of PLAYERS) {
      steps.push({
        at: t,
        action: { do: 'break_under', who, target: who },
        caption: `${who} breaks the magic block, and it turns into the next block of its phase`,
      });
      t += BREAK_EVERY;
    }
    return steps;
  },
};
