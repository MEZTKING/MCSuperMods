/**
 * The named sets of blocks a model can be made of (ADR 0145 D5). The sets are picked out of the
 * target's building blocks by the ends of their names, so nothing here is a list of blocks.
 */
import type { BuildingBlockFacts } from '@msm/plugin-api';
import type { ModelBlockChoice } from './types';

/** The named sets, in the order the dialog shows them. */
export const MODEL_BLOCK_CHOICES: readonly ModelBlockChoice[] = Object.freeze([
  'building_blocks',
  'wool_and_concrete',
  'terracotta',
]);

/**
 * The blocks of a choice.
 *
 * @param choice - A named set, or the user's own list (given back without doubles).
 * @param buildingBlocks - The full blocks a building may be made of
 *   (`BuildingFacts.buildingBlocks`).
 * @returns The blocks' names, in the facts' order.
 */
export function modelBlockSet(
  choice: ModelBlockChoice | readonly string[] | undefined,
  buildingBlocks: Pick<BuildingBlockFacts, 'blocks'>,
): string[] {
  if (Array.isArray(choice)) return [...new Set(choice as readonly string[])];
  const all = buildingBlocks.blocks;
  if (choice === 'wool_and_concrete') {
    return all.filter((block) => block.endsWith('_wool') || block.endsWith('_concrete'));
  }
  if (choice === 'terracotta') {
    return all.filter(
      (block) =>
        (block.endsWith(':terracotta') || block.endsWith('_terracotta')) &&
        !block.endsWith('glazed_terracotta'),
    );
  }
  return [...all];
}
