/**
 * The round trip (ADR 0151 D7; B1246): a pack brought in and exported again, unchanged, gives
 * every file back with the same content, JSON equal once parsed, structure templates equal once
 * read, everything else byte for byte, and any other difference only for a listed reason: files
 * left out (junk, files beside the pack, nested archives, a mod's code), an overlay laid over its
 * base, older folders renamed, `pack.mcmeta`'s formats set to the version's (ADR 0015), names that
 * cannot be written, the pack picture (MSM's Java packs do not carry it yet: a finding for the
 * exporters), and the files MSM adds itself (its export note, a `pack.mcmeta` for a pack that
 * had none). Comments and key order are not kept,
 * which "equal once parsed" allows, and a function's line endings and last empty lines, which
 * "equal once read" allows (its lines are what comes in). Pure: the test exports with the existing exporters and hands
 * the files here.
 *
 * @packageDocumentation
 */

import { type Json, stableStringify } from '@msm/core';
import { readJsonFile } from './lenient-json';
import type { BringInPlan, FileOutcome } from './map';
import { PACK_META_FILE, PACK_PICTURE_FILE } from './places';

/** The two packs an export writes. */
export type RoundTripLayer = 'datapack' | 'resourcepack';

/** The exported packs' files, by path at each pack's root. */
export type ExportedPacks = Readonly<
  Partial<Record<RoundTripLayer, ReadonlyMap<string, Uint8Array>>>
>;

/** Why a file of the pack is not given back as it was. */
export type RoundTripReasonId =
  /** Left out when brought in: junk, beside the pack, nested, a mod's code, too large. */
  | 'left-out'
  /** An overlay for the version laid over its base: its files at their base paths, its entry out of `pack.mcmeta`. */
  | 'laid-over'
  /** An older pack's folders renamed for the version it came in on. */
  | 'renamed'
  /** `pack.mcmeta` names the formats of the version the pack came in on (ADR 0015), not its own range. */
  | 'formats'
  /**
   * The pack's picture: MCSuperMods's Java packs do not carry the pack picture (`assets/<ns>/pack.png`)
   * yet, a gap of the exporters' (B1246's finding).
   */
  | 'pack-picture'
  /** A name that cannot be written on every computer. */
  | 'not-written'
  /** A file MSM writes itself: its export note, a `pack.mcmeta` for a pack that had none. */
  | 'added-by-msm'
  /** None of the above: the round trip is broken. */
  | 'unexpected';

/** One difference, with its reason. */
export interface RoundTripDifference {
  /** The path in the pack (or in the export, for a file MSM added). */
  readonly path: string;
  readonly layer?: RoundTripLayer;
  readonly reason: RoundTripReasonId;
  /** What differs, in words. */
  readonly words: string;
}

/** What {@link compareRoundTrip} found. */
export interface RoundTripResult {
  /** Files given back byte for byte. */
  readonly same: number;
  /** Files given back equal once read (JSON parsed, structure templates read). */
  readonly sameOnceRead: number;
  /** Every difference, each with its reason. */
  readonly differences: readonly RoundTripDifference[];
  /** The differences with no listed reason. */
  readonly unexpected: readonly RoundTripDifference[];
}

/** What {@link compareRoundTrip} is given. */
export interface RoundTripInput {
  /** The plan the pack was brought in with. */
  readonly plan: BringInPlan;
  /** The pack's files, by path at its root. */
  readonly original: ReadonlyMap<string, Uint8Array>;
  readonly exported: ExportedPacks;
  /** Reads a structure template's bytes into comparable data; without it they compare as bytes. */
  readonly readStructure?: (bytes: Uint8Array) => Json | null;
  /** Pack paths the new mod could not write (`newModFiles`' `notWritten`). */
  readonly notWritten?: readonly string[];
}

/** The file MSM adds to every export (`@msm/exporters`' `EXPORT_MANIFEST_FILE`). */
const EXPORT_NOTE = 'msm.export.json';

const LAYERS: readonly RoundTripLayer[] = ['datapack', 'resourcepack'];

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let index = 0; index < a.byteLength; index += 1) if (a[index] !== b[index]) return false;
  return true;
}

function isJsonPath(path: string): boolean {
  return path.endsWith('.json') || path.endsWith('.mcmeta');
}

/** The value of JSON bytes for comparing, or `undefined` when they do not read. */
function jsonOf(bytes: Uint8Array): string | undefined {
  const read = readJsonFile(bytes);
  return read.ok ? stableStringify(read.value) : undefined;
}

/** A function's lines as bring in reads them: a byte order mark, `\r` and the last empty lines not kept. */
function linesOf(bytes: Uint8Array): string {
  const lines = new TextDecoder('utf-8')
    .decode(bytes)
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines.join('\n');
}

