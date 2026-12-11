/**
 * A mob's spawn data to a Bedrock spawn rules file (ADR 0155 D6, A3).
 *
 * A stub of the skeleton (B1302): B1308 writes it.
 */
import type { BedrockFile, BedrockLowerContext, Element } from '@msm/plugin-api';

/** The spawn rules file, or `undefined` when the mob spawns by no rule. */
export function spawnRules(
  _element: Element,
  _context: BedrockLowerContext,
): BedrockFile | undefined {
  return undefined;
}
