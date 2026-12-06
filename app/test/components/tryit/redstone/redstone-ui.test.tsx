// @vitest-environment happy-dom

/**
 * Redstone in Try it's panel (plan brief B904): the picker's **Redstone** group without the
 * client jar (F7), the Redstone box with **Signal strength** on by default, **Step one tick**,
 * the readout's part in words, and the trapped chest's screen. Every text is checked plain.
 */

import type { RedstoneFacts } from '@msm/plugin-api';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RedstoneBar,
  TrappedChestScreen,
} from '../../../../src/renderer/src/tryit/redstone/RedstoneBar';
import {
  isRedstoneThing,
  partWords,
  REDSTONE_GROUP_TITLE,
  REDSTONE_PICKER_ORDER,
  redstoneThings,
  STEP_ONE_TICK_LABEL,
} from '../../../../src/renderer/src/tryit/redstone/redstone-things';
import { StateReadout } from '../../../../src/renderer/src/tryit/state-readout';
import TryItView from '../../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../../src/renderer/src/tryit/tryit-store';
import { expectPlain } from '../../plain-sweep';
import { fakeSession, TARGET } from '../tryit-fixture';

const FACTS = TARGET.redstone as RedstoneFacts;

beforeEach(() => {
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: true, smaller: null });
});

afterEach(() => {
  cleanup();
  useTryItStore.getState().reset();
});

function view() {
  const fake = fakeSession();
  return render(
    <TryItView
      session={fake.session}
      root="/projects/demo"
      vanilla={null}
      readProjectAsset={async () => null}
      playAvailable
      onPlay={vi.fn()}
      onTestInMinecraft={vi.fn()}
      webgl={false}
    />,
  );
}

const press = (code: string) =>
  act(() => {
    fireEvent.keyDown(screen.getByTestId('tryit-canvas'), { code });
    fireEvent.keyUp(screen.getByTestId('tryit-canvas'), { code });
  });

