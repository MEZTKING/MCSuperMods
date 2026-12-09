/**
 * A photo run (ADR 0145 D6 part 2, A12; brief B1124). Lazy: nothing of the first paint imports
 * this file; **Read my photos** (Copy a building, From photos) loads it.
 *
 * {@link startPhotoRun} sends the photos with `buildingPlanRequest()` as a context block the
 * transcript names in plain words, as a run that is offered `propose_building_plan`. When the
 * helper calls the tool, {@link showBuildingPlan} keeps the plan by project, mounts the card
 * above the AI helper's tray and answers the helper with `BUILDING_PLAN_TOOL_ANSWER`.
 *
 * @packageDocumentation
 */

import { BUILDING_PLAN_TOOL_ANSWER, buildingPlanRequest } from '@msm/ai';
import { AiBuildingPlanCard } from './AiBuildingPlanCard';
import { rememberContextLabel } from './AiTranscript';
import { type AiController, useAiPanelStore } from './ai-controller';
import type { AiPicture } from './ai-pictures';
import {
  BUILDING_PLAN_CARD_WORDS,
  isRecord,
  type ProposedBuildingPlan,
  useBuildingPlanStore,
} from './building-plan-card';

/**
 * Keeps the helper's plan for the project and shows the card.
 *
 * @param input - The tool's input, `{ plan, note }`, already checked by main's loop.
 * @returns What the helper reads as the tool's result.
 */
export function showBuildingPlan(root: string, input: unknown): unknown {
  const value = isRecord(input) ? input : {};
  const proposal: ProposedBuildingPlan = {
    plan: value.plan,
    note: typeof value.note === 'string' ? value.note : '',
  };
  useBuildingPlanStore.setState((state) => ({ plans: { ...state.plans, [root]: proposal } }));
  useAiPanelStore.setState({ planCard: AiBuildingPlanCard });
  return { proposed: true, message: BUILDING_PLAN_TOOL_ANSWER };
}

/**
 * Starts a photo run: the photos, the request as a context block and the user's own words, in
 * a run that is offered `propose_building_plan`. The plan lands in `useBuildingPlanStore`
 * and on the card.
 *
 * @param pictures - One to four photos, re-encoded as the AI panel's pictures are (ADR 0048).
 * @param userWords - What the user typed beside them ("about 12 metres wide"), or nothing.
 * @returns The run id, or `null` when no run was started (no project, or a run in progress).
 */
export function startPhotoRun(
  controller: AiController,
  pictures: readonly AiPicture[],
  userWords = '',
): Promise<string | null> {
  const root = controller.root;
  if (root === null || pictures.length === 0) return Promise.resolve(null);
  const request = buildingPlanRequest();
  rememberContextLabel(request, BUILDING_PLAN_CARD_WORDS.sent);
  const words = userWords.trim();
  return controller.send(words === '' ? BUILDING_PLAN_CARD_WORDS.ask : words, [request], pictures, {
    photoRun: (input) => showBuildingPlan(root, input),
  });
}
