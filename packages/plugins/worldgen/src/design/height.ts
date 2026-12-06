/**
 * World height (ADR 0139 D2, D4; B920 S6): the lowest block and how many blocks tall the
 * design's overworld is. A dimension type of its own (`dimension_type/<path>_type`) is written
 * only when the height differs from the overworld's; the world preset keeps the key
 * `minecraft:overworld` for the design's dimension either way, so Nether portals link as before.
 * The land is the same at any height (the slope is a function of y); what changes is the room
 * below and above. The validator checks the height against the target's `dimensionHeight`.
 */
import type { OutputFile } from '@msm/plugin-api';
import { dataPath } from '../lowering/paths';
import { type DesignContext, OVERWORLD_HEIGHT, OVERWORLD_MIN_Y } from './context';
import { heightDimensionType } from './dimension-type';

/** The design's height range: its own, or the overworld's. */
export function heightOf(ctx: DesignContext): { minY: number; height: number } {
  const height = ctx.design.height;
  if (height === undefined) return { minY: OVERWORLD_MIN_Y, height: OVERWORLD_HEIGHT };
  return { minY: height.min_y, height: height.height };
}

/** Whether the design needs a dimension type of its own for its height. */
export function hasOwnHeight(ctx: DesignContext): boolean {
  const { minY, height } = heightOf(ctx);
  return minY !== OVERWORLD_MIN_Y || height !== OVERWORLD_HEIGHT;
}

/** The id of a design's own dimension type: `<ns>:<path>_type`. */
export const ownTypeId = (ctx: DesignContext): string => `${ctx.namespace}:${ctx.path}_type`;

/** The file of a dimension type of the design's own, `contents` its data. */
export function dimensionTypeFile(
  ctx: DesignContext,
  contents: OutputFile['contents'],
): OutputFile {
  return {
    path: dataPath(ctx.target, 'dimension_type', ctx.namespace, `${ctx.path}_type`),
    contents,
    layer: 'datapack',
    schema: 'resource:dimension_type',
  };
}

/**
 * The overworld's dimension type for the design's height: `minecraft:overworld` and no file when
 * the height is the overworld's, else its own type and the file.
 */
export function heightType(ctx: DesignContext): { type: string; file: OutputFile | null } {
  if (!hasOwnHeight(ctx)) return { type: 'minecraft:overworld', file: null };
  const { minY, height } = heightOf(ctx);
  return {
    type: ownTypeId(ctx),
    file: dimensionTypeFile(ctx, heightDimensionType(ctx.target, minY, height)),
  };
}
