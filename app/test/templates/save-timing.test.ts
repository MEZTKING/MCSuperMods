/**
 * Save as a template within 2 s for 20 things with their pictures (ADR 0161 D14, the plan's E2;
 * B1458): gathering, reading the pictures, the placeholders, the references rebuilt under other
 * names and lowering, on the mod's version and on all three built-in versions. The schemas are
 * loaded first, as the window's session has them by the time the dialog opens.
 */

import type { Project } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { makeTemplate } from '../../src/renderer/src/templates/check';
import { gatherTemplate, templateBundle } from '../../src/renderer/src/templates/gather';
import { checkPorts, DETAILS, exampleMod, fullTarget, TARGETS } from './fixture';

const BUDGET_MS = 2000;

describe('Save as a template’s time (ADR 0161 D14)', () => {
  it('saves 20 things with their pictures within 2 s on one version and on three', async () => {
    const { session, project } = await exampleMod('example_popular_amber_realm');
    await session.schemas();
    for (const id of TARGETS.keys()) await fullTarget(id);
    const chosen = project.namespaces
      .flatMap((namespace) => namespace.elements)
      .filter((element) => element.kind !== 'minecraft:pack_mcmeta')
      .slice(0, 20)
      .map((element) => ({ id: element.id, kind: element.kind }));
    expect(chosen).toHaveLength(20);
    const ports = checkPorts(session);
    const times: Record<string, number> = {};
    for (const [label, targets] of [
      ['one version', project.targets.map((id) => TARGETS.get(id) as TargetFacts)],
      ['three versions', [...TARGETS.values()]],
    ] as const) {
      const start = performance.now();
      const gathered = gatherTemplate(project as Project, chosen);
      const bundle = await templateBundle(gathered, (namespace, path) =>
        session.readAsset(namespace, path),
      );
      const made = await makeTemplate(
        {
          bundle,
          namespace: 'demo',
          name: 'amber',
          targets,
          details: DETAILS,
          madeWith: '9.9.0',
          editions: ['java'],
          picture: null,
        },
        ports,
      );
      times[label] = Math.round(performance.now() - start);
      expect(bundle.assets.length).toBeGreaterThan(0);
      expect(made.ok).toBe(true);
    }
    console.info(`B1458 Save as a template, 20 things: ${JSON.stringify(times)} ms`);
    for (const ms of Object.values(times)) expect(ms).toBeLessThan(BUDGET_MS);
  });
});
