/**
 * The lowering of `msm:world_design` ({@link lowerWorldDesign}; ADR 0139 D2, D3, D5, D6, D16,
 * D17), kept in a module of its own so the app loads it by `import()` (`./lazy.ts`; B1034b, ADR
 * 0139 D27): the kind's registered `lower()` is {@link lowerWorldDesignLazily}, and only a world
 * design pulls this module and the land, biome, Nether and End recipes behind it. The module
 * map is in `./index.ts`.
 */
import type { Element, OutputFile, TargetFacts } from '@msm/plugin-api';
import { WorldgenLoweringError } from '../lowering/paths';
import { type DesignContext, designContext, type LandFiles } from './context';
import { endOf } from './end';
import { minecraftLand } from './land-minecraft';
import { msmLand } from './land-msm';
import { cavesLand, emptyLand } from './land-special';
import { landFiles } from './lands';
import { netherOf } from './nether';
import { presetNameFile, presetTagFile, worldPresetFile } from './preset';
import type { WorldDesignData } from './types';

/** The display name of a design's data, or the element id when the data has none. */
function displayNameOf(element: Element): string {
  const data = element.data;
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    const name = data.display_name;
    if (typeof name === 'string' && name.length > 0) return name;
  }
  return element.id;
}

/** The design's data, or an error naming what is wrong (the schema catches the rest). */
function designOf(element: Element): WorldDesignData {
  const data = element.data;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new WorldgenLoweringError(`World design ${element.id} has no data.`);
  }
  const design = data as unknown as WorldDesignData;
  if (!['msm', 'minecraft', 'caves', 'empty'].includes(design.land)) {
    throw new WorldgenLoweringError(
      `World design ${element.id} has an unknown kind of land ${JSON.stringify(design.land)}.`,
    );
  }
  return design;
}

/** The land of the design's kind. */
function landOf(ctx: DesignContext): LandFiles {
  switch (ctx.design.land) {
    case 'minecraft':
      return minecraftLand(ctx);
    case 'caves':
      return cavesLand(ctx);
    case 'empty':
      return emptyLand(ctx);
    default:
      return msmLand(ctx);
  }
}

/**
 * Lowers a world design to the files of its World Type: the land's files (noise settings, density
 * functions, noises, a dimension type of its own), the land kinds of my own (biomes, placed
 * features, `has_structure` tag entries) on MCSuperMods and Minecraft's land, the Nether's and
 * the End's own files (none when they are Minecraft's), the world preset, its
 * `#minecraft:normal` tag entry and its English name, in that fixed order. A design with no
 * `nether` or `end` (or `{ kind: 'minecraft' }`) lowers to the same bytes as before part 2.
 *
 * Lowering never fails on a design the schema accepts but that makes little sense (no biome, an
 * unknown land kind named in the list): it falls back (plains) and the validators say what is
 * wrong.
 *
 * @param element - The `msm:world_design` element; its id is the World Type's.
 * @param target - The target's facts; its `worldgen.designer` names what the design reads.
 * @returns The files, in a fixed order.
 * @throws {@link WorldgenLoweringError} If the element id is not a valid resource location, the
 *   data is not a design, or the target offers no World designer.
 */
export function lowerWorldDesign(element: Element, target: TargetFacts): OutputFile[] {
  const designer = target.worldgen.designer;
  if (designer === undefined) {
    throw new WorldgenLoweringError(
      `Target ${target.id} offers no World designer, so world design ${element.id} cannot be lowered.`,
    );
  }
  const ctx = designContext(element.id, designOf(element), target, designer);
  const land = landOf(ctx);
  const own = ctx.design.land === 'msm' || ctx.design.land === 'minecraft' ? landFiles(ctx) : [];
  const nether = netherOf(ctx);
  const end = endOf(ctx);
  return [
    ...land.files,
    ...own,
    ...nether.files,
    ...end.files,
    worldPresetFile(ctx, land.overworld, nether.stem, end.stem),
    presetTagFile(ctx),
    presetNameFile(ctx, displayNameOf(element)),
  ];
}
