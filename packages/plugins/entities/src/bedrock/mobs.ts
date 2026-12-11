/**
 * `msm:entity` to Bedrock's behaviour and client entity files and its spawn egg (ADR 0155 D6, A3).
 *
 * A stub of the skeleton (B1302): B1308 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The mob's part of the add-on. */
export function lowerMob(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
