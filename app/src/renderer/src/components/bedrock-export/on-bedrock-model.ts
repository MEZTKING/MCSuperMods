/**
 * The words and the pure workings of the **On Bedrock** tab (ADR 0155 D12; B1313): the status
 * line from main's answer for one element, which part view a kind gets, and each part's reading
 * of the element's Bedrock files and shared lines (a block's faces, an item's components, a
 * recipe's slots, a loot table's pools, a function's lines side by side, the words in each
 * language, the sounds). No React here, so the tests read it directly.
 *
 * @packageDocumentation
 */

import type { BedrockLeftOut, BedrockLowering, BedrockSharedEntry, Json } from '@msm/plugin-api';
import type {
  BedrockExportPreviewAnswer,
  BedrockExportPreviewFile,
} from '../../../../shared/bedrock-export';

/** Every sentence of the tab. */
export const ON_BEDROCK_WORDS = {
  bedrock: 'On Bedrock',
  checking: 'Working out what Bedrock gets…',
  failed: 'MCSuperMods could not work out what Bedrock gets of this.',
  goes: 'Goes to Bedrock',
  changes: 'Goes with changes',
  leftOut: 'Left out',
  carried: 'Goes with the things that use it',
  carriedHelp:
    'It has nothing of its own on Bedrock: what it holds goes with the things that use it.',
  notInAddon: 'Save the mod and look again: this is not in the add-on yet.',
  cannotShow:
    'MCSuperMods cannot show how Bedrock lights a block, Bedrock’s own pictures and sounds, or how a mob behaves there.',
  faces: 'Its pictures',
  everyFace: 'Every side',
  components: 'What it does on Bedrock',
  noComponents: 'Nothing beyond its name and picture.',
  slots: 'Bedrock’s names',
  pools: 'What it drops',
  noPools: 'It drops nothing.',
  rollItSame:
    'Every part of it carries, so Roll it on the In Java tab shows what Bedrock drops too.',
  javaLines: 'Java',
  bedrockLines: 'Bedrock',
  lineGoes: 'Goes',
  lineChanged: 'Changed',
  lineLeftOut: 'Left out',
  firstThree: 'MCSuperMods stops after the first three lines that do not carry.',
  blocksChange: 'Blocks that change',
  noBlocksChange: 'Every block goes as it is.',
  languages: 'Its words in each language',
  noWords: 'No words of its own go to Bedrock.',
  sounds: 'Its sounds on Bedrock',
  noSounds: 'None of its sounds goes to Bedrock.',
  files: 'Its Bedrock files',
  noFiles: 'It writes no files of its own.',
  plays: (names: string) => `Plays ${names} on Bedrock.`,
  moves: (ticks: number) =>
    `Moves on Bedrock, each frame for ${ticks} ${ticks === 1 ? 'tick' : 'ticks'}.`,
  noWebgl: 'Preview unavailable: WebGL is disabled.',
} as const;

/** How long the tab waits after an edit before it asks again, in milliseconds. */
export const ON_BEDROCK_DEBOUNCE_MS = 120;

/** What the status line says. */
export type OnBedrockStatus =
  | { readonly kind: 'goes' }
  | { readonly kind: 'changes'; readonly lines: readonly BedrockLeftOut[] }
  | { readonly kind: 'left-out'; readonly lines: readonly BedrockLeftOut[] }
  | { readonly kind: 'carried' }
  | { readonly kind: 'missing' };

/** The status line of one element's answer. */
export function statusOf(
  answer: Extract<BedrockExportPreviewAnswer, { ok: true }>,
): OnBedrockStatus {
  const element = answer.element;
  if (element === null) return { kind: 'missing' };
  if (element.status === 'left-out') {
    // The whole reason first (a line without a part), then the lines it gave.
    const lines = [...answer.leftOut].sort(
      (a, b) => Number(a.part !== undefined) - Number(b.part !== undefined),
    );
    return { kind: 'left-out', lines };
  }
  if (element.status === 'changes') return { kind: 'changes', lines: answer.leftOut };
  if (element.status === 'carried') return { kind: 'carried' };
  return { kind: 'goes' };
}

/** The words of the status line. */
export function statusWords(status: OnBedrockStatus): string {
  switch (status.kind) {
    case 'goes':
      return ON_BEDROCK_WORDS.goes;
    case 'changes':
      return ON_BEDROCK_WORDS.changes;
    case 'left-out':
      return ON_BEDROCK_WORDS.leftOut;
    case 'carried':
      return ON_BEDROCK_WORDS.carried;
    default:
      return ON_BEDROCK_WORDS.notInAddon;
  }
}

