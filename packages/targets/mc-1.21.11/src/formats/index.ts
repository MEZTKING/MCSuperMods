/**
 * The 26.x formats 1.21.11 reads differently (ADR 0158 A5): `convertLowered` turns lowered
 * files of the current formats into 1.21.11's, and `convertRaised` turns 1.21.11's files back
 * into the current formats (the inverse, for moving a mod up). Each file is matched by its
 * folder (paths as 1.21.11 names them, `folders.dataRenamed` already applied) or by its schema;
 * a file no converter knows, and a file already in 1.21.11's shape, comes back unchanged. What
 * cannot come is dropped from the file with a warning, or keeps the whole file out with an
 * error, each in one plain sentence (`README.md` lists every format and its class).
 *
 * @packageDocumentation
 */

import type { Json, LoweredConversion, OutputFile, Problem } from '@msm/plugin-api';
import { advancementDown, advancementUp } from './advancement';
import { mcfunctionDown } from './functions';
import { bare, isObject, Notes, Refused } from './json';
import { itemModifierDown, itemModifierUp, lootTableDown, lootTableUp, poolDown } from './loot';
import {
  componentMapsDown,
  itemDefinitionDown,
  recipeDown,
  testEnvironmentDown,
  textureMetaDown,
  timelineDown,
  trimMaterialDown,
  trimMaterialUp,
  variantDown,
  variantUp,
  wolfSoundDown,
} from './other';
import { conditionDown, predicateFileDown, predicateFileUp } from './predicates';
import {
  biomeDown,
  carverDown,
  densityDown,
  densityUp,
  dimensionDown,
  dimensionTypeDown,
  featureDown,
  featureUp,
  noiseDown,
  noiseSettingsDown,
  noiseUp,
  placedFeatureDown,
  placedFeatureUp,
  processorListDown,
  processorListUp,
  providerDown,
  templatePoolDown,
  templatePoolUp,
  worldPresetDown,
} from './worldgen';

type Down = (value: Json, notes: Notes) => Json;
type Up = (value: Json) => Json;

/** The enchantment effects that place a block chosen by a block state provider. */
const PLACING_EFFECTS = new Set(['replace_block', 'replace_disk']);

/**
 * An enchantment in 1.21.11's form: its effect requirements (loot conditions), and the block
 * state provider of an effect that places blocks (`replace_block`, `replace_disk`).
 */
function enchantmentDown(value: Json, notes: Notes): Json {
  if (Array.isArray(value)) return value.map((item) => enchantmentDown(item, notes));
  if (!isObject(value)) return value;
  const placing = PLACING_EFFECTS.has(bare(value.type));
  const out: Record<string, Json> = {};
  for (const [key, inner] of Object.entries(value)) {
    out[key] =
      key === 'requirements'
        ? conditionDown(inner, notes)
        : placing && key === 'block_state'
          ? providerDown(inner, notes)
          : enchantmentDown(inner, notes);
  }
  return out;
}

/** Each data pack folder's converters, by the folder as 1.21.11 names it. */
const DATA: Readonly<Record<string, readonly [Down, Up?]>> = {
  loot_table: [lootTableDown, lootTableUp],
  predicate: [predicateFileDown, predicateFileUp],
  item_modifier: [itemModifierDown, itemModifierUp],
  advancement: [advancementDown, advancementUp],
  recipe: [recipeDown],
  enchantment: [enchantmentDown],
  'worldgen/configured_feature': [featureDown, featureUp],
  'worldgen/placed_feature': [placedFeatureDown, placedFeatureUp],
  'worldgen/configured_carver': [carverDown],
  'worldgen/density_function': [densityDown, densityUp],
  'worldgen/noise_settings': [noiseSettingsDown],
  'worldgen/noise': [noiseDown, noiseUp],
  'worldgen/biome': [biomeDown],
  'worldgen/world_preset': [worldPresetDown],
  'worldgen/processor_list': [processorListDown, processorListUp],
  'worldgen/template_pool': [templatePoolDown, templatePoolUp],
  dimension_type: [dimensionTypeDown],
  dimension: [dimensionDown],
  wolf_variant: [variantDown, variantUp],
  cat_variant: [variantDown, variantUp],
  pig_variant: [variantDown, variantUp],
  cow_variant: [variantDown, variantUp],
  chicken_variant: [variantDown, variantUp],
  frog_variant: [variantDown, variantUp],
  wolf_sound_variant: [wolfSoundDown],
  trim_material: [trimMaterialDown, trimMaterialUp],
  timeline: [timelineDown],
  test_environment: [testEnvironmentDown],
};

/**
 * A mob's trades and a village job's trade levels left out, as 1.21.11 has no trade sets at all
 * (its trades are code, ADR 0158 A7): `msm:trader` comes off the mob, its own sets with
 * Minecraft's (B1377c took only Minecraft's; the mod's own `trade_set` files are left out by
 * folder too, and the runtime, which never trades there, warned at load for the component, B1383c),
 * and a job's `trade_sets` comes off its definition. Left out with no sentence of their own: the
 * data pack plugin's `datapack.not-in-this-version` already says, once for the mob or the job, that
 * its trades are left out of the mod on this version.
 */
function traderDown(value: Json): Json {
  if (!isObject(value) || !isObject(value.components)) return value;
  if (value.components['msm:trader'] === undefined) return value;
  // A trader with no wares trades nothing: the mob comes without `msm:trader`.
  const { 'msm:trader': _gone, ...rest } = value.components;
  return { ...value, components: rest };
}

