// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * The window's side of Settings > Plugins (ADR 0137 D8, D9; B845): the bar that says plugins
 * are off for this start, with **Turn them back on**, and a plugin file dropped on the window,
 * which main checks and the question before install shows before anything of it runs.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createMemoryFileSystem } from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/renderer/src/App';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import type { PluginRegistry } from '../../src/renderer/src/plugins/registry';
import { ProjectSession } from '../../src/renderer/src/session/project-session';
import type {
  MinecraftStatus,
  MsmBridge,
  PlatformAdapter,
  PluginsPlatform,
  SafeModeInfo,
  StagedPluginPackage,
} from '../../src/shared/platform';
import { expectPlain } from './plain-sweep';

/** Vendored URLs read over Vitest's HTTP server under happy-dom (see `forms/schemas.ts`). */
function toPath(url: URL): string {
  if (url.protocol === 'file:') return fileURLToPath(url.href);
  const prefix = '/@fs/';
  if (url.pathname.startsWith(prefix)) {
    return decodeURIComponent(url.pathname.slice(prefix.length - 1));
  }
  throw new Error(`Cannot read ${url.href} from the file system.`);
}

const LAZY = { timeout: 8000 };

const unavailable = async (): Promise<never> => {
  throw new Error('Not available in this test.');
};

const STATUS = {
  minecraftDir: '/home/me/.minecraft',
  installed: [],
  chosen: null,
  cache: null,
  target: null,
  targetMissing: false,
  jar: null,
  warnings: [],
} as unknown as MinecraftStatus;

const STAGED: StagedPluginPackage = {
  stageId: 'stage-7',
  fileName: 'greetings.msmplugin',
  manifest: {
    manifestVersion: 1,
    id: 'sample.greetings',
    name: 'Greetings',
    version: '1.0.0',
    apiVersion: '^1.0.0',
    main: 'main.js',
    schemas: [],
    capabilities: ['elementKinds', 'elementTemplates'],
  },
  packageSha256: 'cd'.repeat(32),
  packedBytes: 4096,
  unpackedBytes: 9000,
  files: 3,
  permissions: [],
  replaces: null,
  newPermissions: [],
};

function pluginsPlatform(safeMode: SafeModeInfo) {
  let mode = safeMode;
  return {
    list: vi.fn(async () => []),
    read: unavailable,
    openFolder: vi.fn(async () => undefined),
    state: vi.fn(async () => ({ safeMode: mode, allOff: false, plugins: [] })),
    safeMode: vi.fn(async () => mode),
    leaveSafeMode: vi.fn(async () => {
      mode = { on: false, reason: null };
      return mode;
    }),
    pathForFile: vi.fn((file: File) => `/downloads/${file.name}`),
    stagePackage: vi.fn(async () => ({ ok: true as const, staged: STAGED })),
    discardStaged: vi.fn(async () => undefined),
    install: vi.fn(async () => ({ ok: true as const, id: 'sample.greetings', version: '1.0.0' })),
  } satisfies PluginsPlatform;
}

/** A registry with the app points of its running plugins (B846: commands and shortcuts). */
function fakeRegistry(
  points: Record<string, { pluginId: string; entry: { data: Record<string, unknown> } }[]> = {},
  states: { id: string; name: string }[] = [],
) {
  const listeners = new Set<() => void>();
  const registry = {
    load: vi.fn(async () => undefined),
    reload: vi.fn(async () => undefined),
    loadAll: vi.fn(async () => undefined),
    states: Object.freeze([...states]),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    appPoints: (point: string) => points[point] ?? [],
    callApp: vi.fn(async (..._args: unknown[]) => null),
    userAction: () => 'action-1',
    /** Turns every plugin off, as the real registry publishes it. */
    allOff: () => {
      points = {};
      registry.states = Object.freeze(
        states.map((state) => ({ ...state, state: 'failed', stopped: { reason: 'off' } })),
      );
      for (const listener of listeners) listener();
    },
  };
  return registry;
}

