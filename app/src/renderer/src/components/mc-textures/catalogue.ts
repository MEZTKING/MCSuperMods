/**
 * The small, eagerly loaded half of the textures of the user's own Minecraft (ADR 0129 D4, ADR
 * 0150 D4): what a texture is, the folder a path names, texture names, the animation timing,
 * and Minecraft's sidecars handed over with a pick. The listing, the folders' words and the
 * search are in `listing.ts`, loaded with the picker. Pure: no DOM, so it runs in Node tests.
 *
 * @packageDocumentation
 */

/**
 * A folder id: the name of a folder below `textures/` in the user's jar, `equipment` for the
 * armour layers below `entity/equipment/` and `title` for the asset store's title screen
 * pictures (their words: `MC_TEXTURE_FOLDERS` in `listing.ts`).
 */
export type McTextureFolder = string;

/** A picked Minecraft texture: its picture and its sidecar. */
export interface McTexturePick {
  readonly texture: McTexture;
  /** The PNG as the user's jar has it, read now (never stored by MSM until the user saves). */
  readonly bytes: Uint8Array;
  /**
   * Minecraft's own `.png.mcmeta` beside it (`pickSidecar`: `metaChange` copies it while
   * the picture keeps its size, and writes MSM's own animation sidecar for a strip of another
   * size), or `null` when it has none. For a picture that is not a PNG, `animationMeta` of
   * the sidecar.
   */
  readonly mcmeta: Uint8Array | null;
}

/** The jar folder all vanilla textures live in. */
export const MC_TEXTURES_PREFIX = 'assets/minecraft/textures/';

/** The asset store's key prefix of its pictures (ADR 0150 D9 allows them). */
export const MC_STORE_TEXTURES_PREFIX = 'minecraft/textures/';

/** The folder below `textures/` that holds the armour layers, shown as its own folder. */
const EQUIPMENT_PREFIX = 'entity/equipment/';

/** The folder below `textures/` of the store's title screen pictures. */
const TITLE_PREFIX = 'gui/title/';

/** One texture of the user's Minecraft. */
export interface McTexture {
  /**
   * Where the picture is read: the jar path (`assets/minecraft/textures/block/stone.png`) or the
   * asset store key (`minecraft/textures/gui/title/background/panorama_0.png`).
   */
  readonly jarPath: string;
  /** `jar` for the client jar, `store` for the launcher's asset store. */
  readonly source: 'jar' | 'store';
  /** The asset path in the `minecraft` namespace, `textures/block/stone.png`. */
  readonly assetPath: string;
  /** The texture id, `minecraft:block/stone` (under More options only). */
  readonly id: string;
  readonly folder: McTextureFolder;
  /** The name made from the file name: `Stone`, `Full (heart)`. */
  readonly name: string;
  /**
   * Whether Minecraft keeps a `.png.mcmeta` beside it (an animation, or a screen sprite's
   * scaling and border): a change copies it (ADR 0150 D4).
   */
  readonly sidecar: boolean;
  /** Whether it moves: a sidecar outside the screens' sprites (`Moving` on its card). */
  readonly animated: boolean;
}

