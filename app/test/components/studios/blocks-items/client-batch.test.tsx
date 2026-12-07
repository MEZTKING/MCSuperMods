// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The client batch in the blocks and items Studios (ADR 0142 D2 to D5, D8, D9; B1011): **What it
 * shows** with its toggles and warning, the machine recipe picture with every input and result
 * and chances, the Inventory section's screen picker and copy, the Fluid Studio's **Under the
 * surface**, the portal overlay with **Play**, and the Item Studio's particles in the hand and
 * trail. Each section follows its edits by itself and speaks in plain words.
 */
import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import { blockSlotCount } from '@msm/plugin-blocks-items';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pathSetter } from '../../../../src/renderer/src/studios/blocks-items/blocks-items-model';
import { DisplaySection } from '../../../../src/renderer/src/studios/blocks-items/DisplaySection';
import {
  displayWarning,
  withItemAdded,
} from '../../../../src/renderer/src/studios/blocks-items/display-model';
import {
  mixColours,
  UnderTheSurface,
  underSurfaceWords,
} from '../../../../src/renderer/src/studios/blocks-items/FluidPicture';
import { InventorySection } from '../../../../src/renderer/src/studios/blocks-items/InventorySection';
import { ItemParticlesSection } from '../../../../src/renderer/src/studios/blocks-items/ItemParticlesSection';
import { MachineRecipePicture } from '../../../../src/renderer/src/studios/blocks-items/MachineRecipePicture';
import {
  recipeOutputs,
  recipeSentence,
  withOutput,
  withOutputAdded,
} from '../../../../src/renderer/src/studios/blocks-items/machine-recipe-model';
import {
  PortalOverlaySection,
  withOverlayKind,
} from '../../../../src/renderer/src/studios/blocks-items/PortalOverlayPreview';
import { ScreenThumbnail } from '../../../../src/renderer/src/studios/blocks-items/ScreenThumbnail';
import { element } from '../../fixtures';
import { expectPlain } from '../../plain-sweep';

afterEach(cleanup);

const target = (builtInTargets[0] as (typeof builtInTargets)[number]).target;
const suggest = () => [];

function project(elements: Element[] = []): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: [target.id],
    plugins: [],
    settings: {},
    namespaces: [{ name: 'demo', elements, assets: [] }],
  };
}

/** Renders a section over element data it edits, reading the data back. */
function withData(
  start: Json,
  view: (data: Json, set: ReturnType<typeof pathSetter>) => React.ReactNode,
): () => Json {
  let current = start;
  function Host() {
    const [data, setData] = useState<Json>(start);
    current = data;
    const set = pathSetter(data, (pointer, value) => {
      setData((before) => {
        const next = structuredClone(before) as Json;
        const keys = pointer
          .split('/')
          .slice(1)
          .map((key) => key.replace(/~1/g, '/').replace(/~0/g, '~'));
        let node = next as Record<string, Json>;
        for (const key of keys.slice(0, -1)) {
          if (typeof node[key] !== 'object' || node[key] === null) node[key] = {};
          node = node[key] as Record<string, Json>;
        }
        const last = keys.at(-1) as string;
        if (value === undefined) delete node[last];
        else node[last] = value;
        return next;
      });
    });
    return <>{view(data, set)}</>;
  }
  render(<Host />);
  return () => current;
}

const block = (data: Json): Element => element('demo:shelf' as ResourceLocation, 'msm:block', data);
const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));

