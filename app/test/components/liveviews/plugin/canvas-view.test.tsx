// @vitest-environment happy-dom
/**
 * A canvas live view (ADR 0137 D12 `canvas`, B853), measured through the real worker bootstrap
 * (`node:vm` stand-in, as `plugins-protocol2.test.ts`): the canvas is handed over once, an edit
 * is drawn within 500 ms, frames move at most 30 a second while shown, none are asked for while
 * the window is hidden, and the newest edit is drawn when it is shown again.
 */

import type { Element, Project } from '@msm/plugin-api';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CanvasDriver } from '../../../../src/renderer/src/liveviews/plugin/canvas-driver';
import {
  type PluginLiveViewHost,
  setPluginLiveViews,
} from '../../../../src/renderer/src/liveviews/plugin-views';
import {
  createPluginWorker,
  type PluginWorker,
} from '../../../../src/renderer/src/plugins/sandbox/host';
import type { ResourceFolders } from '../../../../src/renderer/src/preview/model-chain';
import { PreviewPanel } from '../../../../src/renderer/src/preview/PreviewPanel';
import { vmWorkers } from '../../../helpers/plugins-fixtures';

const KIND = 'test:sign';

/** A version 2 plugin whose canvas live view writes each frame's message and time. */
const BUNDLE = `
defineMsmPlugin({
  id: 'test.canvas',
  apiVersion: '^1.31.0',
  contributes: {
    liveViews: [{
      kind: '${KIND}',
      mode: 'canvas',
      width: 64,
      height: 32,
      draw(input, canvas) {
        (globalThis.frames ??= []).push({ message: input.element.data.message, time: input.time, canvas });
      },
    }],
  },
});
`;

type Frame = { message: string; time: number; canvas: { width: number } };

const sign = (message: string): Element =>
  ({
    id: 'demo:board',
    kind: KIND,
    data: { message },
    formatVersion: 1,
    meta: {},
  }) as unknown as Element;

const project = {
  formatVersion: 1,
  name: 'Demo',
  namespaces: [{ name: 'demo', assets: [], elements: [] }],
  targets: [],
  plugins: [],
  settings: {},
} as unknown as Project;

let visibility: 'visible' | 'hidden' = 'visible';
const prototype = HTMLCanvasElement.prototype as unknown as {
  transferControlToOffscreen?: () => unknown;
};
const transfers: unknown[] = [];

beforeAll(async () => {
  // The view's lazy chunk is loaded first: its first transform can take seconds on a busy
  // machine, and the measure is of the repaint after an edit, not of loading the code.
  await import('../../../../src/renderer/src/liveviews/plugin/CanvasLiveView');
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
  // happy-dom has no OffscreenCanvas: the hand-over gives a plain stand-in the worker keeps.
  prototype.transferControlToOffscreen = function (this: HTMLCanvasElement) {
    const handed = { width: this.width, height: this.height };
    transfers.push(handed);
    return handed;
  };
});

afterAll(() => {
  delete prototype.transferControlToOffscreen;
});

afterEach(() => {
  cleanup();
  setPluginLiveViews(null);
  visibility = 'visible';
  transfers.length = 0;
});

function hostOver(worker: PluginWorker): PluginLiveViewHost {
  return {
    lower: async () => [],
    folderFor: () => undefined,
    folders: () => null,
    draw: (_pluginId, [kind, instance, input]) =>
      worker.call('liveViewDraw', [kind, instance, input, { settings: {}, language: 'en-GB' }]),
    handCanvas: (_pluginId, instance, nodeId, canvas) =>
      worker.handCanvas(instance, nodeId, canvas),
    viewChannel: () => {
      throw new Error('No views here.');
    },
    context: () => null,
    running: () => true,
    subscribe: () => () => undefined,
  };
}

function panel(element: Element) {
  return (
    <PreviewPanel
      project={project}
      element={element}
      previewKind={undefined}
      folders={{} as unknown as ResourceFolders}
      readProjectAsset={async () => null}
      vanilla={null}
      onSetup={vi.fn()}
    />
  );
}

async function started(): Promise<{ worker: PluginWorker; frames: () => Frame[] }> {
  const workers = vmWorkers();
  const worker = createPluginWorker(BUNDLE, { spawn: workers.spawn, heartbeat: false });
  await worker.ready;
  setPluginLiveViews({
    entries: [
      {
        kind: KIND,
        pluginId: 'test.canvas',
        pluginName: 'Signs',
        mode: 'canvas',
        byDefault: false,
        width: 64,
        height: 32,
      },
    ],
    host: hostOver(worker),
  });
  return { worker, frames: () => (workers.scope().frames as Frame[] | undefined) ?? [] };
}

