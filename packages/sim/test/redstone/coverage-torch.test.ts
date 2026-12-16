/**
 * The torch's coverage after B1092 (B1094): burning out runs by R33's facts on both targets, so
 * the torch family no longer says burning out happens only in Minecraft (the line a building with
 * a torch showed in Run its redstone and Redstone in this building); the smoke of a torch that
 * burns out is still said when it happens.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { PART_COVERAGE } from '../../src/redstone/index.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

describe('the torch’s coverage', () => {
  it('says nothing about burning out, which the engine runs on every target', async () => {
    expect(PART_COVERAGE.torch.said).toBeUndefined();
    expect(PART_COVERAGE.torch.runs).toEqual(['facing', 'lit']);
    for (const target of await targetsWith(redstoneOf)) {
      const burnout = ((target as Target).redstone as RedstoneFacts).torchBurnout;
      expect(burnout.offsBeforeBurnout, target.id).toBeGreaterThan(0);
      expect(burnout.relightCheckAfter, target.id).toBeGreaterThan(0);
    }
  });
});
