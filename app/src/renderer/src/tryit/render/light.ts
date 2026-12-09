/**
 * Light drawn in Try it (ADR 0147 D7 as amended by A4, B1163): the area's block light and sky
 * light, from `@msm/sim`'s `LightEngine` (B1162), multiply the vertex colours of deepslate's chunk
 * meshes. No shader changes: deepslate's shader already multiplies the picture by the vertex
 * colour.
 *
 * - **Smooth only.** Each vertex takes the average brightness of the four cells around it on the
 *   side its face looks to (cells holding an opaque block left out, so there is no ambient
 *   occlusion), as B1157's TQ12 drew it. How bright a level looks is MSM's own curve
 *   ({@link levelBrightness}, TL5), not the client's.
 * - **Night.** Sky light is drawn {@link skyDarkening} levels darker by the area's clock; a chosen
 *   **Sky** brings its dimension type's ambient light, fixed time (drawn at that time, B1180) and
 *   sky light (`sky.ts`).
 * - **Only what changed.** The light goes on each block's mesh as deepslate's chunk builder
 *   finishes it ({@link LightDrawing.install}), before the chunk is uploaded. A light change
 *   lights again, in place, only the chunks whose vertices can read a changed cell, from each
 *   vertex's unlit colour, and uploads only their colours ({@link LightDrawing.follow},
 *   {@link LightDrawing.relight}); no mesh is built again. A new darkening step, a new sky or the
 *   switch light every chunk again the same way.
 * - **Light** off, or an area with no light source (the Showcase's clips), draws today's look.
 *
 * Part of the lazy Try it chunk.
 */
import type { BlockPos, LightEngine } from '@msm/sim';
import type { Mesh } from 'deepslate/render';
import { useTryItStore } from '../tryit-store';
import { OVERWORLD_SKY_LIGHT, type SkyLight, skyDarkening } from './sky';
import { type ChunkTriple, TRYIT_CHUNK_SIZE, type TryItGrid } from './world-structure';

/** The highest light level. */
export const MAX_LEVEL = 15;

/** The darkest a cell is drawn with no ambient light, so a dark cave is not black. */
export const MIN_BRIGHTNESS = 0.06;

/**
 * How bright a light level is drawn, 0..1: MSM's own curve (TL5), dark levels darker than a
 * straight line, as the game's look is. `ambient` (a dimension type's `ambient_light`) raises
 * the floor.
 */
export function levelBrightness(level: number, ambient = 0): number {
  const l = Math.min(MAX_LEVEL, Math.max(0, level));
  const f = l / MAX_LEVEL;
  const curve = f / (4 - 3 * f);
  const floor = Math.max(MIN_BRIGHTNESS, Math.min(1, ambient));
  return floor + (1 - floor) * curve;
}

/** What the time and the sky do to light. */
export interface LightLook {
  /** Levels night takes off sky light, 0 to 11. */
  readonly darken: number;
  /** The dimension type's ambient light, 0 to 1. */
  readonly ambient: number;
  /** False: no sky light is drawn at all. */
  readonly skylight: boolean;
}

/** Day in the overworld. */
export const DAY_LOOK: LightLook = { darken: 0, ambient: 0, skylight: true };

/** The level a cell is drawn at: the higher of its block light and its darkened sky light. */
export function drawnLevel(block: number, sky: number, look: LightLook): number {
  const fromSky = look.skylight ? Math.max(0, sky - look.darken) : 0;
  return Math.max(block, fromSky);
}

/** How bright a cell is drawn from its two light levels. */
export function cellBrightness(block: number, sky: number, look: LightLook): number {
  return levelBrightness(drawnLevel(block, sky, look), look.ambient);
}

/** The look for a time of day and a chosen sky (`null`: the overworld's). */
export function lightLookAt(timeOfDay: number, sky: SkyLight | null): LightLook {
  const light = sky ?? OVERWORLD_SKY_LIGHT;
  return {
    // A fixed time is drawn at that time (B1180), not as day.
    darken: skyDarkening(timeOfDay, light),
    ambient: light.ambient,
    skylight: light.skylight,
  };
}

