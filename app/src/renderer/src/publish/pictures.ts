/**
 * Pictures for the Modrinth page (ADR 0152 D7; B1262): the icon and gallery candidates, and
 * fitting a picture to Modrinth's limits.
 *
 * - {@link pictureCandidates}: the mod's pack picture, **Pictures from Try it** (`.msm/pictures/`,
 *   written by Try it's **Take a picture**), **Pictures of my things** (the drawn stills of the
 *   mod's own things, `ownThingStills` over `ownStill`, given by the caller), **Screenshots from Play** (main's reader of the managed
 *   instance's `screenshots/`); {@link pictureFromComputer} is **A picture from my computer**.
 * - {@link fitForModrinth}: scaled down and re-encoded as PNG until it is under the limit; an
 *   icon cut to a square from its middle, at most {@link ICON_EDGE} pixels a side.
 *
 * Pure: the codec (the 2D canvas's `CANVAS_CODEC` in the app, a stand-in in tests) and the
 * things' stills (`showcase/own-thing-stills.ts`) are given by the caller, so this file also
 * type-checks with main's tests. Lazy: only the Publish dialog imports it, never first paint.
 *
 * @packageDocumentation
 */

import type { Project, ProjectFileSystem } from '@msm/core';
import { MODRINTH_GALLERY_MAX_BYTES, MODRINTH_ICON_MAX_BYTES } from '@msm/interop';
import type { PickedFile } from '../../../shared/platform';
import type { PublishPlatform } from '../../../shared/publish';
import {
  PICTURES_FOLDER,
  sortTryItPictures,
  TRYIT_PICTURE_NAME as TRYIT_NAME,
} from './picture-names';

export {
  isTryItPictureName,
  nextTryItPictureName,
  PICTURES_FOLDER,
  sortTryItPictures,
} from './picture-names';

/** The largest side of an icon MCSuperMods sends (Modrinth names no size; ADR 0152 D7, M6). */
export const ICON_EDGE = 512;

/** A smaller icon is scaled up by a whole number to at least this many pixels a side. */
export const ICON_MIN_EDGE = 128;

/** Where a candidate comes from. */
export type PictureFrom = 'pack' | 'tryit' | 'thing' | 'play' | 'computer';

/** Each source's heading in the dialog, in words (ADR 0152 D7). */
export const PICTURE_GROUPS: Readonly<Record<PictureFrom, string>> = Object.freeze({
  pack: 'The mod’s pack picture',
  tryit: 'Pictures from Try it',
  thing: 'Pictures of my things',
  play: 'Screenshots from Play',
  computer: 'A picture from my computer',
});

/** One picture the user may choose for the icon or the gallery. */
export interface PictureCandidate {
  /** Stable within one listing: `<from>:<name>`. */
  readonly key: string;
  readonly from: PictureFrom;
  /** A title in words (the thing's name, the file's name). */
  readonly title: string;
  /** The file's size, when known. */
  readonly size?: number;
  /** When it was made (milliseconds since 1970), when known. */
  readonly modifiedAt?: number;
  /** The picture's bytes (PNG for Try it, things and Play). */
  read(): Promise<Uint8Array>;
}

/** What {@link pictureCandidates} reads: the open mod, its files and main's screenshots. */
export interface PictureSession {
  readonly project: Project | null;
  /** A project asset's bytes (`ProjectSession.readAsset`). */
  readAsset(namespace: string, path: string): Promise<Uint8Array>;
  /** The open mod's folder (for `.msm/pictures/`). */
  readonly files: Pick<ProjectFileSystem, 'exists' | 'readDir' | 'readFile'>;
  /** Main's screenshots of Play, or `null` where there are none (tests, no bridge). */
  readonly screenshots?: Pick<PublishPlatform, 'screenshots' | 'screenshot'> | null;
  /**
   * The drawn stills of the mod's own things (**Pictures of my things**): `ownThingStills` of
   * `showcase/own-thing-stills.ts` in the app, which draws them with `ownStill`; none without.
   */
  thingStills?(): Promise<readonly ThingStill[]>;
}

