// @vitest-environment happy-dom
/**
 * B906: the structure preview's **Run its redstone** (F8): off by default, shown only for a
 * building with redstone; a lever and lamp run in the view; a click on a lever in the view
 * switches it; an edit of a repeater's delay is heard in the next run, with the switched lever
 * kept; a plate is stood on from the list; the readout and the words are plain.
 */
import type { Element } from '@msm/core';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResourceFolders } from '../../../../../src/renderer/src/preview/model-chain';
import { PreviewPanel } from '../../../../../src/renderer/src/preview/PreviewPanel';
import RedstoneRunView from '../../../../../src/renderer/src/preview/RedstoneRunView';
import type { Pos } from '../../../../../src/renderer/src/studios/structures/redstone-model';
import { expectPlain } from '../../../plain-sweep';
import {
  facts,
  ID,
  leverAndLamp,
  leverRepeaterLamp,
  noRedstone,
  plateAndLamp,
  projectOf,
} from './builds';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const folders: ResourceFolders = {
  atlases: 'atlases',
  block_definition: 'blockstates',
  font: 'font',
  item_definition: 'items',
  lang: 'lang',
  model: 'models',
  sounds_file: 'sounds.json',
  textures: 'textures',
};

const elementOf = (data: unknown): Element =>
  ({ id: ID, kind: 'minecraft:structure_template', data }) as unknown as Element;

function renderPanel(data: unknown) {
  const element = elementOf(data);
  return render(
    <PreviewPanel
      project={projectOf(data as never)}
      element={element}
      previewKind="structure"
      folders={folders}
      readProjectAsset={async () => null}
      vanilla={null}
      onSetup={() => {}}
      webgl={false}
    />,
  );
}

interface Readout {
  tick: number;
  parts: Record<string, string>;
  strengths: Record<string, number>;
  links: { source: string; reaches: string[] }[];
}

const readout = (): Readout =>
  JSON.parse(screen.getByTestId('structure-run-state').textContent ?? '{}') as Readout;

const lampLit = (at: string): boolean => readout().parts[at]?.includes('lit=true') === true;

const step = (times = 1) => {
  for (let i = 0; i < times; i++) fireEvent.click(screen.getByTestId('structure-run-step'));
};

