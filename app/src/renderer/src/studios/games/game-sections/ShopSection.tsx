/**
 * **Shops** (B732; the `shop` mechanic): each shop's name, place (focused by the hub's Areas
 * tab), way (a trader that stands still or a menu) and offers, "4 iron ingots for 16 white
 * wool". A second cost, the bought item's components, whose shop it is and its Paper chest menu
 * (B788) are in More options.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { RovingList } from '../../../components/ui/RovingList';
import { CheckField, TextField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { type JsonObject, listOf, objectOf, TEAM_KIND, textOf } from '../games-model';
import {
  At,
  type GamePath,
  ItemField,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  PlaceField,
  RawField,
  RemoveButton,
  TakeOut,
} from './fields';
import { itemWords } from './game-model';
import { ChestMenuSetting } from './PaperSettings';

const F = 'mechanics[shop]';

const NEW_OFFER: JsonObject = {
  cost: { item: 'minecraft:iron_ingot', count: 4 },
  gives: { item: 'minecraft:white_wool', count: 16 },
};

/** "4 iron ingot for 16 white wool". */
export function offerWords(offer: Json | undefined): string {
  const data = objectOf(offer);
  const stack = (value: Json | undefined): string => {
    const one = objectOf(value);
    const count = typeof one.count === 'number' ? one.count : 1;
    return `${count} ${itemWords(textOf(one.item))}`;
  };
  const cost =
    data.cost_b === undefined ? stack(data.cost) : `${stack(data.cost)} and ${stack(data.cost_b)}`;
  return `${stack(data.gives)} for ${cost}`;
}

/** One stack of an offer: an item and how many. */
function StackFields(props: {
  parts: MechanicProps['parts'];
  label: string;
  value: Json | undefined;
  path: GamePath;
  field: string;
  testId: string;
  set(path: GamePath, value: Json | undefined, typing?: boolean): void;
}) {
  const stack = objectOf(props.value);
  return (
    <div className="flex flex-wrap items-end gap-2">
      <At field={`${props.field}.item`}>
        <ItemField
          parts={props.parts}
          label={props.label}
          value={stack.item}
          testId={`${props.testId}-item`}
          onChange={(value) => props.set([...props.path, 'item'], value ?? 'minecraft:iron_ingot')}
        />
      </At>
      <At field={`${props.field}.count`}>
        <NumberField
          label="How many"
          value={typeof stack.count === 'number' ? stack.count : 1}
          integer
          testId={`${props.testId}-count`}
          onCommit={(value) =>
            value !== undefined &&
            props.set([...props.path, 'count'], Math.min(99, Math.max(1, value)), true)
          }
        />
      </At>
    </div>
  );
}

