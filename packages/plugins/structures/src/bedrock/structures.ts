/**
 * `minecraft:structure_template` and `msm:building` to `.mcstructure` jobs (ADR 0155 D6, D8, EL14).
 *
 * A stub of the skeleton (B1302): B1310 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The structure's part of the add-on. */
export function lowerStructure(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
