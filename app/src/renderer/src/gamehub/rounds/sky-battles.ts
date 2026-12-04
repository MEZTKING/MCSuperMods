/**
 * Sky battles's practice round (ADR 0132 D10; B746): Alex, Sam and Kai wait on the middle island;
 * when the round starts the game sends each to an island of their own (its start spots). Sam
 * crosses to Kai and knocks Kai off, then Alex crosses to Sam and knocks Sam off, and Alex, the
 * last one standing, wins. The islands, the countdown and the single life are the game's own.
 */

import { mechanicOf, posOf, type RoundFacts, type WorldPos } from './facts';
import type { RoundScript, RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B746 lists the Sky battles starter. */
export const SKY_BATTLES_ROUND_LISTED = true;

/** Ticks a crossing takes in the script: a bridge across the gap and a breath. */
const CROSSING = 80;

/** The places of a game's start spots (`start_spots`), in order. */
export function startSpotsOf(facts: RoundFacts): WorldPos[] {
  const spots = mechanicOf(facts, 'start_spots')?.spots;
  if (!Array.isArray(spots)) return [];
  return spots.flatMap((one) => {
    if (typeof one !== 'object' || one === null || Array.isArray(one)) return [];
    const at = posOf(one.at);
    return at === undefined ? [] : [at];
  });
}

/** The places a headless round fits in the test area: the lobby and the start spots. */
export function spotsFocus(facts: RoundFacts): readonly WorldPos[] {
  return [...(facts.lobbySpawn === undefined ? [] : [facts.lobbySpawn]), ...startSpotsOf(facts)];
}

export const SKY_BATTLES_ROUND: RoundScript = {
  type: 'sky_battles',
  starter: 'sky-battles',
  players: ['Alex', 'Sam', 'Kai'],
  focus: spotsFocus,
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const lobby = facts.lobbySpawn;
    const at = (dx: number) =>
      lobby === undefined ? {} : { at: { pos: [lobby[0] + dx, lobby[1], lobby[2]] as WorldPos } };
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex', ...at(0) } },
      { at: 0, action: { do: 'join', who: 'Sam', ...at(1) } },
      { at: 0, action: { do: 'join', who: 'Kai', ...at(-1) } },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    let t = facts.round.countdown * 20 + 40;
    steps.push({ at: t, action: { do: 'walk', who: 'Sam', to: { near: 'Kai', dx: 1 } } });
    t += CROSSING;
    steps.push({
      at: t,
      action: { do: 'knock_out', who: 'Kai', by: 'Sam' },
      caption: 'Sam crosses to Kai’s island and knocks Kai off',
    });
    t += 40;
    steps.push({ at: t, action: { do: 'walk', who: 'Alex', to: { near: 'Sam', dx: -1 } } });
    t += CROSSING;
    steps.push({
      at: t,
      action: { do: 'knock_out', who: 'Sam', by: 'Alex' },
      caption: 'Alex crosses to Sam and knocks Sam off',
    });
    return steps;
  },
};
