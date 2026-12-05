/**
 * The game type Capture the flag (ADR 0132; plan `docs/PLAN-game-studio.md` B884): "Take the
 * other team’s banner to your base."
 *
 * It makes one `msm:game` of the type `capture_the_flag`: the field of `content/arenas-team.ts`
 * (a base for each of two to four teams round a field of grass with low walls for cover), placed
 * high above the spawn when the first player joins, with the world spawn in the middle of the
 * field, which is the lobby; a `msm:team` per team, named after its colour so its flag is a banner
 * of that colour; an `msm:area` per base; the captures objective; a kit (a stone sword, a bow and
 * arrows, bread); and the game: a round starts ten seconds after two players are waiting, the
 * players are split into the teams and sent to their bases (a function on the game's `started`
 * hook), a player who walks into another team's base takes its flag (worn on the head, glowing),
 * drops it where they die, and captures it in their own base while their own flag is at home; a
 * dropped flag goes home when a teammate touches it or after 15 seconds; players come back at
 * their base three seconds after dying (each team's bed is sealed in bedrock under its base, so
 * it never breaks); falling off the field kills; the first team to three captures wins. When
 * a round starts, and again when everyone is back in the lobby, the field is cleared and placed
 * again (a function on the `starting` and `lobby` hooks). All of it lowers to plain data pack files: it plays without mods.
 */
import type {
  BundleContext,
  ContentBundle,
  ContentBundleElement,
  JsonObject,
  ResourceLocation,
  StarterParameter,
} from '@msm/plugin-api';
import { flagArena, type TeamArena, type TeamArenaBase } from '../../content/arenas-team';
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

/** The Capture the flag starter's questions (D7): the name and how many teams. */
export const CAPTURE_THE_FLAG_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Capture the flag'),
  {
    id: 'teams',
    label: 'How many teams?',
    description:
      'Each team gets a base with its flag at the edge of the field: two, three or four.',
    group: 'Game',
    type: 'choice',
    default: '2',
    choices: TEAM_COUNTS.map((value) => ({ value, label: `${value} teams` })),
  },
]);

/** The games kind of a scoreboard objective. */
const OBJECTIVE_KIND = 'msm:objective';

/** The most players on one team. */
const PER_TEAM = 5;

/** How long a player waits before coming back at their base, in seconds. */
const RESPAWN_SECONDS = 3;

/** The captures that win (E8: first to 3). */
const CAPTURES_TO_WIN = 3;

/** How long a dropped flag lies before it goes home by itself (E8). */
const HOME_AFTER_SECONDS = 15;

const stack = (item: string, count: number, components?: JsonObject): JsonObject =>
  components === undefined ? { item, count } : { item, count, components };

/** The teams, areas, kit, functions and game of a team field: what both team types share. */
export interface TeamFieldIds {
  readonly team: (base: TeamArenaBase) => ResourceLocation;
  readonly base: (base: TeamArenaBase) => ResourceLocation;
}

/** The teams of a team arena, one element each. */
export function teamElements(arena: TeamArena, ids: TeamFieldIds): ContentBundleElement[] {
  return arena.bases.map((base) =>
    teamElement(
      ids.team(base),
      base.team.name,
      base.team.colour,
      `The ${base.team.name} team: ${base.team.colour.replaceAll('_', ' ')} names with a [${base.team.name}] tag, and team mates cannot hurt each other. Its base is the ${base.team.dye} one; the game splits the players into the teams when a round starts.`,
    ),
  );
}

/** The bases of a team arena as `msm:area`s. */
export function baseAreaElements(
  arena: TeamArena,
  ids: TeamFieldIds,
  what: string,
): ContentBundleElement[] {
  return arena.bases.map((base) =>
    element(
      ids.base(base),
      GAME_TYPE_KINDS.area,
      {
        name: `${base.team.name} base`,
        dimension: 'minecraft:overworld',
        from: [...base.from],
        to: [...base.to],
      },
      `The ${base.team.name} team's base: the square of ${base.team.dye} concrete and the air above it, ${what}`,
    ),
  );
}

