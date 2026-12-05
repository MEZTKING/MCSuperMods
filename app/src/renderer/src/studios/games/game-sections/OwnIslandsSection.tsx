/**
 * **An island each** (ADR 0132 D12; the `own_islands` mechanic, B887, the B880 spike's K43): each
 * player (or team) gets a copy of an island of the mod the first time they play, on a grid of
 * places so far apart, with their spawn point on it; with **Players can go home**, `/trigger home`
 * takes them back. The island and the first place are in the main area; how far apart, how many
 * to a row, where players stand on it and whether a team shares one are in More options. The
 * Studio says the limits (GL28, GL32): an island is kept loaded only while it is placed, up to 48
 * by 48 blocks, and a spawn inside a block is lost at the respawn.
 *
 * Its live view draws the grid from above as the game lays it, each island with the names of the
 * practice players a round put on it (the round's own words, "Ann, this is your island: island 2"),
 * and follows every edit (`section-round.tsx`).
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import { islandCornerOf, islandGridOf, islandOwnersOf } from '../../../gamehub/rounds/skyblock';
import { CheckField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { findOf, type JsonObject, listOf, STRUCTURE_KIND, textOf } from '../games-model';
import { NamedIdField, PosField } from '../pickers';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  PlaceField,
  TakeOut,
} from './fields';
import { AboveView, aboveBox, type SectionRound, useSectionRound } from './section-round';

/** Whether the Game Studio offers the mechanic: `true` since B887. */
export const LISTED = true;

const F = 'mechanics[own_islands]';

/** The fewest islands the live view draws, and the most. */
const DRAWN_FEWEST = 4;
const DRAWN_MOST = 12;

/** The live view: the grid of islands from above, with who got each in a practice round. */
function IslandsView(props: {
  data: JsonObject;
  size: readonly [number, number] | undefined;
  round: SectionRound | null;
}) {
  const grid = islandGridOf(props.data);
  const play = props.round?.kind === 'played' ? props.round.play : undefined;
  const owners = useMemo(
    () => (play === undefined ? new Map<number, string[]>() : islandOwnersOf(play.lines)),
    [play],
  );
  const given = Math.max(0, ...owners.keys());
  const count = Math.min(DRAWN_MOST, Math.max(DRAWN_FEWEST, given));
  // Islands are small beside the distance between them: each is drawn at least a third of it.
  const [w, d] = props.size ?? [8, 8];
  const side = Math.max(w, d, grid.step / 3);
  const boxes = Array.from({ length: count }, (_unused, i) => {
    const [x, , z] = islandCornerOf(grid, i + 1);
    return { n: i + 1, x, z, w: side, d: side };
  });
  const view = aboveBox([], boxes);
  return (
    <div className="flex flex-col gap-2" data-testid="game-own-islands-live">
      <AboveView view={view} label="The islands from above" testId="game-own-islands-map">
        {(dot) =>
          boxes.map((box) => {
            const names = owners.get(box.n);
            return (
              <g
                key={box.n}
                data-testid="game-own-islands-island"
                data-island={box.n}
                data-owner={names?.join(', ') ?? ''}
              >
                <rect
                  x={box.x}
                  y={box.z}
                  width={box.w}
                  height={box.d}
                  rx={box.w / 6}
                  fill={names === undefined ? '#7fa65a' : '#93c06a'}
                  opacity={names === undefined ? 0.55 : 1}
                  stroke="#d8e4f0"
                  strokeWidth={dot / 3}
                />
                <text
                  x={box.x + box.w / 2}
                  y={box.z + box.d / 2}
                  fontSize={Math.max(dot * 1.6, Math.min(box.w / 4, dot * 3))}
                  textAnchor="middle"
                  fill="#1c1c1c"
                >
                  {names === undefined ? box.n : names.join(', ')}
                </text>
              </g>
            );
          })
        }
      </AboveView>
      <p className="text-muted text-xs" data-testid="game-own-islands-words">
        {islandWords(grid.step, grid.columns, grid.origin, grid.per)}
        {owners.size > 0
          ? ` In a practice round ${[...owners.entries()]
              .sort(([a], [b]) => a - b)
              .map(([n, names]) => `${names.join(' and ')} got island ${n}`)
              .join(', ')}.`
          : ''}
      </p>
    </div>
  );
}

