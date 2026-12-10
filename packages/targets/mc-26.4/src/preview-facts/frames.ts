/**
 * Item frames by hand on this target (ADR 0138 D20 and D23 as amended; plugin API 1.48.0, plan
 * brief B1185): what the B1184 probe measured, `docs/reference/spikes/b1184/results/mc-26.4/`
 * (`r41.json` for the hanging rule's numbers and the frame's box, `cases-frames-hand.json` and
 * `cases-frames-items.json` for using, hitting and the rotation steps, `cases-frames-down.json`
 * for the check, each action's events and sounds). In the lazy preview facts with the rule's
 * flip list (`solid-flips.ts`): the rule and a frame's check need the collision shapes anyway, so
 * these cost the start-up bundle nothing. `index.ts` adds them as `PreviewFacts.frames`. `packages/targets/all/test/redstone-vibrations.test.ts`
 * compares them with the probe's files.
 *
 * Measured again on the 26.4 release (2026-12-08, Mojang's version manifest) by plan brief B1214 on
 * 2026-12-10 (ADR 0149 D2; `docs/reference/spikes/b1214/README.md`): the B1186 frame cases recorded
 * on the release the snapshot's traces; every value is kept.
 *
 * @packageDocumentation
 */

import type {
  RedstoneItemFrameAction,
  RedstoneItemFrameActionFacts,
  RedstoneItemFrameHandFacts,
} from '@msm/plugin-api';

/**
 * Each action, its events (`,` between) and its sound, `<action>:<events>:<sound>`, the sound of
 * a frame `entity.item_frame.<sound>` and of a glow frame `entity.glow_item_frame.<sound>`. At the
 * check (`fall`) the probe recorded `block_change` alone, with no source.
 */
const ACTIONS =
  'hang:entity_place:place fill:block_change:add_item turn:block_change:rotate_item empty:block_change:remove_item take_down:entity_die,block_change:break fall:block_change:break';

/** Item frames by hand (see the file's comment). */
export const itemFrameHandFacts: RedstoneItemFrameHandFacts = {
  solidBoundsAverage: 0.7291666,
  solidIfWholeHeight: true,
  sideOnly: ['repeater', 'comparator'],
  box: [2, 15, 2, 14, 16, 14],
  offset: 0.031,
  rotationSteps: 8,
  firstCheck: 100,
  period: 101,
  actions: Object.fromEntries(
    ACTIONS.split(' ').map((entry) => {
      const [action, events, sound] = entry.split(':') as [string, string, string];
      return [
        action,
        {
          events: events.split(','),
          sound: `entity.item_frame.${sound}`,
          glowSound: `entity.glow_item_frame.${sound}`,
        },
      ];
    }),
  ) as unknown as Record<RedstoneItemFrameAction, RedstoneItemFrameActionFacts>,
  takeDownDieSource: 'frame',
};
