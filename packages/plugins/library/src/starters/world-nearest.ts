/**
 * World Types the Make a world flows did not write, opened at the nearest preset (ADR 0139 D22;
 * B1038, reserve B935). The exact recogniser (`world-recognise.ts`) opens a world only when a
 * flow writes its files byte for byte; a hand-made World Type, a flow's files edited since, or
 * one brought in from a data pack opens instead at the nearest of the World designer's presets,
 * after a card that shows what changes.
 *
 * This module is step 1 of D22 and the pure parts of step 2, all deterministic and without the
 * engine:
 *
 * - {@link readWorldType}: what can be read of a World Type (its land by its noise settings, the
 *   sea level, the height of its own dimension type, its biome source), or why it is not offered
 *   (a flat or debug generator, a Nether or End that is not vanilla's by id, a dimension of its
 *   own beside the three).
 * - {@link nearestCandidates}: Blank, the five Make a world presets and Like Minecraft, each with
 *   what step 1 read laid over it (designs that come out the same are given once).
 * - {@link mapAgreement}: the share of a coarse map two worlds have alike (the same biome and a
 *   surface within {@link NEAR_HEIGHT} blocks), which the app measures on the engine at three
 *   seeds; {@link nearestBySettings} picks a candidate from step 1 alone, for when the old world
 *   cannot be drawn (no Minecraft folder).
 * - {@link nearestChanges}: what changes, in plain words, for the card.
 * - {@link oldWorldFiles}: the project's world generation elements as the engine's file map.
 *
 * The library cannot import the worldgen plugin, so the candidates are design data only; the app
 * lowers them with the kind's registered `lower()` in its worker, as it does for the recogniser.
 */
import type { Json, JsonObject, TargetFacts } from '@msm/plugin-api';
import { nameForms } from '../content/parameters';
import { WORLD_DESIGN_PRESETS, worldDesignFromPreset } from './custom-world';

/** One element of a project as the reading takes it (a project element or a bundle entry). */
export interface NearestElement {
  readonly id: string;
  readonly kind: string;
  readonly data: Json;
}

/** What the land of a World Type is, as far as its files say. */
export type NearestLand =
  /** Noise settings of the project's own: MCSuperMods land. */
  | { readonly kind: 'msm' }
  /** Vanilla's overworld settings or one of its forms, with a biome source of its own. */
  | { readonly kind: 'minecraft'; readonly family: 'normal' | 'large_biomes' | 'amplified' }
  /** Vanilla's overworld settings with vanilla's overworld biomes: Like Minecraft. */
  | { readonly kind: 'like_minecraft'; readonly family: 'normal' | 'large_biomes' | 'amplified' }
  /** Another of vanilla's noise settings (caves, floating islands, ...), by id. */
  | { readonly kind: 'vanilla'; readonly settings: string };

/** What the biome source of a World Type's overworld is. */
export type NearestBiomes =
  | { readonly kind: 'fixed'; readonly biome: string }
  /** `multi_noise` points: the biomes they name, in order, each once. */
  | { readonly kind: 'points'; readonly biomes: readonly string[] }
  /** A `multi_noise` preset by id (vanilla's overworld is Like Minecraft's). */
  | { readonly kind: 'preset'; readonly preset: string }
  /** Any other source (checkerboard, the End's, ...), by type. */
  | { readonly kind: 'other'; readonly type: string };

/** What step 1 of D22 read of a World Type. */
export interface NearestReading {
  /** The World Type's id, also the design's. */
  readonly presetId: string;
  /** Its name: the language file's, or one made from its id. */
  readonly worldName: string;
  /** True when the name came from the language file. */
  readonly named: boolean;
  /** True when `#minecraft:normal` lists it (under More > World Type). */
  readonly listed: boolean;
  readonly land: NearestLand;
  /** The overworld's noise settings id. */
  readonly settings: string;
  /** The sea level of the project's own noise settings, or `null` (vanilla's, or none). */
  readonly seaLevel: number | null;
  /** The height of the overworld's own dimension type, or `null` (the overworld's). */
  readonly height: { readonly min_y: number; readonly height: number } | null;
  readonly biomes: NearestBiomes;
  /** True when the land's fluid is air (`default_fluid`): an empty sky has no sea. */
  readonly empty: boolean;
  /** True when the overworld's own dimension type has a ceiling (as Caves only's). */
  readonly roof: boolean;
  /** True when the World Type has no Nether or End of its own and names none: they are added. */
  readonly addsNetherOrEnd: boolean;
}

