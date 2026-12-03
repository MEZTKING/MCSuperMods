/**
 * B851: the view kit's loop without React (a fake channel and clock), its structural sharing,
 * its limits (depth, size, links, pictures) and the canvas hand-over.
 */

import type { ViewNode } from '@msm/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import { SandboxError } from '../../../src/renderer/src/plugins/sandbox/host';
import { canvasSize, handOverCanvas } from '../../../src/renderer/src/plugins/views/canvas';
import type { ViewChannel } from '../../../src/renderer/src/plugins/views/channel';
import { shareUnchanged, ViewLoop } from '../../../src/renderer/src/plugins/views/events';
import {
  base64Bytes,
  checkPicture,
  checkTreeSize,
  httpsLink,
  refusedLine,
} from '../../../src/renderer/src/plugins/views/limits';
import { TINY_PNG } from './harness';

/** A channel answering from `answer`, one request at a time, with `running` switchable. */
function fakeChannel(
  answer: (method: 'render' | 'event', input: Record<string, unknown>) => unknown,
) {
  const requests: {
    method: 'render' | 'event';
    input: Record<string, unknown>;
    context: object;
  }[] = [];
  const listeners = new Set<() => void>();
  let running = true;
  let revision = 0;
  const reply = (method: 'render' | 'event', input: unknown, context: object) => {
    requests.push({ method, input: input as Record<string, unknown>, context });
    const out = answer(method, input as Record<string, unknown>);
    if (out instanceof Error) return Promise.reject(out);
    revision += 1;
    const update = { revision, tree: out as ViewNode };
    return Promise.resolve(method === 'render' ? update : { result: null, update });
  };
  const channel: ViewChannel = {
    render: (_instance, input, context) => reply('render', input, context),
    event: (_instance, input, context) => reply('event', input, context),
    handCanvas: vi.fn(),
    userAction: () => 'action-1',
    running: () => running,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    turnBackOn: async () => {
      running = true;
      for (const listener of listeners) listener();
    },
  };
  return {
    channel,
    requests,
    stop() {
      running = false;
      for (const listener of listeners) listener();
    },
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const column = (...texts: string[]): ViewNode =>
  ({ type: 'Column', children: texts.map((text) => ({ type: 'Text', text })) }) as ViewNode;

function loopOver(channel: ViewChannel, now?: () => number) {
  return new ViewLoop({
    channel,
    place: 'panel',
    initialState: { n: 0 },
    element: () => undefined,
    context: () =>
      ({ target: { id: 'mc-test' }, settings: {}, language: 'en', action: 'stale' }) as never,
    ...(now ? { now } : {}),
  });
}

describe('the view loop', () => {
  it('renders on start without a user action, and queues at most one render behind it', async () => {
    const fake = fakeChannel(() => column('Hello'));
    const loop = loopOver(fake.channel);
    loop.start();
    loop.rerender();
    loop.rerender();
    loop.rerender();
    await settle();
    await settle();
    expect(fake.requests.map((request) => request.method)).toEqual(['render', 'render']);
    expect(fake.requests[0]?.context).not.toHaveProperty('action');
    expect(fake.requests[0]?.input).toMatchObject({ place: 'panel', state: { n: 0 }, values: {} });
    expect(loop.snapshot.status).toEqual({ kind: 'shown' });
    expect(loop.snapshot.revision).toBe(2);
  });

  it('holds a change at once, coalesces queued changes of one field and keeps every click', async () => {
    const fake = fakeChannel(() => column('x'));
    const loop = loopOver(fake.channel);
    loop.start();
    loop.change('name', 'r');
    expect(loop.value('name', '')).toBe('r');
    loop.change('name', 'ru');
    loop.change('name', 'rub');
    loop.click('go');
    loop.click('go');
    await settle();
    await settle();
    const events = fake.requests.filter((request) => request.method === 'event');
    expect(events.map((request) => [request.input.nodeId, request.input.event])).toEqual([
      ['name', { type: 'change', value: 'rub' }],
      ['go', { type: 'click' }],
      ['go', { type: 'click' }],
    ]);
    expect(
      events.every((request) => (request.context as { action?: string }).action === 'action-1'),
    ).toBe(true);
  });

  it('keeps unchanged parts of the tree as the same objects', async () => {
    let second = false;
    const fake = fakeChannel(() => (second ? column('a', 'B') : column('a', 'b')));
    const loop = loopOver(fake.channel);
    loop.start();
    await settle();
    const first = loop.snapshot.tree as { children: object[] };
    second = true;
    loop.click('x');
    await settle();
    const next = loop.snapshot.tree as { children: object[] };
    expect(next).not.toBe(first);
    expect(next.children[0]).toBe(first.children[0]);
    expect(next.children[1]).not.toBe(first.children[1]);
  });

  it('decides "slow" by paint time: three updates in a row past 100 ms', async () => {
    let clock = 0;
    const fake = fakeChannel(() => column('x'));
    const loop = loopOver(fake.channel, () => clock);
    loop.start();
    await settle();
    for (let step = 1; step <= 3; step++) {
      clock += 150;
      loop.painted(loop.snapshot.revision);
      expect(loop.snapshot.slow).toBe(step === 3);
      loop.click('x');
      await settle();
    }
    clock += 150;
    loop.painted(loop.snapshot.revision);
    expect(loop.snapshot.slow).toBe(true);
    // A fast paint clears it.
    loop.click('x');
    await settle();
    clock += 5;
    loop.painted(loop.snapshot.revision);
    expect(loop.snapshot.slow).toBe(false);
  });

  it('is not slow for a big tree that paints fast (no node count)', async () => {
    let clock = 0;
    const many = column(...Array.from({ length: 1999 }, (_, index) => `Line ${index}`));
    const fake = fakeChannel(() => many);
    const loop = loopOver(fake.channel, () => clock);
    loop.start();
    for (let step = 0; step < 5; step++) {
      await settle();
      clock += 10;
      loop.painted(loop.snapshot.revision);
      loop.click('x');
    }
    expect(loop.snapshot.slow).toBe(false);
  });

  it('refuses a tree deeper than 32 levels with its code', async () => {
    let deep: ViewNode = { type: 'Text', text: 'bottom' } as ViewNode;
    for (let level = 0; level < 40; level++)
      deep = { type: 'Column', children: [deep] } as ViewNode;
    const fake = fakeChannel(() => deep);
    const loop = loopOver(fake.channel);
    loop.start();
    await settle();
    expect(loop.snapshot.status).toMatchObject({ kind: 'refused', code: 'plugin.too-large' });
  });

  it('shows stopped when the plugin stops or crashes, and draws afresh when turned back on', async () => {
    let crash = false;
    const fake = fakeChannel(() =>
      crash ? new SandboxError('plugin.crashed', 'It stopped.') : column('x'),
    );
    const loop = loopOver(fake.channel);
    loop.start();
    loop.change('name', 'kept');
    await settle();
    await settle();
    crash = true;
    loop.click('x');
    await settle();
    expect(loop.snapshot.status).toEqual({ kind: 'stopped' });
    crash = false;
    const instance = loop.instance;
    await loop.turnBackOn();
    await settle();
    expect(loop.snapshot.status).toEqual({ kind: 'shown' });
    expect(loop.instance).not.toBe(instance);
    expect(loop.value('name', '')).toBe('kept');
    fake.stop();
    expect(loop.snapshot.status).toEqual({ kind: 'stopped' });
  });

  it('turns a refused event into a line and a fresh whole tree', async () => {
    let refuse = false;
    const fake = fakeChannel((method) =>
      refuse && method === 'event'
        ? new SandboxError('plugin.permission-denied', 'It may not change other things.')
        : column('x'),
    );
    const loop = loopOver(fake.channel);
    loop.start();
    await settle();
    refuse = true;
    const instance = loop.instance;
    loop.click('x');
    await settle();
    await settle();
    expect(loop.snapshot.status).toEqual({ kind: 'shown' });
    expect(loop.instance).not.toBe(instance);
    expect(fake.requests.at(-1)?.method).toBe('render');
    // The notice is cleared by the fresh tree; the line was set in between.
    expect(loop.snapshot.notice).toBeNull();
  });

  it('drops answers after it is disposed', async () => {
    const fake = fakeChannel(() => column('x'));
    const loop = loopOver(fake.channel);
    const listener = vi.fn();
    loop.subscribe(listener);
    loop.start();
    loop.dispose();
    await settle();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('structural sharing', () => {
  it('returns the previous object for deep-equal parts', () => {
    const previous = { a: [1, { b: 2 }], c: 'x' };
    expect(shareUnchanged(previous, { a: [1, { b: 2 }], c: 'x' })).toBe(previous);
    const next = shareUnchanged(previous, { a: [1, { b: 2 }], c: 'y' });
    expect(next).not.toBe(previous);
    expect(next.a).toBe(previous.a);
    expect(shareUnchanged(previous, { a: [1, { b: 2 }] })).not.toBe(previous);
  });
});

describe('the limits', () => {
  it('refuses a tree over 256 KB', () => {
    const big = column(...Array.from({ length: 100 }, () => 'x'.repeat(3000)));
    expect(() => checkTreeSize(big)).toThrowError(
      expect.objectContaining({ code: 'plugin.too-large' }),
    );
    expect(() => checkTreeSize(column('small'))).not.toThrow();
  });

  it('opens https: pages only', () => {
    expect(httpsLink('https://example.com/a')?.hostname).toBe('example.com');
    for (const href of [
      'javascript:alert(1)',
      'data:text/html,x',
      'http://example.com',
      'https://u:p@example.com',
      'file:///etc/passwd',
      'msm-app://x',
      42,
      'not a url',
    ]) {
      expect(httpsLink(href), String(href)).toBeNull();
    }
  });

  it('shows a picture only when it is a small PNG, from a data: URL made again', () => {
    const bytes = base64Bytes(TINY_PNG) as Uint8Array;
    expect(checkPicture(bytes)).toEqual({
      ok: true,
      url: `data:image/png;base64,${TINY_PNG}`,
      width: 1,
      height: 1,
    });
    expect(checkPicture(new TextEncoder().encode('<svg onload="x()"/>'))).toMatchObject({
      ok: false,
    });
    expect(checkPicture(new Uint8Array(70 * 1024))).toMatchObject({
      ok: false,
      reason: 'It is over 64 KB.',
    });
    const wide = bytes.slice();
    new DataView(wide.buffer).setUint32(16, 5000);
    expect(checkPicture(wide)).toMatchObject({
      ok: false,
      reason: 'It is larger than 2048 by 2048 pixels.',
    });
    expect(base64Bytes('A'.repeat(200_000))).toBeNull();
    expect(base64Bytes('***')).toBeNull();
  });

  it('says plainly why a view was not shown', () => {
    expect(refusedLine('Tools', 'It is too large.')).toBe(
      'MCSuperMods did not show this screen from Tools. It is too large.',
    );
  });
});

describe('the canvas', () => {
  it('is at most 1024 by 1024, at least 1 by 1', () => {
    expect(canvasSize({ width: 5000, height: -3 })).toEqual({ width: 1024, height: 1 });
    expect(canvasSize({ width: 'x' })).toEqual({ width: 1, height: 1 });
    expect(canvasSize({ width: 300.7, height: 200 })).toEqual({ width: 300, height: 200 });
  });

  it('is handed over once by transferControlToOffscreen, or not at all', () => {
    const hand = vi.fn();
    expect(handOverCanvas({}, hand)).toBe(false);
    expect(handOverCanvas({ transferControlToOffscreen: () => 'offscreen' }, hand)).toBe(true);
    expect(hand).toHaveBeenCalledWith('offscreen');
    expect(
      handOverCanvas(
        {
          transferControlToOffscreen: () => {
            throw new Error('already handed over');
          },
        },
        hand,
      ),
    ).toBe(false);
  });
});
