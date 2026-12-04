/**
 * **Loot chests** (ADR 0132 D2; the `loot_refill` mechanic of batch 2, B746): chests emptied and
 * filled again from loot tables when a round starts and, if you like, every few minutes during
 * it, with the arena kept loaded so a refill reaches chests nobody is near (the B740 spike's
 * K27). Its live view draws the chests from above, full or emptied at a moment of the round you
 * pick, with the time to the next refill, and follows every edit.
 *
 * Filling every chest in an area (`areas`) is kept and shown in More options but not filled yet
 * in this version (the plugin's `games.not-ready` says so).
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import { CheckField } from '../../blocks-items/parts';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { AREA_KIND, LOOT_TABLE_KIND, listOf, objectOf, posOf, textOf } from '../games-model';
import { NamedIdField } from '../pickers';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  PlaceField,
  RemoveButton,
  TakeOut,
} from './fields';
import { durationWords } from './game-model';
import { ticksWords } from './round-play';
import { aboveView, borderBox, FromAbove } from './StartSpotsSection';

/** Whether the Game Studio offers the mechanic: `true` since B746. */
export const LISTED = true;

const F = 'mechanics[loot_refill]';

/** The most chests a game lists (the schema's). */
const MOST_CHESTS = 1024;

/**
 * Whether chest `k` of `count` is still full `seconds` after the last refill, in the live view's
 * picture of a round: players empty the chests one after another between two refills.
 */
export function chestFull(k: number, count: number, seconds: number, every: number): boolean {
  if (count <= 0) return true;
  return seconds < ((k + 1) / (count + 1)) * every;
}

