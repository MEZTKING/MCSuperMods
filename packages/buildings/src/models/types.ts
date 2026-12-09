/**
 * The shapes of the voxeliser (ADR 0145 D5, A7): a model as a list of triangles on typed arrays,
 * its materials and pictures, the settings a model is turned into blocks with, and the result.
 */
import type { Problem } from '@msm/plugin-api';
import type { CopiedBlocks } from '@msm/plugin-structures/formats';
import type { RgbaPixels } from '../colours';

/** How a picture goes on past its edges. */
export type ModelWrap = 'repeat' | 'clamp' | 'mirror';

/** One material of a model. */
export interface ModelMaterial {
  name?: string;
  /** The base colour in linear light, 0 to 1 a channel; a picture's colour is multiplied by it. */
  colour: [number, number, number];
  /**
   * Whether the file gave the colour itself. A block whose picture is see-through at its spot
   * takes this colour when it is the file's own, and its neighbours' colour otherwise (A7).
   */
  hasColour: boolean;
  /** The material's picture as a place in {@link ModelMesh.images}, or -1. */
  image: number;
  wrapS: ModelWrap;
  wrapT: ModelWrap;
}

/**
 * A picture a model uses. A reader never decodes one: the caller decodes it (from {@link bytes},
 * or from the file {@link uri} names beside the model) and hands the pixels to the voxeliser.
 */
export interface ModelImage {
  name: string;
  /** The file beside the model, as the model names it (percent escapes resolved). */
  uri?: string;
  /** The picture's own bytes (PNG or JPEG), when the model carries it. */
  bytes?: Uint8Array;
  mimeType?: string;
}

/** A model as triangles, in the model's own space and units. */
export interface ModelMesh {
  /** The number of triangles. */
  triangles: number;
  /** Nine floats a triangle: three corners of x, y, z, anticlockwise seen from outside. */
  positions: Float32Array;
  /**
   * Six floats a triangle: u, v a corner, the picture's top left corner at 0, 0. `NaN` where a
   * triangle has none. Left out when no triangle has any.
   */
  uvs?: Float32Array;
  /** Nine floats a triangle: a colour a corner in linear light. Left out when the file has none. */
  colours?: Float32Array;
  /** One int a triangle: its place in {@link materials}. */
  materialOf: Int32Array;
  materials: ModelMaterial[];
  images: ModelImage[];
}

/** A decoded picture: RGBA, four bytes a pixel, rows from the top, alpha not premultiplied. */
export interface ModelTexture {
  width: number;
  height: number;
  pixels: RgbaPixels;
}

/** The file formats the readers take. `bbmodel` goes through {@link meshFromCubes}. */
export type ModelFormat = 'gltf' | 'glb' | 'obj' | 'stl';

/** What a reader is handed besides the file. */
export interface ModelReadOptions {
  /**
   * The other files a model names (a `.gltf`'s `.bin`, an `.obj`'s `.mtl`), by the name the model
   * gives them; {@link modelFileNeeds} lists the names beforehand. A file that is not there is
   * answered with `undefined`.
   */
  files?: (uri: string) => Uint8Array | undefined;
}

/** What a reader answers: the mesh, or the reason there is none. Never thrown. */
export interface ModelReadResult {
  mesh?: ModelMesh;
  problems: Problem[];
}

/** Which of the model's axes points up. */
export type ModelUp = 'y' | 'z' | 'x' | '-y' | '-z' | '-x';

/** The voxel settings of ADR 0145 D5, as a building's `source.settings` keeps them. */
export interface VoxelSettings {
  /** The longest side in blocks, 8 to 256; 32 when left out. */
  size?: number;
  /** Which way is up in the model; `y` when left out. */
  up?: ModelUp;
  /** `hollow` (the shell two blocks thick; the default) or `solid`. */
  fill?: 'hollow' | 'solid';
  /** The blocks to use: a named set ({@link modelBlockSet}) or the user's own list. */
  blocks?: ModelBlockChoice | readonly string[];
}

/** The named sets of blocks a model can be made of. */
export type ModelBlockChoice = 'building_blocks' | 'wool_and_concrete' | 'terracotta';

/** What {@link voxelise} answers. */
export interface VoxeliseResult {
  /**
   * The blocks. Past the limit of blocks a copy may have, the list stops one block over it, so
   * `checkLimits` refuses it and nothing of it is to be used.
   */
  blocks: CopiedBlocks;
  problems: Problem[];
  stats: {
    /** The triangles that were drawn into the grid. */
    triangles: number;
    /** The blocks the model's surface crosses. */
    surface: number;
    /** The blocks inside the surface that were filled. */
    inside: number;
    /** Every block of the model at this size, also past the limit. */
    blocks: number;
  };
}
