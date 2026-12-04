/**
 * The game type Survival games (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and B746):
 * "Loot chests in an arena, a shrinking border, last one standing."
 *
 * It makes one `msm:game` of the type `survival_games`: the field of `content/arenas-sky.ts` (a
 * disc of grass high above the spawn with a ring of start pedestals round a centre of chests, and
 * a few chests out by low ruins) placed when the first player joins, with the lobby in the centre;
 * two loot tables (the centre's better gear, the field's plainer); a start kit of bread; and the
 * game: a round starts ten seconds after two players are waiting, each player starts on a pedestal
 * of their own, nobody can hurt another for the first 30 seconds (the `pvp` game rule), the chests
 * are filled when the round starts and again every two minutes, a player who dies is out, and a
 * border round the field starts closing two minutes in and hurts anyone outside it. The last
 * player standing wins; everyone goes back to the centre, where the field is placed again for the
 * next round. All of it lowers to plain data pack files: it plays without mods.
 */
import type { BundleContext, ContentBundle, JsonObject, StarterParameter } from '@msm/plugin-api';
import {
  chestLoot,
  PLAIN_CHEST,
  RICH_CHEST,
  SURVIVAL_GAMES_SIZES,
  survivalGamesArena,
} from '../../content/arenas-sky';
import { element, KINDS, packElement, rl } from '../../content/bundle';
import { readValues, stringValue } from '../../content/parameters';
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

/** The Survival games starter's questions (D7): the name and how many players. */
export const SURVIVAL_GAMES_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Survival games'),
  {
    id: 'size',
    label: 'How many players?',
    description: 'One start pedestal for each player, in a ring round the centre: 8, 16 or 24.',
    group: 'Game',
    type: 'choice',
    default: 'small',
    choices: SURVIVAL_GAMES_SIZES.map(({ value, label }) => ({ value, label })),
  },
]);

/** The safe start, in seconds. */
const GRACE_SECONDS = 30;
/** How often the chests are filled again, in seconds. */
const REFILL_SECONDS = 120;
/** How long into a round the border starts to close, how long it takes, and what it closes to. */
const SHRINK_AFTER = 120;
const SHRINK_SECONDS = 180;
const SHRINK_TO = 10;

