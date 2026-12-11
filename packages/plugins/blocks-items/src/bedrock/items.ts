/**
 * `msm:item` to Bedrock's item file, its icon and its words (ADR 0155 D6, A4).
 *
 * A stub of the skeleton (B1302): B1306 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The item's part of the add-on. */
export function lowerItem(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
