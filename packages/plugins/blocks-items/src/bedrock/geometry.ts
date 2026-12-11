/**
 * A block's Java model made of boxes to a Bedrock geometry file (ADR 0155 D11, A9).
 *
 * A stub of the skeleton (B1302): B1305 writes it.
 */
import type { BedrockFile, BedrockLowerContext, Element } from '@msm/plugin-api';

/** The geometry file, or `undefined` when the block takes a built-in geometry. */
export function blockGeometry(
  _element: Element,
  _context: BedrockLowerContext,
): BedrockFile | undefined {
  return undefined;
}
