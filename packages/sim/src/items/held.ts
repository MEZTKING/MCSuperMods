/**
 * What the player holds and wears runs (B1166, ADR 0147 D6 as amended by A11, measured by the
 * B1156 spike's TQ10 on both targets, `docs/reference/spikes/b1156/results/<version>/held.json`).
 * The source calls {@link HeldItems.tick} once a tick, after the scripts; it fires as MSM's own
 * runtime does (`MsmItem.inventoryTickWithEvent`, read freely):
 *
 * - `msm:while_held` for the item in the main hand and the off hand only, never another hotbar
 *   slot, as its `hand` field (`main`, `off` or `either`; `main` when not set) allows.
 * - `msm:while_worn` for an item only in its own armour slot (its `msm:armor` slot); an item
 *   without `msm:armor` never fires it, as the runtime drops the trigger then.
 * - Both only on the ticks where `(the area's tick + the player's id) mod interval_ticks == 0`,
 *   so the first firing comes up to one interval after the item is put there. Scenarios compare
 *   the count of firings in a window and their phase, not the absolute tick (A11, B1175).
 *
 * The off hand gains a slot: `F` swaps the hands, as in the game. The hotbar is creative-like
 * (taking from it never empties it), so a swap is kept here: the main hand holds what the off
 * hand held until another hotbar slot is chosen. The four armour slots sit beside the hotbar
 * (`tryit/panels/WornSlots.tsx`): **Wear**, or the use key on an armour item, puts it into its own
 * slot only; a click takes it off. Armour's protection is not run.
 */
import type { EventContext } from '../events/actions.js';
import { PLAYER, secondsWords } from '../events/actions.js';
import { type EventDefinitions, plainName } from '../events/definitions.js';
import type { SimLog, Vec3 } from '../types.js';

/** The armour slots, as the game names them. */
export type WornSlot = 'head' | 'chest' | 'legs' | 'feet';

/** The armour slots, head first (the order the view shows them). */
export const WORN_SLOTS: readonly WornSlot[] = Object.freeze(['head', 'chest', 'legs', 'feet']);

/** A hand. */
export type Hand = 'main' | 'off';

/**
 * The preview player's entity id in the firing phase `(tick + id) mod interval`. The game's is
 * whatever the world gave the player, and only the phase's rule matters (A11); 7 makes an item
 * held from the area's start fire first at its third tick, as the spike's cases did on the
 * default target (`held.json`: every 10 ticks from the third, five times in 45 ticks).
 */
export const SIM_PLAYER_ID = 7;

/** `msm:armor`'s slot names to the slot worn in; horse and wolf armour are not the player's. */
const ARMOUR_SLOTS: Readonly<Record<string, WornSlot>> = Object.freeze({
  helmet: 'head',
  chestplate: 'chest',
  leggings: 'legs',
  boots: 'feet',
});

/** The trigger spec ids fired here. */
const WHILE_HELD = 'item:msm:while_held';
const WHILE_WORN = 'item:msm:while_worn';

/** What the player holds and wears in one tick. */
export interface HeldInput {
  /** The current tick. */
  readonly now: number;
  /** The main hand's item id, if any (the source's last click; the view's choice wins). */
  readonly main: string | undefined;
  /** The off hand's item id, if any (default: the off hand kept here). */
  readonly off?: string;
  /** The armour worn, by slot (default: the slots kept here). */
  readonly worn?: Readonly<Partial<Record<WornSlot, string>>>;
}

/** The trigger engine's part held items use. */
export interface HeldTriggers {
  /** The current event definitions. */
  readonly events: EventDefinitions;
  /** Fires a trigger an owner binds, with its chance and rule names. */
  fireTrigger(
    kind: 'item',
    id: string,
    specId: string,
    ctx: EventContext,
    sentence: string,
  ): boolean;
  /** Takes the hook a use of an item in the air calls first (armour is put on). */
  setWearOnUse?(hook: ((item: string) => boolean) | undefined): void;
}

/** What {@link HeldItems} works with (the source connects it once its trigger engine exists). */
export interface HeldHost {
  /** The area's trigger engine. */
  readonly triggers: HeldTriggers;
  /** The player's feet, where the events happen. */
  feet(): Vec3;
  readonly log: SimLog;
}

/**
 * The slot an item is worn in: a project item's `msm:armor` slot, a vanilla item's by its name
 * (helmets, heads, skulls and carved pumpkins on the head; chestplates and elytra on the chest;
 * leggings; boots). `undefined` for an item that is not worn.
 */
