/**
 * Software drawing in main (ADR 0147 D15 as amended by A14, B1159): the two switches go on only
 * with the setting on and before `ready`; the WebGL status is read only after a
 * `gpu-info-update`; the setting is sent with it; the relaunch channel takes `{ on }` and saves
 * before it restarts; the restart waits for the windows' unsaved-changes prompt.
 */

import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applySoftwareDrawing,
  createDrawingService,
  createRestart,
  type DrawingApp,
  drawingKind,
  SOFTWARE_DRAWING_SWITCHES,
  smokeDrawing,
} from '../../src/main/drawing';
import { createIpcHandlers } from '../../src/main/ipc';
import type { MainPlatform } from '../../src/main/platform/node-platform';
import { createSettingsStore, readSoftwareDrawingSync } from '../../src/main/platform/settings';
import { InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';

/** A fake `app`: `gpu-info-update` fires when the test says, the status reads what it sets. */
function fakeApp(webgl: string) {
  const listeners: (() => void)[] = [];
  const status = { webgl };
  const app = {
    on: vi.fn((event: string, listener: () => void) => {
      if (event === 'gpu-info-update') listeners.push(listener);
    }),
    getGPUFeatureStatus: vi.fn(() => ({ ...status })),
  };
  return {
    app: app as DrawingApp & typeof app,
    status,
    report() {
      for (const listener of listeners) listener();
    },
  };
}

describe('the switches at start', () => {
  it('appends both switches only with the setting on', () => {
    const on = { appendSwitch: vi.fn() };
    applySoftwareDrawing(true, on);
    expect(on.appendSwitch.mock.calls).toEqual([
      ['use-angle', 'swiftshader'],
      ['enable-unsafe-swiftshader'],
    ]);
    expect(SOFTWARE_DRAWING_SWITCHES).toHaveLength(2);
    const off = { appendSwitch: vi.fn() };
    applySoftwareDrawing(false, off);
    expect(off.appendSwitch).not.toHaveBeenCalled();
  });

  it('are appended in main before ready, from the setting read at once', async () => {
    const source = await readFile(new URL('../../src/main/index.ts', import.meta.url), 'utf8');
    const read = source.indexOf('readSoftwareDrawingSync(msmHome)');
    const apply = source.indexOf('applySoftwareDrawing(softwareDrawing, app.commandLine)');
    const ready = source.indexOf('app.whenReady()');
    expect(read).toBeGreaterThan(0);
    expect(apply).toBeGreaterThan(read);
    expect(ready).toBeGreaterThan(apply);
  });
});

describe('what main learns of WebGL', () => {
  it('names the drawing from the status and the setting (TQ14)', () => {
    expect(drawingKind(false, 'enabled')).toBe('graphics-card');
    expect(drawingKind(true, 'enabled')).toBe('software');
    expect(drawingKind(false, 'unavailable_software')).toBe('software-blocked');
    expect(drawingKind(true, 'unavailable_software')).toBe('software-blocked');
    expect(drawingKind(false, 'disabled_off')).toBe('blocked');
    expect(drawingKind(true, null)).toBe('unknown');
  });

  it('reads the status only after the first gpu-info-update, and sends the setting', async () => {
    const fake = fakeApp('disabled_off');
    const service = createDrawingService({
      app: fake.app,
      softwareDrawing: true,
      save: async () => {},
      restart: () => {},
    });
    expect(fake.app.on).toHaveBeenCalledWith('gpu-info-update', expect.any(Function));
    const pending = service.status();
    await Promise.resolve();
    // At `ready` the status reads `disabled_off` in every case: it is never read before.
    expect(fake.app.getGPUFeatureStatus).not.toHaveBeenCalled();
    fake.status.webgl = 'enabled';
    fake.report();
    expect(await pending).toEqual({ softwareDrawing: true, drawing: 'software' });
    fake.status.webgl = 'unavailable_software';
    fake.report();
    expect(await service.status()).toEqual({
      softwareDrawing: true,
      drawing: 'software-blocked',
    });
  });

  it('says unknown when no report came in time', async () => {
    const fake = fakeApp('enabled');
    const service = createDrawingService({
      app: fake.app,
      softwareDrawing: false,
      save: async () => {},
      restart: () => {},
      waitMs: 5,
    });
    expect(await service.status()).toEqual({ softwareDrawing: false, drawing: 'unknown' });
    expect(fake.app.getGPUFeatureStatus).not.toHaveBeenCalled();
  });

  it('gives the smoke run its line', async () => {
    const fake = fakeApp('disabled_off');
    const service = createDrawingService({
      app: fake.app,
      softwareDrawing: false,
      save: async () => {},
      restart: () => {},
    });
    fake.report();
    expect(await smokeDrawing(service, ['msm:v1:app:drawing'])).toEqual([
      'software drawing channels msm:v1:app:drawing; setting off, drawing blocked.',
    ]);
  });
});

describe('the relaunch channel', () => {
  it('validates its request and saves before it restarts', async () => {
    const schema = ipcContract[InvokeChannels.appSetSoftwareDrawing].request;
    expect(schema.safeParse({ on: true }).success).toBe(true);
    expect(schema.safeParse({ on: true, now: true }).success).toBe(false);
    expect(schema.safeParse(undefined).success).toBe(false);

    const order: string[] = [];
    const fake = fakeApp('disabled_off');
    const service = createDrawingService({
      app: fake.app,
      softwareDrawing: false,
      save: async (on) => {
        order.push(`save ${on}`);
      },
      restart: () => order.push('restart'),
    });
    const handlers = createIpcHandlers(
      {} as MainPlatform,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      undefined,
      service,
    );
    const id = InvokeChannels.appSetSoftwareDrawing;
    const handler = handlers[id] as (req: unknown, context: never) => Promise<unknown>;
    await handler(ipcContract[id].request.parse({ on: true }), {} as never);
    expect(order).toEqual(['save true', 'restart']);

    fake.report();
    const status = handlers[InvokeChannels.appDrawing] as (
      req: unknown,
      context: never,
    ) => Promise<unknown>;
    const answer = await status(undefined, {} as never);
    expect(ipcContract[InvokeChannels.appDrawing].response.parse(answer)).toEqual({
      softwareDrawing: false,
      drawing: 'blocked',
    });
  });

  it('does not restart when the setting cannot be saved', async () => {
    const restart = vi.fn();
    const service = createDrawingService({
      app: fakeApp('enabled').app,
      softwareDrawing: false,
      save: () => Promise.reject(new Error('disk full')),
      restart,
    });
    await expect(service.setSoftwareDrawing(true)).rejects.toThrow('disk full');
    expect(restart).not.toHaveBeenCalled();
  });

  it('is plainly unavailable without the service (older doubles)', async () => {
    const handlers = createIpcHandlers({} as MainPlatform, {} as never, {} as never, {} as never);
    const set = handlers[InvokeChannels.appSetSoftwareDrawing] as (
      req: unknown,
      context: never,
    ) => Promise<unknown>;
    await expect(set({ on: true }, {} as never)).rejects.toThrow('not available');
  });
});

describe('the restart', () => {
  it('closes the windows first, then relaunches and exits once they have closed', () => {
    const calls: string[] = [];
    const restart = createRestart({
      relaunch: () => calls.push('relaunch'),
      exit: (code) => calls.push(`exit ${code}`),
      closeWindows: () => calls.push('close'),
      hasWindows: () => true,
    });
    expect(restart.windowsClosed()).toBe(false);
    restart.request();
    expect(calls).toEqual(['close']);
    expect(restart.windowsClosed()).toBe(true);
    expect(calls).toEqual(['close', 'relaunch', 'exit 0']);
  });

  it('restarts at once without a window', () => {
    const calls: string[] = [];
    createRestart({
      relaunch: () => calls.push('relaunch'),
      exit: (code) => calls.push(`exit ${code}`),
      closeWindows: () => calls.push('close'),
      hasWindows: () => false,
    }).request();
    expect(calls).toEqual(['relaunch', 'exit 0']);
  });
});

describe('the setting', () => {
  let temp: string;
  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'msm-drawing-'));
  });
  afterEach(async () => {
    await rm(temp, { recursive: true, force: true });
  });

  it('is off by default, stored only when on and kept by other writes', async () => {
    const msmHome = join(temp, 'msm');
    const store = createSettingsStore({
      msmHome,
      installEnv: { platform: 'linux', home: join(temp, 'home') },
    });
    expect(readSoftwareDrawingSync(msmHome)).toBe(false);
    expect(await store.softwareDrawing()).toBe(false);
    await store.setSoftwareDrawing(true);
    expect(readSoftwareDrawingSync(msmHome)).toBe(true);
    expect(await store.softwareDrawing()).toBe(true);
    // The renderer's settings view does not carry it (main only).
    expect(await store.get()).not.toHaveProperty('softwareDrawing');
    await store.set({ looks: { size: 125 } });
    expect(await store.softwareDrawing()).toBe(true);
    await store.setSoftwareDrawing(false);
    const text = await readFile(join(msmHome, 'settings.json'), 'utf8');
    expect(text).not.toContain('softwareDrawing');
    expect(readSoftwareDrawingSync(msmHome)).toBe(false);
  });

  it('reads only an explicit true, and an unreadable file as off', async () => {
    const msmHome = join(temp, 'msm');
    await mkdir(msmHome, { recursive: true });
    await writeFile(join(msmHome, 'settings.json'), '{"softwareDrawing":"yes"}');
    expect(readSoftwareDrawingSync(msmHome)).toBe(false);
    await writeFile(join(msmHome, 'settings.json'), '{not json');
    expect(readSoftwareDrawingSync(msmHome)).toBe(false);
  });
});
