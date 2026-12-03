/**
 * The game type Bed Wars-style (ADR 0132; plan `docs/PLAN-game-studio.md` section 2): "Protect
 * your team's bed, buy gear with resources from generators, break the others' beds."
 *
 * It makes one `msm:game` of the type `bed_wars`: the islands of `content/arenas.ts` (a team
 * island for each of two to four teams round a middle island), placed high above the spawn when
 * the first player joins, with the world spawn on the middle island, which is the lobby; a
 * `msm:team` per team; a starter kit (a wooden sword that never breaks); and the game: a round
 * starts ten seconds after two players are waiting, the players are split into the teams and sent
 * to their islands (a function on the game's `started` hook), iron and gold drop at each island,
 * diamonds and emeralds in the middle, a trader on each island sells wool, tools, weapons and
 * armour for them, and while a team's bed stands its players come back at their island a few
 * seconds after dying; once it is broken a player of that team who dies is out, and the last team
 * with a player in wins. Falling off the islands kills. When everyone is back in the lobby the
 * islands are cleared and placed again (a function on the `lobby` hook), so the next round
 * starts on whole islands. All of it lowers to plain data pack files: it plays without mods.
 */
import type {
  BundleContext,
  ContentBundle,
  ContentBundleElement,
  JsonObject,
  StarterParameter,
} from '@msm/plugin-api';
import { ARENA_TEAM_COLOURS, type ArenaBase, islandsArena } from '../../content/arenas';
import { element, KINDS, packElement, rl } from '../../content/bundle';
import { readValues, stringValue } from '../../content/parameters';
import {
  functionElement,
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameName,
  gameTagOf,
  hookElement,
  nameParameter,
  teamElement,
  teamOf,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The team counts the starter offers. */
const TEAM_COUNTS = ['2', '3', '4'] as const;

/** The Bed Wars-style starter's questions (D7): the name and how many teams (the arena's size). */
export const BED_WARS_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Bed Wars'),
  {
    id: 'teams',
    label: 'How many teams?',
    description: 'Each team gets its own island round the middle one: two, three or four.',
    group: 'Game',
    type: 'choice',
    default: '4',
    choices: TEAM_COUNTS.map((value) => ({ value, label: `${value} teams` })),
  },
]);

/** The most players on one team. */
const PER_TEAM = 4;

/** How long a player of a team whose bed stands waits before coming back, in seconds. */
const RESPAWN_SECONDS = 5;

/** The world border across, round the islands. */
const BORDER = 80;

const stack = (item: string, count: number, components?: JsonObject): JsonObject =>
  components === undefined ? { item, count } : { item, count, components };

/** What a team's trader sells: wool of the team's colour first, then gear. */
function offersFor(base: ArenaBase): JsonObject[] {
  const iron = (count: number) => stack('minecraft:iron_ingot', count);
  const gold = (count: number) => stack('minecraft:gold_ingot', count);
  const diamond = (count: number) => stack('minecraft:diamond', count);
  const emerald = (count: number) => stack('minecraft:emerald', count);
  return [
    { cost: iron(4), gives: stack(`minecraft:${base.team.colour}_wool`, 16) },
    { cost: iron(12), gives: stack('minecraft:oak_planks', 16) },
    { cost: gold(4), gives: stack('minecraft:end_stone', 12) },
    { cost: iron(10), gives: stack('minecraft:stone_sword', 1) },
    { cost: gold(7), gives: stack('minecraft:iron_sword', 1) },
    { cost: emerald(3), gives: stack('minecraft:diamond_sword', 1) },
    { cost: iron(20), gives: stack('minecraft:shears', 1) },
    { cost: iron(10), gives: stack('minecraft:wooden_pickaxe', 1) },
    { cost: gold(6), gives: stack('minecraft:iron_pickaxe', 1) },
    { cost: gold(12), gives: stack('minecraft:chainmail_chestplate', 1) },
    { cost: diamond(4), gives: stack('minecraft:iron_chestplate', 1) },
    { cost: gold(4), gives: stack('minecraft:bow', 1) },
    { cost: gold(2), gives: stack('minecraft:arrow', 8) },
    { cost: gold(3), gives: stack('minecraft:golden_apple', 1) },
    { cost: iron(4), cost_b: gold(1), gives: stack('minecraft:ladder', 8) },
  ];
}

