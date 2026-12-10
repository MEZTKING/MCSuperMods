/**
 * The checks of the `flag` mechanic of `msm:game` (ADR 0132 D12; B884). Codes:
 *
 * - `games.flag.unknown-team` (error): a flag's team is not one of the project's teams.
 * - `games.flag.duplicate-team` (error): two flags of one team; only the first counts.
 * - `games.flag.unknown-area` (error): a flag's base is not one of the project's areas.
 * - `games.flag.unknown-objective` (error): the captures objective is not one of the project's.
 * - `games.flag.not-played` (warning): players are never put into a flag's team (it is not one of
 *   the teams the game splits players into or a role's), so nobody guards it and nobody can take it
 *   from that side.
 * - `games.flag.outside-base` (warning): a flag stands outside its own base, so its team cannot
 *   capture with it at home in the way players expect.
 * - `games.flag.shared-base` (warning): two flags share a base, so taking one takes from both teams.
 * - `games.flag.colour` (warning): the banner's dye (from the team's id) is not the team's colour,
 *   so players and Try it see a flag of another colour.
 */
import type { Element, JsonObject, Problem } from '@msm/plugin-api';
import { areaBox } from '../lowering/area';
import { flagDye } from '../lowering/game/mechanics/flag';
import { readGame } from '../lowering/game/names';
import { isRecord } from '../lowering/shared-functions';
import type { MechanicCheck } from './index';

/** Every code the flag check reports. */
export const FLAG_PROBLEM_CODES = Object.freeze([
  'games.flag.unknown-team',
  'games.flag.duplicate-team',
  'games.flag.unknown-area',
  'games.flag.unknown-objective',
  'games.flag.not-played',
  'games.flag.outside-base',
  'games.flag.shared-base',
  'games.flag.colour',
] as const);

type Code = (typeof FLAG_PROBLEM_CODES)[number];

/** Chat colours to the dye of a banner of that colour (as Try it reads a carrier, B882). */
export const CHAT_COLOUR_DYES: Readonly<Record<string, string>> = Object.freeze({
  black: 'black',
  dark_blue: 'blue',
  dark_green: 'green',
  dark_aqua: 'cyan',
  dark_red: 'red',
  dark_purple: 'purple',
  gold: 'orange',
  gray: 'light_gray',
  dark_gray: 'gray',
  blue: 'blue',
  green: 'lime',
  aqua: 'light_blue',
  red: 'red',
  light_purple: 'magenta',
  yellow: 'yellow',
  white: 'white',
});

/** Checks one `flag` mechanic. */
export const checkFlag: MechanicCheck = (
  mechanic: JsonObject,
  { game, path, input },
): Problem[] => {
  const problems: Problem[] = [];
  const report = (severity: Problem['severity'], code: Code, at: string, message: string) => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}${at}`,
      message,
    });
  };
  const of = (kind: string, id: unknown): Element | undefined =>
    input.elements.find((one) => one.kind === kind && one.id === id);
  const model = readGame(game);
  const played = new Set([...model.splitTeams, ...model.roles.flatMap((r) => r.team ?? [])]);
  const seen = new Set<string>();
  const bases = new Map<string, number>();
  const list = Array.isArray(mechanic.flags) ? mechanic.flags : [];
  list.forEach((entry, j) => {
    if (!isRecord(entry)) return;
    const team = of('msm:team', entry.team);
    if (team === undefined) {
      report(
        'error',
        'games.flag.unknown-team',
        `/flags/${j}/team`,
        `The team ${JSON.stringify(entry.team)} is not one of your project's teams. Pick one, or make it first.`,
      );
    } else if (seen.has(team.id)) {
      report(
        'error',
        'games.flag.duplicate-team',
        `/flags/${j}/team`,
        `${team.id} has two flags; only the first counts. Give each team one flag.`,
      );
    } else {
      seen.add(team.id);
      if (!played.has(team.id)) {
        report(
          'warning',
          'games.flag.not-played',
          `/flags/${j}/team`,
          `Players are never put into ${team.id}: give the game its teams (Team bases put players into theirs), or nobody plays for this flag.`,
        );
      }
      const colour = isRecord(team.data) ? team.data.colour : undefined;
      const wanted = typeof colour === 'string' ? CHAT_COLOUR_DYES[colour] : undefined;
      const dye = flagDye(team.id);
      if (wanted !== undefined && wanted !== dye) {
        report(
          'warning',
          'games.flag.colour',
          `/flags/${j}/team`,
          `${team.id}'s flag is a ${dye.replaceAll('_', ' ')} banner (the colour its id names), but the team's colour is ${colour}. Name the team after its colour, such as ${team.id.split(':')[0]}:${wanted}, so its flag matches.`,
        );
      }
    }
    const area = of('msm:area', entry.base);
    if (area === undefined) {
      report(
        'error',
        'games.flag.unknown-area',
        `/flags/${j}/base`,
        `The area ${JSON.stringify(entry.base)} is not one of your project's areas. Pick the team's base, or make it first.`,
      );
      return;
    }
    const other = bases.get(area.id);
    if (other !== undefined) {
      report(
        'warning',
        'games.flag.shared-base',
        `/flags/${j}/base`,
        `This flag's base is also flag ${other + 1}'s, so a player who walks in takes both teams' flags. Give each team a base of its own.`,
      );
    } else bases.set(area.id, j);
    const box = areaBox(area.data);
    const at = Array.isArray(entry.at) ? entry.at : [];
    const inside =
      at.length === 3 &&
      at.every(
        (n, k) =>
          typeof n === 'number' && n >= (box.min[k] as number) && n <= (box.max[k] as number),
      );
    if (!inside) {
      report(
        'warning',
        'games.flag.outside-base',
        `/flags/${j}/at`,
        `The flag stands outside its base ${area.id}: put it inside, so taking it means walking into the base.`,
      );
    }
  });
  if (of('msm:objective', mechanic.captures) === undefined) {
    report(
      'error',
      'games.flag.unknown-objective',
      '/captures',
      `The objective ${JSON.stringify(mechanic.captures)} is not one of your project's objectives. Pick the one captures are counted on, or make it first.`,
    );
  }
  return problems;
};
