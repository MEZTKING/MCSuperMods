/**
 * Protocol 2 in the sandbox (ADR 0137 D3, D4, D7; B842): the plugin's calls to the host,
 * checked in the host against the permissions granted, the request in flight, the sizes and
 * the user action, and counted when refused; the idle heartbeat; canvas handovers; view trees
 * as path patches with field values held by the host; the plugin's words at start. The
 * `node:vm` stand-in runs the real bootstrap; the CSP is an e2e matter.
 */

import { describe, expect, it } from 'vitest';
import {
  type GrantedPermissions,
  NO_PERMISSIONS,
  PermissionLog,
} from '../src/renderer/src/plugins/host-services/permissions';
import type { WorkerLike } from '../src/renderer/src/plugins/sandbox/host';
import {
  BUSY_MESSAGE,
  createPluginWorker,
  HOST_CALLS_IN_FLIGHT,
  HostCallError,
  type HostCallHandler,
} from '../src/renderer/src/plugins/sandbox/host';
import { applyViewUpdate, ViewSession } from '../src/renderer/src/plugins/sandbox/view-tree';
import { vmWorkers } from './helpers/plugins-fixtures';

const context = (extra: Record<string, unknown> = {}) => ({
  target: { id: 'mc-test' },
  settings: {},
  language: 'en',
  ...extra,
});

const grant = (codes: string[], hosts: string[] = []): GrantedPermissions =>
  ({ codes: new Set(codes), hosts: new Set(hosts) }) as GrantedPermissions;

/** A version 2 plugin bundle whose `commands` are given as source. */
const bundle = (commands: string, more = '') => `
defineMsmPlugin({
  id: 'test.proto',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [${commands}],
    ${more}
  },
});
`;

const codeOf = `async (attempt) => { try { return { ok: await attempt() }; } catch (error) { return { code: error.code, message: error.message }; } }`;