describe('a canvas live view', () => {
  it('repaints within 500 ms of an edit (measured)', async () => {
    const { worker, frames } = await started();
    const view = render(panel(sign('Hello')));
    const canvas = await screen.findByTestId('live-canvas');
    expect(canvas.getAttribute('width')).toBe('64');
    await waitFor(() => expect(frames().some((frame) => frame.message === 'Hello')).toBe(true));
    // Handed over once, at the size the plugin named.
    expect(transfers).toEqual([{ width: 64, height: 32 }]);
    expect(frames()[0]?.canvas).toEqual({ width: 64, height: 32 });

    const times: number[] = [];
    for (const message of ['Welcome', 'Goodbye', 'Hello again']) {
      const edited = performance.now();
      view.rerender(panel(sign(message)));
      await waitFor(() => expect(frames().some((frame) => frame.message === message)).toBe(true), {
        interval: 5,
        timeout: 2000,
      });
      times.push(performance.now() - edited);
    }
    // The figure for the report.
    console.info(
      `canvas repaint after an edit: ${times.map((ms) => `${Math.round(ms)} ms`).join(', ')}`,
    );
    for (const ms of times) expect(ms).toBeLessThan(500);
    await waitFor(() => expect(canvas.dataset.drawn).toBe('newest'));
    worker.terminate();
  });

  it('moves at most 30 frames a second while shown and asks for none while hidden', async () => {
    const { worker, frames } = await started();
    const view = render(panel(sign('Tick')));
    await waitFor(() => expect(frames().length).toBeGreaterThan(3));
    // About a second of moving frames: never more than 30 a second.
    const from = frames().length;
    await new Promise((resolve) => setTimeout(resolve, 500));
    const moving = frames().length - from;
    expect(moving).toBeGreaterThan(3);
    expect(moving).toBeLessThanOrEqual(16);
    const times = frames().map((frame) => frame.time);
    expect([...times].sort((a, b) => a - b)).toEqual(times);

    await act(async () => {
      visibility = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await new Promise((resolve) => setTimeout(resolve, 80));
    const hidden = frames().length;
    view.rerender(panel(sign('Edited while hidden')));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(frames().length).toBe(hidden);

    await act(async () => {
      visibility = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() =>
      expect(frames().some((frame) => frame.message === 'Edited while hidden')).toBe(true),
    );
    worker.terminate();
  });
});

describe('the canvas driver', () => {
  it('stops moving frames after one fails, until the next edit', async () => {
    const draws: string[] = [];
    let fail = false;
    const driver = new CanvasDriver({
      draw: async (element) => {
        draws.push((element.data as { message: string }).message);
        if (fail) throw new Error('Broken.');
      },
      frameMs: 5,
      debounceMs: 1,
    });
    driver.setShown(true);
    fail = true;
    driver.setElement(sign('A'));
    await waitFor(() => expect(driver.state.error).toBe('Broken.'));
    const after = draws.length;
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(draws.length).toBe(after);
    fail = false;
    driver.setElement(sign('B'));
    await waitFor(() => expect(driver.state.drawn?.data).toEqual({ message: 'B' }));
    expect(driver.state.error).toBeNull();
    driver.dispose();
  });

  it('keeps one frame out at a time and draws the newest edit after it', async () => {
    let finish: (() => void) | null = null;
    const draws: string[] = [];
    const driver = new CanvasDriver({
      draw: (element) => {
        draws.push((element.data as { message: string }).message);
        return new Promise<void>((resolve) => {
          finish = resolve;
        });
      },
      moving: false,
      debounceMs: 1,
    });
    driver.setShown(true);
    driver.setElement(sign('A'));
    await waitFor(() => expect(draws).toEqual(['A']));
    driver.setElement(sign('B'));
    driver.setElement(sign('C'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(draws).toEqual(['A']);
    (finish as (() => void) | null)?.();
    await waitFor(() => expect(draws).toEqual(['A', 'C']));
    (finish as (() => void) | null)?.();
    await waitFor(() => expect(driver.state.drawn?.data).toEqual({ message: 'C' }));
    driver.dispose();
  });
});