/** Why a World Type is not offered (D22, limit L14), with the banner's sentence. */
export interface NearestRefusal {
  readonly presetId: string;
  readonly code: 'flat' | 'debug' | 'nether' | 'end' | 'dimension' | 'unreadable';
  readonly reason: string;
}

/** An element a design would replace, by kind and id. */
export interface NearestElementRef {
  readonly kind: string;
  readonly id: string;
}

/** What {@link readWorldType} found. */
export type NearestRead =
  | {
      readonly ok: true;
      readonly reading: NearestReading;
      /** The World Type, its own folder, its own noise settings and dimension type. */
      readonly replaces: readonly NearestElementRef[];
      /** The shared entries the design writes again (as the recogniser's `shared`). */
      readonly shared: {
        readonly tag: { readonly kind: string; readonly id: string; readonly value: string };
        readonly lang: { readonly kind: string; readonly id: string; readonly key: string };
      };
    }
  | { readonly ok: false; readonly refusal: NearestRefusal };

/** One preset with what step 1 read laid over it. */
export interface NearestCandidate {
  /** The preset's value (`blank`, `islands`, ..., `like-minecraft`). */
  readonly preset: string;
  /** Its name in a sentence ("Blank", "Islands", ...). */
  readonly title: string;
  /** The design's data, `display_name` included. */
  readonly design: JsonObject;
}

/** A coarse map: one biome id and one surface height a cell, in the same order for both maps. */
export interface CoarseMap {
  readonly biomes: readonly string[];
  readonly heights: ArrayLike<number>;
}

/** A surface within this many blocks counts as the same (D22). */
export const NEAR_HEIGHT = 4;

/** Below this share of the map kept, the card says first that it will look quite different. */
export const QUITE_DIFFERENT = 0.5;

const WORLD_PRESET_KIND = 'minecraft:worldgen/world_preset';
const NOISE_SETTINGS_KIND = 'minecraft:worldgen/noise_settings';
const DIMENSION_TYPE_KIND = 'minecraft:dimension_type';
const DIMENSION_KIND = 'minecraft:dimension';
const TAG_KIND = 'minecraft:tag/worldgen/world_preset';
const LANG_KIND = 'minecraft:lang';
const NORMAL_TAG = 'minecraft:normal';
const OVERWORLD = 'minecraft:overworld';
const NETHER = 'minecraft:the_nether';
const END = 'minecraft:the_end';
/** The worldgen kinds of a World Type's own folder (`<id>/…`) a design writes again. */
const OWN_FOLDER_KINDS: ReadonlySet<string> = new Set([
  NOISE_SETTINGS_KIND,
  'minecraft:worldgen/noise',
  'minecraft:worldgen/density_function',
]);

/** Vanilla's Nether and End stems by id, as a design writes them (`design/context.ts`). */
const VANILLA_STEMS: Readonly<Record<string, string>> = {
  [NETHER]: canonical({
    type: NETHER,
    generator: {
      type: 'minecraft:noise',
      settings: 'minecraft:nether',
      biome_source: { type: 'minecraft:multi_noise', preset: 'minecraft:nether' },
    },
  }),
  [END]: canonical({
    type: END,
    generator: {
      type: 'minecraft:noise',
      settings: 'minecraft:end',
      biome_source: { type: END },
    },
  }),
};

// ---------------------------------------------------------------------------------------------
// Reading JSON
// ---------------------------------------------------------------------------------------------

type Obj = { readonly [key: string]: Json };

