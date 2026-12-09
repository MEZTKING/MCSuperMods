/**
 * What the player holds and wears runs (ADR 0147 D6, A11). B1160's scaffold: the source calls
 * {@link HeldItems.tick} once a tick with the hands and the armour slots; B1166 fills it
 * (`msm:while_held` in either hand and `msm:while_worn` in the item's own slot, on the ticks where
 * `(tick + player id) mod interval` is 0). Until then nothing fires, as today.
 */

/** The armour slots, as the game names them. */
export type WornSlot = 'head' | 'chest' | 'legs' | 'feet';

/** What the player holds and wears in one tick. */
export interface HeldInput {
  /** The current tick. */
  readonly now: number;
  /** The main hand's item id, if any. */
  readonly main: string | undefined;
  /** The off hand's item id, if any. */
  readonly off?: string;
  /** The armour worn, by slot. */
  readonly worn?: Readonly<Partial<Record<WornSlot, string>>>;
}

/** The held and worn items' events. */
export class HeldItems {
  /** One tick (nothing fires in the stub). */
  tick(_input: HeldInput): void {}

  /** Forgets everything ("Clear the area"). */
  clear(): void {}
}
