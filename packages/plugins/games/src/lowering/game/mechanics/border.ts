/**
 * The mechanic `border` of `msm:game` (ADR 0132 D2; B726): a world border round the game, in the
 * game's dimension. Set when a round has started, shrunk `after_seconds` into the round over
 * `seconds` (the round's `#<path>.time` counts the seconds gone), and handed back when the round
 * ends or is stopped (B883, ADR 0132 D11): the world's border, its size, centre, damage, buffer
 * and warning as B880's K46 read them on both targets ({@link WORLD_BORDER}; a command can read
 * only the size, and no form of the targets reads it). A game that keeps its border
 * (`keeps: ["border"]`, a Lifesteal season) sets it back to its own size instead, so the next
 * round starts in the whole arena.
 *
 * Functions under `<ns>:msm_games/game/<path>/border/`: `start` (hook `started`), `second` (hook
 * `second`, only for a shrink that waits), `hand_back` (hooks `ended` and `stopped`), or `end`
 * for a game that keeps its border.
 */
import type { Element, Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { dataOf, isRecord, num } from '../../shared-functions';
import { gameBuild } from '../build';
import type { MechanicLowering } from './index';
import { addGameIds, IdList, type MechanicIds, namesOf } from './kill-pair';

/**
 * Whether the border's batch 2 fields, `damage` and `warning` (ADR 0132 D2; B741's format), are
 * offered and lowered (B746). While it was `false` they were kept in the data, lowered to nothing,
 * and the game's check reported `games.not-ready` for them.
 *
 * Both are set in `start` with the size (the B740 spike's K32: `worldborder damage amount 1` and
 * `damage buffer 0` killed a player ten blocks outside in under a second; the warning time is a
 * `minecraft:time`, written in seconds with `s`). Since B883 they are handed back with the size
 * when the round ends ({@link WORLD_BORDER}).
 */
export const BORDER_2_LISTED = true;

/** The largest border Minecraft draws. */
export const MAX_BORDER = 59_999_968;

/**
 * The world's own border, which a round hands back (B880 K46, read on both targets: the border
 * of a world no command has changed): {@link MAX_BORDER} wide round 0, 0, 0.2 damage a second
 * for each block past a buffer of 5, a warning 5 blocks and 15 seconds away.
 */
export const WORLD_BORDER = Object.freeze({
  size: MAX_BORDER,
  centre: Object.freeze([0, 0] as const),
  damage: 0.2,
  buffer: 5,
  warningDistance: 5,
  warningSeconds: 15,
});

const width = (value: Json | undefined, fallback: number): number =>
  Math.min(MAX_BORDER, Math.max(1, Math.trunc(num(value, fallback))));

/** The settings of a `border` mechanic, with their defaults. */
export interface BorderSettings {
  readonly size: number;
  readonly centre: readonly [number, number];
  readonly shrink?: { readonly to: number; readonly seconds: number; readonly after: number };
  /** The damage a second for each block past the buffer, and the buffer, when set. */
  readonly damage?: { readonly amount: number; readonly buffer: number };
  /** The warning's distance in blocks and time in seconds, each when set. */
  readonly warning?: { readonly distance?: number; readonly seconds?: number };
}

/** A number kept between `min` and `max`, with at most two decimals (the form writes it as is). */
const between = (value: Json | undefined, min: number, max: number): number =>
  Math.round(Math.min(max, Math.max(min, num(value, min))) * 100) / 100;

const wholeOrUndefined = (value: Json | undefined, max: number): number | undefined =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(0, Math.trunc(value)))
    : undefined;

/** Reads a `border` mechanic. */
export function readBorder(mechanic: JsonObject): BorderSettings {
  const size = width(mechanic.size, 1000);
  const centre =
    Array.isArray(mechanic.centre) &&
    mechanic.centre.length === 2 &&
    mechanic.centre.every((n) => typeof n === 'number' && Number.isFinite(n))
      ? ([
          Math.trunc(mechanic.centre[0] as number),
          Math.trunc(mechanic.centre[1] as number),
        ] as const)
      : ([0, 0] as const);
  const shrink = isRecord(mechanic.shrink) ? mechanic.shrink : undefined;
  // Damage is set only whole (both numbers, as the schema asks): the vanilla values are a
  // version's facts, so a half-set damage is not filled in.
  const damage =
    isRecord(mechanic.damage) &&
    typeof mechanic.damage.amount === 'number' &&
    typeof mechanic.damage.buffer === 'number'
      ? mechanic.damage
      : undefined;
  const warningData = isRecord(mechanic.warning) ? mechanic.warning : undefined;
  const distance = wholeOrUndefined(warningData?.distance, 1000);
  const warnSeconds = wholeOrUndefined(warningData?.seconds, 3600);
  const warning =
    distance === undefined && warnSeconds === undefined
      ? undefined
      : {
          ...(distance === undefined ? {} : { distance }),
          ...(warnSeconds === undefined ? {} : { seconds: warnSeconds }),
        };
  return {
    size,
    centre,
    ...(damage === undefined
      ? {}
      : {
          damage: {
            amount: between(damage.amount, 0, 100),
            buffer: between(damage.buffer, 0, 1000),
          },
        }),
    ...(warning === undefined ? {} : { warning }),
    ...(shrink === undefined
      ? {}
      : {
          shrink: {
            to: width(shrink.to, size),
            seconds: Math.min(86_400, Math.max(1, Math.trunc(num(shrink.seconds, 60)))),
            after: Math.min(86_400, Math.max(0, Math.trunc(num(shrink.after_seconds, 0)))),
          },
        }),
  };
}

