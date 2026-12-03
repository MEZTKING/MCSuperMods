/**
 * The host's services for plugins (ADR 0137 D4, B842): the project read in pages, the store
 * (5 MB a plugin, app-wide and per project), fetch to main's broker, the file dialogs, the
 * clipboard, the permission check, and view trees applied on the host's side.
 */

import { createMemoryFileSystem, type Problem, type Project } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { createClipboardService } from '../src/renderer/src/plugins/host-services/clipboard';
import { createFetchService } from '../src/renderer/src/plugins/host-services/fetch';
import { createFilesService } from '../src/renderer/src/plugins/host-services/files';
import {
  checkHostCall,
  grantedPermissions,
  NO_PERMISSIONS,
} from '../src/renderer/src/plugins/host-services/permissions';
import { createProjectService, pageOf } from '../src/renderer/src/plugins/host-services/project';
import {
  createStorageService,
  memoryStorageBackend,
  projectStorageBackend,
} from '../src/renderer/src/plugins/host-services/storage';
import { applyViewUpdate, checkViewTree } from '../src/renderer/src/plugins/sandbox/view-tree';
import type { PluginManifest } from '../src/shared/platform';

const codeOf = async (attempt: () => unknown): Promise<string> => {
  try {
    await attempt();
    return 'ok';
  } catch (error) {
    return (error as { code?: string }).code ?? String(error);
  }
};

function project(elements: number, assets = 0): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: ['mc-test'],
    plugins: [],
    namespaces: [
      {
        name: 'demo',
        elements: Array.from({ length: elements }, (_, index) => ({
          formatVersion: 1,
          id: `demo:e${String(index).padStart(4, '0')}`,
          kind: index % 2 === 0 ? 'msm:item' : 'msm:block',
          data: {},
          meta: {},
        })),
        assets: Array.from({ length: assets }, (_, index) => ({
          path: `textures/a${index}.png`,
          mediaType: 'image/png',
        })),
      },
    ],
  } as unknown as Project;
}

describe('project:read', () => {
  it('lists elements in pages of at most 100, by id, with a key that holds', async () => {
    const service = createProjectService({
      project: () => project(250),
      problems: () => [],
      readAsset: async () => new Uint8Array(3),
    });
    const first = service.list([{}]);
    expect(first.items).toHaveLength(100);
    expect(first.total).toBe(250);
    const second = service.list([{ after: first.next }]);
    expect(second.items[0]?.id).toBe('demo:e0100');
    const third = service.list([{ after: second.next }]);
    expect(third.items).toHaveLength(50);
    expect(third.next).toBeNull();
    expect(
      service
        .list([{ kinds: ['msm:block'], limit: 10 }])
        .items.every((item) => item.kind === 'msm:block'),
    ).toBe(true);
    expect(await codeOf(() => service.list([{ limit: 101 }]))).toBe('plugin.bad-request');
    expect(await codeOf(() => service.get([Array.from({ length: 101 }, () => 'x')]))).toBe(
      'plugin.bad-request',
    );
    expect(service.get([['demo:e0001']])[0]?.id).toBe('demo:e0001');
    expect(service.info()).toMatchObject({ name: 'Demo', elementCount: 250 });
  });

  it('reads only a known asset by a relative path, and none with no mod open', async () => {
    const service = createProjectService({
      project: () => project(1, 2),
      problems: () => [] as Problem[],
      readAsset: async () => new Uint8Array(5),
    });
    expect((await service.assetsList([{}])).items[0]).toMatchObject({ size: 5 });
    expect(await service.assetsRead(['demo', 'textures/a0.png'])).toHaveLength(5);
    expect(await service.assetsRead(['demo', 'textures/none.png'])).toBeNull();
    expect(await codeOf(() => service.assetsRead(['demo', '../secret.png']))).toBe(
      'plugin.bad-request',
    );
    const closed = createProjectService({
      project: () => null,
      problems: () => [],
      readAsset: async () => new Uint8Array(),
    });
    expect(await codeOf(() => closed.info())).toBe('plugin.unavailable');
  });

  it('pages by key', () => {
    const items = ['a', 'b', 'c'].map((key) => ({ key }));
    expect(pageOf(items, (item) => item.key, 'a', 1)).toEqual({
      items: [{ key: 'b' }],
      next: 'b',
      total: 3,
    });
  });
});

describe('storage', () => {
  it('keeps each plugin to its own record, in both scopes, within 5 MB', async () => {
    const app = memoryStorageBackend();
    const fs = createMemoryFileSystem();
    const service = createStorageService({
      app,
      project: () => ({ key: '/projects/demo', backend: projectStorageBackend(fs) }),
      limitBytes: 1000,
    });
    await service.set('one.plugin', ['a', 1, 'app']);
    await service.set('two.plugin', ['a', 2, 'app']);
    await service.set('one.plugin', ['p', { x: true }, 'project']);
    expect(await service.get('one.plugin', ['a', 'app'])).toBe(1);
    expect(await service.get('two.plugin', ['a', 'app'])).toBe(2);
    expect(await service.get('two.plugin', ['p', 'project'])).toBeNull();
    expect(await service.keys('one.plugin', ['project'])).toEqual(['p']);
    expect(
      new TextDecoder().decode(await fs.readFile('.msm/plugin-storage/one.plugin.json')),
    ).toContain('"p"');
    // The limit counts both scopes.
    expect(await codeOf(() => service.set('one.plugin', ['big', 'x'.repeat(990), 'app']))).toBe(
      'plugin.too-large',
    );
    expect(await codeOf(() => service.set('one.plugin', ['f', Number.NaN, 'app']))).toBe(
      'plugin.bad-request',
    );
    expect(await codeOf(() => service.get('one.plugin', ['', 'app']))).toBe('plugin.bad-request');
    await service.clear('one.plugin');
    expect(app.records.has('one.plugin')).toBe(false);
    expect(await fs.exists('.msm/plugin-storage/one.plugin.json')).toBe(false);
  });
});

