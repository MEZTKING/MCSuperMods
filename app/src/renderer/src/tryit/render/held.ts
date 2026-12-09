/**
 * Items drawn in Try it's view (ADR 0147 D13; ADR 0142 D6 and D4, B1173). `TryItCanvas` calls
 * {@link drawHeld} after the practice players, with the depth buffer kept.
 *
 * - **In a mob's hand:** each item the mob pass noted this frame (`MobField.frame.hands`, at the
 *   hand bones of `msm:animated_model.hands`) is drawn as its flat picture at the bone, half a
 *   block across, turned with the arm (aiming with it while the mob shoots at you).
 * - **In a display block** (`msm:display`, the sim's `displaysIn`): each shown slot that holds an
 *   item draws it at the slot's offset, turn, size and spin: `item` upright, `flat` lying down,
 *   `block` as a small cube with the picture on each face. The display's own geo model is said to
 *   be drawn only in Minecraft.
 * - **Pictures:** an item's `layer0` from its item model (the project's files, then the
 *   Minecraft folder), else its `item/<name>` or `block/<name>` picture; an item with none, or one
 *   still loading, is a plain grey square. Lit by its cell's light.
 *
 * Positions and turns are MSM's own, about right; the game's item transforms are not read.
 * Part of the lazy Try it canvas chunk.
 */
import type { JsonObject } from '@msm/plugin-api';
import {
  type BlockPos,
  containerItems,
  type DisplayInArea,
  type DisplayLook,
  displayAnimation,
  displayStatesOf,
  displaysIn,
  readDisplays,
  type SimFiles,
} from '@msm/sim';
import { mat4 } from 'gl-matrix';
import { normaliseId, parseJsonObject } from '../../preview/model-chain';
import type { TryItArea } from '../session-source';
import { brightnessAt, type HandItem } from './mobs';
import { FLOATS_PER_VERTEX, type QuadRun } from './particles';
import { type AfterMobsPass, areaOfPass, BOX_FACES, batchFor } from './players';
import { type PortalPictureSource, readTexture } from './portal';

/** A held item's size in model units (half a block at a mob's own scale). */
export const HAND_ITEM_UNITS = 8;
/** Displays are read again from the area every this many frames (their slots change by commands). */
export const DISPLAY_REFRESH_FRAMES = 10;
/** A picture not yet loaded, or missing: plain grey. */
const PLAIN_GREY = 0.6;

/** One picture square to draw: its corners through `matrix` and its look. */
export interface ItemQuad {
  readonly item: string;
  readonly matrix: mat4;
  /** `item` and `flat`: one square; `block`: a cube. */
  readonly how: 'item' | 'flat' | 'block';
  readonly light: number;
}

/**
 * Where a mob's held item goes: at the hand bone's pivot, reaching forward and down the arm,
 * upright along the arm (bone matrices are in model units).
 */
export function handQuad(hand: HandItem): ItemQuad {
  const matrix = mat4.clone(hand.matrix);
  mat4.translate(matrix, matrix, [0, -HAND_ITEM_UNITS * 0.75, -HAND_ITEM_UNITS * 0.25]);
  mat4.rotateY(matrix, matrix, Math.PI / 2);
  mat4.scale(matrix, matrix, [HAND_ITEM_UNITS, HAND_ITEM_UNITS, HAND_ITEM_UNITS]);
  return { item: hand.item, matrix, how: 'item', light: hand.light };
}

/**
 * Where a display's shown items go (ADR 0142 D4): from the block's corner by the slot's offset,
 * turned by its rotation and by its spin (turns a second) at `seconds`, sized by its scale.
 */
