/**
 * The Bedrock Studios' chunk (ADR 0160 D4, B1438), loaded on first use by `studios.tsx` through
 * `entry.ts`: one component that is the Bedrock file Studio, the Bedrock extras Studio or the
 * block, item and mob Studios' **Bedrock only** section, by the element's kind. Nothing here is
 * in the first paint.
 *
 * @packageDocumentation
 */

import type { StudioProps } from '../types';
import { BedrockExtrasStudio } from './BedrockExtrasStudio';
import { BedrockFileStudio } from './BedrockFileStudio';
import { BedrockOnlySection } from './BedrockOnlySection';
import { EXTRAS_KIND, FILE_KIND } from './extras-model';

/** The Studio or section for the element. */
export function BedrockStudio(props: StudioProps) {
  if (props.element.kind === FILE_KIND) return <BedrockFileStudio {...props} />;
  if (props.element.kind === EXTRAS_KIND) return <BedrockExtrasStudio {...props} />;
  return (
    <BedrockOnlySection
      project={props.project}
      element={props.element}
      targetId={props.target.id}
    />
  );
}
