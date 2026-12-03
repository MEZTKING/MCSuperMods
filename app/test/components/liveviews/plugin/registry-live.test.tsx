// @vitest-environment happy-dom
/**
 * Plugin live views over the real plugin registry (ADR 0137 D12, B853): plugins run in the real
 * worker bootstrap (`node:vm` stand-in) and reach the preview panel through
 * `connectPluginLiveViews`, as `main.tsx` connects them. The sample plugin (manifest version 1,
 * no live view named) is shown from the function it lowers to, with no plugin code drawing; a
 * version 2 plugin's `view` live view draws its tree of the element and follows an edit.
 */

import { ElementKindRegistry, registerPlugin } from '@msm/core';
import type { Element, Project } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { connectPluginLiveViews } from '../../../../src/renderer/src/liveviews/plugin-connect';
import { builtInPlugins } from '../../../../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../../../../src/renderer/src/plugins/host-services/storage';
import { PluginRegistry } from '../../../../src/renderer/src/plugins/registry';
import type { ResourceFolders } from '../../../../src/renderer/src/preview/model-chain';
import { PreviewPanel } from '../../../../src/renderer/src/preview/PreviewPanel';
import type { PluginManifest } from '../../../../src/shared/platform';
import {
  sampleBundle,
  sampleManifest,
  stubPluginsPlatform,
  vmWorkers,
} from '../../../helpers/plugins-fixtures';

vi.mock('../../../../src/renderer/src/liveviews/client', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../../../src/renderer/src/liveviews/client')>();
  let client: InstanceType<typeof actual.LiveViewClient> | null = null;
  return {
    ...actual,
    sharedLiveViewClient: () => {
      client ??= new actual.LiveViewClient({
        createWorker: async () => {
          const { SIM_ENGINE } = await import('../../../../src/renderer/src/liveviews/worker');
          const { hostWorker } = await import('../frame/fakes');
          return hostWorker(SIM_ENGINE);
        },
      });
      return client;
    },
  };
});

const target = builtInTargets[0]?.target;
if (target === undefined) throw new Error('No built-in target.');

const stops: (() => void)[] = [];
beforeAll(async () => {
  // The views' lazy chunks are loaded first (a first transform can be slow on a busy machine).
  await Promise.all([
    import('../../../../src/renderer/src/liveviews/FromFilesLiveView'),
    import('../../../../src/renderer/src/liveviews/plugin/ViewLiveView'),
  ]);
});

afterEach(() => {
  cleanup();
  for (const stop of stops.splice(0)) stop();
});

async function connected(
  plugins: { manifest: PluginManifest; main: string; schemas?: string[] }[],
): Promise<PluginRegistry> {
  const { platform } = stubPluginsPlatform(plugins);
  const registry = new PluginRegistry(platform, {
    builtIns: builtInPlugins,
    spawn: vmWorkers().spawn,
    appStorage: memoryStorageBackend(),
    heartbeat: false,
  });
  await registry.loadAll();
  const kinds = new ElementKindRegistry();
  for (const plugin of [...builtInPlugins, ...registry.plugins]) registerPlugin(kinds, plugin);
  stops.push(connectPluginLiveViews(registry, { registry: kinds, target: target as never }));
  stops.push(() => registry.terminate());
  return registry;
}

const projectWith = (element: Element): Project =>
  ({
    formatVersion: 1,
    name: 'Demo',
    namespaces: [{ name: 'demo', assets: [], elements: [element] }],
    targets: [],
    plugins: [],
    settings: {},
  }) as unknown as Project;

function panel(element: Element) {
  return (
    <PreviewPanel
      project={projectWith(element)}
      element={element}
      previewKind={undefined}
      folders={{} as unknown as ResourceFolders}
      readProjectAsset={async () => null}
      vanilla={null}
      onSetup={vi.fn()}
    />
  );
}

const element = (kind: string, data: Record<string, unknown>): Element =>
  ({ id: 'demo:hello', kind, data, formatVersion: 1, meta: {} }) as unknown as Element;

describe('plugin live views over the plugin registry', () => {
  it('shows the sample plugin’s greeting as its function, lowered in its worker', async () => {
    await connected([{ manifest: sampleManifest(), main: sampleBundle() }]);
    const view = render(panel(element('sample:greeting', { message: 'Hi' })));
    const line = async (text: string) =>
      await waitFor(
        () => {
          const codes = screen
            .getAllByTestId('function-view-line')
            .map((row) => row.querySelector('code')?.textContent);
          expect(codes).toEqual([text]);
        },
        { timeout: 5000 },
      );
    await line('tellraw @a {"text":"Hi"}');
    expect(screen.getByTestId('live-from-files').dataset.kind).toBe('sample:greeting');
    view.rerender(panel(element('sample:greeting', { message: 'Bye' })));
    await line('tellraw @a {"text":"Bye"}');
  });

  it('draws a version 2 plugin’s view of the element and follows an edit', async () => {
    const manifest = {
      manifestVersion: 2,
      id: 'test.signs',
      name: 'Signs',
      version: '1.0.0',
      apiVersion: '^1.31.0',
      main: 'main.js',
      schemas: [],
      capabilities: ['elementKinds', 'views', 'liveViews'],
      experimental: ['views', 'liveViews'],
      viewKit: 1,
      permissions: [],
    } as unknown as PluginManifest;
    const main = `defineMsmPlugin({ id: 'test.signs', apiVersion: '^1.31.0', contributes: {
      elementKinds: [{ id: 'test:sign', schema: '::test::Sign', folder: 'sign', defaultData: {}, lower: () => [] }],
      liveViews: [{ kind: 'test:sign', mode: 'view', view: 'test.sign-view' }],
      views: [{ id: 'test.sign-view', title: 'Sign', place: 'liveView',
        render: (input) => ({ type: 'Text', id: 'words', text: 'It says ' + input.element.data.message }) }],
    } });`;
    const registry = await connected([{ manifest, main, schemas: [] }]);
    expect(registry.states.find((state) => state.id === 'test.signs')?.state).toBe('loaded');
    const view = render(panel(element('test:sign', { message: 'Open' })));
    await waitFor(
      () => expect(screen.getByTestId('live-plugin-view').textContent).toContain('It says Open'),
      {
        timeout: 5000,
      },
    );
    expect(screen.getByTestId('live-view-tag').textContent).toBe('Preview');
    view.rerender(panel(element('test:sign', { message: 'Closed' })));
    await waitFor(() =>
      expect(screen.getByTestId('live-plugin-view').textContent).toContain('It says Closed'),
    );
  });
});
