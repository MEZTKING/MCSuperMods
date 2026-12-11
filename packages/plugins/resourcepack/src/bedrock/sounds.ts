/**
 * `minecraft:sounds` to Bedrock's sound definitions (ADR 0155 D6, A3).
 *
 * A stub of the skeleton (B1302): B1304 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The sound events' part of the add-on. */
export function lowerSounds(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
