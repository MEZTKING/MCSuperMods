/**
 * The game type King of the hill (ADR 0132; plan `docs/PLAN-game-studio.md` B884): "Hold the hill
 * to score; first to the target wins."
 *
 * It makes one `msm:game` of the type `king_of_the_hill`: the field of `content/arenas-team.ts`
 * with two bases, west and east, and the hill in the middle (a raised square of polished andesite
 * with a gold block in its centre), placed high above the spawn when the first player joins, with
 * the world spawn on the hill, which is the lobby; a `msm:team` per team; an `msm:area` for the
 * hill; the points objective; a kit (a stone sword, a bow and arrows, bread); and the game: a
 * round starts ten seconds after two players are waiting, the players are split into the teams and
 * sent to their bases, and each second the only team on the hill scores a point (nobody scores
 * while both are on it); a boss bar for each team shows its points; players come back at their
 * base three seconds after dying (each team's bed is sealed in bedrock under its base); falling
 * off the field kills; the first team to 100 points wins. When everyone is back in the lobby the
 * field is placed again, and again as each round starts. All of it lowers to plain data pack files: it plays without mods.
 */
import type { BundleContext, ContentBundle, StarterParameter } from '@msm/plugin-api';
import { hillArena } from '../../content/arenas-team';
import { element, KINDS, packElement, rl } from '../../content/bundle';
import {
  baseAreaElements,
  type TeamFieldIds,
  teamElements,
  teamFieldBases,
  teamFieldFunctions,
  teamFieldKit,
} from './capture-the-flag';
import {
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameName,
  nameParameter,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The King of the hill starter's questions (D7): the name. */
export const KING_OF_THE_HILL_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('King of the hill'),
]);

/** The games kind of a scoreboard objective. */
const OBJECTIVE_KIND = 'msm:objective';

/** The most players on one team. */
const PER_TEAM = 10;

/** The points that win (E9: a point a second, first to 100). */
const POINTS_TO_WIN = 100;

export function kingOfTheHillBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(KING_OF_THE_HILL_PARAMETERS, context);
  const id = name.id;
  const arena = hillArena();
  const hillBox = arena.hill as NonNullable<typeof arena.hill>;
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/field`);
  const kit = rl(namespace, `${id}/field_kit`);
  const points = rl(namespace, `${id}/points`);
  const hill = rl(namespace, `${id}/hill`);
  const ids: TeamFieldIds = {
    team: (base) => rl(namespace, `${id}/${base.team.word}`),
    base: (base) => rl(namespace, `${id}/${base.team.word}_base`),
  };

  return {
    elements: [
      packElement(
        namespace,
        `${projectName}: ${name.display}, a King of the hill game`,
        GAME_PACK_NOTES,
      ),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait on the hill in the middle; a round starts when two players are here. Stand on the hill with nobody from the other team to score a point a second.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...arena.corner], spawn: [...arena.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the field ${template} is placed with its corner at ${arena.corner.join(' ')}, high above the spawn, and the world spawn is set on the hill in its middle. Players wait in adventure mode on normal difficulty (the round puts them in survival), monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        arena.data,
        "The field: forty-one blocks across of grass on dirt and stone, low walls of stone bricks and oak posts for cover, the hill in the middle (seven by seven of polished andesite, one block up, with a gold block in its centre) and two bases, Red to the west and Blue to the east, each nine by nine of its team's concrete with a post at each corner. Each team's bed lies under the back of its base, sealed in bedrock, so it never breaks. Drawn from vanilla blocks named by id; change it in the Structure Studio.",
      ),
      ...teamElements(arena, ids),
      ...baseAreaElements(arena, ids, 'four blocks high, where its players start and come back.'),
      element(
        hill,
        GAME_TYPE_KINDS.area,
        {
          name: 'Hill',
          dimension: 'minecraft:overworld',
          from: [...hillBox.from],
          to: [...hillBox.to],
        },
        'The hill: the square of polished andesite in the middle of the field and the air above it, three blocks high. A team scores while its players are the only ones on it.',
      ),
      element(
        points,
        OBJECTIVE_KIND,
        { criterion: 'dummy', name: 'Hill points', display: 'list', render: 'integer' },
        "The hill points: each second the only team on the hill scores one, given to one of its players there. A team has the sum of its players, shown on its boss bar; the first team to 100 wins. Each player's own points show in the player list.",
      ),
      teamFieldKit(kit),
      ...teamFieldFunctions(namespace, id, name.display, arena, template),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'king_of_the_hill',
          name: name.display,
          players: { min: 2, max: 2 * PER_TEAM },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 10,
            win: [{ type: 'score_target', objective: points, target: POINTS_TO_WIN, by: 'teams' }],
            after: 'lobby',
          },
          lobby: { spawn: [...arena.lobby], teams: 'auto' },
          mechanics: [
            teamFieldBases(arena, ids),
            {
              type: 'hill',
              hills: [hill],
              points,
              points_per_second: 1,
              contested: 'nobody',
              by: 'teams',
            },
            { type: 'kit_on', start: kit, respawn: kit },
            { type: 'fall_out', below_y: arena.fallOutBelow, action: 'die' },
          ],
        },
        `The game: ${name.display}, made by the King of the hill type, for two teams of up to ${PER_TEAM}. Players wait on the hill; ten seconds after two are there a round starts, they are split evenly into Red and Blue and sent to their bases with the field kit. Each second a team whose players are the only ones on the hill scores a point; while both teams are on it nobody scores. A boss bar for each team shows its points. Players come back at their base three seconds after dying, and falling off the field kills. The first team to ${POINTS_TO_WIN} points wins, and everyone goes back to the hill. The field is placed again whole when everyone is back and as each round starts. Change any of it in the Game Studio (up to three hills that take turns are in More options); it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The King of the hill starter. */
export const kingOfTheHillStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'king-of-the-hill',
  title: 'King of the hill',
  description:
    'Hold the hill to score; first to the target wins. Two bases either side of a hill in the middle of a field high above the spawn: the only team on the hill scores a point a second, first to 100 wins. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: kingOfTheHillBundle,
  parameters: KING_OF_THE_HILL_PARAMETERS,
  extra: { game: { category: 'team', players: [2, 20] } },
};
