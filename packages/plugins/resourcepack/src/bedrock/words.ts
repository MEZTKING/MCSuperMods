/**
 * `minecraft:lang` to Bedrock's language lines (ADR 0155 D6, A3).
 *
 * A stub of the skeleton (B1302): B1304 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The language file's part of the add-on. */
export function lowerWords(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
