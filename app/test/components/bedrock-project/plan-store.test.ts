// @vitest-environment happy-dom
/**
 * The project plan's store (ADR 0160 D3, D7; B1432): nothing asked in a Java project; in a
 * Bedrock or Both project a plan at once on start (which loads the ground in main), throttled
 * while typing, at once after a save; the latest answer by element; off again when the project
 * goes back to Java. A made-up session, gatherer and channel, and a clock moved by hand.
 */
import type { Element, Project, ResourceLocation } from '@msm/core';
import { renderHook } from '@testing-library/react';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  type BedrockPlanSession,
  bedrockPlanStore,
  createBedrockPlanStore,
} from '../../../src/renderer/src/bedrock-project/plan-store';
import {
  planElement,
  planLines,
  planLinesAt,
  useBedrockPlan,
} from '../../../src/renderer/src/bedrock-project/use-bedrock-plan';
import type {
  BedrockExportPlatform,
  BedrockExportRequest,
  BedrockProjectPlan,
  BedrockProjectPlanAnswer,
} from '../../../src/shared/bedrock-export';
import { fakeClock } from './fake-clock';

function element(id: string): Element {
  return {
    formatVersion: 1,
    id: id as ResourceLocation,
    kind: 'msm:block',
    data: {},
    meta: {} as Element['meta'],
  };
}

function project(edition: string | undefined, ids: readonly string[] = ['ruby:a']): Project {
  return {
    formatVersion: 1,
    name: 'Ruby',
    namespaces: [{ name: 'ruby', elements: ids.map(element), assets: [] }],
    targets: ['mc-26.4'],
    plugins: [],
    settings: edition === undefined ? {} : { 'msm.edition': edition },
  };
}

