/**
 * Every problem code the model readers and the voxeliser raise, for the app's table of plain
 * words.
 */
import type { Problem } from '@msm/plugin-api';

export const MODEL_PROBLEM_CODES = Object.freeze([
  'buildings.model-too-large',
  'buildings.model-unknown-format',
  'buildings.model-corrupt',
  'buildings.model-unsupported-version',
  'buildings.model-draco',
  'buildings.model-meshopt',
  'buildings.model-skinned',
  'buildings.model-missing-file',
  'buildings.model-empty',
  'buildings.model-parts-left-out',
  'buildings.model-no-blocks',
  'buildings.model-no-colours',
] as const);

/** A problem code of this folder. */
export type ModelProblemCode = (typeof MODEL_PROBLEM_CODES)[number];

/** A refusal: the model cannot be used. */
export function refusal(code: ModelProblemCode, message: string): Problem {
  return { severity: 'error', code, message };
}

/** A note: the model is used, and this is what was left out or guessed. */
export function note(code: ModelProblemCode, message: string): Problem {
  return { severity: 'warning', code, message };
}
