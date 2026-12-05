/**
 * The game type Prison (ADR 0132 D12; plan `docs/PLAN-game-studio.md` B888): "Mine ranks, sell
 * blocks, rank up to get out."
 *
 * It makes one endless `msm:game` of the type `prison` in the yard of `content/arenas-prison.ts`
 * (placed high above the spawn when the first player joins, with the world spawn by its north
 * wall): three mines of rising worth sunk into the yard's floor, filled with a mix of blocks by
 * weight and filled up again every few minutes or once half of one is mined, players inside moved
 * out first (K39); a sell pad where everything a player holds that has a price is sold once a
 * second, and `/trigger <ns>.msm_sell` to sell anywhere (K40); money on its own objective, shown
 * on the sidebar; and four ranks, A, B, C and Free, bought with `/trigger <ns>.msm_rankup` at a
 * price, shown under each player's name, each opening the next mine and giving a better pickaxe;
 * the last sets the player free on the gold pad outside the wall (K41). Every new player gets a
 * stone pickaxe and bread. All of it lowers to plain data pack files: it plays without mods.
 *
 * One question asks whether to use MSM's mod as well: real `/sell` and `/rankup` commands (two
 * `msm:command` elements, each running the game's own function) and the money on the screen (an
 * `msm:hud` line). Then the mod is needed, and the catalogue's pill says so.
 */
import type {
  BundleContext,
  ContentBundle,
  ContentBundleElement,
  JsonObject,
  ResourceLocation,
  StarterParameter,
} from '@msm/plugin-api';
import { type PrisonYard, prisonYard } from '../../content/arenas-prison';
import { element, KINDS, modElement, packElement, rl } from '../../content/bundle';
import { booleanValue, readValues } from '../../content/parameters';
import {
  dotted,
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameFunctionId,
  gameName,
  nameParameter,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The Prison starter's questions (D7): the name, and whether to use MSM's mod as well. */
export const PRISON_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Prison'),
  {
    id: 'use_mod',
    label: 'Use MSM’s mod for real /sell and /rankup commands and money on the screen',
    description:
      'Off, the game plays without mods: players sell with /trigger and on the sell pad, and see their money on the sidebar. On, it needs MSM’s mod (the Fabric mod jar export).',
    group: 'Game',
    type: 'boolean',
    default: false,
  },
]);

/** The objective and HUD kinds: not among the game types' shared kinds. */
const OBJECTIVE_KIND = 'msm:objective';
const COMMAND_KIND = 'msm:command';
const HUD_KIND = 'msm:hud';

/** One mine of the yard: its name, blocks by weight and the rank it is for. */
interface MineSpec {
  readonly name: string;
  readonly blocks: readonly (readonly [string, number])[];
  readonly refill: number;
  readonly rank: string | undefined;
}

/** The three mines, west to east, of rising worth. */
export const PRISON_MINES: readonly MineSpec[] = Object.freeze([
  {
    name: 'Mine A',
    blocks: [
      ['minecraft:stone', 70],
      ['minecraft:coal_ore', 20],
      ['minecraft:copper_ore', 10],
    ],
    refill: 120,
    rank: undefined,
  },
  {
    name: 'Mine B',
    blocks: [
      ['minecraft:stone', 50],
      ['minecraft:iron_ore', 30],
      ['minecraft:coal_ore', 20],
    ],
    refill: 180,
    rank: 'b',
  },
  {
    name: 'Mine C',
    blocks: [
      ['minecraft:stone', 40],
      ['minecraft:gold_ore', 25],
      ['minecraft:redstone_ore', 20],
      ['minecraft:diamond_ore', 15],
    ],
    refill: 240,
    rank: 'c',
  },
]);

/**
 * What each item sells for: the mines' blocks, and what they drop when mined without Silk Touch
 * (a player picks up coal, raw iron and the rest).
 */
export const PRISON_PRICES: readonly (readonly [string, number])[] = Object.freeze([
  ['minecraft:stone', 1],
  ['minecraft:cobblestone', 1],
  ['minecraft:coal_ore', 4],
  ['minecraft:coal', 4],
  ['minecraft:copper_ore', 3],
  ['minecraft:raw_copper', 1],
  ['minecraft:iron_ore', 8],
  ['minecraft:raw_iron', 8],
  ['minecraft:gold_ore', 12],
  ['minecraft:raw_gold', 12],
  ['minecraft:redstone_ore', 6],
  ['minecraft:redstone', 1],
  ['minecraft:diamond_ore', 40],
  ['minecraft:diamond', 40],
]);

