/**
 * Where each file of a Bedrock pack goes in a Java mod (ADR 0151 R4, B1260), with the names the
 * add-on writes with read in reverse (`./names.ts`, ADR 0155 D16):
 *
 * - **Pictures** below the facts' block, item and mob picture folders go to Java's picture of
 *   the same group and name when the user's own Minecraft has one (ADR 0150's jar listing:
 *   nothing is copied from it; the picture changes Minecraft's), else into the new mod's
 *   namespace. A TGA is marked to be turned into a PNG by main. Without a listing every picture
 *   goes into the mod and the review says Minecraft is not set up. A pack MSM exported names its
 *   namespace as the first folder below each picture folder, and gets it back.
 * - **Flipbooks** become the picture's Java animation sidecar where their fields map (the ticks a
 *   frame); the fields Java has none for are named.
 * - **The icon** (the facts' `pack_icon` as a PNG, or the same name in another picture form, a
 *   TGA marked to be turned into a PNG, B1353) becomes the pack picture: a resource pack's, else
 *   the first pack's, a PNG before a TGA.
 * - **Sounds:** the files Java plays (Ogg) come in with the sound events whose names are valid
 *   Java names; other forms (WAV, FSB) and events left with no file are left out by name.
 * - **Words:** each `.lang` file becomes the Java language of the locale the facts pair with its
 *   code, keys of the facts' thing forms in Java's key forms; the pack's name and description go
 *   to the pack settings.
 * - **Behaviour packs** are listed by part and not brought in; Bedrock's own files of a resource
 *   pack (models, mob looks, screens, particles) are left out with a reason.
 * - **In a Bedrock project** (ADR 0160 D4, amending R-h for Bedrock projects only; B1439): a
 *   behaviour pack's files and a resource pack's own files (models, mob looks, animations, the
 *   picture and sound lists) are Bedrock files of your own, whole: text as an element
 *   (`msm:bedrock_file`), a structure by the kept route (`kept/bedrock/<pack>/<path>`), each
 *   place checked by the add-on's own rule (`checkOwnFile`, `keptBedrockFiles`) so a file the
 *   export would refuse is left out here with the export's words; the record (the manifests'
 *   UUIDs and version) is read from the manifests. Pictures, sounds and words come in as above.
 *
 * Pure: the window reads the lists and words (`bedrockFilesToRead`) and passes them in.
 *
 * @packageDocumentation
 */

import { isResourceLocation } from '@msm/core';
import { checkOwnFile, keptBedrockFiles } from '@msm/exporters/bedrock-addon';
import {
  type BedrockFlipbook,
  type BedrockLang,
  type BedrockPackFile,
  type BedrockPackManifest,
  type BedrockPictureFolder,
  type BedrockSoundDefinitions,
  type BedrockTextureList,
  bedrockPackFile,
  bedrockShortNames,
  isBedrockBinaryFile,
} from '@msm/interop';
import type { BedrockAddonFacts, BedrockPack, Json, ProjectEdition } from '@msm/plugin-api';
import type { BringInBedrock, BringInBedrockPack } from '../../../../shared/bring-in';
import { MINECRAFT_NAMESPACE, type MinecraftListing } from '../../minecraft-files/catalogue';
import {
  javaKeyOf,
  javaLocaleOf,
  javaSoundEventOf,
  madeByMsm,
  readingOf,
  splitMsmName,
} from './names';

/** Java's asset folders for pictures and sounds (two of `EXPORTED_ASSET_FOLDERS`). */
export const JAVA_TEXTURES_FOLDER = 'textures';
export const JAVA_SOUNDS_FOLDER = 'sounds';

/** Why a file of a Bedrock pack does not come in. */
export type BedrockLeftOutReason =
  /** A sound Java does not play (WAV, FSB). */
  | 'sound-form'
  /** A sound event none of whose files Java plays. */
  | 'no-sound-file'
  /** A language Java has no locale for. */
  | 'no-locale'
  /** Words naming Bedrock's own things, which MSM cannot match to Java's yet. */
  | 'own-name'
  /** Bedrock's own file, which Java has nothing to read (a model, a mob's look, a screen). */
  | 'bedrock-only'
  /** A name Java does not allow. */
  | 'bad-name'
  /** Another file of the pack goes to the same place. */
  | 'same-place'
  /** A flipbook for a picture the pack does not have. */
  | 'no-picture'
  /** A pack of another kind (a skin pack, a world template). */
  | 'other-pack'
  /** A file of the add-on outside its packs. */
  | 'outside'
  /** A `.mcpack` main could not open (its own sentence). */
  | 'refused'
  /** In a Bedrock project: a file the add-on does not take as a file of your own (its words). */
  | 'own-file'
  /** In a Bedrock project: a file that is not text MCSuperMods can give back byte for byte. */
  | 'not-text';

