/**
 * The recogniser (ADR 0139 D8; B924): given a project's elements, the Make a world flow and the
 * answers whose output equals a World Type's elements byte for byte, so a world made by the flows
 * before B924 (loose elements of the worldgen kinds) can open in the World designer as one
 * `msm:world_design`.
 *
 * It ships no fingerprint table. The fast path reads the World Type's files structurally (the flow
 * from their shape; each answer from the number or id it writes: the land noise's lowest octave,
 * the beach's continentalness, the peaks' weight, the snow line, the biome list, the rock, the
 * lake fluid, the glow block), builds the flow's design for those answers, lowers it once with the
 * lowering it is given and compares every file with the project's elements (well under a
 * millisecond). Only when that finds nothing does it build the table lazily ({@link worldFlowTable}:
 * every answer of every flow lowered once, about a second; the app runs it in a worker), which
 * also finds a world whose files were written in a way the fast path does not read.
 *
 * The library cannot import the worldgen plugin (a built-in plugin uses only the public plugin
 * API), so the lowering is a parameter: the app passes the `msm:world_design` kind's registered
 * `lower()` (`lowerWorldDesign` of `@msm/plugin-worldgen`).
 *
 * "Byte for byte" is the exported bytes: every file the design lowers to is compared, its keys
 * sorted as the exporters write them, with the element its path names (a worldgen file with the
 * element of that registry and id, the dimension type with the dimension type element); the
 * `#minecraft:normal` tag must list the World Type and the language file must hold its name.
 * Elements in the World Type's own folder (`<id>/…`) that the design does not write make it no
 * match, as they would be lost.
 *
 * Nine pairs of Islands answers write the same files (only mushroom fields, which has the same
 * biome with few or many trees, at each island size and sea): the recogniser reports the first,
 * `trees: 'few'`.
 */
import type {
  Element,
  Json,
  JsonObject,
  MaybePromise,
  OutputFile,
  StarterParameter,
  TargetFacts,
} from '@msm/plugin-api';
import { nameForms } from '../content/parameters';
import {
  GLOWS,
  HEIGHTS,
  ISLAND_LANDS,
  ISLAND_SIZES,
  JAGGED,
  LAKES,
  MOUNTAIN_BIOMES,
  ONE_BIOMES,
  ROCKS,
  SEAS,
  SKY_BIOMES,
  SNOW_LINES,
  WORLD_DESIGN_KIND,
  WORLD_FLOW_IDS,
  type WorldFlowId,
  worldFlowDesign,
  worldFlowParameters,
} from './custom-world';

/** One element of a project as the recogniser reads it (a project element or a bundle entry). */
export interface WorldElement {
  readonly id: string;
  readonly kind: string;
  readonly data: Json;
}

/** The world design kind's lowering, passed by the host (`lowerWorldDesign`). */
export type DesignLowering = (design: Element, target: TargetFacts) => MaybePromise<OutputFile[]>;

/** A World Type of the project that one of the flows wrote. */
export interface WorldRecognition {
  /** The flow that writes exactly these files. */
  readonly flowId: WorldFlowId;
  /** Its answers, every question answered (the world name included). */
  readonly values: Readonly<Record<string, Json>>;
  /** The World Type's id, also the design element's id. */
  readonly presetId: string;
  /** The `msm:world_design` data the flow writes for these answers. */
  readonly design: JsonObject;
  /**
   * The elements the design replaces (kind and id): the World Type, its noise settings, density
   * functions, noises and, for caves, its dimension type.
   */
  readonly replaces: readonly { readonly kind: string; readonly id: string }[];
  /**
   * The entries of shared elements the design writes again: the World Type in the
   * `#minecraft:normal` tag and its name in the language file (the host removes them, or keeps
   * them, as the merge allows).
   */
  readonly shared: {
    readonly tag: { readonly kind: string; readonly id: string; readonly value: string };
    readonly lang: { readonly kind: string; readonly id: string; readonly key: string };
  };
  /** How it was found: the fast structural read, or the lazy table. */
  readonly via: 'parse' | 'table';
}