/** The kit every player of a team field gets at the start and after each respawn. */
export function teamFieldKit(id: ResourceLocation): ContentBundleElement {
  return element(
    id,
    GAME_TYPE_KINDS.kit,
    {
      name: 'Field kit',
      items: [
        stack('minecraft:stone_sword', 1),
        stack('minecraft:bow', 1),
        stack('minecraft:arrow', 16),
        stack('minecraft:bread', 8),
      ],
      clear_first: true,
    },
    'The kit every player gets when a round starts and after each respawn: a stone sword, a bow with sixteen arrows and eight bread. It gives no helmet: a flag carrier wears the flag there.',
  );
}

/** The Team bases mechanic of a team field: the sealed beds and the spawn pads. */
export function teamFieldBases(arena: TeamArena, ids: TeamFieldIds): JsonObject {
  return {
    type: 'team_base',
    bases: arena.bases.map((base) => ({
      team: ids.team(base),
      bed: [...base.bed],
      spawn: [...base.spawn],
    })),
    respawn_seconds: RESPAWN_SECONDS,
  };
}

/** The function that sends each team to its base, and the one that places the field again. */
export function teamFieldFunctions(
  namespace: string,
  id: string,
  display: string,
  arena: TeamArena,
  template: string,
): ContentBundleElement[] {
  const toBases = rl(namespace, `${id}/to_bases`);
  const rebuild = rl(namespace, `${id}/rebuild`);
  const inRound = gameTagOf(namespace, id, 'in');
  const [x0, y0, z0] = arena.clearFrom;
  const [x1, y1, z1] = arena.clearTo;
  return [
    functionElement(
      toBases,
      [
        `# Sends each team of a round of ${display} to its base (the game's started hook).`,
        ...arena.bases.map(
          (base) =>
            `tp @a[tag=${inRound},team=${teamOf(namespace, `${id}/${base.team.word}`)}] ${base.spawn[0] + 0.5} ${base.spawn[1]} ${base.spawn[2] + 0.5}`,
        ),
      ],
      "Sends each team's players to their base when the round starts: the game runs it from its started hook (the function tag beside it), after splitting the teams.",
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
        `# Clears the field of ${display} and places it again (the game's starting and lobby hooks).`,
        `fill ${x0} ${y0} ${z0} ${x1} ${y1} ${z1} minecraft:air`,
        `place template ${template} ${arena.corner.join(' ')}`,
        `kill @e[type=minecraft:item,x=${x0},y=${y0},z=${z0},dx=${x1 - x0},dy=${y1 - y0},dz=${z1 - z0}]`,
      ],
      'Clears the field, with anything built or broken on it, and places it again whole; then removes the items left lying there. The game runs it from its starting hook, as each round begins and before the teams are sent to their bases, and from its lobby hook, once everyone is back in the middle after a round. The field is near the spawn, so its chunks are loaded while players wait there.',
    ),
    hookElement(
      namespace,
      id,
      'starting',
      [rebuild],
      `Hangs ${rebuild} on the game's starting hook, so every round starts on a whole field. The export merges it with the hook the game writes.`,
    ),
    hookElement(
      namespace,
      id,
      'lobby',
      [rebuild],
      `Hangs ${rebuild} on the game's lobby hook. The export merges it with the hook the game writes.`,
    ),
  ];
}