/** `brown_mooshroom` as `Brown mooshroom`. */
export function words(part: string): string {
  const text = part.replace(/[_-]+/g, ' ').trim();
  return text === '' ? part : text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The name of a texture from its path below its folder (`stone`, `cow/brown_mooshroom`,
 * `sprites/hud/heart/full`): the file name in words, and the folder it sits in when the file
 * name does not already say it (`Full (heart)`, `Normal (chest)`).
 */
export function textureName(pathInFolder: string): string {
  const parts = pathInFolder.split('/');
  const file = parts[parts.length - 1] ?? pathInFolder;
  const parent = parts.length > 1 ? parts[parts.length - 2] : undefined;
  const name = words(file);
  if (parent === undefined || parent === 'sprites' || file.includes(parent)) return name;
  return `${name} (${words(parent).toLowerCase()})`;
}

/**
 * The folder and the path below it of a texture path below `textures/` (`block/stone`,
 * `entity/equipment/humanoid/diamond`), or `null` when it is not in a folder.
 */
export function texturePlaceOf(
  rest: string,
  source: 'jar' | 'store',
): { folder: McTextureFolder; inFolder: string } | null {
  if (source === 'store' && rest.startsWith(TITLE_PREFIX)) {
    return { folder: 'title', inFolder: rest.slice(TITLE_PREFIX.length) };
  }
  if (rest.startsWith(EQUIPMENT_PREFIX)) {
    return { folder: 'equipment', inFolder: rest.slice(EQUIPMENT_PREFIX.length) };
  }
  const slash = rest.indexOf('/');
  if (slash <= 0) return null;
  return { folder: rest.slice(0, slash), inFolder: rest.slice(slash + 1) };
}

/**
 * The folder a texture path names (`textures/block/x.png` -> `block`,
 * `textures/entity/equipment/humanoid/x.png` -> `equipment`), or `undefined` when the path is
 * not a picture in a folder below `textures/`.
 */
export function folderOfPath(path: string): McTextureFolder | undefined {
  const rest = /(?:^|[/:])textures\/(.+)$/.exec(path)?.[1];
  if (rest === undefined) return undefined;
  return texturePlaceOf(rest, 'jar')?.folder;
}

type JsonObject = { [key: string]: unknown };

/**
 * MSM's own `.png.mcmeta` for a texture started from an animated Minecraft texture: the
 * `animation` timing read from the vanilla sidecar (frame time, interpolation, frame order and
 * frame size: numbers, not pictures), written with sorted keys, so the user's strip animates as
 * the game's does. `null` when the sidecar has no animation or cannot be read.
 */
export function animationMeta(vanilla: Uint8Array | null): Uint8Array | null {
  if (vanilla === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(vanilla));
  } catch {
    return null;
  }
  const animation =
    typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as JsonObject).animation
      : undefined;
  if (typeof animation !== 'object' || animation === null || Array.isArray(animation)) return null;
  const source = animation as JsonObject;
  const out: JsonObject = {};
  for (const key of ['frames', 'frametime', 'height', 'interpolate', 'width'] as const) {
    const value = source[key];
    if (key === 'interpolate' ? typeof value === 'boolean' : value !== undefined) {
      if (key === 'frames' ? Array.isArray(value) : key === 'interpolate' || isCount(value)) {
        out[key] = value;
      }
    }
  }
  return new TextEncoder().encode(`${JSON.stringify({ animation: out }, null, 2)}\n`);
}

function isCount(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/** Whether a picture of `width` by `height` is an animation strip (frames stacked, square). */
export function isStrip(width: number, height: number): boolean {
  return width > 0 && height > width && height % width === 0;
}

/** The width and height of a PNG from its header, or `null` when it is not a PNG. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24 || bytes[0] !== 0x89 || bytes[1] !== 0x50) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** What MSM knows of a Minecraft sidecar handed over with a pick (ADR 0150 D4). */
export interface MinecraftSidecar {
  /** Minecraft's own `.png.mcmeta`, as the user's game has it. */
  readonly bytes: Uint8Array;
  /** The size of Minecraft's picture it belongs to. */
  readonly width: number;
  readonly height: number;
  /** {@link animationMeta} of it: MSM's own sidecar for a strip whose frames changed. */
  readonly animation: Uint8Array | null;
}

/**
 * Minecraft's sidecars handed over with picks, by the bytes object the pick carries as its
 * `mcmeta`. The painter, New texture and the Studios pass that object on unchanged to
 * `metaChange`, which looks it up here to copy Minecraft's own sidecar when the picture keeps
 * its size; a sidecar that is not here is MSM's own animation sidecar (as before ADR 0150).
 */
const SIDECARS = new WeakMap<Uint8Array, MinecraftSidecar>();

/**
 * The `mcmeta` a pick hands over for Minecraft's `sidecar` of a picture of `width` by `height`:
 * a copy of Minecraft's bytes, known to {@link minecraftSidecarOf}.
 */
export function pickSidecar(sidecar: Uint8Array, width: number, height: number): Uint8Array {
  const bytes = sidecar.slice();
  SIDECARS.set(bytes, { bytes, width, height, animation: animationMeta(sidecar) });
  return bytes;
}

/** The Minecraft sidecar a pick's `mcmeta` stands for, or `undefined` for MSM's own. */
export function minecraftSidecarOf(mcmeta: Uint8Array): MinecraftSidecar | undefined {
  return SIDECARS.get(mcmeta);
}
