/**
 * The game type UHC (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and B746): "No natural
 * healing, a shrinking border, golden apples only."
 *
 * It makes one `msm:game` of the type `uhc`, played in the players' own survival world (no arena,
 * no World Type to pick): a round starts ten seconds after two players are on; health never comes
 * back by itself while it is played (the game rule `natural_health_regeneration` off, the B740
 * spike's K31), so golden apples (two in the start kit) and potions are the only healing;
 * everyone's health is shown under their name and in the player list (K24); a player who dies is
 * out and watches; and a world border 1,000 blocks across round the spawn starts closing ten
 * minutes in and closes to 50 across over fifty minutes, hurting anyone outside it. The last
 * player standing wins. Players start where they are when the round starts: spreading them out
 * is left to them (`spreadplayers` was not measured, GL7). All of it lowers to plain data pack
 * files: it plays without mods.
 */
import type { BundleContext, ContentBundle, StarterParameter } from '@msm/plugin-api';
import { element, packElement, rl } from '../../content/bundle';
import {
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameName,
  nameParameter,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The UHC starter's questions (D7): the name. */
export const UHC_PARAMETERS: readonly StarterParameter[] = Object.freeze([nameParameter('UHC')]);

/** The border across at the start, what it closes to, and when and how fast, in seconds. */
const BORDER = 1000;
const SHRINK_TO = 50;
const SHRINK_AFTER = 600;
const SHRINK_SECONDS = 3000;

/** The golden apples in the start kit. */
const APPLES = 2;

export function uhcBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(UHC_PARAMETERS, context);
  const id = name.id;
  const game = rl(namespace, id);
  const kit = rl(namespace, `${id}/start_kit`);
  return {
    elements: [
      packElement(namespace, `${projectName}: ${name.display}, a UHC game`, GAME_PACK_NOTES),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'survival',
          message: `Welcome to ${name.display}! A round starts when two players are on. Health does not come back by itself: only golden apples and potions heal. Gather, craft, keep inside the border and be the last one standing.`,
        }),
        `How the world starts: your own survival world (no World Type to pick), survival mode on normal difficulty, and a welcome for each new player, once. It lowers to plain data pack files.`,
      ),
      element(
        kit,
        GAME_TYPE_KINDS.kit,
        {
          name: 'Start kit',
          items: [{ item: 'minecraft:golden_apple', count: APPLES }],
          clear_first: true,
        },
        `The kit every player gets when a round starts: their inventory cleared, and ${APPLES} golden apples, the only healing besides what they brew or find.`,
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'uhc',
          name: name.display,
          players: { min: 2, max: 50 },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 10,
            win: [{ type: 'last_standing', by: 'players' }],
            after: 'stay',
          },
          mechanics: [
            { type: 'healing', natural: false, under_names: true, in_list: true },
            { type: 'kit_on', start: kit },
            { type: 'elimination', lives: 1, out: 'spectate', announce: true },
            {
              type: 'border',
              size: BORDER,
              centre: [0, 0],
              shrink: { to: SHRINK_TO, seconds: SHRINK_SECONDS, after_seconds: SHRINK_AFTER },
              damage: { amount: 0.5, buffer: 2 },
              warning: { distance: 20, seconds: 60 },
            },
          ],
        },
        `The game: ${name.display}, made by the UHC type, for up to 50 players in your own survival world. A round starts ten seconds after two players are on, and everyone gets ${APPLES} golden apples. While it is played health never comes back by itself, so golden apples and potions are the only healing, and everyone's health shows under their name and in the player list. A player who dies is out and watches. The world border, 1,000 blocks across round the spawn, starts closing ${SHRINK_AFTER / 60} minutes in, to ${SHRINK_TO} across over ${SHRINK_SECONDS / 60} minutes, and hurts anyone more than 2 blocks outside it. The last player standing wins. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The UHC starter. */
export const uhcStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'uhc',
  title: 'UHC',
  description:
    'No natural healing, a shrinking border, golden apples only. A game in rounds in your own survival world for up to 50 players: health shown under names, two golden apples each, out at the first death, and a border 1,000 blocks across that closes to 50. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: uhcBundle,
  parameters: UHC_PARAMETERS,
  extra: { game: { category: 'survival', players: [2, 50] } },
};
