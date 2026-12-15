/**
 * What goes where in **Make a changed copy for my game** (ADR 0151 R2 as amended after the spike
 * B1341; B1258): from an add-on's files in the mod's namespaces and the mod's own listing, the
 * files the copy writes whole and the paths it takes out. Pure but for the injected read of the
 * mod's files (the tags, language files and advancements it merges or looks through, read in the
 * bring-in process from the add-on's copy).
 *
 * Inside the jar the changed file is the mod's only copy (B1341 CJ1, CJ3, CJ4), so:
 *
 * - a picture, sound, model, block state, item definition, recipe, loot table or any other file
 *   the add-on writes replaces the mod's file at its path or is added (a block state is written
 *   whole by the add-on already, B1252);
 * - a tag the add-on adds to is the mod's tag with the additions (`replace: true` is written as
 *   the add-on wrote it: its entries are the whole tag), since nothing below merges it;
 * - a language file is the mod's lines with the add-on's laid over;
 * - a file the add-on's pack settings take out (`filter.block`, ADR 0150's take-out) is removed
 *   from the jar, never filtered (CJ6), and a recipe taken out goes with every advancement of the
 *   mod that names it (CJ5: otherwise the server does not start).
 *
 * Files outside the mod's namespaces stay with the add-on's own mod.
 *
 * @packageDocumentation
 */

import { type Json, stableStringify } from '@msm/core';
import type {
  BringInPlatform,
  BringInReadAnswer,
  BringInSource,
  OnlinePacksPlatform,
} from '../../../shared/bring-in';
import type {
  ChangedJarBase,
  ChangedJarMakeAnswer,
  ChangedJarPlatform,
} from '../../../shared/changed-jar';
import type { AddOn } from './add-on-play';
import { readJsonFile } from './lenient-json';

/** One `filter.block` rule of a `pack.mcmeta` (as ADR 0150's take-out writes them). */
export interface FilterRule {
  readonly namespace: string;
  readonly path: string;
}

/** One file of the add-on or of the copy, by its path in the jar. */
export interface ChangedJarFile {
  readonly path: string;
  readonly bytes: Uint8Array;
}

/** Reads some of the mod's files by their paths in the jar; a missing one is `null`. */
export type ReadModFiles = (
  paths: readonly string[],
) => Promise<ReadonlyMap<string, Uint8Array | null>>;

/** What {@link planChangedJar} is given. */
export interface ChangedJarPlanInput {
  /** The mod's namespaces (`settings['msm.addOn'].namespaces`). */
  readonly namespaces: readonly string[];
  /** The add-on's files: its lowered files and its pictures and sounds, any namespace. */
  readonly files: readonly ChangedJarFile[];
  /** The add-on's pack settings' `filter.block` rules. */
  readonly filter: readonly FilterRule[];
  /** The mod's files as its listing names them (nested archives are left alone). */
  readonly baseEntries: readonly { readonly path: string; readonly nested?: boolean }[];
  /** The target's data folders of recipes, advancements and tags, and the resource folder of words. */
  readonly folders: {
    readonly recipe: string;
    readonly advancement: string;
    readonly tags: string;
    readonly lang: string;
  };
  readonly read: ReadModFiles;
}

/** A file of the add-on the copy does not hold, and why in words. */
export interface ChangedJarNotHeld {
  readonly path: string;
  readonly why: string;
}

/** What the copy changes. */
export interface ChangedJarPlan {
  /** Files written whole, sorted by path. */
  readonly put: readonly ChangedJarFile[];
  /** Paths taken out of the jar, sorted. */
  readonly remove: readonly string[];
  /** Of `put`: the mod's files replaced, and the new ones. */
  readonly replaced: readonly string[];
  readonly added: readonly string[];
  /** Of `put`: tags and language files merged with the mod's. */
  readonly merged: readonly string[];
  /** Of `remove`: what the pack settings take out, and the advancements that go with recipes. */
  readonly takenOut: readonly string[];
  readonly withIt: readonly string[];
  /** The add-on's files the copy cannot hold (the mod's file to merge with could not be read). */
  readonly notHeld: readonly ChangedJarNotHeld[];
}

const encoder = new TextEncoder();

type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A JSON value as the exporters write it (sorted keys, two spaces, a newline). */
function jsonBytes(value: Json): Uint8Array {
  return encoder.encode(stableStringify(value));
}

