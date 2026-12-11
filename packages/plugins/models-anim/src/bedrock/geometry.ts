/**
 * `msm:geo_model` to a Bedrock geometry file, as stored (ADR 0155 D6, A2).
 *
 * A stub of the skeleton (B1302): B1308 writes it.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { notYet } from './not-yet';

/** The model's part of the add-on. */
export function lowerGeoModel(element: Element, _context: BedrockLowerContext): BedrockLowering {
  return notYet(element);
}