export function captureTheFlagBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(CAPTURE_THE_FLAG_PARAMETERS, context);
  const id = name.id;
  const answer = stringValue(readValues(CAPTURE_THE_FLAG_PARAMETERS, context), 'teams');
  const count = TEAM_COUNTS.includes(answer as (typeof TEAM_COUNTS)[number]) ? Number(answer) : 2;
  const arena = flagArena(count);
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/field`);
  const kit = rl(namespace, `${id}/field_kit`);
  const captures = rl(namespace, `${id}/captures`);
  const ids: TeamFieldIds = {
    team: (base) => rl(namespace, `${id}/${base.team.word}`),
    base: (base) => rl(namespace, `${id}/${base.team.word}_base`),
  };
  const teamNames = arena.bases.map((base) => base.team.name).join(', ');

  return {
    elements: [
      packElement(
        namespace,
        `${projectName}: ${name.display}, a Capture the flag game`,
        GAME_PACK_NOTES,
      ),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait in the middle of the field; a round starts when two players are here. Walk into another team's base to take its flag, and carry it to your own base while your flag is at home.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...arena.corner], spawn: [...arena.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the field ${template} is placed with its corner at ${arena.corner.join(' ')}, high above the spawn, and the world spawn is set in its middle. Players wait in adventure mode on normal difficulty (the round puts them in survival), monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        arena.data,
        `The field: forty-one blocks across of grass on dirt and stone, low walls of stone bricks and oak posts for cover, and ${count} bases (${teamNames}) at its edges, each nine by nine of its team's concrete with a post at each corner and its banner in the middle. Each team's bed lies under the back of its base, sealed in bedrock, so it never breaks. Drawn from vanilla blocks named by id; change it in the Structure Studio.`,
      ),
      ...teamElements(arena, ids),
      ...baseAreaElements(
        arena,
        ids,
        "four blocks high. A player of another team who walks in takes the team's flag; a player of this team who walks in carrying a flag captures it.",
      ),
      element(
        captures,
        OBJECTIVE_KIND,
        { criterion: 'dummy', name: 'Captures', display: 'sidebar', render: 'integer' },
        'The captures: each player scores one for each flag they carry home. A team has the sum of its players; the first team to three wins. Shown on the sidebar.',
      ),
      teamFieldKit(kit),
      ...teamFieldFunctions(namespace, id, name.display, arena, template),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'capture_the_flag',
          name: name.display,
          players: { min: 2, max: count * PER_TEAM },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 10,
            win: [
              { type: 'score_target', objective: captures, target: CAPTURES_TO_WIN, by: 'teams' },
            ],
            after: 'lobby',
          },
          lobby: { spawn: [...arena.lobby], teams: 'auto' },
          // The flag first: a carrier who dies drops the flag before Team bases asks whether
          // they come back (a player put out with no bed still drops it where they fell).
          mechanics: [
            {
              type: 'flag',
              flags: arena.bases.map((base) => ({
                team: ids.team(base),
                at: [...base.flag],
                base: ids.base(base),
              })),
              worn: true,
              glows: true,
              home_after_seconds: HOME_AFTER_SECONDS,
              teammate_returns: true,
              needs_own_flag_home: true,
              captures,
            },
            teamFieldBases(arena, ids),
            { type: 'kit_on', start: kit, respawn: kit },
            { type: 'fall_out', below_y: arena.fallOutBelow, action: 'die' },
          ],
        },
        `The game: ${name.display}, made by the Capture the flag type, for ${count} teams of up to ${PER_TEAM}. Players wait in the middle of the field; ten seconds after two are there a round starts, they are split evenly into the teams and sent to their bases with the field kit. A player who walks into another team's base takes its flag: they wear its banner and glow, so everyone sees them. A carrier who dies drops the flag where they fell; a teammate of the flag's team who touches it sends it home, and so does lying there ${HOME_AFTER_SECONDS} seconds. A carrier who walks into their own base while their own flag is at home captures it. Players come back at their base ${RESPAWN_SECONDS} seconds after dying, and falling off the field kills. The first team to ${CAPTURES_TO_WIN} captures wins, and everyone goes back to the middle. The field is placed again whole when everyone is back and as each round starts. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Capture the flag starter. */
export const captureTheFlagStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'capture-the-flag',
  title: 'Capture the flag',
  description:
    'Take the other team’s banner to your base. Two to four bases round a field high above the spawn: walk into a base to take its flag, carry it home while your own flag is there, first team to three captures wins. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: captureTheFlagBundle,
  parameters: CAPTURE_THE_FLAG_PARAMETERS,
  extra: { game: { category: 'team', players: [4, 20] } },
};