/** A village job's definition without its `trade_sets` (see {@link traderDown}). */
function professionDown(value: Json): Json {
  if (!isObject(value) || value.trade_sets === undefined) return value;
  const { trade_sets: _gone, ...rest } = value;
  return rest;
}

/** An `msm` layer loot addition's pools in 1.21.11's form, and every file's item components. */
function msmDown(value: Json, notes: Notes): Json {
  const components = componentMapsDown(traderDown(value), notes);
  if (isObject(components) && Array.isArray(components.pools)) {
    return { ...components, pools: components.pools.map((pool) => poolDown(pool, notes)) };
  }
  return components;
}

const DATA_PATH = /^data\/[^/]+\/(.+)\/[^/]+\.json$/;

/** A village job's definition in the `msm` layer. */
const PROFESSION_PATH = /^msm\/[^/]+\/villager_profession\//;

/** The converters of `file`, if any. */
function convertersOf(file: OutputFile): readonly [Down, Up?] | undefined {
  if (file.layer === 'msm') {
    if (!file.path.endsWith('.json')) return undefined;
    return PROFESSION_PATH.test(file.path) ? [professionDown] : [msmDown];
  }
  if (file.layer === 'resourcepack') {
    if (file.path.endsWith('.png.mcmeta')) return [textureMetaDown];
    if (/^assets\/[^/]+\/items\/.+\.json$/.test(file.path)) return [itemDefinitionDown];
    return undefined;
  }
  const folder = DATA_PATH.exec(file.path)?.[1];
  if (folder === undefined) return undefined;
  // The longest known folder the path starts with (`worldgen/noise_settings` before `worldgen/noise`).
  let best: string | undefined;
  for (const key of Object.keys(DATA)) {
    if (
      (folder === key || folder.startsWith(`${key}/`)) &&
      (best === undefined || key.length > best.length)
    )
      best = key;
  }
  return best === undefined ? undefined : DATA[best];
}

const VERSION = '1.21.11';

/** The sentence of a part left out of a file. */
const droppedSentence = (what: string): string =>
  `${what} is not on this older version of Minecraft (${VERSION}), so it is left out.`;

/** The sentence of a file that cannot come. */
const refusedSentence = (what: string): string =>
  `${what} is not on this older version of Minecraft (${VERSION}), so this part cannot come and is left out of the mod.`;

/** The problem codes of a conversion. */
export const FORMAT_PROBLEM_CODES = {
  dropped: 'older-target.dropped',
  refused: 'older-target.refused',
} as const;

/** Bytes read as JSON, if they are. */
function jsonOf(bytes: Uint8Array): Json | undefined {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Json;
  } catch {
    return undefined;
  }
}

/**
 * Lowered files of the current formats as 1.21.11's game reads them (`Target.convertLowered`):
 * each file of a format 1.21.11 reads differently is converted; a part 1.21.11 lacks is left
 * out with a warning; a file 1.21.11 cannot hold at all is left out with an error. Pure: the
 * files given are never changed, and a file already in 1.21.11's shape comes back equal.
 *
 * @param files - The lowered files, their paths as 1.21.11 names them.
 * @returns The files and the problems, in the order of the files.
 */
export function convertLowered(files: readonly OutputFile[]): LoweredConversion {
  const out: OutputFile[] = [];
  const problems: Problem[] = [];
  for (const file of files) {
    const down = convertersOf(file)?.[0];
    const text = file.language === 'mcfunction' && file.contents instanceof Uint8Array;
    // A project's texture sidecar comes as bytes with a schema (B1377c); a kept file, which has
    // none, and bytes that are not JSON stay as they are.
    const read =
      down !== undefined && file.schema !== undefined && file.contents instanceof Uint8Array
        ? jsonOf(file.contents)
        : undefined;
    if (
      !text &&
      (down === undefined || (file.contents instanceof Uint8Array && read === undefined))
    ) {
      out.push(file);
      continue;
    }
    const notes = new Notes();
    try {
      if (text) {
        // A function's inline data (B1377b, `functions.ts`): converted in its commands' text.
        const source = new TextDecoder().decode(file.contents as Uint8Array);
        const converted = mcfunctionDown(source, notes);
        out.push(
          converted === source ? file : { ...file, contents: new TextEncoder().encode(converted) },
        );
      } else {
        const given = read ?? (file.contents as Json);
        const contents = (down as Down)(given, notes);
        out.push(contents === given ? file : { ...file, contents });
      }
      for (const what of notes.dropped) {
        problems.push({
          severity: 'warning',
          code: FORMAT_PROBLEM_CODES.dropped,
          file: file.path,
          message: droppedSentence(what),
        });
      }
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      problems.push({
        severity: 'error',
        code: FORMAT_PROBLEM_CODES.refused,
        file: file.path,
        message: refusedSentence(error.what),
      });
    }
  }
  return { files: out, problems };
}

/**
 * 1.21.11's files in the current formats, the inverse of {@link convertLowered} for the formats
 * it converts (a dropped part cannot be put back; a file with no up converter comes back as it
 * is). Pure.
 *
 * @param files - Files in 1.21.11's formats, their paths as 1.21.11 names them.
 * @returns The files in the current formats.
 */
export function convertRaised(files: readonly OutputFile[]): OutputFile[] {
  return files.map((file) => {
    const up = convertersOf(file)?.[1];
    if (up === undefined || file.contents instanceof Uint8Array) return file;
    const contents = up(file.contents);
    return contents === file.contents ? file : { ...file, contents };
  });
}
