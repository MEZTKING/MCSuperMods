/**
 * **Mines** (ADR 0132 D2; the `mines` mechanic of batch 3, B888, the spike's K39): places full of
 * blocks to mine that fill up again by themselves, each from an area of the mod, with its mix of
 * blocks by weight, how often it fills again and the lowest rank that may mine there; the share
 * mined that fills it early and where players are moved first are in More options.
 *
 * Its live view gives each mine's mix as a bar that follows the weights at once, and each mine
 * from the side as Prison's practice round leaves it (`prison-round.ts`): the layers still there
 * in the mix's colours, how full it is and the seconds to its next refill by the game's own clock,
 * at a moment of the round chosen with the slider (the one where most is mined at first).
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import { TextField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { AREA_KIND, type JsonObject, listOf, objectOf, textOf } from '../games-model';
import {
  At,
  ItemField,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  PlaceField,
  RemoveButton,
  TakeOut,
} from './fields';
import { itemName, type PrisonMoment, type PrisonRound, usePrisonRound } from './prison-round';
import { ticksWords } from './round-play';
import { lookColour } from './section-round';

/** Whether the Game Studio offers the mechanic: `true` since B888. */
export const LISTED = true;

const F = 'mechanics[mines]';

/** The schema's bounds. */
const MOST_MINES = 8;
const MOST_BLOCKS = 16;

/** One block of a mine's mix, as the lowering reads it. */
export interface MixRow {
  readonly block: string;
  readonly weight: number;
}

/** A mine's mix: named blocks, weights 1 to 100. */
export function mixOf(mine: JsonObject): MixRow[] {
  return listOf(mine.blocks)
    .map(objectOf)
    .filter((one) => textOf(one.block) !== '')
    .map((one) => ({
      block: textOf(one.block),
      weight:
        typeof one.weight === 'number' ? Math.min(100, Math.max(1, Math.trunc(one.weight))) : 1,
    }));
}

/** Each block's share of the mix in whole percent. */
export function sharesOf(rows: readonly MixRow[]): number[] {
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  return rows.map((row) => (total === 0 ? 0 : Math.round((100 * row.weight) / total)));
}

/** Colours of the ores the name suggests, then {@link lookColour}. */
const ORE_COLOURS: readonly (readonly [RegExp, string])[] = [
  [/diamond/, '#4fd8d0'],
  [/emerald/, '#2ecc71'],
  [/gold/, '#f4d03f'],
  [/iron/, '#d8af93'],
  [/copper/, '#e0773c'],
  [/redstone/, '#c0392b'],
  [/lapis/, '#2a5db0'],
  [/coal/, '#2c2c2c'],
  [/quartz/, '#ece6de'],
];

/** A block's colour in the live view. */
export function blockColour(id: string): string {
  return ORE_COLOURS.find(([pattern]) => pattern.test(id))?.[1] ?? lookColour(id);
}

/** "2 minutes", "45 seconds". */
export function secondsWords(seconds: number): string {
  if (seconds >= 60 && seconds % 60 === 0) {
    const minutes = seconds / 60;
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  }
  return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
}

/**
 * The moment shown first: the one where the most of the mines is mined, once the game has filled
 * them (their clocks run).
 */
export function emptiestMoment(moments: readonly PrisonMoment[]): number {
  let best = 0;
  let least = Number.POSITIVE_INFINITY;
  moments.forEach((moment, at) => {
    if (moment.mines.some((mine) => mine.refillIn === undefined)) return;
    const left = moment.mines.reduce(
      (sum, mine) => sum + (mine.size === 0 ? 0 : mine.left / mine.size),
      0,
    );
    if (left < least) {
      least = left;
      best = at;
    }
  });
  return best;
}

/** The words for a mine at a moment: "Mine A is 62 % full and fills up again in 84 seconds." */
export function mineMomentWords(mine: PrisonMoment['mines'][number]): string {
  const full = mine.size === 0 ? undefined : Math.round((100 * mine.left) / mine.size);
  const fullness =
    full === undefined
      ? `${mine.name} is outside the practice area`
      : `${mine.name} is ${full} % full`;
  return mine.refillIn === undefined
    ? `${fullness}.`
    : `${fullness} and fills up again in ${secondsWords(mine.refillIn)}.`;
}