export function displayQuads(
  display: Pick<DisplayInArea, 'pos' | 'items'>,
  seconds: number,
  light = 1,
): ItemQuad[] {
  const out: ItemQuad[] = [];
  const degrees = Math.PI / 180;
  for (const shown of display.items) {
    if (shown.item === undefined) continue;
    const matrix = mat4.fromTranslation(mat4.create(), [
      display.pos.x + shown.offset.x,
      display.pos.y + shown.offset.y,
      display.pos.z + shown.offset.z,
    ]);
    mat4.rotateY(matrix, matrix, (shown.rotation.y + shown.spin * seconds * 360) * degrees);
    mat4.rotateX(matrix, matrix, shown.rotation.x * degrees);
    mat4.rotateZ(matrix, matrix, shown.rotation.z * degrees);
    if (shown.how === 'flat') mat4.rotateX(matrix, matrix, -Math.PI / 2);
    mat4.scale(matrix, matrix, [shown.scale, shown.scale, shown.scale]);
    out.push({ item: shown.item, matrix, how: shown.how, light });
  }
  return out;
}

/** The corners of an upright square around the origin, one unit across, with its texture place. */
const SQUARE: readonly (readonly [number, number, number, number, number])[] = [
  [-0.5, -0.5, 0, 0, 1],
  [0.5, -0.5, 0, 1, 1],
  [0.5, 0.5, 0, 1, 0],
  [-0.5, 0.5, 0, 0, 0],
];
const QUAD_ORDER = [0, 1, 2, 0, 2, 3] as const;
const CUBE_UV: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 1],
  [1, 0],
  [0, 0],
];

