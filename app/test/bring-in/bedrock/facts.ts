/** Test only: the add-on facts of the first built-in target (the shared part is the same in each). */

import type { BedrockAddonFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';

export async function addonFacts(): Promise<BedrockAddonFacts> {
  for (const bundle of builtInTargets) {
    const facts = await bundle.target.loadBedrockAddonFacts?.();
    if (facts?.reading !== undefined) return facts;
  }
  throw new Error('No target has Bedrock add-on facts with a reading part.');
}