/** The ranks in order: id, name, price, colour and the pickaxe its kit gives. */
export const PRISON_RANKS: readonly {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly colour: string;
  readonly pickaxe?: string;
}[] = Object.freeze([
  { id: 'a', name: 'A', price: 0, colour: 'gray' },
  { id: 'b', name: 'B', price: 250, colour: 'aqua', pickaxe: 'minecraft:iron_pickaxe' },
  { id: 'c', name: 'C', price: 1000, colour: 'green', pickaxe: 'minecraft:diamond_pickaxe' },
  { id: 'free', name: 'Free', price: 4000, colour: 'gold' },
]);

/** A mine fills up again once this share of it is mined, as well as on its clock. */
const REFILL_SHARE = 50;

const pos = (at: readonly number[]): number[] => [...at];

/** The mod form's elements: the mod, `/sell`, `/rankup` and the money on the screen. */
function modElements(
  namespace: string,
  projectName: string,
  id: string,
  display: string,
  money: string,
): ContentBundleElement[] {
  const command = (name: string, run: ResourceLocation, what: string): ContentBundleElement =>
    element(
      rl(namespace, name),
      COMMAND_KIND,
      { format: 1, name, function: run },
      `The /${name} command: typed by any player, it ${what} (the game's own function ${run}, run as the player). It does what /trigger ${dotted(namespace, `msm_${name}`)} does, by a real command. Commands need the Fabric mod jar export.`,
    );
  return [
    modElement(
      namespace,
      projectName,
      `${display}: a Prison game with /sell, /rankup and money on the screen.`,
    ),
    command(
      'sell',
      gameFunctionId(namespace, id, 'selling/by_trigger'),
      'sells everything with a price the player holds',
    ),
    command(
      'rankup',
      gameFunctionId(namespace, id, 'ranks/by_trigger'),
      'buys the next rank when the player has its price',
    ),
    element(
      rl(namespace, `${id}/money_hud`),
      HUD_KIND,
      {
        format: 1,
        type: 'text',
        anchor: 'top_right',
        offset: [-6, 6],
        show: 'always',
        value: { source: 'score', objective: money },
        text: 'Money: {value}',
        color: '#ffd84a',
      },
      `A line of text in the top right corner of each player's screen: their own money, the score on ${money}, kept up to date by the server. {value} in text is replaced by the number. The HUD needs the Fabric mod jar export.`,
    ),
  ];
}

