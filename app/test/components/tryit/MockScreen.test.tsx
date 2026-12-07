// @vitest-environment happy-dom
import type { Project } from '@msm/core';
import type { OpenScreen, ScreenSpec } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MOCK_UP_LABEL,
  MockScreen,
  screenItemsOf,
  screenWords,
} from '../../../src/renderer/src/tryit/MockScreen';
import { expectPlain } from '../plain-sweep';

afterEach(cleanup);

const open = (spec: ScreenSpec): OpenScreen => ({
  pos: { x: 1, y: 0, z: 1 },
  block: 'demo:crate',
  displayName: 'Crate',
  spec,
  origin: { elementId: 'demo:crate' },
});

describe('mock-up screens', () => {
  it('draws a container by its rows and columns, labelled "Mock-up"', () => {
    render(
      <MockScreen
        screen={open({
          kind: 'container',
          layout: 'chest',
          rows: 2,
          columns: 9,
          keepContents: false,
        })}
        onClose={() => {}}
      />,
    );
    expect(screen.getByTestId('tryit-screen-label').textContent).toBe(MOCK_UP_LABEL);
    expect(screen.getByTestId('tryit-screen-title').textContent).toBe('Crate');
    expect(screen.getAllByTestId('tryit-screen-slot')).toHaveLength(18);
    expect(screen.getByTestId('tryit-screen').textContent).toContain('chest screen, 2 rows of 9');
  });

  it('draws hoppers, dispensers and shulker boxes by their layout', () => {
    expect(
      screenWords(
        open({ kind: 'container', layout: 'hopper', rows: 1, columns: 5, keepContents: false }),
      ),
    ).toBe('hopper screen');
    expect(
      screenWords(
        open({ kind: 'container', layout: 'chest', rows: 3, columns: 9, keepContents: true }),
      ),
    ).toBe('shulker box screen, 3 rows of 9');
    render(
      <MockScreen
        screen={open({
          kind: 'container',
          layout: 'dispenser',
          rows: 3,
          columns: 3,
          keepContents: false,
        })}
        onClose={() => {}}
      />,
    );
    expect(screen.getAllByTestId('tryit-screen-slot')).toHaveLength(9);
  });

  it("draws a machine by the furnace's three slots", () => {
    render(
      <MockScreen
        screen={open({ kind: 'machine', menu: 'smoker', power: 'redstone' })}
        onClose={() => {}}
      />,
    );
    const slots = screen.getAllByTestId('tryit-screen-slot');
    expect(slots.map((slot) => slot.getAttribute('aria-label'))).toEqual([
      'Input',
      'Fuel (not used)',
      'Output',
    ]);
    expect(screen.getByTestId('tryit-screen').textContent).toContain('smoker screen');
  });

  it('closes with Close, Esc and E', () => {
    const onClose = vi.fn();
    render(
      <MockScreen
        screen={open({ kind: 'machine', menu: 'furnace', power: 'fuel' })}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByTestId('tryit-screen-close'));
    fireEvent.keyDown(screen.getByTestId('tryit-screen'), { key: 'Escape' });
    fireEvent.keyDown(screen.getByTestId('tryit-screen'), { key: 'e', code: 'KeyE' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('draws a project screen as the Screen Studio draws it, with the block’s items', () => {
    const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;
    const project: Project = {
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
                  { role: 'output', index: 1, x: 116, y: 35 },
                ],
              },
            },
          ],
          assets: [],
        },
      ],
    } as unknown as Project;
    const items = screenItemsOf({ Items: [{ Slot: 1, id: 'minecraft:bread', count: 3 }] });
    expect(items).toEqual([{ slot: 1, id: 'minecraft:bread', count: 3 }]);
    render(
      <MockScreen
        screen={open({
          kind: 'machine',
          menu: 'furnace',
          power: 'fuel',
          ownScreen: 'demo:press_screen',
        })}
        onClose={() => {}}
        project={project}
        target={target}
        vanilla={null}
        items={items}
      />,
    );
    const own = screen.getByTestId('tryit-screen-own');
    expect(own.getAttribute('data-screen-id')).toBe('demo:press_screen');
    expect(screen.getByTestId('tryit-screen').getAttribute('data-screen')).toBe('own');
    // The Screen Studio's drawing, placed as the runtime places it: (960 - 176) / 2 + 56 across.
    const input = screen.getByTestId('tryit-screen-own-drawing-slot-0');
    expect(input.getAttribute('data-role')).toBe('input');
    expect(input.getAttribute('data-x')).toBe(String(Math.trunc((960 - 176) / 2) + 56));
    // The item the simulation keeps in slot 1 is drawn in the output slot; none in the input.
    const output = screen.getByTestId('tryit-screen-own-drawing-slot-1');
    expect(output.querySelector('[data-item="minecraft:bread"]')?.getAttribute('data-count')).toBe(
      '3',
    );
    expect(input.querySelector('[data-item]')).toBeNull();
    expect(screen.getByTestId('tryit-screen-own-drawing-title').textContent).toBe('Crate');
    expect(screen.queryAllByTestId('tryit-screen-slot')).toHaveLength(0);
    expect(screen.getByTestId('tryit-screen').textContent).toContain(
      'Your screen “Press screen”, drawn as the game draws it.',
    );
    expectPlain(screen.getByTestId('tryit-screen'));
  });

  it('keeps the standard slots and says so when the screen is not in the project', () => {
    render(
      <MockScreen
        screen={open({
          kind: 'container',
          layout: 'chest',
          rows: 1,
          columns: 9,
          keepContents: false,
          ownScreen: 'demo:gone',
        })}
        onClose={() => {}}
        project={null}
      />,
    );
    expect(screen.getByTestId('tryit-screen-own').textContent).toContain('demo:gone');
    expect(screen.getAllByTestId('tryit-screen-slot')).toHaveLength(9);
  });
});
