// @vitest-environment happy-dom
/**
 * The working screens (B1165): the mock-up's slots drawn from the simulation's `ScreenView`,
 * clicks handed to `ScreenInventories.act`, the crafting result, a cooker's flame and arrow, and
 * a bag's own hotbar slot locked. Without a view both screens stay the mock-ups they were.
 */
import type { Project } from '@msm/core';
import type { OpenBag, OpenScreen, ScreenClick, ScreenView, SimLog } from '@msm/sim';
import { ScreenInventories, SimInventory, SimWorld } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BagScreen } from '../../../src/renderer/src/tryit/blocks2/BagScreen';
import {
  initialsOf,
  MOCK_UP_LABEL,
  MockScreen,
  stackWords,
} from '../../../src/renderer/src/tryit/MockScreen';

afterEach(cleanup);

const chest: OpenScreen = {
  pos: { x: 1, y: 1, z: 1 },
  block: 'minecraft:chest',
  displayName: 'Chest',
  spec: { kind: 'container', layout: 'chest', rows: 3, columns: 9, keepContents: false },
  origin: { elementId: 'minecraft:chest' },
};

const furnace: OpenScreen = {
  pos: { x: 2, y: 1, z: 1 },
  block: 'minecraft:furnace',
  displayName: 'Furnace',
  spec: { kind: 'machine', menu: 'furnace', power: 'fuel' },
  origin: { elementId: 'minecraft:furnace' },
};

const empty9 = (): (ScreenView['carried'] | null)[] => new Array(9).fill(null);

function chestArea() {
  const world = new SimWorld(4, 4, 4);
  const inventory = new SimInventory();
  const log: SimLog = { info: () => {}, onlyInMinecraft: () => {} };
  const screens = new ScreenInventories({ log, now: () => 0, world, inventory: () => inventory });
  world.set(chest.pos, { name: 'minecraft:chest', properties: {} });
  screens.opened({ pos: chest.pos, block: chest.block, size: 27 });
  return { world, inventory, screens };
}

