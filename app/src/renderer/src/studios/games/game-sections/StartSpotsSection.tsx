/**
 * **Start spots** (ADR 0132 D2; the `start_spots` mechanic of batch 2, B746): where each player
 * or team starts when a round starts, in order, with an island (a building of the mod) placed for
 * a spot if you like. Its live view draws the spots and their islands from above, with the
 * border round them, and follows every edit.
 *
 * The small map from above ({@link FromAbove}) is shared with **Loot chests** and **World and
 * border**; it is drawn from the game's own data, so it needs no round to be played.
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import { ChoiceField } from '../../entities/MobKindSection';
import { Section } from '../../worldgen/parts';
import {
  findOf,
  type JsonObject,
  listOf,
  objectOf,
  posOf,
  STRUCTURE_KIND,
  textOf,
} from '../games-model';
import { NamedIdField } from '../pickers';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  PlaceField,
  RemoveButton,
  TakeOut,
} from './fields';
import { mechanicsOf } from './game-model';

/** Whether the Game Studio offers the mechanic: `true` since B746. */
export const LISTED = true;

const F = 'mechanics[start_spots]';

/** The most spots a game has (the schema's). */
const MOST_SPOTS = 64;

/** A box from above, in world x and z, corners included. */
export interface AboveBox {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
}

/** What a map from above is fitted to: points and boxes in world x and z. */
export interface AboveExtent {
  readonly points: readonly (readonly [number, number])[];
  readonly boxes?: readonly AboveBox[];
}

/** The view box round `extent`, a little wider than it, never smaller than 16 blocks. */
export function aboveView(extent: AboveExtent): AboveBox {
  const xs: number[] = [];
  const zs: number[] = [];
  for (const [x, z] of extent.points) {
    xs.push(x, x + 1);
    zs.push(z, z + 1);
  }
  for (const box of extent.boxes ?? []) {
    xs.push(box.x, box.x + box.w);
    zs.push(box.z, box.z + box.d);
  }
  if (xs.length === 0) return { x: -8, z: -8, w: 16, d: 16 };
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  const side = Math.max(16, x1 - x0, z1 - z0) * 1.1;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  return { x: cx - side / 2, z: cz - side / 2, w: side, d: side };
}

/** A map from above: world x to the right, world z down, `children` drawn in world blocks. */
export function FromAbove(props: {
  view: AboveBox;
  label: string;
  testId: string;
  children: ReactNode;
}) {
  const { view } = props;
  return (
    <svg
      viewBox={`${view.x} ${view.z} ${view.w} ${view.d}`}
      className="aspect-square w-full max-w-64 rounded border border-border bg-[#6a8fbf]"
      role="img"
      aria-label={props.label}
      data-testid={props.testId}
    >
      {props.children}
    </svg>
  );
}

/** The game's border from above (its full size), or `undefined` when it has none. */
export function borderBox(game: JsonObject): AboveBox | undefined {
  const border = mechanicsOf(game).find((one) => one.type === 'border');
  if (border === undefined) return undefined;
  const size = typeof border.data.size === 'number' ? border.data.size : 0;
  if (size <= 0 || size > 4096) return undefined;
  const centre = listOf(border.data.centre);
  const cx = typeof centre[0] === 'number' ? centre[0] : 0;
  const cz = typeof centre[1] === 'number' ? centre[1] : 0;
  return { x: cx - size / 2, z: cz - size / 2, w: size, d: size };
}

/** One spot as the live view draws it. */
interface DrawnSpot {
  readonly x: number;
  readonly z: number;
  readonly island: AboveBox | undefined;
}

/** The spots of the mechanic, with each island's box from its building's size (5 by 5 if unknown). */
export function drawnSpots(props: MechanicProps): DrawnSpot[] {
  const project = props.parts.studio.project;
  return listOf(props.mechanic.data.spots)
    .map(objectOf)
    .map((spot) => {
      const [x, , z] = posOf(spot.at);
      const island = textOf(spot.island);
      if (island === '') return { x, z, island: undefined };
      const [ix, , iz] = posOf(spot.island_at ?? spot.at);
      const size = listOf(objectOf(findOf(project, STRUCTURE_KIND, island)?.data).size);
      const w = typeof size[0] === 'number' ? size[0] : 5;
      const d = typeof size[2] === 'number' ? size[2] : 5;
      return { x, z, island: { x: ix, z: iz, w, d } };
    });
}