/** A session whose snapshot the test moves. */
function fakeSession(first: Project | null) {
  const listeners = new Set<(snapshot: unknown) => void>();
  const session = {
    snapshot: { project: first, dirty: false as boolean },
    subscribe(listener: (snapshot: unknown) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    target: { id: 'mc-26.4' },
    availableTargets: [],
    registry: { get: () => undefined },
    kindPlugins: new Map<string, string>(),
    externalPlugins: [],
  } satisfies BedrockPlanSession;
  const publish = (next: Partial<typeof session.snapshot>) => {
    session.snapshot = { ...session.snapshot, ...next };
    for (const listener of [...listeners]) listener(session.snapshot);
  };
  return { session, publish, listeners };
}

/** A plan with every element of the request going, but those whose id ends in `!`. */
function planOf(request: BedrockExportRequest): BedrockProjectPlan {
  const elements = request.elements.map(({ element: ref }) => ({
    ...ref,
    bedrockId: ref.id,
    status: ref.id.endsWith('!') ? ('changes' as const) : ('goes' as const),
    lines: ref.id.endsWith('!')
      ? [
          { reason: 'no-component' as const, words: 'Bedrock has no ageing.', at: '/ageing' },
          { reason: 'identifier-changed' as const, words: 'Its name changes.', section: 'name' },
        ]
      : [],
  }));
  return {
    counts: {
      goes: elements.filter((e) => e.status === 'goes').length,
      changes: elements.filter((e) => e.status === 'changes').length,
      leftOut: 0,
      carried: 0,
    },
    elements,
    identifiers: [],
    others: [],
    bedrockVersion: '26.60',
    notes: [],
    ms: 1,
  };
}

function fakePlatform() {
  const refuse = () => Promise.reject(new Error('not in this test'));
  const projectPlan = vi.fn(
    async (request: BedrockExportRequest): Promise<BedrockProjectPlanAnswer> => ({
      ok: true,
      plan: planOf(request),
    }),
  );
  const platform: BedrockExportPlatform = {
    facts: refuse,
    plan: refuse,
    build: refuse,
    previewElement: refuse,
    openInMinecraft: refuse,
    showInFolder: refuse,
    projectPlan,
  };
  return { platform, projectPlan };
}

/** The gatherer: each element by id, no lowering. */
const gather = vi.fn(
  async (source: { project: Project }): Promise<BedrockExportRequest> => ({
    targetId: 'mc-26.4',
    projectName: source.project.name,
    description: '',
    elements: source.project.namespaces.flatMap((namespace) =>
      namespace.elements.map((item) => ({ element: { id: item.id, kind: item.kind } })),
    ),
    assets: [],
    output: 'mcaddon',
  }),
);

/** A store over a made-up session; `channel: 'none'` for a window without the channel. */
function setup(first: Project | null, channel: 'fake' | 'none' = 'fake') {
  const clock = fakeClock();
  const { platform, projectPlan } = fakePlatform();
  const fake = fakeSession(first);
  const store = createBedrockPlanStore({
    session: fake.session,
    platform: channel === 'none' ? undefined : platform,
    clock,
    gather,
  });
  return { clock, store, projectPlan, ...fake };
}

describe('the plan store', () => {
  it('asks nothing in a Java project, also after edits and saves', async () => {
    const { clock, store, projectPlan, publish } = setup(project(undefined));
    store.start();
    expect(store.getState()).toEqual({ kind: 'off' });
    publish({ project: project(undefined, ['ruby:a', 'ruby:b']), dirty: true });
    publish({ dirty: false });
    publish({ project: project('java') });
    await clock.advance(2000);
    expect(projectPlan).not.toHaveBeenCalled();
    expect(store.getState()).toEqual({ kind: 'off' });
  });

  it('asks nothing in a window without the channel', async () => {
    const { clock, store } = setup(project('bedrock'), 'none');
    store.start();
    await clock.advance(1000);
    expect(store.getState()).toEqual({ kind: 'off' });
  });

  it('plans at once on start in a Bedrock project and says each element', async () => {
    const { clock, store, projectPlan } = setup(project('bedrock', ['ruby:a', 'ruby:b!']));
    const seen: string[] = [];
    store.subscribe(() => seen.push(store.getState().kind));
    store.start();
    expect(store.getState().kind).toBe('counting');
    await clock.advance(0);
    expect(projectPlan).toHaveBeenCalledTimes(1);
    const state = store.getState();
    expect(state.kind).toBe('ready');
    if (state.kind !== 'ready') return;
    expect(state.plan.counts).toEqual({ goes: 1, changes: 1, leftOut: 0, carried: 0 });
    expect(state.ms).toBe(0);
    expect(seen).toEqual(['counting', 'ready']);
    const ref = { id: 'ruby:b!', kind: 'msm:block' };
    expect(planElement(state, ref)?.status).toBe('changes');
    expect(planLines(state, ref)).toHaveLength(2);
    expect(planLinesAt(state, ref, '/ageing').map((line) => line.words)).toEqual([
      'Bedrock has no ageing.',
    ]);
    expect(planLinesAt(state, ref, '')).toHaveLength(1);
    expect(planElement(state, { id: 'ruby:c', kind: 'msm:block' })).toBeUndefined();
  });

  it('plans a Both project too', async () => {
    const { clock, store, projectPlan } = setup(project('both'));
    store.start();
    await clock.advance(0);
    expect(projectPlan).toHaveBeenCalledTimes(1);
  });

  it('throttles edits to one plan every 250 ms with a trailing run, and plans at once after a save', async () => {
    const { clock, store, projectPlan, publish } = setup(project('bedrock'));
    store.start();
    await clock.advance(0);
    expect(projectPlan).toHaveBeenCalledTimes(1);
    // Typing: an edit every 30 ms for 600 ms.
    const times: number[] = [];
    projectPlan.mockImplementation(async (request) => {
      times.push(clock.now());
      return { ok: true as const, plan: planOf(request) };
    });
    for (let i = 1; i <= 20; i++) {
      publish({ project: project('bedrock', [`ruby:a${i}`]), dirty: true });
      await clock.advance(30);
    }
    await clock.advance(300);
    for (let i = 1; i < times.length; i++) {
      expect((times[i] as number) - (times[i - 1] as number)).toBeGreaterThanOrEqual(250);
    }
    const state = store.getState();
    expect(state.kind === 'ready' && state.plan.elements[0]?.id).toBe('ruby:a20');
    expect(state.kind === 'ready' && state.stale).toBe(false);
    // Within 1 s of the last edit (E4), and far less by the clock here.
    expect(state.kind === 'ready' && state.ms).toBeLessThanOrEqual(250);
    // A save right after an edit plans at once, not 250 ms after the plan before.
    await clock.advance(1000);
    const before = times.length;
    publish({ project: project('bedrock', ['ruby:z']) });
    await clock.advance(0);
    publish({ project: project('bedrock', ['ruby:y']) });
    publish({ dirty: false });
    await clock.advance(0);
    expect(times.length).toBe(before + 2);
    expect(times[times.length - 1]).toBe(times[times.length - 2]);
  });

  it('stops asking when the project goes back to Java, and starts again for Bedrock', async () => {
    const { clock, store, projectPlan, publish } = setup(project('bedrock'));
    store.start();
    await clock.advance(0);
    publish({ project: project(undefined, ['ruby:b']) });
    await clock.advance(1000);
    expect(projectPlan).toHaveBeenCalledTimes(1);
    expect(store.getState()).toEqual({ kind: 'off' });
    publish({ project: project('both', ['ruby:b']) });
    expect(store.getState().kind).toBe('counting');
    await clock.advance(0);
    expect(projectPlan).toHaveBeenCalledTimes(2);
  });

  it('drops an answer that comes after the project went back to Java', async () => {
    const { clock, store, projectPlan, publish } = setup(project('bedrock'));
    let answer: (() => void) | undefined;
    projectPlan.mockImplementationOnce(
      (request) =>
        new Promise((resolve) => {
          answer = () => resolve({ ok: true as const, plan: planOf(request) });
        }),
    );
    store.start();
    await clock.advance(0);
    publish({ project: project(undefined) });
    answer?.();
    await clock.advance(0);
    expect(store.getState()).toEqual({ kind: 'off' });
  });

  it("says main's refusal and a gatherer's failure in words", async () => {
    const { clock, store, projectPlan, publish } = setup(project('bedrock'));
    projectPlan.mockResolvedValueOnce({
      ok: false,
      code: 'no-facts',
      message: 'This version of Minecraft cannot export for Bedrock yet.',
    });
    store.start();
    await clock.advance(0);
    expect(store.getState()).toEqual({
      kind: 'failed',
      message: 'This version of Minecraft cannot export for Bedrock yet.',
    });
    gather.mockRejectedValueOnce(new Error('The facts could not be read.'));
    publish({ project: project('bedrock', ['ruby:q']) });
    await clock.advance(300);
    expect(store.getState()).toEqual({ kind: 'failed', message: 'The facts could not be read.' });
  });

  it('stops following the session when stopped', async () => {
    const { clock, store, projectPlan, publish, listeners } = setup(project('bedrock'));
    store.start();
    store.start();
    expect(listeners.size).toBe(1);
    await clock.advance(0);
    store.stop();
    expect(listeners.size).toBe(0);
    publish({ project: project('bedrock', ['ruby:x']) });
    await clock.advance(1000);
    expect(projectPlan).toHaveBeenCalledTimes(1);
  });
});

describe('useBedrockPlan', () => {
  it('is off without a session and in a Java project, and makes no request', () => {
    const { platform, projectPlan } = fakePlatform();
    const bridge = globalThis as { msm?: unknown };
    const before = bridge.msm;
    bridge.msm = { bedrockExport: platform };
    try {
      const none = renderHook(() => useBedrockPlan(null));
      expect(none.result.current).toEqual({ kind: 'off' });
      const java = fakeSession(project(undefined));
      const hook = renderHook(() => useBedrockPlan(java.session));
      expect(hook.result.current).toEqual({ kind: 'off' });
      expect(projectPlan).not.toHaveBeenCalled();
    } finally {
      bridge.msm = before;
    }
  });

  it("starts the session's one store on first use and follows it", async () => {
    const { platform, projectPlan } = fakePlatform();
    // The gatherer asks for the facts; no element here has a Bedrock lowering.
    platform.facts = async () => ({ ok: true, facts: {} as never });
    const bridge = globalThis as { msm?: unknown };
    const before = bridge.msm;
    bridge.msm = { bedrockExport: platform };
    try {
      const fake = fakeSession(project('bedrock', ['ruby:a!']));
      const hook = renderHook(() => useBedrockPlan(fake.session));
      expect(bedrockPlanStore(fake.session)).toBe(bedrockPlanStore(fake.session));
      await act(async () => {
        await vi.waitFor(() => expect(hook.result.current.kind).toBe('ready'));
      });
      expect(projectPlan).toHaveBeenCalledTimes(1);
      const state = hook.result.current;
      expect(state.kind === 'ready' && state.plan.counts.changes).toBe(1);
    } finally {
      bridge.msm = before;
    }
  });
});
