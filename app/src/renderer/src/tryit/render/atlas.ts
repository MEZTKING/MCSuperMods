/**
 * Try it's own texture atlas (ADR 0147 D11, B1171). Pictures keep their size: each tile sits in
 * a power-of-two cell, the cells packed largest first in Z order (so every cell lands aligned
 * and the square fills without gaps), and deepslate's chunk builder draws any rectangle's UVs
 * at full size (B1157 TQ13). Animated pictures play by their `.png.mcmeta` (`frametime`,
 * `frames`, `interpolate` blended): the atlas holds one frame a tile, the strips stay on the CPU,
 * and {@link TryItAtlas.tick} writes the tiles whose frame changed when the area's clock moves a
 * tick on; {@link TryItAtlas.upload} copies only those tiles with `texSubImage2D`. There are no
 * mipmaps (TL11). The structure preview keeps deepslate's atlas.
 *
 * Pure but for {@link decodePicture}, the browser's decoder: the packing and the frames are
 * tested without a DOM.
 *
 * Part of the lazy Try it chunk.
 */

import type { Identifier } from 'deepslate/core';
import type { TextureAtlasProvider } from 'deepslate/render';
import {
  type AnimationFrame,
  frameRect,
  parseTextureAnimation,
  stepAtTick,
  stepStartTick,
  type TextureAnimation,
  TICK_MS,
} from '../../preview/animation';

/** A decoded picture: straight (not premultiplied) RGBA rows, top to bottom. */
export interface Picture {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Decodes a picture's bytes; `null` when it cannot be decoded. */
export type DecodePicture = (blob: Blob) => Promise<Picture | null>;

/** The largest atlas side drawn; larger pictures are scaled down until the atlas fits. */
export const MAX_ATLAS_SIDE = 4096;

/** The side of the missing-texture checker, deepslate's own look (black and magenta). */
const MISSING_SIDE = 16;

/** The smallest power of two at or above `value` (at least 1). */
export function powerOfTwoAtLeast(value: number): number {
  let side = 1;
  while (side < value) side *= 2;
  return side;
}

/** The point of a Z-order (Morton) index: x from the even bits, y from the odd ones. */
export function mortonPoint(index: number): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (let bit = 0; bit < 16; bit += 1) {
    x |= ((index >>> (2 * bit)) & 1) << bit;
    y |= ((index >>> (2 * bit + 1)) & 1) << bit;
  }
  return { x, y };
}

/** A tile to place: its id and its size in pixels. */
export interface PackInput {
  id: string;
  width: number;
  height: number;
}

/** A placed tile: its cell's corner, the cell's side and the atlas side. */
export interface PackedTile {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  cell: number;
}

/** The packing of a set of tiles into one square atlas. */
export interface Packing {
  side: number;
  tiles: PackedTile[];
}

/**
 * Packs tiles into power-of-two cells (the cell's side is the next power of two of the tile's
 * larger side), largest cell first, then by id; each cell is placed at the Z-order position of
 * the area placed before it, so cells of non-increasing power-of-two sides never overlap and the
 * atlas is the smallest power-of-two square holding them all.
 */
export function packTiles(inputs: readonly PackInput[]): Packing {
  const sized = inputs.map((tile) => ({
    ...tile,
    cell: powerOfTwoAtLeast(Math.max(1, tile.width, tile.height)),
  }));
  sized.sort((a, b) => b.cell - a.cell || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let area = 0;
  let largest = 1;
  for (const tile of sized) {
    area += tile.cell * tile.cell;
    largest = Math.max(largest, tile.cell);
  }
  let side = largest;
  while (side * side < area) side *= 2;
  let cursor = 0;
  const tiles = sized.map((tile) => {
    const { x, y } = mortonPoint(cursor);
    cursor += tile.cell * tile.cell;
    return { id: tile.id, x, y, width: tile.width, height: tile.height, cell: tile.cell };
  });
  return { side, tiles };
}

/** A picture scaled by nearest pixels to `width` by `height`. */
export function scalePicture(picture: Picture, width: number, height: number): Picture {
  if (width === picture.width && height === picture.height) return picture;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const sy = Math.floor((y * picture.height) / height);
    for (let x = 0; x < width; x += 1) {
      const sx = Math.floor((x * picture.width) / width);
      const from = (sy * picture.width + sx) * 4;
      const to = (y * width + x) * 4;
      data[to] = picture.data[from] as number;
      data[to + 1] = picture.data[from + 1] as number;
      data[to + 2] = picture.data[from + 2] as number;
      data[to + 3] = picture.data[from + 3] as number;
    }
  }
  return { width, height, data };
}

