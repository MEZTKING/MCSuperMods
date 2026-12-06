/**
 * The designer's map picture (ADR 0139 D7, D14; B926): **Biomes** draws each biome's colour
 * shaded by the land's relief (so How much land and the mountains show while the biomes are
 * drawn) with the sea tinted where the land is under the sea level; **Height** draws the live
 * map's height colours. The relief comes from the newest Height kept (on Minecraft's land,
 * while dragging, the last full pass's). No DOM: RGBA arrays for a canvas.
 */

import type { PaletteGrid, WorldSummary } from '../../terrain/client';
import {
  type BiomeColours,
  heightColour,
  hillShade,
  layerIndex,
  type PaintLayer,
  paintLayers,
  type Rgb,
  UNKNOWN,
  type Viewport,
} from '../../terrain/colours';
import { heightLayer, type MapLayer } from '../../terrain/WorldMap';
import type { DesignerLayer } from './map-requests';

const SEA: Rgb = [52, 96, 170];

/** A kept answer as a layer the hover and the painter read. */
export function mapLayerOf(
  layer: DesignerLayer,
  colours: BiomeColours,
  world: Pick<WorldSummary, 'seaLevel' | 'minY' | 'height'>,
): MapLayer {
  const meta = { world: layer.world, pass: layer.pass };
  if (layer.biomes !== undefined) {
    const grid: PaletteGrid = layer.biomes;
    const columns = Math.ceil(layer.region.width / layer.region.step);
    const rows = Math.ceil(layer.region.depth / layer.region.step);
    const palette = grid.palette.map((id) => colours(id));
    const rgb = new Uint8Array(columns * rows * 3);
    for (let i = 0; i < columns * rows; i += 1) {
      const colour = palette[grid.cells[i] ?? 0] ?? UNKNOWN;
      rgb[i * 3] = colour[0];
      rgb[i * 3 + 1] = colour[1];
      rgb[i * 3 + 2] = colour[2];
    }
    return {
      ...meta,
      kind: 'biomes',
      x0: layer.region.x0,
      z0: layer.region.z0,
      step: layer.region.step,
      columns,
      rows,
      rgb,
      biomes: grid,
    };
  }
  return heightLayer(layer.region, layer.heights ?? new Int16Array(0), world, meta, layer.rowDone);
}

/** The relief of each Height layer, worked out once per layer. */
const shades = new WeakMap<MapLayer, Float32Array>();

function shadesOf(layer: MapLayer): Float32Array {
  let known = shades.get(layer);
  if (known === undefined) {
    known = hillShade(
      layer.heights ?? new Int16Array(0),
      { columns: layer.columns, rows: layer.rows },
      layer.step,
      layer.rowDone,
    );
    shades.set(layer, known);
  }
  return known;
}

/** The topmost layer of `layers` with a sample under `(x, z)`, and its index. */
function topmost(
  layers: readonly MapLayer[],
  x: number,
  z: number,
): { layer: MapLayer; index: number } | null {
  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const layer = layers[i] as MapLayer;
    const index = layerIndex(layer as PaintLayer, x, z);
    if (index >= 0) return { layer, index };
  }
  return null;
}

/** The map's RGBA pixels in a mode; see the module comment. */
export function paintDesigner(
  layers: readonly MapLayer[],
  viewport: Viewport,
  mode: 'biomes' | 'height',
  world: Pick<WorldSummary, 'seaLevel' | 'minY' | 'height'> | null,
): Uint8ClampedArray {
  const heights = layers.filter((layer) => layer.kind === 'heights');
  if (mode === 'height') return paintLayers(heights, viewport);
  const biomes = layers.filter((layer) => layer.kind === 'biomes');
  const { left, top, zoom, width, height } = viewport;
  const out = new Uint8ClampedArray(width * height * 4);
  const seaLevel = world?.seaLevel ?? 63;
  const minY = world?.minY ?? -64;
  const ceiling = minY + (world?.height ?? 384);
  for (let py = 0; py < height; py += 1) {
    const z = top + py * zoom + zoom / 2;
    for (let px = 0; px < width; px += 1) {
      const x = left + px * zoom + zoom / 2;
      const biome = topmost(biomes, x, z);
      let colour: Rgb = UNKNOWN;
      if (biome !== null) {
        const rgb = biome.layer.rgb;
        colour = [
          rgb[biome.index * 3] ?? 0,
          rgb[biome.index * 3 + 1] ?? 0,
          rgb[biome.index * 3 + 2] ?? 0,
        ];
        const relief = topmost(heights, x, z);
        if (relief !== null) {
          const y = relief.layer.heights?.[relief.index] ?? seaLevel;
          if (y < seaLevel) {
            const water = heightColour(y, seaLevel, minY, ceiling);
            colour = [
              Math.round((colour[0] + water[0] + SEA[0]) / 3),
              Math.round((colour[1] + water[1] + SEA[1]) / 3),
              Math.round((colour[2] + water[2] + SEA[2]) / 3),
            ];
          } else {
            const factor = shadesOf(relief.layer)[relief.index] ?? 1;
            colour = [
              Math.min(255, Math.round(colour[0] * factor)),
              Math.min(255, Math.round(colour[1] * factor)),
              Math.min(255, Math.round(colour[2] * factor)),
            ];
          }
        }
      }
      const o = (py * width + px) * 4;
      out[o] = colour[0];
      out[o + 1] = colour[1];
      out[o + 2] = colour[2];
      out[o + 3] = 255;
    }
  }
  return out;
}
