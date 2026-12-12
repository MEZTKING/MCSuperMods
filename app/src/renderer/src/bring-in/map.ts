/**
 * What becomes what (ADR 0151 D4, D5, D6): a pack or mod as the reader opened it (B1238's
 * identity, `pack.mcmeta` and listing, relative to the pack's root) turned into a plan, one
 * outcome a file: an **element** of its kind at its own id with its data, an **asset** at its
 * path, **kept as is** with the layer, the path it is written back at and its reason, or **left
 * out** with its reason. The plan also says the version it comes in on and why (D5), the
 * overlay laid over and those kept, the older folders renamed, and, when a validator is given,
 * every element checked (D6 as amended after the census: only unknown fields still comes in
 * editable; a mod's own type, an older form or any other error is kept as is, marked so **Make
 * it editable** can turn it back). The review (B1244), the writer (B1246) and **What this mod
 * does** (B1248) share it; nothing is written here.
 *
 * Only the files that become elements are read (JSON, functions, and structure templates when an
 * importer is given): pictures, sounds and kept files are never read, so their bytes stay in
 * main (D7). Pure: the reader, the validator and the structure importer are injected.
 *
 * @packageDocumentation
 */

import {
  createElement,
  createEmptyProject,
  type Element,
  type IdSpacesLookup,
  idSpacesOf,
  type Json,
  type Project,
  type ResourceLocation,
  spacesMeet,
} from '@msm/core';
import { formatInRange, type PackKind, type PackMeta } from '@msm/interop';
import type { ElementKind, PackHistory, TargetFacts } from '@msm/plugin-api';
import { importStructureFile } from '@msm/plugin-structures';
import { type SchemaProblem, validateJson } from '@msm/schemas';
import {
  type KindPlace,
  MINECRAFT_NAMESPACE,
  type MinecraftHow,
  type MinecraftListing,
} from '../minecraft-files/catalogue';
import { minecraftChangeOf } from '../minecraft-files/classify';
import { freePath } from '../minecraft-files/copy-model';
import type { SchemaContext } from '../session/schema-context';
import type { BringInGroupId } from './groups';
import { readJsonFile } from './lenient-json';
import {
  type BringInPlaces,
  bringInPlaces,
  type KeptLayer,
  PACK_META_FILE,
  PACK_PICTURE_FILE,
  type PlaceContext,
  type Placement,
  placePackFile,
} from './places';
import {
  type KeptReason,
  keptReason,
  kindWordsOf,
  type LeftOutReason,
  leftOutReason,
  sameNameReason,
  verdictOfProblems,
} from './reasons';
import { chooseTarget, formatLayerOf, formatOf, renamedPath, type TargetChoice } from './versions';

/** One file of the opened pack, its path relative to the pack's root (B1238's `PackEntry`). */
export interface BringInFile {
  readonly path: string;
  readonly size: number;
  /** An archive inside: listed, never opened. */
  readonly nested?: boolean;
  /** Larger than the reader reads. */
  readonly tooLarge?: boolean;
}

/**
 * The pack as the reader opened it (B1240's answer of B1238's `identifyPack`, `findPackRoot` and
 * `readPackMeta`): the narrow part the mapping reads.
 */
export interface OpenedPackForMapping {
  readonly kind: PackKind;
  readonly hasData: boolean;
  readonly hasAssets: boolean;
  /** `pack.mcmeta` as read, or `null` when there is none (or it could not be read). */
  readonly meta: PackMeta | null;
  /** Every file below the root, junk left out. */
  readonly entries: readonly BringInFile[];
  /** Junk anywhere, with its full path in the archive. */
  readonly junk?: readonly BringInFile[];
  /** Files beside the root folder. */
  readonly outside?: readonly BringInFile[];
  /** A mod's own namespaces (its mod ids), which are never "for other mods". */
  readonly ownNamespaces?: readonly string[];
}

/** Reads one file of the pack, by its path relative to the root. */
export type ReadPackFile = (path: string) => Promise<Uint8Array>;