/** A picture's group in the review. */
export type BedrockPictureGroup = 'blocks' | 'items' | 'mobs';

/** A picture placed. */
export interface BedrockPicturePlace {
  /** Its path in what was opened. */
  from: string;
  namespace: string;
  /** Below `assets/<namespace>/`. */
  assetPath: string;
  /** At Minecraft's own picture of that name: a change to Minecraft. */
  minecraft: boolean;
  /** A TGA main turns into a PNG as it copies it. */
  convert: boolean;
  group: BedrockPictureGroup;
  /** Bedrock's name of it (its path without its ending) and its texture list short names. */
  bedrockName: string;
  shortNames: string[];
}

/** A flipbook placed as a picture's Java animation sidecar. */
export interface BedrockAnimationPlace {
  /** The flipbook list's path in what was opened. */
  from: string;
  namespace: string;
  /** The sidecar's path below `assets/<namespace>/` (`<picture>.png.mcmeta`). */
  assetPath: string;
  json: Json;
  /** Flipbook fields Java has none for, sorted. */
  notCarried: string[];
}

/** A sound file placed. */
export interface BedrockSoundPlace {
  from: string;
  namespace: string;
  assetPath: string;
}

/** One Java sound event made from a Bedrock one. */
export interface BedrockSoundEventPlace {
  /** Bedrock's name of it. */
  bedrockName: string;
  namespace: string;
  /** Its path, the key of the namespace's sound events. */
  path: string;
  /** Java's definition (`sounds` of `<namespace>:<path>` names, with volume, pitch, stream). */
  definition: Json;
}

/** One language's words. */
export interface BedrockWordsPlace {
  from: string;
  code: string;
  locale: string;
  /** Java's keys to their words, sorted by key. */
  lines: Record<string, string>;
}

/** A file or thing left out, with why. */
export interface BedrockLeftOut {
  /** Its path in what was opened. */
  from: string;
  reason: BedrockLeftOutReason;
  /** What of it: a field list, a sound event, a count of words, main's sentence. */
  detail?: string;
}

/** A behaviour pack's file, listed by its part. */
export interface BedrockBehaviourFile {
  from: string;
  part: string;
}

/** A file a Bedrock project takes whole as a Bedrock file of your own (ADR 0160 D4). */
export interface BedrockOwnPlace {
  /** Its path in what was opened. */
  from: string;
  pack: BedrockPack;
  /** Its path in its pack, where the add-on writes it again. */
  path: string;
  /** Not text (a structure): kept as is at `kept/bedrock/<pack>/<path>`, else an element. */
  kept: boolean;
  /** The review's line: a behaviour pack's part (`blocks`, `other`), or `resources`. */
  part: string;
}

/**
 * The add-on record (ADR 0155 D9) read from the manifests: the four UUIDs and the version, as
 * the project's `settings['msm.bedrock']` holds it (the exporter's `recordJson`).
 */
export interface BedrockRecordRead {
  uuids: { behaviour: string; behaviourData: string; resources: string; resourcesModule: string };
  version: [number, number, number];
}

/** Where everything of the Bedrock packs goes. */
export interface BedrockPlan {
  pictures: BedrockPicturePlace[];
  animations: BedrockAnimationPlace[];
  sounds: BedrockSoundPlace[];
  soundEvents: BedrockSoundEventPlace[];
  words: BedrockWordsPlace[];
  /** The pack's name and description for the pack settings, when its words or manifest say. */
  packName: string | null;
  packDescription: string | null;
  /** The resource pack's icon (else the first pack's), for the pack picture. */
  packPicture: string | null;
  /** The icon is a TGA main (or the window, for Add to my open mod) turns into a PNG (B1353). */
  packPictureConvert: boolean;
  leftOut: BedrockLeftOut[];
  behaviour: BedrockBehaviourFile[];
  /** No jar listing: pictures went into the mod without being matched to Minecraft's. */
  unmatched: boolean;
  /** The edition the plan is for: a Bedrock project takes {@link own}; a Java one never. */
  edition: 'java' | 'bedrock';
  /** In a Bedrock project, the files taken whole, sorted by `from`; empty in a Java one. */
  own: BedrockOwnPlace[];
  /** In a Bedrock project, the add-on record read from the manifests, when they give one. */
  record: BedrockRecordRead | null;
}