/** Options of {@link recogniseWorld} and {@link recogniseWorlds}. */
export interface RecogniseOptions {
  /**
   * Whether to fall back to the lazy table when the fast path finds nothing (default true; the
   * app passes false on the main thread and asks again in a worker).
   */
  readonly table?: boolean;
  /** A table built before ({@link worldFlowTable}) for this target, to reuse. */
  readonly prebuilt?: WorldFlowTable;
  /**
   * Whether to try the fast path first (default true; a worker asked after the fast path found
   * nothing passes false).
   */
  readonly parse?: boolean;
}

const WORLD_PRESET_KIND = 'minecraft:worldgen/world_preset';
const NOISE_SETTINGS_KIND = 'minecraft:worldgen/noise_settings';
const NOISE_KIND = 'minecraft:worldgen/noise';
const TAG_KIND = 'minecraft:tag/worldgen/world_preset';
const LANG_KIND = 'minecraft:lang';
const DIMENSION_TYPE_KIND = 'minecraft:dimension_type';
const NORMAL_TAG = 'minecraft:normal';
/** The worldgen kinds of a World Type's own folder (`<id>/…`). */
const OWN_FOLDER_KINDS: ReadonlySet<string> = new Set([
  NOISE_SETTINGS_KIND,
  NOISE_KIND,
  'minecraft:worldgen/density_function',
]);

// ---------------------------------------------------------------------------------------------
// Reading JSON
// ---------------------------------------------------------------------------------------------

type Obj = { readonly [key: string]: Json };

const objectOf = (value: Json | undefined): Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Obj) : {};
const arrayOf = (value: Json | undefined): readonly Json[] => (Array.isArray(value) ? value : []);
const textOf = (value: Json | undefined): string => (typeof value === 'string' ? value : '');
const numberOf = (value: Json | undefined): number | null =>
  typeof value === 'number' ? value : null;

/** Every object in `value`, depth first. */
function* objects(value: Json | undefined): Generator<Obj> {
  if (Array.isArray(value)) {
    for (const item of value) yield* objects(item);
  } else if (typeof value === 'object' && value !== null) {
    yield value as Obj;
    for (const item of Object.values(value)) yield* objects(item);
  }
}

/** `value` as JSON text with sorted keys, as the exporters write it (no indentation). */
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

/** Whether two numbers are the same within the four decimals the flows round to. */
const near = (a: number | null, b: number): boolean => a !== null && Math.abs(a - b) < 1e-6;

/** The value of the choice whose `test` holds, or `null`. */
function choiceWhere<T extends { value: string }>(
  list: readonly T[],
  test: (entry: T) => boolean,
): string | null {
  return list.find(test)?.value ?? null;
}

// ---------------------------------------------------------------------------------------------
// The project's elements of one World Type
// ---------------------------------------------------------------------------------------------

/** Elements by `kind id`. */
type Index = ReadonlyMap<string, WorldElement>;

const keyOf = (kind: string, id: string): string => `${kind} ${id}`;

function indexOf(elements: readonly WorldElement[]): Index {
  const out = new Map<string, WorldElement>();
  for (const entry of elements) out.set(keyOf(entry.kind, entry.id), entry);
  return out;
}

/** What the fast path reads of a World Type. */
interface WorldFiles {
  readonly index: Index;
  readonly presetId: string;
  readonly namespace: string;
  readonly path: string;
  /** The World Type's display name from the language files, or `null`. */
  readonly displayName: string | null;
  readonly overworld: Obj;
  readonly settings: Obj;
  /** A noise of the World Type's own folder by name (`<id>/noise/<name>`), if there is one. */
  noise(name: string): Obj | null;
  /** A density function of the World Type's own folder by name, if there is one. */
  densityFunction(name: string): Obj | null;
}

const LANG_KEY = (namespace: string, path: string): string =>
  `generator.${namespace}.${path.replaceAll('/', '.')}`;