describe('What it shows', () => {
  it('counts slots, adds items up to nine and warns at 22 blocks for nine items', () => {
    expect(blockSlotCount({ components: { 'msm:container': {} } })).toBe(27);
    expect(
      blockSlotCount({ components: { 'msm:machine': { slots: { inputs: 2, outputs: 3 } } } }),
    ).toBe(6);
    // A machine without `slots` keeps the furnace's three whatever its power, as the runtime
    // does (the plugin's count; B1011's local copy said 2 here).
    expect(blockSlotCount({ components: { 'msm:machine': { power: 'redstone' } } })).toBe(3);
    expect(
      blockSlotCount({
        components: { 'msm:machine': { power: 'redstone', slots: { inputs: 1 } } },
      }),
    ).toBe(2);
    expect(blockSlotCount({})).toBeUndefined();
    let display: Json = {};
    for (let i = 0; i < 12; i += 1) display = withItemAdded(display);
    expect((display as { items: Json[] }).items).toHaveLength(9);
    expect(displayWarning(9, 200)).toBe('About 22 of these in view at once can slow the game.');
    expect(displayWarning(0, 200)).toBeUndefined();
  });

  it('plays the animation of the toggled state and shows the warning', () => {
    const data = {
      format: 1,
      components: {
        'msm:container': {},
        'msm:display': {
          items: Array.from({ length: 9 }, (_, slot) => ({ slot, offset: [0.5, 1.1, 0.5] })),
          model: {
            geometry: 'demo:block/shelf',
            texture: 'demo:block/shelf',
            animations: 'demo:block/shelf',
            play: { idle: 'idle', open: 'open', powered: 'spin' },
          },
        },
      },
    };
    const read = withData(data, (now, set) => (
      <DisplaySection
        project={project()}
        element={block(now)}
        target={target}
        problems={[]}
        set={set}
      />
    ));
    expect(screen.getByTestId('block-display-playing').textContent).toBe('The model plays idle.');
    click('block-display-toggle-powered');
    expect(screen.getByTestId('block-display-playing').textContent).toBe('The model plays spin.');
    click('block-display-toggle-open');
    expect(screen.getByTestId('block-display-playing').textContent).toBe('The model plays open.');
    expect(screen.getByTestId('block-display-warning').textContent).toBe(
      'About 22 of these in view at once can slow the game.',
    );
    expect(screen.getAllByTestId(/^block-display-picture-item-\d+$/)).toHaveLength(9);
    click('block-display-item-0-remove');
    const items =
      (read() as { components: Record<string, { items: Json[] }> }).components['msm:display']
        ?.items ?? [];
    expect(items).toHaveLength(8);
    expect(screen.getByTestId('block-display-warning').textContent).toBe(
      'About 25 of these in view at once can slow the game.',
    );
    expectPlain(screen.getByTestId('block-display'));
  });
});

