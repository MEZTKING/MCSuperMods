/**
 * The lobby 2 checks (B745; ADR 0132 D10): one case per code of `LOBBY_PROBLEM_CODES`, the
 * references the game validator checks (an unknown team area or board objective), the cases that
 * must stay quiet, the lobby samples free of problems, and no `games.not-ready` for the lobby now
 * that its fields are listed.
 */
import type { Element, Json, Problem, ValidationInput } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { gameValidator, NOT_READY_CODE } from '../../src/index';
import { LOBBY_PROBLEM_CODES } from '../../src/validators-lobby';
import { element } from '../pieces-support';
import { LOBBY_PIECES, LOBBY_SAMPLES, lobbyElement } from './lobby-samples';
import { KIT_SAMPLES, PIECES, sampleElement } from './samples';

const [bundle] = builtInTargets;
if (bundle === undefined) throw new Error('no built-in target');

const PIECE_ELEMENTS = [...KIT_SAMPLES, ...PIECES].map(sampleElement);
const LOBBY_PIECE_ELEMENTS = LOBBY_PIECES.map(lobbyElement);

function validate(elements: readonly Element[]): Problem[] {
  const input = { elements, target: bundle?.target, registry: {} } as unknown as ValidationInput;
  return gameValidator.validate(input) as Problem[];
}

const BASES: Json = [
  {
    type: 'team_base',
    bases: [
      { team: 'demo:red', bed: [10, 64, 0], spawn: [10, 65, 2] },
      { team: 'demo:blue', bed: [-10, 64, 0], spawn: [-10, 65, 2] },
    ],
  },
];

/** The problems of a game with `lobby` over the default lobby, with the pieces and `extra`. */
function lobbyProblems(
  lobby: Record<string, Json>,
  extra: readonly Element[] = [],
  data: Record<string, Json> = {},
): Problem[] {
  const game = element('msm:game', 'demo:g', {
    type: 'custom',
    name: 'G',
    players: { min: 2, max: 8 },
    round: {
      kind: 'rounds',
      start: 'command',
      countdown: 0,
      win: [{ type: 'last_standing', by: 'players' }],
      after: 'lobby',
    },
    lobby: { spawn: [0, 64, 0], area: 'demo:lobby', teams: 'auto', ...lobby },
    mechanics: BASES,
    ...data,
  });
  return validate([game, ...PIECE_ELEMENTS, ...LOBBY_PIECE_ELEMENTS, ...extra]);
}

const codes = (problems: readonly Problem[]): string[] => problems.map((problem) => problem.code);

const pad = (id: string, from: number[], to: number[]): Element =>
  element('msm:area', id, { name: id, dimension: 'minecraft:overworld', from, to });

const RED_AND_BLUE = [
  { team: 'demo:red', area: 'demo:red_pad' },
  { team: 'demo:blue', area: 'demo:blue_pad' },
];

