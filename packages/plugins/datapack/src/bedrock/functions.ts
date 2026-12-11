/**
 * `minecraft:function` to its lines as a `function_lines` reference, and `#minecraft:tick` to `tick.json` (ADR 0155 D13, A10).
 *
 * A stub of the skeleton (B1302): B1307 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The function's part of the add-on. */
export function lowerFunction(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