describe('the Redstone group and box', () => {
  it('lists the target parts in the picker order, named as the game names them', () => {
    const things = redstoneThings(FACTS);
    expect(things.length).toBeGreaterThan(30);
    expect(things[0]).toMatchObject({ id: 'minecraft:lever', name: 'Lever', kind: 'redstone' });
    const names = things.map((thing) => thing.name);
    expect(names).toContain('Redstone Dust');
    expect(names).toContain('Redstone Repeater');
    expect(names).toContain('Sticky Piston');
    const order = things.map((thing) => thing.id.slice('minecraft:'.length));
    expect(order).toEqual(REDSTONE_PICKER_ORDER.filter((id) => order.includes(id)));
    expect(isRedstoneThing(FACTS, 'minecraft:repeater')).toBe(true);
    expect(isRedstoneThing(FACTS, 'minecraft:stone')).toBe(false);
    expect(redstoneThings(undefined)).toEqual([]);
  });

  it('shows the Redstone group without the client jar, and holding a part shows the box', async () => {
    view();
    await waitFor(() => expect(screen.getByTestId('tryit-state')).toBeTruthy());
    // The Step button says what it does.
    expect(screen.getByTestId('tryit-clock-step').textContent).toContain(STEP_ONE_TICK_LABEL);
    expect(screen.queryByTestId('tryit-redstone')).toBeNull();
    press('KeyE');
    const group = screen.getByTestId('tryit-picker-redstone');
    expect(group.getAttribute('aria-label')).toBe(REDSTONE_GROUP_TITLE);
    expect(group.textContent).toContain('Lever');
    expect(group.textContent).toContain('Redstone Lamp');
    expectPlain(group);
    // Without the jar the group is there and the "looks only" blocks are not.
    expect(screen.getByTestId('tryit-picker-no-vanilla')).toBeTruthy();
    // The filter finds parts by name.
    fireEvent.change(screen.getByTestId('tryit-picker-filter'), { target: { value: 'repeat' } });
    expect(screen.getByTestId('tryit-picker-redstone').textContent).toContain('Redstone Repeater');
    expect(screen.getByTestId('tryit-picker-redstone').textContent).not.toContain('Lever');
    fireEvent.click(screen.getByTestId('tryit-picker-item-minecraft:repeater'));
    await waitFor(() => expect(screen.queryByTestId('tryit-picker')).toBeNull());
    await waitFor(() =>
      expect(screen.getByTestId('tryit-state').dataset.selected).toBe('minecraft:repeater'),
    );
    const box = await screen.findByTestId('tryit-redstone');
    const toggle = screen.getByTestId('tryit-signal-strength') as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    expect(screen.getByTestId('tryit-signal-legend')).toBeTruthy();
    expectPlain(box);
    fireEvent.click(toggle);
    expect(useTryItStore.getState().signalStrength).toBe(false);
    expect(screen.queryByTestId('tryit-signal-legend')).toBeNull();
    // The readout holds what is held in words (checked plain in the next test, without the
    // fixture's own earlier log line).
    expect(screen.getByTestId('tryit-state').textContent).toContain('Holding Redstone Repeater');
  });

  it('says the part pointed at in words, in the box and in the readout', () => {
    const words =
      partWords(
        FACTS,
        {
          name: 'minecraft:repeater',
          properties: { delay: '2', locked: 'true', powered: 'true', facing: 'north' },
        },
        { strength: 0, signal: 15 },
      ) ?? '';
    expect(words).toBe('Redstone Repeater, set to 2, waits 4 game ticks, locked, on');
    const { container } = render(
      <div>
        <RedstoneBar parts={3} signalStrength onSignalStrength={() => {}} pointed={words} />
        <StateReadout
          readout={{
            position: { x: 1, y: 0, z: 1 },
            flying: false,
            blocks: 3,
            entities: 0,
            particles: 0,
            tick: 1,
            paused: true,
            speed: 1,
            selected: { id: 'minecraft:repeater', name: 'Redstone Repeater' },
            pointed: { kind: 'block', state: { name: 'minecraft:repeater', properties: {} } },
            part: words,
          }}
        />
      </div>,
    );
    expect(screen.getByTestId('tryit-redstone-pointed').textContent).toBe(`Pointing at: ${words}.`);
    expect(screen.getByTestId('tryit-redstone').dataset.parts).toBe('3');
    const readout = screen.getByTestId('tryit-state');
    expect(readout.dataset.part).toBe(words);
    expect(readout.textContent).toContain(`Pointing at ${words}`);
    expectPlain(container);
  });

  it('words dust, a lamp and a comparator plainly', () => {
    expect(
      partWords(
        FACTS,
        { name: 'minecraft:redstone_wire', properties: { power: '12' } },
        { strength: 12, signal: 12 },
      ),
    ).toBe('Redstone Dust, signal 12');
    const lamp = partWords(
      FACTS,
      { name: 'minecraft:redstone_lamp', properties: { lit: 'true' } },
      { strength: 0, signal: 9 },
    );
    expect(lamp).toContain('lit');
    expect(lamp).toContain('9');
    const comparator = partWords(
      FACTS,
      {
        name: 'minecraft:comparator',
        properties: { mode: 'subtract', powered: 'false', facing: 'north' },
      },
      { strength: 0, signal: 0 },
    );
    expect(comparator).toContain('Redstone Comparator');
    expect(comparator).toContain('subtract');
  });

  it('closes the trapped chest screen with its button, Esc or E', () => {
    const onClose = vi.fn();
    const { container } = render(<TrappedChestScreen signal={1} onClose={onClose} />);
    const dialog = screen.getByTestId('tryit-trapped-chest');
    expect(dialog.getAttribute('aria-label')).toBe('Trapped Chest');
    expectPlain(container);
    fireEvent.click(screen.getByTestId('tryit-trapped-chest-close'));
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent.keyDown(dialog, { key: 'e' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
