import { readdirSync, readFileSync } from 'node:fs';
import type { Json } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  createSchemaIndex,
  MSM_SCHEMA_REFS,
  MSM_TYPE_PATHS,
  parseVanillaMcdocSymbols,
  type SchemaIndex,
  type SchemaNode,
  type VanillaMcdocSymbols,
  validateJson,
} from '../src/index';

/**
 * The games kinds' format (ADR 0113 D2 to D7, `mcdoc/msm/games.mcdoc`, B549) and the vanilla
 * overlay (`mcdoc/msm/vanilla_overlay.mcdoc`: the `dimension_origin` structure placement B547
 * measured). The games kinds are editor-only (the games plugin lowers them to data pack files),
 * so their cases live here rather than in the conformance corpus the runtime shares.
 */
const index = createSchemaIndex({ ref: 'empty', mcdoc: {}, dispatchers: {} }, { mcVersion: '1.0' });

const errorsOf = (value: Json, node: SchemaNode): string[] =>
  validateJson(value, node)
    .filter((p) => p.severity === 'error')
    .map((p) => `${p.path} ${p.code}`);

const GAMES_REFS = {
  'msm:world_setup': MSM_SCHEMA_REFS.worldSetup,
  'msm:one_block': MSM_SCHEMA_REFS.oneBlock,
  'msm:team': MSM_SCHEMA_REFS.team,
  'msm:objective': MSM_SCHEMA_REFS.objective,
  'msm:timer': MSM_SCHEMA_REFS.timer,
  'msm:area': MSM_SCHEMA_REFS.area,
  'msm:game': MSM_SCHEMA_REFS.game,
  'msm:kit': MSM_SCHEMA_REFS.kit,
  'msm:story': MSM_SCHEMA_REFS.story,
  'msm:main_lobby': MSM_SCHEMA_REFS.mainLobby,
} as const;

type GamesKind = keyof typeof GAMES_REFS;

const errors = (kind: GamesKind, value: Json): string[] =>
  errorsOf(value, index.resolveSchemaRef(GAMES_REFS[kind]));

/** The smallest valid data of each kind. */
const MINIMAL: Record<GamesKind, Json> = {
  'msm:world_setup': {
    world: { type: 'void', nether: 'vanilla', end: 'vanilla' },
    game_mode: 'survival',
    difficulty: 'normal',
    game_rules: {},
  },
  'msm:one_block': {
    at: [0, 64, 0],
    phases: [
      {
        name: 'Plains',
        breaks: 100,
        blocks: [{ block: 'minecraft:dirt', weight: 1 }],
        mob_chance: 0,
        chest_chance: 0,
      },
    ],
    loop: true,
    announce: true,
  },
  'msm:team': {
    name: 'Red',
    colour: 'red',
    friendly_fire: true,
    see_invisible_friends: true,
    name_tags: 'always',
    collision: 'always',
  },
  'msm:objective': {
    criterion: 'dummy',
    name: 'Score',
    display: 'none',
    render: 'integer',
  },
  'msm:timer': {
    seconds: 60,
    count: 'down',
    show: 'boss_bar',
    colour: 'white',
    repeat: false,
    starts: 'manual',
  },
  'msm:area': {
    name: 'Arena',
    dimension: 'minecraft:overworld',
    from: [0, 64, 0],
    to: [15, 79, 15],
  },
  'msm:game': {
    type: 'custom',
    name: 'My game',
    players: { min: 1, max: 16 },
    round: { kind: 'endless', start: 'world_start', countdown: 0, win: [], after: 'stay' },
    mechanics: [],
  },
  'msm:kit': { name: 'Starter', items: [], clear_first: false },
  'msm:story': {
    name: 'The lost key',
    tab: { title: 'The lost key', description: '', icon: 'minecraft:writable_book' },
    start: 'command',
    steps: [
      {
        id: 'talk',
        title: 'Talk to Anna',
        description: 'She is by the well.',
        hidden: false,
        when: { type: 'given' },
        does: [],
        toast: true,
        announce: false,
      },
    ],
    repeatable: false,
  },
  'msm:main_lobby': {
    name: 'Game night',
    spawn: [0, 64, 0],
    games: [
      { game: 'mygame:spleef', icon: 'minecraft:snowball' },
      { game: 'mygame:parkour', icon: 'minecraft:feather' },
    ],
    choose: 'in_order',
    after_round: 'back_here',
  },
};