/** **Loot chests**. */
export function LootRefillSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const chests = listOf(data.chests).map(objectOf);
  const areas = listOf(data.areas).map(objectOf);
  const every = typeof data.every_seconds === 'number' ? data.every_seconds : undefined;
  const at = ['mechanics', props.mechanic.index, 'chests'] as const;
  const timeId = useId();
  // The moment of the round the picture shows, in seconds since the round started.
  const span = every ?? 120;
  const [moment, setMoment] = useState(0);
  const shown = Math.min(moment, span * 3);
  const sinceRefill = every === undefined ? shown : shown % every;
  const toNext = every === undefined ? undefined : every - sinceRefill;
  const border = borderBox(props.parts.game);
  const points = chests.map((chest) => {
    const [x, , z] = posOf(chest.at);
    return [x, z] as const;
  });
  const view = aboveView({ points, boxes: border === undefined ? [] : [border] });
  const size = Math.max(1, view.w / 30);
  const full = points.map((_point, k) => chestFull(k, points.length, sinceRefill, span));
  return (
    <Section
      title="Loot chests"
      testId="game-loot-refill"
      why="Chests filled with loot when a round starts, and again every few minutes if you like."
      more={
        <>
          <At field={`${F}.keep_loaded`}>
            <CheckField
              label="Keep the arena loaded, so a refill reaches chests nobody is near"
              checked={data.keep_loaded === true}
              testId="game-loot-refill-keep-loaded"
              onChange={(checked) => set(['keep_loaded'], checked)}
            />
          </At>
          <div className="flex flex-col gap-2" data-testid="game-loot-refill-areas">
            <p className="text-muted text-xs">
              Every chest in an area: kept with your game, but not filled yet in this version. List
              the chests by their place above for now.
            </p>
            {areas.map((area, a) => (
              <div key={a} className="flex flex-wrap items-end gap-2">
                <At field={`${F}.areas[].area`}>
                  <OwnThingField
                    parts={props.parts}
                    kind={AREA_KIND}
                    label="The area"
                    value={area.area}
                    emptyLabel="Pick an area"
                    testId={`game-loot-refill-area-${a}`}
                    onChange={(value) => set(['areas', a, 'area'], value ?? '')}
                  />
                </At>
                <At field={`${F}.areas[].loot_table`}>
                  <NamedIdField
                    project={studio.project}
                    label="Filled from"
                    value={textOf(area.loot_table)}
                    registry="loot_table"
                    kinds={[LOOT_TABLE_KIND]}
                    testId={`game-loot-refill-area-${a}-loot`}
                    emptyLabel="Pick a loot table"
                    suggest={studio.suggest}
                    onChange={(value) => set(['areas', a, 'loot_table'], value ?? '')}
                  />
                </At>
                <RemoveButton
                  label="Remove this area"
                  testId={`game-loot-refill-area-${a}-remove`}
                  onClick={() =>
                    set(['areas'], areas.length === 1 ? undefined : areas.filter((_, n) => n !== a))
                  }
                />
              </div>
            ))}
            {areas.length < 16 && (
              <button
                type="button"
                className={`${buttonClass} self-start`}
                data-testid="game-loot-refill-add-area"
                onClick={() =>
                  set(['areas', areas.length], {
                    area: '',
                    loot_table: 'minecraft:chests/simple_dungeon',
                  })
                }
              >
                <Plus size={14} aria-hidden />
                Add every chest in an area
              </button>
            )}
          </div>
          <TakeOut {...props} label="Take loot chests out of this game" />
        </>
      }
    >
      <div className="flex flex-col gap-1" data-testid="game-loot-refill-live">
        <FromAbove view={view} label="The loot chests from above" testId="game-loot-refill-map">
          {border !== undefined && (
            <rect
              x={border.x}
              y={border.z}
              width={border.w}
              height={border.d}
              fill="#5d8a3a"
              opacity={0.5}
            />
          )}
          {points.map(([x, z], k) => (
            <rect
              key={k}
              x={x + 0.5 - size / 2}
              y={z + 0.5 - size / 2}
              width={size}
              height={size}
              fill={full[k] ? '#b9770e' : 'none'}
              stroke="#3b2a1a"
              strokeWidth={size / 5}
              data-testid="game-loot-refill-chest"
              data-full={full[k] ? 'yes' : 'no'}
            />
          ))}
        </FromAbove>
        <div className="flex flex-col gap-0.5 text-xs">
          <label htmlFor={timeId} className="text-muted">
            Into the round: {ticksWords(shown * 20)}
          </label>
          <input
            id={timeId}
            type="range"
            min={0}
            max={span * 3}
            step={5}
            value={shown}
            className="w-full max-w-64"
            data-testid="game-loot-refill-moment"
            onChange={(event) => setMoment(Number(event.target.value))}
          />
        </div>
        <p className="text-xs" data-testid="game-loot-refill-words">
          {full.filter(Boolean).length} of {chests.length} full
          {toNext === undefined
            ? '; they are filled only when a round starts.'
            : `; filled again in ${ticksWords(toNext * 20)}.`}
        </p>
      </div>
      <At field={`${F}.every_seconds`} pointer={mechanicPointer(props, ['every_seconds'])}>
        <CheckField
          label="Fill them again during a round"
          checked={every !== undefined}
          testId="game-loot-refill-again"
          onChange={(checked) => set(['every_seconds'], checked ? 180 : undefined)}
        />
        {every !== undefined && (
          <div className="flex flex-wrap items-end gap-2 pl-6">
            <NumberField
              label="Every (seconds)"
              value={every}
              integer
              testId="game-loot-refill-every"
              onCommit={(value) =>
                value !== undefined &&
                set(['every_seconds'], Math.min(3600, Math.max(10, value)), true)
              }
            />
            <span className="pb-1 text-xs" data-testid="game-loot-refill-every-words">
              every {durationWords(every)}
            </span>
          </div>
        )}
      </At>
      <ol className="flex flex-col gap-3" data-testid="game-loot-refill-list">
        {chests.map((chest, c) => (
          <li
            key={c}
            className="flex flex-col gap-2 rounded border border-border p-2"
            data-pointer={mechanicPointer(props, ['chests', c])}
            data-testid="game-loot-refill-entry"
          >
            <PlaceField
              parts={props.parts}
              label={`Chest ${c + 1}`}
              path={[...at, c, 'at']}
              field={`${F}.chests[].at`}
              testId={`game-loot-refill-${c}-at`}
            />
            <At field={`${F}.chests[].loot_table`}>
              <NamedIdField
                project={studio.project}
                label="Filled from"
                value={textOf(chest.loot_table)}
                registry="loot_table"
                kinds={[LOOT_TABLE_KIND]}
                testId={`game-loot-refill-${c}-loot`}
                emptyLabel="Pick a loot table"
                suggest={studio.suggest}
                onChange={(value) => set(['chests', c, 'loot_table'], value ?? '')}
              />
            </At>
            <RemoveButton
              label="Remove this chest"
              testId={`game-loot-refill-${c}-remove`}
              onClick={() =>
                set(['chests'], chests.length === 1 ? undefined : chests.filter((_, n) => n !== c))
              }
            />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {chests.length < MOST_CHESTS && (
          <button
            type="button"
            className={buttonClass}
            data-testid="game-loot-refill-add"
            onClick={() => {
              const last = chests.at(-1);
              const [x, y, z] = posOf(last?.at, [0, 64, 0]);
              set(['chests', chests.length], {
                at: last === undefined ? [x, y, z] : [x + 2, y, z],
                loot_table: textOf(last?.loot_table) || 'minecraft:chests/simple_dungeon',
              });
            }}
          >
            <Plus size={14} aria-hidden />
            Add a chest
          </button>
        )}
      </div>
    </Section>
  );
}
