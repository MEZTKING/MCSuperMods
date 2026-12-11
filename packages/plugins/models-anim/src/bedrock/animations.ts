/**
 * `msm:animation` to a Bedrock animation file, as stored (ADR 0155 D6, A2).
 *
 * A stub of the skeleton (B1302): B1308 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The animation's part of the add-on. */
export function lowerAnimation(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