/** Every optional field of each kind filled in. */
const FULL: Record<GamesKind, Json> = {
  'msm:world_setup': {
    world: {
      type: 'flat',
      layers: [
        { block: 'minecraft:bedrock', height: 1 },
        { block: 'minecraft:grass_block', height: 1 },
      ],
      biome: 'mygame:sky',
      nether: 'void',
      end: 'void',
    },
    start: { structure: 'mygame:island', at: [0, 64, 0], spawn: [2, 3, 2], when: 'first_join' },
    spawn_radius: 0,
    game_mode: 'adventure',
    difficulty: 'hard',
    game_rules: { 'minecraft:keep_inventory': true, respawn_radius: 0, 'mygame:lives': 3 },
    new_player: {
      items: [
        { item: 'minecraft:lava_bucket', count: 1 },
        { item: 'minecraft:ice', count: 2, slot: 'hotbar.1' },
      ],
      message: 'Welcome to the sky!',
      dialog: 'mygame:welcome',
      effects: [
        { effect: 'minecraft:slow_falling', seconds: 30, amplifier: 0, hide_particles: true },
      ],
    },
    goals: 'mygame:goals/root',
  },
  'msm:one_block': {
    at: [0, 64, 0],
    dimension: 'minecraft:overworld',
    phases: [
      {
        name: 'Plains',
        breaks: 100,
        blocks: [
          { block: 'minecraft:dirt', weight: 5 },
          { block: 'minecraft:oak_log', weight: 2 },
        ],
        mobs: [{ mob: 'minecraft:cow', weight: 1 }],
        mob_chance: 0.05,
        chest_chance: 0.02,
        chest_loot: 'mygame:chests/plains',
      },
    ],
    loop: false,
    announce: false,
  },
  'msm:team': {
    name: 'Blue',
    colour: 'blue',
    friendly_fire: false,
    see_invisible_friends: true,
    name_tags: 'hideForOtherTeams',
    collision: 'pushOwnTeam',
    prefix: '[B] ',
    suffix: ' *',
  },
  'msm:objective': {
    criterion: 'minecraft.mined:minecraft.stone',
    name: 'Stone mined',
    display: 'sidebar.team.red',
    render: 'hearts',
    number_format: { type: 'styled', colour: 'yellow', bold: true },
  },
  'msm:timer': {
    name: 'Time left',
    seconds: 86_400,
    count: 'up',
    show: 'action_bar',
    colour: 'red',
    on_end: 'mygame:time_up',
    repeat: true,
    starts: 'world_start',
  },
  'msm:area': {
    name: 'Arena',
    dimension: 'minecraft:the_nether',
    from: [0, 64, 0],
    to: [47, 111, 47],
    reset: { structures: [{ structure: 'mygame:arena', at: [0, 64, 0] }] },
  },
  'msm:game': {
    type: 'bed_wars',
    name: 'Island beds',
    dimension: 'minecraft:overworld',
    players: { min: 4, max: 16 },
    round: {
      kind: 'rounds',
      start: 'enough_players',
      countdown: 10,
      length: 1800,
      play_area: 'mygame:islands',
      win: [
        { type: 'last_standing', by: 'teams' },
        { type: 'role_dies', role: 'runner', winner: 'hunter' },
        { type: 'advancement', advancement: 'minecraft:end/kill_dragon', role: 'runner' },
        { type: 'score_target', objective: 'mygame:captures', target: 3, by: 'teams' },
        {
          type: 'timer_ends',
          timer: 'mygame:round',
          winner: 'top_score',
          objective: 'mygame:kills',
        },
      ],
      after: 'lobby',
    },
    lobby: {
      spawn: [0, 100, 0],
      area: 'mygame:lobby',
      building: { structure: 'mygame:lobby', at: [-8, 99, -8] },
      teams: 'auto',
    },
    roles: [
      { id: 'runner', name: 'Runner', count: 1, team: 'mygame:runners', kit: 'mygame:runner' },
      { id: 'hunter', name: 'Hunter', count: 'rest', team: 'mygame:hunters' },
    ],
    mechanics: [
      {
        type: 'hearts',
        start: 10,
        most: 20,
        per_kill: 1,
        other_deaths: 'lose_heart',
        at_zero: 'kept_out',
        kept_out_seconds: 3600,
        start_again_hearts: 3,
        heart_item: {
          item: 'minecraft:red_dye',
          name: 'Heart',
          model: 'minecraft:heart_of_the_sea',
          recipe: {
            pattern: ['DND', 'NTN', 'DND'],
            key: {
              D: 'minecraft:diamond_block',
              N: 'minecraft:netherite_scrap',
              T: 'minecraft:totem_of_undying',
            },
          },
        },
        withdraw: true,
        revive: { item: { item: 'minecraft:beacon', name: 'Revive beacon' }, hearts: 3 },
      },
      {
        type: 'tracker',
        holder: 'hunter',
        target: 'runner',
        every_seconds: 1,
        other_dimension: 'last_place',
        name: 'Tracker',
      },
      { type: 'head_start', held: 'hunter', seconds: 30, blind: true },
      { type: 'elimination', lives: 1, out: 'spectate', announce: true },
      { type: 'fall_out', below_y: 40, action: 'die' },
      {
        type: 'floor',
        area: 'mygame:floor',
        block: 'minecraft:snow_block',
        tool: 'minecraft:diamond_shovel',
        drops: false,
        structure: 'mygame:floor',
      },
      {
        type: 'team_base',
        bases: [{ team: 'mygame:red', bed: [20, 64, 0], spawn: [22, 64, 0] }],
        respawn_seconds: 5,
      },
      {
        type: 'generators',
        generators: [
          {
            at: [20, 64, 4],
            item: 'minecraft:iron_ingot',
            every_seconds: 1,
            cap: 16,
            team: 'mygame:red',
          },
        ],
      },
      {
        type: 'shop',
        shops: [
          {
            name: 'Item shop',
            at: [18, 64, 4],
            way: 'trader',
            team: 'mygame:red',
            offers: [
              {
                cost: { item: 'minecraft:iron_ingot', count: 4 },
                cost_b: { item: 'minecraft:gold_ingot', count: 1 },
                gives: {
                  item: 'minecraft:iron_sword',
                  count: 1,
                  components: { 'minecraft:custom_name': 'Team sword' },
                },
              },
            ],
          },
        ],
      },
      {
        type: 'border',
        size: 5000,
        centre: [0, 0],
        shrink: { to: 50, seconds: 600, after_seconds: 300 },
      },
      { type: 'kit_on', start: 'mygame:start', respawn: 'mygame:respawn' },
    ],
  },
  'msm:kit': {
    name: 'Fighter',
    items: [
      {
        item: 'minecraft:iron_sword',
        count: 1,
        slot: 'hotbar.0',
        components: { 'minecraft:unbreakable': {} },
      },
      { item: 'minecraft:cooked_beef', count: 16 },
    ],
    armour: {
      head: { item: 'minecraft:iron_helmet' },
      chest: { item: 'minecraft:iron_chestplate' },
      legs: { item: 'minecraft:iron_leggings' },
      feet: { item: 'minecraft:iron_boots', count: 1 },
    },
    off_hand: { item: 'minecraft:shield' },
    effects: [{ effect: 'minecraft:speed', seconds: 60, amplifier: 1, hide_particles: true }],
    clear_first: true,
  },
  'msm:story': {
    name: 'The lost key',
    tab: {
      title: 'The lost key',
      description: 'A short story in this map',
      icon: 'minecraft:writable_book',
      background: 'minecraft:gui/advancements/backgrounds/stone',
    },
    start: 'first_join',
    people: [
      {
        id: 'anna',
        name: 'Anna',
        look: 'villager',
        at: [-15, -60, 45],
        lines: ['Someone took the key to the old tower.', 'Will you look?'],
      },
      {
        id: 'guard',
        name: 'Guard',
        look: 'mob',
        mob: 'minecraft:pillager',
        at: [0, 64, 0],
        lines: [],
      },
    ],
    steps: [
      {
        id: 'talk',
        title: 'Talk to Anna',
        description: 'She is by the well.',
        hidden: false,
        when: { type: 'talks_to', person: 'anna' },
        does: [
          { type: 'say', lines: ['Anna points north.'] },
          { type: 'dialog', dialog: 'mygame:anna' },
        ],
        toast: true,
        announce: false,
      },
      {
        id: 'tower',
        title: 'Climb the tower',
        description: 'North of the village.',
        hidden: false,
        after: 'talk',
        when: { type: 'enters_area', area: 'mygame:tower' },
        does: [
          { type: 'teleport', at: [0, 100, 0] },
          { type: 'start_timer', timer: 'mygame:climb' },
          { type: 'place_building', structure: 'mygame:bridge', at: [4, 64, 4] },
        ],
        toast: false,
        announce: false,
      },
      {
        id: 'key',
        title: 'Find the key',
        description: 'A secret step.',
        hidden: true,
        after: 'tower',
        when: { type: 'has_item', item: 'minecraft:tripwire_hook', custom_data: '{my_key:1b}' },
        does: [
          { type: 'give', kit: 'mygame:explorer' },
          { type: 'give', item: 'minecraft:bread', count: 4 },
        ],
        toast: true,
        announce: false,
      },
      {
        id: 'guard',
        title: 'Beat the guard',
        description: 'The end of the story.',
        hidden: false,
        after: 'key',
        when: { type: 'defeats', entity_type: 'minecraft:pillager', count: 1 },
        does: [
          { type: 'run_function', function: 'mygame:story/end' },
          { type: 'experience', amount: 50 },
          { type: 'loot', loot_table: 'mygame:story_reward' },
        ],
        toast: true,
        announce: true,
      },
      {
        id: 'epilogue',
        title: 'Home again',
        description: 'Back where it began.',
        hidden: false,
        after: 'guard',
        when: { type: 'finishes_step', step: 'guard' },
        does: [],
        toast: false,
        announce: false,
      },
    ],
    repeatable: true,
  },
  'msm:main_lobby': {
    name: 'Game night',
    spawn: [0, 64, 0],
    area: 'mygame:main_lobby',
    building: { structure: 'mygame:main_lobby', at: [-8, 63, -8] },
    games: [
      {
        game: 'mygame:spleef',
        name: 'Snow fight',
        icon: 'minecraft:snowball',
        pad: 'mygame:spleef_pad',
      },
      { game: 'mygame:parkour', icon: 'minecraft:feather', pad: 'mygame:parkour_pad' },
      { game: 'mygame:lifesteal', icon: 'minecraft:red_dye', pad: 'mygame:lifesteal_pad' },
    ],
    choose: 'menu',
    menu_item: { name: 'Choose a game', slot: 8 },
    vote_seconds: 30,
    after_round: 'next_in_order',
    board: { title: 'Game night' },
    welcome: 'Welcome to game night!',
  },
};

