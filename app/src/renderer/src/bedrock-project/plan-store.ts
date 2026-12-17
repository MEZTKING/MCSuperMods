/**
 * The project plan's store in the window (ADR 0160 D3, D7; B1432): in a Bedrock or Both project
 * it gathers every element's Bedrock lowering, as Export for Bedrock does (`gather.ts`), and asks
 * main for the whole project's plan (`bedrockExport:projectPlan`) at once on the first edit, then
 * at most once every 250 ms while typing with a trailing run, and at once after a save
 * (`throttle.ts`). The first run on start also loads the target's Bedrock ground in main, so the
 * count that follows does not wait for it. In a Java project, or a window without the channel,
 * it asks nothing and says `off`.
 *
 * One store a session, made and started on first use ({@link bedrockPlanStore}); the surfaces of
 * B1435 to B1438 read it through `use-bedrock-plan.ts`. Nothing here is in the first paint.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { editionHasBedrock, projectEdition } from '@msm/core/edition';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import type {
  BedrockExportPlatform,
  BedrockExportRequest,
  BedrockProjectPlan,
  BedrockProjectPlanElement,
} from '../../../shared/bedrock-export';
import { type BedrockGatherSource, gatherRequest } from '../components/bedrock-export/gather';
import {
  BEDROCK_PLAN_THROTTLE_MS,
  createThrottle,
  type Throttle,
  type ThrottleClock,
  WINDOW_CLOCK,
} from './throttle';

/** What the store reads of the window's project session (structurally). */
export interface BedrockPlanSession {
  readonly snapshot: { readonly project: Project | null; readonly dirty: boolean };
  subscribe(listener: (snapshot: unknown) => void): () => void;
  readonly target: { readonly id: string };
  readonly availableTargets: readonly TargetFacts[];
  readonly registry: { get(kind: string): ElementKind | undefined };
  readonly kindPlugins: ReadonlyMap<string, string>;
  readonly externalPlugins: readonly { readonly id: string }[];
}

/** What the store says. */
export type BedrockPlanState =
  /** A Java project, no project, or a window without the channel: nothing asked. */
  | { readonly kind: 'off' }
  /** The first plan of this project is on its way. */
  | { readonly kind: 'counting' }
  | {
      readonly kind: 'ready';
      readonly plan: BedrockProjectPlan;
      /** Each element of the plan by `kind|id`. */
      readonly byElement: ReadonlyMap<string, BedrockProjectPlanElement>;
      /** From the edit this plan answers to the answer, in milliseconds. */
      readonly ms: number;
      /** Whether a newer edit is waiting for its plan. */
      readonly stale: boolean;
    }
  | { readonly kind: 'failed'; readonly message: string };

/** The store; see the module comment. */
export interface BedrockPlanStore {
  getState(): BedrockPlanState;
  /** Calls `listener` after each change of state; returns the way to stop. */
  subscribe(listener: () => void): () => void;
  /** Follows the session (again); a second call does nothing. */
  start(): void;
  /** Stops following the session; nothing more is asked. */
  stop(): void;
}

/** Options of {@link createBedrockPlanStore}. */
export interface BedrockPlanStoreOptions {
  readonly session: BedrockPlanSession;
  /** The `bedrockExport` channels; the window's by default. */
  readonly platform?: BedrockExportPlatform | undefined;
  readonly clock?: ThrottleClock;
  readonly interval?: number;
  /** The gatherer; Export for Bedrock's by default. */
  readonly gather?: (
    source: BedrockGatherSource,
    platform: BedrockExportPlatform,
  ) => Promise<BedrockExportRequest>;
}

/** The key of an element in {@link BedrockPlanState}'s `byElement`. */
export function planKey(element: { readonly id: string; readonly kind: string }): string {
  return `${element.kind}|${element.id}`;
}

/** The state of nothing asked. */
export const PLAN_OFF: BedrockPlanState = Object.freeze({ kind: 'off' });

/** The window's `bedrockExport` channels, when the preload has them. */
function windowPlatform(): BedrockExportPlatform | undefined {
  return (globalThis as { msm?: { bedrockExport?: BedrockExportPlatform } }).msm?.bedrockExport;
}

