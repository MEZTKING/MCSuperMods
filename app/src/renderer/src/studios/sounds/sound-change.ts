/**
 * A change of Minecraft's sound events (ADR 0150 D3, D4; B1227), as pure code the Sounds Studio
 * draws and edits. The change is the `minecraft:sounds` element of the `minecraft` namespace and
 * holds only the events the user changed. How the game takes it (measured on both targets by the
 * spike B1223, S2): `sounds.json` is merged event by event across packs; an event without
 * `replace` adds its sounds to Minecraft's and its `subtitle` is ignored (the lower one stays); an
 * event with `replace: true` drops the lower packs' sounds of that event, so only the sounds it
 * lists play, and drops the subtitle too unless the event names one.
 *
 * So an event of the change is worked out from what the user wants of it:
 *
 * - Every one of Minecraft's files kept and Minecraft's subtitle: the event lists only the user's
 *   own sounds, without `replace` (Minecraft's stay and the user's are added).
 * - Any of Minecraft's files left out, or a subtitle of the user's: `replace: true`, the event
 *   lists Minecraft's files the user keeps (named with `minecraft:` written out) and then the
 *   user's own, and it always names a subtitle (the user's, else Minecraft's own key), so the
 *   subtitle never goes.
 * - Nothing of the user's and nothing left out (and no subtitle of the user's): the event is not
 *   a change, so it goes from the element.
 *
 * MSM never copies one of Minecraft's sound files: they are named, and played in place from the
 * user's own Minecraft (ADR 0121 D3). The user's own sounds are files the user picks, brought into
 * the user's own namespace.
 *
 * @packageDocumentation
 */

import type { Json, Project, ResourceLocation } from '@msm/core';
import type { ChangeAsset, ChangeItem } from '../../changeset/changeset';

type JsonObject = { [key: string]: Json };