describe('machine recipes', () => {
  it('reads both shapes and moves a row to several results with a chance', () => {
    const one = {
      ingredient: 'minecraft:iron_ore',
      count: 2,
      result: { id: 'minecraft:iron_ingot', count: 3 },
    };
    expect(recipeOutputs(one)).toEqual([{ id: 'minecraft:iron_ingot', count: 3, chance: 1 }]);
    const two = withOutput(withOutputAdded(one), 1, { id: 'minecraft:gravel', chance: 0.25 });
    expect(two).toEqual({
      ingredients: [{ ingredient: 'minecraft:iron_ore', count: 2 }],
      results: [
        { item: { id: 'minecraft:iron_ingot', count: 3 } },
        { item: 'minecraft:gravel', chance: 0.25 },
      ],
    });
    expect(recipeSentence(two)).toBe(
      '2 × minecraft:iron_ore make 3 × minecraft:iron_ingot and 1 × minecraft:gravel (25% of the time).',
    );
  });

  it('draws every input and result with chances and adds an input', () => {
    const onChange = vi.fn();
    render(
      <MachineRecipePicture
        entry={{
          ingredients: [
            { ingredient: 'minecraft:wheat', count: 3 },
            { ingredient: '#minecraft:logs' },
          ],
          results: [{ item: 'minecraft:bread' }, { item: 'minecraft:bowl', chance: 0.1 }],
        }}
        number={1}
        testId="block-machine-recipe-0"
        suggest={suggest}
        onChange={onChange}
      />,
    );
    expect(screen.getByTestId('block-machine-recipe-0-picture-input-0').textContent).toContain('3');
    expect(screen.getByTestId('block-machine-recipe-0-picture-input-1').textContent).toContain(
      'logs',
    );
    expect(screen.getByTestId('block-machine-recipe-0-picture-output-1').textContent).toContain(
      '10%',
    );
    click('block-machine-recipe-0-add-input');
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ ingredients: expect.arrayContaining([{ ingredient: '' }]) }),
    );
  });

  it('picks a project screen and shows its copy, and sets the slot counts', () => {
    const screenElement = element('demo:press_screen' as ResourceLocation, 'msm:screen', {
      size: { width: 176, height: 166 },
      slots: [
        { role: 'input', index: 0, x: 56, y: 17 },
        { role: 'input', index: 1, x: 74, y: 17 },
        { role: 'output', index: 2, x: 116, y: 35 },
      ],
    });
    const read = withData({ format: 1, components: { 'msm:machine': {} } }, (now, set) => (
      <InventorySection
        element={block(now)}
        target={target}
        problems={[]}
        suggest={suggest}
        set={set}
        replace={() => undefined}
        project={project([screenElement])}
      />
    ));
    fireEvent.change(screen.getByTestId('block-machine-screen-picker'), {
      target: { value: 'demo:press_screen' },
    });
    expect(screen.getByTestId('block-machine-screen-copy').textContent).toContain('3 slots');
    // The copy is the Screen Studio's drawing: the slots by role, the block's name as the title
    // and the player's inventory in its default place (8, 84 on the screen).
    const drawing = screen.getByTestId('block-machine-screen-copy-drawing');
    expect(drawing.tagName.toLowerCase()).toBe('svg');
    expect(
      screen.getByTestId('block-machine-screen-copy-drawing-slot-2').getAttribute('data-role'),
    ).toBe('output');
    expect(screen.getByTestId('block-machine-screen-copy-drawing-title').textContent).toBe('Shelf');
    const left = Number(drawing.getAttribute('data-left'));
    const top = Number(drawing.getAttribute('data-top'));
    const firstRow = screen.getByTestId('block-machine-screen-copy-drawing-inventory-0');
    expect([
      Number(firstRow.getAttribute('data-x')),
      Number(firstRow.getAttribute('data-y')),
    ]).toEqual([left + 8, top + 84]);
    // Still: nothing in the copy is a button to drag or choose.
    expect(drawing.querySelector('[role="button"]')).toBeNull();
    const inputs = screen.getByTestId('block-machine-inputs') as HTMLInputElement;
    fireEvent.change(inputs, { target: { value: '2' } });
    fireEvent.blur(inputs);
    expect((read() as { components: Record<string, Json> }).components['msm:machine']).toEqual({
      screen: 'demo:press_screen',
      slots: { inputs: 2 },
    });
  });
});

describe('Under the surface', () => {
  it('fades posts into the fluid’s own fog by its start and end', () => {
    render(
      <UnderTheSurface
        element={{ data: { behaves_like: 'water', fog: { colour: 0x204010, start: 1, end: 9 } } }}
      />,
    );
    const fog = (index: number) =>
      Number(
        screen.getByTestId(`fluid-under-surface-picture-post-${index}`).getAttribute('data-fog'),
      );
    expect(fog(0)).toBe(0);
    expect(fog(3)).toBeCloseTo(3 / 8);
    expect(fog(7)).toBe(1);
    expect(screen.getByTestId('fluid-under-surface-picture-words').textContent).toBe(
      'Its own fog: it starts 1 block away and hides everything from 9 blocks.',
    );
    expect(mixColours(0x000000, 0xffffff, 0.5)).toBe('#808080');
    expect(underSurfaceWords({ colour: 0, start: 0.25, end: 1, own: false })).toContain(
      'The same fog as the liquid it behaves like',
    );
  });
});