export function bedWarsBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(BED_WARS_PARAMETERS, context);
  const id = name.id;
  const answer = stringValue(readValues(BED_WARS_PARAMETERS, context), 'teams');
  const count = TEAM_COUNTS.includes(answer as (typeof TEAM_COUNTS)[number]) ? Number(answer) : 4;
  const arena = islandsArena(ARENA_TEAM_COLOURS.slice(0, count));
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/arena`);
  const kit = rl(namespace, `${id}/starter_kit`);
  const toBases = rl(namespace, `${id}/to_bases`);
  const rebuild = rl(namespace, `${id}/rebuild`);
  const teamId = (base: ArenaBase) => rl(namespace, `${id}/${base.team.word}`);
  const inRound = gameTagOf(namespace, id, 'in');
  const [x0, y0, z0] = arena.clearFrom;
  const [x1, y1, z1] = arena.clearTo;
  const teamNames = arena.bases.map((base) => base.team.name).join(', ');

  const teams: ContentBundleElement[] = arena.bases.map((base) =>
    teamElement(
      teamId(base),
      base.team.name,
      base.team.colour,
      `The ${base.team.name} team: ${base.team.colour} names with a [${base.team.name}] tag, and team mates cannot hurt each other. Its island is the ${base.team.colour} one; the game splits the players into the teams when a round starts.`,
    ),
  );
  const generators: JsonObject[] = [
    ...arena.bases.flatMap((base) => [
      {
        at: [...base.iron],
        item: 'minecraft:iron_ingot',
        every_seconds: 2,
        cap: 32,
        team: teamId(base),
      },
      {
        at: [...base.gold],
        item: 'minecraft:gold_ingot',
        every_seconds: 8,
        cap: 16,
        team: teamId(base),
      },
    ]),
    ...arena.diamonds.map((at) => ({
      at: [...at],
      item: 'minecraft:diamond',
      every_seconds: 30,
      cap: 4,
    })),
    ...arena.emeralds.map((at) => ({
      at: [...at],
      item: 'minecraft:emerald',
      every_seconds: 60,
      cap: 2,
    })),
  ];

  return {
    elements: [
      packElement(
        namespace,
        `${projectName}: ${name.display}, a Bed Wars-style game`,
        GAME_PACK_NOTES,
      ),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait on the middle island; a round starts when two players are here. Guard your team's bed, buy gear from your island's trader with the iron and gold it drops, and break the others' beds.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...arena.corner], spawn: [...arena.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the islands ${template} are placed with their corner at ${arena.corner.join(' ')}, high above the spawn, and the world spawn is set on the middle island. Players wait in adventure mode on normal difficulty (the round puts them in survival), monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        arena.data,
        `The islands: a middle island of smooth stone with two diamond blocks and an emerald block under its generators, and ${count} team islands (${teamNames}) nineteen blocks out, each topped with its team's concrete, its bed at the back, an iron block and a gold block under its generators and room for its trader. The gaps are for players to bridge with the blocks they buy. Drawn from vanilla blocks named by id; change it in the Structure Studio.`,
      ),
      ...teams,
      element(
        kit,
        GAME_TYPE_KINDS.kit,
        {
          name: 'Starter kit',
          items: [
            stack('minecraft:wooden_sword', 1, {
              'minecraft:custom_name': { text: 'Starter sword', italic: false },
              'minecraft:unbreakable': {},
            }),
          ],
          clear_first: true,
        },
        'The kit every player gets when a round starts and after each respawn: a wooden sword that never breaks. What they bought is lost when they die.',
      ),
      functionElement(
        toBases,
        [
          `# Sends each team of a round of ${name.display} to its island (the game's started hook).`,
          ...arena.bases.map(
            (base) =>
              `tp @a[tag=${inRound},team=${teamOf(namespace, `${id}/${base.team.word}`)}] ${base.spawn[0] + 0.5} ${base.spawn[1]} ${base.spawn[2] + 0.5}`,
          ),
        ],
        "Sends each team's players to their island when the round starts: the game runs it from its started hook (the function tag beside it), after splitting the teams.",
      ),
      hookElement(
        namespace,
        id,
        'started',
        [toBases],
        `Hangs ${toBases} on the game's started hook. The export merges it with the hook the game writes.`,
      ),
      functionElement(
        rebuild,
        [
          `# Clears the islands of ${name.display} and places them again, with every bed (the game's lobby hook).`,
          `fill ${x0} ${y0} ${z0} ${x1} ${y1} ${z1} minecraft:air`,
          `place template ${template} ${arena.corner.join(' ')}`,
          `kill @e[type=minecraft:item,x=${x0},y=${y0},z=${z0},dx=${x1 - x0},dy=${y1 - y0},dz=${z1 - z0}]`,
        ],
        'Clears the islands, with the bridges and anything else built on them, and places them again whole, beds and all; then removes the items left lying there. The game runs it from its lobby hook, once everyone is back on the middle island after a round. The islands are near the spawn, so their chunks are loaded while players wait there.',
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
          type: 'bed_wars',
          name: name.display,
          players: { min: 2, max: count * PER_TEAM },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 10,
            win: [{ type: 'last_standing', by: 'teams' }],
            after: 'lobby',
          },
          lobby: { spawn: [...arena.lobby], teams: 'auto' },
          mechanics: [
            {
              type: 'team_base',
              bases: arena.bases.map((base) => ({
                team: teamId(base),
                bed: [...base.bed],
                spawn: [...base.spawn],
              })),
              respawn_seconds: RESPAWN_SECONDS,
            },
            { type: 'generators', generators },
            {
              type: 'shop',
              shops: arena.bases.map((base) => ({
                name: `${base.team.name} shop`,
                at: [...base.shop],
                way: 'trader',
                offers: offersFor(base),
              })),
            },
            { type: 'kit_on', start: kit, respawn: kit },
            { type: 'border', size: BORDER, centre: [0, 0] },
            { type: 'fall_out', below_y: arena.fallOutBelow, action: 'die' },
          ],
        },
        `The game: ${name.display}, made by the Bed Wars-style type, for ${count} teams of up to ${PER_TEAM}. Players wait on the middle island; ten seconds after two are there a round starts, they are split evenly into the teams and sent to their islands with the starter kit. Each island drops iron every 2 seconds and gold every 8, the middle diamonds every 30 seconds and an emerald every 60, and each island's trader sells wool of its colour, tools, swords, armour, a bow and golden apples for them. While a team's bed stands its players come back on their island ${RESPAWN_SECONDS} seconds after dying; once it is broken, a player of that team who dies is out. Falling below height ${arena.fallOutBelow} kills. The last team with a player in wins, and everyone goes back to the middle island, where the islands are placed again for the next round. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Bed Wars-style starter. */
export const bedWarsStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'bed-wars',
  title: 'Bed Wars-style',
  description:
    "Protect your team's bed, buy gear with resources from generators, break the others' beds. Two to four team islands round a middle island, high above the spawn: iron and gold at each island, diamonds and emeralds in the middle, a trader on each island, and the islands placed again for every round. It plays as a vanilla data pack.",
  layers: ['datapack'],
  build: bedWarsBundle,
  parameters: BED_WARS_PARAMETERS,
  extra: { game: { category: 'team', players: [4, 16] } },
};