async function renderApp(
  safeMode: SafeModeInfo = { on: false, reason: null },
  registry = fakeRegistry(),
) {
  const platform: PlatformAdapter = {
    app: {
      info: async () => ({ version: '0.1.0-test', electron: '0', platform: 'test' }),
      launchNotice: async () => null,
    },
    dialogs: {
      pickDirectory: async () => '/projects/demo',
      confirmDiscard: async () => true,
      pickFiles: async () => [],
      saveFile: async () => null,
    },
    shell: { showItemInFolder: async () => {} },
    targets: {
      readVendored: async (targetId, key) => {
        const bundle = builtInTargets.find((entry) => entry.target.id === targetId);
        if (bundle === undefined) throw new Error(`Unknown target ${targetId}`);
        const url = bundle.vendored[key];
        if (url === undefined) throw new Error(`No vendored file ${key}`);
        const buffer = await readFile(toPath(url));
        return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      },
    },
    settings: {
      get: async () => ({
        minecraftDir: null,
        updates: { autoCheck: true },
        detectedMinecraftDir: null,
        launchers: { prismDataDirs: [], multimcRoots: [], curseForgeRoots: [] },
        installTarget: null,
      }),
      set: async () => {},
    },
    minecraft: {
      status: async () => STATUS,
      listLocations: async () => ({ locations: [], selected: null }),
      extract: unavailable,
      readAsset: async () => null,
      listAssets: async () => [],
      readWorldgenFiles: unavailable,
      readDataFiles: unavailable,
      installResourcePack: unavailable,
      listWorlds: async () => [],
      installDataPack: unavailable,
    },
    mcfunction: { check: unavailable, complete: unavailable },
    exports: {
      pickFolder: async () => null,
      writeFiles: unavailable,
      runtimeJar: async () => null,
      geckolibJar: async () => null,
      writeTree: unavailable,
      gradleWrapper: async () => null,
    },
    scripting: { transpile: unavailable, check: unavailable },
    testInMinecraft: {
      status: unavailable,
      createInstance: unavailable,
      run: unavailable,
      runModpack: unavailable,
      pickLauncherProgram: unavailable,
    },
    thumbnails: { get: unavailable },
    updates: {
      check: async () => ({ state: 'not-available' }),
      current: async () => ({ state: 'idle' }),
      install: async () => {},
      onStatus: () => () => {},
    },
    project: {
      openRoot: async () => ({ ok: true }),
      createRoot: async () => ({ ok: true }),
      closeRoot: async () => {},
      currentRoot: async () => '/projects/demo',
      recent: async () => [],
      openRecent: async () => ({ ok: false, reason: 'None.' }),
      removeRecent: async () => {},
      clearRecent: async () => {},
    },
    fs: createMemoryFileSystem(),
  };
  const session = new ProjectSession(platform, {
    plugins: builtInPlugins,
    targets: builtInTargets,
    now: () => '2026-01-01T00:00:00.000Z',
    mcfunction: { check: async () => [] },
  });
  const plugins = pluginsPlatform(safeMode);
  const bridge: MsmBridge = {
    ...platform,
    plugins,
    onMenu: () => () => {},
    onMenuOpenRecent: () => () => {},
    onMinecraftProgress: () => () => {},
    setDirty: () => {},
    onCloseRequest: () => () => {},
    smokeReady: () => {},
  };
  await session.newProject();
  render(
    <App
      session={session}
      bridge={bridge}
      pluginRegistry={registry as unknown as PluginRegistry}
    />,
  );
  return { plugins, registry };
}

/** Drops `files` on the window, as the file manager does. */
function drop(files: File[]): void {
  fireEvent.drop(window, { dataTransfer: { files, types: ['Files'] } });
}

afterEach(cleanup);

describe('the safe mode bar (ADR 0137 D8)', () => {
  it('says plugins are off for this start and turns them back on at once', async () => {
    const { plugins, registry } = await renderApp({ on: true, reason: 'flag' });
    const bar = await screen.findByTestId('safe-mode-bar', undefined, LAZY);
    expect(within(bar).getByTestId('safe-mode-bar-text').textContent).toBe(
      'Plugins are off. MCSuperMods was started with plugins off.',
    );
    expectPlain(bar);
    await userEvent.setup().click(within(bar).getByTestId('safe-mode-turn-on'));
    await waitFor(() => expect(screen.queryByTestId('safe-mode-bar')).toBeNull());
    expect(plugins.leaveSafeMode).toHaveBeenCalledOnce();
    expect(registry.loadAll).toHaveBeenCalledOnce();
  });

  it('is not there when plugins are on', async () => {
    const { plugins } = await renderApp();
    await waitFor(() => expect(plugins.safeMode).toHaveBeenCalled());
    expect(screen.queryByTestId('safe-mode-bar')).toBeNull();
  });
});

