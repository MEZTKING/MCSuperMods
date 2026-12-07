/**
 * The World Type's own files around its land (ADR 0139 D2): the world preset (the design's
 * overworld, Nether and End: `nether.ts` and `end.ts`, Minecraft's by id unless the design makes
 * its own; ADR 0139 D16, D17), the `#minecraft:normal` world preset tag entry that puts it on the
 * Create World screen, and the English name of its button.
 */
import type { OutputFile } from '@msm/plugin-api';
import { dataPath } from '../lowering/paths';
import type { DesignContext, JsonObject } from './context';

/**
 * The world preset file: `worldgen/world_preset/<path>`, always with all three stems (a World
 * Type without the Nether or the End is not offered: B1030 S21).
 */
export function worldPresetFile(
  ctx: DesignContext,
  overworld: JsonObject,
  nether: JsonObject,
  end: JsonObject,
): OutputFile {
  return {
    path: dataPath(ctx.target, 'worldgen', ctx.namespace, ctx.path, 'world_preset'),
    contents: {
      dimensions: {
        'minecraft:overworld': overworld,
        'minecraft:the_nether': nether,
        'minecraft:the_end': end,
      },
    },
    layer: 'datapack',
    schema: 'resource:worldgen/world_preset',
  };
}

/** The `#minecraft:normal` world preset tag entry (merged with the project's other entries). */
export function presetTagFile(ctx: DesignContext): OutputFile {
  return {
    path: dataPath(ctx.target, 'tags', 'minecraft', 'normal', 'worldgen/world_preset'),
    contents: { values: [ctx.id] },
    layer: 'datapack',
    schema: 'tag:worldgen/world_preset',
    merge: 'tag',
  };
}

/** The World Type button's English name: `generator.<ns>.<path with dots>`. */
export function presetNameFile(ctx: DesignContext, displayName: string): OutputFile {
  return {
    path: `assets/${ctx.namespace}/${ctx.target.folders.resource.lang}/en_us.json`,
    contents: { [`generator.${ctx.namespace}.${ctx.path.replaceAll('/', '.')}`]: displayName },
    layer: 'resourcepack',
    schema: '::java::assets::lang::Lang',
    merge: 'object',
  };
}