describe('fetch, files and the clipboard', () => {
  it('checks the request, limits the rate and needs main’s broker', async () => {
    let now = 0;
    const sent: string[] = [];
    const service = createFetchService(
      {
        fetch: async (pluginId, request) => {
          sent.push(`${pluginId} ${request.url}`);
          return { url: request.url, status: 200, headers: {}, body: new Uint8Array([1]) };
        },
      },
      () => now,
    );
    expect(
      await codeOf(() =>
        service.fetch('p', [{ url: 'https://a.example/', headers: { Cookie: 'x' } }]),
      ),
    ).toBe('plugin.bad-request');
    for (let index = 0; index < 60; index++)
      await service.fetch('p', [{ url: 'https://a.example/' }]);
    expect(await codeOf(() => service.fetch('p', [{ url: 'https://a.example/' }]))).toBe(
      'plugin.too-large',
    );
    now = 61_000;
    expect(await codeOf(() => service.fetch('p', [{ url: 'https://a.example/' }]))).toBe('ok');
    expect(sent).toHaveLength(61);
    const none = createFetchService(undefined);
    expect(await codeOf(() => none.fetch('p', [{ url: 'https://a.example/' }]))).toBe(
      'plugin.unavailable',
    );
  });

  it('gives a picked file’s name and bytes, never its place, and names the plugin', async () => {
    const titles: string[] = [];
    const service = createFilesService({
      pickFiles: async ({ title }) => {
        titles.push(title);
        return [
          { path: '/home/user/secret/a.txt', name: 'a.txt', data: new Uint8Array([7]) },
        ] as never;
      },
      saveFile: async ({ title }) => {
        titles.push(title);
        return '/home/user/b.txt';
      },
    });
    expect(await service.pick('Notes', [{}])).toEqual({
      name: 'a.txt',
      bytes: new Uint8Array([7]),
    });
    expect(
      await service.save('Notes', [{ suggestedName: 'b.txt', bytes: new Uint8Array(1) }]),
    ).toBe(true);
    expect(
      await codeOf(() =>
        service.save('Notes', [{ suggestedName: '../b.txt', bytes: new Uint8Array(1) }]),
      ),
    ).toBe('plugin.bad-request');
    expect(titles.every((title) => title.includes('Notes'))).toBe(true);
    const copied: string[] = [];
    const clipboard = createClipboardService(async (text) => {
      copied.push(text);
    });
    await clipboard.copyText(['hi']);
    expect(copied).toEqual(['hi']);
  });
});

describe('permissions', () => {
  it('grants what the manifest declares, cut to what the user agreed to', () => {
    const manifest = {
      manifestVersion: 2,
      permissions: ['storage', 'project:read', { code: 'network', hosts: ['api.example.com'] }],
    } as unknown as PluginManifest;
    const declared = grantedPermissions(manifest);
    expect([...declared.codes].sort()).toEqual(['network', 'project:read', 'storage']);
    const agreed = grantedPermissions(manifest, {
      codes: new Set(['storage', 'files:pick']),
      hosts: new Set(),
    } as never);
    expect([...agreed.codes]).toEqual(['storage']);
    expect(grantedPermissions({ manifestVersion: 1 } as PluginManifest)).toEqual(NO_PERMISSIONS);
    expect(checkHostCall('project.info', [], agreed)?.code).toBe('plugin.permission-denied');
    expect(checkHostCall('storage.get', [], agreed)).toBeNull();
    expect(checkHostCall('nothing.such', [], declared)?.code).toBe('plugin.unavailable');
    expect(
      checkHostCall('network.fetch', [{ url: 'https://api.example.com/x' }], declared),
    ).toBeNull();
    expect(
      checkHostCall('network.fetch', [{ url: 'https://api.example.com.evil.test/x' }], declared)
        ?.code,
    ).toBe('plugin.permission-denied');
  });
});

describe('view trees on the host', () => {
  it('checks the kit and applies patches on the revision held', () => {
    const tree = { type: 'Column', children: [{ type: 'Text', text: 'a' }] };
    const held = applyViewUpdate(null, { revision: 1, tree } as never);
    const next = applyViewUpdate(held, {
      revision: 2,
      base: 1,
      patches: [{ op: 'set', path: ['children', 0, 'text'], value: 'b' }],
    } as never);
    expect(JSON.stringify(next.tree)).toContain('"b"');
    expect(held.tree).toEqual(tree);
    expect(() =>
      applyViewUpdate(held, {
        revision: 3,
        base: 1,
        patches: [{ op: 'set', path: ['__proto__'], value: {} }],
      } as never),
    ).toThrow(/prototype/);
    expect(() => checkViewTree({ type: 'Script', src: 'x' })).toThrow(/no node Script/);
    expect(() => checkViewTree({ type: 'Text', text: 'x'.repeat(5000) })).toThrow(
      /over 4096 characters/,
    );
    const many = {
      type: 'Column',
      children: Array.from({ length: 2001 }, () => ({ type: 'Text', text: '' })),
    };
    expect(() => checkViewTree(many)).toThrow(/more than 2000 nodes/);
  });
});
