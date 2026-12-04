/**
 * The game type Sky battles (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and B746):
 * "Start on your own sky island with loot chests; last one standing wins."
 *
 * It makes one `msm:game` of the type `sky_battles`: the middle island of
 * `content/arenas-sky.ts` placed high above the spawn when the first player joins (the lobby, with
 * four chests of better loot), and a small island for each player round it, placed again at the
 * start of every round by the game's start spots, each with its own chest. Two loot tables fill
 * the chests when a round starts (the island chests with blocks, a weapon, armour and food; the
 * middle with better gear, pearls and golden apples). A round starts ten seconds after two
 * players are waiting; each player starts on an island of their own with a wooden pickaxe, dies
 * once and is out, and falling off the islands kills; a world border round the islands starts
 * shrinking two minutes in, hurting anyone outside it. The last player standing wins, and
 * everyone goes back to the middle, where the islands are cleared for the next round. All of it
 * lowers to plain data pack files: it plays without mods.
 */
import type { BundleContext, ContentBundle, JsonObject, StarterParameter } from '@msm/plugin-api';
import {
  chestLoot,
  PLAIN_CHEST,
  RICH_CHEST,
  SKY_BATTLES_SIZES,
  skyBattlesArena,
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

/** The Sky battles starter's questions (D7): the name and how many islands. */
export const SKY_BATTLES_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Sky battles'),
  {
    id: 'size',
    label: 'How many islands?',
    description: 'One island for each player, round a middle island: four, eight or twelve.',
    group: 'Game',
    type: 'choice',
    default: 'medium',
    choices: SKY_BATTLES_SIZES.map(({ value, label }) => ({ value, label })),
  },
]);

/** How long into a round the border starts to shrink, and how long it takes, in seconds. */
const SHRINK_AFTER = 120;
const SHRINK_SECONDS = 120;
/** The size the border shrinks to: the middle island and a little round it. */
const SHRINK_TO = 12;

