/**
 * A Bedrock pack in the Bring in dialog (ADR 0151 R4, B1344): the lists and words the window
 * reads first ({@link readBedrockPacks}, the files `bedrockFilesToRead` names), and B1260's
 * `BedrockPlan` turned into the dialog's own `BringInPlan` ({@link bedrockBringInPlan}), so B1246's
 * writer, **Add to my open mod** and **What this mod does** take a Bedrock pack as any pack:
 *
 * - each picture is an asset at its Java place (a TGA marked to be turned into a PNG), each
 *   flipbook an animation sidecar MSM writes, each Ogg sound an asset;
 * - the sound events of a namespace are one element of the sound events' kind (`sounds.json`),
 *   with the names Bedrock gave them (B1318: `ns:a.b` for an event once `ns:a/b`);
 * - each language's words are one element of the language kind in the mod's main namespace;
 * - the pack's name and description are the pack settings, its icon the pack picture (a TGA icon
 *   turned into a PNG like the other pictures, B1353);
 * - in a Bedrock project (ADR 0160 D4, B1439; the review's default, since a new mod from a
 *   Bedrock pack is a Bedrock project) every file taken whole is a Bedrock file of your own: its
 *   text read here and given as an `msm:bedrock_file` element, a structure copied by the kept
 *   route; the record read from the manifests goes into the new mod's settings
 *   ({@link bedrockProjectSettings}), and **Add to my open mod** into a Java mod lists them and
 *   leaves them out ({@link planForEdition}).
 *
 * Every Java place comes from the target's folders through `placePackFile`, never typed here.
 * Pure but for the injected reader.
 *
 * @packageDocumentation
 */

import { isResourceLocation, type Json, type ResourceLocation } from '@msm/core';
import { EDITION_SETTING } from '@msm/core/edition';
import { checkOwnFile } from '@msm/exporters/bedrock-addon';
import {
  type BedrockLang,
  bedrockFileText,
  bedrockPackFile,
  readBedrockFlipbooks,
  readBedrockLangBytes,
  readBedrockManifest,
  readBedrockSoundDefinitions,
  readBedrockTextureList,
} from '@msm/interop';
import type { BedrockAddonFacts, ElementKind, ProjectEdition, TargetFacts } from '@msm/plugin-api';
import { BEDROCK_EXPORT_RECORD_SETTING } from '../../../../shared/bedrock-export';
import type { BringInBedrock, BringInOpened, BringInPlatform } from '../../../../shared/bring-in';
import { MINECRAFT_NAMESPACE, type MinecraftListing } from '../../minecraft-files/catalogue';
import { namespaceFromFolderName } from '../../session/element-defaults';
import { type PackFilesRead, readPackFiles } from '../add-to-mod';
import { groupOfElement } from '../groups';
import { readJsonFile } from '../lenient-json';
import type {
  AssetOutcome,
  BringInPlan,
  ElementOutcome,
  FileOutcome,
  LeftOutOutcome,
  ReadPackFile,
} from '../map';
import {
  type BringInPlaces,
  bringInPlaces,
  PACK_META_FILE,
  PACK_PICTURE_FILE,
  placePackFile,
} from '../places';
import type { TargetChoice } from '../versions';
import {
  type BedrockPackRead,
  type BedrockPlan,
  type BedrockRecordRead,
  bedrockFilesToRead,
  placeBedrockPacks,
} from './places';
import { type BedrockReport, bedrockReport } from './report';

/** The pack a path is in: the deepest folder that holds it. */
function packFolderOf(path: string, bedrock: BringInBedrock): string | null {
  let best: string | null = null;
  for (const pack of bedrock.packs) {
    if (path.startsWith(pack.folder) && (best === null || pack.folder.length > best.length)) {
      best = pack.folder;
    }
  }
  return best;
}

/**
 * Reads and parses each pack's lists and language files (`bedrockFilesToRead`) through `read`,
 * all asked at once so they go to main in batches. A file that cannot be read or parsed is
 * passed over: its pictures, sounds or words are then placed without it or left out by name.
 */
