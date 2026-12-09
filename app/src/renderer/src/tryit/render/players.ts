/**
 * Practice players drawn in Try it (ADR 0147 D13; ADR 0132's reserve B914, B1173). `TryItCanvas`
 * calls {@link drawPlayers} after the mobs, with the depth buffer kept.
 *
 * Each practice player in the game is drawn as MSM's own plain body ({@link PLAYER_PARTS}: a head,
 * a body, two arms and two legs of plain boxes, not a Minecraft skin), its clothes in its team's
 * colour (a neutral grey-blue without a team), turned to where it looks, its arms and legs
 * swinging while it walks, lit by its cell's light, with a name plate over it. A player who left
 * the game or is dead is not drawn. The players are those of the store's area whose mob field
 * the canvas draws, so a Showcase clip draws none.
 *
 * Part of the lazy Try it canvas chunk.
 */
import type { PracticeView, Vec3 } from '@msm/sim';
import { mat4 } from 'gl-matrix';
import type { TryItArea } from '../session-source';
import { useTryItStore } from '../tryit-store';
import type { LightReader } from './light';
import {
  brightnessAt,
  defaultMakePlate,
  type MobField,
  type PlatePicture,
  turnTowards,
  writePlate,
} from './mobs';
import { cameraAxes, FLOATS_PER_VERTEX, pixelTexture, QuadBatch, QuadCollector } from './particles';
import type { PortalPictureSource } from './portal';

/** What a pass drawn after the mobs gets each frame. */
export interface AfterMobsPass {
  readonly gl: WebGLRenderingContext;
  readonly projection: mat4;
  readonly view: mat4;
  readonly eye: { readonly x: number; readonly y: number; readonly z: number };
  readonly partialTick: number;
  readonly mobs: MobField | null;
  /** The area's light (`LightDrawing.current`); absent: the mob pass's last, else none. */
  readonly light?: LightReader | null;
  /** Where pictures are read; absent: the mob pass's last, else the area's own files. */
  readonly source?: PortalPictureSource;
  /** Milliseconds since the last frame (absent: one frame at 60 a second). */
  readonly elapsedMs?: number;
  /**
   * Where the pass puts its quads, drawn later by the canvas in one batched draw (B1180); absent:
   * the pass draws its own at once.
   */
  readonly quads?: QuadCollector;
}

/** The store's area whose mob field the canvas draws, or `null` (a Showcase clip, a test). */
export function areaOfPass(pass: Pick<AfterMobsPass, 'mobs'>): TryItArea | null {
  if (pass.mobs === null) return null;
  const area = useTryItStore.getState().area;
  return area !== null && area.mobField === pass.mobs ? area : null;
}

/** One box of the body, in pixels (16 a block) from the feet, with its kind for colouring. */
export interface BodyPart {
  readonly part: 'head' | 'body' | 'arm' | 'leg';
  /** The low corner and the size, in pixels; x across, y up, z forward is +z. */
  readonly from: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  /** Where it swings from (shoulder or hip), in pixels; absent: it does not swing. */
  readonly pivot?: readonly [number, number, number];
  /** +1 or -1: which way it swings at a step. */
  readonly swing?: number;
}

/** MSM's own player body: plain boxes, 32 pixels (two blocks) tall less a little. */
export const PLAYER_PARTS: readonly BodyPart[] = Object.freeze([
  { part: 'leg', from: [-4, 0, -2], size: [4, 12, 4], pivot: [-2, 12, 0], swing: 1 },
  { part: 'leg', from: [0, 0, -2], size: [4, 12, 4], pivot: [2, 12, 0], swing: -1 },
  { part: 'body', from: [-4, 12, -2], size: [8, 12, 4] },
  { part: 'arm', from: [-8, 12, -2], size: [4, 12, 4], pivot: [-6, 22, 0], swing: -1 },
  { part: 'arm', from: [4, 12, -2], size: [4, 12, 4], pivot: [6, 22, 0], swing: 1 },
  { part: 'head', from: [-4, 24, -4], size: [8, 8, 8] },
]);

