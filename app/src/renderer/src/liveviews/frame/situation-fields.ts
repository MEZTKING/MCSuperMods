/**
 * The situation's fields as the picker edits them, their empty value and the check of stored
 * fields (ADR 0120 D4; B608). A leaf without `@msm/sim`, so the view preferences
 * (`view-prefs.ts`), which the first paint loads, do not pull the simulation into the first
 * paint (B867b); `situations.ts` re-exports all three.
 */

/** The situation's fields as the picker edits them (text as typed, plus a few switches). */
export interface SituationFields {
  /** A `context_key_set` id (`minecraft:block`, `minecraft:entity`, ...). */
  readonly context: string;
  /** The tool's item id (blocks broken, fishing). */
  readonly tool: string;
  /** The tool's enchantments: `minecraft:fortune 3, minecraft:unbreaking 1`. */
  readonly toolEnchantments: string;
  /** The block's id; empty means the thing the view shows (a block's own table). */
  readonly block: string;
  /** The block's state: `age=7, facing=north`. */
  readonly blockState: string;
  /** The entity's type; empty means the thing the view shows (a mob's own table). */
  readonly entity: string;
  /** The entity's flags, as `entity_properties` names them: `is_on_fire, is_baby`. */
  readonly entityFlags: string;
  /** The killer's type; empty for no killer. */
  readonly killer: string;
  /** Whether the killer is a player. */
  readonly killerIsPlayer: boolean;
  /** The killer's weapon's item id. */
  readonly weapon: string;
  /** The weapon's enchantments, as {@link toolEnchantments}. */
  readonly weaponEnchantments: string;
  /** The damage type id. */
  readonly damage: string;
  /** The weather: `''` (not said), `clear`, `rain` or `thunder`. */
  readonly weather: string;
  /** The clock a `time_check` reads (a `world_clock` id). */
  readonly clock: string;
  /** The time in ticks, as typed. */
  readonly ticks: string;
  readonly dimension: string;
  readonly biome: string;
  /** `x y z`, as typed. */
  readonly position: string;
  /** Luck, as typed. */
  readonly luck: string;
  /** Whether an explosion caused it. */
  readonly explosion: boolean;
  /** The explosion's power, as typed. */
  readonly explosionPower: string;
  /** Whether the explosion thins out the drops (a block's or a creeper's blast does). */
  readonly explosionDecays: boolean;
}

/** Every field empty or off: nothing in the situation but its context. */
export const EMPTY_FIELDS: SituationFields = Object.freeze({
  context: '',
  tool: '',
  toolEnchantments: '',
  block: '',
  blockState: '',
  entity: '',
  entityFlags: '',
  killer: '',
  killerIsPlayer: false,
  weapon: '',
  weaponEnchantments: '',
  damage: '',
  weather: '',
  clock: '',
  ticks: '',
  dimension: '',
  biome: '',
  position: '',
  luck: '',
  explosion: false,
  explosionPower: '',
  explosionDecays: false,
});

/** Stored fields, checked: every field of the right type, anything else the empty value. */
export function readFields(value: unknown): SituationFields | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const out: Record<string, string | boolean> = {};
  for (const [key, empty] of Object.entries(EMPTY_FIELDS)) {
    out[key] = typeof v[key] === typeof empty ? (v[key] as string | boolean) : empty;
  }
  return out as unknown as SituationFields;
}