/** Reads the area's cells for the light pass. */
export interface LightReader {
  /** How bright the cell at x, y, z is drawn, 0..1 (any cell; outside the area too). */
  brightness(x: number, y: number, z: number): number;
  /** Whether the cell holds an opaque block, left out of a vertex's average. */
  opaque(x: number, y: number, z: number): boolean;
}

/** What the light pass lights. */
export interface LightPassInput {
  /** Meshes in world coordinates, their vertices' colours not yet lit. */
  readonly meshes: readonly Mesh[];
  /** Whether **Light** is on in the side panel. */
  readonly on: boolean;
  /** The area's light; absent or `null` lights nothing (today's look). */
  readonly reader?: LightReader | null;
}

/**
 * How far past a face a vertex looks for the layer of cells it reads: a quarter of a block, so a
 * slab's top reads the slab's own cell and a full block's top the cell above it.
 */
const FACE_LOOK = 0.25;

/** The face's axis (0 x, 1 y, 2 z) and its sign, from the dominant part of its normal. */
function faceOf(normal: { x: number; y: number; z: number }): [axis: number, sign: number] {
  const ax = Math.abs(normal.x);
  const ay = Math.abs(normal.y);
  const az = Math.abs(normal.z);
  if (ax >= ay && ax >= az) return [0, normal.x < 0 ? -1 : 1];
  if (ay >= az) return [1, normal.y < 0 ? -1 : 1];
  return [2, normal.z < 0 ? -1 : 1];
}

/**
 * The smooth brightness of a vertex at `p` on a face looking along `axis` and `sign`: the
 * average over the four cells around it in the layer the face looks into, opaque cells left out;
 * the cell the face looks into when all four are opaque.
 */
export function vertexBrightness(
  reader: LightReader,
  p: readonly [number, number, number],
  axis: number,
  sign: number,
): number {
  const layer = Math.floor((p[axis] as number) + sign * FACE_LOOK);
  const a = axis === 0 ? 1 : 0;
  const b = axis === 2 ? 1 : 2;
  const cell: [number, number, number] = [0, 0, 0];
  cell[axis] = layer;
  let sum = 0;
  let count = 0;
  for (const da of [-0.5, 0.5]) {
    cell[a] = Math.floor((p[a] as number) + da);
    for (const db of [-0.5, 0.5]) {
      cell[b] = Math.floor((p[b] as number) + db);
      if (reader.opaque(cell[0], cell[1], cell[2])) continue;
      sum += reader.brightness(cell[0], cell[1], cell[2]);
      count += 1;
    }
  }
  if (count > 0) return sum / count;
  cell[a] = Math.floor(p[a] as number);
  cell[b] = Math.floor(p[b] as number);
  return reader.brightness(cell[0], cell[1], cell[2]);
}

/** A vertex's colour before light, kept on the vertex so light can be put on again. */
type Unlit = { msmUnlit?: [number, number, number] };

/**
 * Multiplies each vertex colour of the meshes by its smooth brightness, from the colour the
 * vertex had before any light (kept on the vertex, so lighting again never compounds); returns
 * how many meshes it lit. With **Light** off or no reader it puts back the unlit colours of
 * vertices lit before and returns 0. Each vertex gets a colour array of its own: deepslate
 * shares one array between a quad's vertices.
 */