/** One thing's drawn still, as `ownThingStills` answers it. */
export interface ThingStill {
  /** `<kind> <id>`. */
  readonly key: string;
  /** The thing's name in words. */
  readonly name: string;
  /** The still as a PNG `data:` URL. */
  readonly url: string;
}

/** A picture's pixels: `data` holds `width * height * 4` bytes (RGBA), row by row. */
export interface PictureImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** A Try it picture's title: "Try it, 11 December 2026 (2)". */
function tryItTitle(name: string): string {
  const match = TRYIT_NAME.exec(name);
  if (match === null) return name;
  const [year, month, day] = (match[1] ?? '').split('-').map(Number);
  const date = new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
  const words = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return `Try it, ${words} (${match[2]})`;
}

/** The pictures Try it saved, newest first. */
async function tryItCandidates(session: PictureSession): Promise<PictureCandidate[]> {
  const { files } = session;
  try {
    if (!(await files.exists(PICTURES_FOLDER))) return [];
    const entries = await files.readDir(PICTURES_FOLDER);
    const names = entries.filter((entry) => entry.kind === 'file').map((entry) => entry.name);
    return sortTryItPictures(names).map((name) => ({
      key: `tryit:${name}`,
      from: 'tryit' as const,
      title: tryItTitle(name),
      read: () => files.readFile(`${PICTURES_FOLDER}/${name}`),
    }));
  } catch {
    return [];
  }
}

/** The mod's pack picture (`assets/<ns>/pack.png`), the icon's default (ADR 0152 D7). */
function packCandidate(session: PictureSession): PictureCandidate[] {
  const project = session.project;
  if (project === null) return [];
  for (const namespace of project.namespaces) {
    if (namespace.assets.some((asset) => asset.path === 'pack.png')) {
      return [
        {
          key: 'pack:pack.png',
          from: 'pack',
          title: 'Pack picture',
          read: () => session.readAsset(namespace.name, 'pack.png'),
        },
      ];
    }
  }
  return [];
}

/** The bytes of a `data:` URL. */
export function dataUrlBytes(url: string): Uint8Array {
  const comma = url.indexOf(',');
  const binary = atob(url.slice(comma + 1));
  const out = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) out[index] = binary.charCodeAt(index);
  return out;
}

/** The drawn stills of the mod's own things. */
async function thingCandidates(session: PictureSession): Promise<PictureCandidate[]> {
  if (session.project === null || session.thingStills === undefined) return [];
  try {
    return (await session.thingStills()).map((still) => ({
      key: `thing:${still.key}`,
      from: 'thing' as const,
      title: still.name,
      read: async () => dataUrlBytes(still.url),
    }));
  } catch {
    return [];
  }
}

/** Play's screenshots through main (newest first), or none where main cannot read them. */
async function playCandidates(session: PictureSession): Promise<PictureCandidate[]> {
  const screenshots = session.screenshots;
  if (screenshots === undefined || screenshots === null) return [];
  try {
    const answer = await screenshots.screenshots();
    if (!answer.ok || !answer.available) return [];
    return answer.screenshots.map((entry) => ({
      key: `play:${entry.fileName}`,
      from: 'play' as const,
      title: entry.fileName.replace(/\.png$/i, ''),
      size: entry.size,
      modifiedAt: entry.modifiedAt,
      read: async () => {
        const one = await screenshots.screenshot({ fileName: entry.fileName });
        if (!one.ok) throw new Error(one.message);
        return one.bytes;
      },
    }));
  } catch {
    return [];
  }
}

/**
 * Every picture the user may choose for the icon or the gallery, in the dialog's order: the
 * pack picture, Try it's pictures, the things' stills, Play's screenshots. A source that cannot
 * be read gives none; nothing is sent anywhere.
 */
export async function pictureCandidates(session: PictureSession): Promise<PictureCandidate[]> {
  const [tryIt, things, play] = await Promise.all([
    tryItCandidates(session),
    thingCandidates(session),
    playCandidates(session),
  ]);
  return [...packCandidate(session), ...tryIt, ...things, ...play];
}

