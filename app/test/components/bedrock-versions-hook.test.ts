/**
 * The versions that make Bedrock add-ons among the built-in ones (ADR 0163 D7; B1496), found by
 * each target's `loadBedrockAddonFacts` hook alone. In Node, where the complete build of the
 * targets has the hook, as main has it; the window's bundle leaves it out and asks main.
 */

import type { TargetFacts } from '@msm/plugin-api';
import { builtInTargets, defaultTargetId, targetById, targetFacts } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  bedrockFactsByHook,
  editionTargetId,
  findBedrockVersions,
} from '../../src/renderer/src/components/wizard/edition-choice';

describe('the built-in versions that make Bedrock add-ons', () => {
  it('are found by their hook, never their ids, each keeping minecraft for Bedrock', async () => {
    const builtIn = builtInTargets.map((bundle) => targetFacts(bundle.target.id) as TargetFacts);
    const ids = builtIn.map((facts) => facts.id);
    const found = await findBedrockVersions(
      ids,
      bedrockFactsByHook(
        (id) => targetById(id)?.target,
        () => undefined,
      ),
    );
    expect(found.size).toBeGreaterThan(0);
    for (const id of ids) {
      expect(found.has(id), id).toBe(targetById(id)?.target.loadBedrockAddonFacts !== undefined);
      if (found.has(id)) expect(found.get(id), id).toContain('minecraft');
    }
    // The default Bedrock version is the picker's own choice among them.
    const chosen = editionTargetId('bedrock', builtIn, defaultTargetId, found);
    expect([...found.keys()]).toContain(chosen);
  }, 30_000);
});
