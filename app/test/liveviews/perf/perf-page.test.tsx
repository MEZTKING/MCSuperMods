// @vitest-environment happy-dom
/**
 * Will it slow the game? (B1291, ADR 0154 D1, D4, D5, D8): the page over a made-up mod read by the
 * real lane through a worker run in the test, a finding opening its line, Fix it showing its
 * changes before it applies them, the run and its chart, the Function editor's **How heavy it is**
 * line following an edit (measured from the session's pass, which comes after its lowering
 * debounce), the part of What this mod does, and no milliseconds outside Measure in Minecraft.
 * MSM's own made-up functions only.
 */

import type { Element, Project } from '@msm/core';
import type { OutputFile } from '@msm/plugin-api';
import { defaultTargetId } from '@msm/targets';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type LiveViewAnswer,
  LiveViewClient,
  type LiveViewRequest,
  type LiveViewWorkerLike,
} from '../../../src/renderer/src/liveviews/client';
import { usePerfPage } from '../../../src/renderer/src/liveviews/perf/open';
import PerfLine from '../../../src/renderer/src/liveviews/perf/PerfLine';
import PerfPage, { type PerfPageSession } from '../../../src/renderer/src/liveviews/perf/PerfPage';
import {
  clearPerfReading,
  readPerfNow,
  setPerfClient,
  usePerfReading,
} from '../../../src/renderer/src/liveviews/perf/reading';
import { createLiveViewHost, SIM_ENGINE } from '../../../src/renderer/src/liveviews/worker';
import {
  hasPerfFindingsSource,
  perfOwnerOf,
  setPerfFindingsSource,
} from '../../../src/renderer/src/session/perf-checks';
import { registerPerfReading } from '../../../src/renderer/src/session/perf-doors';
import { FunctionEditor } from '../../../src/renderer/src/studios/FunctionEditor';
import { useWhatsInMod } from '../../../src/renderer/src/whats-in-mod/open';
import type { WhatsInModHost } from '../../../src/renderer/src/whats-in-mod/parts';
import { part } from '../../../src/renderer/src/whats-in-mod/parts/perf.part';
import { folders } from '../../components/liveviews/functions/made-up-functions';

/** The live views worker's logic in the test's own thread. */
function inlineWorker(): LiveViewWorkerLike {
  const worker: LiveViewWorkerLike = {
    onmessage: null,
    postMessage: (message: LiveViewRequest) => host.receive(message),
    terminate: () => undefined,
  };
  const host = createLiveViewHost(SIM_ENGINE, (answer: LiveViewAnswer) =>
    worker.onmessage?.({ data: answer }),
  );
  return worker;
}

const element = (id: string, kind: string, data: unknown): Element =>
  ({ formatVersion: 1, id, kind, data, meta: {} }) as unknown as Element;

const fn = (id: string, ...lines: string[]): Element =>
  element(id, 'minecraft:function', { lines });

/** A made-up mod: `demo:tick` in the tick tag with the lines given, and a load function. */
function project(...tickLines: string[]): Project {
  return {
    name: 'Demo',
    targets: [defaultTargetId],
    namespaces: [
      {
        name: 'demo',
        assets: [],
        elements: [
          fn('demo:setup', 'scoreboard objectives add points dummy'),
          fn('demo:tick', ...tickLines),
          element('minecraft:tick', 'minecraft:tag/function', { values: ['demo:tick'] }),
          element('minecraft:load', 'minecraft:tag/function', { values: ['demo:setup'] }),
        ],
      },
    ],
  } as unknown as Project;
}

/** The lowering of the made-up mod: functions and function tags. */
function lowered(mod: Project): { files: OutputFile[] } {
  const { fn: functionFolder, tags } = folders();
  const encoder = new TextEncoder();
  const files: OutputFile[] = [];
  for (const one of mod.namespaces.flatMap((namespace) => namespace.elements)) {
    const [ns, path] = one.id.split(':') as [string, string];
    const data = one.data as { lines?: string[]; values?: string[] };
    if (one.kind === 'minecraft:function') {
      files.push({
        path: `data/${ns}/${functionFolder}/${path}.mcfunction`,
        contents: encoder.encode((data.lines ?? []).join('\n')),
        layer: 'datapack',
      } as OutputFile);
    } else {
      files.push({
        path: `data/${ns}/${tags}/${functionFolder}/${path}.json`,
        contents: { values: data.values ?? [] },
        layer: 'datapack',
      } as OutputFile);
    }
  }
  return { files };
}