/** The chat colours a team may have, as 0..1 RGB (the game's sixteen). */
const CHAT_COLOURS: Readonly<Record<string, readonly [number, number, number]>> = {
  black: [0, 0, 0],
  dark_blue: [0, 0, 0.67],
  dark_green: [0, 0.67, 0],
  dark_aqua: [0, 0.67, 0.67],
  dark_red: [0.67, 0, 0],
  dark_purple: [0.67, 0, 0.67],
  gold: [1, 0.67, 0],
  gray: [0.67, 0.67, 0.67],
  dark_gray: [0.33, 0.33, 0.33],
  blue: [0.33, 0.33, 1],
  green: [0.33, 1, 0.33],
  aqua: [0.33, 1, 1],
  red: [1, 0.33, 0.33],
  light_purple: [1, 0.33, 1],
  yellow: [1, 1, 0.33],
  white: [1, 1, 1],
};

/** Clothes without a team: MSM's own grey-blue. */
export const NO_TEAM_RGB: readonly [number, number, number] = [0.45, 0.52, 0.62];
/** The head and hands: MSM's own plain skin colour. */
const SKIN_RGB: readonly [number, number, number] = [0.86, 0.68, 0.55];
/** How far arms and legs swing while walking, in radians, and how fast (radians a second). */
const SWING = 0.6;
const SWING_SPEED = 9;

/** The colour of a body part for a team colour (`null`: none). */
export function partColour(
  part: BodyPart['part'],
  colour: string | null,
): readonly [number, number, number] {
  if (part === 'head') return SKIN_RGB;
  const clothes = (colour === null ? undefined : CHAT_COLOURS[colour]) ?? NO_TEAM_RGB;
  // Trousers a shade darker than the shirt.
  return part === 'leg' ? [clothes[0] * 0.7, clothes[1] * 0.7, clothes[2] * 0.7] : clothes;
}

/** Shading of a box's faces, so its sides read in a flat colour: up, down, then the sides. */
const FACE_SHADE = [1, 0.5, 0.8, 0.8, 0.65, 0.65] as const;

/** The corners of each face of a unit box, in the order of {@link FACE_SHADE}. */
export const BOX_FACES: readonly (readonly (readonly [number, number, number])[])[] = [
  [
    [0, 1, 0],
    [0, 1, 1],
    [1, 1, 1],
    [1, 1, 0],
  ],
  [
    [0, 0, 0],
    [1, 0, 0],
    [1, 0, 1],
    [0, 0, 1],
  ],
  [
    [0, 0, 0],
    [0, 0, 1],
    [0, 1, 1],
    [0, 1, 0],
  ],
  [
    [1, 0, 0],
    [1, 1, 0],
    [1, 1, 1],
    [1, 0, 1],
  ],
  [
    [0, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [1, 0, 0],
  ],
  [
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ],
];

/**
 * Writes the 36 vertices of a box through `matrix` (its local unit cube: `from` to `from + size`)
 * in a plain colour into `out` at `offset`. Returns the next offset.
 */
export function writeBox(
  out: Float32Array,
  offset: number,
  matrix: mat4,
  from: readonly [number, number, number],
  size: readonly [number, number, number],
  rgba: readonly [number, number, number, number],
): number {
  let at = offset;
  BOX_FACES.forEach((corners, face) => {
    const shade = FACE_SHADE[face] as number;
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const c = corners[index] as readonly [number, number, number];
      const x = from[0] + c[0] * size[0];
      const y = from[1] + c[1] * size[1];
      const z = from[2] + c[2] * size[2];
      out[at] = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
      out[at + 1] = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
      out[at + 2] = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
      out[at + 3] = 0.5;
      out[at + 4] = 0.5;
      out[at + 5] = rgba[0] * shade;
      out[at + 6] = rgba[1] * shade;
      out[at + 7] = rgba[2] * shade;
      out[at + 8] = rgba[3];
      at += FLOATS_PER_VERTEX;
    }
  });
  return at;
}

