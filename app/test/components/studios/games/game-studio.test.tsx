// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * B732 (ADR 0132; plan section 12): the Game Studio through `ElementForm` over a command stack.
 * The Lifesteal set-up reads as the mock-up words it (a table of sections, labels and values);
 * each mechanic's section edits its part of the game; an edit to the hearts per kill changes the
 * live round's lines; the default view is in plain words with More options closed; with every
 * More options open, every field of the game's schema has a place (walked over the real mcdoc);
 * the hub's focus reaches a field kept in More options; the hub's Game and Lobby tabs show it.
 */
import {
  CommandStack,
  commands,
  type Element,
  type Json,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import gamesPlugin, {
  BORDER_2_LISTED,
  KEEPS_LISTED,
  LOBBY_2_LISTED,
  WIN_LISTED,
} from '@msm/plugin-games';
import { libraryStarters } from '@msm/plugin-library';
import { type SchemaNode, validateJson } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type ReactNode, useEffect, useReducer } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameTab } from '../../../../src/renderer/src/gamehub/tabs/GameTab';
import { LobbyTab } from '../../../../src/renderer/src/gamehub/tabs/LobbyTab';
import {
  type HubContextValue,
  HubProvider,
} from '../../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { ElementForm } from '../../../../src/renderer/src/studios/ElementForm';
import {
  MECHANIC_ORDER,
  mechanicContext,
  mechanicDefault,
} from '../../../../src/renderer/src/studios/games/game-sections/game-model';
import { MECHANIC_OFFERED } from '../../../../src/renderer/src/studios/games/game-sections/offered';
import type { SchemaContextState } from '../../../../src/renderer/src/studios/use-schema-context';
import { element } from '../../fixtures';
import { schemaIndex } from '../../forms/schemas';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../../lazy-chunks';
import { expectPlain } from '../../plain-sweep';
import { schemaState } from '../blocks-items/harness';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];
let schema: SchemaContextState;
let gameSchema: SchemaNode;
beforeAll(async () => {
  const index = await schemaIndex();
  schema = schemaState(bundle, index);
  gameSchema = index.resolve('::msm::games::Game');
  await preloadChunks(() => import('../../../../src/renderer/src/studios/games/GameStudio'));
}, PRELOAD_TIMEOUT_MS);
beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

const KINDS: ElementKind[] = [...(gamesPlugin.contributes.elementKinds ?? [])];
const kindOf = (id: string): ElementKind => {
  const kind = KINDS.find((entry) => entry.id === id);
  if (kind === undefined) throw new Error(`No kind ${id}.`);
  return kind;
};
const projectOf = (...elements: Element[]): Project => ({
  formatVersion: 1,
  name: 'Demo',
  targets: [],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'demo', elements, assets: [] }],
});

function Harness(props: {
  stack: CommandStack;
  id: ResourceLocation;
  focusPointer: string | null;
  onFocused(): void;
}) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  useEffect(() => props.stack.subscribe(() => rerender()), [props.stack]);
  const subject = props.stack.state.namespaces[0]?.elements.find((entry) => entry.id === props.id);
  if (subject === undefined) return null;
  return (
    <ElementForm
      project={props.stack.state}
      element={subject}
      kind={kindOf(subject.kind)}
      problems={[]}
      schema={schema}
      onChange={(pointer, value, options) =>
        props.stack.execute(commands.setElementValue(props.id, pointer, value, options ?? {}))
      }
      focusPointer={props.focusPointer}
      onFocused={props.onFocused}
    />
  );
}

function renderGame(
  game: Element,
  others: Element[] = [],
  options: { focusPointer?: string | null; wrap?: (form: ReactNode) => ReactNode } = {},
) {
  const stack = new CommandStack(projectOf(game, ...others));
  const onFocused = vi.fn();
  const form = (
    <Harness
      stack={stack}
      id={game.id}
      focusPointer={options.focusPointer ?? null}
      onFocused={onFocused}
    />
  );
  const view = render(options.wrap === undefined ? form : options.wrap(form));
  const data = () =>
    stack.state.namespaces[0]?.elements.find((entry) => entry.id === game.id)?.data as {
      [key: string]: Json;
    };
  return { stack, data, onFocused, view };
}

const find = (testId: string) =>
  screen.findByTestId(testId, {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });

const round = (win: Json): Json => ({
  kind: 'rounds',
  start: 'command',
  countdown: 0,
  win,
  after: 'stay',
});