function worldFiles(index: Index, presetId: string): WorldFiles | null {
  const preset = index.get(keyOf(WORLD_PRESET_KIND, presetId));
  if (preset === undefined) return null;
  const colon = presetId.indexOf(':');
  if (colon <= 0) return null;
  const namespace = presetId.slice(0, colon);
  const path = presetId.slice(colon + 1);
  const overworld = objectOf(objectOf(objectOf(preset.data).dimensions)['minecraft:overworld']);
  const settingsId = textOf(objectOf(overworld.generator).settings);
  const settings = objectOf(index.get(keyOf(NOISE_SETTINGS_KIND, settingsId))?.data);
  const lang = objectOf(index.get(keyOf(LANG_KIND, `${namespace}:en_us`))?.data);
  const name = lang[LANG_KEY(namespace, path)];
  const own = (kind: string, name: string): Obj | null => {
    const found = index.get(keyOf(kind, `${presetId}/${name}`));
    return found === undefined ? null : objectOf(found.data);
  };
  return {
    index,
    presetId,
    namespace,
    path,
    displayName: typeof name === 'string' ? name : null,
    overworld,
    settings,
    noise: (noise) => own(NOISE_KIND, `noise/${noise}`),
    densityFunction: (fn) => own('minecraft:worldgen/density_function', fn),
  };
}

// ---------------------------------------------------------------------------------------------
// The fast path: the answers read from the files
// ---------------------------------------------------------------------------------------------

/** The flow and the answers but the name, read from the files, or `null`. */
type Parsed = { flowId: WorldFlowId; values: Record<string, Json> } | null;

/** The biome ids of a multi-noise biome source, in order. */
function multiNoiseBiomes(source: Obj): string[] {
  return arrayOf(source.biomes).map((entry) => textOf(objectOf(entry).biome));
}

function parseIslands(files: WorldFiles, source: Obj): Parsed {
  const land = files.noise('land');
  if (land === null) return null;
  const islandSize = choiceWhere(ISLAND_SIZES, (size) =>
    near(numberOf(land.base_octave), size.octave),
  );
  // Deep ocean, ocean and beach first; the beach spans [shore - 0.01, shore + 0.04].
  const entries = arrayOf(source.biomes).map(objectOf);
  const beach = entries[2];
  const low = numberOf(arrayOf(objectOf(beach?.parameters).continentalness)[0]);
  const sea = choiceWhere(
    SEAS,
    (entry) => low !== null && near(low, Math.round((entry.shore - 0.01) * 10000) / 10000),
  );
  const landBiomes = multiNoiseBiomes(source).slice(3);
  for (const trees of ['few', 'many'] as const) {
    // The lands whose biome for these trees is in the list, in the question's order; a biome may
    // stand for one land only once (mushroom fields for both few and many).
    const lands = ISLAND_LANDS.filter((entry) =>
      landBiomes.includes(trees === 'many' ? entry.many : entry.few),
    ).map((entry) => entry.value);
    const biomes = [
      ...new Set(
        ISLAND_LANDS.filter((entry) => lands.includes(entry.value)).map((entry) =>
          trees === 'many' ? entry.many : entry.few,
        ),
      ),
    ];
    if (lands.length > 0 && canonical(biomes) === canonical(landBiomes)) {
      if (islandSize === null || sea === null) return null;
      return {
        flowId: 'world-islands',
        values: { island_size: islandSize, sea, biomes: lands, trees },
      };
    }
  }
  return null;
}

/** The weight of `mul(<number>, <node>)` nodes in `value` whose node passes `test`. */
function weightOf(value: Json | undefined, test: (node: Obj) => boolean): number | null {
  for (const node of objects(value)) {
    if (node.type !== 'minecraft:mul' || typeof node.left !== 'number') continue;
    if (test(objectOf(node.right))) return node.left;
  }
  return null;
}

/** The snow line of a land surface rule: the height above which the ground is snow, or `null`. */
function snowLineOf(rule: Json | undefined): number | null {
  for (const node of objects(rule)) {
    if (node.type !== 'minecraft:condition') continue;
    const condition = objectOf(node.if_true);
    if (condition.type !== 'minecraft:y_above') continue;
    if (!canonical(node.then_run).includes('"minecraft:snow_block"')) continue;
    return numberOf(objectOf(condition.anchor).absolute);
  }
  return null;
}

