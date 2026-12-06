/**
 * A vanilla redstone part's properties and their defaults from the target's facts (plan brief
 * B902, F7): Try it runs redstone without the client jar, so a part placed from the picker needs
 * its block state properties from `TargetFacts.redstone.parts`, with the values the game gives a
 * freshly placed block. The facts list a family's properties, not each block's, so the few blocks
 * of a family that lack some of them are named here (a wall torch faces, a standing one does not;
 * a weighted plate has a strength, a plain one is pressed or not).
 *
 * @packageDocumentation
 */

import type { RedstoneFacts, RedstonePartFamily } from '@msm/plugin-api';

/** The properties a block has where it has fewer than its family (ids without `minecraft:`). */
const BLOCK_PROPERTIES: Readonly<Record<string, readonly string[]>> = {
  redstone_torch: ['lit'],
  redstone_wall_torch: ['facing', 'lit'],
  piston: ['extended', 'facing'],
  sticky_piston: ['extended', 'facing'],
  piston_head: ['facing', 'short', 'type'],
  moving_piston: ['facing', 'type'],
  light_weighted_pressure_plate: ['power'],
  heavy_weighted_pressure_plate: ['power'],
  tripwire_hook: ['attached', 'facing', 'powered'],
  tripwire: ['attached', 'disarmed', 'east', 'north', 'powered', 'south', 'west'],
  sculk_sensor: ['power', 'sculk_sensor_phase'],
};

/** The game's default of a property where it is not the family's first value or `false`. */
function gameDefault(
  family: RedstonePartFamily,
  id: string,
  property: string,
  values: readonly string[],
): string {
  if (property === 'lit' && family === 'torch') return 'true';
  if (property === 'enabled') return 'true';
  if (family === 'dust' && values.includes('none')) return 'none';
  if (property === 'face') return 'wall';
  if (property === 'half') return values.includes('lower') ? 'lower' : 'bottom';
  if (property === 'facing') {
    if (family === 'observer') return 'south';
    if (family === 'hopper') return 'down';
    if (family === 'lightning_rod') return 'up';
  }
  if (property === 'type' && id === 'piston_head') return 'normal';
  if (property === 'orientation') return 'north_up';
  if (values.includes('false') && values.includes('true')) return 'false';
  return values[0] as string;
}

/**
 * A vanilla part's properties (its values in the game's order) and the defaults a placed block
 * takes, or `undefined` for a block that is no part. `id` is the full block name.
 */
export function partProperties(
  facts: RedstoneFacts,
  id: string,
): { properties: Record<string, readonly string[]>; defaults: Record<string, string> } | undefined {
  if (!id.startsWith('minecraft:')) return undefined;
  const bare = id.slice('minecraft:'.length);
  for (const [family, part] of Object.entries(facts.parts) as [
    RedstonePartFamily,
    RedstoneFacts['parts'][RedstonePartFamily],
  ][]) {
    if (!part.blocks.includes(bare)) continue;
    const own = BLOCK_PROPERTIES[bare];
    const properties: Record<string, readonly string[]> = {};
    const defaults: Record<string, string> = {};
    for (const [name, values] of Object.entries(part.properties)) {
      if (own !== undefined && !own.includes(name)) continue;
      properties[name] = values;
      defaults[name] = gameDefault(family, bare, name, values);
    }
    return { properties, defaults };
  }
  return undefined;
}