describe('working screens (B1165)', () => {
  it('moves items in a chest through the simulation, without the "Mock-up" label', () => {
    const { inventory, screens } = chestArea();
    inventory.set(0, { id: 'minecraft:stone', count: 10 });
    const onClick = vi.fn((click: ScreenClick) => {
      screens.act(click);
      view.rerender(draw());
    });
    const draw = () => (
      <MockScreen
        screen={chest}
        onClose={() => {}}
        view={screens.view()}
        onClick={onClick}
        nameOf={(id) => (id === 'minecraft:stone' ? 'Stone' : id)}
      />
    );
    const view = render(draw());
    expect(screen.queryByTestId('tryit-screen-label')).toBeNull();
    expect(screen.getByTestId('tryit-screen').dataset.working).toBe('true');
    expect(screen.getAllByTestId('tryit-screen-slot')).toHaveLength(27);
    const hotbar = screen.getAllByTestId('tryit-screen-hotbar-slot');
    expect(hotbar).toHaveLength(9);
    expect(hotbar[0]?.getAttribute('aria-label')).toBe('Hotbar slot 1: 10 Stone');

    // Right-click takes half; the cursor says so.
    fireEvent.contextMenu(hotbar[0] as HTMLElement);
    expect(onClick).toHaveBeenLastCalledWith({
      where: 'hotbar',
      slot: 0,
      button: 'right',
      shift: false,
    });
    expect(screen.getByTestId('tryit-screen-carried').textContent).toContain('Holding 5 Stone');
    // Put down in the chest's fourth slot.
    fireEvent.click(screen.getAllByTestId('tryit-screen-slot')[3] as HTMLElement);
    const fourth = screen.getAllByTestId('tryit-screen-slot')[3] as HTMLElement;
    expect(fourth.dataset.item).toBe('minecraft:stone');
    expect(fourth.dataset.count).toBe('5');
    expect(fourth.textContent).toBe('S5');
    // Shift-click moves the hotbar's rest into the chest's first empty slot.
    fireEvent.click(screen.getAllByTestId('tryit-screen-hotbar-slot')[0] as HTMLElement, {
      shiftKey: true,
    });
    expect(screen.getAllByTestId('tryit-screen-slot')[3]?.dataset.count).toBe('10');
    expect(inventory.slots[0]).toBeNull();
  });

  it('draws a crafting grid with its result, and a cooker with its flame and arrow', () => {
    const onClick = vi.fn();
    const crafting: ScreenView = {
      kind: 'crafting',
      slots: ['minecraft:oak_planks', 'minecraft:oak_planks', null, 'minecraft:oak_planks']
        .concat(new Array(5).fill(null))
        .map((id) => (id === null ? null : { id: id as string, count: 1 })),
      result: { id: 'minecraft:crafting_table', count: 1 },
      hotbar: empty9(),
      carried: null,
      note: 'Reading recipes.',
    };
    const view = render(
      <MockScreen
        screen={{ ...chest, displayName: 'Crafting Table' }}
        onClose={() => {}}
        view={crafting}
        onClick={onClick}
      />,
    );
    expect(screen.getAllByTestId('tryit-screen-slot')).toHaveLength(10);
    const result = screen.getByRole('button', { name: /^Result: / });
    expect(result.getAttribute('aria-label')).toBe('Result: minecraft:crafting_table');
    fireEvent.click(result, { shiftKey: true });
    expect(onClick).toHaveBeenLastCalledWith({
      where: 'screen',
      slot: 'result',
      button: 'left',
      shift: true,
    });
    expect(screen.getByTestId('tryit-screen-note').textContent).toBe('Reading recipes.');

    const cooking: ScreenView = {
      kind: 'cooker',
      slots: [
        { id: 'minecraft:raw_iron', count: 7 },
        { id: 'minecraft:coal', count: 2 },
        { id: 'minecraft:iron_ingot', count: 1 },
      ],
      hotbar: empty9(),
      carried: null,
      lit: true,
      burn: 0.75,
      cook: 0.5,
    };
    view.rerender(
      <MockScreen screen={furnace} onClose={() => {}} view={cooking} onClick={onClick} />,
    );
    expect(screen.getByTestId('tryit-screen-flame').dataset.lit).toBe('true');
    expect(screen.getByTestId('tryit-screen-flame').dataset.value).toBe('75');
    expect(screen.getByTestId('tryit-screen-arrow').dataset.value).toBe('50');
    expect(screen.getByRole('button', { name: 'Output: minecraft:iron_ingot' })).toBeTruthy();
    expect(screen.queryByTestId('tryit-screen-note')).toBeNull();
  });

  it("draws a block's own project screen with the working slots' items", () => {
    const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;
    const project = {
      formatVersion: 1,
      name: 'Demo',
      targets: [target.id],
      plugins: [],
      settings: {},
      namespaces: [
        {
          name: 'demo',
          elements: [
            {
              id: 'demo:press_screen',
              kind: 'msm:screen',
              data: {
                format: 1,
                size: { width: 176, height: 166 },
                background: 'demo:gui/press',
                slots: [
                  { role: 'input', index: 0, x: 56, y: 17 },
                  { role: 'output', index: 2, x: 116, y: 35 },
                ],
              },
            },
          ],
          assets: [],
        },
      ],
    } as unknown as Project;
    const cooking: ScreenView = {
      kind: 'cooker',
      slots: [{ id: 'minecraft:wheat', count: 4 }, null, { id: 'minecraft:bread', count: 2 }],
      hotbar: empty9(),
      carried: null,
      lit: false,
      burn: 0,
      cook: 0,
    };
    render(
      <MockScreen
        screen={{ ...furnace, spec: { ...furnace.spec, ownScreen: 'demo:press_screen' } }}
        onClose={() => {}}
        project={project}
        target={target}
        vanilla={null}
        view={cooking}
        onClick={() => {}}
      />,
    );
    expect(screen.getByTestId('tryit-screen').getAttribute('data-screen')).toBe('own');
    expect(screen.queryByTestId('tryit-screen-label')).toBeNull();
    const output = screen.getByTestId('tryit-screen-own-drawing-slot-1');
    expect(output.querySelector('[data-item="minecraft:bread"]')?.getAttribute('data-count')).toBe(
      '2',
    );
    expect(screen.getAllByTestId('tryit-screen-slot')).toHaveLength(3);
  });

  it('stays the mock-up without a view or without onClick', () => {
    const view = render(<MockScreen screen={chest} onClose={() => {}} view={null} />);
    expect(screen.getByTestId('tryit-screen-label').textContent).toBe(MOCK_UP_LABEL);
    expect(screen.queryByTestId('tryit-screen-working')).toBeNull();
    const { screens } = chestArea();
    view.rerender(<MockScreen screen={chest} onClose={() => {}} view={screens.view()} />);
    expect(screen.getByTestId('tryit-screen-label').textContent).toBe(MOCK_UP_LABEL);
  });

  it("locks a working bag's own hotbar slot", () => {
    const bag: OpenBag = {
      item: 'demo:pouch',
      displayName: 'Pouch',
      spec: {
        kind: 'bag',
        layout: 'hopper',
        screen: 'hopper',
        rows: 1,
        columns: 5,
        open: 'use',
      },
      origin: { elementId: 'demo:pouch' },
    };
    const onClick = vi.fn();
    const hotbar = empty9();
    hotbar[2] = { id: 'demo:pouch', count: 1 };
    const view: ScreenView = {
      kind: 'bag',
      slots: new Array(5).fill(null),
      hotbar,
      carried: null,
    };
    const drawn = render(
      <BagScreen bag={bag} heldSlot={2} onClose={() => {}} view={view} onClick={onClick} />,
    );
    expect(screen.getByTestId('tryit-bag-screen').dataset.working).toBe('true');
    expect(screen.getAllByTestId('tryit-bag-slot')).toHaveLength(5);
    const own = screen.getAllByTestId('tryit-bag-hotbar-slot')[2] as HTMLButtonElement;
    expect(own.disabled).toBe(true);
    expect(own.getAttribute('aria-label')).toBe('Hotbar slot 3: demo:pouch (locked while open)');
    fireEvent.contextMenu(own);
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByTestId('tryit-bag-slot')[0] as HTMLElement);
    expect(onClick).toHaveBeenCalledWith({
      where: 'screen',
      slot: 0,
      button: 'left',
      shift: false,
    });
    // Without a view, the mock-up as before.
    drawn.rerender(<BagScreen bag={bag} heldSlot={2} onClose={() => {}} />);
    expect(screen.getByTestId('tryit-bag-screen').dataset.working).toBeUndefined();
    expect(screen.getAllByTestId('tryit-bag-own-slot')).toHaveLength(1);
  });

  it('says stacks in words and draws initials without a picture', () => {
    expect(stackWords({ id: 'minecraft:stone', count: 1 }, () => 'Stone')).toBe('Stone');
    expect(stackWords({ id: 'minecraft:stone', count: 12 }, () => 'Stone')).toBe('12 Stone');
    expect(initialsOf('Oak Planks')).toBe('OP');
    expect(initialsOf('minecraft:oak_planks')).toBe('OP');
    expect(initialsOf('Stone')).toBe('S');
  });
});
