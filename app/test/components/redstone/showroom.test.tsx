// @vitest-environment happy-dom
/**
 * B907: the Redstone showroom view. The groups and cards come from the session library's
 * contraptions; one clip plays at a time; reduced motion gives stills; a press in the detail
 * lights the lamp; each part's explanation shows when focused; **Put it in a building** copies a
 * contraption into the open mod's building at a picked place as one undo step; with no mod open
 * it offers **Start a new mod with it**; the daylight lamp carries the place label; the default
 * view and the detail are in plain words.
 */
import type { Json } from '@msm/core';
import { REDSTONE_CONTRAPTIONS, REDSTONE_SHOWROOM_GROUPS } from '@msm/plugin-library';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import RedstoneShowroom, {
  type RedstoneShowroomProps,
} from '../../../src/renderer/src/redstone/RedstoneShowroom';
import { useShowroomStore } from '../../../src/renderer/src/redstone/showroom-store';
import { buildContraption } from '../../../src/renderer/src/redstone/use-contraption';
import type { LiveClipEnvironment } from '../../../src/renderer/src/showcase/live-clip';
import { aiSession } from '../ai-fixtures';
import { PRELOAD_TIMEOUT_MS } from '../lazy-chunks';
import { expectPlain } from '../plain-sweep';

/** A controllable environment (as the showcase gallery's test makes one). */
function environment(start: { reducedMotion?: boolean; inView?: string[] } = {}) {
  const env: LiveClipEnvironment = {
    reducedMotion: () => start.reducedMotion ?? false,
    onReducedMotion: () => () => {},
    windowShown: () => true,
    onWindowShown: () => () => {},
    watchInView: (elements, listener) => {
      listener(new Set((start.inView ?? [...elements.keys()]).filter((id) => elements.has(id))));
      return () => {};
    },
  };
  return env;
}

const live = (): string[] =>
  [...document.querySelectorAll('[data-live="true"]')].map(
    (node) => node.getAttribute('data-testid')?.replace('redstone-picture-', '') ?? '',
  );

interface Readout {
  tick: number;
  blocks: Record<string, string>;
  strengths: Record<string, number>;
}
const readout = (): Readout =>
  JSON.parse(screen.getByTestId('redstone-detail-state').textContent ?? '{}') as Readout;

/** A building of the mod: a 3 by 2 by 3 stone floor with a lamp on it. */
const CASTLE: Json = {
  size: [3, 2, 3],
  palette: ['minecraft:stone', 'minecraft:redstone_lamp[lit=false]'],
  blocks: [
    [0, 0, 0, 0],
    [1, 0, 0, 0],
    [2, 0, 0, 0],
    [0, 0, 1, 0],
    [1, 0, 1, 0],
    [2, 0, 1, 0],
    [0, 0, 2, 0],
    [1, 0, 2, 0],
    [2, 0, 2, 0],
    [1, 1, 1, 1],
  ],
};

function showroom(
  session: RedstoneShowroomProps['session'],
  extra: Partial<RedstoneShowroomProps> = {},
) {
  return render(
    <RedstoneShowroom
      session={session}
      onClose={() => {}}
      environment={environment({ inView: [] })}
      autoPlay={false}
      {...extra}
    />,
  );
}