function parseMountains(files: WorldFiles, source: Obj): Parsed {
  const finalDensity = files.densityFunction('final_density');
  if (finalDensity === null) return null;
  // The peaks: mul(round((top - 80) / 0.6 / 64), max(mountains, 0)).
  const peaks = weightOf(finalDensity, (node) => node.type === 'minecraft:max');
  const height = choiceWhere(HEIGHTS, (entry) =>
    near(peaks, Math.round(((entry.top - 80) / 0.6 / 64) * 10000) / 10000),
  );
  // The ridges: mul(ridges, mul(abs(ridges noise), peaks)); none when smooth.
  const ridges =
    weightOf(
      finalDensity,
      (node) => node.type === 'minecraft:mul' && objectOf(node.left).type === 'minecraft:abs',
    ) ?? 0;
  const jagged = choiceWhere(JAGGED, (entry) => near(ridges, entry.ridges));
  const snowY = snowLineOf(files.settings.material_rule);
  const snowLine = choiceWhere(SNOW_LINES, (entry) =>
    entry.y === null ? snowY === null : near(snowY, entry.y),
  );
  const ids = multiNoiseBiomes(source);
  const biomes = MOUNTAIN_BIOMES.filter((entry) => ids.includes(entry.biome)).map(
    (entry) => entry.value,
  );
  if (height === null || jagged === null || snowLine === null || biomes.length !== ids.length) {
    return null;
  }
  return {
    flowId: 'world-mountains',
    values: { height, jagged, snow_line: snowLine, biomes },
  };
}

function parseFixed(files: WorldFiles, source: Obj): Parsed {
  const biome = textOf(source.biome);
  const settingsId = textOf(objectOf(files.overworld.generator).settings);
  if (settingsId === 'minecraft:overworld') {
    return ONE_BIOMES.some((entry) => entry.value === biome)
      ? { flowId: 'world-one-biome', values: { biome, shape: 'overworld' } }
      : null;
  }
  const typeId = textOf(files.overworld.type);
  if (typeId !== 'minecraft:overworld') {
    // Caves only: a dimension type of its own.
    const rule = files.settings.material_rule;
    const sequence = arrayOf(objectOf(rule).sequence);
    const rock = textOf(objectOf(sequence[sequence.length - 1]).result_state);
    const fluid = textOf(files.settings.default_fluid);
    const glowBlocks = new Set(
      [...objects(rule)].map((node) => textOf(node.result_state)).filter((id) => id !== ''),
    );
    const glow = choiceWhere(GLOWS, (entry) =>
      entry.block === null
        ? !GLOWS.some((other) => other.block !== null && glowBlocks.has(other.block))
        : glowBlocks.has(entry.block),
    );
    const height = numberOf(objectOf(files.settings.noise).height);
    const top = height === 128 ? 'roof' : height === 192 ? 'open' : null;
    const lakes = choiceWhere(LAKES, (entry) => entry.fluid === fluid);
    const rocks = ROCKS.some((entry) => entry.value === rock);
    if (top === null || lakes === null || glow === null || !rocks) return null;
    return { flowId: 'world-caves', values: { top, rock, lakes, glow } };
  }
  if (textOf(files.settings.default_fluid) === 'minecraft:air') {
    return SKY_BIOMES.some((entry) => entry.value === biome)
      ? { flowId: 'world-empty-sky', values: { biome } }
      : null;
  }
  if (!ONE_BIOMES.some((entry) => entry.value === biome)) return null;
  return {
    flowId: 'world-one-biome',
    values: { biome, shape: files.noise('hills') === null ? 'flat' : 'hills' },
  };
}