/** What the window read of one pack: its lists and words, parsed by `@msm/interop`. */
export interface BedrockPackRead {
  terrain?: BedrockTextureList;
  items?: BedrockTextureList;
  flipbooks?: readonly BedrockFlipbook[];
  sounds?: BedrockSoundDefinitions;
  /** Each language file by its path in the pack. */
  languages?: Readonly<Record<string, BedrockLang>>;
  /** Its manifest, read by `@msm/interop` (for the record in a Bedrock project). */
  manifest?: BedrockPackManifest;
}

/** What {@link placeBedrockPacks} is given. */
export interface BedrockPlaceInput {
  facts: BedrockAddonFacts;
  /** Every file of what was opened (`BringInOpened.entries`). */
  entries: readonly { path: string }[];
  bedrock: BringInBedrock;
  /** What the window read of each pack, by the pack's folder. */
  read: Readonly<Record<string, BedrockPackRead>>;
  /** The new mod's namespace. */
  namespace: string;
  /** Minecraft's files of the target's version (ADR 0150), or `null` when it is not set up. */
  listing: MinecraftListing | null;
  /**
   * The project the pack goes into (ADR 0160 D4): a Bedrock or Both project takes its files
   * whole; a Java project lists a behaviour pack and leaves Bedrock's own files out (R-h).
   * Absent: Java.
   */
  edition?: ProjectEdition;
  /** Makes a UUID for a pack the record lacks (tests pass their own). */
  newUuid?: () => string;
}

/** What kind of pack a pack's modules make it. */
type PackRole = 'resources' | 'behaviour' | 'other';

function roleOf(pack: BringInBedrockPack, facts: BedrockAddonFacts): PackRole {
  const types = readingOf(facts).moduleTypes;
  const roles = pack.moduleTypes.map((type) => types[type] ?? 'other');
  if (roles.includes('resources')) return 'resources';
  if (roles.includes('behaviour')) return 'behaviour';
  return 'other';
}

/** The pack each file is in (the deepest folder), or `null`. */
function packOf(path: string, packs: readonly BringInBedrockPack[]): BringInBedrockPack | null {
  let best: BringInBedrockPack | null = null;
  for (const pack of packs) {
    if (
      path.startsWith(pack.folder) &&
      (best === null || pack.folder.length > best.folder.length)
    ) {
      best = pack;
    }
  }
  return best;
}

/** The files of each pack the window reads before placing: its lists and language files. */
export function bedrockFilesToRead(
  entries: readonly { path: string }[],
  bedrock: BringInBedrock,
  facts: BedrockAddonFacts,
): string[] {
  const out: string[] = [];
  for (const entry of entries) {
    const pack = packOf(entry.path, bedrock.packs);
    if (pack === null || roleOf(pack, facts) !== 'resources') continue;
    const file = bedrockPackFile(entry.path.slice(pack.folder.length), facts, false);
    if (
      file.role === 'texture-list' ||
      file.role === 'flipbook-list' ||
      file.role === 'sound-definitions' ||
      file.role === 'language'
    ) {
      out.push(entry.path);
    }
  }
  return out;
}

const GROUPS: Readonly<Record<BedrockPictureFolder, BedrockPictureGroup>> = {
  blockTextures: 'blocks',
  itemTextures: 'items',
  entityTextures: 'mobs',
};

/**
 * The picture form of a pack's icon, when `path` (relative to the pack's folder) is one: the
 * facts' icon itself, or its name in another of the reading's picture forms (a TGA, B1353).
 */
function iconFormOf(path: string, facts: BedrockAddonFacts): string | null {
  const icon = facts.paths.icon;
  const dot = icon.lastIndexOf('.');
  if (dot <= 0) return path === icon ? '' : null;
  if (path === icon) return icon.slice(dot).toLowerCase();
  const stem = icon.slice(0, dot);
  if (!path.startsWith(stem) || path.indexOf('/', stem.length) !== -1) return null;
  const form = path.slice(stem.length).toLowerCase();
  return readingOf(facts).pictureForms.includes(form) ? form : null;
}

