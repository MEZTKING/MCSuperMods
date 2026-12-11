/**
 * `minecraft:recipe` to a Bedrock recipe, and an item tag as recipe ingredients (ADR 0155 D6, A3, A4).
 *
 * A stub of the skeleton (B1302): B1307 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The recipe's part of the add-on. */
export function lowerRecipe(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