/** One left-out or changed line in words: its part (when it has one) and its sentence. */
export function lineWords(line: BedrockLeftOut): string {
  return line.part === undefined ? line.words : `${capital(line.part)}: ${line.words}`;
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The part views, one a kind. */
export type OnBedrockPart =
  | 'block'
  | 'item'
  | 'mob'
  | 'geo'
  | 'recipe'
  | 'loot'
  | 'function'
  | 'structure'
  | 'words'
  | 'sound'
  | 'files';

const PARTS: Readonly<Record<string, OnBedrockPart>> = {
  'msm:block': 'block',
  'msm:item': 'item',
  'msm:entity': 'mob',
  'msm:geo_model': 'geo',
  'msm:animation': 'geo',
  'minecraft:recipe': 'recipe',
  'minecraft:loot_table': 'loot',
  'minecraft:function': 'function',
  'minecraft:structure_template': 'structure',
  'msm:building': 'structure',
  'minecraft:lang': 'words',
  'minecraft:sounds': 'sound',
};

/** The part view of a kind; the element's files as text for any other. */
export function partOf(kind: string): OnBedrockPart {
  return PARTS[kind] ?? 'files';
}

type JsonObject = { [key: string]: Json };

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A file's JSON, or `undefined` when it is not JSON text. */
export function fileJson(file: BedrockExportPreviewFile | undefined): Json | undefined {
  if (file === undefined || !('text' in file) || !file.path.endsWith('.json')) return undefined;
  try {
    return JSON.parse(file.text) as Json;
  } catch {
    return undefined;
  }
}

/** The first JSON file of the answer with a top-level `key` (`minecraft:block`, …), parsed. */
export function definition(
  files: readonly BedrockExportPreviewFile[],
  key: string,
): Json | undefined {
  for (const file of files) {
    const json = fileJson(file);
    if (isObject(json) && isObject(json[key])) return json;
  }
  return undefined;
}

/** The body of a Bedrock definition file (`minecraft:block`, `minecraft:item`, …). */
export function bodyOf(json: Json | undefined, key: string): JsonObject | undefined {
  if (!isObject(json)) return undefined;
  const body = json[key];
  return isObject(body) ? body : undefined;
}

/** A Bedrock id or key as words: its path, its underscores as spaces. */
export function nameWords(id: string): string {
  const bare = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  return bare.replace(/[_.]/g, ' ').trim();
}

// ---------------------------------------------------------------------------------------------
// Pictures

/** The project picture of each short name the lowering's picture lines give. */
export function picturesOf(lowering: BedrockLowering | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of lowering?.entries ?? []) {
    if (entry.kind === 'picture') map.set(entry.name, entry.java);
  }
  return map;
}

/** The flipbook lines of a lowering: each moving picture's short name and project path. */
export function flipbooksOf(
  lowering: BedrockLowering | undefined,
): readonly Extract<BedrockSharedEntry, { kind: 'flipbook' }>[] {
  return (lowering?.entries ?? []).filter(
    (entry): entry is Extract<BedrockSharedEntry, { kind: 'flipbook' }> =>
      entry.kind === 'flipbook',
  );
}

/** `assets/<ns>/<path>` split into the namespace and the path under it, or `null`. */
export function assetParts(path: string): { namespace: string; path: string } | null {
  const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
  return match === null ? null : { namespace: match[1] as string, path: match[2] as string };
}

/** Bedrock's frame time of a moving picture: Java's `frametime` (ticks), 1 when unset. */
export function flipbookTicks(mcmeta: Json | undefined): number {
  const animation = isObject(mcmeta) ? mcmeta.animation : undefined;
  const time = isObject(animation) ? animation.frametime : undefined;
  return typeof time === 'number' && Number.isInteger(time) && time >= 1 ? time : 1;
}

// ---------------------------------------------------------------------------------------------
// Blocks

/** The six faces, in Bedrock's names. */
export const FACES = ['up', 'down', 'north', 'south', 'east', 'west'] as const;
export type BlockFace = (typeof FACES)[number];

/** Built-in full block geometry: drawn as a cube of the faces' pictures. */
export const FULL_BLOCK = 'minecraft:geometry.full_block';

/** What a block's Bedrock file says it looks like. */
export interface BlockLook {
  /** The geometry's identifier. */
  readonly geometry: string;
  /** The short picture name of each face, from the material instances. */
  readonly faces: Readonly<Record<BlockFace, string | undefined>>;
}

/** A material instance's texture, following an instance that names another. */
function instanceTexture(instances: JsonObject, key: string, depth = 0): string | undefined {
  const value = instances[key];
  if (typeof value === 'string' && depth < 4) return instanceTexture(instances, value, depth + 1);
  return isObject(value) && typeof value.texture === 'string' ? value.texture : undefined;
}

