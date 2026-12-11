/**
 * `minecraft:loot_table` to a Bedrock loot table, pool by pool (ADR 0155 D6, A3, A6).
 *
 * A stub of the skeleton (B1302): B1307 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The loot table's part of the add-on. */
export function lowerLootTable(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
