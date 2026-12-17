// @vitest-environment happy-dom
/**
 * The Bedrock project's surfaces (ADR 0160 D3, D5; B1437), each in each edition: the status bar's
 * count ("Bedrock: 41 things go, 3 with changes, 2 left out", "Bedrock: counting…") opening What
 * Bedrock gets; the element list's **Java only** badge with its reason; **On Bedrock** first in a
 * Bedrock project and second in a Both or Java one; Try it's line; the store started when a
 * Bedrock or Both project opens and never in a Java one. A Java project shows nothing new. Made-up
 * sessions, plans and mods only.
 */
import type { Element, Project, ResourceLocation } from '@msm/core';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  BedrockPlanSession,
  BedrockPlanState,
  BedrockPlanStore,
} from '../../../src/renderer/src/bedrock-project/plan-store';
import {
  bedrockDoor,
  javaOnlyBadges,
  StatusCount,
  statusCountWords,
} from '../../../src/renderer/src/bedrock-project/StatusCount';
import {
  type BedrockSurfaces,
  madeForBedrock,
  useProjectBedrockPlan,
} from '../../../src/renderer/src/bedrock-project/start';
import OnBedrockTabs, {
  tabOrder,
} from '../../../src/renderer/src/components/bedrock-export/OnBedrockTab';
import { ElementSidebar } from '../../../src/renderer/src/components/ElementSidebar';
import { StatusBar } from '../../../src/renderer/src/components/StatusBar';
import type { ResourceFolders } from '../../../src/renderer/src/preview/model-chain';
import type { SessionSnapshot } from '../../../src/renderer/src/session/project-session';
import TryItView, { BEDROCK_LINE } from '../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import type { BedrockExportPlatform, BedrockProjectPlan } from '../../../src/shared/bedrock-export';
import { fakeSession as fakeTryItSession } from '../tryit/tryit-fixture';

afterEach(() => {
  cleanup();
  delete (globalThis as { msm?: unknown }).msm;
});

const EDITIONS = ['java', 'bedrock', 'both'] as const;

function element(id: string, kind = 'msm:block'): Element {
  return {
    formatVersion: 1,
    id: id as ResourceLocation,
    kind,
    data: {},
    meta: {} as Element['meta'],
  };
}

function mod(edition: string | undefined, ids: readonly string[] = ['ruby:gem']): Project {
  return {
    formatVersion: 1,
    name: 'Ruby',
    namespaces: [{ name: 'ruby', elements: ids.map((id) => element(id)), assets: [] }],
    targets: ['mc-26.4'],
    plugins: [],
    settings: edition === undefined || edition === 'java' ? {} : { 'msm.edition': edition },
  };
}

function plan(counts: Partial<BedrockProjectPlan['counts']> = {}): BedrockProjectPlan {
  return {
    counts: { goes: 41, changes: 3, leftOut: 2, carried: 5, ...counts },
    elements: [
      { id: 'ruby:gem', kind: 'msm:block', bedrockId: 'ruby:gem', status: 'goes', lines: [] },
      {
        id: 'ruby:wand',
        kind: 'msm:block',
        bedrockId: 'ruby:wand',
        status: 'left-out',
        lines: [
          { part: 'its ageing', reason: 'no-component', words: 'Bedrock has no ageing.' },
          { reason: 'no-bedrock-kind', words: 'Bedrock has no block of this type.' },
        ],
      },
      {
        id: 'ruby:wand',
        kind: 'msm:item',
        bedrockId: 'ruby:wand',
        status: 'left-out',
        lines: [],
      },
    ],
    identifiers: [],
    others: [],
    bedrockVersion: '1.90.0',
    notes: [],
    ms: 3,
  } as unknown as BedrockProjectPlan;
}

function ready(counts: Partial<BedrockProjectPlan['counts']> = {}): BedrockPlanState {
  return { kind: 'ready', plan: plan(counts), byElement: new Map(), ms: 12, stale: false };
}

function snapshot(project: Project | null): SessionSnapshot {
  return {
    project,
    root: project === null ? null : '/mods/ruby',
    dirty: false,
    problems: [],
  } as unknown as SessionSnapshot;
}

