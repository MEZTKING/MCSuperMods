/**
 * The checks of the `checkpoints` mechanic of `msm:game` (ADR 0132 D2; B747). Codes:
 *
 * - `games.checkpoints.overlap` (warning): two checkpoints, or a checkpoint and the finish, share
 *   blocks, so a runner standing there reaches both at once.
 * - `games.checkpoints.fall-on-course` (warning): the fall box takes in a checkpoint or the finish,
 *   so a runner there is sent back at once.
 * - `games.checkpoints.no-fall-box` (warning): "falling" is a way back but there is no fall box.
 * - `games.checkpoints.fall-unused` (info): a fall box, but "falling" is not a way back.
 * - `games.checkpoints.no-way-back` (info): no way back at all: a runner who misses a jump walks
 *   back by themselves.
 * - `games.checkpoints.no-race` (info): a game in rounds whose finish ends nothing (no
 *   `first_to_finish` win): runners who finish wait for the round's end.
 * - `games.checkpoints.no-winner` (info): an endless game (Parkour's way "Free") with no win:
 *   nobody wins, and each runner plays for their best time (B890).
 * - `games.checkpoints.no-respawn-rule` (warning): "dying" is a way back but the target lists no
 *   `immediate_respawn` game rule, so a runner who dies sees the death screen first.
 */
import type { JsonObject, Problem } from '@msm/plugin-api';
import { readCheckpoints } from '../lowering/game/mechanics/checkpoints';
import type { FloorBox } from '../lowering/game/mechanics/floor';
import { readGame } from '../lowering/game/names';
import type { MechanicCheck } from './index';

/** Every code the checkpoints check reports. */
export const CHECKPOINTS_PROBLEM_CODES = Object.freeze([
  'games.checkpoints.overlap',
  'games.checkpoints.fall-on-course',
  'games.checkpoints.no-fall-box',
  'games.checkpoints.fall-unused',
  'games.checkpoints.no-way-back',
  'games.checkpoints.no-race',
  'games.checkpoints.no-winner',
  'games.checkpoints.no-respawn-rule',
] as const);

type Code = (typeof CHECKPOINTS_PROBLEM_CODES)[number];

/** Whether two boxes share a block. */
export const boxesMeet = (a: FloorBox, b: FloorBox): boolean =>
  a.min.every((n, i) => n <= (b.max[i] as number) && (b.min[i] as number) <= (a.max[i] as number));

/** Checks one `checkpoints` mechanic. */
export const checkCheckpoints: MechanicCheck = (
  mechanic: JsonObject,
  { game, path, input },
): Problem[] => {
  const problems: Problem[] = [];
  const report = (severity: Problem['severity'], code: Code, at: string, message: string) => {
    problems.push({
      severity,
      code,
      elementId: game.id,
      elementKind: game.kind,
      path: `${path}${at}`,
      message,
    });
  };
  const settings = readCheckpoints(mechanic);
  const model = readGame(game);
  const course: { box: FloorBox; at: string; name: string }[] = settings.checkpoints.map(
    (place, i) => ({ box: place.box, at: `/checkpoints/${i}`, name: `checkpoint ${i + 1}` }),
  );
  if (settings.finish !== undefined) {
    course.push({ box: settings.finish, at: '/finish', name: 'the finish' });
  }
  for (let i = 0; i < course.length; i += 1) {
    for (let j = i + 1; j < course.length; j += 1) {
      const [a, b] = [course[i], course[j]] as [(typeof course)[number], (typeof course)[number]];
      if (!boxesMeet(a.box, b.box)) continue;
      report(
        'warning',
        'games.checkpoints.overlap',
        b.at,
        `${b.name[0]?.toUpperCase()}${b.name.slice(1)} shares blocks with ${a.name}: move them apart so each is reached on its own.`,
      );
    }
  }
  const ways = new Set(settings.back);
  if (settings.fall !== undefined) {
    const hit = course.find((one) => boxesMeet(one.box, settings.fall as FloorBox));
    if (hit !== undefined) {
      report(
        'warning',
        'games.checkpoints.fall-on-course',
        '/fall',
        `The fall box takes in ${hit.name}, so a runner there is sent back at once. Keep it below the course.`,
      );
    }
    if (!ways.has('fall')) {
      report(
        'info',
        'games.checkpoints.fall-unused',
        '/fall',
        'There is a fall box, but falling is not a way back: add it to the ways back, or take the box out.',
      );
    }
  } else if (ways.has('fall')) {
    report(
      'warning',
      'games.checkpoints.no-fall-box',
      '/back',
      'Falling is a way back, but there is no fall box: draw one below the course.',
    );
  }
  if (settings.back.length === 0) {
    report(
      'info',
      'games.checkpoints.no-way-back',
      '/back',
      'There is no way back to the last checkpoint: a runner who misses a jump has to walk back.',
    );
  }
  if (!model.endless && !model.wins.some((win) => win.type === 'first_to_finish')) {
    report(
      'info',
      'games.checkpoints.no-race',
      '',
      'Finishing does not end the round: add the win "First to the finish" for a race.',
    );
  }
  if (model.endless && model.wins.length === 0) {
    report(
      'info',
      'games.checkpoints.no-winner',
      '',
      settings.keepBest
        ? 'Nobody wins this course: players run it any time, and each runner’s best time is kept.'
        : 'Nobody wins this course: players run it any time. Keep each runner’s best time to give them something to beat.',
    );
  }
  if (
    ways.has('death') &&
    input.target.gameRules?.forGames?.includes('immediate_respawn') !== true
  ) {
    report(
      'warning',
      'games.checkpoints.no-respawn-rule',
      '/back',
      'This version of Minecraft has no game rule for respawning at once, so a runner who dies sees the death screen first.',
    );
  }
  return problems;
};