/** **Start spots**. */
export function StartSpotsSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const spots = listOf(data.spots).map(objectOf);
  const per = textOf(data.per) === 'team' ? 'team' : 'player';
  const at = ['mechanics', props.mechanic.index, 'spots'] as const;
  const drawn = drawnSpots(props);
  const border = borderBox(props.parts.game);
  const islands = drawn.flatMap((one) => (one.island === undefined ? [] : [one.island]));
  const view = aboveView({
    points: drawn.map((one) => [one.x, one.z] as const),
    boxes: [...islands, ...(border === undefined ? [] : [border])],
  });
  const dot = Math.max(0.8, view.w / 40);
  return (
    <Section
      title="Start spots"
      testId="game-start-spots"
      why="Where each player or team starts when a round starts."
      more={<TakeOut {...props} label="Take start spots out of this game" />}
    >
      <div className="flex flex-col gap-1" data-testid="game-start-spots-live">
        <FromAbove view={view} label="The start spots from above" testId="game-start-spots-map">
          {border !== undefined && (
            <rect
              x={border.x}
              y={border.z}
              width={border.w}
              height={border.d}
              fill="none"
              stroke="#c0392b"
              strokeWidth={dot / 2}
              strokeDasharray={`${dot} ${dot / 2}`}
              data-testid="game-start-spots-border"
            />
          )}
          {islands.map((box, n) => (
            <rect
              key={`island-${n}`}
              x={box.x}
              y={box.z}
              width={box.w}
              height={box.d}
              fill="#5d8a3a"
              stroke="#3b2a1a"
              strokeWidth={dot / 4}
              data-testid="game-start-spots-island"
            />
          ))}
          {drawn.map((one, n) => (
            <g key={`spot-${n}`} data-testid="game-start-spots-spot">
              <circle cx={one.x + 0.5} cy={one.z + 0.5} r={dot} fill="#f4d03f" stroke="#1c1c1c" />
              <text
                x={one.x + 0.5}
                y={one.z + 0.5 + dot * 0.4}
                fontSize={dot * 1.2}
                textAnchor="middle"
                fill="#1c1c1c"
              >
                {n + 1}
              </text>
            </g>
          ))}
        </FromAbove>
        <p className="text-muted text-xs" data-testid="game-start-spots-words">
          {spots.length === 1 ? 'One spot' : `${spots.length} spots`},{' '}
          {per === 'team' ? 'one for each team' : 'one for each player'}
          {islands.length > 0
            ? `; ${islands.length === 1 ? 'an island is' : `${islands.length} islands are`} placed again when a round starts.`
            : '.'}
        </p>
      </div>
      <At field={`${F}.per`} pointer={mechanicPointer(props, ['per'])}>
        <ChoiceField
          label="Each spot is for"
          value={per}
          choices={['player', 'team']}
          labels={{ player: 'One player', team: 'One team' }}
          testId="game-start-spots-per"
          onChange={(value) => set(['per'], value ?? 'player')}
        />
      </At>
      <ol className="flex flex-col gap-3" data-testid="game-start-spots-list">
        {spots.map((spot, s) => (
          <li
            key={s}
            className="flex flex-col gap-2 rounded border border-border p-2"
            data-pointer={mechanicPointer(props, ['spots', s])}
            data-testid="game-start-spots-entry"
          >
            <PlaceField
              parts={props.parts}
              label={`Spot ${s + 1}`}
              path={[...at, s, 'at']}
              field={`${F}.spots[].at`}
              testId={`game-start-spots-${s}-at`}
            />
            <At field={`${F}.spots[].island`}>
              <NamedIdField
                project={studio.project}
                label="An island placed for it"
                value={textOf(spot.island)}
                registry="structure"
                kinds={[STRUCTURE_KIND]}
                testId={`game-start-spots-${s}-island`}
                emptyLabel="None"
                suggest={studio.suggest}
                onChange={(value) => {
                  set(['spots', s, 'island'], value);
                  if (value === undefined) set(['spots', s, 'island_at'], undefined);
                }}
              />
            </At>
            {textOf(spot.island) !== '' && (
              <PlaceField
                parts={props.parts}
                label="Where the island’s corner goes"
                path={[...at, s, 'island_at']}
                field={`${F}.spots[].island_at`}
                testId={`game-start-spots-${s}-island-at`}
                fallback={posOf(spot.at) as [number, number, number]}
              />
            )}
            {spots.length > 1 && (
              <RemoveButton
                label="Remove this spot"
                testId={`game-start-spots-${s}-remove`}
                onClick={() => set(['spots', s], undefined)}
              />
            )}
          </li>
        ))}
      </ol>
      {spots.length < MOST_SPOTS && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-start-spots-add"
          onClick={() => {
            const last = posOf(spots.at(-1)?.at, [0, 100, 0]);
            set(['spots', spots.length], { at: [last[0] + 10, last[1], last[2]] });
          }}
        >
          <Plus size={14} aria-hidden />
          Add a spot
        </button>
      )}
    </Section>
  );
}