export async function readBedrockPacks(
  entries: readonly { path: string }[],
  bedrock: BringInBedrock,
  facts: BedrockAddonFacts,
  read: ReadPackFile,
  onRead?: () => void,
  manifests = false,
): Promise<Record<string, BedrockPackRead>> {
  const out: Record<string, BedrockPackRead> = {};
  const comment = facts.reading?.langComment ?? '';
  const json = (bytes: Uint8Array): Json | null => {
    const parsed = readJsonFile(bytes);
    return parsed.ok ? parsed.value : null;
  };
  // A Bedrock project's record comes from each pack's manifest (ADR 0160 D4, B1439).
  const listed = new Set(entries.map((entry) => entry.path));
  const manifestPaths = manifests
    ? bedrock.packs
        .map((pack) => `${pack.folder}${facts.paths.manifest}`)
        .filter((path) => listed.has(path))
    : [];
  await Promise.all(
    manifestPaths.map(async (path) => {
      const folder = path.slice(0, path.length - facts.paths.manifest.length);
      try {
        const answer = readBedrockManifest(await read(path));
        if (answer.ok) {
          const into = out[folder] ?? {};
          into.manifest = answer.manifest;
          out[folder] = into;
        }
      } catch {
        // A manifest MSM cannot read: the first export makes a new record.
      } finally {
        onRead?.();
      }
    }),
  );
  await Promise.all(
    bedrockFilesToRead(entries, bedrock, facts).map(async (path) => {
      const folder = packFolderOf(path, bedrock);
      if (folder === null) return;
      const inPack = path.slice(folder.length);
      let bytes: Uint8Array;
      try {
        bytes = await read(path);
      } catch {
        return;
      } finally {
        onRead?.();
      }
      const into = out[folder] ?? {};
      out[folder] = into;
      const file = bedrockPackFile(inPack, facts, false);
      try {
        if (file.role === 'language') {
          const languages = (into.languages ?? {}) as Record<string, BedrockLang>;
          languages[inPack] = readBedrockLangBytes(bytes, comment);
          into.languages = languages;
          return;
        }
        const value = json(bytes);
        if (value === null) return;
        if (file.role === 'texture-list') {
          into[file.list === 'item' ? 'items' : 'terrain'] = readBedrockTextureList(value, facts);
        } else if (file.role === 'flipbook-list') {
          into.flipbooks = readBedrockFlipbooks(value, facts);
        } else if (file.role === 'sound-definitions') {
          into.sounds = readBedrockSoundDefinitions(value);
        }
      } catch {
        // A list MSM cannot read: placed without it.
      }
    }),
  );
  return out;
}

/** What {@link bedrockBringInPlan} is given. */
export interface BedrockBringInInput {
  /** Every file of what was opened, with its size (`BringInOpened.entries`). */
  readonly entries: readonly { readonly path: string; readonly size: number }[];
  readonly bedrock: BringInBedrock;
  readonly facts: BedrockAddonFacts;
  /** B1260's places of the packs' files. */
  readonly plan: BedrockPlan;
  /** The places of the kinds on the version it comes in on (`bringInPlaces`). */
  readonly places: BringInPlaces;
  readonly target: TargetChoice;
  /** The namespace the plan placed the mod's own things in. */
  readonly namespace: string;
  /**
   * In a Bedrock project, the whole text of each file the plan takes as an element, by its path
   * in what was opened ({@link readOwnTexts}); a file without one is not brought in.
   */
  readonly texts?: ReadonlyMap<string, string>;
}

/** The kind of a Bedrock file of your own (`@msm/plugin-bedrock`'s, ADR 0160 D4). */
export const BEDROCK_FILE_KIND = 'msm:bedrock_file';

/** The folder below a namespace's assets that the add-on's kept route reads (`kept/bedrock/`). */
const KEPT_BEDROCK = 'kept/bedrock';

/**
 * The id of a Bedrock file of your own made from its path in its pack: lower case, its last
 * ending off, characters a name does not take as `_`, `_2` on when another file has it.
 */