/** Writes an item's square (or cube) into `out` at `offset`; returns the next offset. */
export function writeItemQuad(
  out: Float32Array,
  offset: number,
  quad: ItemQuad,
  rgb: number,
): number {
  const m = quad.matrix;
  let at = offset;
  const put = (x: number, y: number, z: number, u: number, v: number, shade: number) => {
    out[at] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[at + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[at + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    out[at + 3] = u;
    out[at + 4] = v;
    const c = rgb * quad.light * shade;
    out[at + 5] = c;
    out[at + 6] = c;
    out[at + 7] = c;
    out[at + 8] = 1;
    at += FLOATS_PER_VERTEX;
  };
  if (quad.how !== 'block') {
    for (const i of QUAD_ORDER) {
      const [x, y, z, u, v] = SQUARE[i] as (typeof SQUARE)[number];
      put(x, y, z, u, v, 1);
    }
    return at;
  }
  BOX_FACES.forEach((corners, face) => {
    const shade = face === 0 ? 1 : face === 1 ? 0.5 : face < 4 ? 0.8 : 0.65;
    for (const i of QUAD_ORDER) {
      const c = corners[i] as readonly [number, number, number];
      const [u, v] = CUBE_UV[i] as readonly [number, number];
      put(c[0] - 0.5, c[1] - 0.5, c[2] - 0.5, u, v, shade);
    }
  });
  return at;
}

/** Vertices an item takes. */
const vertexCount = (quad: ItemQuad): number => (quad.how === 'block' ? 36 : 6);

/** The picture of an item model: its `layer0`, else its first texture; `undefined` for none. */
export function modelPicture(model: JsonObject | null): string | undefined {
  const textures = model?.textures;
  if (typeof textures !== 'object' || textures === null || Array.isArray(textures))
    return undefined;
  const all = textures as Record<string, unknown>;
  const pick = all.layer0 ?? Object.values(all).find((value) => typeof value === 'string');
  return typeof pick === 'string' && !pick.startsWith('#') ? normaliseId(pick) : undefined;
}

/** The bytes of an item's picture, found as the module comment says; `null` for none. */
export async function itemPictureBytes(
  source: PortalPictureSource,
  item: string,
): Promise<Uint8Array | null> {
  const id = normaliseId(item);
  const colon = id.indexOf(':');
  const namespace = id.slice(0, colon);
  const path = id.slice(colon + 1);
  const modelPath = `assets/${namespace}/models/item/${path}.json`;
  const lowered = source.files.get(modelPath);
  let model: JsonObject | null = null;
  if (lowered !== undefined) {
    model = parseJsonObject(
      typeof lowered === 'string' ? new TextEncoder().encode(lowered) : lowered,
    );
  } else if (source.vanilla !== null) {
    model = parseJsonObject(await source.vanilla.readAsset(modelPath).catch(() => null));
  }
  const named = modelPicture(model);
  for (const texture of [named, `${namespace}:item/${path}`, `${namespace}:block/${path}`]) {
    if (texture === undefined) continue;
    const bytes = await readTexture(source, texture).catch(() => null);
    if (bytes !== null) return bytes;
  }
  return null;
}

/** Per-context pictures and display state. */
interface HeldState {
  readonly pictures: Map<string, WebGLTexture | null>;
  readonly loading: Set<string>;
  source: PortalPictureSource | null;
  vertices: Float32Array;
  frame: number;
  started: number;
  displays: DisplayInArea[];
  displayArea: TryItArea | null;
  displayFiles: SimFiles | null;
  displayWorld: unknown;
  /** Where the area's display blocks stand, kept by the world's changes after one full scan. */
  readonly displayAt: Map<string, BlockPos>;
  stopWatching: (() => void) | null;
}

const STATES = new WeakMap<WebGLRenderingContext, HeldState>();
const LOOKS = new WeakMap<SimFiles, Map<string, DisplayLook>>();

/** The display looks of the area's files, read once per set of files. */
function displayLooks(files: SimFiles): Map<string, DisplayLook> {
  let looks = LOOKS.get(files);
  if (looks === undefined) {
    looks = readDisplays(files);
    LOOKS.set(files, looks);
  }
  return looks;
}

/** Decodes a picture for `texImage2D`; `null` when it does not decode. */
async function decodePicture(bytes: Uint8Array): Promise<TexImageSource | null> {
  if (typeof createImageBitmap !== 'function') return null;
  return createImageBitmap(new Blob([bytes.slice()], { type: 'image/png' })).catch(() => null);
}

/** The texture of an item, loading it the first time; `undefined` while it loads. */
function pictureOf(
  gl: WebGLRenderingContext,
  state: HeldState,
  source: PortalPictureSource,
  item: string,
): WebGLTexture | null | undefined {
  if (state.source !== source) {
    // New files or a new reader: pictures are read again.
    for (const texture of state.pictures.values()) if (texture !== null) gl.deleteTexture(texture);
    state.pictures.clear();
    state.loading.clear();
    state.source = source;
  }
  if (state.pictures.has(item)) return state.pictures.get(item);
  if (!state.loading.has(item)) {
    state.loading.add(item);
    void itemPictureBytes(source, item)
      .then((bytes) => (bytes === null ? null : decodePicture(bytes)))
      .then((image) => {
        if (state.source !== source) return;
        state.loading.delete(item);
        if (image === null) {
          state.pictures.set(item, null);
          return;
        }
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        state.pictures.set(item, texture);
      });
  }
  return undefined;
}

/** One display block's entry, read as `displaysIn` reads it; `null` when it is no longer one. */
function displayAt(
  area: TryItArea,
  looks: ReadonlyMap<string, DisplayLook>,
  pos: BlockPos,
): DisplayInArea | null {
  const world = area.source.world;
  const state = world.get(pos);
  if (state === null) return null;
  const look = looks.get(state.name);
  if (look === undefined) return null;
  const states = displayStatesOf(state);
  const held = containerItems(world.blockEntity(pos) as JsonObject | undefined);
  const animation = displayAnimation(look, states);
  return {
    pos,
    block: state.name,
    look,
    states,
    ...(animation === undefined ? {} : { animation }),
    items: look.items.map((item) => {
      const stack = held.find((entry) => entry.slot === item.slot)?.stack;
      return stack === undefined ? item : { ...item, item: stack.id };
    }),
  };
}

/**
 * The area's display blocks: one full scan when the area or its files change, then the world's
 * changes keep the list of places, and each place's items are read again every
 * {@link DISPLAY_REFRESH_FRAMES} frames (items put in a block change no block state).
 */
function displaysNow(state: HeldState, area: TryItArea | null): DisplayInArea[] {
  if (area === null) return [];
  const looks = displayLooks(area.files);
  if (
    area !== state.displayArea ||
    area.files !== state.displayFiles ||
    area.source.world !== state.displayWorld
  ) {
    state.stopWatching?.();
    state.stopWatching = null;
    state.displayArea = area;
    state.displayFiles = area.files;
    state.displayWorld = area.source.world;
    state.displayAt.clear();
    state.displays = looks.size === 0 ? [] : displaysIn(area.source.world, looks);
    for (const display of state.displays) {
      state.displayAt.set(`${display.pos.x},${display.pos.y},${display.pos.z}`, display.pos);
      if (display.look.model !== undefined) {
        area.mobField.sayOnce(
          `display-model:${display.block}`,
          `the model a display block (${display.block}) plays; the preview draws only the items it shows`,
        );
      }
    }
    if (looks.size > 0) {
      const places = state.displayAt;
      state.stopWatching = area.source.world.onChange((change) => {
        const key = `${change.pos.x},${change.pos.y},${change.pos.z}`;
        if (change.state !== null && looks.has(change.state.name)) {
          places.set(key, { x: change.pos.x, y: change.pos.y, z: change.pos.z });
        } else {
          places.delete(key);
        }
      });
    }
    return state.displays;
  }
  if (state.frame % DISPLAY_REFRESH_FRAMES === 0) {
    const out: DisplayInArea[] = [];
    for (const pos of state.displayAt.values()) {
      const display = displayAt(area, looks, pos);
      if (display === null) continue;
      out.push(display);
      if (display.look.model !== undefined) {
        area.mobField.sayOnce(
          `display-model:${display.block}`,
          `the model a display block (${display.block}) plays; the preview draws only the items it shows`,
        );
      }
    }
    state.displays = out;
  }
  return state.displays;
}

/** Draws held and displayed items; returns how many were drawn. */
export function drawHeld(pass: AfterMobsPass): number {
  if (pass.mobs === null) return 0;
  const area = areaOfPass(pass);
  const { gl } = pass;
  let state = STATES.get(gl);
  if (state === undefined) {
    state = {
      pictures: new Map(),
      loading: new Set(),
      source: null,
      vertices: new Float32Array(0),
      frame: 0,
      started: typeof performance === 'undefined' ? 0 : performance.now(),
      displays: [],
      displayArea: null,
      displayFiles: null,
      displayWorld: null,
      displayAt: new Map(),
      stopWatching: null,
    };
    STATES.set(gl, state);
  }
  const frame = pass.mobs.frame;
  const source =
    pass.source ??
    frame?.source ??
    (area === null
      ? null
      : { files: area.files, folders: area.target.folders.resource, vanilla: null });
  if (source === null) return 0;
  const light = pass.light ?? frame?.light ?? null;
  // The mob pass draws (and notes hands) only while there are mobs.
  const quads: ItemQuad[] = pass.mobs.size === 0 ? [] : (frame?.hands ?? []).map(handQuad);
  const seconds =
    ((typeof performance === 'undefined' ? 0 : performance.now()) - state.started) / 1000;
  for (const display of displaysNow(state, area)) {
    const centre = { x: display.pos.x + 0.5, y: display.pos.y, z: display.pos.z + 0.5 };
    quads.push(...displayQuads(display, seconds, brightnessAt(light, centre, 1)));
  }
  state.frame += 1;
  if (quads.length === 0) return 0;
  let needed = 0;
  for (const quad of quads) needed += vertexCount(quad) * FLOATS_PER_VERTEX;
  if (state.vertices.length < needed) state.vertices = new Float32Array(needed);
  const batch = batchFor(gl);
  const runs: QuadRun[] = [];
  let offset = 0;
  for (const quad of quads) {
    const picture = pictureOf(gl, state, source, quad.item);
    const first = offset / FLOATS_PER_VERTEX;
    offset = writeItemQuad(state.vertices, offset, quad, picture ? 1 : PLAIN_GREY);
    runs.push({
      texture: picture ?? batch.white,
      first,
      count: vertexCount(quad),
      cutout: 0.1,
      depthWrite: true,
    });
  }
  const clip = mat4.multiply(mat4.create(), pass.projection, pass.view);
  batch.draw(clip, state.vertices.subarray(0, offset), runs);
  return quads.length;
}
