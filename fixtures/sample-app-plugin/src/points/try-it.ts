/**
 * Try it tools (app point `tryItTools`): a button on Try it's strip. `use` gets where the
 * player stands and what they aim at, and returns at most 64 actions the preview runs.
 */
import type { TryItAction, TryItToolContribution } from '@msm/plugin-api';

export const tryItTools: TryItToolContribution[] = [
  {
    id: 'sample.welcome.lantern',
    name: 'Welcome lantern',
    use: (hit) => {
      const actions: TryItAction[] = [{ type: 'say', text: 'Welcome!' }];
      if (hit.block !== undefined) {
        actions.push({
          type: 'place_block',
          block: 'minecraft:lantern',
          x: hit.block.x,
          y: hit.block.y + 1,
          z: hit.block.z,
        });
      }
      return actions;
    },
  },
];
