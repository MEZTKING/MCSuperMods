/**
 * The World Type's own files around its land (ADR 0139 D2): the world preset (the design's
 * overworld, the Nether and the End vanilla's by id; ADR 0139 L6), the `#minecraft:normal` world
 * preset tag entry that puts it on the Create World screen, and the English name of its button.
 */
import type { OutputFile } from '@msm/plugin-api';
import { dataPath } from '../lowering/paths';
import { type DesignContext, type JsonObject, VANILLA_END, VANILLA_NETHER } from './context';

/** The world preset file: `worldgen/world_preset/<path>`. */
export function worldPresetFile(ctx: DesignContext, overworld: JsonObject): OutputFile {
  return {
    path: dataPath(ctx.target, 'worldgen', ctx.namespace, ctx.path, 'world_preset'),
    contents: {
      dimensions: {
        'minecraft:overworld': overworld,
        'minecraft:the_nether': structuredClone(VANILLA_NETHER),
        'minecraft:the_end': structuredClone(VANILLA_END),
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
