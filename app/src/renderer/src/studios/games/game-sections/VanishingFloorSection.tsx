/**
 * **A floor that disappears** (ADR 0132 D2; the `vanishing_floor` mechanic of batch 2, B747): the
 * floors, top to bottom, their block and how long a stepped block stays, in the main area; whether
 * a block falls as it goes in More options. Its live view draws the floors from the side with a
 * runner on the top one: the blocks behind the runner are red for as long as they stay, and gone
 * after, so the trail follows every edit of the block's wait and the number of floors.
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { CheckField } from '../../blocks-items/parts';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { AREA_KIND, listOf, textOf } from '../games-model';
import {
  At,
  ItemField,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  RemoveButton,
  TakeOut,
} from './fields';
import { itemWords } from './game-model';

/** Whether the Game Studio offers the mechanic: `true` since B747. */
export const LISTED = true;

const F = 'mechanics[vanishing_floor]';

/** The most floors a game has (the schema's bound). */
const MOST_FLOORS = 8;

/** The cells of a floor the live view draws, and where the runner stands on the top one. */
export const FLOOR_CELLS = 16;
const RUNNER_AT = 12;

/** A runner's speed in blocks a tick (sprinting, 5.6 blocks a second). */
const RUN_A_TICK = 0.28;

/** How many blocks behind a running player are red (stepped, not yet gone) after `delay` ticks. */
export const redBehind = (delay: number): number =>
  Math.max(1, Math.min(RUNNER_AT, Math.ceil(delay * RUN_A_TICK)));

/** A wait in ticks as words: "6 ticks (0.3 seconds)". */
export function delayWords(ticks: number): string {
  const seconds = ticks / 20;
  const shown = Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(2).replace(/0$/, '');
  return `${ticks} ${ticks === 1 ? 'tick' : 'ticks'} (${shown} ${seconds === 1 ? 'second' : 'seconds'})`;
}

/** **A floor that disappears**. */
export function VanishingFloorSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const floors = listOf(data.floors).map(textOf);
  const block = textOf(data.block) || 'minecraft:white_wool';
  const delay = typeof data.delay_ticks === 'number' ? data.delay_ticks : 6;
  const falling = data.falling === true;
  const red = redBehind(delay);
  const rows = Math.max(1, floors.length);
  return (
    <Section
      title="A floor that disappears"
      testId="game-vanishing-floor"
      why="Every block a player steps on turns red and is gone a moment later: keep moving."
      more={
        <>
          <At field={`${F}.falling`}>
            <CheckField
              label="Show each block falling as it goes (twice the work each tick)"
              checked={falling}
              testId="game-vanishing-floor-falling"
              onChange={(checked) => set(['falling'], checked)}
            />
          </At>
          <TakeOut {...props} label="Take the disappearing floor out of this game" />
        </>
      }
    >
      <At field={`${F}.floors`} pointer={mechanicPointer(props, ['floors'])}>
        <ol className="flex flex-col gap-2" data-testid="game-vanishing-floor-floors">
          {floors.map((floor, k) => (
            <li
              key={k}
              className="flex flex-wrap items-end gap-2"
              data-testid="game-vanishing-floor-floor"
            >
              <OwnThingField
                parts={props.parts}
                kind={AREA_KIND}
                label={k === 0 ? 'The top floor' : `Floor ${k + 1} down`}
                value={floor}
                emptyLabel="Pick an area"
                testId={`game-vanishing-floor-floor-${k}`}
                onChange={(value) => set(['floors', k], value ?? '')}
              />
              {floors.length > 1 && (
                <RemoveButton
                  label="Remove this floor"
                  testId={`game-vanishing-floor-floor-${k}-remove`}
                  onClick={() => set(['floors', k], undefined)}
                />
              )}
            </li>
          ))}
        </ol>
      </At>
      {floors.length < MOST_FLOORS && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-vanishing-floor-add"
          onClick={() => set(['floors', floors.length], '')}
        >
          <Plus size={14} aria-hidden />
          Add a floor below
        </button>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.block`} pointer={mechanicPointer(props, ['block'])}>
          <ItemField
            parts={props.parts}
            sort="block"
            label="Made of"
            value={block}
            testId="game-vanishing-floor-block"
            onChange={(value) => set(['block'], value ?? 'minecraft:white_wool')}
          />
        </At>
        <At field={`${F}.delay_ticks`} pointer={mechanicPointer(props, ['delay_ticks'])}>
          <NumberField
            label="Gone after this many ticks (20 a second)"
            value={delay}
            integer
            testId="game-vanishing-floor-delay"
            onCommit={(value) =>
              value !== undefined &&
              set(['delay_ticks'], Math.min(100, Math.max(1, Math.round(value))), true)
            }
          />
        </At>
      </div>
      <div className="flex flex-col gap-1" data-testid="game-vanishing-floor-live">
        <svg
          viewBox={`0 0 ${FLOOR_CELLS * 10} ${rows * 22 + 6}`}
          className="h-auto w-full max-w-md rounded bg-[#1d2733]"
          role="img"
          aria-label={`The floors from the side, with a runner on the top one: ${red} blocks behind them are red and the rest of their trail is gone.`}
          data-testid="game-vanishing-floor-map"
        >
          {Array.from({ length: rows }, (_, row) =>
            Array.from({ length: FLOOR_CELLS }, (_, cell) => {
              const behind = row === 0 ? RUNNER_AT - cell : -1;
              const state =
                behind > red ? 'gone' : behind >= 1 ? 'red' : behind === 0 ? 'under' : 'whole';
              if (state === 'gone') return null;
              return (
                <rect
                  key={`${row}-${cell}`}
                  x={cell * 10 + 0.5}
                  y={row * 22 + 14}
                  width={9}
                  height={6}
                  fill={state === 'red' || state === 'under' ? '#d64541' : '#e8e2d0'}
                  data-testid="game-vanishing-floor-cell"
                  data-state={state}
                />
              );
            }),
          )}
          {falling &&
            Array.from({ length: Math.max(0, RUNNER_AT - red - 1) }, (_, n) => (
              <rect
                key={`fall-${n}`}
                x={(RUNNER_AT - red - 1 - n) * 10 + 2.5}
                y={14 + 8 + (n % 3) * 4}
                width={5}
                height={4}
                fill="#d64541"
                opacity={0.6}
                data-testid="game-vanishing-floor-falling-block"
              />
            ))}
          <circle
            cx={RUNNER_AT * 10 + 5}
            cy={8}
            r={4}
            fill="#5dade2"
            data-testid="game-vanishing-floor-runner"
          />
        </svg>
        <p className="text-xs" data-testid="game-vanishing-floor-words">
          {`Every block of ${itemWords(block)} a player steps on turns red at once and is gone ${delayWords(delay)} later, so a player who stops falls through. `}
          {floors.length > 1
            ? `${floors.length} floors: a player who falls through one lands on the next.`
            : 'One floor.'}
          {falling ? ' Each block falls as it goes.' : ''}
          {floors.some((floor) => floor === '') ? ' Pick an area for every floor.' : ''}
        </p>
      </div>
    </Section>
  );
}
