/**
 * **Selling** (ADR 0132 D2; the `selling` mechanic of batch 3, B888, the spike's K40): what each
 * item sells for, the score the money is kept on, the ways to sell (`/trigger`, walking into the
 * sell area, a trader who stands still) and where the money shows.
 *
 * Its live view is the price list as a player reads it in the chat, the dearest first, following
 * every edit at once, with what selling a stack of the first item brings; and the money as the
 * sidebar shows it at the end of Prison's practice round, with the round's first sale as the
 * player is told it (`prison-round.ts`).
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { CheckField } from '../../blocks-items/parts';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { AREA_KIND, listOf, OBJECTIVE_KIND, objectOf, textOf } from '../games-model';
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
import { itemName, type PrisonRound, usePrisonRound } from './prison-round';

/** Whether the Game Studio offers the mechanic: `true` since B888. */
export const LISTED = true;

const F = 'mechanics[selling]';

/** The schema's bound. */
const MOST_PRICES = 64;

/** The ways to sell, in the schema's order, with their words. */
const WAYS = [
  ['trigger', 'By typing a command (/trigger)'],
  ['area', 'By walking into the sell area'],
  ['person', 'By using a trader who stands still'],
] as const;

/** Where money shows, in the schema's order, with their words. */
const SHOWS = [
  ['sidebar', 'On the sidebar'],
  ['below_name', 'Under each player’s name'],
  ['action_bar', 'On each player’s action bar'],
] as const;

/** One price as the list reads it. */
export interface PriceRow {
  readonly item: string;
  readonly price: number;
}

/** The priced items, as the lowering reads them (prices 1 to 1,000,000). */
export function pricesOf(data: { readonly [key: string]: unknown }): PriceRow[] {
  return listOf(data.prices as never)
    .map(objectOf)
    .filter((one) => textOf(one.item) !== '')
    .map((one) => ({
      item: textOf(one.item),
      price:
        typeof one.price === 'number' ? Math.min(1_000_000, Math.max(1, Math.trunc(one.price))) : 1,
    }));
}

/** The price list as a player reads it: the dearest first, one line an item. */
export function priceLines(rows: readonly PriceRow[]): string[] {
  return [...rows]
    .map((row, at) => ({ ...row, at }))
    .sort((a, b) => b.price - a.price || a.at - b.at)
    .map((row) => `${itemName(row.item)}: ${row.price} each`);
}

