/**
 * Field corrections to the vendored vanilla-mcdoc (ADR 0148 D5). vanilla-mcdoc can lag the game:
 * a field the game's own files carry, and its server requires, may be missing from the vendored
 * export, so every vanilla file of that kind fails the schema. Each entry here adds one field to
 * one struct after parsing, gated by `since` written as vanilla-mcdoc writes its own, so no
 * version fact is added outside `packages/targets` (the gate is the struct's history, not a
 * target). An entry is allowed only with the game's own files as evidence; the test
 * `vanilla-corrections.test.ts` fails once a vendored export has the field itself, so the entry
 * is removed at the next `tools/sync-mcdoc`.
 */
import type { VanillaMcdocSymbols } from '../symbols/parse';
import type { RawMcdocType, RawPairField, RawStructType } from '../symbols/raw-types';

/** One added field. */
export interface VanillaFieldCorrection {
  /** The struct's mcdoc path, such as `::java::data::variants::wolf::WolfSounds`. */
  readonly struct: string;
  /** The field's key. */
  readonly field: string;
  /** The field's type (raw mcdoc, as the export writes it). */
  readonly type: RawMcdocType;
  /** Whether the field may be left out. */
  readonly optional: boolean;
  /** The first game version with the field, written as vanilla-mcdoc writes `#[since]`. */
  readonly since: string;
  /** Inserted before this field when the struct has it; at the end otherwise. */
  readonly before?: string;
  /** Why: the game's own files that fail without it. */
  readonly evidence: string;
}

const SOUND_EVENT_REF: RawMcdocType = Object.freeze({
  kind: 'reference',
  path: '::java::data::util::SoundEventRef',
}) as RawMcdocType;

// Read in every `data/minecraft/wolf_sound_variant/*.json` of both targets' jars and in mcmeta's
// data branches (the release before the gate has no step_sound); see the B1201 DEVLOG entry.
const WOLF_STEP_EVIDENCE =
  "Vanilla's wolf sound variants have it since 26.1; a 26.3 server refuses one without it (ADR 0148 D5)."; // msm-allow-version

/** The corrections, in the order they are applied. */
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
]);

/** Whether `struct` already has a pair field `key` (whatever its gates). */
export function structHasField(struct: RawStructType, key: string): boolean {
  return struct.fields.some((field) => field.kind === 'pair' && field.key === key);
}

/**
 * `symbols` with every correction applied. A correction whose struct is missing or not a struct,
 * or which already has the field, is skipped (the test reports the latter as stale). Nothing in
 * `symbols` is changed; a corrected struct is a new object.
 */
export function applyVanillaCorrections(
  symbols: VanillaMcdocSymbols,
  corrections: readonly VanillaFieldCorrection[] = VANILLA_FIELD_CORRECTIONS,
): VanillaMcdocSymbols {
  let mcdoc: Record<string, RawMcdocType> | undefined;
  for (const correction of corrections) {
    const current = (mcdoc ?? symbols.mcdoc)[correction.struct];
    if (current === undefined || current.kind !== 'struct') continue;
    if (structHasField(current, correction.field)) continue;
    const field: RawPairField = {
      attributes: [
        {
          name: 'since',
          value: { kind: 'literal', value: { kind: 'string', value: correction.since } },
        },
      ],
      key: correction.field,
      kind: 'pair',
      type: correction.type,
      ...(correction.optional ? { optional: true } : {}),
    };
    const fields = [...current.fields];
    const at =
      correction.before === undefined
        ? -1
        : fields.findIndex((entry) => entry.kind === 'pair' && entry.key === correction.before);
    if (at < 0) fields.push(field);
    else fields.splice(at, 0, field);
    mcdoc ??= { ...symbols.mcdoc };
    mcdoc[correction.struct] = { ...current, fields };
  }
  return mcdoc === undefined ? symbols : { ...symbols, mcdoc };
}