export function wornSlotOf(
  events: Pick<EventDefinitions, 'get'> | undefined,
  item: string,
): WornSlot | undefined {
  const owner = events?.get('item', item);
  if (owner !== undefined) {
    return owner.armourSlot === undefined ? undefined : ARMOUR_SLOTS[owner.armourSlot];
  }
  if (!item.startsWith('minecraft:')) return undefined;
  const path = item.slice('minecraft:'.length);
  if (/_helmet$|_head$|_skull$|^carved_pumpkin$/.test(path)) return 'head';
  if (/_chestplate$|^elytra$/.test(path)) return 'chest';
  if (/_leggings$/.test(path)) return 'legs';
  if (/_boots$/.test(path)) return 'feet';
  return undefined;
}

/** Whether the trigger is due this tick: `(tick + player id) mod interval == 0` (A11). */
export const heldDue = (now: number, interval: number, playerId = SIM_PLAYER_ID): boolean =>
  (((now + playerId) % interval) + interval) % interval === 0;

const handWords = (hand: Hand): string => (hand === 'main' ? 'main hand' : 'off hand');

const SLOT_WORDS: Readonly<Record<WornSlot, string>> = Object.freeze({
  head: 'head',
  chest: 'chest',
  legs: 'legs',
  feet: 'feet',
});

/** The held and worn items' events; see the module comment. */
export class HeldItems {
  private host: HeldHost | null = null;
  /** The item the view says is in the chosen hotbar slot; `null` until the view says one. */
  private selected: { readonly item: string | undefined } | null = null;
  /** After a swap, what the main hand holds until another slot is chosen. */
  private swapped: { readonly item: string | undefined } | null = null;
  private offNow: string | undefined;
  private readonly wornNow = new Map<WornSlot, string>();
  /** The main hand the last tick read from the source. */
  private lastMain: string | undefined;
  private readonly said = new Set<string>();
  private versionNow = 0;

  /**
   * Connects the source's trigger engine; until then nothing fires. A use of armour in the air
   * puts it on (the trigger engine's hook).
   */
  connect(host: HeldHost): void {
    this.host = host;
    host.triggers.setWearOnUse?.((item) => this.wearOnUse(item));
  }

  /** Bumped on every change of the hands or armour (the view draws again). */
  get version(): number {
    return this.versionNow;
  }

  /** The view's chosen hotbar slot's item; choosing another item ends a swap. */
  select(item: string | undefined): void {
    if (this.selected !== null && this.selected.item === item) return;
    this.selected = { item };
    if (this.swapped !== null) {
      this.swapped = null;
      this.versionNow += 1;
    }
  }

  /** What the main hand holds now. */
  get main(): string | undefined {
    if (this.swapped !== null) return this.swapped.item;
    return this.selected === null ? this.lastMain : this.selected.item;
  }

  /**
   * What the main hand holds now, with the item of the last click (`click`) when the view has
   * not chosen a slot (B1179): the mobs' life reads it each tick, so a sword chosen a tick
   * before a swing starts the attack cooldown again, as in the game.
   */
  mainOr(click: string | undefined): string | undefined {
    if (this.swapped !== null) return this.swapped.item;
    return this.selected === null ? click : this.selected.item;
  }

  /** What the off hand holds now. */
  get off(): string | undefined {
    return this.offNow;
  }

  /** The armour worn now, by slot. */
  worn(): Readonly<Partial<Record<WornSlot, string>>> {
    return Object.fromEntries(this.wornNow);
  }

  /** The slot an item is worn in (by the connected definitions), or `undefined`. */
  slotOf(item: string): WornSlot | undefined {
    return wornSlotOf(this.host?.triggers.events, item);
  }

  /** `F`: the main hand's item goes to the off hand and the off hand's to the main hand. */
  swapHands(): void {
    const main = this.main;
    const off = this.offNow;
    this.swapped = { item: off };
    this.offNow = main;
    this.versionNow += 1;
    this.host?.log.info(
      main === undefined && off === undefined
        ? 'Both hands are empty, so there is nothing to swap.'
        : `You swapped hands: ${this.nameOf(main) ?? 'nothing'} in the off hand, ${
            this.nameOf(off) ?? 'nothing'
          } in the main hand.`,
    );
  }

  /** Puts an item into the off hand (or empties it). */
  setOff(item: string | undefined): void {
    if (this.offNow === item) return;
    this.offNow = item;
    this.versionNow += 1;
  }