/** **Shops**. */
export function ShopSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const shops = listOf(data.shops).map(objectOf);
  const at = ['mechanics', props.mechanic.index, 'shops'] as const;
  return (
    <Section
      title="Shops"
      testId="game-shop"
      why="Traders or menus where players swap what the generators drop for gear."
      more={
        <>
          {shops.map((shop, s) => (
            <fieldset key={s} className="flex flex-col gap-2">
              <legend className="text-muted text-xs">{textOf(shop.name) || `Shop ${s + 1}`}</legend>
              <ChestMenuSetting
                parts={props.parts}
                value={shop}
                path={[...at, s]}
                field={`${F}.shops[].on_paper.chest_menu`}
                testId={`game-shop-${s}-paper-menu`}
                trader={(textOf(shop.way) || 'trader') === 'trader'}
              />
              <At field={`${F}.shops[].team`}>
                <OwnThingField
                  parts={props.parts}
                  kind={TEAM_KIND}
                  label="Whose shop it is"
                  value={shop.team}
                  emptyLabel="Everyone’s"
                  testId={`game-shop-${s}-team`}
                  onChange={(value) => set(['shops', s, 'team'], value)}
                />
              </At>
              {listOf(shop.offers).map((offerValue, o) => {
                const offer = objectOf(offerValue);
                const path: GamePath = ['shops', s, 'offers', o];
                return (
                  <div key={o} className="flex flex-col gap-1 pl-2">
                    <span className="text-xs">{offerWords(offer)}</span>
                    <At field={`${F}.shops[].offers[].cost_b`}>
                      <CheckField
                        label="It costs a second item too"
                        checked={offer.cost_b !== undefined}
                        testId={`game-shop-${s}-offer-${o}-cost-b`}
                        onChange={(checked) =>
                          set(
                            [...path, 'cost_b'],
                            checked ? { item: 'minecraft:gold_ingot', count: 1 } : undefined,
                          )
                        }
                      />
                    </At>
                    {offer.cost_b !== undefined && (
                      <StackFields
                        parts={props.parts}
                        label="And"
                        value={offer.cost_b}
                        path={[...path, 'cost_b']}
                        field={`${F}.shops[].offers[].cost_b`}
                        testId={`game-shop-${s}-offer-${o}-cost-b`}
                        set={set}
                      />
                    )}
                    {(['cost', 'cost_b', 'gives'] as const).map((key) =>
                      offer[key] === undefined ? null : (
                        <At key={key} field={`${F}.shops[].offers[].${key}.components`}>
                          <RawField
                            label={`Components of what it ${key === 'gives' ? 'gives' : 'costs'}`}
                            value={objectOf(offer[key]).components}
                            testId={`game-shop-${s}-offer-${o}-${key}-components`}
                            onCommit={(value) => set([...path, key, 'components'], value)}
                          />
                        </At>
                      ),
                    )}
                  </div>
                );
              })}
            </fieldset>
          ))}
          <TakeOut {...props} label="Take shops out of this game" />
        </>
      }
    >
      <RovingList label="Shops" className="flex flex-col gap-3" testId="game-shop-list">
        {shops.map((shop, s) => {
          const offers = listOf(shop.offers);
          const name = textOf(shop.name) || `Shop ${s + 1}`;
          return (
            <li
              key={s}
              aria-label={`${name}: ${offers.length === 1 ? '1 offer' : `${offers.length} offers`}`}
              className="flex flex-col gap-2 rounded border border-border p-2"
              data-pointer={mechanicPointer(props, ['shops', s])}
              data-testid="game-shop-entry"
            >
              <div className="flex flex-wrap items-end gap-3">
                <At field={`${F}.shops[].name`}>
                  <TextField
                    label="The shop’s name"
                    value={shop.name}
                    testId={`game-shop-${s}-name`}
                    onCommit={(value) => set(['shops', s, 'name'], value ?? '', true)}
                  />
                </At>
                <At field={`${F}.shops[].way`}>
                  <ChoiceField
                    label="Shown as"
                    value={textOf(shop.way) || 'trader'}
                    choices={['trader', 'menu']}
                    labels={{
                      trader: 'A trader that stands still',
                      menu: 'A menu with a button per offer',
                    }}
                    testId={`game-shop-${s}-way`}
                    onChange={(value) => set(['shops', s, 'way'], value ?? 'trader')}
                  />
                </At>
              </div>
              <PlaceField
                parts={props.parts}
                label="Where"
                path={[...at, s, 'at']}
                field={`${F}.shops[].at`}
                testId={`game-shop-${s}-at`}
              />
              <RovingList label={`What ${name} sells`} className="flex flex-col gap-2">
                {offers.map((offer, o) => (
                  <li
                    key={o}
                    aria-label={offerWords(offer)}
                    className="flex flex-col gap-1 border-border border-l-2 pl-2"
                    data-testid="game-shop-offer"
                  >
                    <StackFields
                      parts={props.parts}
                      label="Gives"
                      value={objectOf(offer).gives}
                      path={['shops', s, 'offers', o, 'gives']}
                      field={`${F}.shops[].offers[].gives`}
                      testId={`game-shop-${s}-offer-${o}-gives`}
                      set={set}
                    />
                    <StackFields
                      parts={props.parts}
                      label="For"
                      value={objectOf(offer).cost}
                      path={['shops', s, 'offers', o, 'cost']}
                      field={`${F}.shops[].offers[].cost`}
                      testId={`game-shop-${s}-offer-${o}-cost`}
                      set={set}
                    />
                    {offers.length > 1 && (
                      <RemoveButton
                        label="Remove this offer"
                        testId={`game-shop-${s}-offer-${o}-remove`}
                        onClick={() => set(['shops', s, 'offers', o], undefined)}
                      />
                    )}
                  </li>
                ))}
              </RovingList>
              <div className="flex flex-wrap gap-2">
                {offers.length < 64 && (
                  <button
                    type="button"
                    className={buttonClass}
                    data-testid={`game-shop-${s}-offer-add`}
                    onClick={() => set(['shops', s, 'offers', offers.length], NEW_OFFER)}
                  >
                    <Plus size={14} aria-hidden />
                    Add an offer
                  </button>
                )}
                {shops.length > 1 && (
                  <RemoveButton
                    label="Remove this shop"
                    testId={`game-shop-${s}-remove`}
                    onClick={() => set(['shops', s], undefined)}
                  />
                )}
              </div>
            </li>
          );
        })}
      </RovingList>
      {shops.length < 32 && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-shop-add"
          onClick={() =>
            set(['shops', shops.length], {
              name: `Shop ${shops.length + 1}`,
              at: [0, 64, 4],
              way: 'trader',
              offers: [NEW_OFFER],
            })
          }
        >
          <Plus size={14} aria-hidden />
          Add a shop
        </button>
      )}
    </Section>
  );
}
