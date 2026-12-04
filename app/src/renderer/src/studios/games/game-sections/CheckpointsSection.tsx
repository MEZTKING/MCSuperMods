/**
 * **Checkpoints** (ADR 0132 D2; the `checkpoints` mechanic of batch 2, B747): the checkpoints in
 * order and the finish, each a box, the ways back to the last checkpoint and whether best times
 * are kept, in the main area; where a runner sent back comes back, the fall box and the item that
 * sends a runner back in More options. Its live view draws the course from above, the
 * checkpoints as numbered boxes, the finish and the fall box, with three practice runners: the
 * last checkpoint each reached and their time, as the board shows it (minutes, seconds and
 * hundredths), worked out from the course at a run.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { boardTime } from '../../../gamehub/rounds/facts';
import { CheckField } from '../../blocks-items/parts';
import { Section } from '../../worldgen/parts';
import { listOf, objectOf, type Pos, posOf, textOf } from '../games-model';
import {
  At,
  ItemField,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  PlaceField,
  RemoveButton,
  TakeOut,
} from './fields';
import { itemWords } from './game-model';

/** Whether the Game Studio offers the mechanic: `true` since B747. */
export const LISTED = true;

const F = 'mechanics[checkpoints]';

/** The ways back, in words. */
export const BACK_LABELS: Readonly<Record<string, string>> = Object.freeze({
  fall: 'Falling into the fall box',
  death: 'Dying',
  item: 'Using an item',
  trigger: 'Typing /trigger',
});