export function ownFileId(namespace: string, path: string, taken: Set<string>): ResourceLocation {
  const slash = path.lastIndexOf('/');
  const dot = path.lastIndexOf('.');
  const bare = dot > slash + 1 ? path.slice(0, dot) : path;
  const clean = bare
    .toLowerCase()
    .split('/')
    .map((part) => part.replace(/[^a-z0-9_.-]/g, '_'))
    .filter((part) => part !== '' && part !== '.' && part !== '..')
    .join('/');
  const base = clean !== '' && isResourceLocation(`${namespace}:${clean}`) ? clean : 'file';
  let id = `${namespace}:${base}`;
  for (let n = 2; taken.has(id); n += 1) id = `${namespace}:${base}_${n}`;
  taken.add(id);
  return id as ResourceLocation;
}

/** The version a Bedrock pack comes in on: the default one (a Bedrock pack names no Java version). */
export function bedrockTargetChoice(targetId: string, mcVersion: string): TargetChoice {
  return {
    targetId,
    mcVersion,
    why: 'covers',
    covered: [targetId],
    madeFor: null,
    renames: false,
  };
}

/** The pack's text of a sidecar MSM writes: two spaces, sorted keys, a last line feed. */
function jsonText(value: Json): string {
  const sorted = (each: Json): Json => {
    if (Array.isArray(each)) return each.map(sorted);
    if (typeof each !== 'object' || each === null) return each;
    return Object.fromEntries(
      Object.keys(each)
        .sort()
        .map((key) => [key, sorted(each[key] as Json)]),
    );
  };
  return `${JSON.stringify(sorted(value), null, 2)}\n`;
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The dialog's plan of a Bedrock pack, from B1260's places (ADR 0151 R4). Pure. */
export function bedrockBringInPlan(input: BedrockBringInInput): BringInPlan {
  const { plan, places } = input;
  const resource = places.minecraft.resource;
  const sizes = new Map(input.entries.map((entry) => [entry.path, entry.size]));
  const sizeOf = (path: string): number => sizes.get(path) ?? 0;
  const files: FileOutcome[] = [];
  const minecraftChange = { of: 'minecraft', how: 'replaces' } as const;
  const asset = (
    from: string,
    namespace: string,
    assetPath: string,
    role: AssetOutcome['role'],
    group: AssetOutcome['group'],
    extra: Partial<Pick<AssetOutcome, 'convert' | 'text'>> = {},
  ): AssetOutcome => ({
    path: from,
    size: extra.text === undefined ? sizeOf(from) : extra.text.length,
    outcome: 'asset',
    namespace,
    assetPath,
    role,
    packPath: `assets/${namespace}/${assetPath}`,
    group,
    ...(namespace === MINECRAFT_NAMESPACE ? { changes: minecraftChange } : {}),
    ...extra,
  });

  for (const picture of plan.pictures) {
    files.push(
      asset(
        picture.from,
        picture.namespace,
        picture.assetPath,
        'texture',
        'pictures',
        picture.convert ? { convert: 'tga-to-png' } : {},
      ),
    );
  }
  for (const animation of plan.animations) {
    files.push(
      asset(
        `${animation.from}#${animation.namespace}/${animation.assetPath}`,
        animation.namespace,
        animation.assetPath,
        'texture-meta',
        'pictures',
        { text: jsonText(animation.json) },
      ),
    );
  }
  for (const sound of plan.sounds) {
    files.push(asset(sound.from, sound.namespace, sound.assetPath, 'file', 'sounds'));
  }

  // The mod's main namespace: the one most of its own things are in.
  const counts = new Map<string, number>();
  for (const outcome of files) {
    if (outcome.outcome !== 'asset' || outcome.namespace === MINECRAFT_NAMESPACE) continue;
    counts.set(outcome.namespace, (counts.get(outcome.namespace) ?? 0) + 1);
  }
  for (const event of plan.soundEvents) {
    if (event.namespace === MINECRAFT_NAMESPACE) continue;
    counts.set(event.namespace, (counts.get(event.namespace) ?? 0) + 1);
  }
  const main =
    [...counts].sort((a, b) => b[1] - a[1] || compare(a[0], b[0]))[0]?.[0] ?? input.namespace;

  /** An element at the place the target's folders give `packPath`, or `null` when none does. */
  const element = (
    from: string,
    packPath: string,
    data: Json,
    role: 'language' | 'sound-event',
  ): ElementOutcome | null => {
    const placed = placePackFile(packPath, places, { isMod: false, rootLayer: 'resourcepack' });
    if (placed.place !== 'element') return null;
    return {
      path: from,
      size: sizeOf(from),
      outcome: 'element',
      kindId: placed.kind.kindId,
      id: `${placed.namespace}:${placed.idPath}` as ResourceLocation,
      data,
      role,
      packPath,
      group: placed.group,
      ...(placed.namespace === MINECRAFT_NAMESPACE
        ? { changes: { of: 'minecraft', how: 'by-key' } as const }
        : {}),
    };
  };

  // The sound events, one element a namespace, with the first Bedrock list's path as its file.
  const events = new Map<string, { from: string; data: Record<string, Json> }>();
  for (const event of plan.soundEvents) {
    const held = events.get(event.namespace) ?? { from: '', data: {} };
    held.data[event.path] = event.definition;
    events.set(event.namespace, held);
  }
  const definitionsFrom = (namespace: string): string => {
    const sound = plan.sounds.find((each) => each.namespace === namespace) ?? plan.sounds[0];
    const folder = sound === undefined ? null : packFolderOf(sound.from, input.bedrock);
    return `${folder ?? ''}${input.facts.paths.resources.soundDefinitions}`;
  };
  for (const [namespace, held] of [...events].sort((a, b) => compare(a[0], b[0]))) {
    const made = element(
      definitionsFrom(namespace),
      `assets/${namespace}/${resource.sounds_file}`,
      held.data,
      'sound-event',
    );
    if (made !== null) files.push(made);
  }

  // The words, one element a language in the main namespace (two packs' lines joined, the first wins).
  const languageKind = places.minecraft.kinds.find(
    (kind) => kind.root === 'assets' && kind.folder === resource.lang,
  );
  const words = new Map<string, { from: string; lines: Record<string, string> }>();
  for (const language of plan.words) {
    const held = words.get(language.locale) ?? { from: language.from, lines: {} };
    for (const [key, text] of Object.entries(language.lines)) held.lines[key] ??= text;
    words.set(language.locale, held);
  }
  if (languageKind !== undefined) {
    for (const [locale, held] of [...words].sort((a, b) => compare(a[0], b[0]))) {
      const lines = Object.fromEntries(
        Object.keys(held.lines)
          .sort(compare)
          .map((key) => [key, held.lines[key] as string]),
      );
      const made = element(
        held.from,
        `assets/${main}/${resource.lang}/${locale}${languageKind.extension}`,
        lines,
        'language',
      );
      if (made !== null) files.push(made);
    }
  }

  // The pack settings from the pack's name and description, and its icon as the pack picture.
  const firstPack =
    plan.packPicture === null ? null : packFolderOf(plan.packPicture, input.bedrock);
  const manifestFrom = `${firstPack ?? input.bedrock.packs[0]?.folder ?? ''}${input.facts.paths.manifest}`;
  if (places.packMetaKindId !== null) {
    files.push({
      path: manifestFrom,
      size: sizeOf(manifestFrom),
      outcome: 'element',
      kindId: places.packMetaKindId,
      id: `${main}:pack` as ResourceLocation,
      data: { pack: { description: plan.packDescription ?? plan.packName ?? '' } },
      packPath: PACK_META_FILE,
      group: 'pack',
    });
  }
  if (plan.packPicture !== null) {
    files.push({
      ...asset(
        plan.packPicture,
        main,
        PACK_PICTURE_FILE,
        'pack-picture',
        'pack',
        plan.packPictureConvert ? { convert: 'tga-to-png' } : {},
      ),
      packPath: PACK_PICTURE_FILE,
    });
  }

  // In a Bedrock project, the files taken whole (ADR 0160 D4): text an element, a structure kept.
  const ids = new Set<string>();
  for (const own of plan.own) {
    if (own.kept) {
      files.push({
        ...asset(own.from, main, `${KEPT_BEDROCK}/${own.pack}/${own.path}`, 'file', 'other'),
        packPath: own.path,
      });
      continue;
    }
    const text = input.texts?.get(own.from);
    if (text === undefined) continue;
    files.push({
      path: own.from,
      size: sizeOf(own.from),
      outcome: 'element',
      kindId: BEDROCK_FILE_KIND,
      id: ownFileId(main, own.path, ids),
      data: { pack: own.pack, path: own.path, text },
      packPath: own.path,
      group: groupOfElement(BEDROCK_FILE_KIND),
    });
  }

  files.sort((a, b) => compare(a.path, b.path));
  const namespaces = new Set<string>();
  for (const outcome of files) {
    if (outcome.outcome === 'asset') namespaces.add(outcome.namespace);
    else if (outcome.outcome === 'element') {
      namespaces.add(outcome.id.slice(0, outcome.id.indexOf(':')));
    }
  }
  namespaces.add(main);
  return {
    kind: 'bedrock-pack',
    target: input.target,
    files,
    namespaces: [...namespaces].sort(),
    mainNamespace: main,
    overlays: { laidOver: [], kept: [] },
    renamed: 0,
    validated: false,
  };
}

/** The words of a file the window could not read for a Bedrock project. */
export const BEDROCK_NOT_READ_WORDS = 'MCSuperMods could not read this file.';

/**
 * In a Bedrock project, reads the whole text of each file the plan takes as an element (ADR 0160
 * D4): text that is UTF-8 and encodes back to the same bytes, which the add-on's own check of a
 * file of your own passes (JSON Bedrock reads, its identifiers, its size). A file that is not
 * such text, or that the check refuses, leaves the plan's files taken whole for its left-out
 * lines, with the check's words. `onRead` counts the files read.
 */
export async function readOwnTexts(
  plan: BedrockPlan,
  read: ReadPackFile,
  facts: BedrockAddonFacts,
  onRead?: () => void,
): Promise<Map<string, string>> {
  const answers = await Promise.all(
    plan.own.map(
      async (
        own,
      ): Promise<
        { text: string } | { reason: 'own-file' | 'not-text'; detail?: string } | null
      > => {
        if (own.kept) return null;
        let bytes: Uint8Array;
        try {
          bytes = await read(own.from);
        } catch {
          return { reason: 'own-file', detail: BEDROCK_NOT_READ_WORDS };
        } finally {
          onRead?.();
        }
        const text = bedrockFileText(bytes);
        if (text === null) return { reason: 'not-text' };
        const check = checkOwnFile({ pack: own.pack, path: own.path, text }, facts);
        return check.ok ? { text } : { reason: 'own-file', detail: check.line.words };
      },
    ),
  );
  const texts = new Map<string, string>();
  const kept: BedrockPlan['own'] = [];
  plan.own.forEach((own, index) => {
    const answer = answers[index];
    if (answer === null || answer === undefined) kept.push(own);
    else if ('text' in answer) {
      texts.set(own.from, answer.text);
      kept.push(own);
    } else {
      plan.leftOut.push({
        from: own.from,
        reason: answer.reason,
        ...(answer.detail === undefined ? {} : { detail: answer.detail }),
      });
    }
  });
  plan.own = kept;
  return texts;
}

/** The add-on record as the project's settings value keeps it (the exporter's `recordJson`). */
function recordJson(record: BedrockRecordRead): Json {
  return {
    uuids: {
      behaviour: record.uuids.behaviour,
      behaviourData: record.uuids.behaviourData,
      resources: record.uuids.resources,
      resourcesModule: record.uuids.resourcesModule,
    },
    version: [...record.version],
  };
}

/**
 * The settings of a new mod made from a Bedrock pack (ADR 0160 D4): a Bedrock project
 * (`msm.edition`), with the add-on record read from the pack's manifests (`msm.bedrock`), so its
 * next export replaces the packs in Bedrock; `undefined` for a pack placed for a Java mod.
 */
export function bedrockProjectSettings(
  card: Pick<BedrockReviewCard, 'plan'> | undefined,
): Record<string, Json> | undefined {
  if (card === undefined || card.plan.edition !== 'bedrock') return undefined;
  const record = card.plan.record;
  return {
    [EDITION_SETTING]: 'bedrock',
    ...(record === null ? {} : { [BEDROCK_EXPORT_RECORD_SETTING]: recordJson(record) }),
  };
}

/** The words of a Bedrock file of your own that a Java mod does not take (R-h). */
export const BEDROCK_JAVA_MOD_WORDS =
  'Bedrock’s own, so a Java mod lists it and does not bring it in. The original stays with your mod.';

/**
 * The plan for the mod it goes into (ADR 0160 D4): a Bedrock or Both mod takes every file; a
 * Java mod keeps vetoable default R-h, each file taken whole (a Bedrock file of your own, a kept
 * structure) left out with {@link BEDROCK_JAVA_MOD_WORDS}.
 */
export function planForEdition(plan: BringInPlan, edition: ProjectEdition): BringInPlan {
  if (edition !== 'java') return plan;
  const prefix = `${KEPT_BEDROCK}/`;
  let changed = false;
  const files = plan.files.map((outcome): FileOutcome => {
    const own =
      (outcome.outcome === 'element' && outcome.kindId === BEDROCK_FILE_KIND) ||
      (outcome.outcome === 'asset' && outcome.assetPath.startsWith(prefix));
    if (!own) return outcome;
    changed = true;
    const left: LeftOutOutcome = {
      path: outcome.path,
      size: outcome.size,
      outcome: 'left-out',
      reason: { id: 'with-the-mod', words: BEDROCK_JAVA_MOD_WORDS },
    };
    return left;
  });
  return changed ? { ...plan, files } : plan;
}

/** The sentence when a Bedrock pack cannot be read for want of the version's facts. */
export const BEDROCK_NO_FACTS = 'This is a Bedrock pack, but MSM could not read it.';

/** A Bedrock pack's own card in the review: B1260's places and the review's groups. */
export interface BedrockReviewCard {
  readonly plan: BedrockPlan;
  readonly report: BedrockReport;
}

/** What {@link bedrockReviewParts} needs of the dialog (`BringInContext`'s members). */
export interface BedrockReviewSource {
  readonly kinds: readonly ElementKind[];
  readonly targets: readonly TargetFacts[];
  readonly defaultTargetId: string;
  loadBedrockFacts?(targetId: string): Promise<BedrockAddonFacts | null>;
  loadListing?(mcVersion: string): Promise<MinecraftListing | null>;
  /**
   * The edition of the mod it goes into (ADR 0160 D4). Absent: Bedrock, since a new mod from a
   * Bedrock pack is a Bedrock project; **Add to my open mod** into a Java mod then leaves the
   * files taken whole out ({@link planForEdition}).
   */
  readonly edition?: ProjectEdition;
  /** Makes a UUID for a pack the record lacks (tests pass their own). */
  readonly newUuid?: () => string;
}

/** The first pack's own name in its manifest when it is words, not a language key (`pack.name`). */
function manifestName(opened: Pick<BringInOpened, 'bedrock'>): string | null {
  for (const pack of opened.bedrock?.packs ?? []) {
    const name = pack.name.trim();
    if (name !== '' && !/^[a-z0-9_]+(\.[a-z0-9_]+)+$/i.test(name)) return name;
  }
  return null;
}

/** A Bedrock pack's name before its words are read: its manifest's, else the file's. */
export function bedrockNameOf(opened: Pick<BringInOpened, 'bedrock' | 'name'>): string {
  const own = manifestName(opened);
  if (own !== null) return own;
  const bare = opened.name.replace(/\.(zip|mcpack|mcaddon)$/i, '').trim();
  return bare === '' ? opened.name : bare;
}

/**
 * A Bedrock pack's plan and card (ADR 0151 R4): it comes in on the default version; its lists and
 * words are read (`onRead` counts them), its files placed with B1260's `placeBedrockPacks` (Java's
 * pictures matched from the user's own Minecraft when it is set up) and made the dialog's plan.
 * For a Bedrock project (the default, ADR 0160 D4) its manifests and the files taken whole are
 * read too.
 *
 * @throws Error With {@link BEDROCK_NO_FACTS} when the version has no Bedrock facts.
 */
export async function bedrockReviewParts(
  opened: BringInOpened,
  read: ReadPackFile,
  source: BedrockReviewSource,
  onRead?: () => void,
): Promise<{ plan: BringInPlan; bedrock: BedrockReviewCard }> {
  const bedrock = opened.bedrock;
  const target =
    source.targets.find((each) => each.id === source.defaultTargetId) ?? source.targets[0];
  const facts =
    bedrock === undefined || target === undefined
      ? null
      : await (source.loadBedrockFacts?.(target.id) ?? Promise.resolve(null)).catch(() => null);
  if (bedrock === undefined || target === undefined || facts === null) {
    throw new Error(BEDROCK_NO_FACTS);
  }
  const edition = source.edition ?? 'bedrock';
  const bedrockProject = edition !== 'java';
  const reads = await readBedrockPacks(
    opened.entries,
    bedrock,
    facts,
    read,
    onRead,
    bedrockProject,
  );
  const listing = await (source.loadListing?.(target.mcVersion) ?? Promise.resolve(null)).catch(
    () => null,
  );
  const namespace = namespaceFromFolderName(bedrockNameOf(opened));
  const placed = placeBedrockPacks({
    facts,
    entries: opened.entries,
    bedrock,
    read: reads,
    namespace,
    listing,
    edition,
    ...(source.newUuid === undefined ? {} : { newUuid: source.newUuid }),
  });
  const texts = bedrockProject ? await readOwnTexts(placed, read, facts, onRead) : undefined;
  const plan = bedrockBringInPlan({
    entries: opened.entries,
    bedrock,
    facts,
    plan: placed,
    places: await bringInPlaces(source.kinds, target),
    target: bedrockTargetChoice(target.id, target.mcVersion),
    namespace,
    ...(texts === undefined ? {} : { texts }),
  });
  return { plan, bedrock: { plan: placed, report: bedrockReport(placed) } };
}

/** Turns a TGA picture's bytes into a PNG's, or throws with one sentence. */
export type TgaToPng = (bytes: Uint8Array) => Uint8Array;

/**
 * The files **Add to my open mod** takes, by their paths in the plan: read from the pack through
 * main, a Bedrock TGA picture turned into a PNG by `toPng` and a sidecar MSM made given from its
 * text (ADR 0151 R4). Anything else is read as it is.
 */
export async function readPlanFiles(
  bringIn: Pick<BringInPlatform, 'read'>,
  handle: string,
  plan: Pick<BringInPlan, 'files'>,
  paths: readonly string[],
  toPng: TgaToPng,
): Promise<PackFilesRead> {
  const assets = new Map<string, AssetOutcome>();
  for (const outcome of plan.files) {
    if (
      outcome.outcome === 'asset' &&
      (outcome.text !== undefined || outcome.convert !== undefined)
    )
      assets.set(outcome.path, outcome);
  }
  if (assets.size === 0) return readPackFiles(bringIn, handle, paths);
  const files = new Map<string, Uint8Array>();
  const failed: { path: string; message: string }[] = [];
  const fromPack: string[] = [];
  for (const path of paths) {
    const made = assets.get(path)?.text;
    if (made === undefined) fromPack.push(path);
    else files.set(path, new TextEncoder().encode(made));
  }
  const read = await readPackFiles(bringIn, handle, fromPack);
  failed.push(...read.failed);
  for (const [path, bytes] of read.files) {
    if (assets.get(path)?.convert !== 'tga-to-png') {
      files.set(path, bytes);
      continue;
    }
    try {
      files.set(path, toPng(bytes));
    } catch (error) {
      failed.push({
        path,
        message: error instanceof Error ? error.message : 'MSM could not read this TGA picture.',
      });
    }
  }
  return { files, failed };
}
