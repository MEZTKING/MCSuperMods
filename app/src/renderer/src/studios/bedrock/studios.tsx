/**
 * The Bedrock Studios (ADR 0160 D4, B1438), discovered by `studios/studio-registry.ts`: the
 * Bedrock file Studio for `msm:bedrock_file`, the Bedrock extras Studio for `msm:bedrock_extras`
 * and {@link BedrockOnly}, the **Bedrock only** section the block, item and mob Studios show in a
 * mod made for Bedrock or for both (nothing, and nothing loaded, in a Java mod), and
 * {@link BedrockOnlyOf}, the same for a recipe, a loot table or a function (B1446).
 *
 * This file is in the first paint, so it holds one lazy component for all three, which picks by
 * the element's kind (`chunk.tsx`). Its loader goes through `entry.ts`, a chunk with no imports,
 * so the list of files the window fetches with it stays in the lazy chunks, not in the first
 * paint.
 *
 * @packageDocumentation
 */

import { EDITION_SETTING, type Element, type Project } from '@msm/core';
import { lazy, Suspense } from 'react';
import type { StudioEntry, StudioProps } from '../types';

const Bedrock = lazy(() => import('./entry').then((m) => m.load()));

/** The chunk's component behind an empty fallback. */
const Later = (props: StudioProps) => (
  <Suspense fallback={null}>
    <Bedrock {...props} />
  </Suspense>
);

/** **Bedrock only** for a block, item or mob, in a mod made for Bedrock or for both. */
export function BedrockOnly(props: StudioProps) {
  const edition = props.project.settings?.[EDITION_SETTING];
  return edition === 'bedrock' || edition === 'both' ? <Later {...props} /> : null;
}

/**
 * **Bedrock only** for a recipe, a loot table or a function (B1446), drawn by `ElementForm` under
 * the Studio or the schema form. The chunk reads only the mod, the thing and the target's id.
 */
export function BedrockOnlyOf(props: { project: Project; element: Element; targetId: string }) {
  const studio = {
    project: props.project,
    element: props.element,
    target: { id: props.targetId },
  } as unknown as StudioProps;
  return <BedrockOnly {...studio} />;
}

/** The Bedrock Studios. */
export const studios: StudioEntry[] = [
  {
    id: 'msm.bedrock',
    matches: (element) => element.kind.startsWith('msm:bedrock_'),
    component: Later,
  },
];
