/**
 * Kit Studio (ADR 0132 D3; B732) for `msm:kit`, loaded lazily by `./studios.tsx`: the kit drawn
 * as a player holds it (the hotbar, the inventory, an armour figure and the off hand, with the
 * mod's and Minecraft's pictures from the user's own jar, `kit-view.ts`), then its name, items,
 * armour and effects in plain words. Item components (a name, enchantments) are typed in More
 * options as the game reads them.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { buttonClass } from '../../components/ui/Button';
import { ItemSlot, type SlotItem } from '../../liveviews/frame/ItemSlot';
import {
  type ItemPictureSource,
  type LangTable,
  resourceFoldersOf,
  useVanillaLang,
} from '../../liveviews/frame/item-picture';
import { LiveViewFrame } from '../../liveviews/frame/LiveViewFrame';
import { useHostProjectReader } from '../../liveviews/looks/particle/host-reader';
import { useBlocksItemsStudioHost } from '../blocks-items/host';
import { CheckField, TextField } from '../blocks-items/parts';
import { ChoiceField } from '../entities/MobKindSection';
import { NumberField } from '../structures/pickers';
import type { StudioProps } from '../types';
import { Section } from '../worldgen/parts';
import {
  At,
  type GameParts,
  gameParts,
  ItemField,
  RawField,
  RemoveButton,
} from './game-sections/fields';
import { isObject, type JsonObject, listOf, objectOf, textOf } from './games-model';
import {
  ARMOUR_PIECES,
  ARMOUR_WORDS,
  type KitStack,
  type KitView,
  kitView,
  SLOT_CHOICES,
  slotWords,
} from './kit-view';
import { GamesStudioShell } from './shell';

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** The most items and effects a kit holds (the schema's limits). */
const MOST_ITEMS = 36;
const MOST_EFFECTS = 16;

/** A new item row. */
const NEW_ITEM: JsonObject = { item: 'minecraft:bread', count: 1 };

/** A new effect row. */
const NEW_EFFECT: JsonObject = { effect: 'minecraft:speed', seconds: 30 };

/** The slot choices in words. */
const SLOT_LABELS: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(
    SLOT_CHOICES.filter((slot) => slot !== '').map((slot) => [slot, slotWords(slot)]),
  ),
);

