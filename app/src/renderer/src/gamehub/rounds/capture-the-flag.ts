/**
 * Capture the flag's practice round (ADR 0132 D10; B884): Alex plays for the first flag's team and
 * Sam for the second. Sam runs into Alex's base and takes Alex's flag; Alex waits in the middle of
 * the field and knocks Sam out on the way back, so the flag drops where Sam fell; Alex, on its
 * team, is beside it, and it goes home. Then Alex walks into Sam's base, takes Sam's flag and carries it
 * home three times; with the captures the game's win asks for (three in the starter), Alex's team
 * wins. Sam comes back at the base after the wait while the bed stands (in Try it without the
 * game's own block tags the bed reads as broken, so Sam is out and watches). The flags, the bases,
 * the wait and the teams are the game's own.
 */

import { basesOf, flagsOf, mechanicOf, type RoundFacts, type WorldPos } from './facts';
import { idWords, numberIn, type RoundScript, type RoundScriptStep } from './script';

/** Whether the round is registered: `true` since B884. */
export const CAPTURE_THE_FLAG_ROUND_LISTED = true;

/** The room the test area keeps below its lowest place (`run.ts`'s `ROOM_BELOW`). */
const ROOM_BELOW_AREA = 12;

/**
 * The places of a team field for the test area, lifted so its floor is the field's grass. The
 * area keeps {@link ROOM_BELOW_AREA} blocks below its lowest place, and a live round in the Studio
 * places none of the world's buildings (it lowers the game and its pieces), so the area's floor
 * is all the ground players have; the team fields' players stand on the field, at the lowest of
 * these places, so each is given at least that many blocks higher: the floor then lies where the
 * grass is, and the beds, flags, bases and hills stand on it.
 */
export function liftedToStand(places: readonly WorldPos[]): WorldPos[] {
  if (places.length === 0) return [];
  const stand = Math.min(...places.map((one) => one[1]));
  return places.map(([x, y, z]) => [x, Math.max(y, stand + ROOM_BELOW_AREA), z] as const);
}

/** Ticks for one run from a base to the other and back (two runs of about 30 blocks). */
const RUN_TICKS = 300;

export const CAPTURE_THE_FLAG_ROUND: RoundScript = {
  type: 'capture_the_flag',
  starter: 'capture-the-flag',
  players: ['Alex', 'Sam'],
  focus(facts: RoundFacts): readonly WorldPos[] {
    const places = [
      ...flagsOf(facts)
        .slice(0, 2)
        .flatMap((flag) => (flag.base === undefined ? [flag.at] : [flag.base.from, flag.base.to])),
      ...basesOf(facts)
        .slice(0, 2)
        .flatMap((base) => [base.bed, base.spawn]),
    ];
    return liftedToStand(places);
  },
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const [mine, theirs] = flagsOf(facts);
    const bases = basesOf(facts);
    const wait = numberIn(mechanicOf(facts, 'team_base'), 'respawn_seconds', 5);
    const spawnOf = (team: string | undefined) =>
      bases.find((base) => base.team === team)?.spawn ??
      flagsOf(facts).find((one) => one.team === team)?.at;
    const alexAt = spawnOf(mine?.team);
    const samAt = spawnOf(theirs?.team);
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex', ...(alexAt ? { at: { pos: alexAt } } : {}) } },
      { at: 0, action: { do: 'join', who: 'Sam', ...(samAt ? { at: { pos: samAt } } : {}) } },
    ];
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    if (mine === undefined || theirs === undefined) return steps;
    // The game splits the teams itself as the round starts (at random). Just after the start the
    // script puts each on a flag's team at that team's spawn, so the round reads the same every
    // time, also in the Studio, whose live round places none of the field's own functions;
    // unless a lobby's team areas have the players pick their teams by walking into them.
    const begin = facts.round.countdown * 20 + 30;
    const teamAreas = facts.lobby?.teamAreas.filter((one) => one.box !== undefined).length ?? 0;
    if (teamAreas < 2) {
      steps.push({
        at: begin,
        action: {
          do: 'join',
          who: 'Alex',
          team: mine.team,
          ...(alexAt ? { at: { pos: alexAt } } : {}),
        },
      });
      steps.push({
        at: begin,
        action: {
          do: 'join',
          who: 'Sam',
          team: theirs.team,
          ...(samAt ? { at: { pos: samAt } } : {}),
        },
      });
    }
    const flagWords = (teamId: string) =>
      `the ${idWords(teamId.slice(teamId.lastIndexOf('/') + 1)).toLowerCase()} flag`;
    const ours = flagWords(mine.teamId);
    const flag = flagWords(theirs.teamId);
    const carry = (at: number, who: string, from: string, caption: string): RoundScriptStep => ({
      at,
      action: {
        do: 'carry',
        who,
        from: { flagOf: from },
        to: { baseOf: { of: who } },
        thing: who === 'Alex' ? flag : ours,
      },
      caption,
    });
    let t = begin + 20;
    // Sam runs for Alex's flag; Alex waits in the middle of the field and stops Sam on the way back.
    const middle: WorldPos = [
      (mine.at[0] + theirs.at[0]) / 2 + 0.5,
      mine.at[1],
      (mine.at[2] + theirs.at[2]) / 2 + 2.5,
    ];
    steps.push(carry(t, 'Sam', mine.teamId, `Sam takes ${ours} and runs for home`));
    steps.push({ at: t, action: { do: 'walk', who: 'Alex', to: { pos: middle } } });
    t += 200;
    steps.push({
      at: t,
      action: { do: 'knock_out', who: 'Sam', by: 'Alex' },
      caption: `Alex knocks Sam out: ${ours} drops where Sam fell, and Alex sends it home`,
    });
    // Alex stands by: touching the dropped flag sends it home (else it goes home on its clock),
    // and Sam comes back at the base after the wait.
    t += wait * 20 + 60;
    steps.push(carry(t, 'Alex', theirs.teamId, `Alex takes ${flag} and carries it home`));
    t += RUN_TICKS;
    steps.push(carry(t, 'Alex', theirs.teamId, `Alex goes for ${flag} again`));
    t += RUN_TICKS;
    steps.push(carry(t, 'Alex', theirs.teamId, `Alex carries ${flag} home once more`));
    // The script waits for the last run home (a round ends a few seconds after its last step).
    steps.push({ at: t + RUN_TICKS, action: { do: 'stop', who: 'Sam' } });
    return steps;
  },
};
