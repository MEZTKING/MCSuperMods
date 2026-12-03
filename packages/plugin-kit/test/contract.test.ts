/**
 * The kit against the app (B844): the tables the kit mirrors equal the app's, and one exchange
 * of protocol 2 is the same on both sides. The exchange is recorded from the test host running
 * the contract plugin (`fixtures/contract-plugin.js`), then
 *
 * 1. its host messages are replayed against the app's own worker bootstrap, which must send the
 *    messages the kit's in-process side sent, one for one;
 * 2. its requests are made again through the app's `createPluginWorker`, with the kit's services
 *    answering the calls, and the app's host must send what the test host sent, while the app's
 *    side sends what the kit's side sent.
 *
 * The kit imports only `@msm/plugin-api`; this test alone reaches into the app.
 */

import { readFileSync } from 'node:fs';
import { type PluginManifest, validateManifest } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { API_STABILITY as APP_API_STABILITY } from '../../../app/src/renderer/src/components/plugins/dev/api-stability.ts';
import { permissionsOf } from '../../../app/src/renderer/src/plugins/host-services/permissions.ts';
import {
  APP_POINT_RULES as APP_APP_POINT_RULES,
  DATA_FILE_POINTS as APP_DATA_FILE_POINTS,
  REQUIRED_FUNCTIONS as APP_REQUIRED_FUNCTIONS,
} from '../../../app/src/renderer/src/plugins/manifest.ts';
import {
  APP_REQUEST_PERMISSIONS as APP_APP_REQUEST_PERMISSIONS,
  CHANGESET_MAX_CHANGES as APP_CHANGESET_MAX_CHANGES,
  HOST_CALL_DEADLINES_MS as APP_HOST_CALL_DEADLINES_MS,
  HOST_CALL_MESSAGE_BYTES as APP_HOST_CALL_MESSAGE_BYTES,
  HOST_CALLS_IN_FLIGHT as APP_HOST_CALLS_IN_FLIGHT,
  SANDBOX_DEADLINES as APP_SANDBOX_DEADLINES,
  USER_ACTION_CALLS as APP_USER_ACTION_CALLS,
  HostCallError as AppHostCallError,
  appRequestRefusal as appAppRequestRefusal,
  returnedChangesetRefusal as appReturnedChangesetRefusal,
  createPluginWorker,
  type WorkerLike,
} from '../../../app/src/renderer/src/plugins/sandbox/host.ts';
import {
  REGISTRY_SNAPSHOTS_KEPT as APP_REGISTRY_SNAPSHOTS_KEPT,
  VIEW_TREES_KEPT as APP_VIEW_TREES_KEPT,
  bootstrapSource,
} from '../../../app/src/renderer/src/plugins/sandbox/worker-bootstrap.ts';
import { vmWorkers } from '../../../app/test/helpers/plugins-fixtures.ts';
import { API_STABILITY } from '../src/api-stability.ts';
import { loadBundle } from '../src/bundle.ts';
import { createServices, HostCallError } from '../src/harness/services.ts';
import { createTestHost, type ExchangeEntry, testProject } from '../src/harness/test-host.ts';
import {
  createWorkerSide,
  REGISTRY_SNAPSHOTS_KEPT,
  VIEW_TREES_KEPT,
} from '../src/harness/worker.ts';
import {
  APP_POINT_RULES,
  APP_REQUEST_PERMISSIONS,
  appRequestRefusal,
  CHANGESET_MAX_CHANGES,
  DATA_FILE_POINTS,
  HOST_CALL_DEADLINES_MS,
  HOST_CALL_MESSAGE_BYTES,
  HOST_CALLS_IN_FLIGHT,
  REQUIRED_FUNCTIONS,
  returnedChangesetRefusal,
  SANDBOX_DEADLINES,
  type SandboxMethod,
  USER_ACTION_CALLS,
} from '../src/rules.ts';