/** Validates one element of `kind` within `project` (the pack's own elements), D6. */
export type ValidateElement = (
  element: Element,
  kind: ElementKind,
  project: Project,
) => readonly SchemaProblem[];

/** Turns a structure template's bytes into its element's data on `target`, or `null`. */
export type BringInStructureImporter = (
  bytes: Uint8Array,
  target: TargetFacts,
) => Json | null | Promise<Json | null>;

/** Options of {@link mapPack}. */
export interface MapPackOptions {
  /** Every kind the app knows. */
  readonly kinds: readonly ElementKind[];
  /** MSM's targets. */
  readonly targets: readonly TargetFacts[];
  /** The version a pack that says nothing, or something older, comes in on. */
  readonly defaultTargetId: string;
  /** The newest target's pack history (B1241), or `null`. */
  readonly history: PackHistory | null;
  /** The places on a target; {@link bringInPlaces} (kept once a target) without it. */
  readonly placesFor?: (target: TargetFacts) => Promise<BringInPlaces>;
  /** The open mod's target, when the pack goes into it (D5's Move). */
  readonly openModTargetId?: string;
  /** The Minecraft version a site lists the pack for (C5's note). */
  readonly listedFor?: string;
  /** Checks each element (D6); without it nothing is checked (B1246 checks after writing). */
  readonly validate?: ValidateElement;
  /**
   * Reads structure templates into elements; without it a template comes in as an element whose
   * data is read when it is first opened (the census: 5,602 templates took 42 to 59 s to read).
   */
  readonly importStructure?: BringInStructureImporter;
  /** The listing of the user's own Minecraft (ADR 0150), so a change is told from an addition. */
  readonly minecraftListing?: MinecraftListing | null;
  /** How many files are read at once (16). */
  readonly concurrency?: number;
  /**
   * The id spaces of a kind (ADR 0156 D2); without it, those of {@link kinds}
   * (`ElementKind.idSpaces`, the whole project for a kind that declares none or is not listed).
   */
  readonly spacesOf?: IdSpacesLookup;
}

/** What a file in another namespace than the pack's own changes (D4). */
export type BringInChange =
  /** One of Minecraft's files, and how the game takes the pack's copy (ADR 0150 D3). */
  | { readonly of: 'minecraft'; readonly how: MinecraftHow }
  /** A file in another mod's namespace (a tag adding to `c:ores`). */
  | { readonly of: 'other-mod'; readonly namespace: string };

/** What reading the file looked past or kept aside. */
export interface ReadNotes {
  /** Comments were in it; they are not kept. */
  readonly comments?: true;
  /** Keys written twice; the earlier values are not kept. */
  readonly duplicateKeys?: number;
  /**
   * D6 amended: fields MSM's schema does not know (pointers), kept in the element as they are,
   * and their words ("Settings Minecraft does not read").
   */
  readonly unknownFields?: { readonly fields: readonly string[]; readonly words: string };
}

interface OutcomeBase {
  /** The file's path in the pack, relative to its root, as the reader lists it. */
  readonly path: string;
  readonly size: number;
}

/** A file that becomes an element. */
export interface ElementOutcome extends OutcomeBase {
  readonly outcome: 'element';
  readonly kindId: string;
  readonly id: ResourceLocation;
  /** The element's data; absent for a structure template read when first opened. */
  readonly data?: Json;
  readonly role?: 'language' | 'sound-event';
  /** Where the element's file is in the pack the project exports (an overlay's file at its base path). */
  readonly packPath: string;
  readonly group: BringInGroupId;
  readonly changes?: BringInChange;
  readonly notes?: ReadNotes;
  /** The overlay folder it was laid over from. */
  readonly overlay?: string;
  /** Renamed from an older folder (D5). */
  readonly renamed?: true;
}