const KINDS = Object.keys(GAMES_REFS) as GamesKind[];

describe('games kinds format (ADR 0113 D2 to D7)', () => {
  it('resolves each schema reference to its games struct', () => {
    for (const kind of KINDS) {
      expect(GAMES_REFS[kind]).toBe(kind);
      expect(index.resolveSchemaRef(GAMES_REFS[kind]).kind).toBe('struct');
    }
    expect(index.resolveSchemaRef(MSM_SCHEMA_REFS.worldSetup)).toBe(
      index.resolve(MSM_TYPE_PATHS.worldSetup),
    );
  });

  it.each(KINDS)('%s accepts its smallest data', (kind) => {
    expect(errors(kind, MINIMAL[kind])).toEqual([]);
  });

  it.each(KINDS)('%s accepts every optional field', (kind) => {
    expect(errors(kind, FULL[kind])).toEqual([]);
  });

  it.each(KINDS)('%s refuses an unknown field', (kind) => {
    expect(errors(kind, { ...(MINIMAL[kind] as object), colour_of_sky: 1 })).toEqual([
      '/colour_of_sky schema.unknown-field',
    ]);
  });

  it('world_setup: refuses a missing world, an unknown world type and bad start positions', () => {
    const base = MINIMAL['msm:world_setup'] as Record<string, Json>;
    const { world: _world, ...noWorld } = base;
    expect(errors('msm:world_setup', noWorld)).toEqual(['/world schema.missing-field']);
    expect(
      errors('msm:world_setup', {
        ...base,
        world: { type: 'moon', nether: 'vanilla', end: 'void' },
      }),
    ).toEqual(['/world/type schema.invalid-enum']);
    expect(
      errors('msm:world_setup', { ...base, start: { structure: 'mygame:island', spawn: [0, 1] } }),
    ).toEqual(['/start/spawn schema.invalid-length']);
    expect(
      errors('msm:world_setup', {
        ...base,
        start: { structure: 'mygame:island', spawn: [0, 1, 0], when: 'later' },
      }),
    ).toEqual(['/start/when schema.invalid-enum']);
  });

  it('world_setup: refuses a negative spawn radius, a game rule text value and an empty kit count', () => {
    const base = MINIMAL['msm:world_setup'] as Record<string, Json>;
    expect(errors('msm:world_setup', { ...base, spawn_radius: -1 })).toEqual([
      '/spawn_radius schema.out-of-range',
    ]);
    expect(errors('msm:world_setup', { ...base, game_rules: { keep_inventory: 'yes' } })).toEqual([
      '/game_rules/keep_inventory schema.no-union-match',
    ]);
    expect(
      errors('msm:world_setup', {
        ...base,
        new_player: { items: [{ item: 'minecraft:dirt', count: 0 }] },
      }),
    ).toEqual(['/new_player/items/0/count schema.out-of-range']);
    expect(errors('msm:world_setup', { ...base, game_mode: 'hardcore' })).toEqual([
      '/game_mode schema.invalid-enum',
    ]);
  });

  it('one_block: refuses no phases, a zero weight and a chance above 1', () => {
    const base = MINIMAL['msm:one_block'] as Record<string, Json>;
    const phase = (base.phases as Json[])[0] as Record<string, Json>;
    expect(errors('msm:one_block', { ...base, phases: [] })).toEqual([
      '/phases schema.invalid-length',
    ]);
    expect(
      errors('msm:one_block', {
        ...base,
        phases: [{ ...phase, blocks: [{ block: 'minecraft:dirt', weight: 0 }] }],
      }),
    ).toEqual(['/phases/0/blocks/0/weight schema.out-of-range']);
    expect(errors('msm:one_block', { ...base, phases: [{ ...phase, mob_chance: 1.5 }] })).toEqual([
      '/phases/0/mob_chance schema.out-of-range',
    ]);
    expect(errors('msm:one_block', { ...base, phases: [{ ...phase, breaks: 0 }] })).toEqual([
      '/phases/0/breaks schema.out-of-range',
    ]);
  });

  it('team: refuses an unknown colour and a camel-case option it does not know', () => {
    const base = MINIMAL['msm:team'] as Record<string, Json>;
    expect(errors('msm:team', { ...base, colour: 'pink' })).toEqual([
      '/colour schema.invalid-enum',
    ]);
    expect(errors('msm:team', { ...base, name_tags: 'hide_for_other_teams' })).toEqual([
      '/name_tags schema.invalid-enum',
    ]);
    expect(errors('msm:team', { ...base, friendly_fire: 'no' })).toEqual([
      '/friendly_fire schema.type-mismatch',
    ]);
  });

  it('objective: refuses an unknown display slot and a fixed number format without its text', () => {
    const base = MINIMAL['msm:objective'] as Record<string, Json>;
    expect(errors('msm:objective', { ...base, display: 'sidebar.team.pink' })).toEqual([
      '/display schema.invalid-enum',
    ]);
    expect(errors('msm:objective', { ...base, number_format: { type: 'fixed' } })).toEqual([
      '/number_format/text schema.missing-field',
    ]);
    expect(errors('msm:objective', { ...base, number_format: { type: 'blank' } })).toEqual([]);
    expect(
      errors('msm:objective', { ...base, number_format: { type: 'fixed', text: '-' } }),
    ).toEqual([]);
    expect(errors('msm:objective', { ...base, criterion: '' })).toEqual([
      '/criterion schema.invalid-length',
    ]);
  });

  it('timer: takes 1 to 86,400 whole seconds', () => {
    const base = MINIMAL['msm:timer'] as Record<string, Json>;
    expect(errors('msm:timer', { ...base, seconds: 1 })).toEqual([]);
    expect(errors('msm:timer', { ...base, seconds: 0 })).toEqual(['/seconds schema.out-of-range']);
    expect(errors('msm:timer', { ...base, seconds: 86_401 })).toEqual([
      '/seconds schema.out-of-range',
    ]);
    expect(errors('msm:timer', { ...base, seconds: 1.5 })).toEqual(['/seconds schema.not-integer']);
    expect(errors('msm:timer', { ...base, colour: 'black' })).toEqual([
      '/colour schema.invalid-enum',
    ]);
  });

  it('area: refuses a missing corner and a reset with no structures', () => {
    const base = MINIMAL['msm:area'] as Record<string, Json>;
    const { to: _to, ...noTo } = base;
    expect(errors('msm:area', noTo)).toEqual(['/to schema.missing-field']);
    expect(errors('msm:area', { ...base, reset: { structures: [] } })).toEqual([
      '/reset/structures schema.invalid-length',
    ]);
    expect(errors('msm:area', { ...base, from: [0, 64.5, 0] })).toEqual([
      '/from/1 schema.not-integer',
    ]);
  });
});