/** The namespace of a path in the jar (`data/<ns>/…`, `assets/<ns>/…`), or `undefined`. */
function namespaceOf(path: string): string | undefined {
  const match = /^(?:assets|data)\/([^/]+)\//.exec(path);
  return match?.[1];
}

/** Whether a path is one of the mod's tags. */
function isTag(path: string, tags: string): boolean {
  return path.startsWith('data/') && path.split('/')[2] === tags && path.endsWith('.json');
}

/** Whether a path is one of the mod's language files. */
function isLanguage(path: string, lang: string): boolean {
  const parts = path.split('/');
  return parts.length === 4 && parts[0] === 'assets' && parts[2] === lang && path.endsWith('.json');
}

/** A tag entry's id, for telling entries apart (`#a:b`, `{ id, required }`). */
function tagEntryId(entry: Json): string {
  if (typeof entry === 'string') return entry;
  if (isObject(entry) && typeof entry.id === 'string') return entry.id;
  return JSON.stringify(entry);
}

/**
 * The mod's tag with the add-on's: written whole as the add-on wrote it with `replace: true`,
 * else the mod's entries with the add-on's added after them (each once).
 */
export function mergeTag(mod: Json, addOn: Json): Json {
  if (!isObject(addOn)) return addOn;
  if (addOn.replace === true || !isObject(mod)) return addOn;
  const values = Array.isArray(mod.values) ? [...mod.values] : [];
  const seen = new Set(values.map(tagEntryId));
  for (const entry of Array.isArray(addOn.values) ? addOn.values : []) {
    if (seen.has(tagEntryId(entry))) continue;
    seen.add(tagEntryId(entry));
    values.push(entry);
  }
  return { ...mod, ...addOn, values };
}

/** The mod's language lines with the add-on's laid over them. */
export function mergeLanguage(mod: Json, addOn: Json): Json {
  if (!isObject(mod) || !isObject(addOn)) return addOn;
  return { ...mod, ...addOn };
}

/** Whether a filter rule takes out `path` (a data file: its namespace and its path below it). */
export function ruleTakesOut(rule: FilterRule, path: string): boolean {
  const match = /^data\/([^/]+)\/(.+)$/.exec(path);
  if (match === null) return false;
  try {
    // The game finds each pattern anywhere in the name (B1247 G5); MSM writes them anchored.
    return (
      new RegExp(rule.namespace).test(match[1] as string) &&
      new RegExp(rule.path).test(match[2] as string)
    );
  } catch {
    return false;
  }
}

/** The recipe id of a recipe's path in the jar (`data/ns/recipe/a/b.json` is `ns:a/b`). */
function recipeIdOf(path: string, folder: string): string | undefined {
  const match = /^data\/([^/]+)\/(.+)$/.exec(path);
  if (match === null) return undefined;
  const below = match[2] as string;
  if (!below.startsWith(`${folder}/`) || !below.endsWith('.json')) return undefined;
  return `${match[1]}:${below.slice(folder.length + 1, -'.json'.length)}`;
}

/**
 * The recipes an advancement names: its rewards and its criteria's `recipe`, as ADR 0150's
 * take-out reads them (an id without a namespace is Minecraft's).
 */
export function recipesNamedBy(data: Json | undefined): string[] {
  if (!isObject(data)) return [];
  const withNamespace = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);
  const recipes = new Set<string>();
  const rewards = isObject(data.rewards) ? data.rewards.recipes : undefined;
  if (Array.isArray(rewards)) {
    for (const recipe of rewards)
      if (typeof recipe === 'string') recipes.add(withNamespace(recipe));
  }
  for (const criterion of Object.values(isObject(data.criteria) ? data.criteria : {})) {
    const conditions = isObject(criterion) ? criterion.conditions : undefined;
    const recipe = isObject(conditions) ? conditions.recipe : undefined;
    if (typeof recipe === 'string') recipes.add(withNamespace(recipe));
  }
  return [...recipes].sort();
}

/** At most this many of the mod's files a read. */
const BATCH = 64;

async function readAll(
  read: ReadModFiles,
  paths: readonly string[],
): Promise<Map<string, Uint8Array | null>> {
  const out = new Map<string, Uint8Array | null>();
  for (let start = 0; start < paths.length; start += BATCH) {
    const batch = paths.slice(start, start + BATCH);
    const answers = await read(batch);
    for (const path of batch) out.set(path, answers.get(path) ?? null);
  }
  return out;
}

