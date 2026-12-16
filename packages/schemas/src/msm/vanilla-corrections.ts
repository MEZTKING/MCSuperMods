/**
 * Corrections to the vendored vanilla-mcdoc (ADR 0148 D5, ADR 0158 A3). vanilla-mcdoc can lag the
 * game, or edit a format in place without a gate: a field the game's own files carry, and its
 * server requires, may be missing from the vendored export, or a member an older version still
 * has may have been removed, so every vanilla file of that kind fails the schema. Each entry here
 * changes the symbols after parsing, gated by `since` or `until` written as vanilla-mcdoc writes
 * its own, so no version fact is added outside `packages/targets` (the gate is the format's
 * history, not a target). An entry is allowed only with the game's own files as evidence; the test
 * `vanilla-corrections.test.ts` fails once every vendored export has the change itself, so the
 * entry is removed at the next `tools/sync-mcdoc`.
 *
 * Two forms:
 *
 * - **A field** (`VANILLA_FIELD_CORRECTIONS`): one field added to one struct, named by its mcdoc
 *   path, or to a dispatcher member (`member`): the member's own struct, or each struct of a
 *   union member that holds before `until`; where the export has no such member, a struct of
 *   just that field becomes the member, gated by `until`.
 * - **A dispatcher member** (`VANILLA_MEMBER_CORRECTIONS`): one member added to a dispatcher that
 *   lacks it, gated by `until` (a type an older version has that the export dropped in place).
 */
import type { VanillaMcdocSymbols } from '../symbols/parse';
import type { RawAttribute, RawMcdocType, RawPairField, RawStructType } from '../symbols/raw-types';
import { isVersionInRange } from '../version/compare';

/** A dispatcher member, such as `minecraft:recipe_serializer`'s `crafting_special_armordye`. */
export interface VanillaMemberRef {
  /** The dispatcher, such as `minecraft:recipe_serializer`. */
  readonly registry: string;
  /** The member's key, without `minecraft:`. */
  readonly key: string;
}

/** One added field. Exactly one of `struct` and `member` names where it goes. */
export interface VanillaFieldCorrection {
  /** The struct's mcdoc path, such as `::java::data::variants::wolf::WolfSounds`. */
  readonly struct?: string;
  /** Or the dispatcher member whose struct takes the field (ADR 0158 A3). */
  readonly member?: VanillaMemberRef;
  /** The field's key. */
  readonly field: string;
  /** The field's type (raw mcdoc, as the export writes it). */
  readonly type: RawMcdocType;
  /** Whether the field may be left out. */
  readonly optional: boolean;
  /** The first game version with the field, written as vanilla-mcdoc writes `#[since]`. */
  readonly since?: string;
  /** The first game version without it, written as vanilla-mcdoc writes `#[until]`. */
  readonly until?: string;
  /** Inserted before this field when the struct has it; at the end otherwise. */
  readonly before?: string;
  /** Why: the game's own files that fail without it. */
  readonly evidence: string;
}

/** One added dispatcher member, gated by `until` (ADR 0158 A3). */
export interface VanillaMemberCorrection extends VanillaMemberRef {
  /** The member's type (raw mcdoc, as the export writes it), without its gate. */
  readonly type: RawMcdocType;
  /** The first game version without the member, written as vanilla-mcdoc writes `#[until]`. */
  readonly until: string;
  /** Why: the game's own files that fail without it. */
  readonly evidence: string;
}

const SOUND_EVENT_REF: RawMcdocType = Object.freeze({
  kind: 'reference',
  path: '::java::data::util::SoundEventRef',
}) as RawMcdocType;

const BOOK_CATEGORY_REF: RawMcdocType = Object.freeze({
  kind: 'reference',
  path: '::java::data::recipe::CraftingBookCategory',
}) as RawMcdocType;

const NO_CONFIG: RawMcdocType = Object.freeze({ kind: 'struct', fields: [] }) as RawMcdocType;

// Read in every `data/minecraft/wolf_sound_variant/*.json` of both targets' jars and in mcmeta's
// data branches (the release before the gate has no step_sound); see the B1201 DEVLOG entry.
const WOLF_STEP_EVIDENCE =
  "Vanilla's wolf sound variants have it since 26.1; a 26.3 server refuses one without it (ADR 0148 D5)."; // msm-allow-version

// The B1370 spike validated every vanilla file of the 1.21 line's last release at the pin and read
// them again at B1375 (2026-12-16) from the Loom-cached jar: twelve recipe files, one of each type
// below, carry `category`, which the 26.3 export removed in place (ADR 0158 A3). msm-allow-version: the gate's own version
const CATEGORY_EVIDENCE =
  'Each vanilla recipe of these types names its recipe book category until 26.3, where the export dropped it in place (ADR 0158 A3).'; // msm-allow-version