export function prisonBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(PRISON_PARAMETERS, context);
  const id = name.id;
  const useMod = booleanValue(readValues(PRISON_PARAMETERS, context), 'use_mod');
  const yard: PrisonYard = prisonYard();
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/yard`);
  const money = rl(namespace, `${id}/money`);
  const sell = rl(namespace, `${id}/sell`);
  const pickaxe = rl(namespace, `${id}/pickaxe`);
  const mineId = (i: number) => rl(namespace, `${id}/mine_${'abc'[i]}`);
  const rankKit = (rank: string) => rl(namespace, `${id}/rank_${rank}`);
  const moneyName = dotted(namespace, `${id}/money`);
  const rankWords = PRISON_RANKS.slice(1)
    .map((one) => `${one.name} for ${one.price}`)
    .join(', ');

  const kits: ContentBundleElement[] = [
    element(
      pickaxe,
      GAME_TYPE_KINDS.kit,
      {
        name: 'Prisoner',
        clear_first: false,
        items: [
          { item: 'minecraft:stone_pickaxe', count: 1, slot: 'hotbar.0' },
          { item: 'minecraft:bread', count: 8, slot: 'hotbar.8' },
        ],
      },
      'What every new player gets once: a stone pickaxe and eight bread. The game gives it when a player first joins.',
    ),
    ...PRISON_RANKS.filter((one) => one.pickaxe !== undefined).map((one) =>
      element(
        rankKit(one.id),
        GAME_TYPE_KINDS.kit,
        {
          name: `Rank ${one.name}`,
          clear_first: false,
          items: [{ item: one.pickaxe as string, count: 1 }],
        },
        `Given when a player reaches rank ${one.name}: a better pickaxe, put in the first free slot.`,
      ),
    ),
  ];
  const areas: ContentBundleElement[] = [
    ...yard.mines.map((one, i) =>
      element(
        mineId(i),
        GAME_TYPE_KINDS.area,
        {
          name: (PRISON_MINES[i] as MineSpec).name,
          dimension: 'minecraft:overworld',
          from: pos(one.box.from),
          to: pos(one.box.to),
        },
        `${(PRISON_MINES[i] as MineSpec).name}'s box: the pit in the yard's floor, eight by eight and five deep, which the game fills. Move it with the yard in the Structure Studio.`,
      ),
    ),
    element(
      sell,
      GAME_TYPE_KINDS.area,
      {
        name: 'Sell pad',
        dimension: 'minecraft:overworld',
        from: pos(yard.sell.from),
        to: pos(yard.sell.to),
      },
      'The room above the emerald pad by the south wall: a player standing here sells everything with a price they hold, once a second.',
    ),
  ];

  const mines: JsonObject = {
    type: 'mines',
    mines: PRISON_MINES.map((one, i) => {
      const place = yard.mines[i] as (typeof yard.mines)[number];
      const mine: JsonObject = {
        name: one.name,
        area: mineId(i),
        blocks: one.blocks.map(([block, weight]) => ({ block, weight })),
        refill_seconds: one.refill,
        refill_share: REFILL_SHARE,
        exit: pos(place.exit),
      };
      if (one.rank !== undefined) mine.least_rank = one.rank;
      return mine;
    }),
  };
  const selling: JsonObject = {
    type: 'selling',
    prices: PRISON_PRICES.map(([item, price]) => ({ item, price })),
    money,
    ways: ['trigger', 'area'],
    area: sell,
    shows: ['sidebar'],
  };
  const ranks: JsonObject = {
    type: 'ranks',
    ranks: PRISON_RANKS.map((one) => ({
      id: one.id,
      name: one.name,
      price: one.price,
      colour: one.colour,
      ...(one.pickaxe === undefined ? {} : { kit: rankKit(one.id) }),
    })),
    last: 'free',
    free_at: pos(yard.free),
  };

  return {
    elements: [
      packElement(namespace, `${projectName}: ${name.display}, a Prison game`, GAME_PACK_NOTES),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'survival',
          message: `Welcome to ${name.display}! Mine in Mine A, sell on the emerald pad or with /trigger ${dotted(namespace, 'msm_sell')}, and rank up with /trigger ${dotted(namespace, 'msm_rankup')} to open the next mine. Reach Free to get out.`,
          gameRules: {
            spawn_monsters: false,
            keep_inventory: true,
            show_advancement_messages: false,
          },
          start: { structure: template, at: pos(yard.corner), spawn: pos(yard.lobbyInside) },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the yard ${template} is placed with its corner at ${yard.corner.join(' ')}, high above the spawn, and the world spawn is set by its north wall. Players are in survival on normal difficulty, monsters do not spawn, nobody loses what they carry when they die, advancements are not announced, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        yard.data,
        'The yard: a floor of polished andesite inside a stone brick wall, three pits for the mines with a ladder out of each and a strip of concrete in its rank’s colour before it, an emerald pad to sell on, and outside the east wall a gold pad for the free. The pits’ insides are left empty so placing the yard never touches the mines. Drawn from vanilla blocks named by id; change it in the Structure Studio, and move the mines’ areas with it.',
      ),
      element(
        money,
        OBJECTIVE_KIND,
        { criterion: 'dummy', name: 'Money', display: 'none', render: 'integer' },
        `Each player's money: what selling adds and ranking up takes. The game shows it on the sidebar.`,
      ),
      ...areas,
      ...kits,
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'prison',
          name: name.display,
          players: { min: 1, max: 50 },
          round: { kind: 'endless', start: 'world_start', countdown: 0, win: [], after: 'stay' },
          lobby: { spawn: pos(yard.lobby), teams: 'none' },
          mechanics: [{ type: 'kit_on', start: pickaxe }, mines, selling, ranks],
        },
        `The game: ${name.display}, made by the Prison type. It never ends: each player who joins is in. Mine A is open to everyone, Mine B from rank B and Mine C from rank C; each fills up again on its clock or once half of it is mined, moving anyone inside onto the strip in front of it first. Everything with a price sells on the emerald pad or with /trigger ${dotted(namespace, 'msm_sell')}, and the money (${moneyName}) is on the sidebar. Ranks are bought with /trigger ${dotted(namespace, 'msm_rankup')}: ${rankWords}; B and C each give a better pickaxe, and Free sends the player out onto the gold pad. A player's rank is shown under their name. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
      ...(useMod ? modElements(namespace, projectName, id, name.display, moneyName) : []),
    ],
    assets: [],
  };
}

/** The Prison starter. */
export const prisonStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'prison',
  title: 'Prison',
  description:
    'Mine ranks, sell blocks, rank up to get out. A walled yard with three mines that fill up again, a sell pad and four ranks, each opening the next mine; reach Free to get out. It plays as a vanilla data pack, or with MSM’s mod for real /sell and /rankup commands.',
  layers: ['datapack'],
  build: prisonBundle,
  parameters: PRISON_PARAMETERS,
  probeValues: [{ use_mod: true }],
  extra: { game: { category: 'economy', players: [1, 50] } },
};