/** "4 items, 2 pieces of armour and 1 effect". */
export function kitWords(view: KitView): string {
  const items = [...view.hotbar, ...view.inventory].reduce(
    (sum, stack) => sum + (stack?.count ?? 0),
    0,
  );
  const pieces =
    ARMOUR_PIECES.filter((piece) => view.armour[piece] !== null).length +
    (view.offHand === null ? 0 : 1);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts = [
    plural(items, 'item', 'items'),
    plural(pieces, 'thing worn or held', 'things worn or held'),
    plural(view.effects.length, 'effect', 'effects'),
  ];
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** The Kit Studio. */
export default function KitStudio(props: StudioProps) {
  const parts = gameParts(props);
  const view = useMemo(() => kitView(props.element.data), [props.element.data]);
  return (
    <GamesStudioShell studio={props} label="Kit Studio" testId="kit">
      <Section
        title="The kit on a player"
        testId="kit-live"
        why="What a player holds and wears once the kit is given."
      >
        <KitPicture studio={props} view={view} />
      </Section>
      <GeneralSection parts={parts} />
      <ItemsSection parts={parts} />
      <ArmourSection parts={parts} />
      <EffectsSection parts={parts} />
    </GamesStudioShell>
  );
}

/** The kit drawn as a player holds it. */
function KitPicture(props: { studio: StudioProps; view: KitView }) {
  const { view } = props;
  const host = useBlocksItemsStudioHost();
  const readProject = useHostProjectReader(host);
  const vanilla = host?.modelPreview?.vanilla ?? null;
  const folders = useMemo(() => resourceFoldersOf(props.studio.project), [props.studio.project]);
  const lang = useVanillaLang(vanilla, folders);
  const pictures: ItemPictureSource = {
    vanillaAssets: vanilla,
    folders,
    ...(readProject === undefined ? {} : { readProject }),
  };
  const notes = [
    'Stacks are drawn up to 64; tools and other items that stack less take more places in the game.',
    ...(vanilla === null
      ? ['Minecraft’s pictures show once the game is set up; until then each place shows a name.']
      : []),
  ];
  const slot = (stack: KitStack | null, testId: string) => (
    <ItemSlot
      key={testId}
      item={stack === null ? null : ({ id: stack.item, count: stack.count } satisfies SlotItem)}
      pictures={pictures}
      lang={lang}
      testId={testId}
    />
  );
  return (
    <LiveViewFrame title="The kit on a player" fidelity="about_right" notes={notes}>
      <div className="flex flex-col gap-3" data-testid="kit-picture">
        <p className="text-xs" data-testid="kit-words">
          {view.clearsFirst
            ? 'Clears what the player has, then gives '
            : 'Adds to what the player has: '}
          {kitWords(view)}.
        </p>
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex flex-col gap-1" data-testid="kit-armour-figure">
            <span className="text-muted text-xs">Worn</span>
            {ARMOUR_PIECES.map((piece) => (
              <div key={piece} className="flex items-center gap-2">
                {slot(view.armour[piece], `kit-slot-${piece}`)}
                <span className="text-muted text-xs">{ARMOUR_WORDS[piece]}</span>
              </div>
            ))}
            <div className="mt-1 flex items-center gap-2">
              {slot(view.offHand, 'kit-slot-off-hand')}
              <span className="text-muted text-xs">Off hand</span>
            </div>
          </div>
          <div className="flex max-w-full flex-col gap-1 overflow-x-auto">
            <span className="text-muted text-xs">Inventory</span>
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex gap-0.5">
                {view.inventory
                  .slice(row * 9, row * 9 + 9)
                  .map((stack, at) => slot(stack, `kit-slot-inventory-${row * 9 + at}`))}
              </div>
            ))}
            <span className="mt-1 text-muted text-xs">Hotbar</span>
            <div className="flex gap-0.5" data-testid="kit-hotbar">
              {view.hotbar.map((stack, at) => slot(stack, `kit-slot-hotbar-${at}`))}
            </div>
          </div>
        </div>
        {view.elsewhere.length > 0 && (
          <p className="text-xs" data-testid="kit-elsewhere">
            Also put somewhere this picture does not show:{' '}
            {view.elsewhere.map((one) => itemWords(one.item, lang)).join(', ')}.
          </p>
        )}
        {view.left > 0 && (
          <p className="text-warning text-xs" data-testid="kit-left">
            {view.left} {view.left === 1 ? 'item does' : 'items do'} not fit; a player gets them
            dropped at their feet.
          </p>
        )}
        {view.effects.length > 0 && (
          <ul className="flex flex-col gap-0.5 text-xs" data-testid="kit-effect-lines">
            {view.effects.map((effect, at) => (
              <li key={`${effect.effect}-${at}`}>
                {itemWords(effect.effect, null)} {effect.level > 1 ? `${effect.level} ` : ''}for{' '}
                {effect.seconds} {effect.seconds === 1 ? 'second' : 'seconds'}
                {effect.hideParticles ? ', without swirls' : ''}
              </li>
            ))}
          </ul>
        )}
      </div>
    </LiveViewFrame>
  );
}