function isObject(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `pack.mcmeta` without its formats, and without the overlays `laidOver` among its entries. */
function packSettingsOf(value: Json, laidOver: readonly string[]): Json {
  const copy = structuredClone(value);
  if (!isObject(copy)) return copy;
  if (isObject(copy.pack)) {
    for (const key of ['pack_format', 'min_format', 'max_format', 'supported_formats']) {
      delete copy.pack[key];
    }
  }
  const overlays = copy.overlays;
  if (isObject(overlays) && Array.isArray(overlays.entries)) {
    overlays.entries = overlays.entries.filter(
      (entry) => !(isObject(entry) && laidOver.includes(String(entry.directory))),
    );
  }
  return copy;
}

/**
 * Why a pack's `pack.mcmeta` and its export differ, when only for listed reasons: the overlays
 * laid over taken out of its entries, the formats set to the version's (ADR 0015).
 */
function packSettingsDifference(
  before: Uint8Array,
  after: Uint8Array,
  laidOver: readonly string[],
): Pick<RoundTripDifference, 'reason' | 'words'> | undefined {
  const a = readJsonFile(before);
  const b = readJsonFile(after);
  if (!a.ok || !b.ok) return undefined;
  if (
    stableStringify(packSettingsOf(a.value, laidOver)) !==
    stableStringify(packSettingsOf(b.value, laidOver))
  ) {
    return undefined;
  }
  if (
    stableStringify(packSettingsOf(a.value, [])) !== stableStringify(packSettingsOf(b.value, []))
  ) {
    return { reason: 'laid-over', words: 'The overlays laid over are no longer listed in it.' };
  }
  return { reason: 'formats', words: 'It names the formats of the version it came in on.' };
}

/** Where a file that comes in is written back: its path and the packs it is in. */
function placeOf(outcome: Exclude<FileOutcome, { outcome: 'left-out' }>): {
  readonly path: string;
  readonly layers: readonly RoundTripLayer[];
} {
  if (outcome.outcome === 'kept') return { path: outcome.keptPath, layers: [outcome.layer] };
  const path =
    outcome.outcome === 'asset' && outcome.role === 'pack-picture'
      ? PACK_PICTURE_FILE
      : outcome.packPath;
  if (path.startsWith('assets/')) return { path, layers: ['resourcepack'] };
  if (path.startsWith('data/')) return { path, layers: ['datapack'] };
  return { path, layers: LAYERS };
}

/**
 * Compares a pack with its export after being brought in unchanged (D7's round trip). Each
 * difference has a reason; {@link RoundTripResult.unexpected} holds those without one.
 */
export function compareRoundTrip(input: RoundTripInput): RoundTripResult {
  const { plan, original, exported } = input;
  const differences: RoundTripDifference[] = [];
  const claimed = new Set<string>();
  const notWritten = new Set(input.notWritten ?? []);
  let same = 0;
  let sameOnceRead = 0;
  const differ = (difference: RoundTripDifference): void => {
    differences.push(difference);
  };

  for (const outcome of plan.files) {
    if (outcome.outcome === 'left-out') {
      const id = outcome.reason.id;
      differ({
        path: outcome.path,
        reason:
          id === 'overlay-replaced' ? 'laid-over' : id === 'older-copy' ? 'renamed' : 'left-out',
        words: outcome.reason.words,
      });
      continue;
    }
    if (notWritten.has(outcome.path)) {
      differ({ path: outcome.path, reason: 'not-written', words: 'Its name cannot be written.' });
      continue;
    }
    const bytes = original.get(outcome.path);
    if (bytes === undefined) {
      differ({
        path: outcome.path,
        reason: 'unexpected',
        words: 'The pack has no such file to compare.',
      });
      continue;
    }
    const place = placeOf(outcome);
    if (place.path !== outcome.path) {
      const moved =
        outcome.outcome !== 'kept' && outcome.overlay !== undefined
          ? ('laid-over' as const)
          : outcome.outcome === 'element' && outcome.renamed === true
            ? ('renamed' as const)
            : undefined;
      if (moved !== undefined) {
        differ({
          path: outcome.path,
          reason: moved,
          words: `Given back at ${place.path}.`,
        });
      }
    }
    const layers = place.layers.filter((layer) => exported[layer] !== undefined);
    if (layers.length === 0) {
      differ({
        path: outcome.path,
        reason: 'unexpected',
        words: 'Not in any exported pack.',
      });
      continue;
    }
    for (const layer of layers) {
      claimed.add(`${layer} ${place.path}`);
      const back = exported[layer]?.get(place.path);
      if (back === undefined) {
        const picture = outcome.outcome === 'asset' && outcome.role === 'pack-picture';
        differ({
          path: outcome.path,
          layer,
          reason: picture ? 'pack-picture' : 'unexpected',
          words: picture
            ? 'MCSuperMods’s packs do not carry the pack picture yet.'
            : 'Missing from the export.',
        });
        continue;
      }
      if (sameBytes(bytes, back)) {
        same += 1;
        continue;
      }
      if (isJsonPath(place.path)) {
        const before = jsonOf(bytes);
        if (before !== undefined && before === jsonOf(back)) {
          sameOnceRead += 1;
          continue;
        }
        if (place.path === PACK_META_FILE) {
          const why = packSettingsDifference(bytes, back, plan.overlays.laidOver);
          if (why !== undefined) {
            differ({ path: outcome.path, layer, ...why });
            continue;
          }
        }
      } else if (place.path.endsWith('.mcfunction')) {
        if (linesOf(bytes) === linesOf(back)) {
          sameOnceRead += 1;
          continue;
        }
      } else if (place.path.endsWith('.nbt') && input.readStructure !== undefined) {
        const before = input.readStructure(bytes);
        const after = input.readStructure(back);
        if (
          before !== null &&
          after !== null &&
          stableStringify(before) === stableStringify(after)
        ) {
          sameOnceRead += 1;
          continue;
        }
      }
      differ({ path: outcome.path, layer, reason: 'unexpected', words: 'Its content changed.' });
    }
  }

  const hadPackMeta = original.has(PACK_META_FILE);
  for (const layer of LAYERS) {
    for (const path of exported[layer]?.keys() ?? []) {
      if (claimed.has(`${layer} ${path}`)) continue;
      const added = path === EXPORT_NOTE || (path === PACK_META_FILE && !hadPackMeta);
      differ({
        path,
        layer,
        reason: added ? 'added-by-msm' : 'unexpected',
        words: added ? 'Written by MCSuperMods on every export.' : 'Not in the pack.',
      });
    }
  }
  return {
    same,
    sameOnceRead,
    differences,
    unexpected: differences.filter((difference) => difference.reason === 'unexpected'),
  };
}
