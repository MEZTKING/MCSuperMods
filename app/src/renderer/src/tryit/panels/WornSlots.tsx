/**
 * The off hand and the four armour slots above the hotbar (B1166, ADR 0147 D6; the view stands
 * them in one column with it, so they never overlap, B1181). They show what
 * `LocalWorldSource.held` keeps: `F` swaps the hands, **Wear** (or the use key on an armour item)
 * puts the held item into its own slot only, and a click on a slot empties it. Held and worn
 * items then run their `msm:while_held` and `msm:while_worn` as in the game, every interval. The
 * row shows only once it has something to show: something worn or in the off hand, or a held item
 * that can be worn. No hooks: the view draws again through `onChanged` after each click.
 */
import { WORN_SLOTS, type WornSlot } from '@msm/sim';
import type { TryItArea } from '../session-source';

/** Props of {@link WornSlots}. */
export interface WornSlotsProps {
  readonly area: TryItArea;
  /** Asks the view to draw again after a change. */
  readonly onChanged: () => void;
  /** The chosen hotbar slot's thing (the main hand), when the view passes it. */
  readonly held?: { readonly id: string; readonly name: string } | null;
}

/** The slots' names in plain words. */
const SLOT_NAMES: Readonly<Record<WornSlot, string>> = {
  head: 'Head',
  chest: 'Chest',
  legs: 'Legs',
  feet: 'Feet',
};

/** The letters a filled slot shows: the item name's first letters, at most two. */
export function slotLetters(name: string): string {
  const words = name.split(/\s+/).filter((word) => word !== '');
  return words
    .slice(0, 2)
    .map((word) => (word[0] ?? '').toUpperCase())
    .join('');
}

const SLOT_CLASS =
  'grid size-10 cursor-pointer place-items-center rounded border border-border bg-bg text-xs';

/** The off hand, the armour slots and **Wear**; nothing until one of them has a use. */
export function WornSlots({ area, onChanged, held }: WornSlotsProps) {
  const items = area.source.held;
  if (held !== undefined) items.select(held?.id);
  const main = items.main;
  const off = items.off;
  const worn = items.worn();
  const wearable = main === undefined ? undefined : items.slotOf(main);
  const name = (id: string): string => area.source.itemName(id);
  if (off === undefined && Object.keys(worn).length === 0 && wearable === undefined) return null;
  const changed = (): void => {
    onChanged();
  };
  return (
    <div
      className="flex items-end gap-1 rounded bg-panel/90 p-1"
      data-testid="tryit-worn-slots"
      data-version={items.version}
    >
      <ol aria-label="Armour" className="flex gap-1">
        {WORN_SLOTS.map((slot) => {
          const item = worn[slot];
          const label =
            item === undefined
              ? `${SLOT_NAMES[slot]}: empty`
              : `${SLOT_NAMES[slot]}: ${name(item)}. Click to take it off`;
          return (
            <li key={slot}>
              <button
                type="button"
                tabIndex={-1}
                aria-label={label}
                title={label}
                data-testid={`tryit-worn-${slot}`}
                data-thing={item ?? ''}
                className={`${SLOT_CLASS}${item === undefined ? ' text-muted' : ''}`}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={() => {
                  items.takeOff(slot);
                  changed();
                }}
              >
                {item === undefined ? SLOT_NAMES[slot][0] : slotLetters(name(item))}
              </button>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        tabIndex={-1}
        aria-label={
          off === undefined ? 'Off hand: empty (F swaps)' : `Off hand: ${name(off)} (F swaps)`
        }
        title={off === undefined ? 'Off hand: empty (F swaps)' : `Off hand: ${name(off)} (F swaps)`}
        data-testid="tryit-off-hand"
        data-thing={off ?? ''}
        className={`${SLOT_CLASS}${off === undefined ? ' text-muted' : ''}`}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={() => {
          items.setOff(undefined);
          changed();
        }}
      >
        {off === undefined ? 'Off' : slotLetters(name(off))}
      </button>
      {main !== undefined && wearable !== undefined && worn[wearable] !== main && (
        <button
          type="button"
          tabIndex={-1}
          data-testid="tryit-wear"
          title={`Put ${name(main)} on (${SLOT_NAMES[wearable].toLowerCase()})`}
          className={`${SLOT_CLASS} px-1`}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={() => {
            items.wear(main);
            changed();
          }}
        >
          Wear
        </button>
      )}
    </div>
  );
}