/** "a, b or c". */
const orWords = (parts: readonly string[]): string =>
  parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} or ${parts.at(-1)}`;

/** The item that sends a runner back when none is named. */
const BACK_ITEM = 'minecraft:carrot_on_a_stick';

/** A runner's speed for the live view's times: sprinting, 5.6 blocks a second. */
const BLOCKS_A_SECOND = 5.6;

/** A box of the course. */
interface CourseBox {
  readonly from: Pos;
  readonly to: Pos;
}

const boxOf = (value: Json | undefined): CourseBox | undefined => {
  const box = objectOf(value);
  return Array.isArray(box.from) && Array.isArray(box.to)
    ? { from: posOf(box.from), to: posOf(box.to) }
    : undefined;
};

/** The middle of a box on its floor, `[x, z]`. */
const middleOf = (box: CourseBox): [number, number] => [
  (box.from[0] + box.to[0] + 1) / 2,
  (box.from[2] + box.to[2] + 1) / 2,
];

/** What a practice runner of the live view did: the last checkpoint reached and the time. */
export interface RunnerRow {
  readonly name: string;
  /** The checkpoint's number, or `'finish'`. */
  readonly last: number | 'finish';
  /** Ticks since the start, as the game's clock counts them. */
  readonly ticks: number;
}

/**
 * The live view's three runners on a course of `points` (the checkpoints' middles, then the
 * finish's): Alex at the finish, Sam half way and Kai at the first checkpoint, each time the
 * distance run at a sprint.
 */
export function runnersOn(points: readonly (readonly [number, number])[]): RunnerRow[] {
  const at: number[] = [0];
  for (let k = 1; k < points.length; k += 1) {
    const [a, b] = [
      points[k - 1] as readonly [number, number],
      points[k] as readonly [number, number],
    ];
    at.push((at[k - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const ticks = (k: number): number => Math.round(((at[k] ?? 0) / BLOCKS_A_SECOND) * 20);
  const finish = points.length - 1;
  const half = Math.max(0, Math.floor((points.length - 2) / 2));
  return [
    { name: 'Alex', last: 'finish', ticks: ticks(finish) },
    { name: 'Sam', last: half + 1, ticks: ticks(half) },
    { name: 'Kai', last: 1, ticks: 0 },
  ];
}

/**
 * A time as the board writes it (`m:ss.cc`); the hundredths are a part of their own, so the
 * minutes and seconds read as a clock time, as the Lobby's board shows them.
 */
function BoardTime(props: { ticks: number }) {
  const text = boardTime(props.ticks);
  const dot = text.indexOf('.');
  return (
    <>
      {text.slice(0, dot)}
      <span>{text.slice(dot)}</span>
    </>
  );
}

/** **Checkpoints**. */
export function CheckpointsSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const at = ['mechanics', props.mechanic.index] as const;
  const checkpoints = listOf(data.checkpoints).map(objectOf);
  const back = listOf(data.back).map(textOf);
  const fall = boxOf(data.fall);
  const finish = boxOf(data.finish);
  const keepBest = data.keep_best === true;
  const boxes = checkpoints.map((one) => boxOf(one as Json)).filter((one) => one !== undefined);
  const points = [...boxes, ...(finish === undefined ? [] : [finish])].map(middleOf);
  const runners = finish === undefined || boxes.length === 0 ? [] : runnersOn(points);
  // The map's frame: every box, a block of room round them.
  const all = [
    ...boxes,
    ...(finish === undefined ? [] : [finish]),
    ...(fall === undefined ? [] : [fall]),
  ];
  const xs = all.flatMap((box) => [box.from[0], box.to[0]]);
  const zs = all.flatMap((box) => [box.from[2], box.to[2]]);
  const [x0, x1] = [Math.min(...xs, 0) - 1, Math.max(...xs, 0) + 2];
  const [z0, z1] = [Math.min(...zs, 0) - 1, Math.max(...zs, 0) + 2];
  const rect = (box: CourseBox) => ({
    x: Math.min(box.from[0], box.to[0]) - x0,
    y: Math.min(box.from[2], box.to[2]) - z0,
    width: Math.abs(box.to[0] - box.from[0]) + 1,
    height: Math.abs(box.to[2] - box.from[2]) + 1,
  });
  const toggleBack = (way: string, on: boolean) => {
    const next = Object.keys(BACK_LABELS).filter((one) => (one === way ? on : back.includes(one)));
    set(['back'], next);
  };
  return (
    <Section
      title="Checkpoints"
      testId="game-checkpoints"
      why="Checkpoints in order, a finish, and each runner’s best time."
      more={
        <>
          {checkpoints.map((_one, k) => (
            <PlaceField
              key={k}
              parts={props.parts}
              label={`Checkpoint ${k + 1}: where a runner sent back comes back`}
              path={[...at, 'checkpoints', k, 'spawn']}
              field={`${F}.checkpoints[].spawn`}
              testId={`game-checkpoint-${k}-spawn`}
            />
          ))}
          <At field={`${F}.fall`}>
            <CheckField
              label="A fall box sends runners back"
              checked={fall !== undefined}
              testId="game-checkpoints-has-fall"
              onChange={(checked) =>
                set(['fall'], checked ? { from: [-50, 0, -50], to: [50, 40, 50] } : undefined)
              }
            />
          </At>
          {fall !== undefined && (
            <div className="flex flex-wrap items-end gap-3">
              <PlaceField
                parts={props.parts}
                label="The fall box: one corner"
                path={[...at, 'fall', 'from']}
                field={`${F}.fall.from`}
                testId="game-checkpoints-fall-from"
              />
              <PlaceField
                parts={props.parts}
                label="The other corner"
                path={[...at, 'fall', 'to']}
                field={`${F}.fall.to`}
                testId="game-checkpoints-fall-to"
              />
            </div>
          )}
          <At field={`${F}.back_item`}>
            <ItemField
              parts={props.parts}
              label="The item that sends a runner back"
              value={textOf(data.back_item) || BACK_ITEM}
              testId="game-checkpoints-back-with"
              onChange={(value) => set(['back_item'], value === BACK_ITEM ? undefined : value)}
            />
          </At>
          <TakeOut {...props} label="Take the checkpoints out of this game" />
        </>
      }
    >
      <ol className="flex flex-col gap-2" data-testid="game-checkpoints-list">
        {checkpoints.map((_one, k) => (
          <li
            key={k}
            className="flex flex-col gap-2 rounded border border-border p-2"
            data-pointer={mechanicPointer(props, ['checkpoints', k])}
            data-testid="game-checkpoint-entry"
          >
            <div className="flex flex-wrap items-end gap-3">
              <PlaceField
                parts={props.parts}
                label={`Checkpoint ${k + 1}: one corner`}
                path={[...at, 'checkpoints', k, 'from']}
                field={`${F}.checkpoints[].from`}
                testId={`game-checkpoint-${k}-from`}
              />
              <PlaceField
                parts={props.parts}
                label="The other corner"
                path={[...at, 'checkpoints', k, 'to']}
                field={`${F}.checkpoints[].to`}
                testId={`game-checkpoint-${k}-to`}
              />
            </div>
            {checkpoints.length > 1 && (
              <RemoveButton
                label="Remove this checkpoint"
                testId={`game-checkpoint-${k}-remove`}
                onClick={() => set(['checkpoints', k], undefined)}
              />
            )}
          </li>
        ))}
      </ol>
      {checkpoints.length < 256 && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-checkpoints-add"
          onClick={() => {
            const last = boxOf(checkpoints.at(-1) as Json) ?? { from: [0, 64, 0], to: [2, 66, 2] };
            set(['checkpoints', checkpoints.length], {
              from: [last.from[0] + 8, last.from[1], last.from[2]],
              to: [last.to[0] + 8, last.to[1], last.to[2]],
            });
          }}
        >
          <Plus size={14} aria-hidden />
          Add a checkpoint
        </button>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <PlaceField
          parts={props.parts}
          label="The finish: one corner"
          path={[...at, 'finish', 'from']}
          field={`${F}.finish.from`}
          testId="game-checkpoints-finish-from"
        />
        <PlaceField
          parts={props.parts}
          label="The other corner"
          path={[...at, 'finish', 'to']}
          field={`${F}.finish.to`}
          testId="game-checkpoints-finish-to"
        />
      </div>
      <At field={`${F}.back`} pointer={mechanicPointer(props, ['back'])}>
        <fieldset className="flex flex-wrap gap-3" data-testid="game-checkpoints-back">
          <legend className="text-muted text-xs">
            A runner goes back to their last checkpoint by
          </legend>
          {Object.entries(BACK_LABELS).map(([way, label]) => (
            <CheckField
              key={way}
              label={label}
              checked={back.includes(way)}
              testId={`game-checkpoints-back-${way}`}
              onChange={(checked) => toggleBack(way, checked)}
            />
          ))}
        </fieldset>
      </At>
      <At field={`${F}.keep_best`} pointer={mechanicPointer(props, ['keep_best'])}>
        <CheckField
          label="Keep each runner’s best time"
          checked={keepBest}
          testId="game-checkpoints-keep-best"
          onChange={(checked) => set(['keep_best'], checked)}
        />
      </At>
      <div className="flex flex-col gap-2" data-testid="game-checkpoints-live">
        <svg
          viewBox={`0 0 ${x1 - x0} ${z1 - z0}`}
          className="h-auto max-h-56 w-full max-w-md rounded bg-[#1d2733]"
          role="img"
          aria-label={`The course from above: ${boxes.length} numbered checkpoints and the finish.`}
          data-testid="game-checkpoints-map"
        >
          {fall !== undefined && (
            <rect
              {...rect(fall)}
              fill="none"
              stroke="#e67e22"
              strokeWidth={0.3}
              strokeDasharray="1 1"
              data-testid="game-checkpoints-fall-box"
            />
          )}
          {boxes.map((box, k) => (
            <g key={k} data-testid="game-checkpoints-box">
              <rect {...rect(box)} fill="#7fbf3f" opacity={0.85} />
              <text
                x={middleOf(box)[0] - x0}
                y={middleOf(box)[1] - z0 + 0.6}
                fontSize={1.8}
                textAnchor="middle"
                fill="#10161d"
              >
                {k + 1}
              </text>
            </g>
          ))}
          {finish !== undefined && (
            <g data-testid="game-checkpoints-finish">
              <rect {...rect(finish)} fill="#2ecc71" stroke="#ffffff" strokeWidth={0.2} />
              <text
                x={middleOf(finish)[0] - x0}
                y={middleOf(finish)[1] - z0 + 0.6}
                fontSize={1.4}
                textAnchor="middle"
                fill="#10161d"
              >
                End
              </text>
            </g>
          )}
        </svg>
        {runners.length > 0 && (
          <table className="w-fit text-xs" data-testid="game-checkpoints-runners">
            <caption className="text-muted text-left">Practice runners</caption>
            <tbody>
              {runners.map((runner) => (
                <tr key={runner.name} data-testid="game-checkpoints-runner">
                  <td className="pr-4">{runner.name}</td>
                  <td className="pr-4">
                    {runner.last === 'finish'
                      ? 'Finished'
                      : `Checkpoint ${runner.last} of ${boxes.length}`}
                  </td>
                  <td className="font-mono">
                    <BoardTime ticks={runner.ticks} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-xs" data-testid="game-checkpoints-words">
          {`${boxes.length} ${boxes.length === 1 ? 'checkpoint' : 'checkpoints'} in order and a finish. `}
          {back.length === 0
            ? 'Runners have no way back to their last checkpoint.'
            : `Runners go back to their last checkpoint by ${orWords(
                back.map((way) =>
                  way === 'item'
                    ? `using the ${itemWords(textOf(data.back_item) || BACK_ITEM)}`
                    : (BACK_LABELS[way] ?? way).toLowerCase(),
                ),
              )}.`}
          {back.includes('fall') && fall === undefined ? ' Add a fall box in More options.' : ''}
          {keepBest ? ' Each runner’s best time is kept.' : ''}
        </p>
      </div>
    </Section>
  );
}