describe('protocol 2: the plugin calls the host', () => {
  it('refuses a call without its permission, with its code, and counts it', async () => {
    const log = new PermissionLog();
    const asked: string[] = [];
    const worker = createPluginWorker(
      bundle(
        `{ id: 'test.info', title: 'Info', run: (ctx) => (${codeOf})(() => ctx.project.info()) }`,
      ),
      {
        spawn: vmWorkers().spawn,
        log,
        heartbeat: false,
        hostCalls: async ({ name }) => {
          asked.push(name);
          return { name: 'never' };
        },
      },
    );
    await worker.ready;
    expect(await worker.call('command', ['test.info', context()])).toEqual({
      code: 'plugin.permission-denied',
      message: expect.stringContaining('project:read'),
    });
    expect(asked).toEqual([]);
    expect(log.count('plugin.permission-denied')).toBe(1);
    expect(log.recent[0]).toMatchObject({ name: 'project.info', code: 'plugin.permission-denied' });
    worker.terminate();
  });

  it('answers a granted call through the host services, and passes their codes on', async () => {
    const worker = createPluginWorker(
      bundle(`
        { id: 'test.info', title: 'Info', run: async (ctx) => (await ctx.project.info()).name },
        { id: 'test.fail', title: 'Fail', run: (ctx) => (${codeOf})(() => ctx.project.list()) },
      `),
      {
        spawn: vmWorkers().spawn,
        granted: grant(['project:read']),
        heartbeat: false,
        hostCalls: async ({ name }) => {
          if (name === 'project.list')
            throw new HostCallError('plugin.unavailable', 'No mod is open.');
          return { name: 'Demo mod' };
        },
      },
    );
    await worker.ready;
    expect(await worker.call('command', ['test.info', context()])).toBe('Demo mod');
    expect(await worker.call('command', ['test.fail', context()])).toEqual({
      code: 'plugin.unavailable',
      message: 'No mod is open.',
    });
    worker.terminate();
  });

  it('refuses a call outside a request in flight (plugin.bad-request)', async () => {
    const log = new PermissionLog();
    const worker = createPluginWorker(
      bundle(`
        { id: 'test.keep', title: 'Keep', run: (ctx) => { globalThis.kept = ctx; return 1; } },
        { id: 'test.late', title: 'Late', run: () => (${codeOf})(() => globalThis.kept.storage.keys()) },
      `),
      {
        spawn: vmWorkers().spawn,
        granted: grant(['storage']),
        log,
        heartbeat: false,
        hostCalls: async () => [],
      },
    );
    await worker.ready;
    await worker.call('command', ['test.keep', context()]);
    expect(await worker.call('command', ['test.late', context()])).toMatchObject({
      code: 'plugin.bad-request',
    });
    expect(log.count('plugin.bad-request')).toBe(1);
    worker.terminate();
  });

  it('refuses a call over its size, and copies outside a user action', async () => {
    const log = new PermissionLog();
    const worker = createPluginWorker(
      bundle(`
        { id: 'test.big', title: 'Big', run: (ctx) => (${codeOf})(() => ctx.project.get(['x'.repeat(300 * 1024)])) },
        { id: 'test.copy', title: 'Copy', run: (ctx) => (${codeOf})(() => ctx.copyText('hello')) },
      `),
      {
        spawn: vmWorkers().spawn,
        granted: grant(['project:read', 'clipboard:write']),
        log,
        heartbeat: false,
        hostCalls: async () => null,
      },
    );
    await worker.ready;
    expect(await worker.call('command', ['test.big', context()])).toMatchObject({
      code: 'plugin.too-large',
    });
    expect(await worker.call('command', ['test.copy', context()])).toMatchObject({
      code: 'plugin.permission-denied',
    });
    expect(
      await worker.call('command', ['test.copy', context({ action: 'a1' })]),
    ).not.toHaveProperty('code');
    expect(log.count()).toBe(2);
    worker.terminate();
  });

  it('refuses a fetch to a host it was not granted, or over http', async () => {
    const worker = createPluginWorker(
      bundle(`
        { id: 'test.fetch', title: 'Fetch', run: async (ctx) => {
          const urls = ['https://api.example.com/a', 'https://other.example.com/a',
            'http://api.example.com/a', 'https://user:pw@api.example.com/a'];
          const out = [];
          for (const url of urls) out.push(((await (${codeOf})(() => ctx.fetch({ url }))).code) ?? 'ok');
          return out;
        } },
      `),
      {
        spawn: vmWorkers().spawn,
        granted: grant(['network'], ['api.example.com']),
        heartbeat: false,
        hostCalls: async () => ({ status: 200, headers: {}, body: new Uint8Array([1]) }),
      },
    );
    await worker.ready;
    expect(await worker.call('command', ['test.fetch', context()])).toEqual([
      'ok',
      'plugin.permission-denied',
      'plugin.permission-denied',
      'plugin.permission-denied',
    ]);
    worker.terminate();
  });

  it(`lets at most ${HOST_CALLS_IN_FLIGHT} calls be out at once`, async () => {
    const never: HostCallHandler = () => new Promise(() => undefined);
    const worker = createPluginWorker(
      bundle(`
        { id: 'test.many', title: 'Many', run: async (ctx) => {
          for (let i = 0; i < ${HOST_CALLS_IN_FLIGHT}; i++) ctx.storage.keys().catch(() => undefined);
          return (${codeOf})(() => ctx.storage.keys());
        } },
      `),
      { spawn: vmWorkers().spawn, granted: grant(['storage']), heartbeat: false, hostCalls: never },
    );
    await worker.ready;
    expect(await worker.call('command', ['test.many', context()])).toMatchObject({
      code: 'plugin.bad-request',
    });
    worker.terminate();
  });

  it('stops the deadline while a call is out', async () => {
    const worker = createPluginWorker(
      bundle(
        `{ id: 'test.slow', title: 'Slow', run: async (ctx) => (await ctx.storage.keys()).length }`,
      ),
      {
        spawn: vmWorkers().spawn,
        granted: grant(['storage']),
        heartbeat: false,
        // The host takes longer than the request's deadline; the plugin's own time is short.
        hostCalls: () => new Promise((resolve) => setTimeout(() => resolve(['a', 'b']), 120)),
      },
    );
    await worker.ready;
    expect(await worker.call('command', ['test.slow', context()], 80)).toBe(2);
    expect(worker.state).toBe('ready');
    worker.terminate();
  });

  it('gives a version 1 plugin nothing and changes nothing for it', async () => {
    const worker = createPluginWorker(
      bundle(
        `{ id: 'test.info', title: 'Info', run: (ctx) => (${codeOf})(() => ctx.storage.keys()) }`,
      ),
      { spawn: vmWorkers().spawn, granted: NO_PERMISSIONS, heartbeat: false },
    );
    await worker.ready;
    expect(await worker.call('command', ['test.info', context()])).toMatchObject({
      code: 'plugin.permission-denied',
    });
    worker.terminate();
  });
});

