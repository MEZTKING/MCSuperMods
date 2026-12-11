/**
 * `msm:block` to Bedrock's block file, its `blocks.json` line, its pictures and its loot (ADR 0155 D6, D11, A5, A9).
 *
 * A stub of the skeleton (B1302): B1305 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The block's part of the add-on. */
export function lowerBlock(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