describe('the status bar', () => {
  it('says the count in words in each state', () => {
    expect(statusCountWords({ kind: 'off' })).toBeNull();
    expect(statusCountWords({ kind: 'counting' })).toBe('Bedrock: counting…');
    expect(statusCountWords({ kind: 'failed', message: 'No.' })).toBe('Bedrock: could not count');
    expect(statusCountWords(ready())).toBe('Bedrock: 41 things go, 3 with changes, 2 left out');
    expect(statusCountWords(ready({ goes: 1, changes: 0, leftOut: 0 }))).toBe(
      'Bedrock: 1 thing goes, 0 with changes, 0 left out',
    );
  });

  it('shows nothing new in a Java project', () => {
    render(<StatusBar snapshot={snapshot(mod('java'))} bedrock={null} />);
    expect(screen.queryByTestId('status-bedrock')).toBeNull();
    expect(screen.getByTestId('status-nothing-to-fix')).toBeTruthy();
  });

  it.each(['bedrock', 'both'] as const)(
    'shows the count in a %s project and opens What Bedrock gets',
    (edition) => {
      const onOpen = vi.fn();
      const { rerender } = render(
        <StatusBar
          snapshot={snapshot(mod(edition))}
          bedrock={<StatusCount state={{ kind: 'counting' }} onOpen={onOpen} />}
        />,
      );
      expect(screen.getByTestId('status-bedrock').textContent).toBe('Bedrock: counting…');
      rerender(
        <StatusBar
          snapshot={snapshot(mod(edition))}
          bedrock={<StatusCount state={ready()} onOpen={onOpen} />}
        />,
      );
      const count = screen.getByTestId('status-bedrock');
      expect(count.textContent).toBe('Bedrock: 41 things go, 3 with changes, 2 left out');
      expect(count.getAttribute('title')).toBe('See what Bedrock gets');
      fireEvent.click(count);
      expect(onOpen).toHaveBeenCalledTimes(1);
    },
  );

  it("says main's sentence when the count failed", () => {
    render(
      <StatusBar
        snapshot={snapshot(mod('bedrock'))}
        bedrock={
          <StatusCount state={{ kind: 'failed', message: 'The facts could not be read.' }} />
        }
      />,
    );
    const count = screen.getByTestId('status-bedrock');
    expect(count.tagName).toBe('SPAN');
    expect(count.getAttribute('title')).toBe('The facts could not be read.');
  });
});

describe("the element list's badge", () => {
  it('gives each element Bedrock leaves out whole its reason, by kind and id', () => {
    const badges = javaOnlyBadges(ready());
    expect([...badges]).toEqual([
      ['msm:block|ruby:wand', 'Bedrock has no block of this type.'],
      ['msm:item|ruby:wand', 'Bedrock leaves this out.'],
    ]);
    expect(javaOnlyBadges({ kind: 'off' }).size).toBe(0);
    expect(javaOnlyBadges({ kind: 'counting' }).size).toBe(0);
  });

  it('marks a Java-only row in a Bedrock project with its reason in the tooltip', () => {
    render(
      <ElementSidebar
        project={mod('bedrock', ['ruby:gem', 'ruby:wand'])}
        selectedId={null}
        onSelect={() => undefined}
        onRemove={() => undefined}
        javaOnly={javaOnlyBadges(ready())}
      />,
    );
    const badge = screen.getByTestId('element-java-only-ruby:wand');
    expect(badge.textContent).toBe('Java only');
    expect(badge.getAttribute('title')).toBe('Java only: Bedrock has no block of this type.');
    expect(screen.queryByTestId('element-java-only-ruby:gem')).toBeNull();
  });

  it('marks nothing in a Java project', () => {
    render(
      <ElementSidebar
        project={mod('java', ['ruby:gem', 'ruby:wand'])}
        selectedId={null}
        onSelect={() => undefined}
        onRemove={() => undefined}
      />,
    );
    expect(screen.getByTestId('element-row-ruby:wand')).toBeTruthy();
    expect(screen.queryByText('Java only')).toBeNull();
  });
});

describe("the plan's start", () => {
  function fakeStore(state: BedrockPlanState): BedrockPlanStore {
    return {
      getState: () => state,
      subscribe: () => () => undefined,
      start: () => undefined,
      stop: () => undefined,
    };
  }
  const session = {} as BedrockPlanSession;
  /** The chunk with a made-up store. */
  const chunk = (bedrockPlanStore: BedrockSurfaces['bedrockPlanStore']): BedrockSurfaces => ({
    bedrockPlanStore,
    StatusCount,
    javaOnlyBadges,
    bedrockDoor,
  });

  it('reads the edition in place', () => {
    expect(EDITIONS.map((edition) => madeForBedrock(mod(edition)))).toEqual([false, true, true]);
    expect(madeForBedrock(null)).toBe(false);
    expect(madeForBedrock({ name: 'No settings' } as unknown as Project)).toBe(false);
  });

  it('loads nothing and stays off in a Java project', async () => {
    const load = vi.fn(async () => chunk(() => fakeStore(ready())));
    const { result } = renderHook(() => useProjectBedrockPlan(session, mod('java'), load));
    await act(async () => undefined);
    expect(result.current.state.kind).toBe('off');
    expect(load).not.toHaveBeenCalled();
  });

  it.each(['bedrock', 'both'] as const)(
    'starts the store when a %s project opens',
    async (edition) => {
      const started = vi.fn(() => fakeStore(ready()));
      const load = vi.fn(async () => chunk(started));
      const { result, rerender } = renderHook(
        ({ project }: { project: Project | null }) => useProjectBedrockPlan(session, project, load),
        { initialProps: { project: null as Project | null } },
      );
      await act(async () => undefined);
      expect(result.current.state.kind).toBe('off');
      expect(load).not.toHaveBeenCalled();
      rerender({ project: mod(edition) });
      await waitFor(() => expect(result.current.state.kind).toBe('ready'));
      expect(result.current.surfaces?.StatusCount).toBe(StatusCount);
      rerender({ project: mod(edition, ['ruby:gem', 'ruby:wand']) });
      await act(async () => undefined);
      expect(started).toHaveBeenCalledWith(session);
      expect(load).toHaveBeenCalledTimes(1);
    },
  );

  it('asks nothing without a session (a window without the channel)', async () => {
    const load = vi.fn(async () => chunk(() => fakeStore(ready())));
    const { result } = renderHook(() => useProjectBedrockPlan(null, mod('bedrock'), load));
    await act(async () => undefined);
    expect(result.current.state.kind).toBe('off');
    expect(load).not.toHaveBeenCalled();
  });
});

