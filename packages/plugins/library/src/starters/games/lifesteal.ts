/**
 * The game type Lifesteal (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and the mock-up's
 * set-up screen in section 12): "Kill a player to take a heart; lose them all and you are out (or
 * banned for a while)."
 *
 * It makes one `msm:game` of the type `lifesteal` played in rounds in a normal survival world:
 * a round starts once two players are on (a ten second countdown), every player starts with 10
 * hearts and may have up to 20, a kill by another player moves one heart from the loser to the
 * winner, any other death loses one, and a player with none left watches as a spectator until the
 * next round; the last one with hearts wins and the next round counts down at once. The Heart
 * (four diamond blocks, four netherite scraps and a totem; using it adds a heart), `/trigger`
 * withdraw (one of your hearts as a Heart, never below 1) and a Revive beacon (back with 3
 * hearts) are the mock-up's. A world border 5,000 blocks across round the spawn. A world setup
 * sets survival on normal difficulty and greets each new player once. All of it lowers to plain
 * data pack files: it plays without mods.
 */
import type { BundleContext, ContentBundle, JsonObject, StarterParameter } from '@msm/plugin-api';
import { element, packElement, rl } from '../../content/bundle';
import {
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameName,
  nameParameter,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The Lifesteal starter's one question (D7). */
export const LIFESTEAL_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Lifesteal'),
]);

/**
 * The mock-up's hearts (section 12, "Hearts" to "Heart items"), as the Game Studio's Hearts
 * section makes them (B732): the Heart's recipe and the Revive beacon are the Studio's own.
 */
export const LIFESTEAL_HEARTS: JsonObject = Object.freeze({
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
}) as JsonObject;

/** The world border round the spawn, blocks across (the mock-up's "World and border"). */
const BORDER = 5000;

export function lifestealBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(LIFESTEAL_PARAMETERS, context);
  const id = name.id;
  const game = rl(namespace, id);
  const withdraw = `/trigger ${namespace}.msm_withdraw`;
  return {
    elements: [
      packElement(namespace, `${projectName}: ${name.display}, a Lifesteal game`, GAME_PACK_NOTES),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'survival',
          message: `Welcome to ${name.display}! Kill a player to take a heart; lose them all and you watch until the next round. Type ${withdraw} to turn a heart into a Heart item.`,
        }),
        `How the world starts: your own survival world (no World Type to pick), survival mode on normal difficulty, and a welcome for each new player, once, naming ${withdraw}. It lowers to plain data pack files.`,
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'lifesteal',
          name: name.display,
          players: { min: 2, max: 100 },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 10,
            win: [{ type: 'last_standing', by: 'players' }],
            after: 'next_round',
          },
          mechanics: [structuredClone(LIFESTEAL_HEARTS), { type: 'border', size: BORDER }],
        },
        `The game: ${name.display}, made by the Lifesteal type. A round starts ten seconds after two players are on. Everyone starts with 10 hearts and can have up to 20; a kill by another player moves a heart from the loser to the winner, and falling or lava takes a heart away without giving it to anyone. A player with no hearts left watches as a spectator until the next round, and the last one with hearts wins; the next round then counts down at once and everyone starts again with 10. The Heart (4 diamond blocks, 4 netherite scraps and a totem) adds a heart when used, ${withdraw} turns one of your hearts into a Heart (never below 1), and the Revive beacon (a beacon of that name; it has no recipe until you give it one in the Game Studio) brings back the player out longest with 3 hearts. A world border 5,000 blocks across stands round the spawn. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Lifesteal starter. */
export const lifestealStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'lifesteal',
  title: 'Lifesteal',
  description:
    'Kill a player to take a heart; lose them all and you are out (or banned for a while). A game in rounds in your own survival world: 10 hearts each, up to 20, a heart taken with every kill, a Heart item to craft or withdraw, a Revive beacon and a world border. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: lifestealBundle,
  parameters: LIFESTEAL_PARAMETERS,
  extra: { game: { category: 'survival', players: [2, 100] } },
};
