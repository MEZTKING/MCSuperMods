import { describe, expect, it, vi } from 'vitest';
import type { LooksSettings } from '../src/shared/platform';

/** A window's content width and zoom, and what was done to it. */
interface FakeWindow {
  width: number;
  zoom: number;
  handlers: Map<string, () => void>;
  loads: (() => void)[];
}

const windows: FakeWindow[] = [];

function electronWindow(fake: FakeWindow) {
  return {
    isDestroyed: () => false,
    getContentBounds: () => ({ x: 0, y: 0, width: fake.width, height: 900 }),
    on: (event: string, handler: () => void) => fake.handlers.set(event, handler),
    webContents: {
      isDestroyed: () => false,
      getZoomFactor: () => fake.zoom,
      setZoomFactor: (factor: number) => {
        fake.zoom = factor;
      },
      on: (event: string, handler: () => void) => {
        if (event === 'did-finish-load') fake.loads.push(handler);
      },
    },
  };
}

vi.mock('electron', () => ({
  BrowserWindow: {
    getFocusedWindow: () => (windows[0] === undefined ? null : electronWindow(windows[0])),
    getAllWindows: () => windows.map(electronWindow),
  },
}));

const { automaticSize, changeSize, registerZoom, stepSize, watchZoom, zoomFor } = await import(
  '../src/main/zoom'
);

describe('Size of everything: Automatic (ADR 0143 D11, B1051)', () => {
  it('is 100 % under 2,200 px wide, 110 % from 2,200 and 125 % from 3,000', () => {
    expect(automaticSize(1200)).toBe(100);
    expect(automaticSize(2199)).toBe(100);
    expect(automaticSize(2200)).toBe(110);
    expect(automaticSize(2560)).toBe(110);
    expect(automaticSize(2999)).toBe(110);
    expect(automaticSize(3000)).toBe(125);
    expect(automaticSize(3840)).toBe(125);
    expect(zoomFor('auto', 1920)).toBe(1);
    expect(zoomFor('auto', 2560)).toBe(1.1);
    expect(zoomFor('auto', 3840)).toBe(1.25);
  });

  it('gives a fixed size whatever the width', () => {
    for (const width of [800, 2560, 3840]) {
      expect(zoomFor(90, width)).toBe(0.9);
      expect(zoomFor(100, width)).toBe(1);
      expect(zoomFor(150, width)).toBe(1.5);
    }
  });
});

describe('View > Bigger, Smaller and Normal size', () => {
  it('step from the size shown now and stop at 90 % and 150 %', () => {
    expect(stepSize('auto', 'bigger', 1920)).toBe(110);
    expect(stepSize('auto', 'bigger', 2560)).toBe(125);
    expect(stepSize('auto', 'smaller', 1920)).toBe(90);
    expect(stepSize('auto', 'smaller', 3840)).toBe(110);
    expect(stepSize(110, 'bigger', 1920)).toBe(125);
    expect(stepSize(125, 'bigger', 1920)).toBe(150);
    expect(stepSize(150, 'bigger', 1920)).toBe(150);
    expect(stepSize(100, 'smaller', 1920)).toBe(90);
    expect(stepSize(90, 'smaller', 1920)).toBe(90);
  });

  it('Normal size is Automatic again', () => {
    for (const size of ['auto', 90, 125, 150] as const) {
      expect(stepSize(size, 'normal', 2560)).toBe('auto');
    }
  });
});

describe('the zoom in main', () => {
  it('follows the stored size, the window width and the View menu', async () => {
    const fake: FakeWindow = { width: 1920, zoom: 1, handlers: new Map(), loads: [] };
    windows.push(fake);
    let stored: LooksSettings = { size: 'auto' };
    const listeners: ((looks: LooksSettings) => void)[] = [];
    registerZoom({
      looksSettings: async () => stored,
      async set(patch) {
        if (patch.looks === undefined) return;
        stored = patch.looks;
        for (const listener of listeners) listener(stored);
      },
      onLooksChanged(listener) {
        listeners.push(listener);
        return () => {};
      },
    });
    await Promise.resolve();
    watchZoom(electronWindow(fake) as never);
    expect(fake.zoom).toBe(1);

    // A wider window at Automatic: 110 %, then 125 %; read again on resize, a move and a load.
    fake.width = 2560;
    fake.handlers.get('resize')?.();
    expect(fake.zoom).toBe(1.1);
    fake.width = 3200;
    fake.handlers.get('move')?.();
    expect(fake.zoom).toBe(1.25);
    fake.width = 2560;
    fake.zoom = 1;
    for (const load of fake.loads) load();
    expect(fake.zoom).toBe(1.1);

    // Bigger from Automatic on 2,560 px: 125 %, stored; Smaller: 110 %; Normal size: Automatic.
    await changeSize('bigger');
    expect(stored).toEqual({ size: 125 });
    expect(fake.zoom).toBe(1.25);
    await changeSize('smaller');
    await changeSize('smaller');
    expect(stored).toEqual({ size: 100 });
    expect(fake.zoom).toBe(1);
    await changeSize('normal');
    expect(stored).toEqual({ size: 'auto' });
    expect(fake.zoom).toBe(1.1);

    // A size chosen in Settings (written through the store) applies at once.
    for (const listener of listeners) listener({ size: 90 });
    expect(fake.zoom).toBe(0.9);
    windows.length = 0;
  });
});
