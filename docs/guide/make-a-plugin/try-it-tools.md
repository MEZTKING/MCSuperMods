# Try it tools

Point `tryItTools` (Tier 2; experimental). A button on [Try it](../try-it.md)'s strip, after Try it's own tools, named "<tool>, from <plugin>".

```ts
import type { TryItAction, TryItToolContribution } from '@msm/plugin-api';

export const tryItTools: TryItToolContribution[] = [
  {
    id: 'sample.welcome.lantern',
    name: 'Welcome lantern',
    use: (hit) => {
      const actions: TryItAction[] = [{ type: 'say', text: 'Welcome!' }];
      if (hit.block !== undefined) {
        actions.push({ type: 'place_block', block: 'minecraft:lantern', x: hit.block.x, y: hit.block.y + 1, z: hit.block.z });
      }
      return actions;
    },
  },
];
```

- `use(hit, context)` gets where the player stands, the block aimed at (with its id and the face hit) and the mob aimed at, and returns at most 64 actions, in order. One use at a time, with 2 seconds to answer.
- The six actions: `place_block` (a block state), `break_block` (dropping it unless `drop: false`), `summon` (a mob, with optional data), `run_function` (one of the mod's functions), `lightning` and `say` (a line in What happened).
- The answer is checked whole: one action Try it cannot do, and nothing is done, with a line saying why.
- Try it runs the actions as commands, quietly, not as the player: a placed block is set, not placed by a hand.
- Every What happened line names the plugin. `picture` names a PNG in the package (at most 64 KB); without one the button shows a stand-in.

Test it with the test host's `useTryItTool(id, hit)`.