/** The grid in words: "Islands 1,000 blocks apart, 10 to a row, the first at 0 64 0." */
export function islandWords(
  step: number,
  columns: number,
  origin: readonly [number, number, number],
  per: 'player' | 'team',
): string {
  return `${per === 'team' ? 'One island a team' : 'One island a player'}, ${step.toLocaleString('en-GB')} blocks apart, ${columns} to a row, the first at ${origin.join(' ')}.`;
}

/** **An island each**. */
export function OwnIslandsSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const at = ['mechanics', props.mechanic.index] as const;
  const round = useSectionRound(studio.project, studio.element, studio.target);
  const island = textOf(data.island);
  const size = listOf(
    (findOf(studio.project, STRUCTURE_KIND, island)?.data as JsonObject | undefined)?.size,
  );
  const drawn =
    typeof size[0] === 'number' && typeof size[2] === 'number'
      ? ([size[0], size[2]] as const)
      : undefined;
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
        value={typeof data[key] === 'number' ? (data[key] as number) : fallback}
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
      title="An island each"
      testId="game-own-islands"
      why="Every player or team gets an island of its own."
      more={
        <>
          <div className="flex flex-wrap items-end gap-3">
            {whole('step', 'Blocks between islands', 1000, 16, 10_000, 'game-own-islands-step')}
            {whole('columns', 'Islands in a row', 10, 1, 1000, 'game-own-islands-columns')}
          </div>
          <At field={`${F}.spawn`} pointer={mechanicPointer(props, ['spawn'])}>
            <PosField
              label="Where players stand, from the island’s corner"
              value={data.spawn}
              fallback={[0, 1, 0]}
              testId="game-own-islands-spawn"
              onCommit={(pos) => set(['spawn'], pos)}
            />
          </At>
          <At field={`${F}.per`} pointer={mechanicPointer(props, ['per'])}>
            <ChoiceField
              label="Who shares an island"
              value={data.per === 'team' ? 'team' : 'player'}
              choices={['player', 'team']}
              labels={{ player: 'Nobody: one a player', team: 'A team shares one' }}
              testId="game-own-islands-per"
              onChange={(value) => set(['per'], value ?? 'player')}
            />
          </At>
          <TakeOut {...props} label="Take the islands out of this game" />
        </>
      }
    >
      <IslandsView data={data} size={drawn} round={round} />
      <At field={`${F}.island`} pointer={mechanicPointer(props, ['island'])}>
        <NamedIdField
          project={studio.project}
          label="The island each one gets"
          value={island}
          registry="structure"
          kinds={[STRUCTURE_KIND]}
          testId="game-own-islands-island"
          emptyLabel="Pick a building"
          suggest={studio.suggest}
          onChange={(value) => value !== undefined && set(['island'], value)}
        />
      </At>
      <PlaceField
        parts={props.parts}
        label="The first island’s corner"
        path={[...at, 'origin']}
        field={`${F}.origin`}
        testId="game-own-islands-origin"
      />
      <At field={`${F}.home`} pointer={mechanicPointer(props, ['home'])}>
        <CheckField
          label="Players can go home with /trigger home"
          checked={data.home !== false}
          testId="game-own-islands-home"
          onChange={(checked) => set(['home'], checked)}
        />
      </At>
      <p className="text-muted text-xs" data-testid="game-own-islands-limit">
        Plays without mods. Each island is placed the first time its player plays and is kept loaded
        only while it is placed, up to 48 by 48 blocks. Players respawn on their island: keep where
        they stand one block above its top, as a spawn inside a block is lost when they respawn.
      </p>
    </Section>
  );
}