/** One texture as the atlas keeps it: its frames (one for a still picture) and how they play. */
export interface AtlasTexture {
  id: string;
  /** The size of one frame. */
  width: number;
  height: number;
  /** Each frame of the strip, `width` by `height`, in strip order. */
  frames: Uint8ClampedArray[];
  /** The playback sequence; `null` for a still picture. */
  animation: TextureAnimation | null;
  /** Whether frames longer than a tick blend into the next one. */
  interpolate: boolean;
}

/** Reads a texture's frames from its decoded strip and its sidecar's parsed JSON (or `null`). */
export function textureFromPicture(id: string, picture: Picture, sidecar: unknown): AtlasTexture {
  const animation =
    sidecar === null ? null : parseTextureAnimation(sidecar, picture.width, picture.height);
  if (animation === null || animation.frameCount < 2) {
    return {
      id,
      width: picture.width,
      height: picture.height,
      frames: [picture.data],
      animation: null,
      interpolate: false,
    };
  }
  const frames: Uint8ClampedArray[] = [];
  for (let index = 0; index < animation.frameCount; index += 1) {
    const rect = frameRect(animation, index, picture.width);
    const frame = new Uint8ClampedArray(rect.width * rect.height * 4);
    for (let row = 0; row < rect.height; row += 1) {
      const start = ((rect.y + row) * picture.width + rect.x) * 4;
      frame.set(picture.data.subarray(start, start + rect.width * 4), row * rect.width * 4);
    }
    frames.push(frame);
  }
  const animationJson = (sidecar as { animation?: { interpolate?: unknown } }).animation;
  return {
    id,
    width: animation.frameWidth,
    height: animation.frameHeight,
    frames,
    animation,
    interpolate: animationJson?.interpolate === true,
  };
}

/** What a tile shows at a tick: a frame, and the next one blended in by `blend` (0 to 1). */
export interface FrameState {
  index: number;
  next: number;
  blend: number;
}

/**
 * The frame an animation shows at `tick` (whole game ticks, wrapping around the loop). With
 * `interpolate`, a frame shown for `time` ticks blends towards the next frame of the sequence by
 * `ticks into it / time`, as the game's interpolated textures do.
 */
export function frameStateAt(
  animation: TextureAnimation,
  interpolate: boolean,
  tick: number,
): FrameState {
  const step = stepAtTick(animation, tick);
  const frame = animation.frames[step] as AnimationFrame;
  if (!interpolate || frame.time < 2) return { index: frame.index, next: frame.index, blend: 0 };
  const length = animation.frames.reduce((sum, each) => sum + each.time, 0);
  const into = (((Math.floor(tick) % length) + length) % length) - stepStartTick(animation, step);
  const next = (animation.frames[(step + 1) % animation.frames.length] as AnimationFrame).index;
  return { index: frame.index, next, blend: next === frame.index ? 0 : into / frame.time };
}

/** Writes `state`'s pixels of `texture` into `out` (`width * height * 4` long). */
export function writeFrame(texture: AtlasTexture, state: FrameState, out: Uint8ClampedArray): void {
  const from = texture.frames[state.index] as Uint8ClampedArray;
  if (state.blend === 0) {
    out.set(from);
    return;
  }
  const to = texture.frames[state.next] as Uint8ClampedArray;
  const keep = 1 - state.blend;
  for (let i = 0; i < out.length; i += 1) {
    out[i] = (from[i] as number) * keep + (to[i] as number) * state.blend;
  }
}