/** A file that becomes a project asset at `assets/<namespace>/<assetPath>`. */
export interface AssetOutcome extends OutcomeBase {
  readonly outcome: 'asset';
  readonly namespace: string;
  readonly assetPath: string;
  readonly role: 'texture' | 'texture-meta' | 'texts' | 'source' | 'file' | 'pack-picture';
  readonly packPath: string;
  readonly group: BringInGroupId;
  readonly changes?: BringInChange;
  readonly overlay?: string;
  /**
   * A Bedrock TGA picture (ADR 0151 R4): turned into a PNG as it is copied (in main for a new
   * mod, so its bytes never cross; in the window for **Add to my open mod**).
   */
  readonly convert?: 'tga-to-png';
  /**
   * The file's text when MSM made it rather than the pack holding it (a Bedrock flipbook's
   * animation sidecar, ADR 0151 R4); `path` then names the list it was made from, with `#` and
   * its place, so each one is told apart.
   */
  readonly text?: string;
}

/** A file kept as is: written back byte for byte at `keptPath` of `layer` (D4, D7). */
export interface KeptOutcome extends OutcomeBase {
  readonly outcome: 'kept';
  readonly layer: KeptLayer;
  /** The path it is written at in its layer (an overlay's own path for another version). */
  readonly keptPath: string;
  readonly reason: KeptReason;
  /**
   * For a file kept because MSM thinks it is wrong (D6): the element **Make it editable** turns
   * it back into, with the data as read.
   */
  readonly wouldBe?: {
    readonly kindId: string;
    readonly id: ResourceLocation;
    readonly data?: Json;
  };
  readonly overlay?: string;
}

/** A file left out. */
export interface LeftOutOutcome extends OutcomeBase {
  readonly outcome: 'left-out';
  readonly reason: LeftOutReason;
}

/** What becomes of one file. */
export type FileOutcome = ElementOutcome | AssetOutcome | KeptOutcome | LeftOutOutcome;

/** The plan: every file's outcome and what the pack as a whole comes in as. */
export interface BringInPlan {
  readonly kind: PackKind;
  /** The version it comes in on, and why (D5). */
  readonly target: TargetChoice;
  /** Every file, junk and files outside the root included, sorted by path. */
  readonly files: readonly FileOutcome[];
  /** The project's namespaces: those of its elements and assets, sorted. */
  readonly namespaces: readonly string[];
  /** The pack's own namespace with the most files (the pack picture's), or `null`. */
  readonly mainNamespace: string | null;
  /** The overlays laid over (the target's), in the order the pack lists them, and those kept. */
  readonly overlays: { readonly laidOver: readonly string[]; readonly kept: readonly string[] };
  /** How many files were renamed from older folders. */
  readonly renamed: number;
  /** Whether a validator checked the elements. */
  readonly validated: boolean;
}

const placesHeld = new WeakMap<TargetFacts, Map<readonly ElementKind[], Promise<BringInPlaces>>>();

/** {@link bringInPlaces}, kept once a target and kinds list. */
function heldPlaces(kinds: readonly ElementKind[], target: TargetFacts): Promise<BringInPlaces> {
  let byKinds = placesHeld.get(target);
  if (byKinds === undefined) {
    byKinds = new Map();
    placesHeld.set(target, byKinds);
  }
  let found = byKinds.get(kinds);
  if (found === undefined) {
    found = bringInPlaces(kinds, target);
    byKinds.set(kinds, found);
  }
  return found;
}

/** Runs `work` over `items`, at most `limit` at once. */
async function eachLimited<T>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length) {
      const item = items[next] as T;
      next += 1;
      await work(item);
    }
  });
  await Promise.all(runners);
}