const objectOf = (value: Json | undefined): Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Obj) : {};
const arrayOf = (value: Json | undefined): readonly Json[] => (Array.isArray(value) ? value : []);
const textOf = (value: Json | undefined): string => (typeof value === 'string' ? value : '');
const numberOf = (value: Json | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** An id with `minecraft:` when it has no namespace. */
const full = (id: string): string => (id === '' || id.includes(':') ? id : `minecraft:${id}`);

/** `value` as JSON text with sorted keys. */
function canonical(value: Json | undefined): string {
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Obj)[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** A stem with its ids written in full, for comparing with vanilla's. */
function fullStem(stem: Obj): Json {
  const generator = objectOf(stem.generator);
  const source = objectOf(generator.biome_source);
  return {
    ...stem,
    type: full(textOf(stem.type)),
    generator: {
      ...generator,
      type: full(textOf(generator.type)),
      ...(typeof generator.settings === 'string' ? { settings: full(generator.settings) } : {}),
      ...(generator.biome_source === undefined
        ? {}
        : {
            biome_source: {
              ...source,
              type: full(textOf(source.type)),
              ...(typeof source.preset === 'string' ? { preset: full(source.preset) } : {}),
            },
          }),
    },
  };
}

const keyOf = (kind: string, id: string): string => `${kind} ${id}`;

function indexOf(elements: readonly NearestElement[]): ReadonlyMap<string, NearestElement> {
  const out = new Map<string, NearestElement>();
  for (const entry of elements) out.set(keyOf(entry.kind, entry.id), entry);
  return out;
}

const LANG_KEY = (namespace: string, path: string): string =>
  `generator.${namespace}.${path.replaceAll('/', '.')}`;

/** A name made from a World Type's id ("my_world" to "My World"). */
function nameFromPath(path: string): string {
  const last = path.slice(path.lastIndexOf('/') + 1);
  const words = last.split(/[_\-.]+/).filter((word) => word !== '');
  if (words.length === 0) return 'My World';
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

// ---------------------------------------------------------------------------------------------
// Step 1: read what can be read
// ---------------------------------------------------------------------------------------------

/** The families of Minecraft's land and their noise settings ids (the target's facts). */
function familiesOf(target: TargetFacts): Map<string, 'normal' | 'large_biomes' | 'amplified'> {
  const out = new Map<string, 'normal' | 'large_biomes' | 'amplified'>();
  const land = target.worldgen.designer?.minecraftLand;
  if (land === undefined) return out;
  for (const family of Object.keys(land.families) as ('normal' | 'large_biomes' | 'amplified')[]) {
    out.set(family === 'normal' ? land.noiseSettings : `minecraft:${family}`, family);
  }
  return out;
}

function refuse(presetId: string, code: NearestRefusal['code'], reason: string): NearestRead {
  return { ok: false, refusal: { presetId, code, reason } };
}

/** Whether another World Type or a dimension of the project names `id` as its dimension type. */
function typeUsedElsewhere(
  elements: readonly NearestElement[],
  presetId: string,
  typeId: string,
): boolean {
  for (const entry of elements) {
    if (entry.kind === WORLD_PRESET_KIND && entry.id !== presetId) {
      for (const stem of Object.values(objectOf(objectOf(entry.data).dimensions))) {
        if (full(textOf(objectOf(stem).type)) === typeId) return true;
      }
    }
    if (entry.kind === DIMENSION_KIND && full(textOf(objectOf(entry.data).type)) === typeId) {
      return true;
    }
  }
  return false;
}

/** Whether another World Type or a dimension of the project names `id` as its noise settings. */
function settingsUsedElsewhere(
  elements: readonly NearestElement[],
  presetId: string,
  settingsId: string,
): boolean {
  for (const entry of elements) {
    const stems =
      entry.kind === WORLD_PRESET_KIND && entry.id !== presetId
        ? Object.values(objectOf(objectOf(entry.data).dimensions))
        : entry.kind === DIMENSION_KIND
          ? [entry.data]
          : [];
    for (const stem of stems) {
      if (full(textOf(objectOf(objectOf(stem).generator).settings)) === settingsId) return true;
    }
  }
  return false;
}

/**
 * Step 1 of D22: what can be read of the World Type `presetId` of `elements`, with the elements a
 * design would replace; or why it is not offered (a flat or debug overworld, a Nether or End that
 * is not vanilla's by id, a dimension of its own beside the three).
 *
 * @param elements - The project's elements (every namespace; the worldgen kinds, the World Type
 *   list and the language files are enough).
 * @param presetId - The World Type (`minecraft:worldgen/world_preset`).
 * @param target - The project's target (its designer facts name Minecraft's land).
 */
export function readWorldType(
  elements: readonly NearestElement[],
  presetId: string,
  target: TargetFacts,
): NearestRead {
  const index = indexOf(elements);
  const preset = index.get(keyOf(WORLD_PRESET_KIND, presetId));
  const colon = presetId.indexOf(':');
  if (preset === undefined || colon <= 0) {
    return refuse(presetId, 'unreadable', `${presetId} is not a World Type of this project.`);
  }
  const namespace = presetId.slice(0, colon);
  const path = presetId.slice(colon + 1);
  const lang = objectOf(index.get(keyOf(LANG_KIND, `${namespace}:en_us`))?.data);
  const langName = lang[LANG_KEY(namespace, path)];
  const named = typeof langName === 'string' && langName.trim() !== '';
  const worldName = named ? nameForms(langName as string).display : nameFromPath(path);

  const dimensions = objectOf(objectOf(preset.data).dimensions);
  const own = Object.keys(dimensions)
    .map(full)
    .filter((key) => key !== OVERWORLD && key !== NETHER && key !== END);
  if (own.length > 0) {
    return refuse(
      presetId,
      'dimension',
      `${worldName} has a dimension of its own (${own.join(', ')}), which a world design cannot hold, so it stays with its files.`,
    );
  }
  for (const [key, label, code] of [
    [NETHER, 'Nether', 'nether'],
    [END, 'End', 'end'],
  ] as const) {
    const stem = Object.entries(dimensions).find(([name]) => full(name) === key)?.[1];
    if (stem === undefined) continue;
    if (canonical(fullStem(objectOf(stem))) !== VANILLA_STEMS[key]) {
      return refuse(
        presetId,
        code,
        `${worldName} has a ${label} of its own, which a world design cannot hold yet, so it stays with its files.`,
      );
    }
  }
  const has = (key: string) => Object.keys(dimensions).some((name) => full(name) === key);
  const addsNetherOrEnd = !has(NETHER) || !has(END);

  const overworld = objectOf(
    Object.entries(dimensions).find(([name]) => full(name) === OVERWORLD)?.[1],
  );
  const generator = objectOf(overworld.generator);
  const generatorType = full(textOf(generator.type));
  if (generatorType === 'minecraft:flat') {
    return refuse(
      presetId,
      'flat',
      `${worldName} is a flat world. The World designer makes land from noise, not flat layers, so it stays with its files.`,
    );
  }
  if (generatorType === 'minecraft:debug') {
    return refuse(
      presetId,
      'debug',
      `${worldName} is a debug world. The World designer cannot make one, so it stays with its files.`,
    );
  }
  if (generatorType !== 'minecraft:noise') {
    return refuse(
      presetId,
      'unreadable',
      `${worldName}'s overworld is not made from noise, so the World designer cannot open it.`,
    );
  }

  const settingsId = full(textOf(generator.settings));
  const families = familiesOf(target);
  const family = families.get(settingsId);
  const source = objectOf(generator.biome_source);
  const sourceType = full(textOf(source.type));
  let biomes: NearestBiomes;
  if (sourceType === 'minecraft:fixed') {
    biomes = { kind: 'fixed', biome: full(textOf(source.biome)) };
  } else if (sourceType === 'minecraft:multi_noise' && typeof source.preset === 'string') {
    biomes = { kind: 'preset', preset: full(source.preset) };
  } else if (sourceType === 'minecraft:multi_noise') {
    const ids = arrayOf(source.biomes)
      .map((entry) => full(textOf(objectOf(entry).biome)))
      .filter((id) => id !== '');
    biomes = { kind: 'points', biomes: [...new Set(ids)] };
  } else {
    biomes = { kind: 'other', type: sourceType };
  }
  const likePreset = target.worldgen.designer?.minecraftLand.biomeParameterList ?? OVERWORLD;
  let land: NearestLand;
  if (family !== undefined) {
    land =
      biomes.kind === 'preset' && biomes.preset === likePreset
        ? { kind: 'like_minecraft', family }
        : { kind: 'minecraft', family };
  } else if (
    settingsId.startsWith('minecraft:') &&
    !index.has(keyOf(NOISE_SETTINGS_KIND, settingsId))
  ) {
    land = { kind: 'vanilla', settings: settingsId };
  } else {
    land = { kind: 'msm' };
  }

  const settingsElement = index.get(keyOf(NOISE_SETTINGS_KIND, settingsId));
  const settings = objectOf(settingsElement?.data);
  const seaLevel = settingsElement === undefined ? null : numberOf(settings.sea_level);
  // A block is an id (26.x) or a block state with `Name`.
  const blockOf = (value: Json | undefined) =>
    full(typeof value === 'string' ? value : textOf(objectOf(value).Name));
  const empty =
    settingsElement !== undefined && blockOf(settings.default_fluid) === 'minecraft:air';

  const typeId = full(textOf(overworld.type));
  const typeElement = index.get(keyOf(DIMENSION_TYPE_KIND, typeId));
  let height: NearestReading['height'] = null;
  let roof = false;
  if (typeElement !== undefined) {
    const type = objectOf(typeElement.data);
    roof = type.has_ceiling === true;
    const minY = numberOf(type.min_y);
    const tall = numberOf(type.height);
    if (minY !== null && tall !== null && !(minY === -64 && tall === 384)) {
      height = { min_y: minY, height: tall };
    }
  }

  const replaces: NearestElementRef[] = [{ kind: WORLD_PRESET_KIND, id: presetId }];
  const seen = new Set([keyOf(WORLD_PRESET_KIND, presetId)]);
  const add = (kind: string, id: string) => {
    const key = keyOf(kind, id);
    if (seen.has(key)) return;
    seen.add(key);
    replaces.push({ kind, id });
  };
  for (const entry of elements) {
    if (OWN_FOLDER_KINDS.has(entry.kind) && entry.id.startsWith(`${presetId}/`)) {
      add(entry.kind, entry.id);
    }
  }
  if (settingsElement !== undefined && !settingsUsedElsewhere(elements, presetId, settingsId)) {
    add(NOISE_SETTINGS_KIND, settingsId);
  }
  if (typeElement !== undefined && !typeUsedElsewhere(elements, presetId, typeId)) {
    add(DIMENSION_TYPE_KIND, typeId);
  }

  const tag = objectOf(index.get(keyOf(TAG_KIND, NORMAL_TAG))?.data);
  const listed = arrayOf(tag.values).some(
    (value) => value === presetId || textOf(objectOf(value).id) === presetId,
  );

  return {
    ok: true,
    reading: {
      presetId,
      worldName,
      named,
      listed,
      land,
      settings: settingsId,
      seaLevel,
      height,
      biomes,
      empty,
      roof,
      addsNetherOrEnd,
    },
    replaces,
    shared: {
      tag: { kind: TAG_KIND, id: NORMAL_TAG, value: presetId },
      lang: { kind: LANG_KIND, id: `${namespace}:en_us`, key: LANG_KEY(namespace, path) },
    },
  };
}

// ---------------------------------------------------------------------------------------------
// The candidates: each preset with what step 1 read laid over it
// ---------------------------------------------------------------------------------------------

/** The presets of the strip (Blank, the five Make a world presets, Like Minecraft), in order. */
export const NEAREST_PRESETS: readonly string[] = WORLD_DESIGN_PRESETS.map((entry) => entry.value);

type MutableObj = { [key: string]: Json };

const clone = (value: Json): MutableObj => structuredClone(objectOf(value)) as MutableObj;

/** The biome kinds a design's mix lists (sea, beach and river biomes come from the land). */
const MIX_KINDS: ReadonlySet<string> = new Set(['land', 'mountain', 'cave']);

/**
 * The biome list a candidate takes from the reading: one biome, or the points' biomes with
 * `shares` (each biome's share of the old world's coarse map; equal without it), only the
 * overworld biomes the target's designer offers. `null` when nothing usable was read.
 */
function biomeListOf(
  reading: NearestReading,
  target: TargetFacts,
  shares: Readonly<Record<string, number>> | null,
): { layout: 'fixed' | 'mix'; list: { biome: string; share: number }[] } | null {
  const offered = new Map(
    (target.worldgen.designer?.biomes ?? []).map((entry) => [entry.id, entry]),
  );
  if (reading.biomes.kind === 'fixed') {
    return offered.has(reading.biomes.biome)
      ? { layout: 'fixed', list: [{ biome: reading.biomes.biome, share: 100 }] }
      : null;
  }
  if (reading.biomes.kind !== 'points') return null;
  const ids = reading.biomes.biomes.filter((id) => MIX_KINDS.has(offered.get(id)?.kind ?? ''));
  if (ids.length === 0) return null;
  let weights = ids.map((id) => (shares === null ? 1 : (shares[id] ?? 0)));
  if (weights.every((weight) => weight <= 0)) weights = ids.map(() => 1);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const list = ids
    .map((biome, at) => ({ biome, share: Math.round(((weights[at] ?? 0) / total) * 100) }))
    .filter((entry) => entry.share >= 1);
  if (list.length === 0) return null;
  return { layout: list.length === 1 ? 'fixed' : 'mix', list };
}

/** The biome with the largest share of a list (for a land that takes one biome only). */
function firstBiome(list: readonly { biome: string; share: number }[]): string | null {
  let best: { biome: string; share: number } | null = null;
  for (const entry of list) if (best === null || entry.share > best.share) best = entry;
  return best?.biome ?? null;
}

/** One preset's design with the reading laid over it. */
function candidateOf(
  preset: string,
  reading: NearestReading,
  target: TargetFacts,
  shares: Readonly<Record<string, number>> | null,
): JsonObject {
  const base = clone(worldDesignFromPreset(preset, reading.worldName));
  base.display_name = reading.worldName;
  const list = biomeListOf(reading, target, shares);
  const land = reading.land;

  // Minecraft's land read: every preset becomes Minecraft's land of that family, keeping only
  // what Minecraft's land honours (ADR 0139 D3): the sea level and the biome list.
  if (land.kind === 'minecraft' || land.kind === 'like_minecraft') {
    const like = preset === 'like-minecraft' && land.kind === 'like_minecraft';
    const baseBiomes = objectOf(base.biomes);
    const layout = textOf(baseBiomes.layout);
    const biomes: MutableObj =
      list !== null
        ? { layout: list.layout, list: list.list }
        : like || base.land === 'minecraft'
          ? { layout: 'mix', list: [] }
          : {
              layout: layout === 'bands' ? 'bands' : layout === 'fixed' ? 'fixed' : 'mix',
              list: structuredClone(arrayOf(baseBiomes.list)) as Json[],
            };
    return {
      display_name: reading.worldName,
      land: 'minecraft',
      land_and_sea: { sea_level: reading.seaLevel ?? 63 },
      minecraft: { family: land.family, ...(like ? { like_minecraft: true } : {}) },
      biomes,
    };
  }

  if (base.land === 'msm') {
    if (reading.seaLevel !== null) {
      base.land_and_sea = { ...clone(base.land_and_sea ?? {}), sea_level: reading.seaLevel };
    }
    if (reading.height !== null) base.height = { ...reading.height };
    if (list !== null) {
      const biomes = clone(base.biomes ?? {});
      // A preset laid out in bands (Islands, Tall mountains) keeps its bands with the biomes read.
      biomes.layout = biomes.layout === 'bands' && list.layout === 'mix' ? 'bands' : list.layout;
      biomes.list = list.list;
      base.biomes = biomes;
    }
  } else if (base.land === 'caves' || base.land === 'empty') {
    const one = list === null ? null : firstBiome(list.list);
    if (one !== null) base.biomes = { layout: 'fixed', list: [{ biome: one, share: 100 }] };
  } else if (base.land === 'minecraft' && reading.seaLevel !== null) {
    base.land_and_sea = { sea_level: reading.seaLevel };
  }
  return base as JsonObject;
}

/**
 * Blank, the five Make a world presets and Like Minecraft, each with what step 1 read laid over
 * it (D22 step 2): the sea level, the height and the biomes on a land that honours them; on
 * Minecraft's land, that land's family. Designs that come out the same are given once, the first
 * preset's.
 *
 * @param reading - What {@link readWorldType} read.
 * @param target - The project's target (the biomes the designer offers).
 * @param shares - Each biome's share of the old world's coarse map, for `multi_noise` points
 *   (equal shares without it).
 */
export function nearestCandidates(
  reading: NearestReading,
  target: TargetFacts,
  shares: Readonly<Record<string, number>> | null = null,
): NearestCandidate[] {
  const out: NearestCandidate[] = [];
  const seen = new Set<string>();
  for (const entry of WORLD_DESIGN_PRESETS) {
    const design = candidateOf(entry.value, reading, target, shares);
    const key = canonical(design);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ preset: entry.value, title: entry.title, design });
  }
  return out;
}

/**
 * The share of the coarse map two worlds have alike: cells with the same biome and a surface
 * within {@link NEAR_HEIGHT} blocks, over every cell (D22 step 2). 0 for maps of other sizes.
 */
export function mapAgreement(a: CoarseMap, b: CoarseMap): number {
  const cells = a.biomes.length;
  if (cells === 0 || b.biomes.length !== cells) return 0;
  if (a.heights.length !== cells || b.heights.length !== cells) return 0;
  let same = 0;
  for (let i = 0; i < cells; i += 1) {
    if (a.biomes[i] !== b.biomes[i]) continue;
    if (Math.abs((a.heights[i] ?? 0) - (b.heights[i] ?? 0)) <= NEAR_HEIGHT) same += 1;
  }
  return same / cells;
}

/** Each biome's share of `maps` (every cell of every map), in per cent. */
export function biomeShares(maps: readonly CoarseMap[]): Record<string, number> {
  const counts = new Map<string, number>();
  let total = 0;
  for (const map of maps) {
    for (const biome of map.biomes) {
      counts.set(biome, (counts.get(biome) ?? 0) + 1);
      total += 1;
    }
  }
  const out: Record<string, number> = {};
  if (total === 0) return out;
  for (const [biome, count] of counts) out[biome] = (count / total) * 100;
  return out;
}

/**
 * The nearest preset from step 1 alone, for when the old world cannot be drawn (D22: without the
 * Minecraft folder): Like Minecraft for vanilla's overworld, Minecraft's land for its other
 * forms, Empty sky for air, Caves only for a world with a roof, One biome everywhere for one
 * biome, and Blank otherwise.
 */
export function nearestBySettings(
  reading: NearestReading,
  candidates: readonly NearestCandidate[],
): NearestCandidate {
  const want =
    reading.land.kind === 'like_minecraft'
      ? 'like-minecraft'
      : reading.land.kind === 'minecraft'
        ? 'blank'
        : reading.empty
          ? 'empty-sky'
          : reading.roof
            ? 'caves'
            : reading.biomes.kind === 'fixed'
              ? 'one-biome'
              : 'blank';
  const found =
    candidates.find((entry) => entry.preset === want) ??
    candidates.find((entry) => entry.preset === 'blank') ??
    candidates[0];
  if (found === undefined) throw new Error('No preset to open the world at.');
  return found;
}

// ---------------------------------------------------------------------------------------------
// What changes, in plain words
// ---------------------------------------------------------------------------------------------

const LAND_WORDS: Readonly<Record<string, string>> = {
  msm: 'MCSuperMods land',
  minecraft: "Minecraft's land",
  caves: 'Caves only',
  empty: 'Empty',
};

/**
 * What opening the world as `candidate` changes, in plain words (the card's list): the land the
 * design makes, what of the old files it keeps, and what it leaves out.
 */
export function nearestChanges(
  reading: NearestReading,
  candidate: NearestCandidate,
  target: TargetFacts,
): string[] {
  const design = candidate.design;
  const lines: string[] = [];
  const designLand = textOf(design.land);
  lines.push(
    `It starts from the ${candidate.title} preset, on ${LAND_WORDS[designLand] ?? designLand}.`,
  );
  if (reading.land.kind === 'msm' && designLand !== 'minecraft') {
    lines.push(
      "Your own land settings, shapes and noises are replaced by the design's: the land is made again from its controls.",
    );
  } else if (reading.land.kind === 'vanilla') {
    lines.push(
      `Minecraft's ${reading.land.settings.slice('minecraft:'.length).replace(/_/g, ' ')} land is not one the designer makes; the design draws its own.`,
    );
  }
  const sea = numberOf(objectOf(design.land_and_sea).sea_level);
  if (reading.seaLevel !== null && sea === reading.seaLevel) {
    lines.push(`The sea level stays at ${sea}.`);
  } else if (reading.seaLevel !== null && sea === null) {
    lines.push(
      `The sea level of ${reading.seaLevel} is not kept: this land has no sea of its own.`,
    );
  }
  if (reading.height !== null) {
    lines.push(
      design.height === undefined
        ? 'The world height becomes the overworld’s (-64 to 320).'
        : `The world height stays from ${reading.height.min_y} to ${reading.height.min_y + reading.height.height}.`,
    );
  }
  const listed = arrayOf(objectOf(design.biomes).list).map((entry) =>
    textOf(objectOf(entry).biome),
  );
  if (reading.biomes.kind === 'points') {
    const offered = new Set((target.worldgen.designer?.biomes ?? []).map((entry) => entry.id));
    const left = reading.biomes.biomes.filter((id) => !listed.includes(id));
    const own = left.filter((id) => !offered.has(id));
    const sea = left.filter((id) => offered.has(id));
    if (own.length > 0)
      lines.push(`Biomes the designer does not offer are left out: ${own.join(', ')}.`);
    if (sea.length > 0 && listed.length > 0) {
      lines.push(
        `Sea, beach and river biomes come from the land, not the list: ${sea.join(', ')}.`,
      );
    }
    if (listed.length > 0) {
      lines.push(
        'The biomes are laid out by the designer, each with its share of your old map; their borders move.',
      );
    }
  } else if (reading.biomes.kind === 'fixed' && listed.includes(reading.biomes.biome)) {
    lines.push(`It stays one biome everywhere: ${reading.biomes.biome}.`);
  } else if (reading.biomes.kind === 'other') {
    lines.push(`Its ${reading.biomes.type} biome source is not one the designer makes.`);
  }
  if (reading.addsNetherOrEnd) lines.push('The Nether and the End become Minecraft’s own.');
  if (!reading.listed) lines.push('It is listed under More > World Type when you make a world.');
  if (!reading.named) lines.push(`It is named ${reading.worldName}.`);
  lines.push('Every control of the World designer can change it afterwards.');
  return lines;
}

// ---------------------------------------------------------------------------------------------
// The old world's files for the engine
// ---------------------------------------------------------------------------------------------

/**
 * The engine's folder of an element kind: `minecraft:worldgen/<x>` is `worldgen/<x>`,
 * `minecraft:tag/<x>` is `tags/<x>`, `minecraft:dimension_type` is `dimension_type`; `null` for
 * other kinds.
 */
export function folderOfElementKind(kind: string): string | null {
  if (kind.startsWith('minecraft:worldgen/')) return kind.slice('minecraft:'.length);
  if (kind.startsWith('minecraft:tag/')) return `tags/${kind.slice('minecraft:tag/'.length)}`;
  if (kind === DIMENSION_TYPE_KIND) return 'dimension_type';
  if (kind === DIMENSION_KIND) return 'dimension';
  return null;
}

/**
 * The project's world generation elements as the engine's map of folder to id to JSON (their
 * data is the file's), only the folders listed (the target's data folders and `dimension`).
 */
export function oldWorldFiles(
  elements: readonly NearestElement[],
  folders: readonly string[],
): Record<string, Record<string, Json>> {
  const wanted = new Set(folders);
  const out: Record<string, Record<string, Json>> = {};
  for (const entry of elements) {
    const folder = folderOfElementKind(entry.kind);
    if (folder === null || !wanted.has(folder)) continue;
    out[folder] ??= {};
    (out[folder] as Record<string, Json>)[entry.id] = entry.data;
  }
  return out;
}