// Seventeen feature types of the 1.21 line's `worldgen/feature` registry that the export's
// `minecraft:feature_config` dispatcher lost when 26.3 reshaped features; sixteen vanilla (msm-allow-version)
// configured features use one, each with `config: {}`, and javap shows every one of the seventeen
// classes is a `Feature<NoneFeatureConfiguration>` (B1375, 2026-12-16; ADR 0158 A3).
const FEATURE_EVIDENCE =
  'A configured feature of this type takes an empty config until 26.3, where the export dropped the type in place (ADR 0158 A3).'; // msm-allow-version

/** The recipe types whose files carry `category` until 26.3 (ADR 0158 A3). */ // msm-allow-version
const CATEGORY_RECIPE_TYPES: readonly string[] = [
  'crafting_decorated_pot',
  'crafting_special_armordye',
  'crafting_special_bannerduplicate',
  'crafting_special_bookcloning',
  'crafting_special_firework_rocket',
  'crafting_special_firework_star',
  'crafting_special_firework_star_fade',
  'crafting_special_mapcloning',
  'crafting_special_mapextending',
  'crafting_special_repairitem',
  'crafting_special_shielddecoration',
  'crafting_special_tippedarrow',
];

/** The feature types that take no config until 26.3 (ADR 0158 A3). */ // msm-allow-version
const NO_CONFIG_FEATURE_TYPES: readonly string[] = [
  'basalt_pillar',
  'blue_ice',
  'bonus_chest',
  'chorus_plant',
  'coral_mushroom',
  'desert_well',
  'end_island',
  'end_platform',
  'freeze_top_layer',
  'glowstone_blob',
  'ice_spike',
  'kelp',
  'monster_room',
  'no_op',
  'vines',
  'void_start_platform',
  'weeping_vines',
];

/** The field corrections, in the order they are applied. */
export const VANILLA_FIELD_CORRECTIONS: readonly VanillaFieldCorrection[] = Object.freeze([
  {
    struct: '::java::data::variants::wolf::WolfSounds',
    field: 'step_sound',
    type: SOUND_EVENT_REF,
    optional: false,
    since: '26.1', // msm-allow-version: vanilla-mcdoc's own gate form (ADR 0148 D5)
    before: 'whine_sound',
    evidence: WOLF_STEP_EVIDENCE,
  },
  {
    struct: '::java::data::variants::wolf::OptionalWolfSounds',
    field: 'step_sound',
    type: SOUND_EVENT_REF,
    optional: true,
    since: '26.1', // msm-allow-version: vanilla-mcdoc's own gate form (ADR 0148 D5)
    before: 'whine_sound',
    evidence: WOLF_STEP_EVIDENCE,
  },
  ...CATEGORY_RECIPE_TYPES.map(
    (key): VanillaFieldCorrection => ({
      member: { registry: 'minecraft:recipe_serializer', key },
      field: 'category',
      type: BOOK_CATEGORY_REF,
      optional: true,
      until: '26.3', // msm-allow-version: vanilla-mcdoc's own gate form (ADR 0158 A3)
      evidence: CATEGORY_EVIDENCE,
    }),
  ),
]);

/** The dispatcher member corrections, in the order they are applied (ADR 0158 A3). */
export const VANILLA_MEMBER_CORRECTIONS: readonly VanillaMemberCorrection[] = Object.freeze(
  NO_CONFIG_FEATURE_TYPES.map(
    (key): VanillaMemberCorrection => ({
      registry: 'minecraft:feature_config',
      key,
      type: NO_CONFIG,
      until: '26.3', // msm-allow-version: vanilla-mcdoc's own gate form (ADR 0158 A3)
      evidence: FEATURE_EVIDENCE,
    }),
  ),
);

/** Whether `struct` already has a pair field `key` (whatever its gates). */
export function structHasField(struct: RawStructType, key: string): boolean {
  return struct.fields.some((field) => field.kind === 'pair' && field.key === key);
}

const stringAttribute = (name: string, value: string): RawAttribute => ({
  name,
  value: { kind: 'literal', value: { kind: 'string', value } },
});

const attributeValue = (attributes: readonly RawAttribute[] | undefined, name: string) => {
  const value = attributes?.find((attribute) => attribute.name === name)?.value;
  return value?.kind === 'literal' && typeof value.value.value === 'string'
    ? value.value.value
    : undefined;
};

/** The gates of a correction as mcdoc attributes, `since` first. */
const gates = (since: string | undefined, until: string | undefined): RawAttribute[] => [
  ...(since === undefined ? [] : [stringAttribute('since', since)]),
  ...(until === undefined ? [] : [stringAttribute('until', until)]),
];