/** The part of a session the page uses. */
function fakeSession(mod: Project) {
  const applyChangeset = vi.fn(async () => undefined);
  const session: PerfPageSession = {
    snapshot: { project: mod },
    subscribe: () => () => undefined,
    lowerExpandedProject: async () => lowered(mod),
    applyChangeset,
  };
  return { session, applyChangeset };
}

/** The session's pass handing the mod to the registered source. */
const pass = (mod: Project) => readPerfNow({ project: mod, lower: async () => lowered(mod) });

const HEAVY = 'execute as @e at @s if entity @e[distance=..3] run say near';

beforeEach(() => {
  setPerfClient(new LiveViewClient({ createWorker: inlineWorker }));
});

afterEach(() => {
  cleanup();
  clearPerfReading();
  setPerfClient(null);
  setPerfFindingsSource(null);
  usePerfPage.setState({ open: false, run: 0 });
  useWhatsInMod.setState({ open: false });
});

describe('Will it slow the game?: the page (B1291)', () => {
  it('registers the lane as Things to fix’s findings source', async () => {
    await registerPerfReading();
    expect(hasPerfFindingsSource()).toBe(true);
    const found = await pass(project(HEAVY));
    expect(found?.some((finding) => finding.id === 'perf.entities-squared')).toBe(true);
  });

  it('shows the mod’s level, what runs every tick, the heaviest and the findings', async () => {
    const mod = project(HEAVY, 'scoreboard players add #t points 1');
    const { session } = fakeSession(mod);
    render(
      <PerfPage
        ownerOf={perfOwnerOf}
        session={session}
        onOpen={vi.fn()}
        onClose={vi.fn()}
        area={null}
      />,
    );
    const level = await screen.findByTestId('perf-mod-level', {}, { timeout: 10_000 });
    expect(level.dataset.level).toBe('heavy');
    expect(within(screen.getByTestId('perf-every-tick')).getByText(/Tick:/)).toBeTruthy();
    expect(screen.getByTestId('perf-heaviest').textContent).toContain('Tick');
    const findings = screen.getAllByTestId('perf-finding');
    expect(findings.map((one) => one.dataset.id)).toContain('perf.entities-squared');
    expect(screen.getByText(/Measure in Minecraft for real times/)).toBeTruthy();
    expect(screen.getByText(/Command blocks, redstone clocks and Paper servers/)).toBeTruthy();
  });

  it('opens a finding’s line in the Function editor and closes itself', async () => {
    const mod = project('say hello', HEAVY);
    const { session } = fakeSession(mod);
    const onOpen = vi.fn();
    const onClose = vi.fn();
    render(
      <PerfPage
        ownerOf={perfOwnerOf}
        session={session}
        onOpen={onOpen}
        onClose={onClose}
        area={null}
      />,
    );
    const finding = (await screen.findAllByTestId('perf-finding', {}, { timeout: 10_000 })).find(
      (one) => one.dataset.id === 'perf.entities-squared',
    ) as HTMLElement;
    expect(finding.dataset.line).toBe('2');
    await userEvent.click(within(finding).getByTestId('perf-finding-open'));
    expect(onOpen).toHaveBeenCalledWith(
      { id: 'demo:tick', kind: 'minecraft:function' },
      '/lines/1',
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('shows Fix it’s changes before it applies them as one step', async () => {
    const mod = project('execute as @e[type=minecraft:zombie] run say a', 'kill @e');
    const { session, applyChangeset } = fakeSession(mod);
    render(
      <PerfPage
        ownerOf={perfOwnerOf}
        session={session}
        onOpen={vi.fn()}
        onClose={vi.fn()}
        area={null}
      />,
    );
    const finding = (await screen.findAllByTestId('perf-finding', {}, { timeout: 10_000 })).find(
      (one) => one.dataset.id === 'perf.all-entities',
    ) as HTMLElement;
    await userEvent.click(within(finding).getByTestId('perf-fix'));
    const changes = within(finding).getByTestId('perf-fix-changes');
    expect(changes.textContent).toContain('kill @e[type=minecraft:zombie]');
    expect(applyChangeset).not.toHaveBeenCalled();
    await userEvent.click(within(finding).getByTestId('perf-fix-apply'));
    expect(applyChangeset).toHaveBeenCalledTimes(1);
  });

  it('runs for ten seconds on a busy world and draws the chart', async () => {
    const mod = project(HEAVY);
    const { session } = fakeSession(mod);
    render(
      <PerfPage
        ownerOf={perfOwnerOf}
        session={session}
        onOpen={vi.fn()}
        onClose={vi.fn()}
        area={null}
      />,
    );
    await screen.findByTestId('perf-mod-level', {}, { timeout: 10_000 });
    expect((screen.getByTestId('perf-scenario-area') as HTMLInputElement).disabled).toBe(true);
    await userEvent.click(screen.getByTestId('perf-scenario-busy'));
    await userEvent.click(screen.getByTestId('perf-run-button'));
    const result = await screen.findByTestId('perf-run-result', {}, { timeout: 20_000 });
    expect(['light', 'busy', 'heavy']).toContain(result.dataset.level);
    expect(screen.getByTestId('perf-chart').dataset.ticks).toBe('200');
    expect(result.textContent).toContain('40 mobs around');
    expect((screen.getByTestId('perf-keep') as HTMLInputElement).checked).toBe(true);
  }, 30_000);

  it('says no milliseconds outside Measure in Minecraft', async () => {
    const mod = project(HEAVY, 'fill ~ ~ ~ ~40 ~40 ~40 stone');
    const { session } = fakeSession(mod);
    render(
      <PerfPage
        ownerOf={perfOwnerOf}
        session={session}
        onOpen={vi.fn()}
        onClose={vi.fn()}
        area={null}
      />,
    );
    await screen.findByTestId('perf-mod-level', {}, { timeout: 10_000 });
    await userEvent.click(screen.getByTestId('perf-run-button'));
    await screen.findByTestId('perf-run-result', {}, { timeout: 20_000 });
    const page = screen.getByTestId('perf-page').cloneNode(true) as HTMLElement;
    page.querySelector('[data-testid="perf-measure"]')?.remove();
    expect(page.textContent).not.toMatch(/\bms\b|millisecond/i);
  }, 30_000);
});

describe('How heavy it is (B1291)', () => {
  it('follows an edit within 300 ms of the session’s pass', async () => {
    render(<PerfLine functionId="demo:tick" />);
    await act(async () => {
      await pass(project('say hello'));
    });
    const line = await screen.findByTestId('perf-line');
    expect(line.dataset.level).toBe('light');
    expect(line.textContent).toContain('Every tick');
    // The edit: the session's pass comes after its lowering debounce and hands the lane the mod.
    const started = performance.now();
    void pass(project(HEAVY));
    await waitFor(() => expect(screen.getByTestId('perf-line').dataset.level).toBe('heavy'), {
      timeout: 2_000,
      interval: 5,
    });
    const ms = performance.now() - started;
    console.log(`How heavy it is followed an edit in ${ms.toFixed(1)} ms after the pass`);
    expect(ms).toBeLessThan(300);
    expect(screen.getByTestId('perf-line-finding').dataset.line).toBe('1');
    await userEvent.click(screen.getByTestId('perf-line-open'));
    expect(usePerfPage.getState().open).toBe(true);
  });
});

describe('the Function editor (B1291)', () => {
  it('shows How heavy it is under the function, loaded on its own', async () => {
    await pass(project(HEAVY));
    render(<FunctionEditor lines={[HEAVY]} onChange={vi.fn()} functionId="demo:tick" />);
    const line = await screen.findByTestId('perf-line', {}, { timeout: 10_000 });
    expect(line.dataset.level).toBe('heavy');
    expect(line.textContent).toContain('How heavy it is: Heavy');
  });
});

describe('What this mod does: Will it slow the game? (B1291)', () => {
  it('shows the mod’s level and opens the page over What this mod does', async () => {
    await pass(project(HEAVY));
    const mod = project(HEAVY);
    const host = { project: mod } as unknown as WhatsInModHost;
    expect(part.shows({} as never, host)).toBe(true);
    useWhatsInMod.setState({ open: true });
    render(<part.Part model={{} as never} host={host} />);
    expect(screen.getByTestId('whats-in-mod-perf').dataset.level).toBe('heavy');
    await userEvent.click(screen.getByTestId('whats-in-mod-perf-open'));
    // Closing the page comes back to What this mod does.
    expect(useWhatsInMod.getState().open).toBe(true);
    expect(usePerfPage.getState().open).toBe(true);
    expect(usePerfReading.getState().count).toBeGreaterThan(0);
  });
});