/** An id's name: the language file's, else words made from the id. */
function itemWords(id: string, lang: LangTable | null): string {
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  const namespace = id.includes(':') ? id.slice(0, id.indexOf(':')) : 'minecraft';
  const found =
    lang?.[`item.${namespace}.${path}`] ??
    lang?.[`block.${namespace}.${path}`] ??
    lang?.[`effect.${namespace}.${path}`];
  if (found !== undefined) return found;
  const words = path.replaceAll(/[_/]/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** **Kit**: its name and whether it clears first. */
function GeneralSection(props: { parts: GameParts }) {
  const { parts } = props;
  return (
    <Section
      title="Kit"
      testId="kit-general"
      why="What players see and what happens to what they hold."
    >
      <At field="name">
        <TextField
          label="Name"
          value={parts.game.name}
          testId="kit-name"
          onCommit={(value) => parts.set(['name'], value ?? '', true)}
        />
      </At>
      <At field="clear_first">
        <CheckField
          label="Clear the player’s items, armour and effects first"
          checked={parts.game.clear_first === true}
          testId="kit-clear-first"
          onChange={(checked) => parts.set(['clear_first'], checked)}
        />
      </At>
    </Section>
  );
}

/** **Items**: one row per stack, in the order they are given. */
function ItemsSection(props: { parts: GameParts }) {
  const { parts } = props;
  const items = listOf(parts.game.items);
  return (
    <Section
      title="Items"
      testId="kit-items"
      why="Given in this order; each goes in its place or the first free one."
      more={
        <div className="flex flex-col gap-2">
          {items.map((value, at) => (
            <At key={`more-${at}`} field="items[].components">
              <RawField
                label={`Item ${at + 1}: its components (a name, enchantments)`}
                value={isObject(value) ? value.components : undefined}
                testId={`kit-item-${at}-components`}
                onCommit={(next) => parts.set(['items', at, 'components'], next)}
              />
            </At>
          ))}
        </div>
      }
    >
      {items.length === 0 && (
        <p className="text-muted text-xs" data-testid="kit-items-none">
          No items yet.
        </p>
      )}
      {items.map((value, at) => {
        const item = objectOf(value);
        return (
          <div
            key={`item-${at}`}
            className="flex flex-wrap items-end gap-2"
            data-testid={`kit-item-${at}`}
          >
            <At field="items[].item">
              <ItemField
                parts={parts}
                label={`Item ${at + 1}`}
                value={item.item}
                testId={`kit-item-${at}-item`}
                onChange={(next) => next !== undefined && parts.set(['items', at, 'item'], next)}
              />
            </At>
            <At field="items[].count">
              <NumberField
                label="How many"
                value={num(item.count, 1)}
                integer
                testId={`kit-item-${at}-count`}
                onCommit={(next) =>
                  next !== undefined &&
                  parts.set(['items', at, 'count'], Math.min(99, Math.max(1, next)), true)
                }
              />
            </At>
            <At field="items[].slot">
              <ChoiceField
                label="Where"
                value={textOf(item.slot) === '' ? undefined : textOf(item.slot)}
                choices={SLOT_CHOICES.filter((slot) => slot !== '')}
                labels={SLOT_LABELS}
                emptyLabel="The first free place"
                testId={`kit-item-${at}-slot`}
                onChange={(next) => parts.set(['items', at, 'slot'], next)}
              />
            </At>
            <RemoveButton
              label="Remove"
              testId={`kit-item-${at}-remove`}
              onClick={() => parts.set(['items', at], undefined)}
            />
          </div>
        );
      })}
      {items.length < MOST_ITEMS && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="kit-item-add"
          onClick={() => parts.set(['items'], [...items, { ...NEW_ITEM }])}
        >
          <Plus size={14} aria-hidden />
          Add an item
        </button>
      )}
    </Section>
  );
}

/** One worn or held piece: the item, how many (the off hand) and its components (More). */
function PieceFields(props: {
  parts: GameParts;
  label: string;
  path: readonly string[];
  field: string;
  value: Json | undefined;
  testId: string;
  withCount: boolean;
  removeLabel: string;
}) {
  const { parts } = props;
  const piece = isObject(props.value) ? props.value : undefined;
  return (
    <div className="flex flex-wrap items-end gap-2" data-testid={props.testId}>
      <At field={`${props.field}.item`}>
        <ItemField
          parts={parts}
          label={props.label}
          value={piece?.item}
          emptyLabel="Nothing"
          testId={`${props.testId}-item`}
          onChange={(next) =>
            parts.set(props.path, next === undefined ? undefined : { ...(piece ?? {}), item: next })
          }
        />
      </At>
      {piece !== undefined && props.withCount && (
        <At field={`${props.field}.count`}>
          <NumberField
            label="How many"
            value={num(piece.count, 1)}
            integer
            testId={`${props.testId}-count`}
            onCommit={(next) =>
              next !== undefined &&
              parts.set([...props.path, 'count'], Math.min(99, Math.max(1, next)), true)
            }
          />
        </At>
      )}
      {piece !== undefined && (
        <RemoveButton
          label={props.removeLabel}
          testId={`${props.testId}-remove`}
          onClick={() => parts.set(props.path, undefined)}
        />
      )}
    </div>
  );
}

/** **Armour and off hand**. */
function ArmourSection(props: { parts: GameParts }) {
  const { parts } = props;
  const armour = objectOf(parts.game.armour);
  const offHand = parts.game.off_hand;
  return (
    <Section
      title="Armour and off hand"
      testId="kit-armour"
      why="What the player wears and holds in the other hand; an empty place is left as it is."
      more={
        <div className="flex flex-col gap-2">
          {ARMOUR_PIECES.map((piece) => {
            const worn = armour[piece];
            if (!isObject(worn)) return null;
            return (
              <div key={piece} className="flex flex-wrap items-end gap-2">
                <At field={`armour.${piece}.count`}>
                  <NumberField
                    label={`${ARMOUR_WORDS[piece]}: how many (worn armour is always one)`}
                    value={num(worn.count, 1)}
                    integer
                    testId={`kit-armour-${piece}-count`}
                    onCommit={(next) =>
                      next !== undefined &&
                      parts.set(['armour', piece, 'count'], Math.min(99, Math.max(1, next)), true)
                    }
                  />
                </At>
                <At field={`armour.${piece}.components`}>
                  <RawField
                    label={`${ARMOUR_WORDS[piece]}: its components`}
                    value={worn.components}
                    testId={`kit-armour-${piece}-components`}
                    onCommit={(next) => parts.set(['armour', piece, 'components'], next)}
                  />
                </At>
              </div>
            );
          })}
          {isObject(offHand) && (
            <At field="off_hand.components">
              <RawField
                label="Off hand: its components"
                value={offHand.components}
                testId="kit-off-hand-components"
                onCommit={(next) => parts.set(['off_hand', 'components'], next)}
              />
            </At>
          )}
        </div>
      }
    >
      <At field="armour">
        <div className="flex flex-col gap-2">
          {ARMOUR_PIECES.map((piece) => (
            <PieceFields
              key={piece}
              parts={parts}
              label={ARMOUR_WORDS[piece]}
              path={['armour', piece]}
              field={`armour.${piece}`}
              value={armour[piece]}
              testId={`kit-armour-${piece}`}
              withCount={false}
              removeLabel="Take it off"
            />
          ))}
        </div>
      </At>
      <PieceFields
        parts={parts}
        label="Off hand"
        path={['off_hand']}
        field="off_hand"
        value={offHand}
        testId="kit-off-hand"
        withCount
        removeLabel="Empty the off hand"
      />
    </Section>
  );
}

/** **Effects**. */
function EffectsSection(props: { parts: GameParts }) {
  const { parts } = props;
  const effects = listOf(parts.game.effects);
  return (
    <Section
      title="Effects"
      testId="kit-effects"
      why="Given with the kit, such as speed or fire resistance."
      more={
        <div className="flex flex-col gap-2">
          {effects.map((value, at) => (
            <At key={`more-${at}`} field="effects[].hide_particles">
              <CheckField
                label={`Effect ${at + 1}: hide its swirls`}
                checked={isObject(value) && value.hide_particles === true}
                testId={`kit-effect-${at}-hide`}
                onChange={(checked) =>
                  parts.set(['effects', at, 'hide_particles'], checked ? true : undefined)
                }
              />
            </At>
          ))}
        </div>
      }
    >
      {effects.map((value, at) => {
        const effect = objectOf(value);
        return (
          <div
            key={`effect-${at}`}
            className="flex flex-wrap items-end gap-2"
            data-testid={`kit-effect-${at}`}
          >
            <At field="effects[].effect">
              <ItemField
                parts={parts}
                sort="effect"
                label={`Effect ${at + 1}`}
                value={effect.effect}
                testId={`kit-effect-${at}-effect`}
                onChange={(next) =>
                  next !== undefined && parts.set(['effects', at, 'effect'], next)
                }
              />
            </At>
            <At field="effects[].seconds">
              <NumberField
                label="Seconds"
                value={num(effect.seconds, 30)}
                integer
                testId={`kit-effect-${at}-seconds`}
                onCommit={(next) =>
                  next !== undefined &&
                  parts.set(
                    ['effects', at, 'seconds'],
                    Math.min(1_000_000, Math.max(1, next)),
                    true,
                  )
                }
              />
            </At>
            <At field="effects[].amplifier">
              <NumberField
                label="Level"
                value={num(effect.amplifier, 0) + 1}
                integer
                testId={`kit-effect-${at}-level`}
                onCommit={(next) => {
                  if (next === undefined) return;
                  const amplifier = Math.min(255, Math.max(0, next - 1));
                  parts.set(
                    ['effects', at, 'amplifier'],
                    amplifier === 0 ? undefined : amplifier,
                    true,
                  );
                }}
              />
            </At>
            <RemoveButton
              label="Remove"
              testId={`kit-effect-${at}-remove`}
              onClick={() => parts.set(['effects', at], undefined)}
            />
          </div>
        );
      })}
      {effects.length < MOST_EFFECTS && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="kit-effect-add"
          onClick={() => parts.set(['effects'], [...effects, { ...NEW_EFFECT }])}
        >
          <Plus size={14} aria-hidden />
          Add an effect
        </button>
      )}
    </Section>
  );
}