export function skyBattlesBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(SKY_BATTLES_PARAMETERS, context);
  const id = name.id;
  const answer = stringValue(readValues(SKY_BATTLES_PARAMETERS, context), 'size');
  const size = SKY_BATTLES_SIZES.find((one) => one.value === answer) ?? SKY_BATTLES_SIZES[1];
  const count = size?.spots ?? 8;
  const arena = skyBattlesArena(count);
  const game = rl(namespace, id);
  const middle = rl(namespace, `${id}/middle`);
  const island = rl(namespace, `${id}/island`);
  const islandLoot = rl(namespace, `${id}/island_chest`);
  const middleLoot = rl(namespace, `${id}/middle_chest`);
  const kit = rl(namespace, `${id}/start_kit`);
  const rebuild = rl(namespace, `${id}/rebuild`);
  const [x0, y0, z0] = arena.clearFrom;
  const [x1, y1, z1] = arena.clearTo;
  const border = (arena.reach + 2) * 2;

  const chests: JsonObject[] = [
    ...arena.islands.map((one) => ({ at: [...one.chest], loot_table: islandLoot })),
    ...arena.middleChests.map((at) => ({ at: [...at], loot_table: middleLoot })),
  ];

  return {
    elements: [
      packElement(
        namespace,
        `${projectName}: ${name.display}, a Sky battles game`,
        GAME_PACK_NOTES,
      ),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait on the middle island; a round starts when two players are here. Each player starts on an island of their own with a chest: loot it, bridge across and be the last one standing.`,
          gameRules: { spawn_monsters: false },
          start: { structure: middle, at: [...arena.middleCorner], spawn: [...arena.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the middle island ${middle} is placed with its corner at ${arena.middleCorner.join(' ')}, high above the spawn, and the world spawn is set on it. Players wait in adventure mode on normal difficulty (the round puts them in survival), monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        middle,
        KINDS.structureTemplate,
        arena.middle,
        'The middle island: grass on dirt and stone, eleven blocks across, with a chest of better loot at each corner and a lantern by each. Players wait here between rounds. Drawn from vanilla blocks named by id; change it in the Structure Studio.',
      ),
      element(
        island,
        KINDS.structureTemplate,
        arena.island,
        "A player's island: five by five of grass on dirt and a cross of stone, with a chest on one side, and four layers of air above it, so placing it again clears what was built on it. The game places one at each start spot when a round starts. Drawn from vanilla blocks named by id; change it in the Structure Studio.",
      ),
      element(
        islandLoot,
        KINDS.lootTable,
        chestLoot(PLAIN_CHEST),
        "What an island's chest holds: cobblestone or planks to bridge with, a stone sword, axe, bow or now and then an iron sword, a piece or two of armour, and food, snowballs or arrows. The game fills each island's chest from it when a round starts; change the entries and weights to change the loot.",
      ),
      element(
        middleLoot,
        KINDS.lootTable,
        chestLoot(RICH_CHEST),
        "What the middle's chests hold: iron or diamond swords, a bow and arrows, iron or diamond armour, golden apples, ender pearls, food and blocks. Worth the trip across. Change the entries and weights to change the loot.",
      ),
      element(
        kit,
        GAME_TYPE_KINDS.kit,
        {
          name: 'Start kit',
          items: [{ item: 'minecraft:wooden_pickaxe', count: 1 }],
          clear_first: true,
        },
        'The kit every player gets when a round starts: their inventory cleared, and a wooden pickaxe to dig blocks from their island for bridges. Everything else is in the chests.',
      ),
      functionElement(
        rebuild,
        [
          `# Clears the islands of ${name.display} and places the middle again (the game's lobby hook).`,
          `fill ${x0} ${y0} ${z0} ${x1} ${y1} ${z1} minecraft:air`,
          `place template ${middle} ${arena.middleCorner.join(' ')}`,
          `kill @e[type=minecraft:item,x=${x0},y=${y0},z=${z0},dx=${x1 - x0},dy=${y1 - y0},dz=${z1 - z0}]`,
        ],
        "Clears every island with the bridges built between them, places the middle island again whole and removes the items left lying there. The game runs it from its lobby hook, once everyone is back on the middle after a round; the players' islands are placed again when the next round starts.",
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
          type: 'sky_battles',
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
              spots: arena.islands.map((one) => ({
                at: [...one.spot],
                island,
                island_at: [...one.corner],
              })),
              per: 'player',
            },
            { type: 'loot_refill', chests, keep_loaded: true },
            { type: 'kit_on', start: kit },
            { type: 'elimination', lives: 1, out: 'spectate', announce: true },
            { type: 'fall_out', below_y: arena.fallOutBelow, action: 'die' },
            {
              type: 'border',
              size: border,
              centre: [0, 0],
              shrink: { to: SHRINK_TO, seconds: SHRINK_SECONDS, after_seconds: SHRINK_AFTER },
              damage: { amount: 1, buffer: 0 },
              warning: { distance: 3, seconds: 10 },
            },
          ],
        },
        `The game: ${name.display}, made by the Sky battles type, for up to ${count} players. Players wait on the middle island; ten seconds after two are there a round starts: each player's island is placed again, its chest and the middle's four are filled, and each player starts on an island of their own with a wooden pickaxe. A player who dies, or falls below height ${arena.fallOutBelow}, is out and watches. The world border, ${border} blocks across, starts shrinking ${SHRINK_AFTER / 60} minutes in, to ${SHRINK_TO} across over ${SHRINK_SECONDS / 60} minutes, and hurts anyone outside it. The last player standing wins, and everyone goes back to the middle. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Sky battles starter. */
export const skyBattlesStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'sky-battles',
  title: 'Sky battles',
  description:
    'Start on your own sky island with loot chests; last one standing wins. Four to twelve islands round a middle island high above the spawn: chests filled at every round, a border that shrinks, and the islands placed again for the next round. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: skyBattlesBundle,
  parameters: SKY_BATTLES_PARAMETERS,
  extra: { game: { category: 'battle', players: [2, 12] } },
};