/** `struct` with the correction's field inserted, or `struct` itself when it has the field. */
function withField(struct: RawStructType, correction: VanillaFieldCorrection): RawStructType {
  if (structHasField(struct, correction.field)) return struct;
  const field: RawPairField = {
    attributes: gates(correction.since, correction.until),
    key: correction.field,
    kind: 'pair',
    type: correction.type,
    ...(correction.optional ? { optional: true } : {}),
  };
  const fields = [...struct.fields];
  const at =
    correction.before === undefined
      ? -1
      : fields.findIndex((entry) => entry.kind === 'pair' && entry.key === correction.before);
  if (at < 0) fields.push(field);
  else fields.splice(at, 0, field);
  return { ...struct, fields };
}

/**
 * Whether a member type with these gates holds at some version before `until` (always, when the
 * correction has no `until`).
 */
const holdsBefore = (attributes: readonly RawAttribute[] | undefined, until?: string): boolean => {
  if (until === undefined) return true;
  const since = attributeValue(attributes, 'since');
  return since === undefined || !isVersionInRange(since, until);
};

/**
 * The structs of a dispatcher member that a field correction changes: the member itself when it is
 * a struct, or each inline struct of a union member that holds before `until`.
 */
export function memberStructs(member: RawMcdocType, until?: string): RawStructType[] {
  if (member.kind === 'struct') return [member];
  if (member.kind !== 'union') return [];
  return member.members.flatMap((one) =>
    one.kind === 'struct' && holdsBefore(one.attributes, until) ? [one] : [],
  );
}

/** A field correction applied to a dispatcher member; `undefined` when nothing changes. */
function correctMember(
  member: RawMcdocType | undefined,
  correction: VanillaFieldCorrection,
): RawMcdocType | undefined {
  if (member === undefined) {
    // No such member: a struct of just the field, as the older version has it.
    const struct = withField({ kind: 'struct', fields: [] }, correction);
    return { ...struct, attributes: gates(undefined, correction.until) };
  }
  if (member.kind === 'struct') {
    const changed = withField(member, correction);
    return changed === member ? undefined : changed;
  }
  if (member.kind !== 'union') return undefined;
  let changed = false;
  const members = member.members.map((one) => {
    if (one.kind !== 'struct' || !holdsBefore(one.attributes, correction.until)) return one;
    const next = withField(one, correction);
    if (next !== one) changed = true;
    return next;
  });
  return changed ? { ...member, members } : undefined;
}

/**
 * `symbols` with every correction applied. A field correction whose struct is missing or not a
 * struct, or which already has the field, is skipped, as is a member correction whose dispatcher
 * is missing or already has the member (the test reports these as stale). Nothing in `symbols` is
 * changed; a corrected struct or dispatcher is a new object.
 */
export function applyVanillaCorrections(
  symbols: VanillaMcdocSymbols,
  corrections: readonly VanillaFieldCorrection[] = VANILLA_FIELD_CORRECTIONS,
  memberCorrections: readonly VanillaMemberCorrection[] = VANILLA_MEMBER_CORRECTIONS,
): VanillaMcdocSymbols {
  let mcdoc: Record<string, RawMcdocType> | undefined;
  let dispatchers: Record<string, Record<string, RawMcdocType>> | undefined;
  const members = (registry: string): Record<string, RawMcdocType> | undefined =>
    (dispatchers ?? symbols.dispatchers)[registry];
  const copied = new Set<string>();
  const setMember = (registry: string, key: string, type: RawMcdocType): void => {
    dispatchers ??= { ...symbols.dispatchers };
    if (!copied.has(registry)) {
      dispatchers[registry] = { ...dispatchers[registry] };
      copied.add(registry);
    }
    (dispatchers[registry] as Record<string, RawMcdocType>)[key] = type;
  };
  for (const correction of corrections) {
    if (correction.member !== undefined) {
      const { registry, key } = correction.member;
      const known = members(registry);
      if (known === undefined) continue;
      const next = correctMember(Object.hasOwn(known, key) ? known[key] : undefined, correction);
      if (next !== undefined) setMember(registry, key, next);
      continue;
    }
    if (correction.struct === undefined) continue;
    const current = (mcdoc ?? symbols.mcdoc)[correction.struct];
    if (current === undefined || current.kind !== 'struct') continue;
    const next = withField(current, correction);
    if (next === current) continue;
    mcdoc ??= { ...symbols.mcdoc };
    mcdoc[correction.struct] = next;
  }
  for (const correction of memberCorrections) {
    const known = members(correction.registry);
    if (known === undefined || Object.hasOwn(known, correction.key)) continue;
    setMember(correction.registry, correction.key, {
      ...correction.type,
      attributes: [...(correction.type.attributes ?? []), ...gates(undefined, correction.until)],
    } as RawMcdocType);
  }
  if (mcdoc === undefined && dispatchers === undefined) return symbols;
  return {
    ...symbols,
    mcdoc: mcdoc ?? symbols.mcdoc,
    dispatchers: dispatchers ?? symbols.dispatchers,
  };
}