/** An animated tile's place in the atlas. */
interface AnimatedTile {
  texture: AtlasTexture & { animation: TextureAnimation };
  x: number;
  y: number;
}

/** What an atlas image of this module holds beyond its first frames. */
interface AtlasAnimations {
  tiles: AnimatedTile[];
  /** Bytes of every strip kept on the CPU. */
  stripBytes: number;
}

/** The animations of each atlas image this module made, found by {@link TryItAtlas}. */
const animationsOf = new WeakMap<object, AtlasAnimations>();

/** deepslate's atlas provider over a packed atlas image. */
export class TryItTextureAtlas implements TextureAtlasProvider {
  readonly image: ImageData;
  private readonly uvs: ReadonlyMap<string, [number, number, number, number]>;
  private readonly missing: [number, number, number, number];

  constructor(
    image: ImageData,
    uvs: ReadonlyMap<string, [number, number, number, number]>,
    missing: [number, number, number, number],
  ) {
    this.image = image;
    this.uvs = uvs;
    this.missing = missing;
  }

  getTextureAtlas(): ImageData {
    return this.image;
  }

  getTextureUV(id: Identifier): [number, number, number, number] {
    return this.uvs.get(id.toString()) ?? this.missing;
  }

  /** One atlas pixel in texture coordinates: deepslate's shader keeps half of it inside a tile. */
  getPixelSize(): number {
    return 1 / this.image.width;
  }
}

/** An image the browser can upload where there is `ImageData`, else a plain object (tests). */
function makeImage(data: Uint8ClampedArray, side: number): ImageData {
  if (typeof ImageData === 'function') {
    return new ImageData(data as Uint8ClampedArray<ArrayBuffer>, side, side);
  }
  return { width: side, height: side, data, colorSpace: 'srgb' } as unknown as ImageData;
}

/** deepslate's missing-texture checker: black, magenta in the top-left and bottom-right. */
function missingPicture(): Picture {
  const data = new Uint8ClampedArray(MISSING_SIDE * MISSING_SIDE * 4);
  const half = MISSING_SIDE / 2;
  for (let y = 0; y < MISSING_SIDE; y += 1) {
    for (let x = 0; x < MISSING_SIDE; x += 1) {
      const magenta = x < half === y < half;
      const at = (y * MISSING_SIDE + x) * 4;
      data[at] = magenta ? 255 : 0;
      data[at + 2] = magenta ? 255 : 0;
      data[at + 3] = 255;
    }
  }
  return { width: MISSING_SIDE, height: MISSING_SIDE, data };
}

/** Copies `width` by `height` pixels from `from` into the atlas `image` at `x`, `y`. */
function blit(
  image: Uint8ClampedArray,
  side: number,
  from: Uint8ClampedArray,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  for (let row = 0; row < height; row += 1) {
    image.set(from.subarray(row * width * 4, (row + 1) * width * 4), ((y + row) * side + x) * 4);
  }
}

/** Halves every texture whose larger side is `side` or more, frame by frame. */
function halveLargest(textures: AtlasTexture[], side: number): AtlasTexture[] {
  return textures.map((texture) => {
    if (Math.max(texture.width, texture.height) < side) return texture;
    const width = Math.max(1, Math.floor(texture.width / 2));
    const height = Math.max(1, Math.floor(texture.height / 2));
    return {
      ...texture,
      width,
      height,
      frames: texture.frames.map(
        (frame) =>
          scalePicture({ width: texture.width, height: texture.height, data: frame }, width, height)
            .data,
      ),
    };
  });
}

/**
 * Packs textures into one atlas image, the missing checker among them, and registers its
 * animations for {@link TryItAtlas}. Pictures that would make the atlas wider than
 * {@link MAX_ATLAS_SIDE} are halved, largest first, until it fits.
 */