/** Lowers the `border` mechanic. */
export const lowerBorder: MechanicLowering = (mechanic, context): OutputFile[] => {
  const build = gameBuild(context);
  const { game, names } = build;
  const { size, centre, shrink, damage, warning } = readBorder(mechanic);
  const inGame = (command: string): string =>
    build.form('in_run', { dimension: game.dimension, command });
  const shrinkLine = (to: number, seconds: number): string =>
    inGame(build.form('worldborder_set_over_seconds', { width: to, seconds }));
  const start = [
    inGame(build.form('worldborder_center', { x: centre[0], z: centre[1] })),
    inGame(build.form('worldborder_set', { width: size })),
  ];
  if (damage !== undefined) {
    start.push(
      inGame(build.form('worldborder_damage_amount', { damage: damage.amount })),
      inGame(build.form('worldborder_damage_buffer', { distance: damage.buffer })),
    );
  }
  if (warning?.distance !== undefined) {
    start.push(inGame(build.form('worldborder_warning_distance', { distance: warning.distance })));
  }
  if (warning?.seconds !== undefined) {
    start.push(inGame(build.form('worldborder_warning_time', { seconds: warning.seconds })));
  }
  const files: OutputFile[] = [];
  if (shrink !== undefined && shrink.after === 0) {
    start.push(shrinkLine(shrink.to, shrink.seconds));
  } else if (shrink !== undefined) {
    files.push(
      build.file('border/second', [
        build.form('if_score_run', {
          holder: names.holder('time'),
          objective: names.objective,
          range: String(shrink.after),
          command: shrinkLine(shrink.to, shrink.seconds),
        }),
      ]),
      build.hookFile('second', [names.fn('border/second')]),
    );
  }
  const end = borderEndName(build.keeps('border'));
  const handBack = build.keeps('border')
    ? [inGame(build.form('worldborder_set', { width: size }))]
    : [
        // Written with a decimal point: a whole number is a block's middle (K46: 0 0 is 0.5 0.5).
        inGame(
          build.form('worldborder_center', {
            x: WORLD_BORDER.centre[0].toFixed(1),
            z: WORLD_BORDER.centre[1].toFixed(1),
          }),
        ),
        inGame(build.form('worldborder_set', { width: WORLD_BORDER.size })),
        ...(damage === undefined
          ? []
          : [
              inGame(build.form('worldborder_damage_amount', { damage: WORLD_BORDER.damage })),
              inGame(build.form('worldborder_damage_buffer', { distance: WORLD_BORDER.buffer })),
            ]),
        ...(warning?.distance === undefined
          ? []
          : [
              inGame(
                build.form('worldborder_warning_distance', {
                  distance: WORLD_BORDER.warningDistance,
                }),
              ),
            ]),
        ...(warning?.seconds === undefined
          ? []
          : [
              inGame(
                build.form('worldborder_warning_time', { seconds: WORLD_BORDER.warningSeconds }),
              ),
            ]),
      ];
  files.push(
    build.file('border/start', start),
    build.file(end, handBack),
    build.hookFile('started', [names.fn('border/start')]),
    build.hookFile('ended', [names.fn(end)]),
    build.hookFile('stopped', [names.fn(end)]),
  );
  return files;
};

/** The border's function run when a round ends: `border/hand_back`, or `border/end` when kept. */
const borderEndName = (kept: boolean): string => (kept ? 'border/end' : 'border/hand_back');

const keepsBorder = (element: Element): boolean => {
  const keeps = dataOf(element.data).keeps;
  return Array.isArray(keeps) && keeps.includes('border');
};

/** The ids the `border` mechanic writes, for `gamesGeneratedIds`. */
export const borderGeneratedIds: MechanicIds = (mechanic, element) => {
  const { shrink } = readBorder(mechanic);
  const waits = shrink !== undefined && shrink.after > 0;
  return addGameIds(
    new IdList(),
    namesOf(element),
    ['border/start', borderEndName(keepsBorder(element)), ...(waits ? ['border/second'] : [])],
    ['started', 'ended', 'stopped', ...(waits ? ['second'] : [])],
  ).done();
};
