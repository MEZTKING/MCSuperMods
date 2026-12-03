/**
 * `createTestHost` (B844): protocol 2 in process with a fake project, the app's checks on every
 * call (permissions, the request in flight, sizes, the user action) and its deadlines.
 */

import type { PluginContext, PluginManifest } from '@msm/plugin-api';
import { validateManifest } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { createTestHost, PluginTestError, testProject } from '../src/index.ts';

type Ctx = PluginContext;

const manifestOf = (
  permissions: unknown[],
  extra: Record<string, unknown> = {},
): PluginManifest => {
  const validation = validateManifest({
    apiVersion: '^1.31.0',
    capabilities: ['commands'],
    description: 'A test plugin.',
    experimental: ['commands'],
    id: 'test.kit',
    main: 'main.js',
    manifestVersion: 2,
    name: 'Kit test',
    permissions,
    schemas: [],
    version: '1.0.0',
    ...extra,
  });
  if (!validation.ok) throw new Error(JSON.stringify(validation.problems));
  return validation.manifest;
};

const plugin = (commands: Record<string, (ctx: Ctx) => unknown>, more: object = {}) => ({
  id: 'test.kit',
  apiVersion: '^1.31.0',
  contributes: {
    commands: Object.entries(commands).map(([id, run]) => ({ id, title: id, run })),
    ...more,
  },
});

/** Runs `attempt` and answers its value, or the code it was refused with. */
async function outcome(attempt: () => Promise<unknown>): Promise<unknown> {
  try {
    return { ok: await attempt() };
  } catch (error) {
    return { code: (error as { code?: string }).code };
  }
}

const project = testProject({
  name: 'Demo mod',
  elements: [
    { id: 'demo:ruby', kind: 'msm:item', data: { name: 'Ruby' } },
    { id: 'demo:gem', kind: 'msm:item', data: {} },
    { id: 'other:stone', kind: 'msm:block', data: {} },
  ],
});