/** One practice player as drawn. */
export interface DrawnPlayer {
  readonly name: string;
  readonly feet: Vec3;
  /** Degrees, as the simulation's (0 faces +z). */
  readonly yaw: number;
  readonly walking: boolean;
  readonly colour: string | null;
  /** "18 of 20" (half hearts, as the hearts row counts them). */
  readonly health: string;
}

/** The practice players to draw from the area's controller: in the game and alive only. */
export function drawnPlayers(area: Pick<TryItArea, 'source'>): DrawnPlayer[] {
  const practice = area.source.practice;
  const views = new Map<string, PracticeView>();
  for (const view of practice.views()) views.set(view.name, view);
  const out: DrawnPlayer[] = [];
  for (const one of practice.all()) {
    const view = views.get(one.name);
    if (view === undefined || !view.online || view.dead) continue;
    out.push({
      name: one.name,
      feet: { ...one.pos },
      yaw: one.yaw,
      walking: view.walking,
      colour: view.colour,
      health: `${view.health} of ${view.most}`,
    });
  }
  return out;
}

/**
 * Writes one player's body at its feet, turned to its yaw, its limbs at `phase` (radians) of a
 * step, lit by `light`. Returns the next offset.
 */
export function writePlayer(
  out: Float32Array,
  offset: number,
  player: Pick<DrawnPlayer, 'feet' | 'yaw' | 'colour'>,
  phase: number,
  light: number,
): number {
  const root = mat4.fromTranslation(mat4.create(), [player.feet.x, player.feet.y, player.feet.z]);
  mat4.rotateY(root, root, (-player.yaw * Math.PI) / 180);
  mat4.scale(root, root, [1 / 16, 1 / 16, 1 / 16]);
  const part = mat4.create();
  let at = offset;
  for (const box of PLAYER_PARTS) {
    mat4.copy(part, root);
    if (box.pivot !== undefined && box.swing !== undefined) {
      const turn = Math.sin(phase) * SWING * box.swing;
      mat4.translate(part, part, box.pivot as [number, number, number]);
      mat4.rotateX(part, part, turn);
      mat4.translate(part, part, [-box.pivot[0], -box.pivot[1], -box.pivot[2]]);
    }
    const [r, g, b] = partColour(box.part, player.colour);
    at = writeBox(out, at, part, box.from, box.size, [r * light, g * light, b * light, 1]);
  }
  return at;
}

/** The batches made for each context (one quad shader a context). */
const BATCHES = new WeakMap<WebGLRenderingContext, QuadBatch>();

/** The quad batch of a context, made once. */
export function batchFor(gl: WebGLRenderingContext): QuadBatch {
  let batch = BATCHES.get(gl);
  if (batch === undefined) {
    batch = new QuadBatch(gl);
    BATCHES.set(gl, batch);
  }
  return batch;
}

/** The collectors a pass draws through when the canvas gives none, one a context. */
const OWN_QUADS = new WeakMap<WebGLRenderingContext, QuadCollector>();

/**
 * The collector a pass after the mobs writes into: the canvas's (drawn by it later), else one of
 * the context's own, which the pass flushes itself ({@link flushOwnQuads}).
 */
export function quadsFor(pass: Pick<AfterMobsPass, 'gl' | 'quads'>): QuadCollector {
  if (pass.quads !== undefined) return pass.quads;
  let own = OWN_QUADS.get(pass.gl);
  if (own === undefined) {
    own = new QuadCollector(batchFor(pass.gl));
    OWN_QUADS.set(pass.gl, own);
  }
  return own;
}

/** Draws the quads a pass gathered in its own collector; nothing when the canvas gave one. */
export function flushOwnQuads(pass: AfterMobsPass, quads: QuadCollector): void {
  if (pass.quads === quads) return;
  quads.flush(mat4.multiply(mat4.create(), pass.projection, pass.view));
}

/** Per-context drawing state: smoothed positions and facings, steps, name plates. */
interface PlayersState {
  readonly drawn: Map<string, { feet: Vec3; yaw: number; phase: number }>;
  readonly plates: Map<string, { texture: WebGLTexture; picture: PlatePicture } | null>;
}