/** The namespace of Minecraft's own things. */
export const MINECRAFT = 'minecraft';

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The JSON pointer of a top-level key (an event name holds dots, and may hold `/`). */
export function eventPointer(key: string): string {
  return `/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
}

/** The name an entry of `sounds` gives (a string, or an object's `name`), or `null`. */
export function entryName(raw: Json): string | null {
  if (typeof raw === 'string') return raw === '' ? null : raw;
  if (isObject(raw) && typeof raw.name === 'string' && raw.name !== '') return raw.name;
  return null;
}

/** Whether an entry names another event (`type: "event"`) rather than a file. */
export function namesEvent(raw: Json): boolean {
  return isObject(raw) && raw.type === 'event';
}

/** A name with `minecraft:` written out where none is (as the game reads a bare name). */
export function fullName(name: string): string {
  return name.includes(':') ? name : `${MINECRAFT}:${name}`;
}

/** An entry of Minecraft's with its name written out in full, so it still names Minecraft's file. */
export function writtenOut(raw: Json): Json {
  if (typeof raw === 'string') return fullName(raw);
  if (isObject(raw) && typeof raw.name === 'string') return { ...raw, name: fullName(raw.name) };
  return structuredClone(raw);
}

/** Minecraft's event `key` in Minecraft's `sounds.json`, or `null` when it has none. */
export function minecraftEventOf(sounds: Json | null | undefined, key: string): JsonObject | null {
  if (!isObject(sounds)) return null;
  const event = sounds[key];
  return isObject(event) ? event : null;
}

/** One of Minecraft's files of an event, and whether the change keeps it. */
export interface MinecraftFileRow {
  /** The entry as Minecraft writes it. */
  readonly raw: Json;
  /** Its name with the namespace written out (`minecraft:mob/cow/say1`). */
  readonly name: string;
  readonly kept: boolean;
}

/** One sound of the user's in an event. */
export interface OwnSoundRow {
  readonly raw: Json;
  readonly name: string;
  /** Its place in the event's `sounds` list. */
  readonly index: number;
}

/** What one event of the change does to Minecraft's event, in rows the Studio draws. */
export interface SoundEventModel {
  readonly key: string;
  /** Minecraft's event, or `null` when Minecraft has none of that name (the user adds one). */
  readonly minecraft: JsonObject | null;
  readonly minecraftFiles: readonly MinecraftFileRow[];
  readonly own: readonly OwnSoundRow[];
  /** Whether the event replaces Minecraft's (`replace: true`). */
  readonly replaces: boolean;
  /** The subtitle the change gives (a language key), or `undefined` to keep Minecraft's. */
  readonly subtitle: string | undefined;
  /** Whether the element holds this event (a change in the project). */
  readonly changed: boolean;
}

/**
 * The model of event `key`: Minecraft's files with whether each is kept, and the user's own
 * sounds, from Minecraft's event and the change's (`undefined` when the change has none yet).
 */
export function eventModel(
  key: string,
  minecraft: JsonObject | null,
  change: Json | undefined,
): SoundEventModel {
  const own = isObject(change) ? change : null;
  const replaces = own?.replace === true;
  const listed = Array.isArray(own?.sounds) ? (own?.sounds as Json[]) : [];
  const minecraftRaw = Array.isArray(minecraft?.sounds) ? (minecraft?.sounds as Json[]) : [];
  const theirs = new Set(
    minecraftRaw.map(entryName).flatMap((name) => (name === null ? [] : [fullName(name)])),
  );
  const listedNames = new Set(
    listed.map(entryName).flatMap((name) => (name === null ? [] : [fullName(name)])),
  );
  const minecraftFiles: MinecraftFileRow[] = minecraftRaw.flatMap((raw) => {
    const name = entryName(raw);
    if (name === null) return [];
    const full = fullName(name);
    return [{ raw, name: full, kept: !replaces || listedNames.has(full) }];
  });
  const ownRows: OwnSoundRow[] = [];
  listed.forEach((raw, index) => {
    const name = entryName(raw);
    if (name === null) return;
    // Under `replace`, an entry of Minecraft's listed again is Minecraft's file kept, not the user's.
    if (replaces && theirs.has(fullName(name))) return;
    ownRows.push({ raw, name: fullName(name), index });
  });
  return {
    key,
    minecraft,
    minecraftFiles,
    own: ownRows,
    replaces,
    // Under `replace` the change names Minecraft's own subtitle again to keep it: that is Minecraft's.
    subtitle:
      typeof own?.subtitle === 'string' && own.subtitle !== minecraftSubtitle(minecraft)
        ? own.subtitle
        : undefined,
    changed: own !== null,
  };
}

/** What the user wants of an event, from which its data is made. */
export interface SoundEventWish {
  /** For each of Minecraft's files (by the model's order), whether it is kept. */
  readonly kept: readonly boolean[];
  /** The user's own entries, in order. */
  readonly own: readonly Json[];
  /** The change's subtitle key, or `undefined` for Minecraft's. */
  readonly subtitle: string | undefined;
}

/** The wish a model stands for (the starting point of every edit). */
export function wishOf(model: SoundEventModel): SoundEventWish {
  return {
    kept: model.minecraftFiles.map((row) => row.kept),
    own: model.own.map((row) => row.raw),
    subtitle: model.subtitle,
  };
}

/**
 * The event's data in the change for `wish` (see the module comment), or `undefined` when the
 * event changes nothing and goes from the element. Keys of the change other than `sounds`,
 * `replace` and `subtitle` are kept as they are.
 */
export function eventData(
  model: SoundEventModel,
  wish: SoundEventWish,
  before: Json | undefined,
): Json | undefined {
  const rest: JsonObject = {};
  if (isObject(before)) {
    for (const [name, value] of Object.entries(before)) {
      if (name !== 'sounds' && name !== 'replace' && name !== 'subtitle') rest[name] = value;
    }
  }
  const theirSubtitle = minecraftSubtitle(model.minecraft);
  const subtitle = wish.subtitle === theirSubtitle ? undefined : wish.subtitle;
  const leftOut = model.minecraftFiles.some((_, index) => wish.kept[index] === false);
  // A subtitle is read only under `replace` (B1223 S2), so a subtitle of the user's replaces too.
  const replaces = leftOut || subtitle !== undefined;
  const sounds: Json[] = replaces
    ? [
        ...model.minecraftFiles
          .filter((_, index) => wish.kept[index] !== false)
          .map((row) => writtenOut(row.raw)),
        ...wish.own.map((raw) => structuredClone(raw)),
      ]
    : wish.own.map((raw) => structuredClone(raw));
  if (!replaces && wish.own.length === 0) {
    return Object.keys(rest).length === 0 ? undefined : rest;
  }
  // `replace: true` drops the subtitle unless the event names one (B1223 S2): name Minecraft's.
  const written = subtitle ?? (replaces ? theirSubtitle : undefined);
  return {
    ...rest,
    ...(replaces ? { replace: true } : {}),
    sounds,
    ...(written === undefined ? {} : { subtitle: written }),
  };
}

/** Minecraft's own subtitle key of an event, when it has one. */
function minecraftSubtitle(minecraft: JsonObject | null): string | undefined {
  return typeof minecraft?.subtitle === 'string' ? minecraft.subtitle : undefined;
}

/** **Replace with my sound**: Minecraft's files all left out, the user's sound added. */
export function replaceWith(model: SoundEventModel, sound: string): SoundEventWish {
  const wish = wishOf(model);
  return { ...wish, kept: wish.kept.map(() => false), own: [...wish.own, sound] };
}

/** **Add my sound**: Minecraft's files stay as they are, the user's sound added. */
export function addOwn(model: SoundEventModel, sound: string): SoundEventWish {
  const wish = wishOf(model);
  return { ...wish, own: [...wish.own, sound] };
}

/** **Keep Minecraft's**: every one of Minecraft's files back (the user's own stay, added). */
export function keepMinecraft(model: SoundEventModel): SoundEventWish {
  const wish = wishOf(model);
  return { ...wish, kept: wish.kept.map(() => true) };
}

/** One of Minecraft's files kept or left out. */
export function setKept(model: SoundEventModel, index: number, kept: boolean): SoundEventWish {
  const wish = wishOf(model);
  return { ...wish, kept: wish.kept.map((value, at) => (at === index ? kept : value)) };
}

/** One of the user's own sounds taken out (by its place in the model's `own`). */
export function withoutOwn(model: SoundEventModel, ownIndex: number): SoundEventWish {
  const wish = wishOf(model);
  return { ...wish, own: wish.own.filter((_, at) => at !== ownIndex) };
}

/** The subtitle set (`undefined`: Minecraft's own). */
export function withSubtitle(model: SoundEventModel, subtitle: string | undefined): SoundEventWish {
  return { ...wishOf(model), subtitle };
}

/** Minecraft's sound event names, sorted (for the Studio's search of Minecraft's sounds). */
export function minecraftEventNames(sounds: Json | null | undefined): string[] {
  return isObject(sounds) ? Object.keys(sounds).sort() : [];
}

/** The words of a sound event name (`entity.cow.ambient` reads "Entity cow ambient"). */
export function eventWords(key: string): string {
  const words = key
    .split(/[._/]+/)
    .filter((part) => part !== '')
    .join(' ');
  return words === '' ? key : `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/** The events of `names` whose words, name or subtitle words match every word of `query`. */
export function findEvents(
  names: readonly string[],
  query: string,
  subtitleOf: (key: string) => string | undefined,
  most = 50,
): string[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const out: string[] = [];
  for (const key of names) {
    const haystack = `${key} ${eventWords(key)} ${subtitleOf(key) ?? ''}`.toLowerCase();
    if (words.every((word) => haystack.includes(word))) out.push(key);
    if (out.length >= most) break;
  }
  return out;
}

/** The asset path of a sound name in its namespace (`ns:my/hum` is `sounds/my/hum.ogg`). */
export function soundAssetPath(name: string): { namespace: string; path: string } {
  const full = fullName(name);
  const colon = full.indexOf(':');
  return { namespace: full.slice(0, colon), path: `sounds/${full.slice(colon + 1)}.ogg` };
}

/** A picked file's name as an asset name (lower case, `_` for anything an id cannot hold). */
export function soundFileStem(fileName: string): string {
  const base = fileName.slice(fileName.lastIndexOf('/') + 1).replace(/\.ogg$/i, '');
  const stem = base
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.-]/g, '')
    .replace(/^[._-]+/, '');
  return stem === '' ? 'my_sound' : stem;
}