/** The JSON of a file, read as the game would, or `undefined`. */
function jsonOf(bytes: Uint8Array | null | undefined): Json | undefined {
  if (bytes === null || bytes === undefined) return undefined;
  const read = readJsonFile(bytes);
  return read.ok ? read.value : undefined;
}

/** Works out what the copy changes (see the file comment). */
export async function planChangedJar(input: ChangedJarPlanInput): Promise<ChangedJarPlan> {
  const own = new Set(input.namespaces);
  const listed = new Set(
    input.baseEntries.filter((entry) => entry.nested !== true).map((entry) => entry.path),
  );
  const files = new Map<string, Uint8Array>();
  for (const file of input.files) {
    const namespace = namespaceOf(file.path);
    if (namespace !== undefined && own.has(namespace)) files.set(file.path, file.bytes);
  }
  const toMerge = [...files.keys()].filter(
    (path) =>
      listed.has(path) && (isTag(path, input.folders.tags) || isLanguage(path, input.folders.lang)),
  );
  const modFiles = await readAll(input.read, toMerge.sort());
  const put = new Map<string, Uint8Array>();
  const merged: string[] = [];
  const notHeld: ChangedJarNotHeld[] = [];
  for (const [path, bytes] of files) {
    if (!toMerge.includes(path)) {
      put.set(path, bytes);
      continue;
    }
    const mod = jsonOf(modFiles.get(path));
    const addOn = jsonOf(bytes);
    if (mod === undefined || addOn === undefined) {
      notHeld.push({
        path,
        why:
          mod === undefined
            ? 'The mod’s own file could not be read, so your changes to it stay in your add-on.'
            : 'Your changed file could not be read.',
      });
      continue;
    }
    const tag = isTag(path, input.folders.tags);
    put.set(path, jsonBytes(tag ? mergeTag(mod, addOn) : mergeLanguage(mod, addOn)));
    merged.push(path);
  }

  // Taken out: the mod's data files the pack settings' filter names (never one the add-on writes).
  const takenOut = [...listed]
    .filter((path) => !put.has(path) && input.filter.some((rule) => ruleTakesOut(rule, path)))
    .sort();
  const recipes = new Set(
    takenOut.flatMap((path) => {
      const id = recipeIdOf(path, input.folders.recipe);
      return id === undefined ? [] : [id];
    }),
  );
  const withIt: string[] = [];
  if (recipes.size > 0) {
    // Every advancement of the mod that names a recipe taken out goes with it (CJ5).
    const advancements = [...listed]
      .filter((path) => {
        const parts = path.split('/');
        return (
          parts[0] === 'data' &&
          parts[2] === input.folders.advancement &&
          path.endsWith('.json') &&
          !put.has(path) &&
          !takenOut.includes(path)
        );
      })
      .sort();
    const read = await readAll(input.read, advancements);
    for (const path of advancements) {
      if (recipesNamedBy(jsonOf(read.get(path))).some((recipe) => recipes.has(recipe))) {
        withIt.push(path);
      }
    }
  }
  const sortedPut = [...put.keys()].sort();
  return {
    put: sortedPut.map((path) => ({ path, bytes: put.get(path) as Uint8Array })),
    remove: [...takenOut, ...withIt].sort(),
    replaced: sortedPut.filter((path) => listed.has(path)),
    added: sortedPut.filter((path) => !listed.has(path)),
    merged: merged.sort(),
    takenOut,
    withIt: withIt.sort(),
    notHeld: notHeld.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
  };
}

/** The add-on's lowered files as bytes (JSON as the exporters write it). */
export function loweredFilesOf(
  files: readonly { readonly path: string; readonly contents: Uint8Array | Json }[],
): ChangedJarFile[] {
  return files.map((file) => ({
    path: file.path,
    bytes: file.contents instanceof Uint8Array ? file.contents : jsonBytes(file.contents),
  }));
}