// Each card's still waits for its contraption's example to be built (kept for the session's
// target once built). Left to the first test, the 29 builds, cold, fell inside its one-second
// `findBy` for the first still, which a loaded machine overran (2026-12-11). Built once here, the
// tests' showrooms draw their stills from the kept builds and wait only for the drawing.
beforeAll(async () => {
  const { session } = await aiSession();
  await Promise.all(
    REDSTONE_CONTRAPTIONS.map((one) => buildContraption(one.example, session.target)),
  );
}, PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  useShowroomStore.setState({ open: true, detail: null, slower: false });
  try {
    globalThis.localStorage?.clear();
  } catch {
    // No storage.
  }
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the Redstone showroom (B907)', () => {
  it("shows the library's contraptions in the seven groups, in order", async () => {
    const { session } = await aiSession();
    showroom(session);
    const groups = screen.getByTestId('redstone-groups');
    const headings = within(groups)
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(REDSTONE_SHOWROOM_GROUPS.map((group) => group.title));
    for (const group of REDSTONE_SHOWROOM_GROUPS) {
      const cards = within(screen.getByTestId(`redstone-group-${group.id}`))
        .getAllByRole('listitem')
        .map((card) => card.getAttribute('data-testid'));
      expect(cards).toEqual(
        REDSTONE_CONTRAPTIONS.filter((one) => one.example.showroom?.group === group.id).map(
          (one) => `redstone-card-${one.example.id}`,
        ),
      );
    }
    // B905's 25 and B1081's three (the slime door, Twelve and no more, Powered from above).
    expect(screen.getAllByTestId(/^redstone-card-/)).toHaveLength(29);
    // Each card's still is drawn once the contraption is built.
    await screen.findByTestId('redstone-still-redstone_lever_and_lamp');
    // The daylight lamp, and only it, carries the place label (F2, RL2).
    expect(screen.getAllByTestId(/^redstone-place-/).map((node) => node.dataset.testid)).toEqual([
      'redstone-place-redstone_daylight_lamp',
    ]);
    expect(screen.getByTestId('redstone-place-redstone_daylight_lamp').textContent).toBe(
      'Works differently by place in Minecraft',
    );
    expectPlain(screen.getByTestId('redstone-showroom'));
  });

  it('plays one clip at a time: the first in view, then the card pointed at', async () => {
    const { session } = await aiSession();
    showroom(session, {
      environment: environment({
        inView: ['redstone_wire_strength', 'redstone_lever_and_lamp', 'redstone_and_gate'],
      }),
    });
    expect(live()).toEqual(['redstone_lever_and_lamp']);
    fireEvent.pointerOver(screen.getByRole('button', { name: 'Clip: AND gate' }));
    expect(live()).toEqual(['redstone_and_gate']);
    await screen.findByTestId('redstone-clip-redstone_and_gate');
    expect(screen.queryAllByTestId(/^redstone-clip-/)).toHaveLength(1);
    // Pause clips: nothing plays by itself.
    fireEvent.click(screen.getByTestId('redstone-pause'));
    expect(live()).toEqual([]);
  });

  it('gives stills with reduced motion, and plays a pressed card once', async () => {
    const { session } = await aiSession();
    showroom(session, { environment: environment({ reducedMotion: true }) });
    expect(live()).toEqual([]);
    await screen.findByTestId('redstone-still-redstone_lever_and_lamp');
    expect(screen.queryAllByTestId(/^redstone-clip-/)).toHaveLength(0);
    fireEvent.pointerOver(screen.getByRole('button', { name: 'Clip: Lever and lamp' }));
    expect(live()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Clip: Lever and lamp' }));
    expect(live()).toEqual(['redstone_lever_and_lamp']);
  });

  it('lights the lamp when the lever is pressed in the detail, and explains each part', async () => {
    const { session } = await aiSession();
    showroom(session);
    fireEvent.click(screen.getByTestId('redstone-see-redstone_lever_and_lamp'));
    await screen.findByTestId('redstone-detail-view');
    expect(readout().tick).toBe(0);
    expect(readout().blocks['1,1,0']).toContain('lit=false');
    expect(screen.getByTestId('redstone-use-0-1-0').textContent).toBe('Switch the lever (off)');
    fireEvent.click(screen.getByTestId('redstone-use-0-1-0'));
    fireEvent.click(screen.getByTestId('redstone-detail-step'));
    expect(readout().blocks['1,1,0']).toContain('lit=true');
    expect(readout().tick).toBe(1);
    expect(screen.getByTestId('redstone-use-0-1-0').textContent).toBe('Switch the lever (on)');
    expect(screen.getByTestId('redstone-detail-lines').textContent).toMatch(/lever/i);
    // Pointing at (focusing) a part explains it.
    fireEvent.focus(screen.getByTestId('redstone-part-1-1-0'));
    expect(screen.getByTestId('redstone-detail-pointed').textContent).toBe(
      'Redstone lamp: This lamp lights the moment it gets a signal and goes out two redstone ticks (a fifth of a second) after it loses it.',
    );
    // Pointing in the picture does too.
    const lever = screen
      .getByTestId('redstone-detail-view')
      .querySelector('[data-pos="0,1,0"]') as Element;
    fireEvent.pointerEnter(lever);
    expect(screen.getByTestId('redstone-detail-pointed').textContent).toMatch(/^Lever: /);
    // Slower, and Run it again starts over from the first step.
    fireEvent.click(screen.getByTestId('redstone-detail-slower'));
    expect(screen.getByTestId('redstone-detail-slower').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('redstone-detail-tick').textContent).toMatch(/5 ticks a second/);
    fireEvent.click(screen.getByTestId('redstone-detail-play'));
    fireEvent.click(screen.getByTestId('redstone-detail-again'));
    expect(readout().tick).toBe(0);
    expectPlain(screen.getByTestId('redstone-detail'));
    // No host handlers: no Use this in my map, no Open in Try it.
    expect(screen.queryByTestId('redstone-detail-map')).toBeNull();
    expect(screen.queryByTestId('redstone-detail-tryit')).toBeNull();
    fireEvent.click(screen.getByTestId('redstone-back'));
    expect(screen.getByTestId('redstone-groups')).toBeTruthy();
  });

  it('plays its steps by itself in the detail, 20 ticks a second', async () => {
    vi.useFakeTimers();
    const { session } = await aiSession();
    showroom(session, { autoPlay: true });
    fireEvent.click(screen.getByTestId('redstone-see-redstone_lever_and_lamp'));
    await vi.waitFor(() => screen.getByTestId('redstone-detail-view'));
    // The waiting may have run a tick that is not drawn yet: draw it first.
    await act(async () => {});
    const start = readout().tick;
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(readout().tick - start).toBe(10);
    // The steps switched the lever on at tick 0: the lamp is lit.
    expect(readout().blocks['1,1,0']).toContain('lit=true');
  });

  it('shows Use this in my map and Open in Try it when the host passes them', async () => {
    const { session } = await aiSession();
    const onOpenInTryIt = vi.fn();
    const onUseInMap = vi.fn();
    showroom(session, { onOpenInTryIt, onUseInMap });
    fireEvent.click(screen.getByTestId('redstone-see-redstone_doorbell'));
    fireEvent.click(await screen.findByTestId('redstone-detail-tryit'));
    expect(onOpenInTryIt.mock.calls[0]?.[0].id).toBe('redstone_doorbell');
    fireEvent.click(screen.getByTestId('redstone-detail-map'));
    await waitFor(() => expect(onUseInMap).toHaveBeenCalledWith('demo:redstone/doorbell'));
    const added = session.snapshot.project?.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((element) => element.id === 'demo:redstone/doorbell');
    expect(added?.kind).toBe('minecraft:structure_template');
    // One undo step takes it back.
    session.undo();
    expect(
      session.snapshot.project?.namespaces
        .flatMap((namespace) => namespace.elements)
        .some((element) => element.id === 'demo:redstone/doorbell'),
    ).toBe(false);
  });

  it("puts a contraption in the open mod's building at a picked place, as one undo step", async () => {
    const { session } = await aiSession();
    session.addElement({ id: 'demo:castle', kind: 'minecraft:structure_template', data: CASTLE });
    const before = session.snapshot.project;
    const onTryBuilding = vi.fn();
    showroom(session, { onTryBuilding });
    fireEvent.click(screen.getByTestId('redstone-put-redstone_lever_and_lamp'));
    const picker = await screen.findByTestId('redstone-put');
    expect((screen.getByTestId('redstone-put-building') as HTMLSelectElement).value).toBe(
      'demo:castle',
    );
    // Beside what is there by default; the corner picked at 1, 1, 1 instead.
    expect((screen.getByTestId('redstone-put-place-x') as HTMLInputElement).value).toBe('3');
    fireEvent.change(screen.getByTestId('redstone-put-place-x'), { target: { value: '1' } });
    fireEvent.change(screen.getByTestId('redstone-put-place-y'), { target: { value: '1' } });
    fireEvent.change(screen.getByTestId('redstone-put-place-z'), { target: { value: '1' } });
    expect(screen.getByTestId('redstone-put-top-box').getAttribute('x')).not.toBe('0');
    expectPlain(picker);
    await waitFor(() =>
      expect((screen.getByTestId('redstone-put-confirm') as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByTestId('redstone-put-confirm'));
    await screen.findByTestId('redstone-put-done');
    const castle = session.snapshot.project?.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((element) => element.id === 'demo:castle');
    const data = castle?.data as { size: number[]; palette: string[]; blocks: number[][] };
    const at = (x: number, y: number, z: number): string | undefined => {
      const tuple = data.blocks.find((one) => one[0] === x && one[1] === y && one[2] === z);
      return tuple === undefined ? undefined : data.palette[tuple[3] as number];
    };
    // The lever and lamp's floor at y 1, its lever and lamp at y 2; the castle's lamp under it
    // was replaced by the contraption's floor; the castle grew to hold it.
    expect(data.size).toEqual([3, 3, 3]);
    expect(at(1, 1, 1)).toBe('minecraft:smooth_stone');
    expect(at(1, 2, 1)).toMatch(/^minecraft:lever\[/);
    expect(at(2, 2, 1)).toBe('minecraft:redstone_lamp[lit=false]');
    expect(at(0, 0, 0)).toBe('minecraft:stone');
    expect(session.snapshot.undoLabel).toBe('Put Lever and lamp in Castle');
    fireEvent.click(screen.getByTestId('redstone-put-try'));
    expect(onTryBuilding).toHaveBeenCalledWith('demo:castle');
    // One undo step takes it all back.
    session.undo();
    expect(session.snapshot.project).toEqual(before);
  });

  it('puts a contraption in a building from its detail with one panel, which shows it done', async () => {
    // The detail and the panel are siblings named by the same contraption: with the same key,
    // React kept the busy panel and mounted new ones beside it, so Put it here never said done.
    const { session } = await aiSession();
    session.addElement({ id: 'demo:castle', kind: 'minecraft:structure_template', data: CASTLE });
    showroom(session, { onTryBuilding: vi.fn() });
    act(() => useShowroomStore.getState().openDetail('redstone_lever_and_lamp'));
    fireEvent.click(await screen.findByTestId('redstone-detail-put'));
    await screen.findByTestId('redstone-put');
    for (const axis of ['x', 'y', 'z']) {
      fireEvent.change(screen.getByTestId(`redstone-put-place-${axis}`), {
        target: { value: '1' },
      });
    }
    await waitFor(() =>
      expect((screen.getByTestId('redstone-put-confirm') as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByTestId('redstone-put-confirm'));
    await screen.findByTestId('redstone-put-done');
    expect(screen.getAllByTestId('redstone-put')).toHaveLength(1);
    expect(screen.getAllByTestId('redstone-detail')).toHaveLength(1);
    expect(session.snapshot.undoLabel).toBe('Put Lever and lamp in Castle');
  });

  it('brings the start button’s function into the mod with it', async () => {
    const { session } = await aiSession();
    showroom(session);
    fireEvent.click(screen.getByTestId('redstone-put-redstone_start_button'));
    // No building yet: A new building.
    expect(((await screen.findByTestId('redstone-put-building')) as HTMLSelectElement).value).toBe(
      '',
    );
    await waitFor(() =>
      expect((screen.getByTestId('redstone-put-confirm') as HTMLButtonElement).disabled).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByTestId('redstone-put-confirm'));
    await screen.findByTestId('redstone-put-done');
    const ids = session.snapshot.project?.namespaces
      .flatMap((namespace) => namespace.elements)
      .map((element) => element.id);
    expect(ids).toEqual(
      expect.arrayContaining(['demo:redstone/start_button', 'demo:redstone/start_round']),
    );
  });

  it('offers Start a new mod with it when no mod is open', async () => {
    const real = (await aiSession()).session;
    // The session as the showroom sees it with no mod open.
    const snapshot = { ...real.snapshot, project: null, root: null };
    const session: RedstoneShowroomProps['session'] = {
      library: real.library,
      target: real.target,
      snapshot,
      subscribe: () => () => {},
      applyChangeset: real.applyChangeset.bind(real),
      newProject: real.newProject.bind(real),
    };
    const onStartNewMod = vi.fn();
    showroom(session, { onStartNewMod });
    fireEvent.click(screen.getByTestId('redstone-put-redstone_toggle'));
    expect(screen.getByTestId('redstone-put-no-mod')).toBeTruthy();
    expectPlain(screen.getByTestId('redstone-put'));
    fireEvent.click(screen.getByTestId('redstone-put-new-mod'));
    expect(onStartNewMod.mock.calls[0]?.[0].id).toBe('redstone_toggle');
    expect(screen.queryByTestId('redstone-put')).toBeNull();
  });

  it('shows New here? until it is dismissed', async () => {
    const { session } = await aiSession();
    const { unmount } = showroom(session);
    fireEvent.click(screen.getByTestId('redstone-new-here-dismiss'));
    expect(screen.queryByTestId('redstone-new-here')).toBeNull();
    unmount();
    showroom(session);
    expect(screen.queryByTestId('redstone-new-here')).toBeNull();
  });
});