describe('a plugin file dropped on the window (ADR 0137 D9)', () => {
  it('asks before install; Add it adds the plugin and starts it', async () => {
    const { plugins, registry } = await renderApp();
    drop([new File(['zip'], 'greetings.msmplugin')]);
    const question = await screen.findByTestId('plugin-install-question', undefined, LAZY);
    expect(plugins.pathForFile).toHaveBeenCalledOnce();
    expect(plugins.stagePackage).toHaveBeenCalledWith('/downloads/greetings.msmplugin');
    expect(question.textContent).toContain('Not checked by MCSuperMods');
    expect(question.textContent).toContain('Add Greetings?');
    expect(registry.load).not.toHaveBeenCalled();
    await userEvent.setup().click(within(question).getByTestId('plugin-install-add'));
    await waitFor(() => expect(screen.queryByTestId('plugin-install-question')).toBeNull());
    expect(plugins.install).toHaveBeenCalledWith('stage-7');
    expect(registry.load).toHaveBeenCalledWith('sample.greetings');
  });

  it('forgets the checked file on Not now', async () => {
    const { plugins, registry } = await renderApp();
    drop([new File(['zip'], 'Greetings.MSMPLUGIN')]);
    const question = await screen.findByTestId('plugin-install-question', undefined, LAZY);
    await userEvent.setup().click(within(question).getByTestId('plugin-install-not-now'));
    await waitFor(() => expect(screen.queryByTestId('plugin-install-question')).toBeNull());
    expect(plugins.discardStaged).toHaveBeenCalledWith('stage-7');
    expect(plugins.install).not.toHaveBeenCalled();
    expect(registry.load).not.toHaveBeenCalled();
  });

  it('leaves other files to the picture drop', async () => {
    const { plugins } = await renderApp();
    drop([new File(['x'], 'notes.txt')]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(plugins.stagePackage).not.toHaveBeenCalled();
    expect(screen.queryByTestId('plugin-install-question')).toBeNull();
  });
});

describe('plugin commands in the window (ADR 0137 D2, D7; B846)', () => {
  const board = () =>
    fakeRegistry(
      {
        commands: [
          {
            pluginId: 'tools.board',
            entry: {
              data: {
                id: 'tools.board.hello',
                title: 'Say hello',
                placement: ['palette', 'toolbar-more'],
              },
            },
          },
        ],
        shortcuts: [
          {
            pluginId: 'tools.board',
            entry: { data: { command: 'tools.board.hello', keys: 'Mod+Shift+H' } },
          },
        ],
      },
      [{ id: 'tools.board', name: 'Board tools' }],
    );
  const press = (key: string, code: string) =>
    fireEvent.keyDown(window, { key, code, ctrlKey: true, shiftKey: true });

  it('lists a plugin command in the palette with its plugin and runs it on a user action', async () => {
    const registry = board();
    await renderApp(undefined, registry);
    press('P', 'KeyP');
    const option = await screen.findByTestId('command-tools.board.hello');
    expect(option.textContent).toContain('Board tools');
    fireEvent.mouseDown(option);
    await waitFor(() => expect(registry.callApp).toHaveBeenCalledOnce());
    const [pluginId, method, args, options] = registry.callApp.mock.calls[0] as [
      string,
      string,
      [string, { action?: string; language?: string }],
      { hooks?: { keepOnDeadline?: boolean }; deadlineMs?: number },
    ];
    expect([pluginId, method, args[0]]).toEqual(['tools.board', 'command', 'tools.board.hello']);
    expect(args[1]).toMatchObject({ action: 'action-1', language: 'en-GB' });
    expect(options).toMatchObject({ hooks: { keepOnDeadline: true }, deadlineMs: 10_000 });
  });

  it('runs it from its keys and from More, and drops it at once when the plugin is off', async () => {
    const registry = board();
    await renderApp(undefined, registry);
    press('H', 'KeyH');
    await waitFor(() => expect(registry.callApp).toHaveBeenCalledOnce());
    await userEvent.setup().click(screen.getByTestId('toolbar-more'));
    fireEvent.click(await screen.findByTestId('plugin-command-more-tools.board.hello'));
    await waitFor(() => expect(registry.callApp).toHaveBeenCalledTimes(2));
    fireEvent.keyDown(document.activeElement ?? window, { key: 'Escape' });
    act(() => registry.allOff());
    press('H', 'KeyH');
    press('P', 'KeyP');
    await screen.findByTestId('command-palette');
    expect(screen.queryByTestId('command-tools.board.hello')).toBeNull();
    expect(registry.callApp).toHaveBeenCalledTimes(2);
  });
});