/**
 * The cases of `msm:game` and `msm:kit` (ADR 0132 D1 to D3, B722): a valid and an invalid case
 * for each mechanic and each kind of win, played inside the smallest game. The field names are
 * the contract of the lowering (B724 to B726) and the Game Studio (B732).
 */
const gameWith = (extra: Record<string, Json>): Json => ({
  ...(MINIMAL['msm:game'] as Record<string, Json>),
  ...extra,
});

interface Case {
  readonly valid: Json;
  readonly invalid: Json;
  readonly error: string;
}

const MECHANIC_CASES: Record<string, Case> = {
  hearts: {
    valid: {
      type: 'hearts',
      start: 10,
      most: 20,
      per_kill: 1,
      at_zero: 'spectate',
      withdraw: false,
    },
    invalid: {
      type: 'hearts',
      start: 0,
      most: 20,
      per_kill: 1,
      at_zero: 'spectate',
      withdraw: false,
    },
    error: '/mechanics/0/start schema.out-of-range',
  },
  tracker: {
    valid: {
      type: 'tracker',
      holder: 'hunter',
      target: 'runner',
      every_seconds: 1,
      other_dimension: 'spin',
    },
    invalid: {
      type: 'tracker',
      holder: 'hunter',
      target: 'runner',
      every_seconds: 1,
      other_dimension: 'portal',
    },
    error: '/mechanics/0/other_dimension schema.invalid-enum',
  },
  head_start: {
    valid: { type: 'head_start', held: 'hunter', seconds: 30, blind: false },
    invalid: { type: 'head_start', held: 'hunter', seconds: 601, blind: false },
    error: '/mechanics/0/seconds schema.out-of-range',
  },
  elimination: {
    valid: { type: 'elimination', lives: 3, out: 'lobby', announce: false },
    invalid: { type: 'elimination', lives: 3, out: 'lobby' },
    error: '/mechanics/0/announce schema.missing-field',
  },
  fall_out: {
    valid: { type: 'fall_out', below_y: -20, action: 'out' },
    invalid: { type: 'fall_out', below_y: -20, action: 'sink' },
    error: '/mechanics/0/action schema.invalid-enum',
  },
  floor: {
    valid: {
      type: 'floor',
      area: 'mygame:floor',
      block: 'minecraft:snow_block',
      tool: 'minecraft:diamond_shovel',
      drops: false,
    },
    invalid: {
      type: 'floor',
      block: 'minecraft:snow_block',
      tool: 'minecraft:diamond_shovel',
      drops: false,
    },
    error: '/mechanics/0/area schema.missing-field',
  },
  team_base: {
    valid: {
      type: 'team_base',
      bases: [{ team: 'mygame:blue', bed: [0, 64, 0], spawn: [2, 64, 0] }],
      respawn_seconds: 0,
    },
    invalid: { type: 'team_base', bases: [], respawn_seconds: 0 },
    error: '/mechanics/0/bases schema.invalid-length',
  },
  generators: {
    valid: {
      type: 'generators',
      generators: [{ at: [0, 64, 0], item: 'minecraft:emerald', every_seconds: 30, cap: 4 }],
    },
    invalid: {
      type: 'generators',
      generators: [{ at: [0, 64, 0], item: 'minecraft:emerald', every_seconds: 30, cap: 65 }],
    },
    error: '/mechanics/0/generators/0/cap schema.out-of-range',
  },
  shop: {
    valid: {
      type: 'shop',
      shops: [
        {
          name: 'Shop',
          at: [0, 64, 0],
          way: 'menu',
          offers: [
            {
              cost: { item: 'minecraft:gold_ingot', count: 2 },
              gives: { item: 'minecraft:white_wool', count: 16 },
            },
          ],
        },
      ],
    },
    invalid: {
      type: 'shop',
      shops: [{ name: 'Shop', at: [0, 64, 0], way: 'menu', offers: [] }],
    },
    error: '/mechanics/0/shops/0/offers schema.invalid-length',
  },
  border: {
    valid: { type: 'border', size: 200 },
    invalid: { type: 'border', size: 200, centre: [0, 64, 0] },
    error: '/mechanics/0/centre schema.invalid-length',
  },
  kit_on: {
    valid: { type: 'kit_on', start: 'mygame:fighter' },
    invalid: { type: 'kit_on', start: '' },
    error: '/mechanics/0/start schema.invalid-length',
  },
  // Batch 2's mechanics (B741; the B740 spike's K22 to K28).
  start_spots: {
    valid: {
      type: 'start_spots',
      spots: [
        { at: [0, 100, 0], island: 'mygame:island', island_at: [-3, 96, -3] },
        { at: [40, 100, 0] },
      ],
      per: 'player',
    },
    invalid: { type: 'start_spots', spots: [], per: 'player' },
    error: '/mechanics/0/spots schema.invalid-length',
  },
  loot_refill: {
    valid: {
      type: 'loot_refill',
      chests: [{ at: [0, 64, 0], loot_table: 'mygame:chest' }],
      areas: [{ area: 'mygame:arena', loot_table: 'mygame:chest' }],
      every_seconds: 120,
      keep_loaded: true,
    },
    invalid: { type: 'loot_refill', every_seconds: 5, keep_loaded: true },
    error: '/mechanics/0/every_seconds schema.out-of-range',
  },
  grace: {
    valid: { type: 'grace', seconds: 60 },
    invalid: { type: 'grace', seconds: 0 },
    error: '/mechanics/0/seconds schema.out-of-range',
  },
  healing: {
    valid: { type: 'healing', natural: false, under_names: true, in_list: true },
    invalid: { type: 'healing', natural: false, under_names: true },
    error: '/mechanics/0/in_list schema.missing-field',
  },
  vanishing_floor: {
    valid: {
      type: 'vanishing_floor',
      floors: ['mygame:top', 'mygame:bottom'],
      block: 'minecraft:white_wool',
      delay_ticks: 6,
      falling: false,
    },
    invalid: {
      type: 'vanishing_floor',
      floors: ['mygame:top'],
      block: 'minecraft:white_wool',
      delay_ticks: 0,
      falling: false,
    },
    error: '/mechanics/0/delay_ticks schema.out-of-range',
  },
  checkpoints: {
    valid: {
      type: 'checkpoints',
      checkpoints: [
        { from: [0, 64, 0], to: [1, 66, 2], spawn: [0, 64, 1] },
        { from: [10, 64, 0], to: [11, 66, 2] },
      ],
      finish: { from: [20, 64, 0], to: [21, 66, 2] },
      fall: { from: [-10, 40, -10], to: [30, 50, 10] },
      back: ['fall', 'death', 'item', 'trigger'],
      back_item: 'minecraft:carrot_on_a_stick',
      keep_best: true,
    },
    invalid: {
      type: 'checkpoints',
      checkpoints: [{ from: [0, 64, 0], to: [1, 66, 2] }],
      finish: { from: [20, 64, 0], to: [21, 66, 2] },
      back: ['swim'],
      keep_best: true,
    },
    error: '/mechanics/0/back/0 schema.invalid-enum',
  },
  secret_roles: {
    valid: {
      type: 'secret_roles',
      roles: ['murderer', 'detective'],
      titles: [
        { role: 'murderer', title: 'Murderer', subtitle: 'Take everyone out unseen' },
        { role: 'detective', title: 'Detective' },
      ],
      quiet: true,
      at_death: 'keep',
    },
    invalid: {
      type: 'secret_roles',
      roles: ['murderer'],
      titles: [],
      quiet: true,
      at_death: 'drop',
    },
    error: '/mechanics/0/at_death schema.invalid-enum',
  },
  disguise: {
    valid: {
      type: 'disguise',
      role: 'hider',
      as: 'block',
      block: 'minecraft:oak_leaves',
      block_state: { persistent: 'true' },
      found_by: ['hit', 'use', 'arrow', 'body_hit'],
      when_found: 'seeker',
      seeker_role: 'seeker',
    },
    invalid: {
      type: 'disguise',
      role: 'hider',
      as: 'block',
      block: 'minecraft:oak_leaves',
      found_by: [],
      when_found: 'out',
    },
    error: '/mechanics/0/found_by schema.invalid-length',
  },
  plots: {
    valid: {
      type: 'plots',
      origin: [0, -61, 0],
      size: 16,
      height: 22,
      count: 8,
      per_row: 4,
      gap: 4,
      rewall_seconds: 10,
      move_back: true,
      reset_between_rounds: true,
    },
    invalid: {
      type: 'plots',
      origin: [0, -61, 0],
      size: 2,
      height: 22,
      count: 8,
      per_row: 4,
      gap: 4,
      rewall_seconds: 10,
      move_back: true,
      reset_between_rounds: true,
    },
    error: '/mechanics/0/size schema.out-of-range',
  },
  themes: {
    valid: {
      type: 'themes',
      themes: [
        { name: 'A castle', weight: 3 },
        { name: 'A ship', weight: 1 },
      ],
      show_title: true,
    },
    invalid: { type: 'themes', themes: [{ name: '', weight: 1 }], show_title: true },
    error: '/mechanics/0/themes/0/name schema.invalid-length',
  },
  voting: {
    valid: { type: 'voting', highest: 5, seconds_per_plot: 20, skip_own: true },
    invalid: { type: 'voting', highest: 11, seconds_per_plot: 20, skip_own: true },
    error: '/mechanics/0/highest schema.out-of-range',
  },
  // Batch 3's mechanics (B881).
  flag: {
    valid: {
      type: 'flag',
      flags: [
        { team: 'mygame:red', at: [-40, 65, 0], base: 'mygame:red_base' },
        { team: 'mygame:blue', at: [40, 65, 0], base: 'mygame:blue_base' },
      ],
      worn: true,
      glows: true,
      home_after_seconds: 15,
      teammate_returns: true,
      needs_own_flag_home: true,
      captures: 'mygame:captures',
    },
    invalid: {
      type: 'flag',
      flags: [{ team: 'mygame:red', at: [-40, 65, 0], base: 'mygame:red_base' }],
      worn: true,
      glows: true,
      home_after_seconds: 15,
      teammate_returns: true,
      needs_own_flag_home: true,
      captures: 'mygame:captures',
    },
    error: '/mechanics/0/flags schema.invalid-length',
  },
  hill: {
    valid: {
      type: 'hill',
      hills: ['mygame:hill_a', 'mygame:hill_b', 'mygame:hill_c'],
      points: 'mygame:points',
      points_per_second: 1,
      contested: 'nobody',
      by: 'teams',
      move_seconds: 60,
    },
    invalid: {
      type: 'hill',
      hills: ['mygame:hill_a'],
      points: 'mygame:points',
      points_per_second: 1,
      contested: 'whoever',
      by: 'teams',
    },
    error: '/mechanics/0/contested schema.invalid-enum',
  },
  series: {
    valid: { type: 'series', best_of: 3, by: 'players', seconds_between: 5, winner_stays: false },
    invalid: { type: 'series', best_of: 9, by: 'players', seconds_between: 5, winner_stays: false },
    error: '/mechanics/0/best_of schema.out-of-range',
  },
  kit_choice: {
    valid: {
      type: 'kit_choice',
      kits: [
        { kit: 'mygame:sword', name: 'Sword', icon: 'minecraft:iron_sword' },
        { kit: 'mygame:bow', icon: 'minecraft:bow' },
      ],
      when: 'each_round',
      default_kit: 'mygame:sword',
      choose_seconds: 15,
    },
    invalid: {
      type: 'kit_choice',
      kits: [
        { kit: 'mygame:sword', icon: 'minecraft:iron_sword' },
        { kit: 'mygame:bow', icon: 'minecraft:bow' },
      ],
      when: 'each_round',
      choose_seconds: 15,
    },
    error: '/mechanics/0/default_kit schema.missing-field',
  },
  mines: {
    valid: {
      type: 'mines',
      mines: [
        {
          name: 'Mine A',
          area: 'mygame:mine_a',
          blocks: [
            { block: 'minecraft:stone', weight: 85 },
            { block: 'minecraft:coal_ore', weight: 10 },
            { block: 'minecraft:iron_ore', weight: 5 },
          ],
          refill_seconds: 300,
          refill_share: 50,
          exit: [0, 65, -20],
          least_rank: 'a',
        },
      ],
    },
    invalid: {
      type: 'mines',
      mines: [
        {
          name: 'Mine A',
          area: 'mygame:mine_a',
          blocks: [{ block: 'minecraft:stone', weight: 85 }],
          refill_seconds: 10,
          exit: [0, 65, -20],
        },
      ],
    },
    error: '/mechanics/0/mines/0/refill_seconds schema.out-of-range',
  },
  selling: {
    valid: {
      type: 'selling',
      prices: [
        { item: 'minecraft:cobblestone', price: 1 },
        { item: 'minecraft:coal', price: 4 },
      ],
      money: 'mygame:money',
      ways: ['trigger', 'area', 'person'],
      area: 'mygame:sell',
      person: [0, 65, -10],
      shows: ['sidebar', 'action_bar'],
    },
    invalid: {
      type: 'selling',
      prices: [{ item: 'minecraft:cobblestone', price: 1 }],
      money: 'mygame:money',
      ways: ['shout'],
      shows: [],
    },
    error: '/mechanics/0/ways/0 schema.invalid-enum',
  },
  ranks: {
    valid: {
      type: 'ranks',
      ranks: [
        { id: 'a', name: 'Rank A', price: 0, colour: 'gray' },
        { id: 'b', name: 'Rank B', price: 150, colour: 'aqua', kit: 'mygame:miner' },
        { id: 'free', name: 'Free', price: 1000, colour: 'gold' },
      ],
      last: 'free',
      free_at: [100, 65, 100],
    },
    invalid: {
      type: 'ranks',
      ranks: [{ id: 'a', name: 'Rank A', price: 0, colour: 'gray' }],
      last: 'nothing',
    },
    error: '/mechanics/0/ranks schema.invalid-length',
  },
  own_islands: {
    valid: {
      type: 'own_islands',
      island: 'mygame:island',
      per: 'player',
      origin: [1000, 100, 1000],
      step: 1000,
      columns: 8,
      spawn: [3, 4, 3],
      home: true,
    },
    invalid: {
      type: 'own_islands',
      island: 'mygame:island',
      per: 'everyone',
      origin: [1000, 100, 1000],
      step: 1000,
      columns: 8,
      spawn: [3, 4, 3],
      home: true,
    },
    error: '/mechanics/0/per schema.invalid-enum',
  },
};

