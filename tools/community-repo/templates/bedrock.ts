/**
 * A template version's Bedrock count for the index (ADR 0163 D9; B1503): how many of its things
 * Export for Bedrock's plan leaves out. The package's things are put in the check's names
 * (`community_check`, `sample`, as the check adds them) and given to the exporter's own `plan`
 * through `tools/check-bedrock-addon`'s gather, the same plan the app asks main for when a
 * template is saved (`templates/editions.ts`): a thing whose plan says `left-out` counts, out of
 * every thing the template holds.
 *
 * The version is planned on the first target its manifest names (in their sorted order) that
 * has Bedrock facts; with none, it has no count and the card says nothing more. Everything here
 * reads data; nothing runs what a template holds.
 *
 * @packageDocumentation
 */

import {
  fromPlaceholders,
  type TemplateBedrockCount,
  type TemplatePackage,
} from '@msm/core/template';
import type { Element } from '@msm/plugin-api';

/** Counts a package's things left out on Bedrock, or `null` when it cannot be planned. */
export type TemplateBedrockCounter = (pkg: TemplatePackage) => Promise<TemplateBedrockCount | null>;

const CREATED_AT = '2026-01-01T00:00:00.000Z';

/** The first target of the manifest's that has Bedrock facts, or `null`. */
async function bedrockTarget(targets: readonly string[]): Promise<string | null> {
  const { targetById } = await import('@msm/targets');
  for (const id of [...targets].sort()) {
    const target = targetById(id)?.target;
    if (target?.loadBedrockAddonFacts !== undefined && target.loadConversionFacts !== undefined) {
      return id;
    }
  }
  return null;
}

/**
 * The count of the real plan. Loaded when first asked: the index of a catalogue without
 * templates needs none of the app.
 */
export const planBedrockCount: TemplateBedrockCounter = async (pkg) => {
  const targetId = await bedrockTarget(pkg.manifest.targets);
  if (targetId === null) return null;
  // `check.ts` reads the index's helpers, so it is loaded here rather than at the top.
  const [{ gather, targetAddon }, { plan }, { CHECK_NAME, CHECK_NAMESPACE }] = await Promise.all([
    import('../../check-bedrock-addon/gather.ts'),
    import('@msm/exporters/bedrock-addon'),
    import('./check.ts'),
  ]);
  const bundle = fromPlaceholders(pkg.bundle, CHECK_NAMESPACE, CHECK_NAME);
  const elements = bundle.elements.map(
    (item): Element =>
      ({
        formatVersion: 1,
        id: item.id,
        kind: item.kind,
        data: item.data,
        meta: { createdAt: CREATED_AT },
      }) as Element,
  );
  const gathered = await gather(
    {
      name: 'Template check',
      description: '',
      elements,
      assets: bundle.assets.map((asset) => ({
        path: `assets/${asset.namespace}/${asset.path}`,
        bytes: asset.bytes,
      })),
    },
    await targetAddon(targetId),
  );
  const planned = plan(gathered.input);
  const ours = new Set(elements.map((element) => `${element.kind} ${element.id}`));
  const leftOut = planned.elements.filter(
    (element) => element.status === 'left-out' && ours.has(`${element.kind} ${element.id}`),
  ).length;
  // A thing the exporter is never given (the pack's own metadata, which a template never holds)
  // is not in the plan; it counts as left out all the same.
  const skipped = gathered.skipped.length;
  return { leftOut: leftOut + skipped, total: elements.length };
};
