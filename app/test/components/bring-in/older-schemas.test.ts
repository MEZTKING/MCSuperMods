/**
 * Bring in's check of a version's elements on an older version (ADR 0158 A5, B1377c): element
 * data is in the current formats, so an older version's elements are checked with the schemas of
 * the version they are converted from, as the session checks them (B1377b's `olderContext`); a
 * current version's with its own. The schemas are stand-ins that only say whose they are.
 */
import type { ElementKindRegistry } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  type LoadSchemas,
  sessionContext,
} from '../../../src/renderer/src/components/bring-in/BringInDialog';
import type { SchemaContext } from '../../../src/renderer/src/session/schema-context';

const targets = builtInTargets.map((bundle) => bundle.target);
const older = targets.filter((target) => target.support === 'older');
const current = targets.filter((target) => target.support !== 'older');

function contextOver(loads: string[]) {
  const loadSchemas: LoadSchemas = async (target, idsFor) => {
    loads.push(`${target.id}${idsFor === undefined ? '' : ' (renamed ids)'}`);
    return {
      target,
      schemaIndex: { resolveSchemaRef: () => ({ kind: 'any' }) },
      vanillaRegistries: {},
      registries: () => ({ has: () => true, ids: () => [] }),
    } as unknown as SchemaContext;
  };
  return sessionContext(
    {
      availableTargets: targets,
      defaultTargetId: current[0]?.id,
      registry: { all: () => [] } as unknown as ElementKindRegistry,
    },
    loadSchemas,
    (id) => targets.find((target: Target) => target.id === id),
  );
}

/** The check of `targetId`'s elements, as the review step asks for it. */
async function checkOf(loads: string[], targetId: string) {
  const validatorFor = contextOver(loads).validatorFor;
  if (validatorFor === undefined) throw new Error('The context has no checks.');
  return validatorFor(targetId);
}

describe("Bring in's check on an older version (B1377c)", () => {
  it.each(older.map((target) => [target.id, target] as const))(
    "loads %s's own schemas and its elements' version's",
    async (_id, target) => {
      const loads: string[] = [];
      expect(await checkOf(loads, target.id)).toEqual(expect.any(Function));
      expect(loads).toHaveLength(2);
      expect(loads).toContain(`${target.id} (renamed ids)`);
      const other = loads.find((one) => !one.startsWith(target.id));
      expect(current.map((one) => one.id)).toContain(other);
    },
  );

  it('loads only its own on a current version', async () => {
    const loads: string[] = [];
    const id = current[0]?.id ?? '';
    expect(await checkOf(loads, id)).toEqual(expect.any(Function));
    expect(loads).toEqual([id]);
  });
});
