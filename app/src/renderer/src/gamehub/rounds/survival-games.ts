/**
 * Survival games's practice round (ADR 0132 D10; B746): Alex, Sam and Kai wait in the centre;
 * when the round starts the game sends each to a start pedestal. Alex runs at Sam and swings
 * during the safe start, and the hit is refused (the game rule `pvp` is off); once the safe start
 * is over Alex knocks Sam out, then Kai knocks Alex out, and Kai, the last one standing, wins.
 * The pedestals, the safe start's length and the single life are the game's own.
 */

import { mechanicOf, type RoundFacts, type WorldPos } from './facts';
import { numberIn, type RoundScript, type RoundScriptStep } from './script';
import { spotsFocus } from './sky-battles';

/** Whether the round is registered: `true` since B746 lists the Survival games starter. */
export const SURVIVAL_GAMES_ROUND_LISTED = true;

export const SURVIVAL_GAMES_ROUND: RoundScript = {
  type: 'survival_games',
  starter: 'survival-games',
  players: ['Alex', 'Sam', 'Kai'],
  focus: spotsFocus,
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const lobby = facts.lobbySpawn;
    const at = (dx: number) =>
      lobby === undefined ? {} : { at: { pos: [lobby[0] + dx, lobby[1], lobby[2]] as WorldPos } };
    const grace = mechanicOf(facts, 'grace');
    const safe = grace === undefined ? 0 : Math.max(1, numberIn(grace, 'seconds', 60));
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex', ...at(0) } },
      { at: 0, action: { do: 'join', who: 'Sam', ...at(1) } },
      { at: 0, action: { do: 'join', who: 'Kai', ...at(-1) } },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    const started = facts.round.countdown * 20 + 20;
    let t = started + 20;
    steps.push({ at: t, action: { do: 'walk', who: 'Alex', to: { near: 'Sam', dx: 1 } } });
    if (safe > 0) {
      t += 60;
      steps.push({
        at: t,
        action: { do: 'hit', who: 'Alex', target: 'Sam' },
        caption: 'Alex swings at Sam, but nobody can be hurt in the safe start',
      });
      t = Math.max(t, started + safe * 20) + 60;
    } else t += 60;
    steps.push({
      at: t,
      action: { do: 'knock_out', who: 'Sam', by: 'Alex' },
      caption: safe > 0 ? 'The safe start is over: Alex knocks Sam out' : 'Alex knocks Sam out',
    });
    t += 20;
    steps.push({ at: t, action: { do: 'walk', who: 'Kai', to: { near: 'Alex', dz: 1 } } });
    t += 60;
    steps.push({
      at: t,
      action: { do: 'knock_out', who: 'Alex', by: 'Kai' },
      caption: 'Kai knocks Alex out',
    });
    return steps;
  },
};
