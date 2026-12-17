/**
 * A field note's time (ADR 0160 E4; B1436): from an edit to the edited thing's notes, within
 * 300 ms on a made-up project of about 300 elements, end to end as B1432's timing test runs the
 * plan (the app's gatherer over the real built-in kinds, the request copied as IPC copies it,
 * main's service with the real facts, tables and assembler, the store's real throttle and clock),
 * then the notes worked out from the answer (`notes.ts`). Each edit comes after a pause longer
 * than the throttle. The numbers are printed for the brief's report. Nothing of Mojang's.
 *
 * The window's modules are loaded by their paths, as B1432's test loads them.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Element, Project } from '@msm/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createBedrockExportService } from '../src/main/platform/bedrock-export';
import type {
  BedrockExportPlatform,
  BedrockProjectPlan,
  BedrockProjectPlanElement,
} from '../src/shared/bedrock-export';
import { checkTool, madeUpProject, renamedOne } from './helpers/bedrock-plan-projects';

const TARGET = 'mc-26.4';
/** E4: a field note within 300 ms of an edit. */
const FIELD_NOTE_MS = 300;
const EDITS = 8;

type PlanState =
  | { kind: 'off' | 'counting' }
  | {
      kind: 'ready';
      plan: BedrockProjectPlan;
      byElement: ReadonlyMap<string, BedrockProjectPlanElement>;
      ms: number;
      stale: boolean;
    }
  | { kind: 'failed'; message: string };

interface Modules {
  createBedrockPlanStore(options: { session: unknown; platform: BedrockExportPlatform }): {
    getState(): PlanState;
    subscribe(listener: () => void): () => void;
    start(): void;
    stop(): void;
  };
  BEDROCK_PLAN_THROTTLE_MS: number;
  elementNotes(
    element: Pick<Element, 'id' | 'kind' | 'data'>,
    planned: BedrockProjectPlanElement | undefined,
  ): { fields: ReadonlyMap<string, unknown>; name: readonly unknown[] } | null;
}

let modules: Modules;
let base: string;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-bedrock-field-note-'));
  const folder = new URL('../src/renderer/src/bedrock-project/', import.meta.url);
  const load = (file: string) => import(/* @vite-ignore */ new URL(file, folder).href);
  const [store, throttle, notes] = await Promise.all([
    load('plan-store.ts'),
    load('throttle.ts'),
    load('notes.ts'),
  ]);
  modules = {
    createBedrockPlanStore: store.createBedrockPlanStore,
    BEDROCK_PLAN_THROTTLE_MS: throttle.BEDROCK_PLAN_THROTTLE_MS,
    elementNotes: notes.elementNotes,
  };
});

afterAll(async () => {
  await rm(base, { recursive: true, force: true });
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The first block of the first namespace: the element `renamedOne` renames. */
function editedOf(project: Project): Element {
  const found = project.namespaces[0]?.elements.find((element) => element.kind === 'msm:block');
  if (found === undefined) throw new Error('no block');
  return found;
}

describe('a field note, from an edit', () => {
  it('is said within 300 ms on a made-up 300-element project', async () => {
    const tool = await checkTool();
    const root = join(base, 'big');
    const project = await madeUpProject(tool, 9, root, TARGET);
    const count = project.namespaces.flatMap((namespace) => namespace.elements).length;
    expect(count).toBeGreaterThanOrEqual(290);
    const addon = await tool.targetAddon(TARGET);
    const service = createBedrockExportService({
      currentRoot: async () => root,
      msmVersion: '1.5.40',
      dialogs: { saveFilePath: async () => null, pickDirectory: async () => null },
      openPath: async () => '',
      showItemInFolder: () => undefined,
      platform: 'linux',
    });
    const refuse = () => Promise.reject(new Error('not in this test'));
    const platform: BedrockExportPlatform = {
      facts: (request) => service.facts(structuredClone(request)),
      plan: refuse,
      build: refuse,
      previewElement: refuse,
      openInMinecraft: refuse,
      showInFolder: refuse,
      projectPlan: async (request) =>
        structuredClone(await service.projectPlan(structuredClone(request))),
    };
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
      registry: tool.kindRegistry(),
      kindPlugins: new Map<string, string>(),
      externalPlugins: [],
    };
    const store = modules.createBedrockPlanStore({ session, platform });
    let resolveNext: (() => void) | null = null;
    store.subscribe(() => resolveNext?.());
    const answered = async (): Promise<Extract<PlanState, { kind: 'ready' }>> => {
      for (;;) {
        const state = store.getState();
        if (state.kind === 'ready' && !state.stale) return state;
        if (state.kind === 'failed') throw new Error(state.message);
        await new Promise<void>((resolve) => {
          resolveNext = resolve;
        });
      }
    };
    store.start();
    const first = await answered();
    let withFields = 0;
    for (const namespace of project.namespaces) {
      for (const element of namespace.elements) {
        const notes = modules.elementNotes(
          element,
          first.byElement.get(`${element.kind}|${element.id}`),
        );
        if (notes !== null && notes.fields.size > 0) withFields += 1;
      }
    }
    const times: number[] = [];
    let current = project;
    for (let i = 0; i < EDITS; i++) {
      await wait(modules.BEDROCK_PLAN_THROTTLE_MS + 20);
      current = renamedOne(current, `e${i}`);
      const edited = editedOf(current);
      const start = performance.now();
      session.snapshot = { project: current, dirty: true };
      listener?.(session.snapshot);
      let notes = null as ReturnType<Modules['elementNotes']>;
      while (notes === null) {
        const state = await answered();
        notes = modules.elementNotes(edited, state.byElement.get(`${edited.kind}|${edited.id}`));
      }
      times.push(Math.round(performance.now() - start));
    }
    store.stop();
    console.log(
      `B1436 field notes (${count} elements, ${withFields} with notes at a field): edit to the edited thing's notes ${times.join(', ')} ms`,
    );
    expect(withFields).toBeGreaterThan(0);
    for (const ms of times) expect(ms).toBeLessThan(FIELD_NOTE_MS);
  }, 60_000);
});
