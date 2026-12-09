/**
 * `propose_building_plan` (ADR 0145 D6 part 2, A12; brief B1124): the tool of a photo run.
 *
 * It is not in the catalogue. A run offers it only when it was started as a photo run
 * (`AiStartRequest.photoRun`, set when the user presses **Read my photos** in Copy a building)
 * and the host has the plan's schema and checker to hand, and then after the catalogue's tools
 * and the plugins', so the catalogue's bytes stay the cached prefix and an ordinary run's tools
 * are unchanged.
 *
 * `@msm/ai` may not depend on `@msm/buildings` (`tools/check-deps/layers.json`), so the schema
 * and the checker are handed in as a {@link BuildingPlanTool}: in the app, main gives
 * `buildingPlanProposalJsonSchema('lean')` and `checkBuildingPlanProposal` of
 * `@msm/buildings/plan`. The loop checks every input with that checker before the host sees it:
 * an unknown field, a number out of range and a material with both a colour and a block come back
 * to the model as `INVALID_INPUT` with the checker's own sentences.
 *
 * @packageDocumentation
 */
import type { BetaTool } from '../sdk-types';

/** The tool's name. */
export const BUILDING_PLAN_TOOL_NAME = 'propose_building_plan';

/** The tool's instructions for the model; how to read the photos travels with the request. */
export const BUILDING_PLAN_TOOL_DESCRIPTION =
  'Proposes a building plan read from the photos the user gave (Copy a building, From photos). Call it once, with one plan for the whole building, following the request that came with the photos. The plan is checked, then shown to the user as a card that opens the plan editor, where they fix it and add the building; nothing changes in the project. A refused plan comes back with the fields to fix: fix them and call again. Say in note what you could not see or guessed.';

/** One thing wrong with a proposed plan: where (`plan.masses[0].roof.pitch`) and what. */
export interface BuildingPlanToolIssue {
  path: string;
  message: string;
}

/** What the host hands a photo run: the tool's input schema and its checker. */
export interface BuildingPlanTool {
  /** The JSON Schema of `{ plan, note }` in its lean form (an object schema). */
  inputSchema: Record<string, unknown>;
  /** Checks an input; answers a clean copy of it, or every issue found. */
  check(
    input: unknown,
  ): { ok: true; value: unknown } | { ok: false; issues: readonly BuildingPlanToolIssue[] };
}

/** What the tool answers the model once the plan is on its card. */
export const BUILDING_PLAN_TOOL_ANSWER =
  'The plan is on a card for the user, who opens it in the plan editor, fixes it and adds the building. Tell them in a sentence or two what you read and what you guessed. Do not make the building with other tools.';

/** The tool as an API tool param: a fresh object on every call, the same bytes for one schema. */
export function buildingPlanToolParam(tool: BuildingPlanTool): BetaTool {
  return {
    name: BUILDING_PLAN_TOOL_NAME,
    description: BUILDING_PLAN_TOOL_DESCRIPTION,
    input_schema: structuredClone(tool.inputSchema) as BetaTool['input_schema'],
    eager_input_streaming: true,
  };
}

/** The outcome of {@link parseBuildingPlanToolInput}. */
export type ParsedBuildingPlanToolInput =
  | { ok: true; name: typeof BUILDING_PLAN_TOOL_NAME; input: unknown }
  | { ok: false; error: { INVALID_INPUT: readonly BuildingPlanToolIssue[] } };

/**
 * Checks the tool's input with the host's checker. `undefined` when `name` is another tool's or
 * the run does not offer the tool (the catalogue's `parseToolInput` then answers `UNKNOWN_TOOL`).
 */
export function parseBuildingPlanToolInput(
  name: string,
  input: unknown,
  tool: BuildingPlanTool | undefined,
): ParsedBuildingPlanToolInput | undefined {
  if (name !== BUILDING_PLAN_TOOL_NAME || tool === undefined) return undefined;
  const checked = tool.check(input);
  if (!checked.ok) return { ok: false, error: { INVALID_INPUT: checked.issues } };
  return { ok: true, name: BUILDING_PLAN_TOOL_NAME, input: checked.value };
}