  /**
   * **Wear**: puts an item into its own armour slot (what was there comes off; the hotbar keeps
   * its own). Returns the slot, or `undefined` for an item that is not worn (said).
   */
  wear(item: string): WornSlot | undefined {
    const slot = wornSlotOf(this.host?.triggers.events, item);
    const name = this.nameOf(item) ?? item;
    if (slot === undefined) {
      this.host?.log.info(`${name} is not armour, so it cannot be worn.`);
      return undefined;
    }
    this.wornNow.set(slot, item);
    this.versionNow += 1;
    this.host?.log.info(`You put on ${name} (${SLOT_WORDS[slot]}).`);
    this.sayProtection();
    return slot;
  }

  /** A click on a worn slot: the armour comes off. */
  takeOff(slot: WornSlot): void {
    const item = this.wornNow.get(slot);
    if (item === undefined) return;
    this.wornNow.delete(slot);
    this.versionNow += 1;
    this.host?.log.info(`You took off ${this.nameOf(item) ?? item}.`);
  }

  /** One tick: `msm:while_held` in the hands, then `msm:while_worn` in the armour slots. */
  tick(input: HeldInput): void {
    this.lastMain = input.main;
    const host = this.host;
    if (host === null) return;
    const events = host.triggers.events;
    const main = this.main;
    const off = input.off ?? this.offNow;
    const hands: [Hand, string | undefined][] = [
      ['main', main],
      ['off', off],
    ];
    for (const [hand, item] of hands) {
      if (item === undefined) continue;
      const owner = events.get('item', item);
      const bound = owner?.triggers.get(WHILE_HELD);
      if (owner === undefined || bound === undefined) continue;
      const wanted = bound.hand ?? 'main';
      if (wanted !== 'either' && wanted !== hand) continue;
      if (!heldDue(input.now, bound.intervalTicks)) continue;
      host.triggers.fireTrigger(
        'item',
        item,
        WHILE_HELD,
        this.context(),
        `You held ${owner.displayName} in your ${handWords(hand)} (every ${secondsWords(
          bound.intervalTicks / 20,
        )})`,
      );
    }
    const worn: Readonly<Partial<Record<WornSlot, string>>> = input.worn ?? this.worn();
    for (const slot of WORN_SLOTS) {
      const item = worn[slot];
      if (item === undefined) continue;
      const owner = events.get('item', item);
      const bound = owner?.triggers.get(WHILE_WORN);
      if (owner === undefined || bound === undefined) continue;
      if (owner.armourSlot === undefined) {
        this.sayOnce(
          `no-armour:${item}`,
          `${owner.displayName}'s "while worn" event: without armour settings the item cannot be worn, so it never fires`,
        );
        continue;
      }
      if (ARMOUR_SLOTS[owner.armourSlot] !== slot) continue;
      if (!heldDue(input.now, bound.intervalTicks)) continue;
      host.triggers.fireTrigger(
        'item',
        item,
        WHILE_WORN,
        this.context(),
        `You wore ${owner.displayName} (every ${secondsWords(bound.intervalTicks / 20)})`,
      );
    }
  }

  /** Forgets the off hand, the armour and a swap ("Clear the area"). */
  clear(): void {
    this.offNow = undefined;
    this.wornNow.clear();
    this.swapped = null;
    this.versionNow += 1;
  }

  /** The trigger engine's hook: a use of armour in the air puts it on. */
  private wearOnUse(item: string): boolean {
    if (wornSlotOf(this.host?.triggers.events, item) === undefined) return false;
    return this.wear(item) !== undefined;
  }

  /** The runtime's `EventContext.forHolder`: the player is self and other, at their feet. */
  private context(): EventContext {
    const feet = this.host?.feet() ?? { x: 0, y: 0, z: 0 };
    return {
      source: 'item',
      base: { x: Math.floor(feet.x), y: Math.floor(feet.y) - 1, z: Math.floor(feet.z) },
      origin: feet,
      player: true,
      other: PLAYER,
    };
  }

  private nameOf(item: string | undefined): string | undefined {
    if (item === undefined) return undefined;
    return this.host?.triggers.events.get('item', item)?.displayName ?? plainName(item);
  }

  private sayProtection(): void {
    this.sayOnce('protection', "armour's protection: the preview player takes no damage");
  }

  private sayOnce(key: string, what: string): void {
    if (this.said.has(key)) return;
    this.said.add(key);
    this.host?.log.onlyInMinecraft(what);
  }
}