/** The gatherer's view of the open mod over the session (as the On Bedrock tab reads it). */
export function planSource(project: Project, session: BedrockPlanSession): BedrockGatherSource {
  return {
    project,
    target:
      session.availableTargets.find((facts) => facts.id === session.target.id) ??
      (session.target as TargetFacts),
    kindOf: (kind) => session.registry.get(kind),
    isPluginKind: (kind) => {
      const plugin = session.kindPlugins.get(kind);
      return session.externalPlugins.some((state) => state.id === plugin);
    },
  };
}

/** Whether a project is made for Bedrock, alone or with Java. */
export function isBedrockProject(project: Project | null): project is Project {
  return project !== null && editionHasBedrock(projectEdition(project.settings));
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Makes a store over a session; see the module comment. */
export function createBedrockPlanStore(options: BedrockPlanStoreOptions): BedrockPlanStore {
  const { session } = options;
  const clock = options.clock ?? WINDOW_CLOCK;
  const gather = options.gather ?? gatherRequest;
  const platformOf = (): BedrockExportPlatform | undefined =>
    'platform' in options ? options.platform : windowPlatform();
  const listeners = new Set<() => void>();
  let state: BedrockPlanState = PLAN_OFF;
  let unsubscribe: (() => void) | null = null;
  let lastProject: Project | null | undefined;
  let lastDirty = false;
  /** When the oldest edit not yet answered came, or `null`. */
  let editAt: number | null = null;
  let generation = 0;

  const set = (next: BedrockPlanState): void => {
    if (next === state) return;
    state = next;
    for (const listener of [...listeners]) listener();
  };

  const run = async (): Promise<void> => {
    const platform = platformOf();
    const project = session.snapshot.project;
    if (platform?.projectPlan === undefined || !isBedrockProject(project)) return;
    const asked = generation;
    const since = editAt ?? clock.now();
    editAt = null;
    try {
      const request = await gather(planSource(project, session), platform);
      const answer = await platform.projectPlan(request);
      if (asked !== generation) return;
      if (!answer.ok) {
        set({ kind: 'failed', message: answer.message });
        return;
      }
      const byElement = new Map<string, BedrockProjectPlanElement>();
      for (const element of answer.plan.elements) byElement.set(planKey(element), element);
      set({
        kind: 'ready',
        plan: answer.plan,
        byElement,
        ms: Math.round(clock.now() - since),
        stale: editAt !== null,
      });
    } catch (error) {
      if (asked === generation) set({ kind: 'failed', message: messageOf(error) });
    }
  };

  const throttle: Throttle = createThrottle(
    run,
    options.interval ?? BEDROCK_PLAN_THROTTLE_MS,
    clock,
  );

  const follow = (): void => {
    const { project, dirty } = session.snapshot;
    const platform = platformOf();
    if (platform?.projectPlan === undefined || !isBedrockProject(project)) {
      throttle.cancel();
      if (state.kind !== 'off') generation += 1;
      editAt = null;
      lastProject = project;
      lastDirty = dirty;
      set(PLAN_OFF);
      return;
    }
    if (state.kind === 'off') set({ kind: 'counting' });
    const saved = lastDirty && !dirty;
    if (project !== lastProject) {
      editAt ??= clock.now();
      if (state.kind === 'ready' && !state.stale) set({ ...state, stale: true });
      throttle.poke();
    }
    if (saved) throttle.now();
    lastProject = project;
    lastDirty = dirty;
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (unsubscribe !== null) return;
      unsubscribe = session.subscribe(() => follow());
      follow();
    },
    stop() {
      unsubscribe?.();
      unsubscribe = null;
      throttle.cancel();
      generation += 1;
      lastProject = undefined;
      editAt = null;
    },
  };
}

const stores = new WeakMap<BedrockPlanSession, BedrockPlanStore>();

/**
 * The session's store, made and started on first use: the first call in a Bedrock or Both
 * project asks main at once (which loads the ground); in a Java project it asks nothing until the
 * project is made for Bedrock.
 */
export function bedrockPlanStore(session: BedrockPlanSession): BedrockPlanStore {
  let store = stores.get(session);
  if (store === undefined) {
    store = createBedrockPlanStore({ session });
    stores.set(session, store);
    store.start();
  }
  return store;
}