export function lightPass(input: LightPassInput): number {
  const reader = input.on ? (input.reader ?? null) : null;
  const p: [number, number, number] = [0, 0, 0];
  let lit = 0;
  for (const mesh of input.meshes) {
    if (mesh.quads.length === 0) continue;
    for (const quad of mesh.quads) {
      if (reader === null) {
        quad.forEach((vertex) => {
          const unlit = (vertex as Unlit).msmUnlit;
          if (unlit !== undefined) vertex.color = unlit;
        });
        continue;
      }
      const normal = quad.v1.normal ?? quad.normal();
      const [axis, sign] = faceOf(normal);
      for (const vertex of [quad.v1, quad.v2, quad.v3, quad.v4]) {
        const kept = vertex as Unlit;
        const colour = kept.msmUnlit ?? (vertex.color as [number, number, number]);
        kept.msmUnlit = colour;
        p[0] = vertex.pos.x;
        p[1] = vertex.pos.y;
        p[2] = vertex.pos.z;
        const shade = vertexBrightness(reader, p, axis, sign);
        vertex.color = [colour[0] * shade, colour[1] * shade, colour[2] * shade];
      }
    }
    if (reader !== null) lit += 1;
  }
  return lit;
}

/** A light engine that may be told whether the dimension has sky light (B1162). */
type SkylightEngine = LightEngine & { setSkylight?(skylight: boolean): void };

/** Where the canvas reads the area's light and clock. */
export interface LightSource {
  readonly light: LightEngine;
  /** The area's time of day, 0 to 23999. */
  timeOfDay(): number;
  /** True while the area's clock is paused: animated pictures stop with it (ADR 0147 D11). */
  paused?(): boolean;
  /**
   * Says whether the chosen Sky leaves sky light (B1181): the area weighs it with its ground's
   * dimension, so a chosen Sky and a Nether ground never undo each other. Absent: the engine is
   * told directly.
   */
  chooseSkylight?(skylight: boolean): void;
}

/**
 * The light of the grid Try it draws: the store's area when the grid is its world (the view hands
 * the canvas `area.source.world`); `null` for any other grid (the Showcase's clips, tests), which
 * draws today's look.
 */
export function lightSourceFor(grid: TryItGrid): LightSource | null {
  const area = useTryItStore.getState().area;
  if (area === null || (area.source.world as unknown) !== grid) return null;
  const source = area.source;
  return {
    light: source.light,
    timeOfDay: () => source.traders.timeOfDay,
    paused: () => area.clock.paused,
    chooseSkylight: (skylight) => area.setChosenSkylight(skylight),
  };
}

/** The light at the player's feet, for the side panel's line. */
export interface LightHere {
  readonly block: number;
  readonly sky: number;
}

/** The light of the cell holding a point (its feet, say). */
export function lightHere(light: LightEngine, at: { x: number; y: number; z: number }): LightHere {
  const pos: BlockPos = { x: Math.floor(at.x), y: Math.floor(at.y), z: Math.floor(at.z) };
  return { block: light.blockLight(pos), sky: light.skyLight(pos) };
}

/** The side panel's line: "Light here: 12 from blocks, 15 from the sky". */
export function lightHereText(here: LightHere): string {
  return `Light here: ${here.block} from blocks, ${here.sky} from the sky`;
}

/**
 * The chunks whose meshes can read a changed cell: a vertex reads the cells one block around its
 * block, so each cell reaches the chunks of the three by three by three blocks around it.
 */
export function chunksReadingCells(
  cells: readonly BlockPos[],
  size: readonly [number, number, number],
): ChunkTriple[] {
  const seen = new Map<string, ChunkTriple>();
  const last = size.map((s) => Math.max(0, Math.ceil(s / TRYIT_CHUNK_SIZE) - 1));
  const chunk = (value: number, axis: number): number =>
    Math.min(last[axis] as number, Math.max(0, Math.floor(value / TRYIT_CHUNK_SIZE)));
  for (const cell of cells) {
    const x0 = chunk(cell.x - 1, 0);
    const x1 = chunk(cell.x + 1, 0);
    const y0 = chunk(cell.y - 1, 1);
    const y1 = chunk(cell.y + 1, 1);
    const z0 = chunk(cell.z - 1, 2);
    const z1 = chunk(cell.z + 1, 2);
    for (let x = x0; x <= x1; x += 1)
      for (let y = y0; y <= y1; y += 1)
        for (let z = z0; z <= z1; z += 1) {
          const key = `${x},${y},${z}`;
          if (!seen.has(key)) seen.set(key, [x, y, z]);
        }
  }
  return [...seen.values()];
}