describe('the lobby 2 checks', () => {
  it('have their own codes, all games.lobby.*', () => {
    expect(LOBBY_PROBLEM_CODES.every((code) => code.startsWith('games.lobby.'))).toBe(true);
    expect(new Set(LOBBY_PROBLEM_CODES).size).toBe(LOBBY_PROBLEM_CODES.length);
  });

  it('keep the lobby samples free of problems but the race’s board, which only a rule would set', () => {
    const problems = validate([
      ...LOBBY_SAMPLES.map(lobbyElement),
      ...PIECE_ELEMENTS,
      ...LOBBY_PIECE_ELEMENTS,
    ]).filter((one) => one.code !== 'games.too-many-games');
    expect(problems.map((one) => [one.code, one.elementId, one.path])).toEqual([
      ['games.lobby.board-never-set', 'demo:race', '/lobby/board/objective'],
    ]);
  });

  it('stay quiet with two separate team areas, ready by all and a board the game sets', () => {
    const problems = lobbyProblems({
      team_areas: RED_AND_BLUE,
      ready: { by: 'trigger', needed: 'all' },
      board: { objective: 'demo:kills', shows: 'number', slot: 'sidebar' },
    });
    expect(problems).toEqual([]);
    expect(codes(problems)).not.toContain(NOT_READY_CODE);
  });

  it('reports a team area whose team the lobby does not put players into', () => {
    const problems = lobbyProblems({
      team_areas: [{ team: 'demo:runners', area: 'demo:red_pad' }],
    });
    expect(problems.map((one) => [one.code, one.path, one.severity])).toEqual([
      ['games.lobby.team-area-team', '/lobby/team_areas/0/team', 'error'],
    ]);
    const none = lobbyProblems({ teams: 'none', team_areas: RED_AND_BLUE });
    expect(codes(none).filter((code) => code.startsWith('games.lobby.'))).toEqual([
      'games.lobby.team-area-team',
      'games.lobby.team-area-team',
    ]);
    expect(none[0]?.message).toContain('puts nobody into teams');
  });

  it('reports team areas of different teams that overlap, not one team’s two', () => {
    const overlapping = pad('demo:middle', [4, 64, 0], [8, 66, 4]);
    const problems = lobbyProblems(
      {
        team_areas: [
          { team: 'demo:red', area: 'demo:red_pad' },
          { team: 'demo:blue', area: 'demo:middle' },
        ],
      },
      [overlapping],
    );
    expect(problems.map((one) => [one.code, one.path])).toEqual([
      ['games.lobby.team-areas-overlap', '/lobby/team_areas/1/area'],
    ]);
    const same = lobbyProblems(
      {
        team_areas: [
          { team: 'demo:red', area: 'demo:red_pad' },
          { team: 'demo:red', area: 'demo:middle' },
        ],
      },
      [overlapping],
    );
    expect(codes(same)).toEqual([]);
  });

  it('warns of a team area outside the lobby’s area', () => {
    const far = pad('demo:far', [20, 64, 20], [24, 66, 24]);
    const problems = lobbyProblems({ team_areas: [{ team: 'demo:red', area: 'demo:far' }] }, [far]);
    expect(problems.map((one) => [one.code, one.severity])).toEqual([
      ['games.lobby.team-area-outside', 'warning'],
    ]);
  });

  it('reports a ready count missing or more than a round can have', () => {
    expect(codes(lobbyProblems({ ready: { by: 'trigger', needed: 'count' } }))).toEqual([
      'games.lobby.ready-count',
    ]);
    const many = lobbyProblems({ ready: { by: 'trigger', needed: 'count', count: 9 } });
    expect(many.map((one) => [one.code, one.path])).toEqual([
      ['games.lobby.ready-count', '/lobby/ready/count'],
    ]);
    expect(codes(lobbyProblems({ ready: { by: 'trigger', needed: 'count', count: 8 } }))).toEqual(
      [],
    );
  });

  it('warns of a board on an objective nothing sets', () => {
    const problems = lobbyProblems({
      board: { objective: 'demo:best_time', shows: 'time', slot: 'sidebar' },
    });
    expect(problems.map((one) => [one.code, one.path, one.severity])).toEqual([
      ['games.lobby.board-never-set', '/lobby/board/objective', 'warning'],
    ]);
    // A win that sets it, or a criterion that counts by itself, is enough.
    const won = lobbyProblems(
      { board: { objective: 'demo:laps', shows: 'number', slot: 'sidebar' } },
      [],
      {
        round: {
          kind: 'rounds',
          start: 'command',
          countdown: 0,
          win: [{ type: 'score_target', objective: 'demo:laps', target: 3, by: 'players' }],
          after: 'lobby',
        },
      },
    );
    expect(codes(won)).toEqual([]);
  });

  it('knows a game that keeps best times, and finds an objective by its id, not by any text (B890)', () => {
    const board = { objective: 'demo:g/best', shows: 'time', slot: 'sidebar' };
    const best = element('msm:objective', 'demo:g/best', {
      criterion: 'dummy',
      name: 'Best time',
      display: 'none',
    });
    const course = (keep: boolean): Json => [
      ...(BASES as Json[]),
      {
        type: 'checkpoints',
        checkpoints: [{ from: [0, 64, 0], to: [2, 66, 2] }],
        finish: { from: [10, 64, 0], to: [12, 66, 2] },
        back: ['fall'],
        fall: { from: [-4, 40, -4], to: [16, 44, 6] },
        keep_best: keep,
      },
    ];
    const kept = lobbyProblems({ board }, [best], { mechanics: course(true) });
    expect(codes(kept)).not.toContain('games.lobby.board-never-set');
    const notKept = lobbyProblems({ board }, [best], { mechanics: course(false) });
    expect(codes(notKept)).toContain('games.lobby.board-never-set');
    // A line that names a longer objective does not set this one; a line that names it does.
    const laps = element('msm:objective', 'demo:laps', {
      criterion: 'dummy',
      name: 'Laps',
      display: 'none',
    });
    const lapsBoard = { objective: 'demo:laps', shows: 'number', slot: 'sidebar' };
    const fn = (line: string) => element('msm:function', 'demo:count', { lines: [line] });
    const longer = lobbyProblems({ board: lapsBoard }, [
      laps,
      fn('scoreboard players add @s demo.laps_total 1'),
    ]);
    expect(codes(longer)).toContain('games.lobby.board-never-set');
    const named = lobbyProblems({ board: lapsBoard }, [
      laps,
      fn('scoreboard players add @s demo.laps 1'),
    ]);
    expect(codes(named)).not.toContain('games.lobby.board-never-set');
  });

  it('reports the references of team areas and the board through the game’s own code', () => {
    const problems = lobbyProblems({
      team_areas: [{ team: 'demo:red', area: 'demo:nowhere' }],
      board: { objective: 'demo:nothing', shows: 'number', slot: 'sidebar' },
    });
    expect(problems.map((one) => [one.code, one.path])).toEqual([
      ['games.game.unknown-reference', '/lobby/team_areas/0/area'],
      ['games.game.unknown-reference', '/lobby/board/objective'],
    ]);
  });

  it('reports a project objective the lobby keeps who is ready in', () => {
    const problems = lobbyProblems({}, [
      element('msm:objective', 'demo:msm_ready', {
        criterion: 'dummy',
        name: 'Ready',
        display: 'none',
        render: 'integer',
      }),
    ]);
    expect(problems.map((one) => [one.code, one.elementId])).toEqual([
      ['games.lobby.reserved-name', 'demo:msm_ready'],
    ]);
  });
});
