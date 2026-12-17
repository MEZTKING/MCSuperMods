/**
 * The status bar's Bedrock count end to end (ADR 0160 D3, E4; B1437): MSM's Bedrock sample's
 * count says the numbers the export dialog's card says (its summary line from the dialog's own
 * `plan`), on every target with Bedrock facts; and from an edit to the count's new words within
 * 1 s, after a pause and while typing, through the window's store (its real throttle and clock),
 * the app's gatherer over the real kinds and main's real service. The numbers are printed for the
 * brief's report. Nothing of Mojang's.
 *
 * The window's modules are loaded by their paths, as `bedrock-project-plan-timing.test.ts` loads
 * them: this test runs in Node with main's service.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BedrockAddonPlan } from '@msm/exporters/bedrock-addon';
import { builtInTargets } from '@msm/targets';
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
  sampleRequest,
} from './helpers/bedrock-plan-projects';

const TARGETS = builtInTargets
  .map(({ target }) => target)
  .filter((target) => target.loadBedrockAddonFacts !== undefined);
const TARGET = 'mc-26.4';
/** E4: from an edit to the count. */
const EDIT_TO_COUNT_MS = 1000;

type BedrockPlanState =
  | { kind: 'off' | 'counting' }
  | { kind: 'ready'; plan: BedrockProjectPlan; ms: number; stale: boolean }
  | { kind: 'failed'; message: string };

interface Store {
  getState(): BedrockPlanState;
  subscribe(listener: () => void): () => void;
  start(): void;
  stop(): void;
}

let createBedrockPlanStore: (options: {
  session: unknown;
  platform: BedrockExportPlatform;
}) => Store;
let statusCountWords: (state: BedrockPlanState) => string | null;
let summaryLine: (plan: BedrockAddonPlan) => string;
let BEDROCK_PLAN_THROTTLE_MS: number;
let base: string;
let tool: CheckTool;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-bedrock-status-count-'));
  tool = await checkTool();
  const src = new URL('../src/renderer/src/', import.meta.url);
  const load = (path: string) => import(/* @vite-ignore */ new URL(path, src).href);
  const [store, count, model, throttle] = await Promise.all([
    load('bedrock-project/plan-store.ts'),
    load('bedrock-project/StatusCount.tsx'),
    load('components/bedrock-export/export-bedrock-model.ts'),
    load('bedrock-project/throttle.ts'),
  ]);
  createBedrockPlanStore = store.createBedrockPlanStore;
  statusCountWords = count.statusCountWords;
  summaryLine = model.summaryLine;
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

/** The numbers of a sentence, in order. */
const numbers = (words: string): number[] => [...words.matchAll(/\d+/g)].map(Number);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("the status bar's count", () => {
  it("says the export dialog's numbers for the sample on every target with Bedrock facts", async () => {
    expect(TARGETS.length).toBeGreaterThan(0);
    for (const target of TARGETS) {
      const { request, folder } = await sampleRequest(tool, target.id);
      const service = serviceAt(folder);
      const [card, editor] = await Promise.all([
        service.plan(request),
        service.projectPlan(request),
      ]);
      if (!card.ok || !editor.ok) throw new Error('no plan');
      const words = statusCountWords({ kind: 'ready', plan: editor.plan, ms: 0, stale: false });
      expect(words, target.id).toMatch(
        /^Bedrock: (1 thing goes|\d+ things go), \d+ with changes, \d+ left out$/,
      );
      expect(numbers(words ?? ''), target.id).toEqual(numbers(summaryLine(card.plan)));
    }
  });

  it('follows an edit within 1 s, after a pause and while typing', async () => {
    const root = join(base, 'big');
    const project = await madeUpProject(tool, 9, root, TARGET);
    const addon = await tool.targetAddon(TARGET);
    let listener = null as ((snapshot: unknown) => void) | null;
    const session = {
      snapshot: { project, dirty: false },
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
    const store = createBedrockPlanStore({ session, platform: channelsOf(serviceAt(root)) });
    /** Each change of the count's words, with when it came. */
    const shown: { words: string | null; at: number }[] = [];
    store.subscribe(() => {
      const words = statusCountWords(store.getState());
      if (words !== shown.at(-1)?.words) shown.push({ words, at: performance.now() });
    });
    const answered = async (suffix: string, since: number): Promise<number> => {
      for (let i = 0; i < 2000; i++) {
        const state = store.getState();
        if (state.kind === 'failed') throw new Error(state.message);
        if (
          state.kind === 'ready' &&
          !state.stale &&
          state.plan.elements.some((element) => element.id.endsWith(suffix))
        ) {
          const last = shown.at(-1);
          return Math.round(Math.max(last?.at ?? 0, performance.now()) - since);
        }
        await wait(2);
      }
      throw new Error('no answer');
    };
    store.start();
    expect(statusCountWords(store.getState())).toBe('Bedrock: counting…');
    await answered('', 0);
    let current = project;
    const edit = (suffix: string) => {
      current = renamedOne(current, suffix);
      session.snapshot = { project: current, dirty: true };
      listener?.(session.snapshot);
    };
    const paused: number[] = [];
    for (let i = 0; i < 4; i++) {
      await wait(BEDROCK_PLAN_THROTTLE_MS + 20);
      const at = performance.now();
      edit(`p${i}`);
      paused.push(await answered(`_p${i}`, at));
    }
    // Typing: an edit every 40 ms for about half a second; the last edit's count within 1 s.
    await wait(BEDROCK_PLAN_THROTTLE_MS + 20);
    let last = 0;
    for (let i = 0; i < 12; i++) {
      last = performance.now();
      edit(`t${i}`);
      await wait(40);
    }
    const typing = await answered('_t11', last);
    store.stop();
    console.log(
      `B1437 status bar (${project.namespaces.flatMap((namespace) => namespace.elements).length} elements): after a pause ${paused.join(', ')} ms; after typing ${typing} ms`,
    );
    for (const ms of [...paused, typing]) expect(ms).toBeLessThan(EDIT_TO_COUNT_MS);
  }, 60_000);
});
