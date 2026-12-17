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
