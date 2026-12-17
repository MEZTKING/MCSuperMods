/**
 * A template's `editions` (ADR 0161 D3 as found, B1450 KQ10; B1458): decided only at Save, from
 * Export for Bedrock's own plan over the template's things in the open mod (the window's gather,
 * `components/bedrock-export/gather.ts`, and main's `bedrockExport:plan`, which reads the mod's
 * pictures and sounds by their paths). Nothing left out: "Java and Bedrock"; else "Java" and
 * "On Bedrock, <n> of its <m> things are left out." A received template's manifest stands.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { TemplateEdition } from '@msm/core/template';
import type { TargetFacts } from '@msm/plugin-api';
import type { BedrockExportPlatform } from '../../../shared/bedrock-export';
import type { BedrockGatherSource } from '../components/bedrock-export/gather';
import { refKey } from './gather';
import { bedrockLeftOutWords, editionsWords } from './words';

/** One thing in the Bedrock plan. */
export interface EditionsPlanElement {
  readonly id: string;
  readonly kind: string;
  /** `goes`, `changes`, `left-out` or `carried`. */
  readonly status: string;
}

/** Main's Bedrock plan of a project, or `null` when its version has no Bedrock facts. */
export type EditionsPlan = (project: Project) => Promise<readonly EditionsPlanElement[] | null>;

/** What {@link templateEditions} decided. */
export interface TemplateEditions {
  readonly editions: TemplateEdition[];
  /** **Works on**: "Java" or "Java and Bedrock". */
  readonly words: string;
  /** Things Bedrock leaves out, of {@link total}. */
  readonly leftOut: number;
  readonly total: number;
  /** "On Bedrock, <n> of its <m> things are left out.", or `null`. */
  readonly sentence: string | null;
}

/**
 * The editions of a template made of `elements` of the open mod.
 *
 * @param mod - The open mod: its namespaces' file records go with the things, so the plan finds
 *   their pictures and sounds.
 * @param elements - The template's things in the mod's names.
 * @param plan - Main's plan ({@link bedrockPlan} in the window).
 */
export async function templateEditions(
  mod: Project,
  elements: readonly Element[],
  plan: EditionsPlan,
): Promise<TemplateEditions> {
  const keys = new Set(elements.map(refKey));
  const project: Project = {
    ...mod,
    namespaces: mod.namespaces.map((namespace) => ({
      ...namespace,
      elements: elements.filter((element) => element.id.startsWith(`${namespace.name}:`)),
    })),
  };
  let planned: readonly EditionsPlanElement[] | null = null;
  try {
    planned = await plan(project);
  } catch {
    planned = null;
  }
  const total = elements.length;
  const leftOut =
    planned === null
      ? total
      : planned.filter((entry) => entry.status === 'left-out' && keys.has(refKey(entry))).length;
  const editions: TemplateEdition[] =
    planned !== null && leftOut === 0 ? ['java', 'bedrock'] : ['java'];
  return {
    editions,
    words: editionsWords(editions),
    leftOut,
    total,
    sentence: planned !== null && leftOut > 0 ? bedrockLeftOutWords(leftOut, total) : null,
  };
}

/**
 * Main's plan through Export for Bedrock's gather, loaded when first asked (its own chunk).
 *
 * @param platform - The window's `bedrockExport:*` channels.
 * @param source - The mod's version and kinds, as the Bedrock dialog gives them.
 */
export function bedrockPlan(
  platform: BedrockExportPlatform,
  source: Omit<BedrockGatherSource, 'project'> & { readonly target: TargetFacts },
): EditionsPlan {
  return async (project) => {
    const { gatherRequest } = await import('../components/bedrock-export/gather');
    let request: Awaited<ReturnType<typeof gatherRequest>>;
    try {
      request = await gatherRequest({ ...source, project }, platform);
    } catch {
      return null; // The version has no Bedrock facts.
    }
    const answer = await platform.plan(request);
    if (!answer.ok) throw new Error(answer.message);
    return answer.plan.elements.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      status: entry.status,
    }));
  };
}
