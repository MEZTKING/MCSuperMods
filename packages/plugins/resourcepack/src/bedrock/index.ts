/**
 * Words, sounds and models on Bedrock: the dispatcher every Bedrock hook of this plugin's kinds
 * loads on first use (ADR 0155 D4), so the code below stays out of the app's start-up bundle. A
 * model, block state file or item model definition has nothing of its own: it goes with the block
 * or item that uses it (B1305, B1306).
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';
import { lowerSounds } from './sounds';
import { lowerWords } from './words';

/** Nothing of its own: the element goes with the elements that use it. */
const CARRIED: BedrockLowering = { files: [], entries: [], leftOut: [] };

/** One element's part of the add-on, by its kind. */
export async function lower(
  element: Element,
  context: BedrockLowerContext,
): Promise<BedrockLowering> {
  switch (element.kind) {
    case 'minecraft:lang':
      return lowerWords(element, context);
    case 'minecraft:sounds':
      return lowerSounds(element, context);
    case 'minecraft:model':
    case 'minecraft:block_definition':
    case 'minecraft:item_definition':
      return CARRIED;
    default:
      return notYet(element);
  }
}
