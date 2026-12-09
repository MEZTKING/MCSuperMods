/**
 * What the light engine asks of a state (B1162): from the block catalogue, as `LocalWorldSource`
 * has it, or from the measured facts alone (tests, other hosts).
 *
 * A state the facts measure takes the measured blocking, flags and face shapes. One they do not
 * (a project block, or any block before the app has loaded the facts) blocks as its shape says:
 * a liquid, leaves or a waterlogged block one level, a solid full cube all, anything else none.
 * A project block's light is its `msm:light_emitter` level (`BlockCatalogue.lightOf`).
 */
import type { BlockCatalogue } from '../blocks/catalogue.js';
import { NO_STATE_FACTS, type VanillaStateFacts } from '../blocks/state-facts.js';
import type { BlockState } from '../types.js';
import type { LightRules } from './flood.js';

/** The engine's rules over the area's block catalogue (the getter follows a rebuilt catalogue). */
export function catalogueLightRules(catalogue: () => BlockCatalogue): LightRules {
  return {
    emission: (state) => catalogue().lightOf(state),
    facts: () => catalogue().stateFacts,
    unmeasuredBlocking(state) {
      const blocks = catalogue();
      if (blocks.isLiquid(state) || blocks.get(state.name)?.type === 'leaves') return 1;
      if (blocks.isSolidCube(state)) return 15;
      return state.properties.waterlogged === 'true' ? 1 : 0;
    },
    key: () => catalogue(),
  };
}

/**
 * The engine's rules from the measured facts alone, with a project block's own light from `own`
 * (undefined for a block that has none) and full blocking for an unmeasured block.
 */
export function factsLightRules(
  facts: () => VanillaStateFacts = () => NO_STATE_FACTS,
  own: (state: BlockState) => number | undefined = () => undefined,
): LightRules {
  return {
    emission: (state) => own(state) ?? facts().lightEmission(state) ?? 0,
    facts,
    unmeasuredBlocking: () => 15,
  };
}