export function packAtlas(textures: readonly AtlasTexture[]): TryItTextureAtlas {
  const missingId = '';
  const missing = missingPicture();
  let all: AtlasTexture[] = [
    {
      id: missingId,
      width: missing.width,
      height: missing.height,
      frames: [missing.data],
      animation: null,
      interpolate: false,
    },
    ...textures,
  ];
  let packing = packTiles(all);
  while (packing.side > MAX_ATLAS_SIDE) {
    const largest = Math.max(...all.map((texture) => Math.max(texture.width, texture.height)));
    if (largest <= MISSING_SIDE) break;
    all = halveLargest(all, largest);
    packing = packTiles(all);
  }
  const { side } = packing;
  const data = new Uint8ClampedArray(side * side * 4);
  const byId = new Map(all.map((texture) => [texture.id, texture]));
  const uvs = new Map<string, [number, number, number, number]>();
  const animated: AnimatedTile[] = [];
  let stripBytes = 0;
  let missingUv: [number, number, number, number] = [
    0,
    0,
    MISSING_SIDE / side,
    MISSING_SIDE / side,
  ];
  for (const tile of packing.tiles) {
    const texture = byId.get(tile.id) as AtlasTexture;
    blit(
      data,
      side,
      texture.frames[0] as Uint8ClampedArray,
      tile.x,
      tile.y,
      texture.width,
      texture.height,
    );
    const uv: [number, number, number, number] = [
      tile.x / side,
      tile.y / side,
      (tile.x + texture.width) / side,
      (tile.y + texture.height) / side,
    ];
    if (tile.id === missingId) missingUv = uv;
    else uvs.set(tile.id, uv);
    if (texture.animation !== null) {
      animated.push({ texture: texture as AnimatedTile['texture'], x: tile.x, y: tile.y });
      stripBytes += texture.frames.reduce((sum, frame) => sum + frame.byteLength, 0);
    }
  }
  const image = makeImage(data, side);
  if (animated.length > 0) animationsOf.set(image, { tiles: animated, stripBytes });
  return new TryItTextureAtlas(image, uvs, missingUv);
}

/** Decodes with the browser: an image bitmap drawn on a canvas and read back. */
export const decodePicture: DecodePicture = async (blob) => {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob, {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
  } catch {
    return null;
  }
  try {
    const { width, height } = bitmap;
    if (width < 1 || height < 1) return null;
    const canvas: OffscreenCanvas | HTMLCanvasElement =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement('canvas'), { width, height });
    const context = canvas.getContext('2d') as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D
      | null;
    if (context === null) return null;
    context.drawImage(bitmap, 0, 0);
    return { width, height, data: context.getImageData(0, 0, width, height).data };
  } finally {
    bitmap.close();
  }
};

/** A sidecar's JSON, or `null` when it is missing or not JSON. */
function sidecarJson(bytes: Uint8Array | string | undefined): unknown {
  if (bytes === undefined) return null;
  try {
    return JSON.parse(
      typeof bytes === 'string' ? bytes : new TextDecoder().decode(bytes),
    ) as unknown;
  } catch {
    return null;
  }
}

/**
 * Builds Try it's atlas from pictures and their `.png.mcmeta` sidecars (by texture id). A
 * picture the decoder refuses is left out, so deepslate draws the missing checker for it.
 */
export async function buildTryItAtlas(
  textures: Record<string, Blob>,
  sidecars: Readonly<Record<string, Uint8Array | string>> = {},
  decode: DecodePicture = decodePicture,
): Promise<TryItTextureAtlas> {
  const ids = Object.keys(textures).sort();
  const decoded = await Promise.all(
    ids.map(async (id) => {
      const picture = await decode(textures[id] as Blob).catch(() => null);
      return picture === null ? null : textureFromPicture(id, picture, sidecarJson(sidecars[id]));
    }),
  );
  return packAtlas(decoded.filter((texture): texture is AtlasTexture => texture !== null));
}

