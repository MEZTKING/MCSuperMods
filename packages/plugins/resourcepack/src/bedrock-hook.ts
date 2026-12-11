/**
 * The Bedrock hooks of this plugin's kinds (ADR 0155 D4, plugin API 1.52.0): one lowering that
 * loads `bedrock/` on first use, so none of it reaches the app's start-up bundle (ADR 0126 D4),
 * and the sentences of the kinds Bedrock gets nothing of (D6).
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';

/** The Bedrock lowering of every kind of this plugin that has one. */
export const lowerBedrock = (
  element: Element,
  context: BedrockLowerContext,
): Promise<BedrockLowering> => import('./bedrock/index').then((m) => m.lower(element, context));

/** Why a kind is left out of an add-on. */
export const BEDROCK_ARMOUR =
  'Worn armour looks are left out for now: armour goes without its look.';

/** Why a kind is left out of an add-on. */
export const BEDROCK_RESOURCES = 'Bedrock resource packs have no file of this kind.';