/** A function file's lines: a byte order mark and the last empty lines taken off. */
function linesOf(bytes: Uint8Array): string[] {
  const text = new TextDecoder('utf-8').decode(bytes);
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

function isObject(value: unknown): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether a kind's element holds text lines (a function), from its starting data. */
function holdsLines(kind: ElementKind | undefined): boolean {
  const start = kind?.defaultData;
  return isObject(start) && Array.isArray(start.lines);
}

/** A file on its way to an outcome. */
interface Candidate {
  readonly file: BringInFile;
  /** The path it has in the pack the project exports. */
  readonly packPath: string;
  readonly placement: Placement;
  /** The overlay it comes from, with its position (later overlays win), or none. */
  readonly overlay?: { readonly directory: string; readonly rank: number };
  readonly renamed: boolean;
}

/** The kept layer of a path in an overlay folder kept for another version. */
function overlayLayer(rest: string, rootLayer: KeptLayer): KeptLayer {
  const top = rest.slice(0, Math.max(0, rest.indexOf('/')));
  return top === 'assets' ? 'resourcepack' : top === 'data' ? 'datapack' : rootLayer;
}

/** Which of two candidates at one pack path the game reads: the later overlay, then the newer folder. */
function wins(a: Candidate, b: Candidate): boolean {
  const rankA = a.overlay?.rank ?? -1;
  const rankB = b.overlay?.rank ?? -1;
  if (rankA !== rankB) return rankA > rankB;
  if (a.renamed !== b.renamed) return !a.renamed;
  return a.file.path < b.file.path;
}

/** The kinds that make a namespace the pack's own rather than additions to another mod's. */
function isSharedKind(place: KindPlace): boolean {
  return place.merge === 'tag' || place.merge === 'object' || place.file !== undefined;
}

/**
 * Maps every file of an opened pack or mod (D4 to D6). `read` is called only for the files that
 * become elements.
 */
export async function mapPack(
  opened: OpenedPackForMapping,
  read: ReadPackFile,
  options: MapPackOptions,
): Promise<BringInPlan> {
  const isMod = opened.kind.endsWith('-mod');
  const layer = formatLayerOf(opened.hasData, opened.hasAssets);
  const choice = chooseTarget({
    meta: opened.meta,
    layer,
    targets: options.targets,
    defaultTargetId: options.defaultTargetId,
    history: options.history,
    ...(options.openModTargetId === undefined ? {} : { openModTargetId: options.openModTargetId }),
    ...(options.listedFor === undefined ? {} : { listedFor: options.listedFor }),
  });
  const target = options.targets.find((each) => each.id === choice.targetId) as TargetFacts;
  const places = await (options.placesFor ?? ((each) => heldPlaces(options.kinds, each)))(target);
  const kindsById = new Map(options.kinds.map((kind) => [kind.id, kind]));
  const spacesOf: IdSpacesLookup = options.spacesOf ?? ((kindId) => idSpacesOf(kindsById, kindId));
  const rootLayer: KeptLayer = opened.hasData || !opened.hasAssets ? 'datapack' : 'resourcepack';
  const context: PlaceContext = { isMod, rootLayer };
  const targetFormat = formatOf(target, layer);

  // The overlays: those for the chosen version laid over in the pack's order, the rest kept.
  const overlayRank = new Map<string, number>();
  const keptOverlays: string[] = [];
  const laidOver: string[] = [];
  for (const overlay of opened.meta?.overlays ?? []) {
    const forTarget = overlay.formats !== null && formatInRange(targetFormat, overlay.formats);
    if (forTarget) {
      overlayRank.set(overlay.directory, laidOver.length);
      laidOver.push(overlay.directory);
    } else if (!keptOverlays.includes(overlay.directory)) {
      keptOverlays.push(overlay.directory);
    }
  }

  const outcomes: FileOutcome[] = [];
  const candidates: Candidate[] = [];
  let renamedCount = 0;
  for (const file of opened.entries) {
    if (file.nested === true) {
      outcomes.push({ ...base(file), outcome: 'left-out', reason: leftOutReason('nested') });
      continue;
    }
    if (file.tooLarge === true) {
      outcomes.push({ ...base(file), outcome: 'left-out', reason: leftOutReason('too-large') });
      continue;
    }
    let path = file.path;
    const top = path.slice(0, Math.max(0, path.indexOf('/')));
    let overlay: Candidate['overlay'];
    if (top !== '' && keptOverlays.includes(top) && !overlayRank.has(top)) {
      outcomes.push({
        ...base(file),
        outcome: 'kept',
        layer: overlayLayer(path.slice(top.length + 1), rootLayer),
        keptPath: path,
        reason: keptReason('other-version'),
        overlay: top,
      });
      continue;
    }
    const rank = top === '' ? undefined : overlayRank.get(top);
    if (rank !== undefined) {
      overlay = { directory: top, rank };
      path = path.slice(top.length + 1);
    }
    let renamed = false;
    if (choice.renames && options.history !== null) {
      const to = renamedPath(
        path,
        options.history.renames,
        opened.meta?.range?.min ?? null,
        target.packFormats.data,
      );
      if (to !== null) {
        path = to;
        renamed = true;
      }
    }
    candidates.push({
      file,
      packPath: path,
      placement: placePackFile(path, places, context),
      ...(overlay === undefined ? {} : { overlay }),
      renamed,
    });
  }

  // One file a pack path: the overlay's over the base, the newer folder's over the older.
  const byPath = new Map<string, Candidate>();
  for (const candidate of candidates) {
    if (candidate.placement.place === 'left-out') {
      outcomes.push({
        ...base(candidate.file),
        outcome: 'left-out',
        reason: candidate.placement.reason,
      });
      continue;
    }
    const held = byPath.get(candidate.packPath);
    if (held === undefined) {
      byPath.set(candidate.packPath, candidate);
      continue;
    }
    const [winner, loser] = wins(candidate, held) ? [candidate, held] : [held, candidate];
    byPath.set(candidate.packPath, winner);
    const reason =
      loser.renamed && !winner.renamed
        ? leftOutReason('older-copy')
        : leftOutReason('overlay-replaced');
    outcomes.push({ ...base(loser.file), outcome: 'left-out', reason });
  }
  const winners = [...byPath.values()].sort((a, b) => a.packPath.localeCompare(b.packPath));
  renamedCount = winners.filter((candidate) => candidate.renamed).length;

  // Elements read, each id held once within an id space (ADR 0156 D1, D8): files of different
  // kinds share a name freely; a later file is kept only when its kind's spaces meet those of a
  // kind that took the id first.
  const pending: {
    candidate: Candidate;
    placement: Extract<Placement, { place: 'element' }>;
  }[] = [];
  const takenIds = new Map<string, string[]>();
  /** The kind that took `id` first in a space `kindId`'s spaces meet, or `undefined`. */
  const holderOf = (id: string, kindId: string): string | undefined => {
    const holders = takenIds.get(id);
    if (holders === undefined) return undefined;
    const spaces = spacesOf(kindId);
    return holders.find((held) => held === kindId || spacesMeet(spaces, spacesOf(held)));
  };
  const take = (id: string, kindId: string): void => {
    const holders = takenIds.get(id);
    if (holders === undefined) takenIds.set(id, [kindId]);
    else holders.push(kindId);
  };
  for (const candidate of winners) {
    const { placement } = candidate;
    if (placement.place === 'kept') {
      outcomes.push({
        ...base(candidate.file),
        outcome: 'kept',
        layer: placement.layer,
        keptPath: candidate.packPath,
        reason: placement.reason,
        ...overlayOf(candidate),
      });
      continue;
    }
    if (placement.place !== 'element') continue;
    const id = `${placement.namespace}:${placement.idPath}`;
    const holder = holderOf(id, placement.kind.kindId);
    if (holder !== undefined) {
      outcomes.push({
        ...base(candidate.file),
        outcome: 'kept',
        layer: placement.kind.root === 'assets' ? 'resourcepack' : 'datapack',
        keptPath: candidate.packPath,
        reason: sameNameReason(holder),
        wouldBe: { kindId: placement.kind.kindId, id: id as ResourceLocation },
        ...overlayOf(candidate),
      });
      continue;
    }
    take(id, placement.kind.kindId);
    pending.push({ candidate, placement });
  }

  const elements: ElementOutcome[] = [];
  const keptOfRead: KeptOutcome[] = [];
  await eachLimited(pending, options.concurrency ?? 16, async ({ candidate, placement }) => {
    const { kind } = placement;
    const id = `${placement.namespace}:${placement.idPath}` as ResourceLocation;
    const keep = (reason: KeptReason, data?: Json): void => {
      keptOfRead.push({
        ...base(candidate.file),
        outcome: 'kept',
        layer: kind.root === 'assets' ? 'resourcepack' : 'datapack',
        keptPath: candidate.packPath,
        reason,
        wouldBe: { kindId: kind.kindId, id, ...(data === undefined ? {} : { data }) },
        ...overlayOf(candidate),
      });
    };
    const element = (data: Json | undefined, notes?: ReadNotes): ElementOutcome => ({
      ...base(candidate.file),
      outcome: 'element',
      kindId: kind.kindId,
      id,
      ...(data === undefined ? {} : { data }),
      ...(placement.role === undefined ? {} : { role: placement.role }),
      packPath: candidate.packPath,
      group: placement.group,
      ...(notes === undefined || Object.keys(notes).length === 0 ? {} : { notes }),
      ...overlayOf(candidate),
      ...(candidate.renamed ? { renamed: true as const } : {}),
    });
    if (kind.binary) {
      if (options.importStructure === undefined) {
        elements.push(element(undefined));
        return;
      }
      let data: Json | null = null;
      try {
        data = await options.importStructure(await read(candidate.file.path), target);
      } catch {
        data = null;
      }
      if (data === null) keep(keptReason('cannot-read'));
      else elements.push(element(data));
      return;
    }
    let bytes: Uint8Array;
    try {
      bytes = await read(candidate.file.path);
    } catch {
      keep(keptReason('cannot-read'));
      return;
    }
    if (kind.extension === '.json' || kind.extension.endsWith('.json')) {
      const parsed = readJsonFile(bytes);
      if (!parsed.ok) {
        keep(keptReason('not-json'));
        return;
      }
      const notes: { -readonly [key in keyof ReadNotes]: ReadNotes[key] } = {};
      if (parsed.comments) notes.comments = true;
      if (parsed.duplicateKeys > 0) notes.duplicateKeys = parsed.duplicateKeys;
      elements.push(element(parsed.value, notes));
      return;
    }
    if (holdsLines(kindsById.get(kind.kindId))) {
      elements.push(element({ lines: linesOf(bytes) }));
      return;
    }
    keep(keptReason('cannot-read'));
  });

  // The pack's own namespaces: a mod's ids, and every namespace with more than shared lists
  // (tags, language files, the sound events) in it.
  const own = new Set(opened.ownNamespaces ?? []);
  for (const candidate of winners) {
    const { placement } = candidate;
    if (placement.place === 'element' && !isSharedKind(placement.kind)) {
      own.add(placement.namespace);
    } else if (placement.place === 'asset') own.add(placement.namespace);
  }
  own.delete(MINECRAFT_NAMESPACE);
  const counts = new Map<string, number>();
  for (const candidate of winners) {
    const { placement } = candidate;
    const namespace =
      placement.place === 'element' || placement.place === 'asset' ? placement.namespace : null;
    if (namespace !== null && own.has(namespace)) {
      counts.set(namespace, (counts.get(namespace) ?? 0) + 1);
    }
  }
  const mainNamespace =
    [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ??
    (own.size > 0 ? ([...own].sort()[0] as string) : null);
  const pictureNamespace = mainNamespace ?? MINECRAFT_NAMESPACE;

  // pack.mcmeta and pack.png.
  for (const candidate of winners) {
    const { placement } = candidate;
    if (placement.place === 'pack-picture') {
      outcomes.push({
        ...base(candidate.file),
        outcome: 'asset',
        namespace: pictureNamespace,
        assetPath: PACK_PICTURE_FILE,
        role: 'pack-picture',
        packPath: candidate.packPath,
        group: 'pack',
      });
    } else if (placement.place === 'pack-meta' && places.packMetaKindId !== null) {
      const kindId = places.packMetaKindId;
      let data: Json | null = opened.meta?.json ?? null;
      if (data === null) {
        try {
          const parsed = readJsonFile(await read(candidate.file.path));
          data = parsed.ok ? parsed.value : null;
        } catch {
          data = null;
        }
      }
      // The pack settings' id is free in its own space (ADR 0156 D8).
      const idPath = freePath(
        'pack',
        (path) => holderOf(`${pictureNamespace}:${path}`, kindId) !== undefined,
      );
      const id = `${pictureNamespace}:${idPath}` as ResourceLocation;
      take(id, kindId);
      if (data === null || !isObject(data)) {
        outcomes.push({
          ...base(candidate.file),
          outcome: 'kept',
          layer: rootLayer,
          keptPath: PACK_META_FILE,
          reason: keptReason('not-json'),
        });
        continue;
      }
      elements.push({
        ...base(candidate.file),
        outcome: 'element',
        kindId,
        id,
        data: withoutOverlays(data, laidOver),
        packPath: PACK_META_FILE,
        group: 'pack',
      });
    }
  }

  // D6: each element checked against MSM's schemas, when a validator is given.
  const scratch = scratchProject(elements);
  const checked: ElementOutcome[] = [];
  const olderPack = choice.why === 'older';
  for (const outcome of elements) {
    const kind = kindsById.get(outcome.kindId);
    if (options.validate === undefined || kind === undefined || outcome.data === undefined) {
      checked.push(outcome);
      continue;
    }
    const element = scratchElement(outcome);
    const problems = element === null ? [] : options.validate(element, kind, scratch);
    const verdict = verdictOfProblems(
      problems,
      outcome.data,
      idNamespace(outcome.id),
      kindWordsOf(outcome.kindId),
      olderPack,
    );
    if (verdict.verdict === 'clean') checked.push(outcome);
    else if (verdict.verdict === 'unknown-fields') {
      checked.push({
        ...outcome,
        notes: {
          ...outcome.notes,
          unknownFields: { fields: verdict.fields, words: verdict.words },
        },
      });
    } else {
      keptOfRead.push({
        path: outcome.path,
        size: outcome.size,
        outcome: 'kept',
        layer: outcome.packPath.startsWith('assets/') ? 'resourcepack' : 'datapack',
        keptPath: outcome.packPath,
        reason: verdict.reason,
        wouldBe: { kindId: outcome.kindId, id: outcome.id, data: outcome.data },
        ...(outcome.overlay === undefined ? {} : { overlay: outcome.overlay }),
      });
    }
  }

  // What each file changes: Minecraft's (ADR 0150's classification), or another mod's.
  const changesProject = scratchProject(checked);
  const listing = options.minecraftListing ?? null;
  const changeOf = (namespace: string, packPath: string): BringInChange | undefined => {
    if (namespace === MINECRAFT_NAMESPACE) {
      const how =
        minecraftChangeOf(changesProject, packPath, listing, places.minecraft) ??
        (listing === null ? 'replaces' : null);
      return how === null ? undefined : { of: 'minecraft', how };
    }
    return own.has(namespace) ? undefined : { of: 'other-mod', namespace };
  };
  for (const outcome of checked) {
    if (outcome.kindId === places.packMetaKindId) {
      outcomes.push(outcome);
      continue;
    }
    const changes = changeOf(idNamespace(outcome.id), outcome.packPath);
    outcomes.push(changes === undefined ? outcome : { ...outcome, changes });
  }
  for (const candidate of winners) {
    const { placement } = candidate;
    if (placement.place !== 'asset') continue;
    const changes = changeOf(placement.namespace, candidate.packPath);
    outcomes.push({
      ...base(candidate.file),
      outcome: 'asset',
      namespace: placement.namespace,
      assetPath: placement.assetPath,
      role: placement.role,
      packPath: candidate.packPath,
      group: placement.group,
      ...(changes === undefined ? {} : { changes }),
      ...overlayOf(candidate),
    });
  }
  outcomes.push(...keptOfRead);
  for (const file of opened.junk ?? []) {
    outcomes.push({ ...base(file), outcome: 'left-out', reason: leftOutReason('junk') });
  }
  for (const file of opened.outside ?? []) {
    outcomes.push({ ...base(file), outcome: 'left-out', reason: leftOutReason('outside') });
  }
  outcomes.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const namespaces = new Set<string>();
  for (const outcome of outcomes) {
    if (outcome.outcome === 'element') namespaces.add(idNamespace(outcome.id));
    else if (outcome.outcome === 'asset') namespaces.add(outcome.namespace);
  }
  return {
    kind: opened.kind,
    target: choice,
    files: outcomes,
    namespaces: [...namespaces].sort(),
    mainNamespace,
    overlays: { laidOver, kept: keptOverlays },
    renamed: renamedCount,
    validated: options.validate !== undefined,
  };
}

function base(file: BringInFile): OutcomeBase {
  return { path: file.path, size: file.size };
}

function overlayOf(candidate: Candidate): { overlay?: string } {
  return candidate.overlay === undefined ? {} : { overlay: candidate.overlay.directory };
}

function idNamespace(id: string): string {
  return id.slice(0, id.indexOf(':'));
}

/** `pack.mcmeta`'s data with the overlays laid over taken out of its entries. */
function withoutOverlays(data: { [key: string]: Json }, laidOver: readonly string[]): Json {
  const copy = structuredClone(data);
  const overlays = copy.overlays;
  if (laidOver.length === 0 || !isObject(overlays) || !Array.isArray(overlays.entries)) return copy;
  overlays.entries = overlays.entries.filter(
    (entry) => !(isObject(entry) && laidOver.includes(String(entry.directory))),
  );
  return copy;
}

/** The element of an outcome, or `null` when its id is not one core accepts. */
function scratchElement(outcome: ElementOutcome): Element | null {
  try {
    return createElement({
      id: outcome.id,
      kind: outcome.kindId,
      data: structuredClone(outcome.data ?? {}),
      now: () => '1970-01-01T00:00:00.000Z',
    });
  } catch {
    return null;
  }
}

/** A project holding the outcomes' elements, for the registries and the classification. */
function scratchProject(outcomes: readonly ElementOutcome[]): Project {
  const project = createEmptyProject('bring-in');
  const byNamespace = new Map<string, Element[]>();
  for (const outcome of outcomes) {
    const element = scratchElement(outcome);
    if (element === null) continue;
    const namespace = idNamespace(outcome.id);
    const list = byNamespace.get(namespace) ?? [];
    list.push(element);
    byNamespace.set(namespace, list);
  }
  project.namespaces = [...byNamespace]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, elements]) => ({
      name,
      elements: elements.sort((a, b) => a.id.localeCompare(b.id)),
      assets: [],
    }));
  return project;
}

/**
 * A {@link ValidateElement} over the app's schema context for the chosen target, as Things to
 * fix validates (the kind's hidden paths left out): the census's check (B1237).
 */
export function schemaValidator(
  schema: Pick<SchemaContext, 'schemaIndex' | 'registries'>,
): ValidateElement {
  return (element, kind, project) => {
    let node: ReturnType<SchemaContext['schemaIndex']['resolveSchemaRef']>;
    try {
      node = schema.schemaIndex.resolveSchemaRef(kind.schema);
    } catch {
      return [];
    }
    const hidden = kind.hiddenPaths ?? [];
    return validateJson(element.data, node, {
      registries: schema.registries(project, kind.id),
    }).filter(
      (problem) => !hidden.some((h) => problem.path === h || problem.path.startsWith(`${h}/`)),
    );
  };
}

/** The structure importer of the app (`importStructureFile` with the target's data version). */
export const bringInStructureImporter: BringInStructureImporter = (bytes, target) => {
  const result = importStructureFile({ name: 'bring-in.nbt', bytes }, MINECRAFT_NAMESPACE, 'nbt', {
    targetDataVersion: target.dataVersion,
  });
  return result.elements[0]?.data ?? null;
};