describe('Run its redstone', () => {
  it('shows no button for a building without redstone', async () => {
    renderPanel(noRedstone());
    // The lazy view has loaded and chose to show only the preview.
    await screen.findByText(/Preview unavailable/);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByTestId('structure-run-redstone')).toBeNull();
  });

  it('runs a lever and a lamp: off by default, the lamp lit once the lever is used', async () => {
    renderPanel(leverAndLamp());
    const button = await screen.findByTestId('structure-run-redstone');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByTestId('structure-run')).toBeNull();
    fireEvent.click(button);
    await screen.findByTestId('structure-run');
    fireEvent.click(screen.getByTestId('structure-run-play'));
    expect(lampLit('3,1,0')).toBe(false);
    expect(screen.getByTestId('structure-run-no-webgl')).toBeTruthy();
    fireEvent.click(screen.getByTestId('structure-run-use-0-1-0'));
    step();
    expect(lampLit('3,1,0')).toBe(true);
    expect(readout().strengths['1,1,0']).toBe(15);
    expect(readout().strengths['2,1,0']).toBe(14);
    expect(screen.getByTestId('structure-run-use-0-1-0').textContent).toBe(
      'Switch the lever at 0, 1, 0 (on)',
    );
    expect(screen.getByTestId('structure-run-lines').textContent).toMatch(/lever is switched on/);
    await waitFor(() => expect(readout().links).toEqual([{ source: '0,1,0', reaches: ['3,1,0'] }]));
    expectPlain(screen.getByTestId('structure-run'));
    // Off again: the usual preview comes back.
    fireEvent.click(screen.getByTestId('structure-run-redstone'));
    expect(screen.queryByTestId('structure-run')).toBeNull();
  });

  it('plays by itself, 20 ticks a second, until paused', async () => {
    vi.useFakeTimers();
    renderPanel(leverAndLamp());
    await vi.waitFor(() => screen.getByTestId('structure-run-redstone'));
    fireEvent.click(screen.getByTestId('structure-run-redstone'));
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(readout().tick).toBe(10);
    fireEvent.click(screen.getByTestId('structure-run-play'));
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(readout().tick).toBe(10);
    expect(screen.getByTestId('structure-run-tick').textContent).toBe('Tick 10');
  });

  it('switches a lever clicked in the view', async () => {
    const data = leverAndLamp();
    const pickAt = vi.fn((x: number): Pos | null => (x < 50 ? [0, 1, 0] : [0, 0, 0]));
    render(
      <RedstoneRunView
        project={projectOf(data)}
        element={elementOf(data)}
        facts={facts}
        still={<p>The usual preview</p>}
        webgl={false}
        folders={folders}
        readProjectAsset={async () => null}
        vanilla={null}
        pickAt={pickAt}
        autoPlay={false}
      />,
    );
    expect(screen.getByText('The usual preview')).toBeTruthy();
    fireEvent.click(screen.getByTestId('structure-run-redstone'));
    const view = screen.getByTestId('structure-run-view');
    // A click on the stone under it does nothing.
    fireEvent.pointerDown(view, { clientX: 80, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(view, { clientX: 80, clientY: 10, pointerId: 1 });
    expect(readout().parts['0,1,0']).toContain('powered=false');
    // A click on the lever switches it; the lamp lights.
    fireEvent.pointerDown(view, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(view, { clientX: 10, clientY: 10, pointerId: 1 });
    expect(pickAt).toHaveBeenCalledTimes(2);
    expect(readout().parts['0,1,0']).toContain('powered=true');
    step();
    expect(lampLit('3,1,0')).toBe(true);
    // A drag turns the view and uses nothing.
    fireEvent.pointerDown(view, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(view, { clientX: 60, clientY: 30, pointerId: 1 });
    fireEvent.pointerUp(view, { clientX: 60, clientY: 30, pointerId: 1 });
    expect(pickAt).toHaveBeenCalledTimes(2);
    expect(readout().parts['0,1,0']).toContain('powered=true');
  });

  it('hears an edit of a repeater’s delay in the next run, keeping the switched lever', async () => {
    const props = (data: unknown) => ({
      project: projectOf(data as never),
      element: elementOf(data),
      facts,
      still: <p>The usual preview</p>,
      webgl: false,
      folders,
      readProjectAsset: async () => null,
      vanilla: null,
      autoPlay: false,
    });
    const view = render(<RedstoneRunView {...props(leverRepeaterLamp(1))} />);
    fireEvent.click(screen.getByTestId('structure-run-redstone'));
    fireEvent.click(screen.getByTestId('structure-run-use-0-1-0'));
    const ticksToLight = (): number => {
      for (let tick = 0; tick <= 30; tick++) {
        if (lampLit('4,1,0')) return tick;
        step();
      }
      return -1;
    };
    const fast = ticksToLight();
    expect(fast).toBeGreaterThan(0);

    // The delay set to 4 in the Studio: the run is made again within 150 ms.
    view.rerender(<RedstoneRunView {...props(leverRepeaterLamp(4))} />);
    await waitFor(() => expect(readout().tick).toBe(0), { timeout: 150 });
    expect(readout().parts['2,1,0']).toContain('delay=4');
    // The lever switched before still stands, so it is still on: the signal travels again.
    expect(readout().parts['0,1,0']).toContain('powered=true');
    const slow = ticksToLight();
    expect(slow - fast).toBe(facts.timing.repeater[4] - facts.timing.repeater[1]);
  });

  it('stands on a plate from the list', async () => {
    renderPanel(plateAndLamp());
    fireEvent.click(await screen.findByTestId('structure-run-redstone'));
    await screen.findByTestId('structure-run');
    fireEvent.click(screen.getByTestId('structure-run-play'));
    const plate = screen.getByTestId('structure-run-use-0-1-0');
    expect(plate.textContent).toBe('Stand on the stone pressure plate at 0, 1, 0');
    fireEvent.click(plate);
    step(3);
    expect(lampLit('2,1,0')).toBe(true);
    expect(screen.getByTestId('structure-run-use-0-1-0').textContent).toBe(
      'Step off the stone pressure plate at 0, 1, 0',
    );
  });

  it('says a building bigger than Try it’s area does not run', async () => {
    renderPanel({
      size: [60, 2, 1],
      palette: ['minecraft:lever[face=floor,facing=east,powered=false]'],
      blocks: [[0, 0, 0, 0]],
    });
    const sentence = await screen.findByTestId('structure-run-too-big');
    expect(sentence.textContent).toMatch(/bigger than Try it's area/);
    expect(screen.queryByTestId('structure-run-redstone')).toBeNull();
  });
});