/** What {@link LightDrawing.follow} needs from the canvas's structure. */
export interface LightTargetStructure {
  readonly grid: TryItGrid;
  getSize(): [number, number, number];
}

/** The chunk builder's member the light hooks into (deepslate 0.27). */
export interface FinishingChunkBuilder {
  finishChunkMesh(mesh: Mesh, pos: number[]): void;
}

/** What one frame's {@link LightDrawing.follow} asks to be lit again. */
export interface LightFollow {
  /** Every chunk (a new look, sky, source, grid or the switch). */
  readonly all: boolean;
  /** The chunks a light change reaches (empty when `all`). */
  readonly chunks: readonly ChunkTriple[];
}

/** A chunk's meshes, as deepslate's chunk builder keeps them. */
export interface LitChunkSource {
  getChunk(pos: [number, number, number]): { mesh: Mesh; transparentMesh: Mesh };
}

const NOTHING: LightFollow = { all: false, chunks: [] };
const EVERYTHING: LightFollow = { all: true, chunks: [] };

/** Every chunk of an area. */
export function allChunks(size: readonly [number, number, number]): ChunkTriple[] {
  const out: ChunkTriple[] = [];
  for (let cx = 0; cx * TRYIT_CHUNK_SIZE < size[0]; cx += 1)
    for (let cy = 0; cy * TRYIT_CHUNK_SIZE < size[1]; cy += 1)
      for (let cz = 0; cz * TRYIT_CHUNK_SIZE < size[2]; cz += 1) out.push([cx, cy, cz]);
  return out;
}

/**
 * The light drawing of one canvas: hooks the chunk builder so each block's mesh is lit as it is
 * finished, and each frame lights again, in place, what the light changed.
 */
export class LightDrawing {
  private reader: LightReader | null = null;
  private engine: LightEngine | null = null;
  private version = 0;
  private key = 'off';
  private structure: LightTargetStructure | null = null;
  private readonly flags: (id: string) => boolean;
  private readonly pos = { x: 0, y: 0, z: 0 };
  private look: LightLook = DAY_LOOK;
  /** The engine this drawing told there is no sky light (a chosen Sky without it), if any. */
  private darkened: { readonly engine: LightEngine; readonly giveBack: () => void } | null = null;
  /** Meshes lit since made, for tests and measurements. */
  litMeshes = 0;

  /** `opaqueId` tells whether a block id draws as an opaque cube (deepslate's block flags). */
  constructor(opaqueId: (id: string) => boolean) {
    this.flags = opaqueId;
  }

  /** Lights each block mesh the builder finishes from now on (before the chunk is uploaded). */
  install(builder: FinishingChunkBuilder): void {
    const finish = builder.finishChunkMesh.bind(builder);
    builder.finishChunkMesh = (mesh, pos) => {
      finish(mesh, pos);
      this.litMeshes += lightPass({ meshes: [mesh], on: true, reader: this.reader });
    };
  }

  /** The reader in use now; `null` while nothing is lit. */
  get current(): LightReader | null {
    return this.reader;
  }

  /** How bright the open floor under the sky is drawn: 1 while nothing is lit. */
  get floorShade(): number {
    return this.reader === null ? 1 : cellBrightness(0, MAX_LEVEL, this.look);
  }