/** The live view: the price list, a stack's worth, and the money at the end of the round. */
function SellingView(props: {
  rows: readonly PriceRow[];
  sidebar: boolean;
  round: PrisonRound | null;
}) {
  const play = props.round?.kind === 'played' ? props.round.play : undefined;
  const end = play?.moments.at(-1);
  const firstSale = play?.events.find((event) => event.kind === 'sale');
  const first = props.rows[0];
  return (
    <div className="flex flex-wrap items-start gap-3" data-testid="game-selling-live">
      <div
        className="flex min-w-56 flex-col gap-0.5 rounded bg-[#1b1b1b]/90 p-2 font-mono text-[#e8e8e8] text-xs"
        data-testid="game-selling-prices"
      >
        <span className="text-[#ffff55]">Prices</span>
        {priceLines(props.rows).map((line, n) => (
          <span key={`${line}-${n}`} data-testid="game-selling-price-line">
            {line}
          </span>
        ))}
        {first !== undefined && (
          <span className="mt-1 text-[#55ff55]" data-testid="game-selling-stack">
            {`Sell 64 ${itemName(first.item).toLowerCase()}: ${64 * first.price}.`}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {props.sidebar && end !== undefined && (
          <div
            className="flex min-w-36 flex-col rounded bg-[#000]/60 p-1 font-mono text-[#e8e8e8] text-xs"
            data-testid="game-selling-sidebar"
          >
            <span className="text-center">Money</span>
            {[...end.players]
              .sort((a, b) => b.money - a.money)
              .map((player) => (
                <span
                  key={player.name}
                  className="flex justify-between gap-3"
                  data-testid="game-selling-sidebar-row"
                >
                  <span>{player.name}</span>
                  <span className="text-[#ff5555]">{player.money}</span>
                </span>
              ))}
          </div>
        )}
        <p className="max-w-64 text-xs" data-testid="game-selling-round">
          {play === undefined
            ? props.round === null
              ? 'Playing a round…'
              : props.round.kind === 'none'
                ? `No practice round: ${props.round.message}`
                : ''
            : firstSale === undefined
              ? 'Nobody sold anything in the practice round.'
              : `In the practice round: ${firstSale.line}`}
        </p>
      </div>
    </div>
  );
}

/** **Selling**. */
export function SellingSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const prices = listOf(data.prices).map(objectOf);
  const ways = listOf(data.ways).map(textOf);
  const shows = listOf(data.shows).map(textOf);
  const round = usePrisonRound(studio.project, studio.element, studio.target);
  const base = ['mechanics', props.mechanic.index] as const;
  const toggle = (key: 'ways' | 'shows', list: readonly string[], value: string, on: boolean) => {
    const order = key === 'ways' ? WAYS.map(([one]) => one) : SHOWS.map(([one]) => one);
    const next = order.filter((one) => (one === value ? on : list.includes(one)));
    // At least one way to sell.
    if (key === 'ways' && next.length === 0) return;
    set([key], next);
  };
  const areaField = (
    <At field={`${F}.area`} pointer={mechanicPointer(props, ['area'])}>
      <OwnThingField
        parts={props.parts}
        kind={AREA_KIND}
        label="The sell area"
        value={data.area}
        emptyLabel={ways.includes('area') ? 'Pick an area' : 'No sell area'}
        testId="game-selling-area"
        onChange={(value) => set(['area'], value)}
      />
    </At>
  );
  const personField = (
    <PlaceField
      parts={props.parts}
      label="Where the trader stands"
      path={[...base, 'person']}
      field={`${F}.person`}
      testId="game-selling-person"
    />
  );
  return (
    <Section
      title="Selling"
      testId="game-selling"
      why="Players sell what they mine or find for money, by a command, the sell area or a trader."
      more={
        <>
          <At field={`${F}.shows`} pointer={mechanicPointer(props, ['shows'])}>
            <fieldset className="flex flex-col gap-1" data-testid="game-selling-shows">
              <legend className="text-muted text-xs">Where money shows</legend>
              {SHOWS.map(([value, label]) => (
                <CheckField
                  key={value}
                  label={label}
                  checked={shows.includes(value)}
                  testId={`game-selling-shows-${value}`}
                  onChange={(on) => toggle('shows', shows, value, on)}
                />
              ))}
            </fieldset>
          </At>
          {!ways.includes('area') && areaField}
          {!ways.includes('person') && personField}
          <TakeOut {...props} label="Take selling out of this game" />
        </>
      }
    >
      <At field={`${F}.prices`} pointer={mechanicPointer(props, ['prices'])}>
        <ul className="flex flex-col gap-1" data-testid="game-selling-list">
          {prices.map((row, k) => (
            <li key={k} className="flex flex-wrap items-end gap-2" data-testid="game-selling-row">
              <At field={`${F}.prices[].item`}>
                <ItemField
                  parts={props.parts}
                  label="Item"
                  value={row.item}
                  testId={`game-selling-${k}-item`}
                  onChange={(value) => set(['prices', k, 'item'], value ?? 'minecraft:cobblestone')}
                />
              </At>
              <At field={`${F}.prices[].price`}>
                <NumberField
                  label="Sells for (each)"
                  value={typeof row.price === 'number' ? row.price : 1}
                  integer
                  testId={`game-selling-${k}-price`}
                  onCommit={(value) =>
                    value !== undefined &&
                    set(
                      ['prices', k, 'price'],
                      Math.min(1_000_000, Math.max(1, Math.round(value))),
                      true,
                    )
                  }
                />
              </At>
              {prices.length > 1 && (
                <RemoveButton
                  label="Remove this item"
                  testId={`game-selling-${k}-remove`}
                  onClick={() => set(['prices', k], undefined)}
                />
              )}
            </li>
          ))}
        </ul>
      </At>
      {prices.length < MOST_PRICES && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-selling-add"
          onClick={() => set(['prices', prices.length], { item: 'minecraft:coal', price: 4 })}
        >
          <Plus size={14} aria-hidden />
          Add an item
        </button>
      )}
      <div className="flex flex-wrap items-start gap-4">
        <At field={`${F}.money`} pointer={mechanicPointer(props, ['money'])}>
          <OwnThingField
            parts={props.parts}
            kind={OBJECTIVE_KIND}
            label="Money is kept on the score"
            value={data.money}
            emptyLabel="Pick a score"
            testId="game-selling-money"
            onChange={(value) => set(['money'], value ?? '')}
          />
        </At>
        <At field={`${F}.ways`} pointer={mechanicPointer(props, ['ways'])}>
          <fieldset className="flex flex-col gap-1" data-testid="game-selling-ways">
            <legend className="text-muted text-xs">How players sell</legend>
            {WAYS.map(([value, label]) => (
              <CheckField
                key={value}
                label={label}
                checked={ways.includes(value)}
                testId={`game-selling-way-${value}`}
                onChange={(on) => toggle('ways', ways, value, on)}
              />
            ))}
          </fieldset>
        </At>
        {ways.includes('area') && areaField}
        {ways.includes('person') && personField}
      </div>
      <SellingView rows={pricesOf(data)} sidebar={shows.includes('sidebar')} round={round} />
    </Section>
  );
}