describe('the test host', () => {
  it('describes the plugin once ready', async () => {
    const host = createTestHost(plugin({ 'test.a': () => 1 }));
    const description = await host.ready;
    expect(description).toMatchObject({ id: 'test.kit', protocol: 2 });
    expect(description.contributes.commands?.[0]).toEqual({
      data: { id: 'test.a', title: 'test.a' },
      functions: ['run'],
    });
    expect(host.state).toBe('ready');
  });

  it('reads the fake project in pages, with project:read', async () => {
    const host = createTestHost(
      plugin({
        'test.list': async (ctx) => {
          const first = await ctx.project.list({ limit: 2 });
          const second = await ctx.project.list({ limit: 2, after: first.next });
          const items = await ctx.project.list({ kinds: ['msm:block'] });
          return {
            info: await ctx.project.info(),
            first: first.items.map((item) => item.id),
            second: second.items.map((item) => item.id),
            total: first.total,
            blocks: items.items.map((item) => item.id),
            got: (await ctx.project.get(['demo:ruby']))[0]?.data,
          };
        },
      }),
      { manifest: manifestOf(['project:read']), project },
    );
    expect(await host.runCommand('test.list')).toEqual({
      info: {
        name: 'Demo mod',
        namespaces: ['demo', 'other'],
        targets: ['mc-test'],
        elementCount: 3,
        assetCount: 0,
      },
      first: ['demo:gem', 'demo:ruby'],
      second: ['other:stone'],
      total: 3,
      blocks: ['other:stone'],
      got: { name: 'Ruby' },
    });
    expect(host.calls.map((call) => call.name)).toEqual([
      'project.list',
      'project.list',
      'project.list',
      'project.info',
      'project.get',
    ]);
    expect(host.calls.every((call) => call.outcome === 'allowed')).toBe(true);
  });

  it('refuses a call without its permission, counts it, and never reaches the services', async () => {
    const host = createTestHost(
      plugin({ 'test.read': (ctx) => outcome(() => ctx.project.info()) }),
      { project },
    );
    expect(await host.runCommand('test.read')).toEqual({ code: 'plugin.permission-denied' });
    expect(host.refused()).toBe(1);
    expect(host.refused('plugin.permission-denied')).toBe(1);
    expect(host.calls[0]).toMatchObject({
      name: 'project.info',
      method: 'command',
      outcome: 'plugin.permission-denied',
      message: expect.stringContaining('project:read'),
    });
  });

  it('grants what the test says over what the manifest declares', async () => {
    const host = createTestHost(
      plugin({ 'test.read': (ctx) => outcome(() => ctx.project.info()) }),
      { manifest: manifestOf(['project:read']), permissions: [], project },
    );
    expect(await host.runCommand('test.read')).toEqual({ code: 'plugin.permission-denied' });
  });

  it('answers no mod open as unavailable', async () => {
    const host = createTestHost(
      plugin({ 'test.read': (ctx) => outcome(() => ctx.project.info()) }),
      { manifest: manifestOf(['project:read']), project: null },
    );
    expect(await host.runCommand('test.read')).toEqual({ code: 'plugin.unavailable' });
  });

  it('keeps the plugin’s stores, per scope', async () => {
    const host = createTestHost(
      plugin({
        'test.store': async (ctx) => {
          await ctx.storage.set('a', 1);
          await ctx.storage.set('b', { deep: [true] }, 'project');
          await ctx.storage.remove('old');
          return {
            a: await ctx.storage.get('a'),
            keys: await ctx.storage.keys(),
            bad: await outcome(() => ctx.storage.set('__proto__', 1)),
          };
        },
      }),
      { manifest: manifestOf(['storage']), storage: { app: { old: 'x' } } },
    );
    expect(await host.runCommand('test.store')).toEqual({
      a: 1,
      keys: ['a'],
      bad: { code: 'plugin.bad-request' },
    });
    expect(host.storage).toEqual({ app: { a: 1 }, project: { b: { deep: [true] } } });
  });

  it('copies and opens dialogs only on a user action, as the app does', async () => {
    const host = createTestHost(
      plugin({
        'test.copy': async (ctx) => ({
          copy: await outcome(() => ctx.copyText('hello')),
          pick: await outcome(() => ctx.pickFile({ title: 'A file' })),
        }),
      }),
      {
        manifest: manifestOf(['clipboard:write', 'files:pick']),
        pickFile: () => ({ name: 'a.txt', bytes: new Uint8Array([1]) }) as never,
      },
    );
    expect(await host.runCommand('test.copy')).toEqual({
      copy: { ok: undefined },
      pick: { ok: { name: 'a.txt', bytes: new Uint8Array([1]) } },
    });
    expect(host.copied).toEqual(['hello']);
    expect(await host.runCommand('test.copy', { action: false })).toEqual({
      copy: { code: 'plugin.permission-denied' },
      pick: { code: 'plugin.permission-denied' },
    });
    expect(host.copied).toEqual(['hello']);
  });

  it('reaches only granted hosts, and only through the test’s network', async () => {
    const host = createTestHost(
      plugin({
        'test.fetch': async (ctx) => ({
          granted: await outcome(async () => {
            const response = await ctx.fetch({ url: 'https://api.example.com/x' });
            return { status: response.status, body: new TextDecoder().decode(response.body) };
          }),
          other: await outcome(() => ctx.fetch({ url: 'https://elsewhere.example.com/' })),
          plain: await outcome(() => ctx.fetch({ url: 'http://api.example.com/' })),
        }),
      }),
      {
        manifest: manifestOf([{ code: 'network', hosts: ['api.example.com'] }] as never),
        network: (request) => ({
          url: request.url,
          status: 200,
          headers: {},
          body: new TextEncoder().encode('hi'),
        }),
      },
    );
    expect(await host.runCommand('test.fetch')).toEqual({
      granted: { ok: { status: 200, body: 'hi' } },
      other: { code: 'plugin.permission-denied' },
      plain: { code: 'plugin.permission-denied' },
    });
  });

  it('refuses a call past its size, and a result that is not data', async () => {
    const host = createTestHost(
      plugin({
        'test.big': (ctx) => outcome(() => ctx.project.get(['x'.repeat(300 * 1024)] as never)),
        'test.fn': () => () => 1,
        'test.crash': () => {
          throw new Error('on purpose');
        },
        'test.ok': () => 'still here',
      }),
      { manifest: manifestOf(['project:read']), project },
    );
    expect(await host.runCommand('test.big')).toEqual({ code: 'plugin.too-large' });
    await expect(host.runCommand('test.fn')).rejects.toMatchObject({ code: 'plugin.bad-result' });
    await expect(host.runCommand('test.crash')).rejects.toMatchObject({
      code: 'plugin.crashed',
      message: expect.stringContaining('on purpose'),
    });
    expect(host.state).toBe('ready');
    expect(await host.runCommand('test.ok')).toBe('still here');
  });

  it('stops a plugin past its deadline, and answers unavailable after', async () => {
    const host = createTestHost(
      plugin({
        'test.hang': () => new Promise(() => undefined),
        'test.ok': () => 1,
      }),
      { deadlines: { command: 30 } },
    );
    const error = await host.runCommand('test.hang').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PluginTestError);
    expect(error).toMatchObject({ code: 'plugin.timeout' });
    expect(host.state).toBe('failed');
    await expect(host.runCommand('test.ok')).rejects.toMatchObject({ code: 'plugin.unavailable' });
  });

  it('pauses a request’s deadline while the host answers a call', async () => {
    const host = createTestHost(
      plugin({
        'test.slow': async (ctx) => (await ctx.fetch({ url: 'https://api.example.com/' })).status,
      }),
      {
        manifest: manifestOf([{ code: 'network', hosts: ['api.example.com'] }] as never),
        deadlines: { command: 40 },
        network: async (request) => {
          await new Promise((resolve) => setTimeout(resolve, 120));
          return { url: request.url, status: 204, headers: {}, body: new Uint8Array() };
        },
      },
    );
    expect(await host.runCommand('test.slow')).toBe(204);
    expect(host.state).toBe('ready');
  });

  it('renders a view, holds field values and state, and sends patches after the first tree', async () => {
    const host = createTestHost(
      plugin(
        {},
        {
          views: [
            {
              id: 'test.counter',
              place: 'panel',
              title: 'Counter',
              initialState: { count: 0 },
              render: (input: { state: { count: number }; values: Record<string, unknown> }) => ({
                type: 'Column',
                children: [
                  { type: 'Heading', text: `Count ${input.state.count}` },
                  {
                    type: 'TextField',
                    id: 'name',
                    label: 'Name',
                    value: String(input.values.name ?? ''),
                  },
                  { type: 'Button', id: 'add', label: 'Add one' },
                ],
              }),
              onEvent: (input: { nodeId: string; state: { count: number } }) =>
                input.nodeId === 'add' ? { state: { count: input.state.count + 1 } } : undefined,
            },
          ],
        },
      ),
      { record: true },
    );
    const first = await host.render('test.counter');
    expect(first).toMatchObject({ type: 'Column' });
    expect((first as { children: unknown[] }).children[0]).toMatchObject({ text: 'Count 0' });
    await host.send({ nodeId: 'name', type: 'change', value: 'Ann' });
    const { result, tree } = await host.send({ nodeId: 'add', type: 'click' });
    expect(result).toEqual({ state: { count: 1 } });
    const [heading, field] = (tree as { children: unknown[] }).children;
    expect(heading).toMatchObject({ text: 'Count 1' });
    expect(field).toMatchObject({ value: 'Ann' });
    expect(host.view()).toMatchObject({
      viewId: 'test.counter',
      place: 'panel',
      state: { count: 1 },
      values: { name: 'Ann' },
    });
    const updates = host.exchange
      .filter((entry) => entry.from === 'worker')
      .map((entry) => (entry.message as { value?: { update?: unknown } }).value)
      .filter((value) => typeof value === 'object' && value !== null);
    // The first tree went whole; the later ones as patches.
    expect(JSON.stringify(updates)).toContain('"patches"');
  });

  it('runs fixes, AI tools and hooks with their contexts', async () => {
    const seen: string[] = [];
    const host = createTestHost(
      plugin(
        {},
        {
          fixes: [
            {
              code: 'test.no-name',
              sentence: 'Names it.',
              button: 'Name it',
              fix: (problem: { elementId?: string }) => ({
                title: 'Name it',
                changes: [
                  { op: 'set', elementId: problem.elementId, path: ['name'], value: 'Gem' },
                ],
              }),
            },
          ],
          aiTools: [
            {
              name: 'count',
              description: 'Counts.',
              input: { type: 'object' },
              run: (input: { by: number }) => ({ data: input.by * 2 }),
            },
          ],
          hooks: [
            {
              id: 'test.saved',
              on: 'saved',
              run: (event: { hook: string }, ctx: Ctx) => {
                seen.push(`${event.hook}:${ctx.pluginId}`);
                return null;
              },
            },
            { id: 'test.opened', on: 'opened', run: () => null },
          ],
        },
      ),
      // A fix is a changeset: the host lets it through only with `project:write` (B847); an AI
      // tool runs only with `ai:tools` (B854).
      { permissions: ['project:write', 'ai:tools'] },
    );
    expect(
      await host.runFix('test.no-name', {
        severity: 'warning',
        code: 'test.no-name',
        message: 'No name.',
        elementId: 'demo:gem',
        path: '/name',
      } as never),
    ).toEqual({
      title: 'Name it',
      changes: [{ op: 'set', elementId: 'demo:gem', path: ['name'], value: 'Gem' }],
    });
    expect(await host.runTool('count', { by: 21 })).toEqual({ data: 42 });
    expect(await host.fire('saved')).toEqual([{ hookId: 'test.saved', result: null }]);
    expect(seen).toEqual(['saved:test.kit']);
  });

  it('gives the plugin its words in the language asked', async () => {
    const host = createTestHost(
      plugin({ 'test.words': (ctx) => [ctx.text('hi', { name: 'Ann' }), ctx.language] }),
      { locales: { en: { hi: 'Hello {name}' }, fr: { hi: 'Bonjour {name}' } } },
    );
    expect(await host.runCommand('test.words')).toEqual(['Hello Ann', 'en']);
    expect(await host.runCommand('test.words', { language: 'fr' })).toEqual(['Bonjour Ann', 'fr']);
  });

  it('refuses requests after terminate', async () => {
    const host = createTestHost(plugin({ 'test.a': () => 1 }));
    await host.ready;
    host.terminate();
    expect(host.state).toBe('terminated');
    await expect(host.runCommand('test.a')).rejects.toMatchObject({ code: 'plugin.unavailable' });
  });

  it('hands dev mode state from one start to the next (plugin API 1.32.0)', async () => {
    const counter = () => {
      let count = 0;
      return plugin(
        { 'test.count': () => ++count },
        {
          devState: {
            save: () => ({ count }),
            restore: (value: { count: number }) => {
              count = value.count;
            },
          },
        },
      );
    };
    const first = createTestHost(counter());
    expect((await first.ready).devState).toBe(true);
    await first.runCommand('test.count');
    await first.runCommand('test.count');
    const saved = await first.saveDevState();
    expect(saved).toEqual({ count: 2 });
    first.terminate();
    const second = createTestHost(counter());
    await second.restoreDevState(saved);
    expect(await second.runCommand('test.count')).toBe(3);
    const without = createTestHost(plugin({ 'test.a': () => 1 }));
    expect((await without.ready).devState).toBe(false);
    expect(await without.saveDevState()).toBeNull();
  });
});
