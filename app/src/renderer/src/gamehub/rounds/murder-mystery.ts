/**
 * Murder mystery's practice round (ADR 0132 D10; B747): Alex, Sam, Kai and Ann wait on the
 * porch; when the round starts the game deals the roles in secret and puts each player in a room
 * of their own. The murderer catches an innocent alone, then the detective shoots the murderer,
 * and the innocents win. Who plays which role is the game's own deal: the script names players
 * by the role they were given, so the watcher sees it as the game played it.
 */

import type { RoundFacts, WorldPos } from './facts';
import type { RoundScript, RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B747 lists the Murder mystery starter. */
export const MURDER_MYSTERY_ROUND_LISTED = true;

/** How far south of the porch the house reaches, for fitting a headless round (the starter's). */
const HOUSE_DEPTH = 40;

/** The places a headless round fits in the test area: the porch and the house south of it. */
export function houseFocus(facts: RoundFacts): readonly WorldPos[] {
  const lobby = facts.lobbySpawn;
  return lobby === undefined ? [] : [lobby, [lobby[0], lobby[1], lobby[2] + HOUSE_DEPTH]];
}

export const MURDER_MYSTERY_ROUND: RoundScript = {
  type: 'murder_mystery',
  starter: 'murder-mystery',
  players: ['Alex', 'Sam', 'Kai', 'Ann'],
  focus: houseFocus,
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const lobby = facts.lobbySpawn;
    const at = (dx: number) =>
      lobby === undefined ? {} : { at: { pos: [lobby[0] + dx, lobby[1], lobby[2]] as WorldPos } };
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex', ...at(-1) } },
      { at: 0, action: { do: 'join', who: 'Sam', ...at(0) } },
      { at: 0, action: { do: 'join', who: 'Kai', ...at(1) } },
      { at: 0, action: { do: 'join', who: 'Ann', ...at(2) } },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    let t = facts.round.countdown * 20 + 40;
    steps.push({
      at: t,
      action: { do: 'knock_out', who: { role: 'innocent' }, by: { role: 'murderer' } },
      caption: 'The murderer catches an innocent alone',
    });
    t += 40;
    steps.push({
      at: t,
      action: {
        do: 'shoot',
        who: { role: 'detective' },
        target: { role: 'murderer' },
        damage: 100,
      },
      caption: 'The detective shoots the murderer',
    });
    return steps;
  },
};
