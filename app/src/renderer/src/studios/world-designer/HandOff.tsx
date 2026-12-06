/**
 * **Hand off** (ADR 0139 D9): turns a design into ordinary worldgen elements the other Studios
 * edit. A stub until B925 fills it; the screen already places it under the controls (B926).
 */

import type { Element, Json, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import type { ChangeOptions } from '../../forms';

/** What Hand off receives from the screen. */
export interface HandOffProps {
  readonly project: Project;
  readonly element: Element;
  readonly target: Target;
  onChange(pointer: string, value: Json | undefined, options?: ChangeOptions): void;
}

/** Shows nothing until B925. */
export function HandOff(_props: HandOffProps): null {
  return null;
}
