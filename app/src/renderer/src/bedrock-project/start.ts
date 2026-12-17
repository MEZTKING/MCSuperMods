/**
 * The project plan's start in the window (ADR 0160 D3, D7; B1437): when a Bedrock or Both project
 * opens, {@link useProjectBedrockPlan} loads the Bedrock surfaces' chunk (`StatusCount.tsx`, with
 * the plan's store) and starts the store, so main loads the Bedrock ground at once and the first
 * count does not wait for it. In a Java project nothing is loaded and nothing is asked: the state
 * is `off`. Once started, the store follows the session by itself (off again when the mod goes
 * back to Java).
 *
 * This file is in the first paint and imports only types beside React and the setting's name;
 * the window gives the chunk's loader (`App.tsx`), a test its own.
 *
 * @packageDocumentation
 */

import { EDITION_SETTING, type Project } from '@msm/core';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { BedrockPlanSession, BedrockPlanState, BedrockPlanStore } from './plan-store';
import type * as Surfaces from './StatusCount';

/** The Bedrock surfaces' chunk. */
export type BedrockSurfaces = Pick<
  typeof Surfaces,
  'bedrockPlanStore' | 'StatusCount' | 'javaOnlyBadges' | 'bedrockDoor'
>;

const OFF: BedrockPlanState = Object.freeze({ kind: 'off' });
const off = (): BedrockPlanState => OFF;
const noSubscribe = (): (() => void) => () => undefined;

/** Whether a project is made for Bedrock, alone or with Java (the setting read in place). */
export function madeForBedrock(project: Project | null | undefined): boolean {
  const edition = project?.settings?.[EDITION_SETTING];
  return edition === 'bedrock' || edition === 'both';
}

/**
 * Where the window's Play and Reload go in a mod made for Bedrock alone (ADR 0163 D7): Test in
 * Bedrock's door fills `run` while shown on Windows (Test in Bedrock and its Reload), else `why`
 * with the reason in words; both empty while no door is shown.
 */
export interface BedrockRuns {
  run?: ((how: 'test' | 'reload') => void) | undefined;
  why?: string | undefined;
}

/** Whether a project is made for Bedrock alone (Play and Reload then go to Test in Bedrock). */
export function madeForBedrockOnly(project: Project | null | undefined): boolean {
  return project?.settings?.[EDITION_SETTING] === 'bedrock';
}

/**
 * Sends the window's Play (`test`) or Reload (`reload`) of a mod made for Bedrock alone to Test in
 * Bedrock's door; `undefined` once sent, else why it cannot go, in words.
 */
export function playInBedrock(runs: BedrockRuns, how: 'test' | 'reload'): string | undefined {
  if (runs.run === undefined) {
    return runs.why ?? 'Your mod is made for Bedrock, and Test in Bedrock is not available here.';
  }
  runs.run(how);
  return undefined;
}

/**
 * The session's project plan and the surfaces' chunk: `off` and none until a Bedrock or Both
 * project is open, then the store's state (`counting`, `ready` or `failed`) and the chunk.
 * `load` must keep one identity (a module's constant).
 */
export function useProjectBedrockPlan(
  session: BedrockPlanSession | null,
  project: Project | null,
  load: () => Promise<BedrockSurfaces>,
): { state: BedrockPlanState; surfaces: BedrockSurfaces | null } {
  const bedrock = madeForBedrock(project);
  const [loaded, setLoaded] = useState<{
    surfaces: BedrockSurfaces;
    store: BedrockPlanStore;
  } | null>(null);
  useEffect(() => {
    if (!bedrock || session === null || loaded !== null) return;
    let live = true;
    load().then(
      (surfaces) => {
        if (live) setLoaded({ surfaces, store: surfaces.bedrockPlanStore(session) });
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [bedrock, session, loaded, load]);
  const store = loaded?.store;
  const state = useSyncExternalStore(store?.subscribe ?? noSubscribe, store?.getState ?? off);
  return { state, surfaces: loaded?.surfaces ?? null };
}