function parseWorld(files: WorldFiles): Parsed {
  const source = objectOf(objectOf(files.overworld.generator).biome_source);
  switch (source.type) {
    case 'minecraft:multi_noise':
      return files.noise('land') !== null
        ? parseIslands(files, source)
        : files.noise('mountains') !== null
          ? parseMountains(files, source)
          : null;
    case 'minecraft:fixed':
      return parseFixed(files, source);
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------------------------
// The byte comparison
// ---------------------------------------------------------------------------------------------

/** A design element for the lowering. */
function designElementOf(id: string, data: JsonObject): Element {
  return {
    formatVersion: 1,
    id: id as Element['id'],
    kind: WORLD_DESIGN_KIND,
    data,
    meta: { createdAt: '2026-12-06T00:00:00.000Z' },
  };
}

/** The element (kind and id) an output file of a design is, by the target's folders. */
function elementOfFile(
  path: string,
  target: TargetFacts,
): { kind: string; id: string } | { tag: string } | { lang: string } | null {
  const data = target.folders.data;
  const resource = target.folders.resource;
  let match = new RegExp(`^data/([^/]+)/${data.worldgen}/([^/]+)/(.+)\\.json$`).exec(path);
  if (match !== null) {
    return { kind: `minecraft:worldgen/${match[2]}`, id: `${match[1]}:${match[3]}` };
  }
  match = new RegExp(`^data/([^/]+)/${data.dimension_type}/(.+)\\.json$`).exec(path);
  if (match !== null) return { kind: DIMENSION_TYPE_KIND, id: `${match[1]}:${match[2]}` };
  match = new RegExp(`^data/minecraft/${data.tags}/worldgen/world_preset/normal\\.json$`).exec(
    path,
  );
  if (match !== null) return { tag: NORMAL_TAG };
  match = new RegExp(`^assets/([^/]+)/${resource.lang}/en_us\\.json$`).exec(path);
  if (match !== null) return { lang: `${match[1]}:en_us` };
  return null;
}

/** Whether a tag's values list `id` (as a string or as `{ id }`). */
function tagLists(data: Json | undefined, id: string): boolean {
  return arrayOf(objectOf(data).values).some(
    (value) => value === id || textOf(objectOf(value).id) === id,
  );
}

/**
 * The elements the design's files are, when every one equals the project's, and nothing else is
 * in the World Type's own folder; else `null`.
 */
function matchFiles(
  files: readonly OutputFile[],
  index: Index,
  presetId: string,
  target: TargetFacts,
): { kind: string; id: string }[] | null {
  const replaces: { kind: string; id: string }[] = [];
  for (const file of files) {
    const what = elementOfFile(file.path, target);
    if (what === null) return null;
    const contents = file.contents as Json;
    if ('tag' in what) {
      if (!tagLists(index.get(keyOf(TAG_KIND, what.tag))?.data, presetId)) return null;
      continue;
    }
    if ('lang' in what) {
      const lang = objectOf(index.get(keyOf(LANG_KIND, what.lang))?.data);
      for (const [key, value] of Object.entries(objectOf(contents))) {
        if (lang[key] !== value) return null;
      }
      continue;
    }
    const found = index.get(keyOf(what.kind, what.id));
    if (found === undefined || canonical(found.data) !== canonical(contents)) return null;
    replaces.push({ kind: what.kind, id: what.id });
  }
  const written = new Set(replaces.map((entry) => keyOf(entry.kind, entry.id)));
  for (const [key, entry] of index) {
    if (!OWN_FOLDER_KINDS.has(entry.kind) || !entry.id.startsWith(`${presetId}/`)) continue;
    if (!written.has(key)) return null;
  }
  return replaces;
}

/** Every answer, the name included, with the parsed ones over the defaults. */
function allValues(
  flowId: WorldFlowId,
  worldName: string,
  values: Readonly<Record<string, Json>>,
): Record<string, Json> {
  const out: Record<string, Json> = {};
  for (const parameter of worldFlowParameters(flowId)) {
    out[parameter.id] = structuredClone(values[parameter.id] ?? (parameter.default as Json));
  }
  out.world_name = worldName;
  return out;
}

/** Lowers the flow's design for `values` and compares it with the project; the result or `null`. */
async function confirm(
  flowId: WorldFlowId,
  values: Record<string, Json>,
  files: WorldFiles,
  target: TargetFacts,
  lower: DesignLowering,
  via: 'parse' | 'table',
): Promise<WorldRecognition | null> {
  const design = worldFlowDesign(flowId, values);
  let lowered: OutputFile[];
  try {
    lowered = await lower(designElementOf(files.presetId, design), target);
  } catch {
    return null;
  }
  const replaces = matchFiles(lowered, files.index, files.presetId, target);
  if (replaces === null) return null;
  return {
    flowId,
    values,
    presetId: files.presetId,
    design,
    replaces,
    shared: {
      tag: { kind: TAG_KIND, id: NORMAL_TAG, value: files.presetId },
      lang: {
        kind: LANG_KIND,
        id: `${files.namespace}:en_us`,
        key: LANG_KEY(files.namespace, files.path),
      },
    },
    via,
  };
}

// ---------------------------------------------------------------------------------------------
// The lazy table
// ---------------------------------------------------------------------------------------------

/** Every answer of a flow's questions: each choice, each non-empty set; the name its default. */
function everyAnswer(parameters: readonly StarterParameter[]): Record<string, Json>[] {
  let out: Record<string, Json>[] = [{}];
  for (const parameter of parameters) {
    let options: Json[];
    if (parameter.type === 'choice') options = parameter.choices.map((choice) => choice.value);
    else if (parameter.type === 'set') {
      const all = parameter.choices.map((choice) => choice.value);
      options = [];
      for (let mask = 1; mask < 1 << all.length; mask++) {
        options.push(all.filter((_, index) => (mask & (1 << index)) !== 0));
      }
    } else continue;
    out = out.flatMap((values) => options.map((option) => ({ ...values, [parameter.id]: option })));
  }
  return out;
}

/** The World Type id the table is built for (written relative when reading a project). */
const TABLE_ID = 'msm_table:world';
/** The name whose id is {@link TABLE_ID}'s path. */
const TABLE_NAME = 'World';

/**
 * The fingerprint of a World Type's own elements (not its name): every element of its folder and
 * its World Type and dimension type, their ids written relative to the World Type.
 */
function fingerprintOf(entries: readonly WorldElement[], presetId: string): string {
  const relative = (text: string) => text.split(`"${presetId}`).join('"@world');
  return entries
    .map((entry) => `${entry.kind} ${relative(`"${entry.id}`)} ${relative(canonical(entry.data))}`)
    .sort()
    .join('\n');
}

/** The World Type's own elements in a project: its preset, folder and own dimension type. */
function ownElements(index: Index, presetId: string): WorldElement[] {
  const preset = index.get(keyOf(WORLD_PRESET_KIND, presetId));
  if (preset === undefined) return [];
  const typeId = textOf(
    objectOf(objectOf(objectOf(preset.data).dimensions)['minecraft:overworld']).type,
  );
  const out: WorldElement[] = [preset];
  for (const entry of index.values()) {
    if (OWN_FOLDER_KINDS.has(entry.kind) && entry.id.startsWith(`${presetId}/`)) out.push(entry);
    if (entry.kind === DIMENSION_TYPE_KIND && entry.id === typeId) out.push(entry);
  }
  return out;
}

/** The lazy table of one target: the first answers of every distinct World Type the flows write. */
export interface WorldFlowTable {
  readonly targetId: string;
  /** Fingerprint to the flow and its answers (the name left out). */
  readonly entries: ReadonlyMap<string, { flowId: WorldFlowId; values: Record<string, Json> }>;
}

/**
 * Builds the table of every answer of the five flows for `target` (4,689 designs lowered once;
 * about a second): the fingerprint of each World Type's own elements to its first answers. The
 * app builds it in a worker and only when the fast path found nothing.
 *
 * @param target - The target the files were written for.
 * @param lower - The world design kind's lowering.
 */
export async function worldFlowTable(
  target: TargetFacts,
  lower: DesignLowering,
): Promise<WorldFlowTable> {
  const entries = new Map<string, { flowId: WorldFlowId; values: Record<string, Json> }>();
  for (const flowId of WORLD_FLOW_IDS) {
    for (const answers of everyAnswer(worldFlowParameters(flowId))) {
      const design = worldFlowDesign(flowId, { ...answers, world_name: TABLE_NAME });
      const lowered = await lower(designElementOf(TABLE_ID, design), target);
      const elements: WorldElement[] = [];
      for (const file of lowered) {
        const what = elementOfFile(file.path, target);
        if (what === null || !('kind' in what)) continue;
        elements.push({ kind: what.kind, id: what.id, data: file.contents as Json });
      }
      const key = fingerprintOf(ownElements(indexOf(elements), TABLE_ID), TABLE_ID);
      if (!entries.has(key)) entries.set(key, { flowId, values: answers });
    }
  }
  return { targetId: target.id, entries };
}

// ---------------------------------------------------------------------------------------------
// The recogniser
// ---------------------------------------------------------------------------------------------

/**
 * The flow and answers that write exactly the World Type `presetId` of `elements`, or `null`.
 *
 * @param elements - The project's elements (every namespace).
 * @param presetId - The World Type (`minecraft:worldgen/world_preset`) to recognise.
 * @param target - The project's target.
 * @param lower - The world design kind's lowering (`lowerWorldDesign`).
 * @param options - Whether to fall back to the lazy table, or a table to reuse.
 */
export async function recogniseWorld(
  elements: readonly WorldElement[],
  presetId: string,
  target: TargetFacts,
  lower: DesignLowering,
  options: RecogniseOptions = {},
): Promise<WorldRecognition | null> {
  return recogniseIn(indexOf(elements), presetId, target, lower, options);
}

async function recogniseIn(
  index: Index,
  presetId: string,
  target: TargetFacts,
  lower: DesignLowering,
  options: RecogniseOptions,
): Promise<WorldRecognition | null> {
  const files = worldFiles(index, presetId);
  if (files === null || files.displayName === null) return null;
  const worldName = files.displayName;
  if (nameForms(worldName).id !== files.path || nameForms(worldName).display !== worldName) {
    return null;
  }
  const parsed = options.parse === false ? null : parseWorld(files);
  if (parsed !== null) {
    const values = allValues(parsed.flowId, worldName, parsed.values);
    const found = await confirm(parsed.flowId, values, files, target, lower, 'parse');
    if (found !== null) return found;
  }
  if (options.table === false) return null;
  const table =
    options.prebuilt?.targetId === target.id
      ? options.prebuilt
      : await worldFlowTable(target, lower);
  const entry = table.entries.get(fingerprintOf(ownElements(index, presetId), presetId));
  if (entry === undefined) return null;
  const values = allValues(entry.flowId, worldName, entry.values);
  return confirm(entry.flowId, values, files, target, lower, 'table');
}

/**
 * Every World Type of `elements` that one of the flows wrote, in the elements' order.
 *
 * @param elements - The project's elements (every namespace).
 * @param target - The project's target.
 * @param lower - The world design kind's lowering (`lowerWorldDesign`).
 * @param options - Whether to fall back to the lazy table (built once for all), or one to reuse.
 */
export async function recogniseWorlds(
  elements: readonly WorldElement[],
  target: TargetFacts,
  lower: DesignLowering,
  options: RecogniseOptions = {},
): Promise<WorldRecognition[]> {
  const index = indexOf(elements);
  const out: WorldRecognition[] = [];
  let table = options.prebuilt;
  for (const entry of elements) {
    if (entry.kind !== WORLD_PRESET_KIND) continue;
    let found = await recogniseIn(index, entry.id, target, lower, { table: false });
    if (found === null && options.table !== false) {
      table ??= await worldFlowTable(target, lower);
      found = await recogniseIn(index, entry.id, target, lower, { prebuilt: table });
    }
    if (found !== null) out.push(found);
  }
  return out;
}

// World Types the flows did not write, at the nearest preset (ADR 0139 D22; B1038), through the
// same subpath so the app's worker loads both from one place.
export * from './world-nearest';