/** The user's own namespace: the first that is not Minecraft's, or `null`. */
export function ownNamespaceOf(project: Project | null | undefined): string | null {
  return project?.namespaces.find((entry) => entry.name !== MINECRAFT)?.name ?? null;
}

/** The first bytes of every Ogg file (`OggS`). */
const OGG_SIGNATURE = [0x4f, 0x67, 0x67, 0x53] as const;

/** A sound the user picked, ready to bring in: its file and the name an event lists it by. */
export interface BroughtInSound {
  readonly items: ChangeItem[];
  readonly writes: ChangeAsset[];
  /** `ns:path` as `sounds.json` names it. */
  readonly name: string;
}

/**
 * The items that bring a picked `.ogg` into `namespace` below `sounds/` under a free name (a new
 * asset, never over another), and the name an event lists it by.
 *
 * @throws Error With the reason in words when the file is not an Ogg sound.
 */
export function bringInSound(
  project: Project | null,
  namespace: string,
  fileName: string,
  bytes: Uint8Array,
): BroughtInSound {
  const stem = soundFileStem(fileName);
  const taken = new Set(
    project?.namespaces.find((entry) => entry.name === namespace)?.assets.map((a) => a.path) ?? [],
  );
  let free = stem;
  for (let number = 2; taken.has(`sounds/${free}.ogg`); number += 1) free = `${stem}_${number}`;
  if (!OGG_SIGNATURE.every((byte, index) => bytes[index] === byte)) {
    throw new Error(`${fileName}: not an Ogg file (bad signature).`);
  }
  const asset = { namespace, path: `sounds/${free}.ogg`, bytes };
  return {
    items: [
      {
        itemId: `sound-change:asset:${namespace}:${asset.path}`,
        op: 'asset',
        asset,
        accepted: true,
        problems: [],
      },
    ],
    writes: [],
    name: `${namespace}:${free}`,
  };
}

