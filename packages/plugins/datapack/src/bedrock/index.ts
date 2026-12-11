/**
 * Recipes, loot tables and functions on Bedrock: the dispatcher every Bedrock hook of this plugin's
 * kinds loads on first use (ADR 0155 D4), so the code below stays out of the app's start-up bundle.
 * An item tag goes as recipe ingredients (`recipes.ts`); a function tag only as `#minecraft:tick`'s
 * `tick.json` (`functions.ts`).
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { lowerFunction } from './functions';
import { lowerLootTable } from './loot';
import { notYet } from './not-yet';
import { lowerRecipe } from './recipes';

/** One element's part of the add-on, by its kind. */
export async function lower(
  element: Element,
  context: BedrockLowerContext,
): Promise<BedrockLowering> {
  switch (element.kind) {
    case 'minecraft:recipe':
      return lowerRecipe(element, context);
    case 'minecraft:tag/item':
      return lowerRecipe(element, context);
    case 'minecraft:loot_table':
      return lowerLootTable(element, context);
    case 'minecraft:function':
      return lowerFunction(element, context);
    case 'minecraft:tag/function':
      return lowerFunction(element, context);
    default:
      return notYet(element);
  }
}
