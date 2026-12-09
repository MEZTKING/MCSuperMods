/**
 * The block colour table (ADR 0145 D5, A7, A8): each block's average side and top colour, made
 * from texture pixels the caller hands in. The table is plain data on typed arrays, so it crosses
 * to a worker and into a derived file as it is; it is never stored in a project or an export.
 */
import { linearToSrgb, type Rgb, srgbToLinear } from './lab';

/** RGBA texels, four bytes each, alpha not premultiplied (the caller divides it out, A7). */
export type RgbaPixels = ArrayLike<number>;

/** A texel with less alpha than this has no colour and is skipped (A7). */
export const MIN_ALPHA = 8;

/** One block's textures for {@link buildBlockColourTable}. */
export interface BlockTextures {
  /** The block's name, `minecraft:oak_planks`. */
  block: string;
  /** The textures of its sides; all their texels are averaged together. */
  side: readonly RgbaPixels[];
  /** The textures of its top; the sides' when left out. */
  top?: readonly RgbaPixels[];
}

/** Each block's average colours. */
export interface BlockColourTable {
  /** The blocks' names, sorted. */
  blocks: string[];
  /** Three bytes a block, in the order of {@link blocks}: the average side colour as sRGB. */
  side: Uint8Array;
  /** Three bytes a block: the average top colour as sRGB. */
  top: Uint8Array;
}

/**
 * The average colour of textures, in linear light, texels with alpha under {@link MIN_ALPHA}
 * skipped.
 *
 * @param textures - RGBA texels, alpha not premultiplied.
 * @returns The colour as sRGB bytes, or `undefined` when no texel has a colour.
 */
export function averageColour(textures: readonly RgbaPixels[]): Rgb | undefined {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  for (const pixels of textures) {
    for (let at = 0; at + 3 < pixels.length; at += 4) {
      if ((pixels[at + 3] as number) < MIN_ALPHA) continue;
      r += LINEAR[(pixels[at] as number) & 255] as number;
      g += LINEAR[(pixels[at + 1] as number) & 255] as number;
      b += LINEAR[(pixels[at + 2] as number) & 255] as number;
      count += 1;
    }
  }
  if (count === 0) return undefined;
  return [
    Math.round(linearToSrgb(r / count)),
    Math.round(linearToSrgb(g / count)),
    Math.round(linearToSrgb(b / count)),
  ];
}

const LINEAR = Float64Array.from({ length: 256 }, (_, channel) => srgbToLinear(channel));

/**
 * Makes the table from each block's textures. A block whose sides have no texel with a colour is
 * left out; a block given twice keeps its first textures.
 *
 * @param textures - Each block's side and top textures as RGBA texels.
 */
export function buildBlockColourTable(textures: Iterable<BlockTextures>): BlockColourTable {
  const colours = new Map<string, { side: Rgb; top: Rgb }>();
  for (const entry of textures) {
    if (colours.has(entry.block)) continue;
    const side = averageColour(entry.side);
    if (side === undefined) continue;
    const top = (entry.top === undefined ? undefined : averageColour(entry.top)) ?? side;
    colours.set(entry.block, { side, top });
  }
  return blockColourTableOf(colours);
}

/** Makes the table from colours that are known already (a test, or a table read back). */
export function blockColourTableOf(
  colours: Iterable<readonly [string, { side: Rgb; top?: Rgb }]>,
): BlockColourTable {
  const byName = new Map<string, { side: Rgb; top?: Rgb }>();
  for (const [block, colour] of colours) if (!byName.has(block)) byName.set(block, colour);
  const blocks = [...byName.keys()].sort();
  const side = new Uint8Array(blocks.length * 3);
  const top = new Uint8Array(blocks.length * 3);
  blocks.forEach((block, index) => {
    const colour = byName.get(block) as { side: Rgb; top?: Rgb };
    side.set(colour.side, index * 3);
    top.set(colour.top ?? colour.side, index * 3);
  });
  return { blocks, side, top };
}

const INDEXES = new WeakMap<BlockColourTable, Map<string, number>>();

/** A block's place in the table, or -1. */
export function blockColourIndex(table: BlockColourTable, block: string): number {
  let index = INDEXES.get(table);
  if (index === undefined) {
    index = new Map(table.blocks.map((name, at) => [name, at]));
    INDEXES.set(table, index);
  }
  return index.get(block) ?? -1;
}

/** A block's average side and top colour, or `undefined` when the table lacks it. */
export function blockColour(
  table: BlockColourTable,
  block: string,
): { side: [number, number, number]; top: [number, number, number] } | undefined {
  const at = blockColourIndex(table, block) * 3;
  if (at < 0) return undefined;
  return {
    side: [table.side[at] as number, table.side[at + 1] as number, table.side[at + 2] as number],
    top: [table.top[at] as number, table.top[at + 1] as number, table.top[at + 2] as number],
  };
}
