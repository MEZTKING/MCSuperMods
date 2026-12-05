/**
 * King of the hill's practice round (ADR 0132 D10; B884): Alex plays for the first base's team and
 * Sam for the second. Alex walks onto the hill and holds it alone, scoring a point a second; Sam
 * comes up too, and while both teams stand on it the hill is contested and nobody scores; Sam
 * steps off and Alex holds it on until the game's target, and Alex's team wins. With hills that
 * move, Alex follows the hill that counts. The hills, the points and the teams are the game's own.
 */

import { liftedToStand } from './capture-the-flag';
import {
  basesOf,
  hillsByPlayers,
  hillsOf,
  mechanicOf,
  type RoundFacts,
  type WorldPos,
} from './facts';
import { numberIn, type RoundScript, type RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B884. */
export const KING_OF_THE_HILL_ROUND_LISTED = true;

/** How long Sam stands on the hill with Alex, in seconds. */
const CONTESTED_SECONDS = 3;

/** The most seconds Alex stays on the hill: past any target the Studio offers at a point a second. */
const MOST_SECONDS = 240;

export const KING_OF_THE_HILL_ROUND: RoundScript = {
  type: 'king_of_the_hill',
  starter: 'king-of-the-hill',
  players: ['Alex', 'Sam'],
  focus(facts: RoundFacts): readonly WorldPos[] {
    const places = [
      ...hillsOf(facts).flatMap((hill) =>
        hill.box === undefined ? [] : [hill.box.from, hill.box.to],
      ),
      ...basesOf(facts)
        .slice(0, 2)
        .flatMap((base) => [base.bed, base.spawn]),
    ];
    return liftedToStand(places);
  },
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const [first, second] = basesOf(facts);
    const steps: RoundScriptStep[] = [
      {
        at: 0,
        action: { do: 'join', who: 'Alex', ...(first ? { at: { pos: first.spawn } } : {}) },
      },
      {
        at: 0,
        action: { do: 'join', who: 'Sam', ...(second ? { at: { pos: second.spawn } } : {}) },
      },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    // The game splits the teams itself as the round starts (at random). Just after the start the
    // script puts each on a base's team at that base's spawn, so the round reads the same every
    // time (and nobody is left on the hill from the lobby), unless a lobby's team areas have the
    // players pick their teams by walking into them.
    const begin = facts.round.countdown * 20 + 30;
    const teamAreas = facts.lobby?.teamAreas.filter((one) => one.box !== undefined).length ?? 0;
    if (teamAreas < 2 && first !== undefined && second !== undefined) {
      steps.push({
        at: begin,
        action: { do: 'join', who: 'Alex', team: { base: 0 }, at: { pos: first.spawn } },
      });
      steps.push({
        at: begin,
        action: { do: 'join', who: 'Sam', team: { base: 1 }, at: { pos: second.spawn } },
      });
    }
    const hills = hillsOf(facts);
    if (hills.length === 0) return steps;
    const hill = mechanicOf(facts, 'hill');
    const perSecond = Math.max(1, numberIn(hill, 'points_per_second', 1));
    const moveSeconds = hills.length > 1 ? numberIn(hill, 'move_seconds', 0) : 0;
    // Alex stays until the round is won (the round ends first), at most MOST_SECONDS.
    const seconds = Math.min(MOST_SECONDS, Math.ceil(MOST_SECONDS / perSecond) + CONTESTED_SECONDS);
    // Straight after the start (a live round lasts two minutes; the target is 100 seconds held).
    let t = begin + 10;
    const by = hillsByPlayers(facts) ? 'Alex' : 'Alex’s team';
    if (moveSeconds > 0) {
      // A moving hill: Alex follows the one that counts, each in turn.
      const turns = Math.ceil(seconds / moveSeconds) + 1;
      for (let k = 0; k < turns; k += 1) {
        steps.push({
          at: t + k * moveSeconds * 20,
          action: { do: 'hold', who: 'Alex', at: { hill: k % hills.length }, seconds: moveSeconds },
          ...(k === 0 ? { caption: `Alex goes to the hill that counts; ${by} scores` } : {}),
        });
      }
      steps.push({ at: t + turns * moveSeconds * 20, action: { do: 'stop', who: 'Sam' } });
      return steps;
    }
    steps.push({
      at: t,
      action: { do: 'hold', who: 'Alex', at: { hill: 0 }, seconds },
      caption: `Alex holds the hill alone: ${by} scores`,
    });
    t += 10 * 20;
    steps.push({
      at: t,
      action: { do: 'hold', who: 'Sam', at: { hill: 0 }, seconds: CONTESTED_SECONDS },
      caption: 'Sam comes up too: the hill is contested and nobody scores',
    });
    // The script waits while Alex holds the hill (a round ends a few seconds after its last step).
    steps.push({ at: t + (seconds - 20) * 20, action: { do: 'stop', who: 'Sam' } });
    return steps;
  },
};