const WIN_CASES: Record<string, Case> = {
  last_standing: {
    valid: { type: 'last_standing', by: 'players' },
    invalid: { type: 'last_standing', by: 'everyone' },
    error: '/round/win/0/by schema.invalid-enum',
  },
  role_dies: {
    valid: { type: 'role_dies', role: 'runner', winner: 'hunter' },
    invalid: { type: 'role_dies', role: 'runner' },
    error: '/round/win/0/winner schema.missing-field',
  },
  advancement: {
    valid: { type: 'advancement', advancement: 'minecraft:end/kill_dragon' },
    invalid: { type: 'advancement' },
    error: '/round/win/0/advancement schema.missing-field',
  },
  score_target: {
    valid: { type: 'score_target', objective: 'mygame:points', target: 10, by: 'teams' },
    invalid: { type: 'score_target', objective: 'mygame:points', target: 0, by: 'teams' },
    error: '/round/win/0/target schema.out-of-range',
  },
  timer_ends: {
    valid: { type: 'timer_ends', winner: 'still_in' },
    invalid: { type: 'timer_ends', winner: 'whoever' },
    error: '/round/win/0/winner schema.invalid-enum',
  },
  // Batch 2's wins (B741).
  first_to_finish: {
    valid: { type: 'first_to_finish' },
    invalid: { type: 'first_to_finish', by: 'players' },
    error: '/round/win/0/by schema.unknown-field',
  },
  most_points: {
    valid: { type: 'most_points', objective: 'mygame:votes', by: 'players' },
    invalid: { type: 'most_points', by: 'players' },
    error: '/round/win/0/objective schema.missing-field',
  },
};

