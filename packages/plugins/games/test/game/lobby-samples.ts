/**
 * Hand-written lobby 2 games for the lobby's tests (B745; ADR 0132 D10, the spike's K23, K26 and
 * K28): a race with two team areas, everyone ready by `/trigger` and a board of best times, and
 * a duel ready by count with a board of plain numbers and no area of its own. The pieces they
 * name are in {@link LOBBY_PIECES}; the race's lobby area is the batch 1 samples' `demo:lobby`.
 */
import type { Element, Json } from '@msm/plugin-api';
import { element } from '../pieces-support';
import type { GameSample } from './samples';

/** The race's team bases, so the lobby splits players into red and blue. */
const BASES: Json = [
  { team: 'demo:red', bed: [10, 64, 0], spawn: [10, 65, 2] },
  { team: 'demo:blue', bed: [-10, 64, 0], spawn: [-10, 65, 2] },
];

export const LOBBY_SAMPLES: readonly GameSample[] = [
  {
    name: 'race',
    kind: 'msm:game',
    id: 'demo:race',
    data: {
      type: 'custom',
      name: 'Race',
      players: { min: 2, max: 8 },
      round: {
        kind: 'rounds',
        start: 'command',
        countdown: 3,
        win: [{ type: 'score_target', objective: 'demo:laps', target: 1, by: 'teams' }],
        after: 'lobby',
      },
      lobby: {
        spawn: [0, 64, 0],
        area: 'demo:lobby',
        building: { structure: 'demo:lobby_hut', at: [-4, 63, -4] },
        teams: 'auto',
        team_areas: [
          { team: 'demo:red', area: 'demo:red_pad' },
          { team: 'demo:blue', area: 'demo:blue_pad' },
        ],
        ready: { by: 'trigger', needed: 'all' },
        board: { objective: 'demo:best_time', shows: 'time', slot: 'sidebar' },
      },
      mechanics: [{ type: 'team_base', bases: BASES, respawn_seconds: 5 }],
    },
  },
  {
    name: 'duel',
    kind: 'msm:game',
    id: 'demo:duel',
    data: {
      type: 'custom',
      name: 'Duel',
      players: { min: 2, max: 4 },
      round: {
        kind: 'rounds',
        start: 'enough_players',
        countdown: 5,
        win: [{ type: 'last_standing', by: 'players' }],
        after: 'lobby',
      },
      lobby: {
        spawn: [100, 70, 100],
        teams: 'none',
        ready: { by: 'trigger', needed: 'count', count: 2 },
        board: { objective: 'demo:laps', shows: 'number', slot: 'sidebar' },
      },
      mechanics: [],
    },
  },
];

/** The pieces the lobby samples name, beside the batch 1 samples' (`PIECES`). */
export const LOBBY_PIECES: readonly GameSample[] = [
  {
    name: 'red_pad',
    kind: 'msm:area',
    id: 'demo:red_pad',
    data: { name: 'Red pad', dimension: 'minecraft:overworld', from: [2, 64, -2], to: [5, 66, 2] },
  },
  {
    name: 'blue_pad',
    kind: 'msm:area',
    id: 'demo:blue_pad',
    data: {
      name: 'Blue pad',
      dimension: 'minecraft:overworld',
      from: [-5, 64, -2],
      to: [-2, 66, 2],
    },
  },
  {
    name: 'laps',
    kind: 'msm:objective',
    id: 'demo:laps',
    data: { criterion: 'dummy', name: 'Laps', display: 'sidebar', render: 'integer' },
  },
  {
    name: 'best_time',
    kind: 'msm:objective',
    id: 'demo:best_time',
    data: { criterion: 'dummy', name: 'Best time', display: 'none', render: 'integer' },
  },
];

/** A lobby sample as an element. */
export const lobbyElement = (sample: GameSample): Element =>
  element(sample.kind, sample.id, sample.data);
