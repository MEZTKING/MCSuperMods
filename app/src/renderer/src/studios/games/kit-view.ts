/**
 * The Kit Studio's live view model (ADR 0132 D3; B732): a kit as its `give` function fills a
 * player (`@msm/plugin-games` `lowering/kit.ts`): the inventory cleared first or not, each item
 * given in order (into its slot when it names one, else stacked onto the same item and then into
 * the first free place, the hotbar first), the armour put on, the off hand filled and the effects
 * given. Pure.
 *
 * Stacks are counted up to {@link STACK_SIZE}: the view does not know which items stack less
 * (tools, ender pearls), so such a kit takes more places in the game than drawn.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { isObject, type JsonObject, listOf, objectOf, textOf } from './games-model';

/** The most one place holds in the view. */
export const STACK_SIZE = 64;

/** The armour pieces, head to feet. */
export const ARMOUR_PIECES = Object.freeze(['head', 'chest', 'legs', 'feet'] as const);

/** One armour piece. */
export type ArmourPiece = (typeof ARMOUR_PIECES)[number];

/** Each piece in words. */
export const ARMOUR_WORDS: Readonly<Record<ArmourPiece, string>> = Object.freeze({
  head: 'Head',
  chest: 'Chest',
  legs: 'Legs',
  feet: 'Feet',
});

/** One filled place. */
export interface KitStack {
  readonly item: string;
  readonly count: number;
  /** The item of the kit's list it came from, or -1 for armour and the off hand. */
  readonly from: number;
}

/** A kit on a player. */
export interface KitView {
  /** The nine hotbar places. */
  readonly hotbar: readonly (KitStack | null)[];
  /** The 27 places of the inventory, three rows of nine. */
  readonly inventory: readonly (KitStack | null)[];
  readonly armour: Readonly<Record<ArmourPiece, KitStack | null>>;
  readonly offHand: KitStack | null;
  /** Items put in places the view does not draw (an ender chest, a mount). */
  readonly elsewhere: readonly { readonly slot: string; readonly item: string }[];
  /** How many items did not fit. */
  readonly left: number;
  readonly effects: readonly {
    readonly effect: string;
    readonly seconds: number;
    /** The level players see (amplifier plus one). */
    readonly level: number;
    readonly hideParticles: boolean;
  }[];
  readonly clearsFirst: boolean;
}

const count = (value: Json | undefined): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(99, Math.max(1, Math.trunc(value)))
    : 1;

/** Where a slot name puts an item: a place of the 36 (hotbar 0 to 8), a piece or elsewhere. */
export type SlotPlace =
  | { readonly at: 'place'; readonly index: number }
  | { readonly at: 'armour'; readonly piece: ArmourPiece }
  | { readonly at: 'off_hand' }
  | { readonly at: 'elsewhere' };

/** The place of an `/item replace` slot name. */
export function slotPlace(slot: string): SlotPlace {
  const numbered = /^(hotbar|inventory|container)\.(\d+)$/.exec(slot);
  if (numbered !== null) {
    const n = Number(numbered[2]);
    const index =
      numbered[1] === 'hotbar'
        ? n < 9
          ? n
          : -1
        : numbered[1] === 'inventory'
          ? n < 27
            ? n + 9
            : -1
          : n < 36
            ? n
            : -1;
    return index < 0 ? { at: 'elsewhere' } : { at: 'place', index };
  }
  if (slot === 'weapon' || slot === 'weapon.mainhand') return { at: 'place', index: 0 };
  if (slot === 'weapon.offhand') return { at: 'off_hand' };
  const armour = /^armor\.(head|chest|legs|feet)$/.exec(slot);
  if (armour !== null) return { at: 'armour', piece: armour[1] as ArmourPiece };
  return { at: 'elsewhere' };
}

/** The slot choices of the Studio, `''` for the first free place. */
export const SLOT_CHOICES: readonly string[] = Object.freeze([
  '',
  ...Array.from({ length: 9 }, (_, n) => `hotbar.${n}`),
  ...Array.from({ length: 27 }, (_, n) => `inventory.${n}`),
]);