describe('game and kit format (ADR 0132 D1 to D3)', () => {
  const round = (MINIMAL['msm:game'] as Record<string, Json>).round as Record<string, Json>;
  const roundWith = (extra: Record<string, Json>): Json =>
    gameWith({ round: { ...round, ...extra } });

  it('has a case for every mechanic and every kind of win the schema knows', () => {
    const enumValues = (path: string): string[] => {
      const node = index.resolve(path);
      return node.kind === 'enum' ? node.values.map((v) => String(v.value)).sort() : [];
    };
    // Batch 1's mechanics are `MechanicType`, batch 2's `MoreMechanicType` (B741) and batch 3's
    // `Batch3MechanicType` (B881), kept apart so that the AI helper's topic names the earlier
    // lists until the later ones are offered.
    expect(Object.keys(MECHANIC_CASES).sort()).toEqual(
      [
        ...enumValues('::msm::games::MechanicType'),
        ...enumValues('::msm::games::MoreMechanicType'),
        ...enumValues('::msm::games::Batch3MechanicType'),
      ].sort(),
    );
    expect(Object.keys(WIN_CASES).sort()).toEqual(enumValues('::msm::games::WinType'));
  });

  it.each(Object.entries(MECHANIC_CASES))('mechanic %s: a valid and an invalid case', (_, c) => {
    expect(errors('msm:game', gameWith({ mechanics: [c.valid] }))).toEqual([]);
    expect(errors('msm:game', gameWith({ mechanics: [c.invalid] }))).toEqual([c.error]);
  });

  it.each(Object.entries(WIN_CASES))('win %s: a valid and an invalid case', (_, c) => {
    expect(errors('msm:game', roundWith({ win: [c.valid] }))).toEqual([]);
    expect(errors('msm:game', roundWith({ win: [c.invalid] }))).toEqual([c.error]);
  });

  it('refuses an unknown mechanic, game type and round start', () => {
    // Since B741 a mechanic's type is one of two enums (batch 1's and batch 2's), so an unknown
    // one matches neither.
    expect(errors('msm:game', gameWith({ mechanics: [{ type: 'jetpacks' }] }))).toEqual([
      '/mechanics/0/type schema.no-union-match',
      '/mechanics/0/type schema.unknown-dispatch-key',
    ]);
    expect(errors('msm:game', gameWith({ type: 'tag' }))).toEqual(['/type schema.invalid-enum']);
    expect(errors('msm:game', roundWith({ start: 'whenever' }))).toEqual([
      '/round/start schema.invalid-enum',
    ]);
    expect(errors('msm:game', roundWith({ countdown: 601 }))).toEqual([
      '/round/countdown schema.out-of-range',
    ]);
  });

  it('takes a role count as a number or rest', () => {
    const role = { id: 'seeker', name: 'Seeker', count: 2 };
    expect(errors('msm:game', gameWith({ roles: [role] }))).toEqual([]);
    expect(errors('msm:game', gameWith({ roles: [{ ...role, count: 'rest' }] }))).toEqual([]);
    expect(errors('msm:game', gameWith({ roles: [{ ...role, count: 'all' }] }))).toEqual([
      '/roles/0/count schema.no-union-match',
    ]);
    expect(errors('msm:game', gameWith({ roles: [{ ...role, count: 0 }] }))).toEqual([
      '/roles/0/count schema.out-of-range',
    ]);
  });

  it('refuses a lobby without its spawn and a player count above 100', () => {
    expect(errors('msm:game', gameWith({ lobby: { teams: 'none' } }))).toEqual([
      '/lobby/spawn schema.missing-field',
    ]);
    expect(errors('msm:game', gameWith({ players: { min: 1, max: 101 } }))).toEqual([
      '/players/max schema.out-of-range',
    ]);
  });

  it("lobby: takes batch 2's team areas, ready and board, and refuses bad ones (B741)", () => {
    const lobby = { spawn: [0, 100, 0], teams: 'pick' };
    const full = {
      ...lobby,
      team_areas: [
        { team: 'mygame:red', area: 'mygame:red_pad' },
        { team: 'mygame:blue', area: 'mygame:blue_pad' },
      ],
      ready: { by: 'trigger', needed: 'count', count: 4 },
      board: { objective: 'mygame:best', shows: 'time', slot: 'sidebar' },
    };
    expect(errors('msm:game', gameWith({ lobby: full }))).toEqual([]);
    expect(errors('msm:game', gameWith({ lobby: { ...lobby, team_areas: [] } }))).toEqual([
      '/lobby/team_areas schema.invalid-length',
    ]);
    expect(
      errors('msm:game', gameWith({ lobby: { ...lobby, ready: { by: 'sign', needed: 'all' } } })),
    ).toEqual(['/lobby/ready/by schema.invalid-enum']);
    expect(
      errors(
        'msm:game',
        gameWith({ lobby: { ...lobby, board: { objective: 'mygame:best', shows: 'time' } } }),
      ),
    ).toEqual(['/lobby/board/slot schema.missing-field']);
  });

  it("border: takes batch 2's damage and warning, and refuses bad ones (B741)", () => {
    const border = { type: 'border', size: 200 };
    const full = {
      ...border,
      damage: { amount: 1, buffer: 0 },
      warning: { distance: 3, seconds: 10 },
    };
    expect(errors('msm:game', gameWith({ mechanics: [full] }))).toEqual([]);
    expect(
      errors(
        'msm:game',
        gameWith({ mechanics: [{ ...border, damage: { amount: -1, buffer: 0 } }] }),
      ),
    ).toEqual(['/mechanics/0/damage/amount schema.out-of-range']);
    expect(
      errors('msm:game', gameWith({ mechanics: [{ ...border, warning: { seconds: 4000 } }] })),
    ).toEqual(['/mechanics/0/warning/seconds schema.out-of-range']);
  });

  it("takes batch 3's behind and keeps, and refuses bad ones (B881)", () => {
    expect(
      errors('msm:game', gameWith({ behind: 'mygame:main_lobby', keeps: ['border', 'summoned'] })),
    ).toEqual([]);
    expect(errors('msm:game', gameWith({ behind: '' }))).toEqual(['/behind schema.invalid-length']);
    expect(errors('msm:game', gameWith({ keeps: ['hearts'] }))).toEqual([
      '/keeps/0 schema.invalid-enum',
    ]);
    expect(errors('msm:game', gameWith({ keeps: [] }))).toEqual(['/keeps schema.invalid-length']);
  });

  it('kit: refuses a stack of none, an unknown armour slot and a missing clear_first', () => {
    const base = MINIMAL['msm:kit'] as Record<string, Json>;
    expect(errors('msm:kit', { ...base, items: [{ item: 'minecraft:stone', count: 0 }] })).toEqual([
      '/items/0/count schema.out-of-range',
    ]);
    expect(
      errors('msm:kit', { ...base, armour: { body: { item: 'minecraft:diamond_horse_armor' } } }),
    ).toEqual(['/armour/body schema.unknown-field']);
    const { clear_first: _clear, ...noClear } = base;
    expect(errors('msm:kit', noClear)).toEqual(['/clear_first schema.missing-field']);
  });
});

