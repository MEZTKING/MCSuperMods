/**
 * **Build plots** (ADR 0132 D2; the `plots` mechanic, B748, the spike's K25): a walled plot for
 * each builder, in rows; where the first one is, how big they are, how many and how far apart;
 * how often the walls are built again, whether a builder who leaves is moved back, and whether
 * the plots are cleared between rounds. The Studio says the limit (GL19): the walls are a barrier
 * box rebuilt now and then, which a builder in creative can break and a changed client can build
 * a few blocks past.
 *
 * Its live view draws the plots from above as the game lays them, each with the name of the
 * builder a practice round put on it and the points their build got, and the lobby beside them
 * (`section-round.tsx`).
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import { plotCornerOf, plotGridOf } from '../../../gamehub/rounds/build-battle';
import { CheckField } from '../../blocks-items/parts';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { type JsonObject, listOf, objectOf } from '../games-model';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  PlaceField,
  TakeOut,
} from './fields';
import type { RoundPlay } from './round-play';
import { AboveView, aboveBox, type SectionRound, useSectionRound } from './section-round';
import { pickedThemeOf } from './ThemesSection';

/** Whether the Game Studio offers the mechanic: `true` since B748. */
export const LISTED = true;

const F = 'mechanics[plots]';

/** Who built on which plot in a played round: the game tells each builder their plot. */
export function buildersOf(play: RoundPlay): Map<number, string> {
  const out = new Map<number, string>();
  for (const line of play.lines) {
    const found = /^To (.+): This is your plot: build here\. It is plot (\d+)\.$/.exec(line);
    if (found?.[1] !== undefined && found[2] !== undefined) out.set(Number(found[2]), found[1]);
  }
  return out;
}

/** The points each builder's plot got in a played round, as the votes were added up. */
export function pointsOf(play: RoundPlay): Map<string, number> {
  const out = new Map<string, number>();
  for (const line of play.lines) {
    const found = /^(.+) got (\d+) points? for their plot\.$/.exec(line);
    if (found?.[1] !== undefined && found[2] !== undefined) {
      out.set(found[1], (out.get(found[1]) ?? 0) + Number(found[2]));
    }
  }
  return out;
}

/** The live view: the plots from above with their builders and points. */
function PlotsView(props: {
  data: JsonObject;
  lobby: readonly [number, number] | undefined;
  round: SectionRound | null;
}) {
  const grid = plotGridOf(props.data);
  const play = props.round?.kind === 'played' ? props.round.play : undefined;
  const builders = useMemo(() => (play === undefined ? new Map() : buildersOf(play)), [play]);
  const points = useMemo(() => (play === undefined ? new Map() : pointsOf(play)), [play]);
  const theme = useMemo(() => (play === undefined ? undefined : pickedThemeOf(play)), [play]);
  const boxes = Array.from({ length: grid.count }, (_unused, i) => {
    const [x, , z] = plotCornerOf(grid, i + 1);
    return { k: i + 1, x: x - 1, z: z - 1, w: grid.size + 2, d: grid.size + 2 };
  });
  const view = aboveBox(props.lobby === undefined ? [] : [props.lobby], boxes);
  return (
    <div className="flex flex-col gap-2" data-testid="game-plots-live">
      <AboveView view={view} label="The plots from above" testId="game-plots-map">
        {(dot) => (
          <>
            {boxes.map((box) => {
              const builder = builders.get(box.k) as string | undefined;
              const got =
                builder === undefined ? undefined : (points.get(builder) as number | undefined);
              return (
                <g key={box.k} data-testid="game-plots-plot" data-plot={box.k}>
                  <rect
                    x={box.x}
                    y={box.z}
                    width={box.w}
                    height={box.d}
                    fill={builder === undefined ? '#7fa65a' : '#93c06a'}
                    stroke="#d8e4f0"
                    strokeWidth={dot / 3}
                  />
                  <text
                    x={box.x + box.w / 2}
                    y={box.z + box.d / 2}
                    fontSize={Math.max(dot * 1.6, Math.min(box.w / 5, dot * 3))}
                    textAnchor="middle"
                    fill="#1c1c1c"
                  >
                    {builder === undefined ? box.k : builder}
                  </text>
                  {got !== undefined && (
                    <text
                      x={box.x + box.w / 2}
                      y={box.z + box.d / 2 + dot * 2.6}
                      fontSize={dot * 1.8}
                      textAnchor="middle"
                      fill="#1c1c1c"
                      data-testid="game-plots-points"
                    >
                      {`${got} points`}
                    </text>
                  )}
                </g>
              );
            })}
            {props.lobby !== undefined && (
              <circle
                cx={props.lobby[0]}
                cy={props.lobby[1]}
                r={dot}
                fill="#f4d03f"
                stroke="#1c1c1c"
                data-testid="game-plots-lobby"
              />
            )}
          </>
        )}
      </AboveView>
      <p className="text-muted text-xs" data-testid="game-plots-words">
        {grid.count === 1 ? 'One plot' : `${grid.count} plots`} of {grid.size} by {grid.size},{' '}
        {grid.height} high, {grid.perRow} to a row.
        {builders.size > 0
          ? ` In a practice round ${[...builders.entries()]
              .map(([k, name]) => `${name} built on plot ${k}`)
              .join(' and ')}.`
          : ''}
        {theme === undefined ? '' : ` The theme was ${theme}.`}
      </p>
    </div>
  );
}

