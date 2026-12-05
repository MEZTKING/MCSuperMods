/**
 * The game type Duels (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and B885): "One on one
 * with a kit you choose, best of three."
 *
 * It makes one `msm:game` of the type `duels`: the small walled arena of `content/arenas-duel.ts`
 * placed high above the spawn when the first player joins, with a balcony where players wait and
 * watch. A round starts five seconds after two players are waiting; before it, each player picks
 * a kit from a menu (a sword and shield, a bow and arrows, or an axe and shield; a player who picks
 * nothing gets the sword), and the two start at either end of the pit. Each has one life: the one
 * left standing wins the round. Rounds follow each other, the arena put back as it was made before
 * each, until one player has won two of three: the match is theirs, and everyone goes back to the
 * balcony. All of it lowers to plain data pack files: it plays without mods.
 */
import type {
  BundleContext,
  ContentBundle,
  ContentBundleElement,
  JsonObject,
  StarterParameter,
} from '@msm/plugin-api';
import { duelArena } from '../../content/arenas-duel';
import { element, KINDS, packElement, rl } from '../../content/bundle';
import {
  functionElement,
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameName,
  hookElement,
  nameParameter,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The Duels starter's questions (D7): the name. */
export const DUELS_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Duels'),
]);

/** How many rounds a match lasts at most, and the seconds between two rounds. */
const BEST_OF = 3;
const SECONDS_BETWEEN = 5;
/** The least seconds the menu stays open before a round. */
const CHOOSE_SECONDS = 10;
/** How long a round lasts at most, in seconds: then nobody wins it. */
const ROUND_SECONDS = 180;

/** The armour every kit has: iron, so a round lasts a little while. */
const ARMOUR: JsonObject = {
  head: { item: 'minecraft:iron_helmet' },
  chest: { item: 'minecraft:iron_chestplate' },
  legs: { item: 'minecraft:iron_leggings' },
  feet: { item: 'minecraft:iron_boots' },
};

/** One kit of the menu: its last id part, its name, the item shown, its data and its notes. */
interface DuelKit {
  readonly path: string;
  readonly name: string;
  readonly icon: string;
  readonly data: JsonObject;
  readonly notes: string;
}

const KITS: readonly DuelKit[] = [
  {
    path: 'sword',
    name: 'Sword',
    icon: 'minecraft:iron_sword',
    data: {
      name: 'Sword',
      items: [
        { item: 'minecraft:iron_sword', count: 1, slot: 'hotbar.0' },
        { item: 'minecraft:golden_apple', count: 1 },
      ],
      armour: ARMOUR,
      off_hand: { item: 'minecraft:shield' },
      clear_first: true,
    },
    notes:
      'The Sword kit: an iron sword, a shield and a golden apple, in iron armour. It is also the kit of a player who picks nothing.',
  },
  {
    path: 'bow',
    name: 'Bow',
    icon: 'minecraft:bow',
    data: {
      name: 'Bow',
      items: [
        { item: 'minecraft:bow', count: 1, slot: 'hotbar.0' },
        { item: 'minecraft:stone_sword', count: 1, slot: 'hotbar.1' },
        { item: 'minecraft:arrow', count: 24 },
        { item: 'minecraft:golden_apple', count: 1 },
      ],
      armour: ARMOUR,
      clear_first: true,
    },
    notes:
      'The Bow kit: a bow with 24 arrows, a stone sword for when they come close and a golden apple, in iron armour, with no shield.',
  },
  {
    path: 'axe',
    name: 'Axe',
    icon: 'minecraft:iron_axe',
    data: {
      name: 'Axe',
      items: [
        { item: 'minecraft:iron_axe', count: 1, slot: 'hotbar.0' },
        { item: 'minecraft:golden_apple', count: 1 },
      ],
      armour: ARMOUR,
      off_hand: { item: 'minecraft:shield' },
      clear_first: true,
    },
    notes:
      "The Axe kit: an iron axe, slower than the sword but harder, which can knock a shield out of the other player's hand for a moment, a shield and a golden apple, in iron armour.",
  },
];

