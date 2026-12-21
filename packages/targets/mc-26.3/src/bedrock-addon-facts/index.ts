/**
 * The add-on facts of this target's paired Bedrock version (ADR 0155 D2 and D5, plugin API
 * `BedrockAddonFacts`), loaded on first use through `Target.loadBedrockAddonFacts` so they stay
 * out of every start-up bundle.
 *
 * `shared.ts`, `commands.ts`, `components.ts` and `cooked-by-minecraft.json` hold what both
 * built-in targets share and are the same files in each; this module adds this target's own:
 * every name of this target that the paired version has (`@minecraft/vanilla-data` 1.26.60), so
 * nothing is left out for a newer Bedrock.
 */
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { COMMANDS } from './commands';
import { COMPONENTS } from './components';
import COOKED from './cooked-by-minecraft.json' with { type: 'json' };
import { SHARED } from './shared';

const FACTS: BedrockAddonFacts = {
  ...SHARED,
  commands: COMMANDS,
  components: COMPONENTS,
  // Minecraft's own furnace recipes on Bedrock, measured by `tools/measure-bedrock-recipes` on a
  // Bedrock Dedicated Server (the file says which; ADR 0160 F22, FX15).
  recipes: { ...SHARED.recipes, cookedByMinecraft: COOKED.stations },
  notInPairedVersion: { version: null, blocks: [], items: [] },
};

// The facts; every call resolves to the same object.
export async function loadBedrockAddonFacts(): Promise<BedrockAddonFacts> {
  return FACTS;
}
