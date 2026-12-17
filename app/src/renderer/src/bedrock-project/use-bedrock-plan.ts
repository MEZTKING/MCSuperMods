/**
 * The project plan for React (ADR 0160 D3; B1432): {@link useBedrockPlan} reads the session's
 * store (`plan-store.ts`), made and started on first use, and the helpers read one element's
 * part of a plan, for the status bar, the element list's badge, the field notes and Things to fix
 * (B1435 to B1438). In a Java project the state is `off` and nothing is asked of main.
 *
 * @packageDocumentation
 */

import { useSyncExternalStore } from 'react';
import type { BedrockProjectLine, BedrockProjectPlanElement } from '../../../shared/bedrock-export';
import {
  type BedrockPlanSession,
  type BedrockPlanState,
  bedrockPlanStore,
  PLAN_OFF,
  planKey,
} from './plan-store';

const noSubscribe = (): (() => void) => () => undefined;
const off = (): BedrockPlanState => PLAN_OFF;

/**
 * The session's project plan, following each edit: `off` in a Java project or without a session,
 * `counting` until the first answer, then `ready` (or `failed` with main's sentence).
 */
export function useBedrockPlan(session: BedrockPlanSession | null | undefined): BedrockPlanState {
  const store = session === null || session === undefined ? null : bedrockPlanStore(session);
  return useSyncExternalStore(
    store === null ? noSubscribe : store.subscribe,
    store === null ? off : store.getState,
  );
}

/** One element's part of a ready plan, or `undefined` (not ready, or not in the plan). */
export function planElement(
  state: BedrockPlanState,
  element: { readonly id: string; readonly kind: string },
): BedrockProjectPlanElement | undefined {
  return state.kind === 'ready' ? state.byElement.get(planKey(element)) : undefined;
}

/** One element's lines of what Bedrock leaves out or changes; none when the plan is not ready. */
export function planLines(
  state: BedrockPlanState,
  element: { readonly id: string; readonly kind: string },
): readonly BedrockProjectLine[] {
  return planElement(state, element)?.lines ?? [];
}

/** One element's lines at a place in its data (an RFC 6901 pointer) or under it. */
export function planLinesAt(
  state: BedrockPlanState,
  element: { readonly id: string; readonly kind: string },
  at: string,
): readonly BedrockProjectLine[] {
  return planLines(state, element).filter(
    (line) => line.at !== undefined && (line.at === at || line.at.startsWith(`${at}/`)),
  );
}