/** A changed tile: where it goes and its pixels, `width` by `height`. */
interface ChangedTile {
  x: number;
  y: number;
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
}

/** How much the atlas keeps. */
export interface AtlasMemory {
  /** The atlas image (one frame a tile). */
  atlasBytes: number;
  /** The animation strips kept on the CPU. */
  stripBytes: number;
  /** Animated tiles. */
  animated: number;
}

/** The atlas the blocks are drawn with; animated tiles play by the area's clock. */
export class TryItAtlas {
  readonly image: ImageData;
  private readonly tiles: AnimatedTile[];
  private readonly stripBytes: number;
  /** Each animated tile's current pixels and the state they show. */
  private readonly shown: { pixels: Uint8ClampedArray; key: string }[];
  private readonly changed = new Set<number>();
  private lastTick = Number.NaN;
  private filtered = false;

  constructor(image: ImageData) {
    this.image = image;
    const animations = animationsOf.get(image);
    this.tiles = animations?.tiles ?? [];
    this.stripBytes = animations?.stripBytes ?? 0;
    this.shown = this.tiles.map(({ texture }) => ({
      pixels: new Uint8ClampedArray(texture.width * texture.height * 4),
      key: '0:0:0',
    }));
  }

  /** The number of animated tiles. */
  get animated(): number {
    return this.tiles.length;
  }

  /** What the atlas keeps in memory. */
  memory(): AtlasMemory {
    return {
      atlasBytes: this.image.width * this.image.height * 4,
      stripBytes: this.stripBytes,
      animated: this.tiles.length,
    };
  }

  /**
   * Moves animations on to `nowMs` (the area's clock): each tile whose frame (or blend) changed
   * is written into {@link image} and kept for {@link upload}. True when the atlas changed.
   */
  tick(nowMs: number): boolean {
    if (this.tiles.length === 0) return false;
    const tick = Math.floor(nowMs / TICK_MS);
    if (tick === this.lastTick) return false;
    this.lastTick = tick;
    let any = false;
    this.tiles.forEach((tile, i) => {
      const { texture } = tile;
      const state = frameStateAt(texture.animation, texture.interpolate, tick);
      const key = `${state.index}:${state.next}:${state.blend}`;
      const shown = this.shown[i] as { pixels: Uint8ClampedArray; key: string };
      if (key === shown.key) return;
      shown.key = key;
      writeFrame(texture, state, shown.pixels);
      blit(
        this.image.data,
        this.image.width,
        shown.pixels,
        tile.x,
        tile.y,
        texture.width,
        texture.height,
      );
      this.changed.add(i);
      any = true;
    });
    return any;
  }

  /** The tiles changed since the last {@link upload}, and forgets them. */
  takeChanged(): ChangedTile[] {
    const out: ChangedTile[] = [];
    for (const i of [...this.changed].sort((a, b) => a - b)) {
      const tile = this.tiles[i] as AnimatedTile;
      out.push({
        x: tile.x,
        y: tile.y,
        width: tile.texture.width,
        height: tile.texture.height,
        pixels: (this.shown[i] as { pixels: Uint8ClampedArray }).pixels,
      });
    }
    this.changed.clear();
    return out;
  }

  /**
   * Copies the changed tiles into `texture` with `texSubImage2D` and returns how many. The
   * texture is sampled without mipmaps from then on (TL11), so far tiles never show an old frame.
   */
  upload(gl: WebGLRenderingContext, texture: WebGLTexture): number {
    const changed = this.takeChanged();
    if (changed.length === 0) return 0;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (!this.filtered) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      this.filtered = true;
    }
    for (const tile of changed) {
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        tile.x,
        tile.y,
        tile.width,
        tile.height,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array(tile.pixels.buffer, tile.pixels.byteOffset, tile.pixels.byteLength),
      );
    }
    return changed.length;
  }
}