/** The picture kinds MCSuperMods offers from the computer (Modrinth takes these, M6). */
export const PICTURE_FILE_EXTENSIONS: readonly string[] = ['png', 'jpg', 'jpeg', 'gif', 'webp'];

/**
 * **A picture from my computer**: one picked file as a candidate, or `null` when none was
 * picked.
 */
export async function pictureFromComputer(dialogs: {
  pickFiles(opts: {
    title: string;
    filters?: { name: string; extensions: string[] }[];
  }): Promise<PickedFile[]>;
}): Promise<PictureCandidate | null> {
  const [picked] = await dialogs.pickFiles({
    title: 'Choose a picture for Modrinth',
    filters: [{ name: 'Pictures', extensions: [...PICTURE_FILE_EXTENSIONS] }],
  });
  if (picked === undefined) return null;
  const bytes = picked.data;
  return {
    key: `computer:${picked.name}`,
    from: 'computer',
    title: picked.name.replace(/\.[^.]+$/, ''),
    size: bytes.byteLength,
    read: async () => bytes,
  };
}

// Fitting ---------------------------------------------------------------------------------

/** The kinds Modrinth takes that MCSuperMods sends as they are. */
export type PictureKind = 'png' | 'jpg' | 'gif' | 'webp';

/** A picture's kind from its first bytes, or `null` for any other. */
export function pictureKind(bytes: Uint8Array): PictureKind | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'png';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'gif';
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

/** How {@link fitForModrinth} decodes and encodes (PNG out). */
export interface PictureCodec {
  decode(bytes: Uint8Array): Promise<PictureImage>;
  encode(image: PictureImage): Uint8Array;
}

/** What {@link fitForModrinth} answers. */
export interface FittedPicture {
  readonly bytes: Uint8Array;
  readonly kind: PictureKind;
  readonly width: number;
  readonly height: number;
  /** Whether MCSuperMods changed the picture (scaled, cut or re-encoded). */
  readonly changed: boolean;
}

/** Options of {@link fitForModrinth}. */
export interface FitOptions {
  /** The largest size in bytes: 5 MiB for the gallery by default, 256 KiB for an icon. */
  maxBytes?: number;
  /** An icon: cut square from the middle, at most {@link ICON_EDGE} a side. */
  icon?: boolean;
  /** Decodes and encodes: `CANVAS_CODEC` of `showcase/drawn-still.ts` in the app. */
  codec: PictureCodec;
}

/** The most times a picture is made smaller before MCSuperMods gives up. */
const MAX_TRIES = 16;

/** The square from the middle of `image`. */
export function squareCrop(image: PictureImage): PictureImage {
  const side = Math.min(image.width, image.height);
  if (image.width === side && image.height === side) return image;
  const left = Math.floor((image.width - side) / 2);
  const top = Math.floor((image.height - side) / 2);
  const data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    const from = ((top + y) * image.width + left) * 4;
    data.set(image.data.subarray(from, from + side * 4), y * side * 4);
  }
  return { width: side, height: side, data };
}

/**
 * `image` at `width` by `height`: shrunk by averaging the pixels each new pixel covers (weighted
 * by alpha, so clear pixels do not darken edges), grown by repeating pixels (blocky art stays
 * sharp).
 */