export function survivalGamesBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(SURVIVAL_GAMES_PARAMETERS, context);
  const id = name.id;
  const answer = stringValue(readValues(SURVIVAL_GAMES_PARAMETERS, context), 'size');
  const size = SURVIVAL_GAMES_SIZES.find((one) => one.value === answer) ?? SURVIVAL_GAMES_SIZES[0];
  const count = size?.spots ?? 8;
  const arena = survivalGamesArena(count);
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/arena`);
  const centreLoot = rl(namespace, `${id}/centre_chest`);
  const fieldLoot = rl(namespace, `${id}/field_chest`);
  const kit = rl(namespace, `${id}/start_kit`);
  const rebuild = rl(namespace, `${id}/rebuild`);
  const [x0, y0, z0] = arena.clearFrom;
  const [x1, y1, z1] = arena.clearTo;
  const border = arena.reach * 2;

  const chests: JsonObject[] = [
    ...arena.centreChests.map((at) => ({ at: [...at], loot_table: centreLoot })),
    ...arena.outerChests.map((at) => ({ at: [...at], loot_table: fieldLoot })),
  ];

  return {
    elements: [
      packElement(
        namespace,
        `${projectName}: ${name.display}, a Survival games game`,
        GAME_PACK_NOTES,
      ),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait in the centre; a round starts when two players are here. Everyone starts on a pedestal round the chests, safe for the first ${GRACE_SECONDS} seconds. Grab what you can, keep inside the border, and be the last one standing.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...arena.corner], spawn: [...arena.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the field ${template} is placed with its corner at ${arena.corner.join(' ')}, high above the spawn, and the world spawn is set in its centre. Players wait in adventure mode on normal difficulty (the round puts them in survival), monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        arena.data,
        `The field: a disc of grass 45 blocks across on dirt and stone, a paved circle in the middle with eight chests round a lantern, ${count} start pedestals of polished andesite in a ring twelve blocks out, and four chests out in the field, each by a low ruin of mossy cobblestone to hide behind. Drawn from vanilla blocks named by id; change it in the Structure Studio.`,
      ),
      element(
        centreLoot,
        KINDS.lootTable,
        chestLoot(RICH_CHEST),
        "What the centre's chests hold: iron or diamond swords, a bow and arrows, iron or diamond armour, golden apples, ender pearls, food and blocks. Everyone runs for them at the start. Change the entries and weights to change the loot.",
      ),
      element(
        fieldLoot,
        KINDS.lootTable,
        chestLoot(PLAIN_CHEST),
        "What the field's chests hold: blocks, a stone sword, axe, bow or now and then an iron sword, a piece or two of armour, and food, snowballs or arrows. Change the entries and weights to change the loot.",
      ),
      element(
        kit,
        GAME_TYPE_KINDS.kit,
        {
          name: 'Start kit',
          items: [{ item: 'minecraft:bread', count: 2 }],
          clear_first: true,
        },
        'The kit every player gets when a round starts: their inventory cleared, and two bread. Everything else is in the chests.',
      ),
      functionElement(
        rebuild,
        [
          `# Clears the field of ${name.display} and places it again (the game's lobby hook).`,
          `fill ${x0} ${y0} ${z0} ${x1} ${y1} ${z1} minecraft:air`,
          `place template ${template} ${arena.corner.join(' ')}`,
          `kill @e[type=minecraft:item,x=${x0},y=${y0},z=${z0},dx=${x1 - x0},dy=${y1 - y0},dz=${z1 - z0}]`,
        ],
        'Clears the field, with anything built or broken on it, places it again whole and removes the items left lying there. The game runs it from its lobby hook, once everyone is back in the centre after a round.',
      ),
      hookElement(
        namespace,
        id,
        'lobby',
        [rebuild],
        `Hangs ${rebuild} on the game's lobby hook. The export merges it with the hook the game writes.`,
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'survival_games',
          name: name.display,
          players: { min: 2, max: count },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 10,
            win: [{ type: 'last_standing', by: 'players' }],
            after: 'lobby',
          },
          lobby: { spawn: [...arena.lobby], teams: 'none' },
          mechanics: [
            {
              type: 'start_spots',
              spots: arena.spots.map((at) => ({ at: [...at] })),
              per: 'player',
            },
            { type: 'grace', seconds: GRACE_SECONDS },
            {
              type: 'loot_refill',
              chests,
              every_seconds: REFILL_SECONDS,
              keep_loaded: true,
            },
            { type: 'kit_on', start: kit },
            { type: 'elimination', lives: 1, out: 'spectate', announce: true },
            {
              type: 'border',
              size: border,
              centre: [0, 0],
              shrink: { to: SHRINK_TO, seconds: SHRINK_SECONDS, after_seconds: SHRINK_AFTER },
              damage: { amount: 1, buffer: 1 },
              warning: { distance: 4, seconds: 10 },
            },
          ],
        },
        `The game: ${name.display}, made by the Survival games type, for up to ${count} players. Players wait in the centre; ten seconds after two are there a round starts and each player is sent to a pedestal of their own with two bread. For the first ${GRACE_SECONDS} seconds nobody can hurt another player. The chests are filled when the round starts and again every ${REFILL_SECONDS / 60} minutes. A player who dies is out and watches. The world border, ${border} blocks across, starts closing ${SHRINK_AFTER / 60} minutes in, to ${SHRINK_TO} across over ${SHRINK_SECONDS / 60} minutes, and hurts anyone more than a block outside it. The last player standing wins, and the field is placed again for the next round. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Survival games starter. */
export const survivalGamesStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'survival-games',
  title: 'Survival games',
  description:
    'Loot chests in an arena, a shrinking border, last one standing. A field high above the spawn with a ring of start pedestals for 8, 16 or 24 players, a centre of chests, a 30 second safe start, chests filled again every two minutes and a border that closes in. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: survivalGamesBundle,
  parameters: SURVIVAL_GAMES_PARAMETERS,
  extra: { game: { category: 'battle', players: [4, 24] } },
};