/** One mine from the side: its layers still there in its mix's colours. */
function MinePicture(props: { rows: readonly MixRow[]; full: number; name: string }) {
  const layers = 8;
  const across = 8;
  const total = props.rows.reduce((sum, row) => sum + row.weight, 0);
  const cells: string[] = [];
  // A fixed spread of the mix, so the picture follows the weights and not chance.
  for (let n = 0; n < layers * across; n += 1) {
    const at = ((n * 37) % 64) / 64;
    let sum = 0;
    let colour = '#8a8a8a';
    for (const row of props.rows) {
      sum += total === 0 ? 0 : row.weight / total;
      if (at < sum) {
        colour = blockColour(row.block);
        break;
      }
    }
    cells.push(colour);
  }
  const kept = Math.round(props.full * layers * across);
  return (
    <svg
      viewBox={`0 0 ${across * 8 + 4} ${layers * 8 + 4}`}
      className="h-20 w-20 rounded bg-[#3a2f28]"
      role="img"
      aria-label={`${props.name} from the side, ${Math.round(props.full * 100)} % full`}
      data-testid="game-mines-picture"
    >
      {cells.map((colour, n) => {
        // Mined from the top: the last cells are the ones still there.
        if (n < layers * across - kept) return null;
        return (
          <rect
            key={n}
            x={2 + (n % across) * 8}
            y={2 + Math.floor(n / across) * 8}
            width={7.5}
            height={7.5}
            fill={colour}
            data-testid="game-mines-cell"
          />
        );
      })}
    </svg>
  );
}