export function scaleImage(image: PictureImage, width: number, height: number): PictureImage {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (w === image.width && h === image.height) return image;
  const data = new Uint8ClampedArray(w * h * 4);
  if (w >= image.width && h >= image.height) {
    for (let y = 0; y < h; y += 1) {
      const sy = Math.min(image.height - 1, Math.floor((y * image.height) / h));
      for (let x = 0; x < w; x += 1) {
        const sx = Math.min(image.width - 1, Math.floor((x * image.width) / w));
        const from = (sy * image.width + sx) * 4;
        data.set(image.data.subarray(from, from + 4), (y * w + x) * 4);
      }
    }
    return { width: w, height: h, data };
  }
  const sxScale = image.width / w;
  const syScale = image.height / h;
  for (let y = 0; y < h; y += 1) {
    const y0 = y * syScale;
    const y1 = y0 + syScale;
    for (let x = 0; x < w; x += 1) {
      const x0 = x * sxScale;
      const x1 = x0 + sxScale;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let area = 0;
      for (let sy = Math.floor(y0); sy < Math.min(image.height, Math.ceil(y1)); sy += 1) {
        const wy = Math.min(sy + 1, y1) - Math.max(sy, y0);
        for (let sx = Math.floor(x0); sx < Math.min(image.width, Math.ceil(x1)); sx += 1) {
          const weight = wy * (Math.min(sx + 1, x1) - Math.max(sx, x0));
          if (weight <= 0) continue;
          const at = (sy * image.width + sx) * 4;
          const alpha = image.data[at + 3] ?? 0;
          r += (image.data[at] ?? 0) * alpha * weight;
          g += (image.data[at + 1] ?? 0) * alpha * weight;
          b += (image.data[at + 2] ?? 0) * alpha * weight;
          a += alpha * weight;
          area += weight;
        }
      }
      const to = (y * w + x) * 4;
      if (a > 0) {
        data[to] = r / a;
        data[to + 1] = g / a;
        data[to + 2] = b / a;
      }
      data[to + 3] = area > 0 ? a / area : 0;
    }
  }
  return { width: w, height: h, data };
}

/**
 * Fits a picture to Modrinth (ADR 0152 D7): a picture already of a kind Modrinth takes, under
 * `maxBytes` and (for an icon) square and small enough comes back as it is; any other is
 * decoded, cut square from its middle for an icon (at most {@link ICON_EDGE}, a small one grown
 * by whole numbers to at least {@link ICON_MIN_EDGE}), and encoded as PNG, made smaller until it
 * is under `maxBytes`.
 *
 * @throws Error When the bytes are not a picture, or it cannot be made small enough (the message
 * says so in words).
 */
export async function fitForModrinth(
  bytes: Uint8Array,
  options: FitOptions,
): Promise<FittedPicture> {
  const icon = options.icon === true;
  const maxBytes =
    options.maxBytes ?? (icon ? MODRINTH_ICON_MAX_BYTES : MODRINTH_GALLERY_MAX_BYTES);
  const codec = options.codec;
  const kind = pictureKind(bytes);
  let image: PictureImage;
  try {
    image = await codec.decode(bytes);
  } catch {
    throw new Error('This file is not a picture MCSuperMods can read (PNG, JPEG, GIF, WebP).');
  }
  const fitsIcon =
    !icon ||
    (image.width === image.height && image.width <= ICON_EDGE && image.width >= ICON_MIN_EDGE);
  if (kind !== null && bytes.byteLength <= maxBytes && fitsIcon) {
    return { bytes, kind, width: image.width, height: image.height, changed: false };
  }
  let shaped = image;
  if (icon) {
    shaped = squareCrop(shaped);
    if (shaped.width > ICON_EDGE) shaped = scaleImage(shaped, ICON_EDGE, ICON_EDGE);
    else if (shaped.width < ICON_MIN_EDGE) {
      const times = Math.ceil(ICON_MIN_EDGE / shaped.width);
      shaped = scaleImage(shaped, shaped.width * times, shaped.height * times);
    }
  }
  let encoded = codec.encode(shaped);
  for (let tries = 0; encoded.byteLength > maxBytes; tries += 1) {
    if (tries >= MAX_TRIES || (shaped.width <= 1 && shaped.height <= 1)) {
      throw new Error('This picture could not be made small enough for Modrinth.');
    }
    // PNG's size follows the pixel count: shrink both sides by the square root of the overshoot,
    // a little more, and at least a tenth each time.
    const factor = Math.min(0.9, Math.sqrt(maxBytes / encoded.byteLength) * 0.95);
    shaped = scaleImage(
      shaped,
      Math.max(1, Math.floor(shaped.width * factor)),
      Math.max(1, Math.floor(shaped.height * factor)),
    );
    encoded = codec.encode(shaped);
  }
  return {
    bytes: encoded,
    kind: 'png',
    width: shaped.width,
    height: shaped.height,
    changed: true,
  };
}
