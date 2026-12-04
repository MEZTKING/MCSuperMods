/**
 * The game type Build battle (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and B748):
 * "Build to a theme against the clock, then everyone votes."
 *
 * It makes one `msm:game` of the type `build_battle`: the lobby of `content/arenas-hidden.ts` (a
 * railed platform of quartz high above the spawn) placed when the first player joins, and beside
 * it sixteen plots of 16 by 16, four to a row, which the game's `plots` mechanic builds as
 * barrier boxes with grass floors; an objective of points on the sidebar; and the game: a round
 * starts ten seconds after two players are waiting. Each player gets a plot of their own in
 * creative mode, a theme is picked at random and shown as a title, and the builders have five
 * minutes (a builder who leaves their plot is moved back; the walls are built again every five
 * seconds). Then everyone judges each plot in turn, a vote from 1 to 5 in a dialog, their own
 * left out; the votes are the builder's points, and the most points win. All of it lowers to
 * plain data pack files: it plays without mods (the B740 spike's K25 and K28), with one limit the
 * Game Studio states (GL19): a modified client can place a few blocks past a plot's wall.
 */
import type { BundleContext, ContentBundle, StarterParameter } from '@msm/plugin-api';
import { buildBattleArena } from '../../content/arenas-hidden';
import { element, KINDS, packElement, rl } from '../../content/bundle';
import {
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameName,
  nameParameter,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The Build battle starter's questions (D7): the name. */
export const BUILD_BATTLE_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Build battle'),
]);

/** How long the builders have, in seconds (the round's length; judging comes after). */
const BUILD_SECONDS = 300;
/** How long each plot is judged, in seconds. */
const JUDGE_SECONDS = 20;

/** The themes a round picks from, with their weights. */
export const BUILD_BATTLE_THEMES = Object.freeze([
  { name: 'A castle', weight: 3 },
  { name: 'A pirate ship', weight: 2 },
  { name: 'A tree house', weight: 3 },
  { name: 'A dragon', weight: 2 },
  { name: 'A rocket', weight: 2 },
  { name: 'A lighthouse', weight: 2 },
  { name: 'A windmill', weight: 2 },
  { name: 'A giant cake', weight: 2 },
  { name: 'A volcano', weight: 1 },
  { name: 'An underwater base', weight: 1 },
  { name: 'A haunted house', weight: 1 },
  { name: 'A robot', weight: 1 },
]);

export function buildBattleBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(BUILD_BATTLE_PARAMETERS, context);
  const id = name.id;
  const arena = buildBattleArena();
  const { plots } = arena;
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/lobby`);
  const points = rl(namespace, `${id}/points`);

  return {
    elements: [
      packElement(
        namespace,
        `${projectName}: ${name.display}, a Build battle game`,
        GAME_PACK_NOTES,
      ),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Wait on the platform; a round starts when two players are here. Each builder gets a plot and a theme, and ${BUILD_SECONDS / 60} minutes to build it. Then everyone judges each plot from 1 to 5, and the most points win.`,
          gameRules: { spawn_monsters: false },
          start: { structure: template, at: [...arena.corner], spawn: [...arena.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the lobby ${template} is placed with its corner at ${arena.corner.join(' ')}, high above the spawn, and the world spawn is set on it. Players wait in adventure mode on normal difficulty, monsters do not spawn, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        arena.data,
        `The lobby: a platform of smooth quartz ${arena.size[0]} blocks square, railed with glass, with stripes of coloured concrete and a lantern at each corner. The plots are south of it, built by the game. Drawn from vanilla blocks named by id; change it in the Structure Studio.`,
      ),
      element(
        points,
        'msm:objective',
        { criterion: 'dummy', name: 'Points', display: 'sidebar', render: 'integer' },
        "Each builder's points on the sidebar: the votes their plot got this round. The most points win.",
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'build_battle',
          name: name.display,
          players: { min: 2, max: plots.count },
          round: {
            kind: 'rounds',
            start: 'enough_players',
            countdown: 10,
            length: BUILD_SECONDS,
            win: [{ type: 'most_points', objective: points, by: 'players' }],
            after: 'lobby',
          },
          lobby: { spawn: [...arena.lobby], teams: 'none' },
          mechanics: [
            {
              type: 'plots',
              origin: [...plots.origin],
              size: plots.size,
              height: plots.height,
              count: plots.count,
              per_row: plots.perRow,
              gap: plots.gap,
              rewall_seconds: 5,
              move_back: true,
              reset_between_rounds: true,
            },
            {
              type: 'themes',
              themes: BUILD_BATTLE_THEMES.map((theme) => ({ ...theme })),
              show_title: true,
            },
            { type: 'voting', highest: 5, seconds_per_plot: JUDGE_SECONDS, skip_own: true },
          ],
        },
        `The game: ${name.display}, made by the Build battle type, for 2 to ${plots.count} players. Players wait on the platform; ten seconds after two are there a round starts. Each builder gets a plot of ${plots.size} by ${plots.size}, ${plots.height} high, in creative mode, and a theme picked at random is shown to everyone. A builder who leaves their plot is moved back, and the walls are built again every five seconds. After ${BUILD_SECONDS / 60} minutes (or once every builder types /trigger ${namespace}.msm_built), everyone judges each plot in turn for ${JUDGE_SECONDS} seconds, a vote from 1 to 5, their own left out. The votes are the builder's points, and the most points win; the plots are cleared for the next round. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Build battle starter. */
export const buildBattleStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'build-battle',
  title: 'Build battle',
  description:
    'Build to a theme against the clock, then everyone votes. Sixteen walled plots beside a lobby high above the spawn, a theme picked at random, five minutes to build and a vote from 1 to 5 on each plot. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: buildBattleBundle,
  parameters: BUILD_BATTLE_PARAMETERS,
  extra: { game: { category: 'creative', players: [2, 16] } },
};