const STATES = new WeakMap<WebGLRenderingContext, PlayersState>();

/** Name plates show within this many blocks. */
const PLAYER_PLATE_RANGE = 24;
/** How long the drawn position takes to close about two thirds of the way, in milliseconds. */
const FOLLOW_MS = 60;

/** Draws the practice players; returns how many were drawn. */
export function drawPlayers(pass: AfterMobsPass): number {
  const area = areaOfPass(pass);
  if (area === null) return 0;
  // The mob pass aims with the area's target's pose (ADR 0142 D6).
  area.mobField.aimPose = area.target.client?.heldItems.aimPose;
  const players = drawnPlayers(area);
  const { gl } = pass;
  let state = STATES.get(gl);
  if (state === undefined) {
    state = { drawn: new Map(), plates: new Map() };
    STATES.set(gl, state);
  }
  if (players.length === 0) {
    state.drawn.clear();
    return 0;
  }
  const light = pass.light ?? pass.mobs?.frame?.light ?? null;
  const elapsed = pass.elapsedMs ?? 1000 / 60;
  const quads = quadsFor(pass);
  const room = quads.reserve(players.length * PLAYER_PARTS.length * 36);
  let offset = room.offset;
  const share = 1 - Math.exp(-elapsed / FOLLOW_MS);
  const seen = new Set<string>();
  const plates: { centre: Vec3; plate: { texture: WebGLTexture; picture: PlatePicture } }[] = [];
  for (const player of players) {
    seen.add(player.name);
    let drawn = state.drawn.get(player.name);
    if (drawn === undefined) {
      drawn = { feet: { ...player.feet }, yaw: player.yaw, phase: 0 };
      state.drawn.set(player.name, drawn);
    }
    drawn.feet = {
      x: drawn.feet.x + (player.feet.x - drawn.feet.x) * share,
      y: drawn.feet.y + (player.feet.y - drawn.feet.y) * share,
      z: drawn.feet.z + (player.feet.z - drawn.feet.z) * share,
    };
    drawn.yaw = turnTowards(drawn.yaw, player.yaw, elapsed);
    drawn.phase = player.walking ? drawn.phase + (elapsed / 1000) * SWING_SPEED : 0;
    offset = writePlayer(
      room.out,
      offset,
      { feet: drawn.feet, yaw: drawn.yaw, colour: player.colour },
      drawn.phase,
      brightnessAt(light, drawn.feet, 2),
    );
    const away = Math.hypot(
      drawn.feet.x - pass.eye.x,
      drawn.feet.y + 2 - pass.eye.y,
      drawn.feet.z - pass.eye.z,
    );
    if (away <= PLAYER_PLATE_RANGE) {
      const key = `${player.name}|${player.health}`;
      let plate = state.plates.get(key);
      if (plate === undefined) {
        const picture = defaultMakePlate(player.name, 'practice player', player.health);
        plate =
          picture === null ? null : { texture: pixelTexture(gl, 0, 0, picture.image), picture };
        state.plates.set(key, plate);
      }
      if (plate !== null) {
        const h = plate.picture.height / 2;
        plates.push({
          centre: { x: drawn.feet.x, y: drawn.feet.y + 2.3 + h, z: drawn.feet.z },
          plate,
        });
      }
    }
  }
  for (const name of state.drawn.keys()) if (!seen.has(name)) state.drawn.delete(name);
  quads.add(offset, quads.batch.white, { cutout: 0.1, depthWrite: true });
  const axes = cameraAxes(pass.view);
  for (const { centre, plate } of plates) {
    const at = quads.reserve(6);
    const end = writePlate(
      at.out,
      at.offset,
      centre,
      plate.picture.width / 2,
      plate.picture.height / 2,
      axes,
    );
    quads.add(end, plate.texture, { cutout: 0.004, depthWrite: false, late: true });
  }
  flushOwnQuads(pass, quads);
  return players.length;
}