describe('portal overlay', () => {
  it('chooses its own overlay and plays the rise and fall by the target’s curve', () => {
    vi.useFakeTimers();
    try {
      const setOverlay = vi.fn();
      const { rerender } = render(
        <PortalOverlaySection
          overlay={undefined}
          target={target}
          problems={[]}
          suggest={suggest}
          setOverlay={setOverlay}
        />,
      );
      click('portal-overlay-kind-own');
      expect(setOverlay).toHaveBeenCalledWith(withOverlayKind('own'));
      rerender(
        <PortalOverlaySection
          overlay={{ tint: 0x22aa44, wobble: true }}
          target={target}
          problems={[]}
          suggest={suggest}
          setOverlay={setOverlay}
        />,
      );
      expect(screen.getByTestId('portal-overlay-words').textContent).toContain('the wobble');
      click('portal-overlay-play');
      const strength = () =>
        Number(screen.getByTestId('portal-overlay-preview').getAttribute('data-strength'));
      const run = (ticks: number) => {
        for (let i = 0; i < ticks; i += 1) {
          act(() => {
            vi.advanceTimersByTime(50);
          });
        }
      };
      expect(strength()).toBeCloseTo(0.0125);
      run(1);
      expect(strength()).toBeCloseTo(0.025);
      run(98);
      expect(strength()).toBeCloseTo(1);
      run(1);
      expect(strength()).toBeCloseTo(0.95);
      run(3);
      expect(strength()).toBeCloseTo(0.8);
      run(40);
      expect(screen.getByTestId('portal-overlay-play').textContent).toBe('Play');
      expectPlain(screen.getByTestId('portal-overlay'));
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Particles in the hand and Trail', () => {
  it('turns on held particles and a throwable’s trail, one edit each', () => {
    const read = withData({ format: 1, components: { 'msm:throwable': {} } }, (now, set) => (
      <ItemParticlesSection
        project={project()}
        data={now}
        target={target}
        problems={[]}
        suggest={suggest}
        set={set}
      />
    ));
    click('item-held-particles-on');
    click('item-trail-on');
    fireEvent.change(screen.getByTestId('item-held-particles-hand'), { target: { value: 'off' } });
    expect((read() as { components: Json }).components).toEqual({
      'msm:held_particles': { emitters: [{ particle: 'minecraft:flame', rate: 0.2 }], hand: 'off' },
      'msm:throwable': { trail: { particle: 'minecraft:flame', rate: 0.2 } },
    });
    expect(screen.getByTestId('item-held-particles-preview-words').textContent).toBe(
      'About 4 particles a second.',
    );
  });
});

describe('The screen copy', () => {
  it('draws the screen small, follows its edits and hides the inventory when the screen does', () => {
    const data = {
      size: { width: 176, height: 133 },
      background: 'demo:gui/crate',
      player_inventory: false,
      slots: [{ role: 'storage', index: 0, x: 8, y: 18 }],
    };
    const { rerender } = render(
      <ScreenThumbnail id="demo:crate_screen" data={data} target={target} width={120} />,
    );
    const frame = screen.getByTestId('screen-thumbnail-drawing-frame');
    expect(frame.style.width).toBe('120px');
    expect(screen.queryByTestId('screen-thumbnail-drawing-inventory')).toBeNull();
    const before = Number(
      screen.getByTestId('screen-thumbnail-drawing-slot-0').getAttribute('data-x'),
    );
    rerender(
      <ScreenThumbnail
        id="demo:crate_screen"
        data={{ ...data, slots: [{ role: 'storage', index: 0, x: 26, y: 18 }] }}
        target={target}
        width={120}
      />,
    );
    expect(
      Number(screen.getByTestId('screen-thumbnail-drawing-slot-0').getAttribute('data-x')),
    ).toBe(before + 18);
    expect(screen.getByTestId('screen-thumbnail').textContent).toContain('1 slot.');
  });
});
