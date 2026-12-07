// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The Screen Studio (B1010, ADR 0142 D2, D14), rendered lazily through the Studio registry on a
 * command stack: the drawing at GUI scale 2, dragging a slot on the one-pixel grid and moving it
 * with the arrow keys, the validator's line beside a slot, Add a row of slots, Opened by, Run it
 * (sample items, a shift-click's move, the machine's bars) and the preview panel's screen view.
 */
import type { Element, Problem } from '@msm/core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { encodePng } from '../../../src/renderer/src/liveviews/looks/banner/pixels';
import {
  hasLiveView,
  type LiveViewProps,
  liveViewComponent,
} from '../../../src/renderer/src/liveviews/registry';
import type { SchemaContextState } from '../../../src/renderer/src/studios/use-schema-context';
import { schemaIndex } from '../forms/schemas';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from '../lazy-chunks';
import { expectPlain } from '../plain-sweep';
import { projectOf, schemaState } from '../studios/blocks-items/harness';
import {
  blockOpening,
  bundle,
  crateScreen,
  furnaceScreen,
  openScreenStudio,
  SCREEN_ID,
} from './harness';

let schema: SchemaContextState;
beforeAll(async () => {
  schema = schemaState(bundle, await schemaIndex());
  // The Studio and the view are lazy chunks of their own.
  await preloadChunks(
    () => import('../../../src/renderer/src/studios/screen/ScreenStudio'),
    () => import('../../../src/renderer/src/studios/screen/ScreenLiveView'),
  );
}, PRELOAD_TIMEOUT_MS);
afterEach(() => {
  cleanup();
});
// The plain view: every More options starts closed, as it does for people (the test set-up opens
// them for the tests written before ADR 0130).
let opened: boolean | undefined;
beforeAll(() => {
  opened = window.msmMoreOptionsOpen;
  window.msmMoreOptionsOpen = false;
});
afterAll(() => {
  if (opened === undefined) delete window.msmMoreOptionsOpen;
  else window.msmMoreOptionsOpen = opened;
});

type Data = { slots: { x: number; y: number; index: number; role: string }[] };
const slots = (data: unknown) => (data as Data).slots;
const place = (testId: string) => {
  const node = screen.getByTestId(testId);
  return [Number(node.getAttribute('data-x')), Number(node.getAttribute('data-y'))];
};

