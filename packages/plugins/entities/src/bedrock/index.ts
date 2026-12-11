/**
 * Mobs on Bedrock: the dispatcher every Bedrock hook of this plugin's kinds loads on first use (ADR
 * 0155 D4), so the code below stays out of the app's start-up bundle.
 */
import type { BedrockLowerContext, BedrockLowering, Element } from '@msm/plugin-api';
import { lowerMob } from './mobs';
import { notYet } from './not-yet';

/** One element's part of the add-on, by its kind. */
export async function lower(
  element: Element,
  context: BedrockLowerContext,
): Promise<BedrockLowering> {
  switch (element.kind) {
    case 'msm:entity':
      return lowerMob(element, context);
    default:
      return notYet(element);
  }
}
