/**
 * The game type Parkour (ADR 0132; plan `docs/PLAN-game-studio.md` section 2 and B747):
 * "Checkpoints, a timer and a leaderboard on your own course."
 *
 * It makes one `msm:game` of the type `parkour`: the course of `content/arenas-run.ts` (single
 * blocks and pads in the air over three checkpoints to an emerald finish, climbing as it goes),
 * placed high above the spawn when the first player joins, with the world spawn on its waiting
 * pad; an `msm:objective` for the best times, shown on the lobby's board as minutes, seconds and
 * hundredths; and a function that clears them. In a race (the default) a round starts ten
 * seconds after a player is waiting; every runner starts at the first checkpoint, the clock
 * running, and the first to the finish wins (or nobody, after five minutes); in a free course
 * players run it whenever they like and start again at the finish. Each checkpoint reached in
 * order sets the runner's spawn point and says so above the hotbar (K26); a runner gets back to
 * the last one by falling under the course, by dying (respawning at once for the round), with
 * the carrot on a stick in the last hotbar slot or by typing `/trigger <ns>.msm_back`. Each
 * runner's best time is kept. All of it lowers to plain data pack files: it plays without mods.
 */
import type { BundleContext, ContentBundle, StarterParameter } from '@msm/plugin-api';
import { parkourCourse } from '../../content/arenas-run';
import { element, KINDS, packElement, rl } from '../../content/bundle';
import { readValues, stringValue } from '../../content/parameters';
import {
  dotted,
  functionElement,
  GAME_PACK_NOTES,
  GAME_TYPE_KINDS,
  gameName,
  nameParameter,
  worldSetupData,
} from './common';
import type { GameTypeStarterSpec } from './spec';

/** The ways to play a course: a race in rounds, or a course to run any time. */
export const PARKOUR_WAYS: readonly { value: string; label: string }[] = Object.freeze([
  { value: 'race', label: 'A race: the first to the finish wins' },
  { value: 'free', label: 'Free: run it any time for your best time' },
]);

/** The Parkour starter's questions (D7): the name and the way to play it. */
export const PARKOUR_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Parkour'),
  {
    id: 'way',
    label: 'How is it played?',
    description: 'Both keep each runner’s best time.',
    group: 'Game',
    type: 'choice',
    default: 'race',
    choices: PARKOUR_WAYS.map(({ value, label }) => ({ value, label })),
  },
]);

/** The objective kind: not one of the game types' shared kinds. */
const OBJECTIVE_KIND = 'msm:objective';

/** How long a race may last, in seconds, before it ends with nobody the winner. */
const ROUND_SECONDS = 300;

export function parkourBundle(context: BundleContext): ContentBundle {
  const { namespace, projectName } = context;
  const name = gameName(PARKOUR_PARAMETERS, context);
  const id = name.id;
  const race = stringValue(readValues(PARKOUR_PARAMETERS, context), 'way') !== 'free';
  const course = parkourCourse();
  const game = rl(namespace, id);
  const template = rl(namespace, `${id}/course`);
  const best = rl(namespace, `${id}/best`);
  const clear = rl(namespace, `${id}/clear_best`);
  const box = (one: { from: readonly number[]; to: readonly number[] }) => ({
    from: [...one.from],
    to: [...one.to],
  });
  const round = race
    ? {
        kind: 'rounds',
        start: 'enough_players',
        countdown: 10,
        length: ROUND_SECONDS,
        win: [{ type: 'first_to_finish' }],
        after: 'lobby',
      }
    : { kind: 'endless', start: 'world_start', countdown: 0, win: [], after: 'stay' };
  const howWords = race
    ? 'A race starts ten seconds after a player is waiting: everyone starts at the first checkpoint with the clock running, and the first to the finish wins (or nobody, after five minutes); then everyone goes back to the waiting pad.'
    : 'The course is open from the moment the world starts: each player who joins runs it, and starts again from the first checkpoint after the finish.';
  return {
    elements: [
      packElement(namespace, `${projectName}: ${name.display}, a Parkour game`, GAME_PACK_NOTES),
      element(
        rl(namespace, `${id}/world`),
        GAME_TYPE_KINDS.worldSetup,
        worldSetupData({
          gameMode: 'adventure',
          message: `Welcome to ${name.display}! Jump from checkpoint to checkpoint to the emerald finish. Fall, and you are back at your last checkpoint; use the carrot on a stick to go back by yourself.`,
          gameRules: { spawn_monsters: false, fall_damage: false },
          start: { structure: template, at: [...course.corner], spawn: [...course.lobbyInside] },
        }),
        `How the world starts: your own world (no World Type to pick). When the first player joins, the course ${template} is placed with its corner at ${course.corner.join(' ')}, high above the spawn, and the world spawn is set on its waiting pad. Players are in adventure mode on normal difficulty, monsters do not spawn and falls do not hurt, and each new player gets a welcome, once. It lowers to plain data pack files.`,
      ),
      element(
        template,
        KINDS.structureTemplate,
        course.data,
        `The course: a waiting pad with lanterns, three lime checkpoints and an emerald finish, joined by jumps of quartz one and two blocks apart that climb as they go, in the air. Drawn from vanilla blocks named by id; change it in the Structure Studio, and move the checkpoints with it.`,
      ),
      element(
        best,
        OBJECTIVE_KIND,
        { criterion: 'dummy', name: 'Best time', display: 'none', render: 'integer' },
        `Each runner's best time, kept by the game's checkpoints as a number of ticks below zero (so the highest is the fastest), shown on the lobby's board as minutes, seconds and hundredths.`,
      ),
      functionElement(
        clear,
        [
          `# Clears every best time of ${name.display}.`,
          `scoreboard players reset * ${dotted(namespace, `${id}/best`)}`,
        ],
        `Clears every runner's best time: run it to start the board again.`,
      ),
      element(
        game,
        GAME_TYPE_KINDS.game,
        {
          type: 'parkour',
          name: name.display,
          players: { min: 1, max: 50 },
          round,
          lobby: {
            spawn: [...course.lobby],
            teams: 'none',
            board: { objective: best, shows: 'time', slot: 'sidebar' },
          },
          mechanics: [
            {
              type: 'checkpoints',
              checkpoints: course.checkpoints.map((one) => ({
                ...box(one),
                spawn: [...one.spawn],
              })),
              finish: box(course.finish),
              fall: box(course.fall),
              back: ['fall', 'death', 'item', 'trigger'],
              keep_best: true,
            },
          ],
        },
        `The game: ${name.display}, made by the Parkour type. ${howWords} Each checkpoint, reached in order, sets the runner's spawn point and says so above the hotbar; a runner goes back to the last one by falling under the course, by dying, with the carrot on a stick in the last hotbar slot or by typing /trigger ${dotted(namespace, 'msm_back')}. Each runner's best time is kept and shown on the waiting pad's board. Change any of it in the Game Studio; it all lowers to plain data pack files.`,
      ),
    ],
    assets: [],
  };
}

/** The Parkour starter. */
export const parkourStarter: GameTypeStarterSpec = {
  listed: true,
  id: 'parkour',
  title: 'Parkour',
  description:
    'Checkpoints, a timer and a leaderboard on your own course. A course of jumps high above the spawn with three checkpoints and a finish: race to it, or run it any time for your best time, shown on the board. It plays as a vanilla data pack.',
  layers: ['datapack'],
  build: parkourBundle,
  parameters: PARKOUR_PARAMETERS,
  extra: { game: { category: 'course', players: [1, 50] } },
};