/** A slot name in words ("Hotbar 1", "Inventory row 2, place 3", "The first free place"). */
export function slotWords(slot: string): string {
  if (slot === '') return 'The first free place';
  const place = slotPlace(slot);
  if (place.at === 'place') {
    if (place.index < 9) return `Hotbar ${place.index + 1}`;
    const n = place.index - 9;
    return `Inventory row ${Math.floor(n / 9) + 1}, place ${(n % 9) + 1}`;
  }
  if (place.at === 'armour') return ARMOUR_WORDS[place.piece];
  if (place.at === 'off_hand') return 'The off hand';
  return 'Somewhere else';
}

const sameItem = (a: JsonObject, b: JsonObject): boolean =>
  textOf(a.item) === textOf(b.item) &&
  JSON.stringify(a.components ?? null) === JSON.stringify(b.components ?? null);

/** A kit's data as a player holds it; see the module comment. */
export function kitView(data: Json | undefined): KitView {
  const kit = objectOf(data);
  const places: ({ stack: KitStack; source: JsonObject } | null)[] = Array(36).fill(null);
  const elsewhere: { slot: string; item: string }[] = [];
  const armour: Record<ArmourPiece, KitStack | null> = {
    head: null,
    chest: null,
    legs: null,
    feet: null,
  };
  let offHand: KitStack | null = null;
  let left = 0;
  listOf(kit.items).forEach((value, from) => {
    if (!isObject(value) || textOf(value.item) === '') return;
    const item = textOf(value.item);
    const slot = textOf(value.slot);
    let remaining = count(value.count);
    if (slot !== '') {
      const place = slotPlace(slot);
      const stack = { item, count: remaining, from };
      if (place.at === 'place') places[place.index] = { stack, source: value };
      else if (place.at === 'armour') armour[place.piece] = stack;
      else if (place.at === 'off_hand') offHand = stack;
      else elsewhere.push({ slot, item });
      return;
    }
    // Onto the same item first, then the first free place (the hotbar first), as `give` does.
    for (const [index, held] of places.entries()) {
      if (remaining === 0) break;
      if (held === null || !sameItem(held.source, value)) continue;
      const room = STACK_SIZE - held.stack.count;
      if (room <= 0) continue;
      const added = Math.min(room, remaining);
      places[index] = { ...held, stack: { ...held.stack, count: held.stack.count + added } };
      remaining -= added;
    }
    while (remaining > 0) {
      const free = places.indexOf(null);
      if (free < 0) {
        left += remaining;
        break;
      }
      const added = Math.min(STACK_SIZE, remaining);
      places[free] = { stack: { item, count: added, from }, source: value };
      remaining -= added;
    }
  });
  const pieces = objectOf(kit.armour);
  for (const piece of ARMOUR_PIECES) {
    const entry = pieces[piece];
    if (isObject(entry) && textOf(entry.item) !== '') {
      armour[piece] = { item: textOf(entry.item), count: count(entry.count), from: -1 };
    }
  }
  if (isObject(kit.off_hand) && textOf(kit.off_hand.item) !== '') {
    offHand = { item: textOf(kit.off_hand.item), count: count(kit.off_hand.count), from: -1 };
  }
  const stacks = places.map((place) => place?.stack ?? null);
  return {
    hotbar: stacks.slice(0, 9),
    inventory: stacks.slice(9),
    armour,
    offHand,
    elsewhere,
    left,
    effects: listOf(kit.effects).flatMap((value) => {
      if (!isObject(value) || textOf(value.effect) === '') return [];
      const amplifier = typeof value.amplifier === 'number' ? value.amplifier : 0;
      return [
        {
          effect: textOf(value.effect),
          seconds: typeof value.seconds === 'number' ? value.seconds : 30,
          level: amplifier + 1,
          hideParticles: value.hide_particles === true,
        },
      ];
    }),
    clearsFirst: kit.clear_first === true,
  };
}
