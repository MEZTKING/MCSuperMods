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
 *   turned into a PNG like the other pictures, B1353).
 *
 * Every Java place comes from the target's folders through `placePackFile`, never typed here.
 * Pure but for the injected reader.
 *
 * @packageDocumentation
 */

import type { Json, ResourceLocation } from '@msm/core';
import {
  type BedrockLang,
  bedrockPackFile,
  readBedrockFlipbooks,
  readBedrockLangBytes,
  readBedrockSoundDefinitions,
  readBedrockTextureList,
} from '@msm/interop';
import type { BedrockAddonFacts, ElementKind, TargetFacts } from '@msm/plugin-api';
import type { BringInBedrock, BringInOpened, BringInPlatform } from '../../../../shared/bring-in';
import { MINECRAFT_NAMESPACE, type MinecraftListing } from '../../minecraft-files/catalogue';
import { namespaceFromFolderName } from '../../session/element-defaults';
import { type PackFilesRead, readPackFiles } from '../add-to-mod';
import { readJsonFile } from '../lenient-json';
import type { AssetOutcome, BringInPlan, ElementOutcome, FileOutcome, ReadPackFile } from '../map';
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
): Promise<Record<string, BedrockPackRead>> {
  const out: Record<string, BedrockPackRead> = {};
  const comment = facts.reading?.langComment ?? '';
  const json = (bytes: Uint8Array): Json | null => {
    const parsed = readJsonFile(bytes);
    return parsed.ok ? parsed.value : null;
  };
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
  const reads = await readBedrockPacks(opened.entries, bedrock, facts, read, onRead);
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
  });
  const plan = bedrockBringInPlan({
    entries: opened.entries,
    bedrock,
    facts,
    plan: placed,
    places: await bringInPlaces(source.kinds, target),
    target: bedrockTargetChoice(target.id, target.mcVersion),
    namespace,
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
