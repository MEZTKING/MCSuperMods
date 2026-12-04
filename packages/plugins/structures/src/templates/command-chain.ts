/**
 * The template **Command chain** (B743; K29): a small building of command blocks in a row, an
 * impulse block that needs redstone and the chain blocks after it, facing east, each with one of
 * the template's commands. The Game and map Studio's **Make a chain** writes the same building
 * from the commands the user lists (`chainTemplateData`). Its data is made on demand, so the app's
 * first paint does not carry the command block model.
 */
import type { ElementTemplate, Json } from '@msm/plugin-api';

/** The commands a new chain starts with: plain `say` lines, changed in the Studio. */
export const COMMAND_CHAIN_COMMANDS: readonly string[] = Object.freeze([
  'say The chain starts here',
  'say Then this runs',
  'say And this runs last',
]);

/** **Command chain**. */
export const commandChainTemplate: ElementTemplate = {
  id: 'command_chain',
  kind: 'minecraft:structure_template',
  title: 'Command chain',
  description:
    'Command blocks in a row: the first runs once when it gets redstone, and each one after it runs right after the block before it. Change the commands under Command blocks.',
  category: 'Structures',
  data: ({ target }) =>
    import('../command-blocks').then(
      ({ chainTemplateData }) =>
        chainTemplateData(COMMAND_CHAIN_COMMANDS, target) as unknown as Json,
    ),
};