/** **Build plots**. */
export function PlotsSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const at = ['mechanics', props.mechanic.index] as const;
  const round = useSectionRound(studio.project, studio.element, studio.target);
  const spawn = listOf(objectOf(props.parts.game.lobby).spawn);
  const lobby =
    typeof spawn[0] === 'number' && typeof spawn[2] === 'number'
      ? ([spawn[0], spawn[2]] as const)
      : undefined;
  const number = (key: string, fallback: number) =>
    typeof data[key] === 'number' ? (data[key] as number) : fallback;
  const whole = (
    key: string,
    label: string,
    fallback: number,
    low: number,
    high: number,
    testId: string,
  ) => (
    <At field={`${F}.${key}`} pointer={mechanicPointer(props, [key])}>
      <NumberField
        label={label}
        value={number(key, fallback)}
        integer
        testId={testId}
        onCommit={(value) =>
          value !== undefined && set([key], Math.min(high, Math.max(low, Math.trunc(value))), true)
        }
      />
    </At>
  );
  return (
    <Section
      title="Build plots"
      testId="game-plots"
      why="A walled plot for each builder, in rows."
      more={
        <>
          <div className="flex flex-wrap items-end gap-3">
            {whole('height', 'How high', 32, 4, 128, 'game-plots-height')}
            {whole('per_row', 'Plots in a row', 4, 1, 16, 'game-plots-per-row')}
            {whole('gap', 'Blocks between plots', 4, 0, 32, 'game-plots-gap')}
            {whole(
              'rewall_seconds',
              'Walls built again every (seconds)',
              5,
              1,
              600,
              'game-plots-rewall',
            )}
          </div>
          <At field={`${F}.reset_between_rounds`}>
            <CheckField
              label="Clear the plots between rounds"
              checked={data.reset_between_rounds !== false}
              testId="game-plots-reset"
              onChange={(checked) => set(['reset_between_rounds'], checked)}
            />
          </At>
          <TakeOut {...props} label="Take the plots out of this game" />
        </>
      }
    >
      <PlotsView data={data} lobby={lobby} round={round} />
      <div className="flex flex-wrap items-end gap-3">
        {whole('count', 'How many plots', 8, 1, 64, 'game-plots-count')}
        {whole('size', 'Each plot is (blocks across)', 16, 4, 64, 'game-plots-size')}
      </div>
      <PlaceField
        parts={props.parts}
        label="The first plot’s corner"
        path={[...at, 'origin']}
        field={`${F}.origin`}
        testId="game-plots-origin"
      />
      <At field={`${F}.move_back`} pointer={mechanicPointer(props, ['move_back'])}>
        <CheckField
          label="A builder who leaves their plot is moved back"
          checked={data.move_back !== false}
          testId="game-plots-move-back"
          onChange={(checked) => set(['move_back'], checked)}
        />
      </At>
      <p className="text-muted text-xs" data-testid="game-plots-limit">
        Plays without mods, with a limit: each plot’s walls are a box of barrier blocks built again
        every few seconds. A builder in creative can break it, and a changed client can place a few
        blocks past it; builders who leave are moved back.
      </p>
    </Section>
  );
}
