/**
 * Three example mods for the Game and map Studio's shell (B730): a Bed Wars-style game with
 * teams, kits, areas, bases, generators, shops and a border; a hunt with roles, a timer and a
 * score; a Spleef game whose floor and kit are the mod's own; and an empty mod.
 */
import type { Element, Json, Project } from '@msm/core';

const element = (kind: string, id: string, data: Json): Element =>
  ({
    formatVersion: 1,
    id,
    kind,
    data,
    meta: { createdAt: '2026-12-03T00:00:00.000Z' },
  }) as Element;

const round = (win: Json, extra: Record<string, Json> = {}): Json => ({
  kind: 'rounds',
  start: 'enough_players',
  countdown: 10,
  win,
  after: 'lobby',
  ...extra,
});

/** A mod of `elements` in namespace `demo` (and `extra` in `more`). */
export function mod(name: string, elements: readonly Element[], extra: Element[] = []): Project {
  return {
    formatVersion: 1,
    name,
    targets: [],
    plugins: [],
    settings: {},
    namespaces: [
      { name: 'demo', elements: [...elements], assets: [] },
      ...(extra.length === 0 ? [] : [{ name: 'more', elements: extra, assets: [] }]),
    ],
  } as unknown as Project;
}

export const BED_BATTLE = mod('Bed battle', [
  element('msm:team', 'demo:red', { name: 'Red', colour: 'red' }),
  element('msm:team', 'demo:blue', { name: 'Blue', colour: 'dark_blue' }),
  element('msm:kit', 'demo:base_kit', {
    name: 'Base kit',
    items: [
      { item: 'minecraft:wooden_sword', count: 1 },
      { item: 'minecraft:white_wool', count: 16 },
    ],
    armour: { chest: { item: 'minecraft:leather_chestplate' } },
    clear_first: true,
  }),
  element('msm:area', 'demo:arena', {
    name: 'Arena',
    from: [-40, 40, -40],
    to: [40, 100, 40],
  }),
  element('msm:area', 'demo:lobby_box', {
    name: 'Lobby box',
    from: [0, 120, 0],
    to: [9, 124, 9],
  }),
  element('msm:game', 'demo:beds', {
    type: 'bed_wars',
    name: 'Bed battle',
    players: { min: 2, max: 8 },
    round: round([{ type: 'last_standing', by: 'teams' }], { play_area: 'demo:arena' }),
    lobby: { spawn: [4, 121, 4], area: 'demo:lobby_box', teams: 'auto' },
    mechanics: [
      {
        type: 'team_base',
        bases: [
          { team: 'demo:red', bed: [30, 64, 0], spawn: [30, 65, 3] },
          { team: 'demo:blue', bed: [-30, 64, 0], spawn: [-30, 65, 3] },
        ],
        respawn_seconds: 3,
      },
      {
        type: 'generators',
        generators: [{ at: [0, 64, 0], item: 'minecraft:iron_ingot', every_seconds: 2, cap: 32 }],
      },
      {
        type: 'shop',
        shops: [
          {
            name: 'Red shop',
            at: [28, 65, 4],
            way: 'trader',
            team: 'demo:red',
            offers: [
              {
                cost: { item: 'minecraft:iron_ingot', count: 4 },
                gives: { item: 'minecraft:white_wool', count: 16 },
              },
            ],
          },
        ],
      },
      { type: 'border', size: 200 },
      { type: 'kit_on', start: 'demo:base_kit', respawn: 'demo:base_kit' },
    ],
  }),
]);

export const HUNT = mod(
  'The hunt',
  [
    element('msm:game', 'demo:hunt', {
      type: 'manhunt',
      name: 'The hunt',
      players: { min: 2, max: 10 },
      round: round([
        { type: 'role_dies', role: 'runner', winner: 'hunter' },
        { type: 'timer_ends', timer: 'demo:hunt_clock', winner: 'role', role: 'runner' },
      ]),
      roles: [
        { id: 'runner', name: 'Runner', count: 1 },
        { id: 'hunter', name: 'Hunters', count: 'rest' },
      ],
      mechanics: [
        {
          type: 'tracker',
          holder: 'hunter',
          target: 'runner',
          every_seconds: 1,
          other_dimension: 'last_place',
        },
      ],
    }),
    element('msm:timer', 'demo:hunt_clock', {
      name: 'Hunt clock',
      seconds: 3600,
      count: 'down',
      show: 'boss_bar',
      colour: 'red',
      repeat: false,
      starts: 'manual',
    }),
  ],
  [
    element('msm:objective', 'more:kills', {
      criterion: 'playerKillCount',
      name: 'Kills',
      display: 'sidebar',
      render: 'integer',
    }),
    element('minecraft:function', 'more:announce', { lines: ['say Go!'] }),
  ],
);

export const SPLEEF = mod('Snow fight', [
  element('msm:area', 'demo:floor', {
    name: 'Floor',
    from: [0, 64, 0],
    to: [15, 64, 15],
  }),
  element('msm:kit', 'demo:shovel', {
    name: 'Shovel',
    items: [{ item: 'minecraft:diamond_shovel', count: 1 }],
    clear_first: true,
  }),
  element('msm:game', 'demo:spleef', {
    type: 'spleef',
    name: 'Snow fight',
    players: { min: 2, max: 16 },
    round: round([{ type: 'last_standing', by: 'players' }]),
    mechanics: [
      {
        type: 'floor',
        area: 'demo:floor',
        block: 'minecraft:snow_block',
        tool: 'minecraft:diamond_shovel',
        drops: false,
      },
      { type: 'fall_out', below_y: 60, action: 'out' },
      { type: 'kit_on', start: 'demo:shovel' },
    ],
  }),
  element('minecraft:advancement', 'demo:first_win', { criteria: {} }),
  element('minecraft:dialog', 'demo:welcome', { type: 'minecraft:notice', title: 'Hello' }),
]);

export const EMPTY = mod('Empty', []);