/** Every Minecraft picture path the listing has (`assets/minecraft/textures/…`). */
function minecraftPictures(listing: MinecraftListing | null): Set<string> {
  const out = new Set<string>();
  if (listing === null) return out;
  const prefix = `assets/${MINECRAFT_NAMESPACE}/${JAVA_TEXTURES_FOLDER}/`;
  for (const entry of listing.jar) if (entry.path.startsWith(prefix)) out.add(entry.path);
  const storePrefix = `${MINECRAFT_NAMESPACE}/${JAVA_TEXTURES_FOLDER}/`;
  for (const entry of listing.store) {
    if (entry.key.startsWith(storePrefix)) out.add(`assets/${entry.key}`);
  }
  return out;
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The words for a picture of the resource pack outside its block, item and mob folders. */
export const BEDROCK_OTHER_PICTURE_WORDS =
  'MCSuperMods does not put a picture of this folder into an add-on yet.';

/**
 * Why the add-on would not take a file at `path` of `pack` as a Bedrock file of your own, in its
 * own words, or `null` when it would: the export's checks of a place (`checkOwnFile` for text,
 * `keptBedrockFiles` for a structure), so a file brought in is one the export writes again.
 * The text's own checks (JSON, identifiers, size) wait for its bytes.
 */
export function ownPlaceRefused(
  pack: BedrockPack,
  path: string,
  kept: boolean,
  facts: BedrockAddonFacts,
): string | null {
  if (kept) {
    const check = keptBedrockFiles(
      [{ path: `assets/msm/kept/bedrock/${pack}/${path}`, bytes: new Uint8Array() }],
      facts,
    );
    return check.files.length > 0 ? null : (check.notes[0] ?? null);
  }
  const check = checkOwnFile({ pack, path, text: path.endsWith('.json') ? '{}' : '' }, facts);
  return check.ok ? null : check.line.words;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A manifest's header and module UUIDs (the module of `moduleType`), lower case, when well formed. */
function uuidsOf(
  manifest: BedrockPackManifest | undefined,
  moduleType: string,
): { header: string; module: string } | null {
  const header = manifest?.uuid?.toLowerCase();
  const module = manifest?.modules.find((one) => one.type === moduleType)?.uuid?.toLowerCase();
  if (header === undefined || module === undefined || !UUID.test(header) || !UUID.test(module)) {
    return null;
  }
  return { header, module };
}

/** A version's first three numbers, or `null`. */
function versionOf(text: string | null | undefined): [number, number, number] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(text ?? '');
  return match === null ? null : [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * The add-on record of a Bedrock project from the packs' manifests (ADR 0160 D4 as found, BPQ5):
 * the behaviour pack's header and data module UUIDs, the resource pack's header and module
 * UUIDs, and the higher of their versions, so the next export replaces the packs in Bedrock. A
 * pack the add-on lacks takes new UUIDs; `null` when neither pack gives its UUIDs, or two are
 * the same (the first export then makes new ones).
 */
export function recordOfPacks(
  packs: readonly BringInBedrockPack[],
  read: Readonly<Record<string, BedrockPackRead>>,
  facts: BedrockAddonFacts,
  newUuid: () => string = () => globalThis.crypto.randomUUID(),
): BedrockRecordRead | null {
  const modules = facts.manifest.modules;
  const first = (role: 'behaviour' | 'resources') =>
    packs.find((pack) => roleOf(pack, facts) === role && read[pack.folder]?.manifest !== undefined);
  const behaviour = first('behaviour');
  const resources = first('resources');
  const b = uuidsOf(read[behaviour?.folder ?? '']?.manifest, modules.behaviour);
  const r = uuidsOf(read[resources?.folder ?? '']?.manifest, modules.resources);
  if (b === null && r === null) return null;
  const made = (): { header: string; module: string } => ({ header: newUuid(), module: newUuid() });
  const own = b ?? made();
  const other = r ?? made();
  const uuids = {
    behaviour: own.header,
    behaviourData: own.module,
    resources: other.header,
    resourcesModule: other.module,
  };
  if (new Set(Object.values(uuids)).size !== 4) return null;
  const versions = [behaviour, resources]
    .map((pack) => versionOf(read[pack?.folder ?? '']?.manifest?.version))
    .filter((version): version is [number, number, number] => version !== null)
    .sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
  return { uuids, version: versions.at(-1) ?? [1, 0, 0] };
}

/** Places every file of the Bedrock packs of what was opened. */
export function placeBedrockPacks(input: BedrockPlaceInput): BedrockPlan {
  const { facts, bedrock, namespace } = input;
  const reading = readingOf(facts);
  const javaPicture = reading.javaPictureForm;
  const plan: BedrockPlan = {
    pictures: [],
    animations: [],
    sounds: [],
    soundEvents: [],
    words: [],
    packName: null,
    packDescription: null,
    packPicture: null,
    packPictureConvert: false,
    leftOut: [],
    behaviour: [],
    unmatched: false,
    edition: input.edition === undefined || input.edition === 'java' ? 'java' : 'bedrock',
    own: [],
    record: null,
  };
  const bedrockProject = plan.edition === 'bedrock';
  const minecraft = minecraftPictures(input.listing);
  const taken = new Set<string>();
  const claim = (ns: string, assetPath: string): boolean => {
    const key = `${ns}/${assetPath}`.toLowerCase();
    if (taken.has(key)) return false;
    taken.add(key);
    return true;
  };
  const leave = (from: string, reason: BedrockLeftOutReason, detail?: string): void => {
    plan.leftOut.push({ from, reason, ...(detail === undefined ? {} : { detail }) });
  };
  const validPath = (ns: string, path: string): boolean => isResourceLocation(`${ns}:${path}`);
  /** In a Bedrock project, takes a file whole, or leaves it out with the export's words. */
  const takeOwn = (from: string, pack: BedrockPack, path: string, part: string): void => {
    const kept = isBedrockBinaryFile(path, facts);
    const refused = ownPlaceRefused(pack, path, kept, facts);
    if (refused !== null) leave(from, 'own-file', refused);
    else plan.own.push({ from, pack, path, kept, part });
  };

  for (const refused of bedrock.refused) leave(refused.path, 'refused', refused.reason);
  const lists = new Map<BedrockTextureList, Map<string, string[]>>();
  const shortNamesOf = (list: BedrockTextureList): Map<string, string[]> => {
    let names = lists.get(list);
    if (names === undefined) {
      names = bedrockShortNames(list);
      lists.set(list, names);
    }
    return names;
  };

  // Each pack's pictures first, so flipbooks and sound events find what was placed.
  const byBedrockName = new Map<string, BedrockPicturePlace>();
  const soundsByName = new Map<string, BedrockSoundPlace>();
  const files: { entry: string; pack: BringInBedrockPack; file: BedrockPackFile }[] = [];
  const iconForms = new Map<string, string>();
  const sorted = [...input.entries].map((entry) => entry.path).sort(compare);
  for (const path of sorted) {
    const pack = packOf(path, bedrock.packs);
    if (pack === null) {
      leave(path, 'outside');
      continue;
    }
    const role = roleOf(pack, facts);
    const inPack = path.slice(pack.folder.length);
    const iconForm = iconFormOf(inPack, facts);
    if (iconForm !== null) iconForms.set(path, iconForm);
    const file: BedrockPackFile =
      iconForm !== null ? { role: 'icon' } : bedrockPackFile(inPack, facts, role === 'behaviour');
    if (role === 'other') {
      leave(path, 'other-pack', pack.moduleTypes.join(', '));
      continue;
    }
    files.push({ entry: path, pack, file });
  }

  // The pack picture: a resource pack's icon, else the first pack's; a PNG before a TGA.
  const converts = (entry: string): boolean => iconForms.get(entry) !== javaPicture;
  const icons = files
    .filter(({ file }) => file.role === 'icon')
    .sort((a, b) => Number(converts(a.entry)) - Number(converts(b.entry)));
  const icon =
    icons.find(({ pack }) => roleOf(pack, facts) === 'resources') ?? icons[0] ?? undefined;
  plan.packPicture = icon?.entry ?? null;
  plan.packPictureConvert = icon !== undefined && converts(icon.entry);

  for (const { entry, pack, file } of files) {
    const fromMsm = madeByMsm(pack, facts);
    switch (file.role) {
      case 'picture': {
        const javaFolder = reading.pictureFolders[file.folder];
        let ns = namespace;
        let rest = `${javaFolder}/${file.name}`;
        const own = fromMsm ? splitMsmName(file.name) : null;
        if (own !== null) {
          ns = own.namespace;
          const folders = Object.values(reading.pictureFolders);
          rest = folders.some((folder) => own.path.startsWith(`${folder}/`))
            ? own.path
            : `${javaFolder}/${own.path}`;
        }
        const assetPath = `${JAVA_TEXTURES_FOLDER}/${rest}${javaPicture}`;
        const atMinecraft =
          own === null && minecraft.has(`assets/${MINECRAFT_NAMESPACE}/${assetPath}`);
        if (atMinecraft) ns = MINECRAFT_NAMESPACE;
        else if (own === null && input.listing === null) plan.unmatched = true;
        if (!validPath(ns, rest)) {
          leave(entry, 'bad-name');
          break;
        }
        if (!claim(ns, assetPath)) {
          leave(entry, 'same-place');
          break;
        }
        const list =
          file.folder === 'itemTextures'
            ? input.read[pack.folder]?.items
            : input.read[pack.folder]?.terrain;
        const shortNames =
          list === undefined ? [] : (shortNamesOf(list).get(file.bedrockName) ?? []);
        const place: BedrockPicturePlace = {
          from: entry,
          namespace: ns,
          assetPath,
          minecraft: atMinecraft,
          convert: file.form !== javaPicture,
          group: GROUPS[file.folder],
          bedrockName: file.bedrockName,
          shortNames,
        };
        plan.pictures.push(place);
        byBedrockName.set(`${pack.folder}\n${file.bedrockName}`, place);
        break;
      }
      case 'sound': {
        if (!reading.javaSoundForms.includes(file.form)) {
          leave(entry, 'sound-form');
          break;
        }
        const own = fromMsm ? splitMsmName(file.name) : null;
        const ns = own?.namespace ?? namespace;
        const path = own?.path ?? file.name;
        const assetPath = `${JAVA_SOUNDS_FOLDER}/${path}${file.form}`;
        if (!validPath(ns, path)) {
          leave(entry, 'bad-name');
          break;
        }
        if (!claim(ns, assetPath)) {
          leave(entry, 'same-place');
          break;
        }
        const place = { from: entry, namespace: ns, assetPath };
        plan.sounds.push(place);
        soundsByName.set(`${pack.folder}\n${file.bedrockName}`, place);
        break;
      }
      case 'behaviour':
        plan.behaviour.push({ from: entry, part: file.part });
        if (bedrockProject) takeOwn(entry, 'behaviour', entry.slice(pack.folder.length), file.part);
        break;
      case 'other-picture':
        if (bedrockProject) leave(entry, 'own-file', BEDROCK_OTHER_PICTURE_WORDS);
        else leave(entry, 'bedrock-only');
        break;
      case 'sounds-list':
      case 'blocks-list':
        if (bedrockProject)
          takeOwn(entry, 'resources', entry.slice(pack.folder.length), 'resources');
        else leave(entry, 'bedrock-only');
        break;
      case 'other':
        if (roleOf(pack, facts) === 'behaviour') {
          plan.behaviour.push({ from: entry, part: 'other' });
          if (bedrockProject) takeOwn(entry, 'behaviour', entry.slice(pack.folder.length), 'other');
        } else if (bedrockProject) {
          takeOwn(entry, 'resources', entry.slice(pack.folder.length), 'resources');
        } else leave(entry, 'bedrock-only', file.folder);
        break;
      case 'texture-list':
      case 'flipbook-list':
      case 'sound-definitions':
        // Read below to place pictures and sounds; in a Bedrock project also kept whole, so the
        // add-on merges its own lists with them (ADR 0160 D4 as found).
        if (bedrockProject)
          takeOwn(entry, 'resources', entry.slice(pack.folder.length), 'resources');
        break;
      default:
        // The manifest, icon and words: read below or above.
        break;
    }
  }

  // Flipbooks, sound events and words, pack by pack.
  // The pack's own words by language code, English first when there is one (as the export).
  const packWords = new Map<string, { name?: string; description?: string }>();
  for (const pack of bedrock.packs) {
    if (roleOf(pack, facts) !== 'resources') continue;
    const read = input.read[pack.folder] ?? {};
    const fromMsm = madeByMsm(pack, facts);
    const flipbookList = `${pack.folder}${facts.paths.resources.flipbookList}`;
    for (const book of read.flipbooks ?? []) {
      const picture = byBedrockName.get(`${pack.folder}\n${book.texture}`);
      if (picture === undefined) {
        leave(flipbookList, 'no-picture', book.texture);
        continue;
      }
      const animation: Record<string, Json> = {};
      if (book.ticksPerFrame !== null)
        animation[reading.javaAnimation.ticksPerFrame] = book.ticksPerFrame;
      plan.animations.push({
        from: flipbookList,
        namespace: picture.namespace,
        assetPath: `${picture.assetPath}.mcmeta`,
        json: { [reading.javaAnimation.field]: animation },
        notCarried: book.otherFields,
      });
    }
    const definitions = `${pack.folder}${facts.paths.resources.soundDefinitions}`;
    for (const event of read.sounds?.events ?? []) {
      const java = javaSoundEventOf(event.name, fromMsm, namespace);
      if (!validPath(java.namespace, java.path)) {
        leave(definitions, 'bad-name', event.name);
        continue;
      }
      const sounds: Json[] = [];
      for (const sound of event.sounds) {
        const placed = soundsByName.get(`${pack.folder}\n${sound.name}`);
        if (placed === undefined) continue;
        const name = `${placed.namespace}:${placed.assetPath.slice(JAVA_SOUNDS_FOLDER.length + 1, placed.assetPath.lastIndexOf('.'))}`;
        const extra: Record<string, Json> = {};
        if (sound.volume !== null) extra.volume = sound.volume;
        if (sound.pitch !== null) extra.pitch = sound.pitch;
        if (sound.stream) extra.stream = true;
        sounds.push(Object.keys(extra).length === 0 ? name : { name, ...extra });
      }
      if (sounds.length === 0) {
        leave(definitions, 'no-sound-file', event.name);
        continue;
      }
      plan.soundEvents.push({
        bedrockName: event.name,
        namespace: java.namespace,
        path: java.path,
        definition: { sounds },
      });
    }
    for (const [path, lang] of Object.entries(read.languages ?? {}).sort(([a], [b]) =>
      compare(a, b),
    )) {
      const from = `${pack.folder}${path}`;
      const file = bedrockPackFile(path, facts, false);
      if (file.role !== 'language') continue;
      const locale = javaLocaleOf(file.code, facts);
      if (locale === null) {
        leave(from, 'no-locale', file.code);
        continue;
      }
      const lines: Record<string, string> = {};
      let own = 0;
      for (const line of lang.lines) {
        const answer = javaKeyOf(line.key, facts);
        if ('own' in answer) own += 1;
        else if ('pack' in answer) {
          const words = packWords.get(file.code) ?? {};
          words[answer.pack] ??= line.text;
          packWords.set(file.code, words);
        } else if (lines[answer.key] === undefined) lines[answer.key] = line.text;
      }
      if (own > 0) leave(from, 'own-name', String(own));
      const keys = Object.keys(lines).sort(compare);
      if (keys.length === 0) continue;
      plan.words.push({
        from,
        code: file.code,
        locale,
        lines: Object.fromEntries(keys.map((key) => [key, lines[key] as string])),
      });
    }
  }

  const english = facts.languages.fromJava.en_us;
  const codes = [...packWords.keys()].sort(compare);
  const first = packWords.get(
    english !== undefined && packWords.has(english) ? english : (codes[0] ?? ''),
  );
  plan.packName = first?.name ?? null;
  plan.packDescription = first?.description ?? null;

  // The manifest's own name and description when no words gave them.
  const named =
    bedrock.packs.find((pack) => roleOf(pack, facts) === 'resources') ?? bedrock.packs[0];
  if (named !== undefined) {
    const keys = facts.languages.keys;
    if (plan.packName === null && named.name !== '' && named.name !== keys.packName) {
      plan.packName = named.name;
    }
    if (
      plan.packDescription === null &&
      named.description !== '' &&
      named.description !== keys.packDescription
    ) {
      plan.packDescription = named.description;
    }
  }
  plan.soundEvents.sort((a, b) => compare(`${a.namespace}:${a.path}`, `${b.namespace}:${b.path}`));
  if (bedrockProject) plan.record = recordOfPacks(bedrock.packs, input.read, facts, input.newUuid);
  return plan;
}
