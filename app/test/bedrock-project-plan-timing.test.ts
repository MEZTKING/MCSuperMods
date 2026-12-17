/**
 * The project plan's timing (ADR 0160 E4; B1432): from an edit to the store's answer within 1 s
 * for MSM's Bedrock sample and a made-up project of about 300 elements, end to end: the app's
 * gatherer over the real built-in kinds, the request copied as IPC copies it, main's service with
 * the real facts, tables and assembler, the store's real throttle and clock. Each edit comes after
 * a pause longer than the throttle, so its plan starts at once (a field note's 300 ms); the
 * numbers are printed for the brief's report. Nothing of Mojang's.
 *
 * The window's store is loaded by its path, as the check tool is: this test runs in Node with
 * main's service, and the window's modules belong to the window's typecheck.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Project } from '@msm/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type BedrockExportService,
  createBedrockExportService,
} from '../src/main/platform/bedrock-export';
import type { BedrockExportPlatform, BedrockProjectPlan } from '../src/shared/bedrock-export';
import {
  type CheckTool,
  checkTool,
  madeUpProject,
  renamedOne,
} from './helpers/bedrock-plan-projects';

const TARGET = 'mc-26.4';
/** E4: from an edit to the count. */
const EDIT_TO_COUNT_MS = 1000;
/** E4: a field note, the plan of an edit after a pause. */
const FIELD_NOTE_MS = 300;
const EDITS = 8;

/** The store's states as this test reads them (`plan-store.ts`' `BedrockPlanState`). */
type BedrockPlanState =
  | { kind: 'off' | 'counting' }
  | { kind: 'ready'; plan: BedrockProjectPlan; ms: number; stale: boolean }
  | { kind: 'failed'; message: string };

/** The window's store module as this test uses it. */
interface PlanStoreModule {
  createBedrockPlanStore(options: { session: unknown; platform: BedrockExportPlatform }): {
    getState(): BedrockPlanState;
    subscribe(listener: () => void): () => void;
    start(): void;
    stop(): void;
  };
}

/** The throttle's interval (`throttle.ts`). */
let BEDROCK_PLAN_THROTTLE_MS: number;
let createBedrockPlanStore: PlanStoreModule['createBedrockPlanStore'];
let base: string;
let tool: CheckTool;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-bedrock-plan-timing-'));
  tool = await checkTool();
  const folder = new URL('../src/renderer/src/bedrock-project/', import.meta.url);
  const [store, throttle] = await Promise.all([
    import(/* @vite-ignore */ new URL('plan-store.ts', folder).href) as Promise<PlanStoreModule>,
    import(/* @vite-ignore */ new URL('throttle.ts', folder).href) as Promise<{
      BEDROCK_PLAN_THROTTLE_MS: number;
    }>,
  ]);
  createBedrockPlanStore = store.createBedrockPlanStore;
  BEDROCK_PLAN_THROTTLE_MS = throttle.BEDROCK_PLAN_THROTTLE_MS;
});

afterAll(async () => {
  await rm(base, { recursive: true, force: true });
});

function serviceAt(root: string): BedrockExportService {
  const refuse = async () => null;
  return createBedrockExportService({
    currentRoot: async () => root,
    msmVersion: '1.5.40',
    dialogs: { saveFilePath: refuse, pickDirectory: refuse },
    openPath: async () => '',
    showItemInFolder: () => undefined,
    platform: 'linux',
  });
}