describe('the preview tabs', () => {
  const folders = {} as ResourceFolders;
  const kind = { lowerBedrock: () => ({ files: [], entries: [], leftOut: [] }) };
  const tabSession = {
    target: { id: 'mc-26.4' },
    availableTargets: [{ id: 'mc-26.4' } as TargetFacts],
    registry: { get: () => kind as unknown as ElementKind },
    kindPlugins: new Map<string, string>(),
    externalPlugins: [],
  };
  const platform = {
    facts: vi.fn(() => new Promise(() => undefined)),
    previewElement: vi.fn(() => new Promise(() => undefined)),
  } as unknown as BedrockExportPlatform;

  function tabs(edition: string) {
    render(
      <OnBedrockTabs
        project={mod(edition)}
        element={element('ruby:gem')}
        terrainSession={tabSession}
        platform={platform}
        java={<p data-testid="java-view">Java</p>}
        readProjectAsset={async () => null}
        folders={folders}
        webgl={false}
      />,
    );
    return screen.getAllByRole('tab').map((tab) => ({
      words: tab.textContent,
      selected: tab.getAttribute('aria-selected') === 'true',
    }));
  }

  it('orders the tabs by the edition', () => {
    expect(tabOrder(mod('bedrock'))).toEqual(['bedrock', 'java']);
    expect(tabOrder(mod('both'))).toEqual(['java', 'bedrock']);
    expect(tabOrder(mod('java'))).toEqual(['java', 'bedrock']);
  });

  it('puts On Bedrock first, and shows it first, in a Bedrock project', () => {
    expect(tabs('bedrock')).toEqual([
      { words: 'On Bedrock', selected: true },
      { words: 'In Java', selected: false },
    ]);
    expect(screen.queryByTestId('java-view')).toBeNull();
  });

  it.each(['both', 'java'])('keeps In Java first in a %s project', (edition) => {
    expect(tabs(edition)).toEqual([
      { words: 'In Java', selected: true },
      { words: 'On Bedrock', selected: false },
    ]);
    expect(screen.getByTestId('java-view')).toBeTruthy();
  });

  it('keeps the tab chosen last while the window is open', () => {
    tabs('bedrock');
    fireEvent.click(screen.getByTestId('preview-tab-java'));
    cleanup();
    expect(tabs('bedrock')).toEqual([
      { words: 'On Bedrock', selected: false },
      { words: 'In Java', selected: true },
    ]);
  });
});

describe("Try it's line", () => {
  beforeEach(() => {
    useTryItStore.getState().reset();
    useTryItStore.setState({ cardSeen: true, smaller: null });
  });
  afterEach(() => useTryItStore.getState().reset());

  async function shown(edition: string): Promise<string | null> {
    const fake = fakeTryItSession();
    fake.session.snapshot = {
      ...fake.session.snapshot,
      project: { id: 1, settings: edition === 'java' ? {} : { 'msm.edition': edition } } as never,
    };
    render(
      <TryItView
        session={fake.session}
        root="/projects/demo"
        vanilla={null}
        readProjectAsset={async () => null}
        playAvailable
        onPlay={() => {}}
        onTestInMinecraft={() => {}}
        webgl={false}
      />,
    );
    await waitFor(() => expect(screen.getByTestId('tryit-state')).toBeTruthy());
    return screen.queryByTestId('tryit-bedrock-line')?.textContent ?? null;
  }

  it.each(['bedrock', 'both'])('says Java behaviour is shown in a %s project', async (edition) => {
    expect(await shown(edition)).toBe(BEDROCK_LINE);
    expect(BEDROCK_LINE).toBe(
      "Try it shows Java's behaviour; Bedrock can look and act a little differently.",
    );
  });

  it('says nothing new in a Java project', async () => {
    expect(await shown('java')).toBeNull();
  });
});
