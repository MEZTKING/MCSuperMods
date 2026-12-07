/**
 * "New element" templates of `@msm/plugin-blocks-items`: blocks, items, effects, the mod
 * metadata, the additions to vanilla content, portals, particles, the vanilla parity block types and bags, fluids,
 * the plants, pots, storage, sounds and vanilla block rules of vanilla parity 3, and its boats,
 * fluid cauldrons, bottles and mixing, and the client batch's (ADR 0142; B1012: machines with
 * more slots, displays, particles in the hand and trails, a fluid's fog, a portal's own overlay
 * and screens of a project's own, last).
 */
import type { ElementTemplate } from '@msm/plugin-api';
import { additionTemplates } from './additions';
import { blockTypeTemplates } from './block-types';
import { blockTemplates } from './blocks';
import { boatTemplates } from './boats';
import { clientTemplates } from './client';
import { containerTemplates } from './containers';
import { effectTemplates } from './effects';
import { fluidTemplates } from './fluids';
import { itemTemplates } from './items';
import { modTemplates } from './mod';
import { particleTemplates } from './particles';
import { portalTemplates } from './portals';
import { vanillaParityBlockTemplates, vanillaParityItemTemplates } from './vanilla-parity';
import { vanillaParity3AdditionTemplates, vanillaParity3BlockTemplates } from './vanilla-parity-3';

export { ownScreenId, SCREEN_TEMPLATE_CATEGORY } from './client';
export { modIdFromNamespace } from './mod';

/**
 * Every template, blocks first (plain blocks, one per block type, containers and machines, then
 * portals).
 */
export const blocksItemsTemplates: readonly ElementTemplate[] = Object.freeze([
  ...blockTemplates,
  ...blockTypeTemplates,
  ...containerTemplates,
  ...clientTemplates.blocks,
  ...portalTemplates,
  ...clientTemplates.portals,
  ...vanillaParityBlockTemplates,
  ...vanillaParity3BlockTemplates,
  ...itemTemplates,
  ...vanillaParityItemTemplates,
  ...clientTemplates.items,
  ...boatTemplates,
  ...effectTemplates,
  ...modTemplates,
  ...additionTemplates,
  ...vanillaParity3AdditionTemplates,
  ...particleTemplates,
  ...fluidTemplates,
  ...clientTemplates.fluids,
  ...clientTemplates.screens,
]);