describe('Paper settings of a game (ADR 0134 D5, D10, B785)', () => {
  const valid = (type: string): Record<string, Json> =>
    structuredClone((MECHANIC_CASES[type] as Case).valid) as Record<string, Json>;

  it("takes the game's three settings and the copied play area, and refuses bad ones", () => {
    const onPaper = {
      protect_blocks: true,
      no_death_screen: false,
      fresh_world: true,
      play_from: [-10, 60, -10],
      play_to: [10, 80, 10],
    };
    expect(errors('msm:game', gameWith({ on_paper: onPaper }))).toEqual([]);
    expect(errors('msm:game', gameWith({ on_paper: {} }))).toEqual([]);
    expect(errors('msm:game', gameWith({ on_paper: { protect_blocks: 'yes' } }))).toEqual([
      '/on_paper/protect_blocks schema.type-mismatch',
    ]);
    expect(errors('msm:game', gameWith({ on_paper: { chest_menu: true } }))).toEqual([
      '/on_paper/chest_menu schema.unknown-field',
    ]);
    expect(errors('msm:game', gameWith({ on_paper: { play_from: [0, 64] } }))).toEqual([
      '/on_paper/play_from schema.invalid-length',
    ]);
  });

  it('takes a real time ban on hearts and refuses another setting there', () => {
    const hearts = { ...valid('hearts'), at_zero: 'kept_out', kept_out_seconds: 60 };
    expect(
      errors(
        'msm:game',
        gameWith({ mechanics: [{ ...hearts, on_paper: { real_time_ban: true } }] }),
      ),
    ).toEqual([]);
    expect(
      errors('msm:game', gameWith({ mechanics: [{ ...hearts, on_paper: { chest_menu: true } }] })),
    ).toEqual(['/mechanics/0/on_paper/chest_menu schema.unknown-field']);
  });

  it('takes a chest menu on a shop and on the kit choice', () => {
    const shop = valid('shop');
    const shops = shop.shops as Record<string, Json>[];
    shops[0] = { ...(shops[0] as Record<string, Json>), on_paper: { chest_menu: true } };
    expect(errors('msm:game', gameWith({ mechanics: [shop] }))).toEqual([]);
    const kits = { ...valid('kit_choice'), on_paper: { chest_menu: true } };
    expect(errors('msm:game', gameWith({ mechanics: [kits] }))).toEqual([]);
    expect(
      errors('msm:game', gameWith({ mechanics: [{ ...kits, on_paper: { chest_menu: 1 } }] })),
    ).toEqual(['/mechanics/0/on_paper/chest_menu schema.type-mismatch']);
  });
});

/** A step of the smallest story with `extra` fields (B741). */
const storyWith = (step: Record<string, Json>, extra: Record<string, Json> = {}): Json => {
  const base = MINIMAL['msm:story'] as Record<string, Json>;
  const first = (base.steps as Record<string, Json>[])[0] as Record<string, Json>;
  return { ...base, ...extra, steps: [{ ...first, ...step }] };
};

describe('story format (ADR 0132 D4, B741)', () => {
  it('has a valid case for every kind of when and does the schema knows', () => {
    const enumValues = (path: string): string[] => {
      const node = index.resolve(path);
      return node.kind === 'enum' ? node.values.map((v) => String(v.value)).sort() : [];
    };
    const steps = (
      FULL['msm:story'] as { steps: { when: { type: string }; does: { type: string }[] }[] }
    ).steps;
    expect([...new Set(steps.map((step) => step.when.type))].sort()).toEqual(
      enumValues('::msm::games::StoryWhenType').filter((type) => type !== 'given'),
    );
    expect([...new Set(steps.flatMap((step) => step.does.map((one) => one.type)))].sort()).toEqual(
      enumValues('::msm::games::StoryDoesType'),
    );
  });

  it('refuses a story with no steps, an unknown start and a step without its when', () => {
    expect(errors('msm:story', { ...(MINIMAL['msm:story'] as object), steps: [] })).toEqual([
      '/steps schema.invalid-length',
    ]);
    expect(errors('msm:story', { ...(MINIMAL['msm:story'] as object), start: 'dawn' })).toEqual([
      '/start schema.invalid-enum',
    ]);
    const base = MINIMAL['msm:story'] as { steps: Record<string, Json>[] };
    const { when: _when, ...noWhen } = base.steps[0] as Record<string, Json>;
    expect(errors('msm:story', { ...base, steps: [noWhen] })).toEqual([
      '/steps/0/when schema.missing-field',
    ]);
  });

  it('refuses an unknown when, a when without its field and a does out of range', () => {
    expect(errors('msm:story', storyWith({ when: { type: 'sings' } }))).toEqual([
      '/steps/0/when/type schema.invalid-enum',
      '/steps/0/when/type schema.unknown-dispatch-key',
    ]);
    expect(errors('msm:story', storyWith({ when: { type: 'talks_to' } }))).toEqual([
      '/steps/0/when/person schema.missing-field',
    ]);
    expect(errors('msm:story', storyWith({ does: [{ type: 'experience', amount: 0 }] }))).toEqual([
      '/steps/0/does/0/amount schema.out-of-range',
    ]);
    expect(errors('msm:story', storyWith({ does: [{ type: 'say', lines: [] }] }))).toEqual([
      '/steps/0/does/0/lines schema.invalid-length',
    ]);
  });

  it('refuses a step id that is too long and a person with an unknown look', () => {
    expect(errors('msm:story', storyWith({ id: 'x'.repeat(33) }))).toEqual([
      '/steps/0/id schema.invalid-length',
    ]);
    expect(
      errors(
        'msm:story',
        storyWith(
          {},
          { people: [{ id: 'anna', name: 'Anna', look: 'ghost', at: [0, 64, 0], lines: [] }] },
        ),
      ),
    ).toEqual(['/people/0/look schema.invalid-enum']);
  });
});