/** Lifesteal as its starter makes it (B733 writes the starter; plan section 12's mock-up). */
const LIFESTEAL_DATA = {
  type: 'lifesteal',
  name: 'Lifesteal',
  players: { min: 2, max: 16 },
  round: round([{ type: 'last_standing', by: 'players' }]),
  mechanics: [
    {
      type: 'hearts',
      start: 10,
      most: 20,
      per_kill: 1,
      at_zero: 'spectate',
      heart_item: {
        item: 'minecraft:red_dye',
        name: 'Heart',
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
    { type: 'border', size: 5000 },
  ],
};
const lifesteal = () =>
  element('demo:lifesteal' as ResourceLocation, 'msm:game', structuredClone(LIFESTEAL_DATA));

const RED = element('demo:red' as ResourceLocation, 'msm:team', { name: 'Red', colour: 'red' });
const BLUE = element('demo:blue' as ResourceLocation, 'msm:team', { name: 'Blue', colour: 'blue' });
const FLOOR = element('demo:floor' as ResourceLocation, 'msm:area', {
  name: 'Floor',
  dimension: 'minecraft:overworld',
  from: [0, 64, 0],
  to: [15, 64, 15],
});
const FIGHTER = element('demo:fighter' as ResourceLocation, 'msm:kit', {
  name: 'Fighter',
  items: [{ item: 'minecraft:iron_sword', count: 1 }],
  clear_first: true,
});
const PIECES = [RED, BLUE, FLOOR, FIGHTER];

/** A game with every mechanic, role, lobby and win kind, and every optional field set. */
const FULL_DATA = {
  type: 'custom',
  name: 'Everything',
  dimension: 'minecraft:overworld',
  players: { min: 2, max: 16 },
  round: {
    kind: 'rounds',
    start: 'command',
    countdown: 10,
    length: 600,
    play_area: 'demo:floor',
    after: 'lobby',
    win: [
      { type: 'last_standing', by: 'players' },
      { type: 'role_dies', role: 'runner', winner: 'hunter' },
      { type: 'advancement', advancement: 'minecraft:story/mine_stone', role: 'runner' },
      { type: 'score_target', objective: 'demo:points', target: 10, by: 'teams' },
      {
        type: 'timer_ends',
        timer: 'demo:clock',
        winner: 'top_score',
        objective: 'demo:points',
        role: 'runner',
      },
      { type: 'timer_ends', winner: 'role', role: 'runner' },
    ],
  },
  lobby: {
    spawn: [0, 100, 0],
    area: 'demo:floor',
    building: { structure: 'demo:lobby', at: [0, 99, 0] },
    teams: 'pick',
  },
  roles: [
    { id: 'runner', name: 'Runner', count: 1, team: 'demo:red', kit: 'demo:fighter' },
    { id: 'hunter', name: 'Hunters', count: 'rest' },
  ],
  mechanics: [
    {
      type: 'hearts',
      start: 10,
      most: 20,
      per_kill: 1,
      other_deaths: 'keep',
      at_zero: 'kept_out',
      kept_out_seconds: 3600,
      start_again_hearts: 3,
      heart_item: {
        item: 'minecraft:red_dye',
        name: 'Heart',
        model: 'minecraft:heart_of_the_sea',
        recipe: { pattern: ['D'], key: { D: 'minecraft:diamond' } },
      },
      withdraw: true,
      revive: {
        item: {
          item: 'minecraft:beacon',
          name: 'Revive beacon',
          model: 'minecraft:beacon',
          recipe: { pattern: ['B'], key: { B: 'minecraft:diamond_block' } },
        },
        hearts: 3,
      },
    },
    {
      type: 'tracker',
      holder: 'hunter',
      target: 'runner',
      every_seconds: 1,
      other_dimension: 'spin',
      name: 'Tracker',
    },
    { type: 'head_start', held: 'hunter', seconds: 10, blind: true },
    { type: 'elimination', lives: 3, out: 'lobby', announce: true },
    { type: 'fall_out', below_y: 40, action: 'back' },
    {
      type: 'floor',
      area: 'demo:floor',
      block: 'minecraft:snow_block',
      tool: 'minecraft:diamond_shovel',
      drops: false,
      structure: 'demo:arena',
      from: [0, 64, 0],
      to: [15, 64, 15],
    },
    {
      type: 'team_base',
      bases: [{ team: 'demo:red', bed: [12, 64, 0], spawn: [12, 65, 3] }],
      respawn_seconds: 3,
    },
    {
      type: 'generators',
      generators: [
        {
          at: [0, 64, 0],
          item: 'minecraft:iron_ingot',
          every_seconds: 2,
          cap: 32,
          team: 'demo:red',
        },
      ],
    },
    {
      type: 'shop',
      shops: [
        {
          name: 'Shop',
          at: [2, 64, 2],
          way: 'menu',
          team: 'demo:red',
          offers: [
            {
              cost: { item: 'minecraft:iron_ingot', count: 4, components: {} },
              cost_b: { item: 'minecraft:gold_ingot', count: 1, components: {} },
              gives: { item: 'minecraft:stone_sword', count: 1, components: {} },
            },
          ],
        },
      ],
    },
    {
      type: 'border',
      size: 500,
      centre: [0, 0],
      shrink: { to: 50, seconds: 600, after_seconds: 60 },
      damage: { amount: 0.5, buffer: 2 },
      warning: { distance: 5, seconds: 15 },
    },
    { type: 'kit_on', start: 'demo:fighter', respawn: 'demo:fighter' },
    // Batch 2's mechanics listed so far (B746, B748), after batch 1's so their indexes stay.
    {
      type: 'start_spots',
      spots: [
        { at: [0, 100, 0], island: 'demo:island', island_at: [-2, 98, -2] },
        { at: [20, 100, 0] },
      ],
      per: 'player',
    },
    {
      type: 'loot_refill',
      chests: [{ at: [0, 101, 2], loot_table: 'minecraft:chests/simple_dungeon' }],
      areas: [{ area: 'demo:floor', loot_table: 'minecraft:chests/simple_dungeon' }],
      every_seconds: 120,
      keep_loaded: true,
    },
    { type: 'grace', seconds: 30 },
    { type: 'healing', natural: false, under_names: true, in_list: true },
    {
      type: 'disguise',
      role: 'runner',
      as: 'block',
      block: 'minecraft:oak_leaves',
      block_state: { persistent: 'true' },
      mob: 'minecraft:pig',
      found_by: ['hit', 'use', 'arrow', 'body_hit'],
      when_found: 'seeker',
      seeker_role: 'hunter',
    },
    {
      type: 'plots',
      origin: [0, 100, 20],
      size: 16,
      height: 24,
      count: 4,
      per_row: 2,
      gap: 3,
      rewall_seconds: 5,
      move_back: true,
      reset_between_rounds: true,
    },
    {
      type: 'themes',
      themes: [
        { name: 'A castle', weight: 2 },
        { name: 'A ship', weight: 1 },
      ],
      show_title: true,
    },
    { type: 'voting', highest: 5, seconds_per_plot: 20, skip_own: true },
  ],
};
/**
 * Batch 2's parts listed by B747 (TNT run, Parkour, Murder mystery): its three mechanics, after
 * the others so their indexes stay, and the win `first_to_finish`.
 */
const RUN_PARTS = {
  mechanics: [
    {
      type: 'vanishing_floor',
      floors: ['demo:floor'],
      block: 'minecraft:tnt',
      delay_ticks: 6,
      falling: true,
    },
    {
      type: 'checkpoints',
      checkpoints: [{ from: [0, 64, 0], to: [2, 66, 2], spawn: [1, 64, 1] }],
      finish: { from: [0, 64, 20], to: [2, 66, 22] },
      fall: { from: [-10, 40, -10], to: [10, 60, 30] },
      back: ['fall', 'death', 'item', 'trigger'],
      back_item: 'minecraft:feather',
      keep_best: true,
    },
    {
      type: 'secret_roles',
      roles: ['runner'],
      titles: [{ role: 'runner', title: 'Runner', subtitle: 'Run' }],
      quiet: true,
      at_death: 'keep',
    },
  ],
  win: [
    { type: 'first_to_finish' },
    { type: 'most_points', objective: 'demo:points', by: 'players' },
  ],
};
/**
 * Batch 3's parts listed by B888 (Prison): its three mechanics, after the others so their indexes
 * stay.
 */
const PRISON_PARTS = {
  mechanics: [
    {
      type: 'mines',
      mines: [
        {
          name: 'Mine A',
          area: 'demo:floor',
          blocks: [
            { block: 'minecraft:stone', weight: 80 },
            { block: 'minecraft:coal_ore', weight: 20 },
          ],
          refill_seconds: 120,
          refill_share: 50,
          exit: [0, 65, 0],
          least_rank: 'b',
        },
      ],
    },
    {
      type: 'selling',
      prices: [{ item: 'minecraft:stone', price: 1 }],
      money: 'demo:points',
      ways: ['trigger', 'area', 'person'],
      area: 'demo:floor',
      person: [2, 64, 2],
      shows: ['sidebar'],
    },
    {
      type: 'ranks',
      ranks: [
        { id: 'a', name: 'A', price: 0, colour: 'gray' },
        { id: 'b', name: 'B', price: 100, colour: 'aqua', kit: 'demo:fighter' },
      ],
      last: 'free',
      free_at: [0, 70, 0],
    },
  ],
};
/** Batch 3's parts listed by B884 (Capture the flag, King of the hill): its two mechanics. */
const TEAM_PARTS: Json[] = [
  {
    type: 'flag',
    flags: [
      { team: 'demo:red', at: [-10, 64, 0], base: 'demo:floor' },
      { team: 'demo:blue', at: [10, 64, 0], base: 'demo:floor' },
    ],
    worn: true,
    glows: true,
    home_after_seconds: 15,
    teammate_returns: true,
    needs_own_flag_home: true,
    captures: 'demo:points',
  },
  {
    type: 'hill',
    hills: ['demo:floor', 'demo:hill_two'],
    points: 'demo:points',
    points_per_second: 1,
    contested: 'nobody',
    by: 'teams',
    move_seconds: 30,
  },
];

const full = () => {
  const data = structuredClone(FULL_DATA) as unknown as {
    mechanics: Json[];
    round: { win: Json[] };
  };
  data.mechanics.push(...(structuredClone(RUN_PARTS.mechanics) as Json[]));
  data.mechanics.push(...(structuredClone(PRISON_PARTS.mechanics) as Json[]));
  data.mechanics.push(...structuredClone(TEAM_PARTS));
  data.round.win.push(...(structuredClone(RUN_PARTS.win) as Json[]));
  return element('demo:everything' as ResourceLocation, 'msm:game', data as unknown as Json);
};

const mechanic = (data: { [key: string]: Json }, type: string) =>
  (data.mechanics as { [key: string]: Json }[]).find((one) => one.type === type) as {
    [key: string]: Json;
  };

const region = (name: string) => screen.getByRole('region', { name });

describe('the Lifesteal set-up', () => {
  it.each([
    ['Hearts', 'Starting hearts', '10'],
    ['Hearts', 'Most hearts a player can have', '20'],
    ['Hearts', 'Hearts taken per kill', '1'],
    ['When someone has no hearts left', 'They', 'spectate'],
    ['When someone has no hearts left', 'For', '1'],
    ['World and border', 'Border', '5000'],
  ])('%s: %s reads %s', async (section, label, value) => {
    renderGame(lifesteal());
    await find('game-studio');
    const field = within(region(section)).getByLabelText(label) as HTMLInputElement;
    expect(field.value).toBe(value);
  });

  it.each([
    ['Hearts', 'Each player starts with 10 hearts, like normal Minecraft.'],
    [
      'Hearts',
      'Only kills by another player count; falling or lava takes a heart away without giving it to anyone.',
    ],
    ['When someone has no hearts left', 'Watch as a spectator until the next round'],
    ['When someone has no hearts left', 'Start again with 3 hearts'],
    ['Heart items', 'Let players craft or withdraw hearts as an item they can give away.'],
    [
      'Heart items',
      '4 diamond blocks, 4 netherite scraps and a totem make 1 Heart; using it adds a heart.',
    ],
    ['Heart items', '/withdraw turns one of your hearts into a Heart item (not below 1).'],
    ['Heart items', 'A Revive beacon brings back a player who ran out, with 3 hearts.'],
    ['World and border', 'A normal survival world'],
    ['World and border', 'One of my maps'],
    ['World and border', 'A fresh world each season'],
    ['World and border', '5,000 blocks across'],
  ])('%s says "%s"', async (section, words) => {
    renderGame(lifesteal());
    await find('game-studio');
    expect(region(section).textContent).toContain(words);
  });

  it('shows the four sections first, in the mock-up order, with the boxes ticked', async () => {
    renderGame(lifesteal());
    await find('game-studio');
    const titles = [...screen.getByTestId('game-studio').querySelectorAll('section h3')].map(
      (node) => node.textContent,
    );
    const at = titles.indexOf('Hearts');
    expect(titles.slice(at, at + 4)).toEqual([
      'Hearts',
      'When someone has no hearts left',
      'Heart items',
      'World and border',
    ]);
    for (const box of ['game-heart-recipe', 'game-heart-withdraw', 'game-heart-revive']) {
      expect((screen.getByTestId(box) as HTMLInputElement).checked).toBe(true);
    }
    expect((screen.getByTestId('game-world-normal') as HTMLInputElement).checked).toBe(true);
    // Outside the hub no library is at hand, so no copy of the type's sentence (B1498).
    expect(screen.getByTestId('game-sentence').textContent).toBe(
      'Change any part below; the live view plays a round as you edit.',
    );
    expect(screen.getByTestId('game-new-here')).toBeTruthy();
  });

  it('is in plain words with More options closed', async () => {
    window.msmMoreOptionsOpen = false;
    renderGame(lifesteal(), PIECES);
    const studio = await find('game-studio');
    await within(studio).findByTestId('game-round-line', {}, { timeout: LAZY_CHUNK_TIMEOUT_MS });
    expectPlain(studio);
  });

  it('plays a round and follows an edit to the hearts per kill', async () => {
    const { data } = renderGame(lifesteal());
    await find('game-studio');
    const lines = () => screen.getByTestId('game-round-lines').textContent ?? '';
    await waitFor(() => expect(lines()).toContain('Alex took a heart from Sam.'), {
      timeout: LAZY_CHUNK_TIMEOUT_MS,
    });
    expect(lines()).toContain('Alex won the round of Lifesteal!');
    fireEvent.change(screen.getByTestId('game-hearts-per-kill'), { target: { value: '2' } });
    expect(mechanic(data(), 'hearts').per_kill).toBe(2);
    await waitFor(() => expect(lines()).toContain('Alex took 2 hearts from Sam.'), {
      timeout: LAZY_CHUNK_TIMEOUT_MS,
    });
    expect(lines()).not.toContain('Alex took a heart from Sam.');
    expect(screen.getByTestId('game-made-of-words').textContent).toMatch(/^Plays without mods: /);
  });

  it('dismisses New here? for the type', async () => {
    renderGame(lifesteal());
    fireEvent.click(await find('game-new-here-dismiss'));
    expect(screen.queryByTestId('game-new-here')).toBeNull();
    cleanup();
    renderGame(lifesteal());
    await find('game-studio');
    expect(screen.queryByTestId('game-new-here')).toBeNull();
  });
});

describe('each section edits its part of the game', () => {
  const change = (testId: string, value: string) =>
    fireEvent.change(screen.getByTestId(testId), { target: { value } });

  it.each<[string, string, () => void, (data: { [key: string]: Json }) => Json | undefined, Json]>([
    [
      'game-hearts',
      'Hearts',
      () => change('game-hearts-start', '12'),
      (d) => mechanic(d, 'hearts').start,
      12,
    ],
    [
      'game-hearts-zero',
      'When someone has no hearts left',
      () => change('game-hearts-at-zero', 'start_again'),
      (d) => mechanic(d, 'hearts').at_zero,
      'start_again',
    ],
    [
      'game-heart-items',
      'Heart items',
      () => fireEvent.click(screen.getByTestId('game-heart-revive')),
      (d) => mechanic(d, 'hearts').revive ?? null,
      null,
    ],
    [
      'game-tracker',
      'Tracking compass',
      () => change('game-tracker-every', '5'),
      (d) => mechanic(d, 'tracker').every_seconds,
      5,
    ],
    [
      'game-head-start',
      'Head start',
      () => change('game-head-start-seconds', '30'),
      (d) => mechanic(d, 'head_start').seconds,
      30,
    ],
    [
      'game-elimination',
      'Lives',
      () => change('game-elimination-lives', '5'),
      (d) => mechanic(d, 'elimination').lives,
      5,
    ],
    [
      'game-fall-out',
      'Falling out',
      () => change('game-fall-out-below', '20'),
      (d) => mechanic(d, 'fall_out').below_y,
      20,
    ],
    [
      'game-floor',
      'The floor',
      () => fireEvent.click(screen.getByTestId('game-floor-drops')),
      (d) => mechanic(d, 'floor').drops,
      true,
    ],
    [
      'game-team-base',
      'Team bases',
      () => change('game-team-base-respawn', '7'),
      (d) => mechanic(d, 'team_base').respawn_seconds,
      7,
    ],
    [
      'game-generators',
      'Generators',
      () => change('game-generator-0-every', '4'),
      (d) =>
        (mechanic(d, 'generators').generators as { [key: string]: Json }[])[0]?.every_seconds ??
        null,
      4,
    ],
    [
      'game-shop',
      'Shops',
      () => fireEvent.click(screen.getByTestId('game-shop-add')),
      (d) => (mechanic(d, 'shop').shops as Json[]).length,
      2,
    ],
    [
      'game-border',
      'World and border',
      () => change('game-border-size', '800'),
      (d) => mechanic(d, 'border').size,
      800,
    ],
    [
      'game-kit-on',
      'Kits',
      () => change('game-kit-on-respawn-plain', ''),
      (d) => mechanic(d, 'kit_on').respawn ?? null,
      null,
    ],
    [
      'game-roles',
      'Roles',
      () => fireEvent.click(screen.getByTestId('game-role-add')),
      (d) => (d.roles as Json[]).length,
      3,
    ],
    [
      'game-lobby',
      'Lobby',
      () => change('game-lobby-teams', 'none'),
      (d) => (d.lobby as { [key: string]: Json }).teams,
      'none',
    ],
    [
      'game-round',
      'Players and rounds',
      () => change('game-round-countdown', '20'),
      (d) => (d.round as { [key: string]: Json }).countdown,
      20,
    ],
  ])('%s', async (testId, title, edit, read, expected) => {
    const { data, stack } = renderGame(full(), PIECES);
    await find('game-studio');
    const section = screen.getByTestId(testId);
    expect(section.querySelector('h3')?.textContent).toBe(title);
    edit();
    expect(read(data())).toEqual(expected);
    stack.undo();
    expect(read(data())).not.toEqual(expected);
  });

  it('adds a mechanic from Add something and takes it out again', async () => {
    const { data } = renderGame(lifesteal());
    await find('game-studio');
    fireEvent.click(screen.getByTestId('game-add-fall_out'));
    expect(mechanic(data(), 'fall_out')).toBeTruthy();
    expect(screen.getByTestId('game-fall-out')).toBeTruthy();
    fireEvent.click(screen.getByTestId('game-take-out-fall_out'));
    expect(mechanic(data(), 'fall_out')).toBeUndefined();
    expect(screen.queryByTestId('game-fall-out')).toBeNull();
  });
});

/** A path to a schema field, as the Studio's `data-field` names them. */
function schemaFieldPaths(node: SchemaNode, prefix: string, depth = 0): string[] {
  if (depth > 12) return [prefix];
  if (node.kind === 'reference') {
    return node.path.includes('VanillaComponents')
      ? [prefix]
      : schemaFieldPaths(node.resolve(), prefix, depth + 1);
  }
  const join = (key: string) => (prefix === '' ? key : `${prefix}.${key}`);
  if (node.kind === 'struct') {
    const named = node.fields.filter((field) => field.key !== '*');
    if (named.length === 0) return [prefix];
    const out = named.flatMap((field) => schemaFieldPaths(field.type, join(field.key), depth + 1));
    for (const spread of node.spreads) {
      if (spread.kind !== 'dispatcher') continue;
      // `list[].type` picks the member; each member's fields are `list[<key>].field`.
      const base = prefix.endsWith('[]') ? prefix.slice(0, -2) : prefix;
      for (const key of spread.keys()) {
        const member = spread.dispatch(key);
        if (member !== undefined)
          out.push(...schemaFieldPaths(member, `${base}[${key}]`, depth + 1));
      }
    }
    return out;
  }
  if (node.kind === 'list' && node.primitiveArray === undefined) {
    const item = node.item.kind === 'reference' ? node.item.resolve() : node.item;
    if (item.kind === 'struct') return schemaFieldPaths(item, `${prefix}[]`, depth + 1);
  }
  return [prefix];
}

/** Every `data-field` name shown under `root`. */
const shownFields = (root: HTMLElement): Set<string> =>
  new Set(
    [...root.querySelectorAll<HTMLElement>('[data-field]')].flatMap((node) =>
      (node.dataset.field ?? '').split(' ').filter((one) => one !== ''),
    ),
  );

/** Whether `path` has a place: itself, or a whole control for a part that holds it. */
const reached = (path: string, fields: Set<string>): boolean =>
  [...fields].some(
    (field) => path === field || path.startsWith(`${field}.`) || path.startsWith(`${field}[`),
  );

/**
 * Whether `path` belongs to a part of batch 2 that is not offered yet (B741): a mechanic whose
 * section is not listed, a win or the lobby's and border's new fields whose plugin flag is off.
 * Each brief that lists the part makes its fields reachable, and this walk then checks them.
 */
const notOfferedYet = (path: string): boolean =>
  Object.entries(MECHANIC_OFFERED).some(
    ([type, offered]) => !offered && path.startsWith(`mechanics[${type}]`),
  ) ||
  Object.entries(WIN_LISTED).some(
    ([type, listed]) => !listed && path.startsWith(`round.win[${type}]`),
  ) ||
  (!LOBBY_2_LISTED && /^lobby\.(team_areas|ready|board)\b/.test(path)) ||
  (!BORDER_2_LISTED && /^mechanics\[border\]\.(damage|warning)\b/.test(path)) ||
  // Batch 3's game fields (B881): `keeps` (B883's hand-back) is reachable once its flag is set;
  // `behind` is written by the main lobby's expander and shown read-only since B889.
  (!KEEPS_LISTED && path === 'keeps') ||
  // A mine's corners are copied from its area by `minesAreaExpander` (B888), never set by hand.
  /^mechanics\[mines\]\.mines\[\]\.(from|to)$/.test(path) ||
  // The play area's corners on `on_paper` are copied from the round's play area by the expander
  // `msm.games.paper-area` (B785), never set by hand; the five Paper settings have controls (B788).
  /^on_paper\.play_(from|to)$/.test(path);

describe('every field has a place', () => {
  it('with every More options open, each field of the game schema is reachable', async () => {
    window.msmMoreOptionsOpen = true;
    const game = full();
    // Batch 3's listed mechanics (B887: own_islands; B885: series, kit_choice), each once, so
    // their fields are walked too.
    (game.data as { mechanics: Json[] }).mechanics.push(
      mechanicDefault('own_islands', mechanicContext(projectOf(game, ...PIECES), LIFESTEAL_DATA)),
      mechanicDefault('series', mechanicContext(projectOf(game, ...PIECES), LIFESTEAL_DATA)),
      mechanicDefault('kit_choice', mechanicContext(projectOf(game, ...PIECES), LIFESTEAL_DATA)),
    );
    renderGame(game, PIECES);
    const studio = await find('game-studio');
    const fields = shownFields(studio);
    const paths = schemaFieldPaths(gameSchema, '');
    expect(paths.length).toBeGreaterThan(80);
    expect(paths).toContain('mechanics[hearts].revive.item.recipe.pattern');
    expect(paths).toContain('round.win[timer_ends].objective');
    expect(paths.filter((path) => !notOfferedYet(path) && !reached(path, fields))).toEqual([]);
  });

  it('leaves out only the parts of batch 2 not offered yet (B741)', () => {
    const paths = schemaFieldPaths(gameSchema, '');
    const left = paths.filter(notOfferedYet);
    // Each unlisted part has fields in the schema, and no batch 1 field is left out.
    for (const [type, offered] of Object.entries(MECHANIC_OFFERED)) {
      if (!offered)
        expect(
          left.some((path) => path.startsWith(`mechanics[${type}]`)),
          type,
        ).toBe(true);
    }
    // Batch 1's mechanics leave out nothing, their Paper settings included (B788).
    expect(
      left.filter((path) =>
        /^mechanics\[(hearts|tracker|head_start|elimination|fall_out|floor|team_base|generators|shop|kit_on)\]/.test(
          path,
        ),
      ),
    ).toEqual([]);
    // Of the Paper settings, only the copied play area corners are left out.
    expect(left.filter((path) => path.includes('on_paper'))).toEqual([
      'on_paper.play_from',
      'on_paper.play_to',
    ]);
    expect(left.some((path) => path.startsWith('round.win[last_standing]'))).toBe(false);
  });
});

describe('the hub', () => {
  const hub = (studio: ReactNode, game: Element, over: Partial<HubContextValue> = {}) =>
    ({
      project: projectOf(game, ...PIECES),
      game,
      selectedId: game.id,
      selectedPointer: null,
      studio,
      onOpen: vi.fn(),
      onMakeNew: vi.fn(),
      actions: {},
      ...over,
    }) satisfies HubContextValue;

  it('focuses a field kept in More options and shows it in the main area', async () => {
    window.msmMoreOptionsOpen = false;
    const { onFocused } = renderGame(full(), PIECES, {
      focusPointer: '/mechanics/9/centre',
    });
    await find('game-studio');
    await waitFor(() => expect(onFocused).toHaveBeenCalled());
    const centre = screen.getByTestId('game-border-centre');
    expect(centre.closest('[data-more-options]')).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('game-border-centre-x'));
  });

  it('focuses a team base bed asked for by the Areas tab', async () => {
    const { onFocused } = renderGame(full(), PIECES, {
      focusPointer: '/mechanics/6/bases/0/bed',
    });
    await find('game-studio');
    await waitFor(() => expect(onFocused).toHaveBeenCalled());
    const active = document.activeElement as HTMLElement;
    expect(active.closest('[data-pointer="/mechanics/6/bases/0/bed"]')).not.toBeNull();
  });

  it('shows the Game Studio on the Game tab with its why line and Try it', async () => {
    window.msmMoreOptionsOpen = false;
    const onTryIt = vi.fn();
    const game = lifesteal();
    renderGame(game, PIECES, {
      wrap: (form) => (
        <HubProvider
          value={hub(form, game, {
            actions: { onTryIt },
            library: { starters: libraryStarters, examples: [], target: null },
          })}
        >
          <GameTab />
        </HubProvider>
      ),
    });
    const tab = await find('game-hub-tab-game-view');
    await find('game-studio');
    // The type's sentence is its library entry's, as the catalogue and Home say it (B1498).
    expect(screen.getByTestId('game-sentence').textContent).toBe(
      'Kill a player to take a heart; lose them all and you are out. Change any part below; the live view plays a round as you edit.',
    );
    expect(screen.getByTestId('game-hub-why-game').textContent).not.toBe('');
    fireEvent.click(screen.getByTestId('game-try-it'));
    expect(onTryIt).toHaveBeenCalled();
    expect(screen.queryByTestId('game-hub-back-to-game')).toBeNull();
    expectPlain(tab);
  });

  it('shows Back to my game while another thing is open', async () => {
    const game = lifesteal();
    const onOpen = vi.fn();
    render(
      <HubProvider value={hub(<div />, game, { selectedId: 'demo:fighter', onOpen })}>
        <GameTab />
      </HubProvider>,
    );
    fireEvent.click(screen.getByTestId('game-hub-back-to-game'));
    expect(onOpen).toHaveBeenCalledWith('demo:lifesteal', null);
  });

  it('shows the lobby alone on the Lobby tab', async () => {
    const game = full();
    const { data } = renderGame(game, PIECES, {
      wrap: (form) => (
        <HubProvider value={hub(form, game)}>
          <LobbyTab />
        </HubProvider>
      ),
    });
    await find('game-hub-lobby-studio');
    await find('game-lobby');
    expect(screen.queryByTestId('game-hearts')).toBeNull();
    expect(screen.queryByTestId('game-live')).toBeNull();
    fireEvent.change(screen.getByTestId('game-lobby-teams'), { target: { value: 'auto' } });
    expect((data().lobby as { [key: string]: Json }).teams).toBe('auto');
  });

  it('offers a lobby on the Lobby tab when the game has none', async () => {
    const game = lifesteal();
    const { data } = renderGame(game, PIECES, {
      wrap: (form) => (
        <HubProvider value={hub(form, game)}>
          <LobbyTab />
        </HubProvider>
      ),
    });
    fireEvent.click(await find('game-lobby-add'));
    expect(data().lobby).toEqual({ spawn: [0, 100, 0], teams: 'auto' });
  });

  it('shows Back to the lobby while another thing is open', async () => {
    const game = lifesteal();
    const onOpen = vi.fn();
    render(
      <HubProvider value={hub(<div />, game, { selectedId: 'demo:red', onOpen })}>
        <LobbyTab />
      </HubProvider>,
    );
    fireEvent.click(screen.getByTestId('game-hub-back-to-lobby'));
    expect(onOpen).toHaveBeenCalledWith('demo:lifesteal', '/lobby');
  });
});

describe("batch 2's mechanics as their briefs list them (B741, B746 to B748)", () => {
  const BATCH_2 = MECHANIC_ORDER.slice(11, 22);

  it('knows all eleven, each offered once its brief lists it, each with a default the schema accepts', () => {
    expect(BATCH_2).toEqual([
      'start_spots',
      'loot_refill',
      'grace',
      'healing',
      'vanishing_floor',
      'checkpoints',
      'secret_roles',
      'disguise',
      'plots',
      'themes',
      'voting',
    ]);
    const project = projectOf(lifesteal(), RED, BLUE, FLOOR, FIGHTER);
    for (const type of MECHANIC_ORDER.slice(0, 22)) {
      // Batch 1's are always offered; batch 2's as their section files list them (B746 to B748).
      if (!BATCH_2.includes(type)) expect(MECHANIC_OFFERED[type], type).toBe(true);
      const mechanic = mechanicDefault(type, {
        ...mechanicContext(project, LIFESTEAL_DATA),
        roles: ['hider', 'seeker'],
      });
      const errors = validateJson({ ...LIFESTEAL_DATA, mechanics: [mechanic] }, gameSchema)
        .filter((problem) => problem.severity === 'error')
        .map((problem) => `${problem.path} ${problem.code}`);
      expect(errors, type).toEqual([]);
    }
  });

  it('does not offer the unlisted ones in Add something, and shows one a game has with a plain line', async () => {
    const unlisted = BATCH_2.filter((type) => !MECHANIC_OFFERED[type]);
    const kept = unlisted[0];
    const game = lifesteal();
    if (kept !== undefined) {
      (game.data as { mechanics: Json[] }).mechanics.push(
        mechanicDefault(kept, {
          ...mechanicContext(projectOf(game, ...PIECES), LIFESTEAL_DATA),
          roles: ['hider', 'seeker'],
        }),
      );
    }
    renderGame(game, PIECES);
    await find('game-studio');
    for (const type of BATCH_2) {
      expect(screen.queryByTestId(`game-add-${type}`) === null, type).toBe(!MECHANIC_OFFERED[type]);
    }
    expect(screen.getByTestId('game-add-fall_out')).toBeTruthy();
    if (kept !== undefined) {
      const id = kept.replaceAll('_', '-');
      expect(screen.getByTestId(`game-${id}-not-ready`).textContent).toMatch(/not ready yet/);
      expect(screen.getByTestId(`game-take-out-${kept}`)).toBeTruthy();
    }
  });
});

describe("batch 3's mechanics as their briefs list them (B881, B884 to B888)", () => {
  const BATCH_3 = MECHANIC_ORDER.slice(22);

  it('knows all eight after batch 2, offered as their briefs list them, each with a default the schema accepts', () => {
    expect(BATCH_3).toEqual([
      'flag',
      'hill',
      'series',
      'kit_choice',
      'mines',
      'selling',
      'ranks',
      'own_islands',
    ]);
    const project = projectOf(lifesteal(), RED, BLUE, FLOOR, FIGHTER);
    // B888 lists Prison's three.
    expect(['mines', 'selling', 'ranks'].map((type) => MECHANIC_OFFERED[type as never])).toEqual([
      true,
      true,
      true,
    ]);
    for (const type of BATCH_3) {
      const mechanic = mechanicDefault(type, mechanicContext(project, LIFESTEAL_DATA));
      const errors = validateJson({ ...LIFESTEAL_DATA, mechanics: [mechanic] }, gameSchema)
        .filter((problem) => problem.severity === 'error')
        .map((problem) => `${problem.path} ${problem.code}`);
      expect(errors, type).toEqual([]);
    }
  });

  it('offers only the listed ones in Add something, and shows an unlisted one a game has with a plain line', async () => {
    const game = lifesteal();
    const kept = BATCH_3.find((type) => !MECHANIC_OFFERED[type]);
    if (kept !== undefined) {
      (game.data as { mechanics: Json[] }).mechanics.push(
        mechanicDefault(kept, mechanicContext(projectOf(game, ...PIECES), LIFESTEAL_DATA)),
      );
    }
    renderGame(game, PIECES);
    await find('game-studio');
    for (const type of BATCH_3) {
      expect(screen.queryByTestId(`game-add-${type}`) === null, type).toBe(
        !MECHANIC_OFFERED[type] || type === kept,
      );
    }
    if (kept !== undefined) {
      const id = kept.replaceAll('_', '-');
      expect(screen.getByTestId(`game-${id}-not-ready`).textContent).toMatch(/not ready yet/);
      expect(screen.getByTestId(`game-take-out-${kept}`)).toBeTruthy();
    }
    // Skyblock's and One block's own sections wait for B887.
    expect(screen.queryByTestId('game-sky-world')).toBeNull();
    expect(screen.queryByTestId('game-magic-block')).toBeNull();
  });
});