/** The live view: each mine's mix, and the mines as the practice round leaves them. */
function MinesView(props: {
  mines: readonly { name: string; rows: readonly MixRow[] }[];
  round: PrisonRound | null;
}) {
  const play = props.round?.kind === 'played' ? props.round.play : undefined;
  const first = useMemo(() => (play === undefined ? 0 : emptiestMoment(play.moments)), [play]);
  const [chosen, setChosen] = useState<number | null>(null);
  const at = Math.min(chosen ?? first, Math.max(0, (play?.moments.length ?? 1) - 1));
  const moment = play?.moments[at];
  return (
    <div className="flex flex-col gap-2" data-testid="game-mines-live">
      <ul className="flex flex-col gap-1 text-xs" data-testid="game-mines-mixes">
        {props.mines.map((mine, m) => {
          const shares = sharesOf(mine.rows);
          return (
            <li
              key={`${mine.name}-${m}`}
              className="flex items-center gap-2"
              data-testid="game-mines-mix"
            >
              <span className="w-20 truncate">{mine.name}</span>
              <span className="flex h-3 flex-1 overflow-hidden rounded" aria-hidden>
                {mine.rows.map((row, k) => (
                  <span
                    key={`${row.block}-${k}`}
                    style={{ width: `${shares[k] ?? 0}%`, background: blockColour(row.block) }}
                  />
                ))}
              </span>
              <span className="w-64 text-muted" data-testid="game-mines-mix-words">
                {mine.rows.map((row, k) => `${itemName(row.block)} ${shares[k] ?? 0} %`).join(', ')}
              </span>
            </li>
          );
        })}
      </ul>
      {play === undefined || moment === undefined ? (
        <p className="text-muted text-xs" data-testid="game-mines-waiting">
          {props.round === null
            ? 'Playing a round…'
            : props.round.kind === 'none'
              ? `No practice round: ${props.round.message}`
              : 'No practice round.'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-3" data-testid="game-mines-round">
            {moment.mines.map((mine, m) => (
              <figure
                key={`${mine.name}-${m}`}
                className="flex flex-col items-center gap-1 text-xs"
                data-testid="game-mines-mine"
                data-full={mine.size === 0 ? '' : String(Math.round((100 * mine.left) / mine.size))}
                data-refill={mine.refillIn === undefined ? '' : String(mine.refillIn)}
              >
                <MinePicture
                  rows={props.mines[m]?.rows ?? []}
                  full={mine.size === 0 ? 0 : mine.left / mine.size}
                  name={mine.name}
                />
                <figcaption className="max-w-36 text-center" data-testid="game-mines-mine-words">
                  {mineMomentWords(mine)}
                </figcaption>
              </figure>
            ))}
          </div>
          <label className="flex flex-col gap-0.5 text-xs">
            <span className="text-muted">Moment of the practice round</span>
            <input
              type="range"
              min={0}
              max={play.moments.length - 1}
              value={at}
              data-testid="game-mines-moment"
              onChange={(event) => setChosen(Number(event.target.value))}
            />
          </label>
          <p className="text-xs" data-testid="game-mines-caption">
            {`${ticksWords(moment.tick)} in: ${moment.caption ?? 'the players arrive'}.`}
          </p>
        </>
      )}
    </div>
  );
}

/** The ranks a mine may be kept for: the `ranks` mechanic's, by id. */
function rankChoices(game: JsonObject): { ids: string[]; labels: Record<string, string> } {
  const ranks = listOf(game.mechanics)
    .map(objectOf)
    .find((one) => one.type === 'ranks');
  const list = listOf(ranks?.ranks)
    .map(objectOf)
    .filter((one) => textOf(one.id) !== '');
  return {
    ids: list.map((one) => textOf(one.id)),
    labels: Object.fromEntries(
      list.map((one) => [textOf(one.id), `Rank ${textOf(one.name) || textOf(one.id)} and up`]),
    ),
  };
}

/** **Mines**. */
export function MinesSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio, game } = props.parts;
  const mines = listOf(data.mines).map(objectOf);
  const ranks = rankChoices(game);
  const round = usePrisonRound(studio.project, studio.element, studio.target);
  const base = ['mechanics', props.mechanic.index, 'mines'] as const;
  return (
    <Section
      title="Mines"
      testId="game-mines"
      why="Each mine fills up with its mix of blocks, and again on its clock or once enough is mined."
      more={
        <>
          {mines.map((mine, m) => {
            const name = textOf(mine.name) || `Mine ${m + 1}`;
            return (
              <div key={m} className="flex flex-wrap items-end gap-3" data-testid="game-mines-more">
                <At
                  field={`${F}.mines[].refill_share`}
                  pointer={mechanicPointer(props, ['mines', m, 'refill_share'])}
                >
                  <NumberField
                    label={`${name}: also fills up again once this much is mined (per cent; empty for its clock only)`}
                    value={mine.refill_share}
                    integer
                    allowEmpty
                    testId={`game-mines-${m}-share`}
                    onCommit={(value) =>
                      set(
                        ['mines', m, 'refill_share'],
                        value === undefined
                          ? undefined
                          : Math.min(100, Math.max(10, Math.round(value))),
                        true,
                      )
                    }
                  />
                </At>
                <PlaceField
                  parts={props.parts}
                  label={`${name}: where players inside are moved before it fills up`}
                  path={[...base, m, 'exit']}
                  field={`${F}.mines[].exit`}
                  testId={`game-mines-${m}-exit`}
                />
              </div>
            );
          })}
          <TakeOut {...props} label="Take the mines out of this game" />
        </>
      }
    >
      <ol className="flex flex-col gap-3" data-testid="game-mines-list">
        {mines.map((mine, m) => {
          const rows = listOf(mine.blocks).map(objectOf);
          const shares = sharesOf(mixOf(mine));
          return (
            <li
              key={m}
              className="flex flex-col gap-2 rounded border border-border p-2"
              data-testid="game-mines-item"
            >
              <div className="flex flex-wrap items-end gap-2">
                <At
                  field={`${F}.mines[].name`}
                  pointer={mechanicPointer(props, ['mines', m, 'name'])}
                >
                  <TextField
                    label="Name players see"
                    value={mine.name}
                    testId={`game-mines-${m}-name`}
                    onCommit={(value) => set(['mines', m, 'name'], value ?? '', true)}
                  />
                </At>
                <At
                  field={`${F}.mines[].area`}
                  pointer={mechanicPointer(props, ['mines', m, 'area'])}
                >
                  <OwnThingField
                    parts={props.parts}
                    kind={AREA_KIND}
                    label="Where it is"
                    value={mine.area}
                    emptyLabel="Pick an area"
                    testId={`game-mines-${m}-area`}
                    onChange={(value) => set(['mines', m, 'area'], value ?? '')}
                  />
                </At>
                <At
                  field={`${F}.mines[].least_rank`}
                  pointer={mechanicPointer(props, ['mines', m, 'least_rank'])}
                >
                  <ChoiceField
                    label="Who may mine here"
                    value={textOf(mine.least_rank) || undefined}
                    choices={ranks.ids}
                    labels={ranks.labels}
                    emptyLabel="Anyone"
                    testId={`game-mines-${m}-rank`}
                    onChange={(value) => set(['mines', m, 'least_rank'], value)}
                  />
                </At>
                <At
                  field={`${F}.mines[].refill_seconds`}
                  pointer={mechanicPointer(props, ['mines', m, 'refill_seconds'])}
                >
                  <NumberField
                    label="Fills up again every (seconds)"
                    value={typeof mine.refill_seconds === 'number' ? mine.refill_seconds : 300}
                    integer
                    testId={`game-mines-${m}-refill`}
                    onCommit={(value) =>
                      value !== undefined &&
                      set(
                        ['mines', m, 'refill_seconds'],
                        Math.min(3600, Math.max(30, Math.round(value))),
                        true,
                      )
                    }
                  />
                </At>
              </div>
              <At
                field={`${F}.mines[].blocks`}
                pointer={mechanicPointer(props, ['mines', m, 'blocks'])}
              >
                <ul className="flex flex-col gap-1" data-testid={`game-mines-${m}-blocks`}>
                  {rows.map((row, k) => (
                    <li
                      key={k}
                      className="flex flex-wrap items-end gap-2"
                      data-testid="game-mines-block"
                    >
                      <At field={`${F}.mines[].blocks[].block`}>
                        <ItemField
                          parts={props.parts}
                          sort="block"
                          label={k === 0 ? 'Mostly' : 'And'}
                          value={row.block}
                          testId={`game-mines-${m}-block-${k}`}
                          onChange={(value) =>
                            set(['mines', m, 'blocks', k, 'block'], value ?? 'minecraft:stone')
                          }
                        />
                      </At>
                      <At field={`${F}.mines[].blocks[].weight`}>
                        <NumberField
                          label={`How likely (${shares[k] ?? 0} % of the mine)`}
                          value={typeof row.weight === 'number' ? row.weight : 1}
                          integer
                          testId={`game-mines-${m}-weight-${k}`}
                          onCommit={(value) =>
                            value !== undefined &&
                            set(
                              ['mines', m, 'blocks', k, 'weight'],
                              Math.min(100, Math.max(1, Math.round(value))),
                              true,
                            )
                          }
                        />
                      </At>
                      {rows.length > 1 && (
                        <RemoveButton
                          label="Remove this block"
                          testId={`game-mines-${m}-block-${k}-remove`}
                          onClick={() => set(['mines', m, 'blocks', k], undefined)}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </At>
              <div className="flex flex-wrap gap-2">
                {rows.length < MOST_BLOCKS && (
                  <button
                    type="button"
                    className={buttonClass}
                    data-testid={`game-mines-${m}-add-block`}
                    onClick={() =>
                      set(['mines', m, 'blocks', rows.length], {
                        block: 'minecraft:coal_ore',
                        weight: 10,
                      })
                    }
                  >
                    <Plus size={14} aria-hidden />
                    Add a block
                  </button>
                )}
                {mines.length > 1 && (
                  <RemoveButton
                    label="Remove this mine"
                    testId={`game-mines-${m}-remove`}
                    onClick={() => set(['mines', m], undefined)}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {mines.length < MOST_MINES && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-mines-add"
          onClick={() =>
            set(['mines', mines.length], {
              name: `Mine ${String.fromCharCode(65 + mines.length)}`,
              area: '',
              blocks: [
                { block: 'minecraft:stone', weight: 80 },
                { block: 'minecraft:coal_ore', weight: 20 },
              ],
              refill_seconds: 300,
              exit: [0, 65, 0],
            })
          }
        >
          <Plus size={14} aria-hidden />
          Add a mine
        </button>
      )}
      <MinesView
        mines={mines.map((mine, m) => ({
          name: textOf(mine.name) || `Mine ${m + 1}`,
          rows: mixOf(mine),
        }))}
        round={round}
      />
    </Section>
  );
}