describe('the Screen Studio', () => {
  it('draws the crate at GUI scale 2 with its slots, title and the player’s inventory', async () => {
    await openScreenStudio(crateScreen(), schema);
    const drawing = screen.getByTestId('screen-drawing');
    expect(drawing.getAttribute('data-gui')).toBe('960x540');
    expect([drawing.getAttribute('data-left'), drawing.getAttribute('data-top')]).toEqual([
      '392',
      '187',
    ]);
    expect(place('screen-drawing-slot-0')).toEqual([400, 205]);
    expect(place('screen-drawing-slot-26')).toEqual([544, 241]);
    expect(place('screen-drawing-inventory-0')).toEqual([400, 271]);
    expect(place('screen-drawing-hotbar-8')).toEqual([544, 329]);
    expect(screen.getByTestId('screen-drawing-title').textContent).toBe('The block’s name');
    for (const section of [
      'screen-used-by',
      'screen-picture',
      'screen-slots',
      'screen-bars',
      'screen-words',
      'screen-player-inventory',
      'screen-run-it',
    ]) {
      expect(screen.getByTestId(section), section).toBeTruthy();
    }
    // No Minecraft folder in the test: a plain panel in place of Minecraft's picture.
    expect((await screen.findByTestId('screen-no-picture')).textContent).toContain('plain panel');
    expectPlain(screen.getByTestId('screen-studio'));
  });

  it('moves a slot by dragging it on the one-pixel grid, as one undo step', async () => {
    const { stack, data } = await openScreenStudio(crateScreen(), schema);
    const slot = screen.getByTestId('screen-drawing-slot-0');
    const drawing = screen.getByTestId('screen-drawing');
    fireEvent.pointerDown(slot, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(drawing, { pointerId: 1, clientX: 107, clientY: 104 });
    fireEvent.pointerMove(drawing, { pointerId: 1, clientX: 121, clientY: 111 });
    fireEvent.pointerUp(drawing, { pointerId: 1, clientX: 121, clientY: 111 });
    // 21 by 11 screen pixels at 2 a GUI pixel: 10.5 rounds to 11 across, 5.5 to 6 down.
    await waitFor(() => expect(slots(data())[0]).toMatchObject({ x: 19, y: 24, index: 0 }));
    expect(place('screen-drawing-slot-0')).toEqual([392 + 19, 187 + 24]);
    stack.undo();
    expect(slots(data())[0]).toMatchObject({ x: 8, y: 18 });
  });

  it('moves the chosen slot a pixel with the arrow keys, a slot with Shift', async () => {
    const { data } = await openScreenStudio(crateScreen(), schema);
    const slot = screen.getByTestId('screen-drawing-slot-1');
    fireEvent.keyDown(slot, { key: 'ArrowRight' });
    await waitFor(() => expect(slots(data())[1]).toMatchObject({ x: 27, y: 18 }));
    fireEvent.keyDown(screen.getByTestId('screen-drawing-slot-1'), {
      key: 'ArrowDown',
      shiftKey: true,
    });
    await waitFor(() => expect(slots(data())[1]).toMatchObject({ x: 27, y: 36 }));
    // Keys keep a slot on the background.
    fireEvent.keyDown(screen.getByTestId('screen-drawing-slot-0'), {
      key: 'ArrowUp',
      shiftKey: true,
    });
    await waitFor(() => expect(slots(data())[0]).toMatchObject({ x: 8, y: 0 }));
  });

  it('chooses a slot and changes what it is for and which of the block’s slots it shows', async () => {
    const { data } = await openScreenStudio(crateScreen(), schema);
    expect(screen.getByTestId('screen-slot-none')).toBeTruthy();
    fireEvent.keyDown(screen.getByTestId('screen-drawing-slot-3'), { key: 'Enter' });
    const chosen = await screen.findByTestId('screen-slot-chosen');
    expect(chosen.textContent).toContain('Slot 4');
    fireEvent.change(screen.getByTestId('screen-slot-role'), { target: { value: 'input' } });
    await waitFor(() => expect(slots(data())[3]).toMatchObject({ role: 'input', index: 3 }));
    fireEvent.click(screen.getByTestId('screen-slot-remove'));
    await waitFor(() => expect(slots(data())).toHaveLength(26));
    expect(screen.getByTestId('screen-slot-none')).toBeTruthy();
  });

  it('shows a validator’s problem beside its slot', async () => {
    const problem: Problem = {
      severity: 'error',
      code: 'blocks-items.screen-slot-index',
      message: 'Slot 99 is not one of the block’s 27 slots.',
      elementId: SCREEN_ID,
      path: '/slots/2/index',
    };
    await openScreenStudio(crateScreen(), schema, { problems: [problem] });
    expect(screen.getByTestId('screen-slot-problem-2').textContent).toBe(
      'Slot 3: Slot 99 is not one of the block’s 27 slots.',
    );
    expect(screen.getByTestId('screen-drawing-slot-2').getAttribute('data-problem')).toBe('true');
    expect(screen.getByTestId('screen-drawing-slot-1').getAttribute('data-problem')).toBeNull();
  });

  it('adds a row of slots under the lowest, up to the slots of the block that opens it', async () => {
    const { data } = await openScreenStudio(crateScreen(), schema);
    fireEvent.click(screen.getByTestId('screen-add-row'));
    await waitFor(() => expect(slots(data())).toHaveLength(36));
    expect(slots(data())[27]).toEqual({ index: 27, role: 'storage', x: 8, y: 72 });
    expect(slots(data())[35]).toEqual({ index: 35, role: 'storage', x: 152, y: 72 });
    cleanup();

    // A crate of three rows has 27 slots, all on the screen already.
    await openScreenStudio(crateScreen(), schema, {
      others: [blockOpening('demo:iron_crate', SCREEN_ID, 'container')],
    });
    expect(screen.getByTestId('screen-add-row').hasAttribute('disabled')).toBe(true);
    expect(screen.getByTestId('screen-add-row-reason').textContent).toBe(
      'Every one of the 27 slots of Iron crate is on the screen already.',
    );
    expect(
      within(screen.getByTestId('screen-used-by-list')).getByText(/Iron crate/).textContent,
    ).toBe('Iron crate (a container with 27 slots)');
    expect(screen.getByTestId('screen-drawing-title').textContent).toBe('Iron crate');
  });

  it('runs a machine: sample items, a shift-click’s moves and the bars filling', async () => {
    await openScreenStudio(furnaceScreen(), schema, {
      others: [blockOpening('demo:ore_press', SCREEN_ID, 'machine')],
    });
    expect(screen.getByTestId('screen-run-about').textContent).toContain('raw iron');
    fireEvent.click(screen.getByTestId('screen-run-start'));
    // The furnace's menu: input 0, fuel 1, result 2, then the inventory from 3.
    const moves = await screen.findByTestId('screen-run-moves');
    expect(within(moves).getByTestId('screen-run-move-3').textContent).toBe(
      'Move 8 Raw iron from the player’s inventory, place 1',
    );
    fireEvent.click(screen.getByTestId('screen-run-move-3'));
    fireEvent.click(screen.getByTestId('screen-run-move-4'));
    expect(screen.getByTestId('screen-run-move-0').textContent).toBe('Move 8 Raw iron from slot 1');
    expect(screen.getByTestId('screen-run-move-1').textContent).toBe('Move 8 Coal from slot 2');
    expect(screen.getByTestId('screen-drawing-bar-0').getAttribute('data-drawn')).toBe('0');
    // Five seconds: half of the 200 ticks raw iron takes, and a little of the coal's 1600.
    for (let second = 0; second < 5; second += 1) {
      fireEvent.click(screen.getByTestId('screen-run-second'));
    }
    await waitFor(() =>
      expect(screen.getByTestId('screen-drawing-bar-0').getAttribute('data-drawn')).toBe('12'),
    );
    expect(screen.getByTestId('screen-run-status').textContent).toBe('Working. Made 0 times.');
    for (let second = 0; second < 5; second += 1) {
      fireEvent.click(screen.getByTestId('screen-run-second'));
    }
    await waitFor(() =>
      expect(screen.getByTestId('screen-run-status').getAttribute('data-made')).toBe('1'),
    );
    expect(screen.getByTestId('screen-run-move-2').textContent).toBe(
      'Move 1 Iron ingot from slot 3',
    );
    // The result goes to the hotbar from its end, as a shift-click does.
    fireEvent.click(screen.getByTestId('screen-run-move-2'));
    expect(screen.getByTestId('screen-run-move-38').textContent).toBe(
      'Move 1 Iron ingot from the hotbar, place 9',
    );
    expectPlain(screen.getByTestId('screen-studio'));
    fireEvent.click(screen.getByTestId('screen-run-stop'));
    expect(screen.queryByTestId('screen-run-moves')).toBeNull();
  });
});

/** A plain grey picture of `width` by `height`. */
function picture(width: number, height: number): Uint8Array {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([198, 198, 198, 255], i);
  return encodePng({ width, height, data });
}

describe('the preview panel’s screen view', () => {
  it('is registered for screens and draws the screen with the user’s own picture', async () => {
    expect(hasLiveView('msm:screen')).toBe(true);
    const View = liveViewComponent('msm:screen');
    expect(View).not.toBeNull();
    const loaded = await import('../../../src/renderer/src/studios/screen/ScreenLiveView');
    const subject: Element = crateScreen();
    const read: string[] = [];
    const props: LiveViewProps = {
      project: projectOf(subject, blockOpening('demo:iron_crate', SCREEN_ID, 'container')),
      element: subject,
      vanilla: {} as never,
      vanillaAssets: {
        readAsset: async (path) => {
          read.push(path);
          return path === 'assets/minecraft/textures/gui/container/shulker_box.png'
            ? picture(256, 256)
            : null;
        },
      },
      preferences: {} as never,
      onPreferences() {},
      onSetup() {},
    };
    render(<loaded.default {...props} />);
    await screen.findByTestId('screen-view-picture');
    expect(read).toContain('assets/minecraft/textures/gui/container/shulker_box.png');
    expect(screen.getByTestId('live-view-fidelity').getAttribute('data-fidelity')).toBe(
      'about_right',
    );
    expect(place('screen-view-slot-0')).toEqual([400, 205]);
    expect(screen.getByTestId('screen-view-title').textContent).toBe('Iron crate');
    // The view only shows: nothing in it can be dragged.
    expect(screen.getByTestId('screen-view-slot-0').getAttribute('role')).toBeNull();
    expectPlain(screen.getByTestId('screen-view').parentElement as HTMLElement);
  });
});