/** A block's geometry and the picture of each face, from its behaviour file's components. */
export function blockLook(json: Json | undefined): BlockLook | null {
  const components = bodyOf(bodyOf(json, 'minecraft:block'), 'components');
  if (components === undefined) return null;
  const geometry = components['minecraft:geometry'];
  const id =
    typeof geometry === 'string'
      ? geometry
      : isObject(geometry) && typeof geometry.identifier === 'string'
        ? geometry.identifier
        : FULL_BLOCK;
  const instances = components['minecraft:material_instances'];
  const table = isObject(instances) ? instances : {};
  const every = instanceTexture(table, '*');
  const faces = {} as Record<BlockFace, string | undefined>;
  for (const face of FACES) faces[face] = instanceTexture(table, face) ?? every;
  return { geometry: id, faces };
}

/** The distinct pictures of a block's faces, in face order. */
export function facePictures(look: BlockLook): string[] {
  const names: string[] = [];
  for (const face of FACES) {
    const name = look.faces[face];
    if (name !== undefined && !names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * A cube of 16 pixels drawn as Bedrock's full block, each face reading its picture from a strip
 * of 16-pixel tiles laid side by side (`pictures`' order).
 */
export function fullBlockGeometry(look: BlockLook, pictures: readonly string[]): JsonObject {
  const uv: JsonObject = {};
  for (const face of FACES) {
    const index = Math.max(0, pictures.indexOf(look.faces[face] ?? ''));
    uv[face] = { uv: [index * 16, 0], uv_size: [16, 16] };
  }
  return {
    format_version: '1.12.0',
    'minecraft:geometry': [
      {
        description: {
          identifier: 'geometry.full_block',
          texture_width: Math.max(1, pictures.length) * 16,
          texture_height: 16,
        },
        bones: [
          {
            name: 'block',
            pivot: [0, 0, 0],
            cubes: [{ origin: [-8, 0, -8], size: [16, 16, 16], uv }],
          },
        ],
      },
    ],
  };
}

/** The geometry file of an identifier among the answer's files. */
export function geometryFile(
  files: readonly BedrockExportPreviewFile[],
  identifier: string,
): Json | undefined {
  for (const file of files) {
    if (!file.path.endsWith('.geo.json')) continue;
    const json = fileJson(file);
    const list = isObject(json) ? json['minecraft:geometry'] : undefined;
    if (!Array.isArray(list)) continue;
    for (const geometry of list) {
      const description = isObject(geometry) ? geometry.description : undefined;
      if (isObject(description) && description.identifier === identifier) return json;
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Items

/** Each component of a Bedrock item or block in words, but the name and icon. */
export function componentWords(body: JsonObject | undefined): string[] {
  const components = isObject(body?.components) ? body.components : {};
  const out: string[] = [];
  for (const [key, value] of Object.entries(components).sort(([a], [b]) => a.localeCompare(b))) {
    if (
      key === 'minecraft:display_name' ||
      key === 'minecraft:icon' ||
      key === 'minecraft:geometry' ||
      key === 'minecraft:material_instances'
    ) {
      continue;
    }
    const said = valueWords(value);
    out.push(said === '' ? capital(nameWords(key)) : `${capital(nameWords(key))}: ${said}`);
  }
  return out;
}

/** A component's value in a few words. */
function valueWords(value: Json | undefined): string {
  if (value === true) return '';
  if (value === false) return 'off';
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  if (Array.isArray(value)) return value.map((item) => valueWords(item)).join(', ');
  if (isObject(value)) {
    return Object.entries(value)
      .map(([key, inner]) => {
        const said = valueWords(inner);
        return said === '' ? nameWords(key) : `${nameWords(key)} ${said}`;
      })
      .join(', ');
  }
  return '';
}

// ---------------------------------------------------------------------------------------------
// Recipes

/** A recipe's slots on Bedrock: each key or place with the Bedrock name it takes. */
export interface RecipeSlot {
  readonly slot: string;
  readonly name: string;
}

/** Bedrock's name of an ingredient (`{ item }`, `{ tag }` or a name). */
function ingredientName(value: Json | undefined): string {
  if (typeof value === 'string') return value;
  if (isObject(value)) {
    if (typeof value.item === 'string') {
      return typeof value.data === 'number' ? `${value.item} (${value.data})` : value.item;
    }
    if (typeof value.tag === 'string') return `#${value.tag}`;
  }
  if (Array.isArray(value)) return value.map((item) => ingredientName(item)).join(' or ');
  return '';
}

/** The slots of a Bedrock recipe file, its result last. */
export function recipeSlots(json: Json | undefined): RecipeSlot[] {
  if (!isObject(json)) return [];
  const key = Object.keys(json).find((name) => name.startsWith('minecraft:recipe_'));
  const body = key === undefined ? undefined : json[key];
  if (!isObject(body)) return [];
  const slots: RecipeSlot[] = [];
  if (isObject(body.key)) {
    for (const [symbol, value] of Object.entries(body.key)) {
      slots.push({ slot: symbol, name: ingredientName(value) });
    }
  }
  if (Array.isArray(body.ingredients)) {
    body.ingredients.forEach((value, index) => {
      slots.push({ slot: String(index + 1), name: ingredientName(value) });
    });
  }
  for (const field of ['input', 'base', 'addition', 'template']) {
    if (body[field] !== undefined) {
      slots.push({ slot: field, name: ingredientName(body[field]) });
    }
  }
  const result = body.result ?? body.output;
  const results = Array.isArray(result) ? result : result === undefined ? [] : [result];
  for (const value of results) {
    const name = ingredientName(value);
    const count = isObject(value) && typeof value.count === 'number' ? value.count : 1;
    slots.push({ slot: 'result', name: count > 1 ? `${name} × ${count}` : name });
  }
  return slots;
}

// ---------------------------------------------------------------------------------------------
// Loot

/** Each pool of a Bedrock loot table in words. */
export function poolWords(json: Json | undefined): string[] {
  const pools = isObject(json) && Array.isArray(json.pools) ? json.pools : [];
  return pools.map((pool, index) => {
    const body = isObject(pool) ? pool : {};
    const rolls = rollWords(body.rolls);
    const entries = Array.isArray(body.entries) ? body.entries : [];
    const names = entries.map((entry) => entryWords(entry)).filter((said) => said !== '');
    const conditions = Array.isArray(body.conditions) ? body.conditions.length : 0;
    const when =
      conditions === 0
        ? ''
        : ` when ${conditions} ${conditions === 1 ? 'check passes' : 'checks pass'}`;
    const what = names.length === 0 ? 'nothing' : names.join(', ');
    return `Pool ${index + 1}: ${rolls} of ${what}${when}.`;
  });
}

function rollWords(rolls: Json | undefined): string {
  if (typeof rolls === 'number') return rolls === 1 ? 'one roll' : `${rolls} rolls`;
  if (isObject(rolls) && typeof rolls.min === 'number' && typeof rolls.max === 'number') {
    return `${rolls.min} to ${rolls.max} rolls`;
  }
  return 'one roll';
}

function entryWords(entry: Json): string {
  if (!isObject(entry)) return '';
  if (entry.type === 'empty') return 'nothing';
  const name = typeof entry.name === 'string' ? nameWords(entry.name) : '';
  const weight =
    typeof entry.weight === 'number' && entry.weight !== 1 ? ` (weight ${entry.weight})` : '';
  const functions = Array.isArray(entry.functions) ? entry.functions.length : 0;
  const changed =
    functions === 0 ? '' : functions === 1 ? ', changed once' : `, changed ${functions} times`;
  return entry.type === 'loot_table' ? `the table ${name}${weight}` : `${name}${weight}${changed}`;
}

// ---------------------------------------------------------------------------------------------
// Functions

/** One row of a function side by side. */
export interface FunctionRow {
  /** The line's number in the Java function, from 1. */
  readonly line: number;
  readonly java: string;
  /** Bedrock's line, when the function goes. */
  readonly bedrock?: string;
  /** `goes` as written, `changed` on the way, `left-out` with its reason, or not checked. */
  readonly mark: 'goes' | 'changed' | 'left-out' | 'unchecked';
  /** The reason a line is left out. */
  readonly words?: string;
}

/** The function's Java lines from its element's data. */
export function javaLines(data: Json | undefined): string[] {
  const lines = isObject(data) ? data.lines : undefined;
  return Array.isArray(lines)
    ? lines.filter((line): line is string => typeof line === 'string')
    : [];
}

/**
 * A function's lines side by side: Java's and Bedrock's when it goes (each marked goes or
 * changed), or Java's with the lines that do not carry marked and their reasons when it is left
 * out (the rest unchecked: the translator stops at three).
 */
export function functionRows(
  java: readonly string[],
  bedrockText: string | undefined,
  leftOut: readonly BedrockLeftOut[],
): FunctionRow[] {
  const failed = new Map<number, string>();
  for (const line of leftOut) {
    const match = /^line (\d+)$/.exec(line.part ?? '');
    if (match !== null) failed.set(Number(match[1]), line.words);
  }
  if (bedrockText === undefined) {
    return java.map((text, index) => {
      const words = failed.get(index + 1);
      return words === undefined
        ? { line: index + 1, java: text, mark: 'unchecked' as const }
        : { line: index + 1, java: text, mark: 'left-out' as const, words };
    });
  }
  const bedrock = bedrockText.replace(/\n$/, '').split('\n');
  const rows: FunctionRow[] = [];
  const count = Math.max(java.length, bedrock.length);
  for (let index = 0; index < count; index++) {
    const javaText = java[index] ?? '';
    const bedrockLine = bedrock[index] ?? '';
    rows.push({
      line: index + 1,
      java: javaText,
      bedrock: bedrockLine,
      mark: javaText.trim() === bedrockLine.trim() ? 'goes' : 'changed',
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------
// Words and sounds

/** The words of each Bedrock language a lowering writes, by language code. */
export function languageLines(
  lowering: BedrockLowering | undefined,
): { code: string; lines: string[] }[] {
  const byCode = new Map<string, string[]>();
  for (const entry of lowering?.entries ?? []) {
    if (entry.kind !== 'language') continue;
    const lines = byCode.get(entry.code) ?? [];
    lines.push(entry.text);
    byCode.set(entry.code, lines);
  }
  return [...byCode.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, lines]) => ({ code, lines }));
}

/** One sound event a lowering writes, with the project file its first sound plays. */
export interface BedrockSound {
  readonly event: string;
  /** The first sound file, under the project's `sounds/` folder without its ending. */
  readonly file?: { namespace: string; path: string };
  readonly files: number;
}

/** The sound events of a lowering. */
export function soundsOf(lowering: BedrockLowering | undefined): BedrockSound[] {
  const out: BedrockSound[] = [];
  for (const entry of lowering?.entries ?? []) {
    if (entry.kind !== 'sound') continue;
    const sounds = isObject(entry.definition) ? entry.definition.sounds : undefined;
    const list = Array.isArray(sounds) ? sounds : [];
    const first = list[0];
    const name = isObject(first) && typeof first.name === 'string' ? first.name : undefined;
    const match = name === undefined ? null : /^assets\/([^/]+)\/sounds\/(.+)\.ogg$/.exec(name);
    out.push({
      event: entry.event,
      files: list.length,
      ...(match === null
        ? {}
        : { file: { namespace: match[1] as string, path: match[2] as string } }),
    });
  }
  return out.sort((a, b) => a.event.localeCompare(b.event));
}

// ---------------------------------------------------------------------------------------------
// Mobs

/** The Java animation names a client entity's animations play (`idle`, `walk`), in that order. */
export function playedAnimations(json: Json | undefined, javaNames: readonly string[]): string[] {
  const description = bodyOf(bodyOf(json, 'minecraft:client_entity'), 'description');
  const animations = isObject(description?.animations) ? description.animations : {};
  const out: string[] = [];
  for (const wanted of ['walk', 'idle']) {
    const full = animations[wanted];
    if (typeof full !== 'string' || !full.startsWith('animation.')) continue;
    const last = full.slice(full.lastIndexOf('.') + 1);
    const java = javaNames.find((name) => name === last || name.endsWith(`.${last}`));
    if (java !== undefined) out.push(java);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Asking main

/** A request maker and asker for one element; the latest answer wins. */
export interface PreviewAsker<A> {
  /** Asks again after the wait (none for the first ask); an older answer is dropped. */
  ask(run: () => Promise<A>): void;
  /** Stops waiting and drops every answer still on its way. */
  stop(): void;
}

/**
 * Asks main for an element's answer at once, then again {@link ON_BEDROCK_DEBOUNCE_MS} after each
 * edit; an answer that comes back after a newer ask is dropped.
 */
export function previewAsker<A>(
  onAnswer: (answer: A, ms: number) => void,
  onError: (error: unknown) => void,
  now: () => number = () => performance.now(),
): PreviewAsker<A> {
  let asked = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let first = true;
  return {
    ask(run) {
      const ask = ++asked;
      if (timer !== undefined) clearTimeout(timer);
      const start = now();
      const wait = first ? 0 : ON_BEDROCK_DEBOUNCE_MS;
      first = false;
      timer = setTimeout(() => {
        timer = undefined;
        run().then(
          (answer) => {
            if (ask === asked) onAnswer(answer, now() - start);
          },
          (error: unknown) => {
            if (ask === asked) onError(error);
          },
        );
      }, wait);
    },
    stop() {
      asked++;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    },
  };
}