  /**
   * Called each frame: takes the light to draw and says which chunks must be lit again
   * ({@link relight}). `source` `null` or `on` false draws today's look.
   */
  follow(input: {
    readonly on: boolean;
    readonly source: LightSource | null;
    readonly sky: SkyLight | null;
    readonly structure: LightTargetStructure;
  }): LightFollow {
    const { structure } = input;
    const source = input.on ? input.source : null;
    const look = source === null ? DAY_LOOK : lightLookAt(source.timeOfDay(), input.sky);
    const key = source === null ? 'off' : `${look.darken}|${look.ambient}|${look.skylight ? 1 : 0}`;
    const engine = source?.light ?? null;
    this.tellSkylight(input.source, input.sky);
    const newStructure = structure !== this.structure;
    this.structure = structure;
    if (key !== this.key || engine !== this.engine || newStructure) {
      // A new grid may have been built with the light of the old one: light it all again (an
      // unlit grid needs nothing).
      const quiet = key === 'off' && this.key === 'off';
      this.key = key;
      this.engine = engine;
      this.look = look;
      this.version = engine?.version ?? 0;
      this.reader = engine === null ? null : this.readerOver(engine);
      return quiet ? NOTHING : EVERYTHING;
    }
    if (engine === null || engine.version === this.version) return NOTHING;
    const changed = engine.changedSince(this.version);
    this.version = engine.version;
    if (changed === 'all') return EVERYTHING;
    return { all: false, chunks: chunksReadingCells(changed, structure.getSize()) };
  }

  /**
   * Lights the chunks again in place, from their vertices' unlit colours, and uploads only their
   * colours (no new meshes); returns how many chunks it lit.
   */
  relight(gl: WebGLRenderingContext, builder: LitChunkSource, follow: LightFollow): number {
    const structure = this.structure;
    if (structure === null) return 0;
    const chunks = follow.all ? allChunks(structure.getSize()) : follow.chunks;
    for (const at of chunks) {
      const chunk = builder.getChunk([at[0], at[1], at[2]]);
      for (const mesh of [chunk.mesh, chunk.transparentMesh]) {
        if (mesh.quads.length === 0) continue;
        lightPass({ meshes: [mesh], on: true, reader: this.reader });
        mesh.rebuild(gl, { color: true });
      }
    }
    return chunks.length;
  }

  /**
   * A chosen Sky whose dimension type has no sky light tells the engine (B1162's optional
   * `setSkylight`), through the area when the source can say it ({@link LightSource}
   * `chooseSkylight`); choosing another sky again gives back the sky light this drawing took
   * away, and only that (a ground's own dimension keeps its say, B1181).
   */
  private tellSkylight(source: LightSource | null, sky: SkyLight | null): void {
    const engine = (source?.light ?? null) as SkylightEngine | null;
    const wants = sky?.skylight !== false;
    if (this.darkened !== null && (this.darkened.engine !== engine || wants)) {
      this.darkened.giveBack();
      this.darkened = null;
    }
    if (engine === null || wants || this.darkened !== null) return;
    const choose = source?.chooseSkylight;
    if (choose !== undefined) {
      choose(false);
      this.darkened = { engine, giveBack: () => choose(true) };
    } else if (engine.setSkylight !== undefined) {
      engine.setSkylight(false);
      this.darkened = { engine, giveBack: () => engine.setSkylight?.(true) };
    }
  }

  /** Reads the engine's levels (clamped into the area) and the grid's opaque blocks. */
  private readerOver(engine: LightEngine): LightReader {
    const pos = this.pos;
    const opaqueIds = new Map<string, boolean>();
    const clamp = (value: number, size: number): number =>
      value < 0 ? 0 : value >= size ? size - 1 : value;
    const size = (): [number, number, number] => this.structure?.getSize() ?? [1, 1, 1];
    return {
      brightness: (x, y, z) => {
        const [sx, sy, sz] = size();
        pos.x = clamp(x, sx);
        pos.y = clamp(y, sy);
        pos.z = clamp(z, sz);
        return cellBrightness(engine.blockLight(pos), engine.skyLight(pos), this.look);
      },
      opaque: (x, y, z) => {
        const structure = this.structure;
        if (structure === null) return false;
        const [sx, sy, sz] = structure.getSize();
        if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) return false;
        pos.x = x;
        pos.y = y;
        pos.z = z;
        const state = structure.grid.get(pos);
        if (state === null) return false;
        let opaque = opaqueIds.get(state.name);
        if (opaque === undefined) {
          opaque = this.flags(state.name);
          opaqueIds.set(state.name, opaque);
        }
        return opaque;
      },
    };
  }
}