/**
 * The item that sets key `key` of element `id` (an event of a sounds element, a line of a language
 * element) to `data`; `undefined` takes the key out (the element stays, possibly empty, so the
 * change can be put back from its banner). `before` is the element's data, `undefined` when the
 * project does not have the element yet (it is then made).
 */
export function keyItem(
  id: ResourceLocation,
  kind: string,
  before: Json | undefined,
  key: string,
  data: Json | undefined,
): ChangeItem {
  const old = isObject(before) ? before : {};
  const after: JsonObject = structuredClone(old);
  if (data === undefined) delete after[key];
  else after[key] = structuredClone(data);
  if (before === undefined) {
    return {
      itemId: `sound-change:create:${id}:${key}`,
      op: 'create',
      elementId: id,
      kind,
      after,
      accepted: true,
      problems: [],
    };
  }
  return {
    itemId: `sound-change:update:${id}:${key}`,
    op: 'update',
    elementId: id,
    kind,
    before: old,
    after,
    accepted: true,
    problems: [],
  };
}

/**
 * The project without its change of Minecraft's sound events (the `minecraft` namespace's sounds
 * element), so a Play button plays Minecraft's own event as the game would without the change.
 */
export function withoutMinecraftSounds<P extends Project | null>(project: P): P {
  if (project === null) return project;
  return {
    ...project,
    namespaces: project.namespaces.map((entry) =>
      entry.name !== MINECRAFT
        ? entry
        : { ...entry, elements: entry.elements.filter((one) => one.kind !== 'minecraft:sounds') },
    ),
  };
}