export function duelsBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(DUELS_PARAMETERS, context);
  const id = name.id;
  const arena = duelArena();
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/arena`);
  const reset = rl(namespace, `${id}/reset`);
  const kitId = (kit: DuelKit) => rl(namespace, `${id}/${kit.path}_kit`);
  const [x0, y0, z0] = arena.from;
  const [x1, y1, z1] = arena.to;
  const box = `x=${x0},y=${y0},z=${z0},dx=${x1 - x0},dy=${y1 - y0},dz=${z1 - z0}`;
  const [sword] = KITS;
  if (sword === undefined) throw new Error('Duels has no kits.');

  const kits: ContentBundleElement[] = KITS.map((kit) =>
    element(kitId(kit), GAME_TYPE_KINDS.kit, kit.data, kit.notes),
  );

  return {
    elements: [
      packElement(namespace, `${projectName}: ${name.display}, a Duels game`, GAME_PACK_NOTES),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait on the balcony; a round starts when two players are here. Pick a kit from the menu, then fight one on one in the pit below: the first to win two rounds wins the match.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...arena.corner], spawn: [...arena.balconyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the arena ${template} is placed with its corner at ${arena.corner.join(' ')}, high above the spawn, and the world spawn is set on its balcony. Players wait in adventure mode on normal difficulty (the round puts them in survival), monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        arena.data,
        `The arena: a pit ${arena.size[0]} blocks across of polished andesite edged with chiseled stone bricks, stone brick walls three high with lanterns on the corners, and at the north end a spruce balcony behind glass where players wait and watch. Every block of it is set, air included, so placing it again puts it back as it was made. Drawn from vanilla blocks named by id; change it in the Structure Studio.`,
      ),
      ...kits,
      functionElement(
        reset,
        [
          `# Puts the arena of ${name.display} back before each round (the game's starting hook).`,
          `place template ${template} ${arena.corner.join(' ')}`,
          `kill @e[type=minecraft:item,${box}]`,
          `kill @e[type=minecraft:arrow,${box}]`,
        ],
        'Places the arena again whole, which clears any block placed or broken in the last round, and removes the items and arrows left in it. The game runs it from its starting hook, just before each round picks its two players.',
      ),
      hookElement(
        namespace,
        id,
        'starting',
        [reset],
        `Hangs ${reset} on the game's starting hook. The export merges it with the hook the game writes.`,
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'duels',
          name: name.display,
          players: { min: 2, max: 2 },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 5,
            length: ROUND_SECONDS,
            win: [
              { type: 'last_standing', by: 'players' },
              { type: 'timer_ends', winner: 'nobody' },
            ],
            after: 'next_round',
          },
          lobby: { spawn: [...arena.balcony], teams: 'none' },
          mechanics: [
            {
              type: 'kit_choice',
              kits: KITS.map((kit) => ({ kit: kitId(kit), name: kit.name, icon: kit.icon })),
              when: 'each_round',
              default_kit: kitId(sword),
              choose_seconds: CHOOSE_SECONDS,
            },
            {
              type: 'series',
              best_of: BEST_OF,
              by: 'players',
              seconds_between: SECONDS_BETWEEN,
              winner_stays: false,
            },
            {
              type: 'start_spots',
              spots: arena.spots.map((at) => ({ at: [...at] })),
              per: 'player',
            },
            { type: 'elimination', lives: 1, out: 'spectate', announce: true },
          ],
        },
        `The game: ${name.display}, made by the Duels type, for two players. Players wait on the balcony; five seconds after two are there the menu of kits opens, and a round starts once they have had ${CHOOSE_SECONDS} seconds to pick (a player who picks nothing gets the Sword kit). The arena is put back, and the two start at either end of the pit with their kits. Each has one life: the one left standing wins the round, and after ${ROUND_SECONDS / 60} minutes nobody does. Rounds follow each other ${SECONDS_BETWEEN} seconds apart until one player has won ${Math.floor(BEST_OF / 2) + 1} of ${BEST_OF}: the match is theirs, and everyone goes back to the balcony. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Duels starter. */
export const duelsStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'duels',
  title: 'Duels',
  description:
    'One on one with a kit you choose, best of three. A small walled arena high above the spawn with a balcony to watch from, three kits (sword, bow, axe) picked from a menu before each round, and the arena put back between rounds. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: duelsBundle,
  parameters: DUELS_PARAMETERS,
  extra: { game: { category: 'battle', players: [2, 2] } },
};