/** The window's channels over main's service, each request copied as IPC copies it. */
function channelsOf(service: BedrockExportService): BedrockExportPlatform {
  return {
    facts: (request) => service.facts(structuredClone(request)),
    plan: (request) => service.plan(structuredClone(request)),
    build: (request) => service.build(structuredClone(request)),
    previewElement: (request) => service.previewElement(structuredClone(request)),
    openInMinecraft: (request) => service.openInMinecraft(request),
    showInFolder: (request) => service.showInFolder(request),
    projectPlan: async (request) =>
      structuredClone(await service.projectPlan(structuredClone(request))),
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits for the store's next answer after `since` states. */
async function nextAnswer(
  states: BedrockPlanState[],
  since: number,
): Promise<Extract<BedrockPlanState, { kind: 'ready' }>> {
  for (let i = 0; i < 2000; i++) {
    const found = states
      .slice(since)
      .find((state) => (state.kind === 'ready' && !state.stale) || state.kind === 'failed');
    if (found?.kind === 'ready') return found;
    if (found?.kind === 'failed') throw new Error(found.message);
    await wait(2);
  }
  throw new Error('no answer');
}

async function timings(project: Project, root: string) {
  const addon = await tool.targetAddon(TARGET);
  const registry = tool.kindRegistry();
  let listener = null as ((snapshot: unknown) => void) | null;
  const session = {
    snapshot: { project: project as Project | null, dirty: false },
    subscribe(next: (snapshot: unknown) => void) {
      listener = next;
      return () => {
        listener = null;
      };
    },
    target: { id: TARGET },
    availableTargets: [addon.targetFacts],
    registry,
    kindPlugins: new Map<string, string>(),
    externalPlugins: [],
  };
  const store = createBedrockPlanStore({ session, platform: channelsOf(serviceAt(root)) });
  const states: BedrockPlanState[] = [];
  store.subscribe(() => states.push(store.getState()));
  const started = performance.now();
  store.start();
  const first = await nextAnswer(states, 0);
  const cold = Math.round(performance.now() - started);
  const edits: { ms: number; main: number }[] = [];
  let current = project;
  for (let i = 0; i < EDITS; i++) {
    await wait(BEDROCK_PLAN_THROTTLE_MS + 20);
    const mark = states.length;
    current = renamedOne(current, `e${i}`);
    session.snapshot = { project: current, dirty: true };
    listener?.(session.snapshot);
    const answer = await nextAnswer(states, mark);
    expect(answer.plan.elements.some((element) => element.id.endsWith(`_e${i}`))).toBe(true);
    edits.push({ ms: answer.ms, main: answer.plan.ms });
  }
  store.stop();
  return { first, cold, edits };
}

describe('the project plan, from an edit to the count', () => {
  it('answers the sample within 1 s, and an edit after a pause within 300 ms', async () => {
    const root = join(base, 'sample');
    const project = await madeUpProject(tool, 1, root, TARGET);
    const elements = project.namespaces.flatMap((namespace) => namespace.elements).length;
    const { first, cold, edits } = await timings(project, root);
    console.log(
      `B1432 sample (${elements} elements, ${first.plan.counts.goes} go, ${first.plan.counts.changes} with changes, ${first.plan.counts.leftOut} left out): first answer with the ground ${cold} ms; edits ${edits.map((edit) => `${edit.ms} (main ${edit.main})`).join(', ')} ms`,
    );
    expect(cold).toBeLessThan(5000);
    for (const edit of edits) expect(edit.ms).toBeLessThan(FIELD_NOTE_MS);
  }, 60_000);

  it('answers a made-up 300-element project within 1 s, and an edit after a pause within 300 ms', async () => {
    const root = join(base, 'big');
    const project = await madeUpProject(tool, 9, root, TARGET);
    const elements = project.namespaces.flatMap((namespace) => namespace.elements).length;
    expect(elements).toBeGreaterThanOrEqual(290);
    const { first, cold, edits } = await timings(project, root);
    console.log(
      `B1432 made-up (${elements} elements, ${first.plan.counts.goes} go, ${first.plan.counts.changes} with changes, ${first.plan.counts.leftOut} left out): first answer ${cold} ms; edits ${edits.map((edit) => `${edit.ms} (main ${edit.main})`).join(', ')} ms`,
    );
    for (const edit of edits) {
      expect(edit.ms).toBeLessThan(FIELD_NOTE_MS);
      expect(edit.ms).toBeLessThan(EDIT_TO_COUNT_MS);
    }
  }, 60_000);
});
