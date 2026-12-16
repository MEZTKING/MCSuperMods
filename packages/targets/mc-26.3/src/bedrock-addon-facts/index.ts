/**
 * The add-on facts of this target's paired Bedrock version (ADR 0155 D2 and D5, plugin API
 * `BedrockAddonFacts`), loaded on first use through `Target.loadBedrockAddonFacts` so they stay
 * out of every start-up bundle.
 *
 * `shared.ts`, `commands.ts` and `components.ts` hold what both built-in targets share and are the
 * same files in each; this module adds this target's own: every name of this target that the paired
 * version has (`@minecraft/vanilla-data` 1.26.60), so nothing is left out for a newer Bedrock.
 */
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { COMMANDS } from './commands';
import { COMPONENTS } from './components';
import { SHARED } from './shared';

const FACTS: BedrockAddonFacts = {
  ...SHARED,
  commands: COMMANDS,
  components: COMPONENTS,
  notInPairedVersion: { version: null, blocks: [], items: [] },
};

// The facts; every call resolves to the same object.
export async function loadBedrockAddonFacts(): Promise<BedrockAddonFacts> {
  return FACTS;
}
