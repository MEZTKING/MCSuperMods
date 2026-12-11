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
export const BEDROCK_NOT_MADE = 'Bedrock add-ons cannot make new things of this kind without code.';

/** Why a kind is left out of an add-on. */
export const BEDROCK_MINECRAFT_OWN = "Changes to Minecraft's own content stay in the Java mod.";

/** Why a kind is left out of an add-on. */
export const BEDROCK_NEEDS_MOD = "This needs MSM's mod, which Bedrock does not run.";

/** Why a kind is left out of an add-on. */
export const BEDROCK_PARTICLES = "Particles are left out: Bedrock's particles work differently.";

/** Why a kind is left out of an add-on. */
export const BEDROCK_TABS =
  "Bedrock has no creative tabs of an add-on's own: blocks and items go in its menu groups.";
