/**
 * The mechanic `grace` of `msm:game` (ADR 0132 D2; B746, the B740 spike's K31): a safe start.
 * For the first `seconds` of a round players cannot hurt each other: the game rule `pvp` is off
 * (B720 ran it; a hit between players does nothing), an action bar counts the time down, and when
 * it is over everyone is told and `pvp` is back on. When the round ends or is stopped the rule goes
 * back to what the round found (B883: recorded at the start, so a world without hits between
 * players stays so). Mobs, falls and the border still hurt.
 *
 * The game rule is a version fact (`TargetFacts.gameRules.forGames`): on a target without `pvp`
 * the mechanic lowers to nothing and the check says so.
 *
 * Functions under `<ns>:msm_games/game/<path>/grace/`: `start` (hook `started`), `second` (hook
 * `second`; counts `#<path>.grace` down while it is above 0), `over` (at 0), `hand_back` (hooks
 * `ended`, `stopped`).
 */
import type { JsonObject, OutputFile, TargetFacts } from '@msm/plugin-api';
import { putBackRule, recordRule } from '../hand-back';
import type { MechanicLowering } from './index';
import { addGameIds, IdList, type MechanicIds, mechanicBuild, namesOf } from './kill-pair';

/**
 * Whether the Game Studio offers `grace` and its lowering is real (B746). While it was `false`,
 * a game that had it lowered nothing for it and its check reported one info problem.
 */
export const GRACE_LISTED = true;

/** The game rule a grace time turns off. */
export const PVP_RULE = 'pvp';

/** Whether the target names the `pvp` rule among the game types' rules. */
export const hasPvpRule = (target: TargetFacts): boolean =>
  target.gameRules?.forGames?.includes(PVP_RULE) === true;

/** How long a `grace` mechanic lasts, 1 to 3,600 seconds (60 when unset). */
export function graceSeconds(mechanic: JsonObject): number {
  const value = mechanic.seconds;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(3600, Math.max(1, Math.trunc(value)))
    : 60;
}

/** A time in words: "1 second", "30 seconds", "2 minutes", "1 minute 30 seconds". */
export function graceWords(seconds: number): string {
  const unit = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (seconds < 60) return unit(seconds, 'second');
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0
    ? unit(minutes, 'minute')
    : `${unit(minutes, 'minute')} ${unit(rest, 'second')}`;
}

/** Lowers the `grace` mechanic. */
export const lowerGrace: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = mechanicBuild(context);
  const { names, form, target } = build;
  if (!hasPvpRule(target)) return [];
  const seconds = graceSeconds(mechanic);
  const inRound = `@a[tag=${names.tag('in')}]`;
  const left = JSON.stringify([
    { text: 'Safe start: ' },
    { score: { name: names.holder('grace'), objective: names.objective } },
    { text: ' s left' },
  ]);
  const pvp = (on: boolean): string =>
    form('game_rule', { rule: PVP_RULE, rule_value: on ? 'true' : 'false' });
  return [
    build.file('grace/start', [
      recordRule(build, PVP_RULE),
      pvp(false),
      build.setHolder('grace', seconds),
      build.say('@a', `Safe start: nobody can hurt another player for ${graceWords(seconds)}.`),
    ]),
    build.file('grace/second', [
      build.ifHolder(
        'grace',
        '1..',
        form('score_remove', {
          holders: names.holder('grace'),
          objective: names.objective,
          score: 1,
        }),
      ),
      build.ifHolder('grace', '1..', form('actionbar', { players: inRound, text: left })),
      build.ifHolder('grace', '0', build.run('grace/over')),
    ]),
    build.file('grace/over', [
      build.setHolder('grace', -1),
      pvp(true),
      build.say('@a', 'The safe start is over: players can hurt each other now.'),
    ]),
    build.file('grace/hand_back', [build.setHolder('grace', -1), ...putBackRule(build, PVP_RULE)]),
    build.hookFile('started', [names.fn('grace/start')]),
    build.hookFile('second', [names.fn('grace/second')]),
    build.hookFile('ended', [names.fn('grace/hand_back')]),
    build.hookFile('stopped', [names.fn('grace/hand_back')]),
  ];
};

/** The ids the `grace` mechanic writes, for `gamesGeneratedIds` (every built-in target has `pvp`). */
export const graceGeneratedIds: MechanicIds = (_mechanic, element) =>
  addGameIds(
    new IdList(),
    namesOf(element),
    ['start', 'second', 'over', 'hand_back'].map((name) => `grace/${name}`),
    ['started', 'second', 'ended', 'stopped'],
  ).done();