const code = readFileSync(new URL('fixtures/contract-plugin.js', import.meta.url), 'utf8');
const validation = validateManifest({
  apiVersion: '^1.31.0',
  capabilities: ['commands', 'views', 'fixes', 'aiTools', 'hooks'],
  description: 'Test plugin: uses each app point once.',
  experimental: ['commands', 'views', 'fixes', 'aiTools', 'hooks'],
  id: 'contract.probe',
  main: 'main.js',
  manifestVersion: 2,
  name: 'Contract probe',
  permissions: ['ai:tools', 'assets:read', 'project:read', 'project:write', 'storage'],
  viewKit: 1,
  schemas: [],
  version: '1.0.0',
});
if (!validation.ok) throw new Error(JSON.stringify(validation.problems));
const manifest: PluginManifest = validation.manifest;
const LOCALES = { en: { 'contract.hello': 'Hello {name}' } };
const PICTURE = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
const project = () =>
  testProject({
    name: 'Demo mod',
    elements: [
      { id: 'demo:ruby', kind: 'msm:item', data: { name: 'Ruby' } },
      { id: 'demo:ruby_block', kind: 'msm:block', data: {} },
    ],
    assets: { 'demo/textures/item/ruby.png': PICTURE },
  });

/** Lets every queued message and microtask run. */
async function flush(): Promise<void> {
  for (let round = 0; round < 25; round += 1) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

/** Plays the scenario on a test host and returns its whole exchange. */
async function record(): Promise<{ exchange: readonly ExchangeEntry[]; results: unknown[] }> {
  const host = createTestHost(
    { code },
    {
      manifest,
      project: project(),
      assets: { 'demo/textures/item/ruby.png': PICTURE },
      locales: LOCALES,
      record: true,
    },
  );
  await host.ready;
  const results: unknown[] = [];
  results.push(await host.runCommand('contract.read'));
  results.push(await host.runCommand('contract.store', { action: false }));
  results.push(
    await host.runCommand('contract.crash').catch((error: { code: string }) => error.code),
  );
  results.push(
    await host.runCommand('contract.function').catch((error: { code: string }) => error.code),
  );
  results.push(await host.render('contract.panel'));
  results.push((await host.send({ nodeId: 'name', type: 'change', value: 'Ann' })).tree);
  results.push((await host.send({ nodeId: 'add', type: 'click' })).tree);
  results.push(
    await host.runFix('contract.missing-name', {
      severity: 'warning',
      code: 'contract.missing-name',
      message: 'This thing has no name.',
      elementId: 'demo:ruby',
      path: '/name',
    } as never),
  );
  results.push(await host.runTool('contract_count', {}));
  results.push(await host.fire({ hook: 'saved' }));
  await flush();
  host.terminate();
  return { exchange: host.exchange, results };
}

const fromHost = (exchange: readonly ExchangeEntry[]) =>
  exchange.filter((entry) => entry.from === 'host').map((entry) => entry.message);
const fromWorker = (exchange: readonly ExchangeEntry[]) =>
  exchange.filter((entry) => entry.from === 'worker').map((entry) => entry.message);

/** Feeds the host's messages one at a time to a plugin side and collects what it sends. */
async function replay(
  exchange: readonly ExchangeEntry[],
  start: (post: (message: unknown) => void) => (message: unknown) => void,
): Promise<unknown[]> {
  const sent: unknown[] = [];
  const deliver = start((message) => sent.push(structuredClone(message)));
  await flush();
  for (const message of fromHost(exchange)) {
    deliver(structuredClone(message));
    await flush();
  }
  return sent;
}

const INIT = { pluginId: 'contract.probe', locales: LOCALES, viewTreesKept: APP_VIEW_TREES_KEPT };

describe('the tables the kit mirrors', () => {
  it('equal the app’s', () => {
    expect(SANDBOX_DEADLINES).toEqual(APP_SANDBOX_DEADLINES);
    expect(HOST_CALL_DEADLINES_MS).toEqual(APP_HOST_CALL_DEADLINES_MS);
    expect([...USER_ACTION_CALLS].sort()).toEqual([...APP_USER_ACTION_CALLS].sort());
    expect(HOST_CALL_MESSAGE_BYTES).toEqual(APP_HOST_CALL_MESSAGE_BYTES);
    expect(HOST_CALLS_IN_FLIGHT).toBe(APP_HOST_CALLS_IN_FLIGHT);
    expect(APP_POINT_RULES).toEqual(APP_APP_POINT_RULES);
    expect(REQUIRED_FUNCTIONS).toEqual(APP_REQUIRED_FUNCTIONS);
    expect(DATA_FILE_POINTS).toEqual(APP_DATA_FILE_POINTS);
    expect(VIEW_TREES_KEPT).toBe(APP_VIEW_TREES_KEPT);
    expect(REGISTRY_SNAPSHOTS_KEPT).toBe(APP_REGISTRY_SNAPSHOTS_KEPT);
    expect(CHANGESET_MAX_CHANGES).toBe(APP_CHANGESET_MAX_CHANGES);
    expect(APP_REQUEST_PERMISSIONS).toEqual(APP_APP_REQUEST_PERMISSIONS);
  });

  it('give the app’s plugin inspector the same experimental and deprecated members (B859)', () => {
    // On a difference, copy `src/api-stability.ts`'s table into the app's
    // `components/plugins/dev/api-stability.ts` (its comment says how).
    expect(APP_API_STABILITY).toEqual(API_STABILITY);
  });

  it('refuse an app request without its permission as the app’s host does (B854)', () => {
    const cases: [SandboxMethod, string[]][] = [
      ['aiTool', ['ai:tools']],
      ['aiTool', ['project:read', 'project:write']],
      ['command', []],
      ['exportStep', []],
    ];
    for (const [method, permissions] of cases) {
      const granted = { codes: new Set(permissions) as never, hosts: new Set<string>() };
      expect(appRequestRefusal(method, granted), method).toEqual(
        appAppRequestRefusal(method as never, granted),
      );
    }
    expect(appRequestRefusal('aiTool', { codes: new Set() })?.code).toBe(
      'plugin.permission-denied',
    );
  });

  it('gate a returned changeset as the app’s host does (B847)', () => {
    const add = { op: 'add', id: 'a:b', kind: 'minecraft:function', data: {} };
    const set = (changes: unknown[]) => ({ changeset: { title: 'T', changes } });
    const mark = (elementId: string) => ({
      result: {
        changeset: { title: 'M', changes: [{ op: 'set', elementId, path: ['x'], value: 1 }] },
      },
      update: { revision: 1, tree: { type: 'Text', text: 'x' } },
    });
    const cases: [SandboxMethod, unknown, string[], string | undefined, (string | undefined)?][] = [
      ['command', null, [], undefined],
      ['command', { openView: 'x' }, [], undefined],
      // A command's window opens only for the user's action, and names a view (B852).
      ['command', { openView: 'x' }, [], 'token'],
      ['command', { openView: 42 }, [], 'token'],
      ['command', { openView: '' }, [], 'token'],
      ['command', { openView: 'x'.repeat(300) }, [], 'token'],
      ['render', { openView: 'x' }, [], undefined],
      ['command', set([add]), ['project:write'], 'token'],
      ['command', set([add]), ['project:write'], undefined],
      ['command', set([add]), [], 'token'],
      ['command', { changeset: 'nonsense' }, ['project:write'], 'token'],
      ['command', set([{ op: 'explode' }]), ['project:write'], 'token'],
      [
        'command',
        set([{ op: 'write-asset', namespace: 'a', path: '../x.png', bytes: new Uint8Array(1) }]),
        ['project:write'],
        'token',
      ],
      [
        'command',
        set([{ op: 'write-asset', namespace: 'a', path: 'textures/x.png' }]),
        ['project:write'],
        'token',
      ],
      [
        'command',
        set(Array.from({ length: CHANGESET_MAX_CHANGES + 1 }, () => add)),
        ['project:write'],
        'token',
      ],
      ['fix', { title: 'F', changes: [add] }, ['project:write'], undefined],
      ['fix', null, [], undefined],
      ['aiTool', set([add]), ['project:write'], undefined],
      ['aiTool', set([add]), [], undefined],
      [
        'hook',
        { suggestions: [{ sentence: 's', changeset: { title: 'S', changes: [add] } }] },
        ['project:write'],
        undefined,
      ],
      [
        'hook',
        { suggestions: [{ sentence: 's', changeset: { title: 'S', changes: [add] } }] },
        [],
        undefined,
      ],
      ['render', set([add]), [], undefined],
      // A view event's edit of the open element is an ordinary edit (B851); anything else needs
      // project:write, and every change needs the user's action.
      ['viewEvent', mark('a:open'), [], 'token', 'a:open'],
      ['viewEvent', mark('a:other'), [], 'token', 'a:open'],
      ['viewEvent', mark('a:other'), ['project:write'], 'token', 'a:open'],
      ['viewEvent', mark('a:open'), [], undefined, 'a:open'],
      ['viewEvent', mark('a:open'), [], 'token', undefined],
      ['viewEvent', { result: null, update: {} }, [], 'token', 'a:open'],
    ];
    const codes = new Set<string>();
    for (const [method, value, permissions, action, open] of cases) {
      const granted = { codes: new Set(permissions) as never, hosts: new Set<string>() };
      const kit = returnedChangesetRefusal(method, value, granted, action, open);
      const app = appReturnedChangesetRefusal(method as never, value, granted, action, open);
      expect(kit, `${method} ${JSON.stringify(value)?.slice(0, 80)}`).toEqual(app);
      codes.add(kit?.code ?? 'allowed');
    }
    expect([...codes].sort()).toEqual([
      'allowed',
      'plugin.bad-request',
      'plugin.change-not-asked',
      'plugin.permission-denied',
      'plugin.too-large',
    ]);
  });
});

describe('one recorded exchange of protocol 2', () => {
  it('is answered by the app’s worker bootstrap as by the kit’s side', async () => {
    const { exchange, results } = await record();
    // The scenario did what it meant to.
    expect(results[0]).toMatchObject({
      name: 'Demo mod',
      total: 2,
      kind: 'msm:item',
      bytes: PICTURE,
      words: 'Hello Demo mod',
    });
    expect(results[2]).toBe('plugin.crashed');
    expect(results[3]).toBe('plugin.bad-result');
    expect(fromWorker(exchange).length).toBeGreaterThan(20);

    const workers = vmWorkers();
    const app = await replay(exchange, (post) => {
      const worker: WorkerLike = workers.spawn(`${bootstrapSource(INIT)}${code}\n`);
      worker.addEventListener('message', (event: { data?: unknown }) => post(event.data));
      return (message) => worker.postMessage(message);
    });
    expect(app).toEqual(fromWorker(exchange));

    // And the kit's side, fed the same, sends the same again.
    const kit = await replay(exchange, (post) => {
      const side = createWorkerSide(loadBundle(code), INIT, post);
      return (message) => side.receive(message);
    });
    expect(kit).toEqual(fromWorker(exchange));
  });

  it('is sent by the app’s host as by the test host', async () => {
    const { exchange } = await record();
    const services = createServices({
      plugin: { id: manifest.id, name: manifest.name },
      project,
      problems: () => [],
      assetBytes: (namespace, path) =>
        namespace === 'demo' && path === 'textures/item/ruby.png' ? PICTURE : undefined,
      appStore: {},
      projectStore: {},
      copyText: () => undefined,
    });
    const sent: ExchangeEntry[] = [];
    const workers = vmWorkers();
    const worker = createPluginWorker(code, {
      init: INIT,
      granted: permissionsOf(manifest.manifestVersion === 2 ? manifest.permissions : []),
      heartbeat: false,
      spawn: (source, name) => {
        const inner = workers.spawn(source, name);
        return {
          ...inner,
          postMessage: (data: unknown, transfer?: unknown[]) => {
            sent.push({ from: 'host', message: structuredClone(data) });
            (inner.postMessage as (data: unknown, transfer?: unknown[]) => void)(data, transfer);
          },
          addEventListener: (type: string, listener: (event: { data?: unknown }) => void) =>
            inner.addEventListener(type as 'message', (event: { data?: unknown }) => {
              if (type === 'message')
                sent.push({ from: 'worker', message: structuredClone(event.data) });
              listener(event);
            }),
          terminate: () => inner.terminate(),
        } as WorkerLike;
      },
      hostCalls: async ({ name, args }) => {
        try {
          return await services(name, args);
        } catch (error) {
          if (error instanceof HostCallError) throw new AppHostCallError(error.code, error.message);
          throw error;
        }
      },
    });
    await worker.ready;
    for (const message of fromHost(exchange)) {
      const request = message as { type: string; method: SandboxMethod; args: unknown[] };
      if (request.type !== 'request') continue;
      await worker.call(request.method, request.args).catch(() => undefined);
    }
    await flush();
    worker.terminate();
    expect(fromHost(sent)).toEqual(fromHost(exchange));
    expect(fromWorker(sent)).toEqual(fromWorker(exchange));
  });
});