/** The `filter.block` rules of the add-on's lowered `pack.mcmeta`, if it writes one. */
export function filterOfFiles(files: readonly ChangedJarFile[]): FilterRule[] {
  const meta = files.find((file) => file.path === 'pack.mcmeta');
  const data = jsonOf(meta?.bytes);
  const filter = isObject(data) ? data.filter : undefined;
  const block = isObject(filter) && Array.isArray(filter.block) ? filter.block : [];
  return block.flatMap((rule) =>
    isObject(rule) && typeof rule.path === 'string'
      ? [{ namespace: typeof rule.namespace === 'string' ? rule.namespace : '', path: rule.path }]
      : [],
  );
}

/** The plan's counts in words: "3 files changed, 1 added and 2 taken out". */
export function planWords(plan: Pick<ChangedJarPlan, 'replaced' | 'added' | 'remove'>): string {
  const counts: [number, string][] = [
    [plan.replaced.length, 'changed'],
    [plan.added.length, 'added'],
    [plan.remove.length, 'taken out'],
  ];
  const parts = counts
    .filter(([n]) => n > 0)
    .map(([n, what], index) =>
      index === 0 ? `${n === 1 ? '1 file' : `${n} files`} ${what}` : `${n} ${what}`,
    );
  if (parts.length === 0) return 'Nothing changed yet';
  if (parts.length === 1) return parts[0] as string;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

// Making the copy ------------------------------------------------------------------------------

/** What {@link makeChangedCopy} needs of the app. */
export interface MakeChangedCopyDeps {
  readonly bringIn: Pick<BringInPlatform, 'open' | 'read' | 'close'>;
  readonly changedJar: Pick<ChangedJarPlatform, 'make'>;
  /**
   * Modrinth through main, for a Modrinth-pinned base (B1350): its file fetched into the download
   * cache and checked against the pin's SHA-512 (or taken from the cache). Without it such a base
   * has no copy.
   */
  readonly onlinePacks?: Pick<OnlinePacksPlatform, 'download'> | undefined;
  /** The add-on's folder. */
  readonly root: string;
  /** The add-on's lowered files, as they are now. */
  lowered(): Promise<readonly { readonly path: string; readonly contents: Uint8Array | Json }[]>;
  /** The add-on's pictures and sounds by namespace and path below it. */
  readonly assets: readonly { readonly namespace: string; readonly path: string }[];
  readAsset(namespace: string, path: string): Promise<Uint8Array>;
  readonly folders: ChangedJarPlanInput['folders'];
}

/** A copy made, with what it changes. */
export interface MadeChangedCopy {
  readonly plan: ChangedJarPlan;
  readonly copy: Extract<ChangedJarMakeAnswer, { ok: true }>;
}

/** The whole of some of the mod's files through `bringIn.read`, asked together. */
async function readModFiles(
  bringIn: Pick<BringInPlatform, 'read'>,
  handle: string,
  paths: readonly string[],
): Promise<Map<string, Uint8Array | null>> {
  const out = new Map<string, Uint8Array | null>();
  let wanted = [...paths];
  while (wanted.length > 0) {
    const answers = (await bringIn.read({
      handle,
      files: wanted.map((path) => ({ path })),
    })) as BringInReadAnswer[];
    const later: string[] = [];
    for (const path of wanted) {
      const answer = answers.find((each) => each.path === path);
      if (answer === undefined || (!answer.ok && answer.reason === 'later')) later.push(path);
      else if (!answer.ok || answer.bytes.length < answer.size) out.set(path, null);
      else out.set(path, answer.bytes);
    }
    // An answer that took none of them: no file fits, so they are not read.
    if (later.length === wanted.length) {
      for (const path of later) out.set(path, null);
      break;
    }
    wanted = later;
  }
  return out;
}

/**
 * A Modrinth-pinned base whose downloaded file is not the pinned one (B1350); main's
 * `platform/bring-in.ts` says the same words when the cache's file is gone or changed.
 */
export const PINNED_BASE_NOT_THE_SAME =
  'The file downloaded from Modrinth is not the one your add-on changes, so no changed copy was made.';

/** The sentence when a Modrinth-pinned base cannot be fetched (B1350). */
export function pinnedBaseFailed(modName: string, why: string): string {
  return `${modName} could not be downloaded from Modrinth, so no changed copy was made. ${why}`;
}

/** An add-on's base resolved: what to open, what to send to main and the SHA-512 it must have. */
export interface ResolvedBase {
  readonly source: BringInSource;
  readonly base: ChangedJarBase;
  readonly sha512: string;
}

/** Why a Modrinth-pinned base could not be had (B1350): not downloaded, or not the pinned file. */
export type BaseNotHad =
  | { readonly failed: 'download'; readonly why: string }
  | { readonly failed: 'not-the-same' };

/**
 * The base to open and to send (B1350; exported for **Changes to <mod>**'s listing, FX7): the
 * add-on's copy in `original/`, or the Modrinth-pinned file fetched into MSM's download cache (or
 * taken from it) and checked against the pin's SHA-512. Nothing is fetched for an `original/`
 * base.
 */
export async function resolveAddOnBase(
  deps: Pick<MakeChangedCopyDeps, 'root' | 'onlinePacks'>,
  addOn: Pick<AddOn, 'base' | 'record'>,
): Promise<ResolvedBase | BaseNotHad> {
  if ('original' in addOn.base) {
    const path = `${deps.root}/${addOn.base.original}`;
    return {
      source: { type: 'path', path },
      base: { original: { path, sha512: addOn.record.sha512 } },
      sha512: addOn.record.sha512,
    };
  }
  const pin = addOn.base.modrinth;
  if (deps.onlinePacks === undefined) {
    return { failed: 'download', why: 'Downloading is not available here.' };
  }
  const answer = await deps.onlinePacks.download({
    file: { fileName: pin.fileName, url: pin.url, size: pin.size, sha512: pin.sha512 },
  });
  if (!answer.ok) return { failed: 'download', why: answer.message };
  const sha512 = pin.sha512.toLowerCase();
  if (answer.download.sha512.toLowerCase() !== sha512) return { failed: 'not-the-same' };
  const { fileName } = pin;
  return {
    source: { type: 'download', sha512, fileName },
    base: { download: { sha512, fileName } },
    sha512,
  };
}

/**
 * **Make a changed copy for my game**: opens the add-on's base (its copy in `original/`, or the
 * Modrinth-pinned file fetched into MSM's download cache, B1350), works out the plan from the
 * add-on as it is now, and has main's pack reader write the copy. The sentence when it cannot be
 * made.
 */
export async function makeChangedCopy(
  deps: MakeChangedCopyDeps,
  addOn: Pick<AddOn, 'base' | 'name' | 'namespaces' | 'record'>,
): Promise<MadeChangedCopy | string> {
  const from = await resolveAddOnBase(deps, addOn);
  if ('failed' in from) {
    return from.failed === 'download'
      ? pinnedBaseFailed(addOn.name, from.why)
      : PINNED_BASE_NOT_THE_SAME;
  }
  const answer = await deps.bringIn.open({ source: from.source });
  if (!answer.ok) return answer.reason;
  const { opened } = answer;
  try {
    if (opened.sha512 !== from.sha512) {
      return 'original' in addOn.base
        ? `Your add-on's copy of ${addOn.name} has changed since it was brought in, so no changed copy was made.`
        : PINNED_BASE_NOT_THE_SAME;
    }
    if (opened.source !== 'archive' || opened.rootPrefix !== '') {
      return `${addOn.name} is not a mod's jar with its files at the top, so a changed copy cannot be made.`;
    }
    const own = new Set(addOn.namespaces);
    const lowered = loweredFilesOf(await deps.lowered());
    const assets: ChangedJarFile[] = [];
    for (const asset of deps.assets) {
      if (!own.has(asset.namespace)) continue;
      assets.push({
        path: `assets/${asset.namespace}/${asset.path}`,
        bytes: await deps.readAsset(asset.namespace, asset.path),
      });
    }
    const plan = await planChangedJar({
      namespaces: addOn.namespaces,
      // A lowered file at a picture's path wins over the picture, as in the add-on's own mod.
      files: [...assets, ...lowered],
      filter: filterOfFiles(lowered),
      baseEntries: opened.entries,
      folders: deps.folders,
      read: (paths) => readModFiles(deps.bringIn, opened.handle, paths),
    });
    const made = await deps.changedJar.make({
      base: from.base,
      put: plan.put.map((file) => ({ path: file.path, bytes: file.bytes })),
      remove: [...plan.remove],
    });
    return made.ok ? { plan, copy: made } : made.reason;
  } finally {
    await deps.bringIn.close({ handle: opened.handle });
  }
}