describe('protocol 2: the idle heartbeat', () => {
  it('stops a plugin that does not answer while nothing was asked: "This plugin is busy"', async () => {
    const listeners: ((event: { data: unknown }) => void)[] = [];
    const posted: unknown[] = [];
    const busy: WorkerLike = {
      postMessage: (message) => posted.push(message),
      addEventListener: ((type: string, listener: (event: { data: unknown }) => void) => {
        if (type === 'message') listeners.push(listener);
      }) as WorkerLike['addEventListener'],
      terminate: () => undefined,
    };
    const worker = createPluginWorker('', {
      spawn: () => busy,
      heartbeat: { intervalMs: 10, answerMs: 20 },
    });
    for (const listener of listeners) {
      listener({
        data: { type: 'ready', description: { id: 'x', apiVersion: '^1.0.0', contributes: {} } },
      });
    }
    await worker.ready;
    const failed = new Promise((resolve) => worker.onFail(resolve));
    await failed;
    expect(posted).toContainEqual({ type: 'ping', id: 1 });
    expect(worker.state).toBe('failed');
    expect(worker.failure?.code).toBe('plugin.timeout');
    expect(worker.failure?.message).toBe(BUSY_MESSAGE);
  });

  it('keeps a plugin that answers', async () => {
    const worker = createPluginWorker(bundle(''), {
      spawn: vmWorkers().spawn,
      heartbeat: { intervalMs: 5, answerMs: 50 },
    });
    await worker.ready;
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(worker.state).toBe('ready');
    worker.terminate();
  });
});

describe('protocol 2: canvases, views and words', () => {
  it('hands a canvas over as a message the bootstrap keeps for the live view', async () => {
    const workers = vmWorkers();
    const worker = createPluginWorker(
      bundle(
        '',
        `liveViews: [{ kind: 'test:thing', mode: 'canvas', draw(input, canvas) { canvas.drawn = input.frame; globalThis.last = canvas; } }],`,
      ),
      { spawn: workers.spawn, heartbeat: false },
    );
    await worker.ready;
    worker.handCanvas('i1', 'test:thing', { width: 16 });
    expect(
      await worker.call('liveViewDraw', [
        'test:thing',
        'i1',
        { frame: 3 } as never,
        context() as never,
      ]),
    ).toBe(null);
    expect(workers.scope().last).toEqual({ width: 16, drawn: 3 });
    worker.terminate();
  });

  it('sends the first tree whole and later ones as path patches', async () => {
    const worker = createPluginWorker(
      bundle(
        '',
        `views: [{ id: 'test.panel', title: 'Panel', place: 'panel', initialState: 0,
          render: (input) => ({ type: 'Column', children: [
            { type: 'Text', text: 'Count ' + (input.state ?? 0) },
            { type: 'TextField', id: 'name', label: 'Name', value: input.values?.name ?? '' },
          ] }),
          onEvent: (event) => ({ state: (event.state ?? 0) + 1 }),
        }],`,
      ),
      { spawn: vmWorkers().spawn, heartbeat: false },
    );
    await worker.ready;
    const view = new ViewSession(0);
    const first = (await worker.call('render', [
      'test.panel',
      'v1',
      { place: 'panel', state: 0, values: {} } as never,
      context() as never,
    ])) as { revision: number; tree?: unknown };
    expect(first.tree).toBeDefined();
    view.apply(first as never);
    // The user types: the host holds the value at once.
    view.focus('name');
    view.change('name', 'Al');
    const second = (await worker.call('viewEvent', [
      'test.panel',
      'v1',
      {
        nodeId: 'name',
        type: 'change',
        value: 'Al',
        state: view.state,
        values: view.values,
      } as never,
      context() as never,
    ])) as { result: { state: number }; update: { patches?: unknown[]; base?: number } };
    expect(second.update.patches).toBeDefined();
    expect(second.update.base).toBe(first.revision);
    const tree = view.apply(second.update as never, second.result.state);
    expect(JSON.stringify(tree)).toContain('Count 1');
    expect(view.fieldValue('name', '')).toBe('Al');
    // Patches on a revision the host does not hold are refused.
    expect(() => applyViewUpdate(null, second.update as never)).toThrow(/revision/);
    worker.terminate();
  });

  it('gives the plugin its words at start: the language, then the base language, then the key', async () => {
    const worker = createPluginWorker(
      bundle(
        `{ id: 'test.words', title: 'Words', run: (ctx) => [ctx.text('hello', { name: 'Ann' }), ctx.text('bye'), ctx.text('other')] }`,
      ),
      {
        spawn: vmWorkers().spawn,
        heartbeat: false,
        init: {
          pluginId: 'test.proto',
          locales: { de: { hello: 'Hallo {name}', bye: 'Tschüss' }, 'de-AT': { bye: 'Servus' } },
        },
      },
    );
    await worker.ready;
    expect(await worker.call('command', ['test.words', context({ language: 'de-AT' })])).toEqual([
      'Hallo Ann',
      'Servus',
      'other',
    ]);
    expect(await worker.call('command', ['test.words', context({ language: 'fr' })])).toEqual([
      'hello',
      'bye',
      'other',
    ]);
    worker.terminate();
  });
});