describe('main lobby format (ADR 0132 D10, B881)', () => {
  const base = MINIMAL['msm:main_lobby'] as Record<string, Json>;
  const games = base.games as Json[];

  it('takes two to twelve games and refuses one or thirteen', () => {
    expect(errors('msm:main_lobby', { ...base, games: [games[0] as Json] })).toEqual([
      '/games schema.invalid-length',
    ]);
    const thirteen = Array.from({ length: 13 }, (_, i) => ({
      game: `mygame:game_${i}`,
      icon: 'minecraft:stone',
    }));
    expect(errors('msm:main_lobby', { ...base, games: thirteen })).toEqual([
      '/games schema.invalid-length',
    ]);
  });

  it('refuses an unknown way to choose, a game without its icon and a bad menu slot', () => {
    expect(errors('msm:main_lobby', { ...base, choose: 'dice' })).toEqual([
      '/choose schema.invalid-enum',
    ]);
    expect(
      errors('msm:main_lobby', { ...base, games: [{ game: 'mygame:spleef' }, games[1] as Json] }),
    ).toEqual(['/games/0/icon schema.missing-field']);
    expect(
      errors('msm:main_lobby', { ...base, choose: 'menu', menu_item: { name: 'Games', slot: 9 } }),
    ).toEqual(['/menu_item/slot schema.out-of-range']);
    expect(errors('msm:main_lobby', { ...base, vote_seconds: 1 })).toEqual([
      '/vote_seconds schema.out-of-range',
    ]);
    const { after_round: _after, ...noAfter } = base;
    expect(errors('msm:main_lobby', noAfter)).toEqual(['/after_round schema.missing-field']);
  });
});

describe('vanilla overlay (synthetic export)', () => {
  const symbolsWith = (members: Record<string, unknown>): VanillaMcdocSymbols =>
    ({
      ref: 'x',
      mcdoc: {
        '::java::Vanilla': {
          kind: 'struct',
          fields: [{ kind: 'pair', key: 'salt', type: { kind: 'int' } }],
        },
      },
      dispatchers: { 'minecraft:structure_placement': members },
    }) as unknown as VanillaMcdocSymbols;

  it('adds dimension_origin to a vanilla dispatcher that lacks it', () => {
    const synthetic = createSchemaIndex(
      symbolsWith({ random_spread: { kind: 'reference', path: '::java::Vanilla' } }),
      { mcVersion: '1.0' },
    );
    expect(synthetic.dispatcherKeys('minecraft:structure_placement')).toEqual([
      'dimension_origin',
      'random_spread',
    ]);
    const member = synthetic.dispatch('minecraft:structure_placement', 'dimension_origin');
    expect(member?.kind).toBe('struct');
    expect(member?.kind === 'struct' ? member.fields : undefined).toEqual([]);
  });

  it('lets the vanilla export win when it has the member itself', () => {
    const synthetic = createSchemaIndex(
      symbolsWith({ dimension_origin: { kind: 'reference', path: '::java::Vanilla' } }),
      { mcVersion: '1.0' },
    );
    expect(synthetic.dispatch('minecraft:structure_placement', 'dimension_origin')).toBe(
      synthetic.resolve('::java::Vanilla'),
    );
  });
});

/**
 * The vendored exports of every built-in target (`packages/targets/mc-<version>/`), read by
 * path: this package cannot depend on `@msm/targets`.
 */
const TARGETS_DIR = new URL('../../targets/', import.meta.url);
const TARGETS: (readonly [string, string])[] = readdirSync(TARGETS_DIR)
  .filter((name) => name.startsWith('mc-'))
  .sort()
  .map((name) => [name.slice('mc-'.length), `${name}/vendor/vanilla-mcdoc/symbols.json`] as const);

const indexFor = (mcVersion: string, path: string): SchemaIndex =>
  createSchemaIndex(
    parseVanillaMcdocSymbols(JSON.parse(readFileSync(new URL(path, TARGETS_DIR), 'utf8'))),
    { mcVersion },
  );

/** Every `unsupported` node reachable from `root` (as the targets' coverage test walks). */
function unsupportedUnder(root: SchemaNode): string[] {
  const seen = new Set<SchemaNode>();
  const found: string[] = [];
  const stack: SchemaNode[] = [root];
  while (stack.length > 0) {
    const node = stack.pop() as SchemaNode;
    if (seen.has(node)) continue;
    seen.add(node);
    switch (node.kind) {
      case 'unsupported':
        found.push(`${node.rawKind}: ${node.reason}`);
        break;
      case 'struct':
        for (const field of node.fields) {
          stack.push(field.type);
          if (field.keyType) stack.push(field.keyType);
        }
        stack.push(...node.spreads);
        break;
      case 'list':
        stack.push(node.item);
        break;
      case 'tuple':
        stack.push(...node.items);
        break;
      case 'union':
        stack.push(...node.members);
        break;
      case 'reference':
        stack.push(node.resolve());
        break;
      case 'dispatcher':
        for (const key of node.keys()) {
          const member = node.dispatch(key);
          if (member) stack.push(member);
        }
        break;
      default:
        break;
    }
  }
  return found;
}

it('finds the built-in targets', () => {
  expect(TARGETS.length).toBeGreaterThanOrEqual(2);
});

describe.each(TARGETS)('vanilla overlay and games kinds on %s', (mcVersion, path) => {
  const target = indexFor(mcVersion, path);
  const structureSet = target.resolveSchemaRef('resource:worldgen/structure_set');
  const errorsHere = (value: Json, node: SchemaNode) =>
    validateJson(value, node)
      .filter((p) => p.severity === 'error')
      .map((p) => `${p.path} ${p.code}`);

  it('lists dimension_origin beside the vendored placements', () => {
    expect(target.dispatcherKeys('minecraft:structure_placement')).toEqual(
      expect.arrayContaining(['concentric_rings', 'dimension_origin', 'random_spread']),
    );
    const member = target.dispatch('minecraft:structure_placement', 'dimension_origin');
    expect(member?.kind === 'struct' ? member.fields : undefined).toEqual([]);
  });

  it('validates a structure set placed once at the origin (B547, Y1)', () => {
    const set: Json = {
      structures: [{ structure: 'mygame:start', weight: 1 }],
      placement: { type: 'minecraft:dimension_origin' },
    };
    expect(errorsHere(set, structureSet)).toEqual([]);
    // The game ignores these keys; the form says they do nothing.
    expect(
      errorsHere(
        { ...(set as object), placement: { type: 'minecraft:dimension_origin', salt: 1 } },
        structureSet,
      ),
    ).toEqual(['/placement/salt schema.unknown-field']);
  });

  it('reaches no unsupported node from a structure set', () => {
    expect(unsupportedUnder(structureSet)).toEqual([]);
  });

  it("checks a kit's item components against the target's own", () => {
    const kit = target.resolveSchemaRef(MSM_SCHEMA_REFS.kit);
    const stack = { item: 'minecraft:stone', count: 1 };
    expect(
      errorsHere(
        {
          name: 'K',
          clear_first: false,
          items: [{ ...stack, components: { 'minecraft:max_stack_size': 16 } }],
        },
        kit,
      ),
    ).toEqual([]);
    expect(
      errorsHere(
        {
          name: 'K',
          clear_first: false,
          items: [{ ...stack, components: { 'minecraft:max_stack_size': 'lots' } }],
        },
        kit,
      ).length,
    ).toBeGreaterThan(0);
  });

  it.each(KINDS)('%s reaches no unsupported node and accepts its full data', (kind) => {
    const node = target.resolveSchemaRef(GAMES_REFS[kind]);
    expect(unsupportedUnder(node)).toEqual([]);
    expect(errorsHere(FULL[kind], node)).toEqual([]);
  });
});
