// @vitest-environment happy-dom
/// <reference types="node" />
/**
 * **Bring in a modpack…** through the window's own door (B1354, ADR 0151 F24 and F1's rule):
 * the modpack planning (`planModpackFromMrpack`) is out of the first paint and loads with the
 * Modpack Studio's lazy chunk, so this test goes through `App`'s own `lazy(() =>
 * import('./modpacks/ModpackStudio'))`: File > Bring in a modpack… shows the Studio, which asks
 * for the `.mrpack` and plans it into **What this modpack is made of**. The made-up index only;
 * nothing is read or downloaded.
 */

import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemoryFileSystem } from '@msm/core';
import type { MrpackIndex } from '@msm/interop';
import { builtInTargets } from '@msm/targets';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../../../src/renderer/src/App';
import { builtInPlugins } from '../../../src/renderer/src/plugins/built-in';
import { ProjectSession } from '../../../src/renderer/src/session/project-session';
import type { BringInOpenAnswer } from '../../../src/shared/bring-in';
import type { MenuCommand } from '../../../src/shared/ipc-channels';
import type { MinecraftStatus, MsmBridge, PlatformAdapter } from '../../../src/shared/platform';
import { LAZY_CHUNK_TIMEOUT_MS, PRELOAD_TIMEOUT_MS, preloadChunks } from '../lazy-chunks';

// A heavy component file (the whole window), like the other tests that render `App`.
vi.setConfig({ testTimeout: 60_000 });

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const firstTarget = builtInTargets[0]?.target;
if (firstTarget === undefined) throw new Error('no target');
const target = firstTarget;
const LOADER = '0.0.1-msm';

/** Vendored URLs read over Vitest's HTTP server under happy-dom (see `forms/schemas.ts`). */
function toPath(url: URL): string {
  if (url.protocol === 'file:') return fileURLToPath(url.href);
  const prefix = '/@fs/';
  if (url.pathname.startsWith(prefix)) {
    return decodeURIComponent(url.pathname.slice(prefix.length - 1));
  }
  throw new Error(`Cannot read ${url.href} from the file system.`);
}

const unavailable = async (): Promise<never> => {
  throw new Error('Not available in this test.');
};

/** A made-up modpack's index as `bringIn:open` hands it: no files, no overrides. */
function madeUpIndex(): MrpackIndex {
  return {
    formatVersion: 1,
    name: 'MSM made-up modpack',
    versionId: '1.0.0',
    minecraft: target.mcVersion,
    loaders: [{ id: 'fabric-loader', version: LOADER }],
    otherDependencies: [],
    files: [],
    skipped: [],
    overrides: [],
    found: [],
    outside: [],
  };
}

function bringInService() {
  const opened = {
    handle: 'h1',
    name: 'msm-made-up.mrpack',
    source: 'archive',
    fileBytes: 1,
    sha512: null,
    sha1: null,
    identity: { kind: 'modpack' },
    rootPrefix: '',
    packMeta: null,
    mod: null,
    entries: [],
    junk: [],
    outside: [],
    totalBytes: 0,
    originalKeepable: false,
    modpack: madeUpIndex(),
  };
  return {
    open: vi.fn(async () => ({ ok: true, opened }) as unknown as BringInOpenAnswer),
    close: vi.fn(async () => undefined),
  };
}

function modpackServices(): NonNullable<PlatformAdapter['modpacks']> {
  return {
    list: async () => [],
    create: vi.fn(),
    addExisting: async () => null,
    forget: async () => {},
    read: unavailable,
    checkMods: vi.fn(async () => []),
    write: unavailable,
    addProject: vi.fn(async () => null),
    readProject: async () => [],
    lookupMod: vi.fn(),
    findMods: vi.fn(async () => ({ ok: true as const, found: [] })),
    downloadFiles: vi.fn(async () => []),
    bringIn: vi.fn(unavailable),
    readKept: vi.fn(async () => []),
  };
}

async function renderApp(): Promise<{ menu(command: MenuCommand): Promise<void> }> {
  let listener: ((command: MenuCommand) => void) | null = null;
  const status = (): MinecraftStatus =>
    ({
      minecraftDir: '/home/me/.minecraft',
      installed: [],
      chosen: null,
      cache: null,
      target: null,
      targetMissing: false,
      jar: null,
      warnings: [],
    }) as unknown as MinecraftStatus;
  const platform = {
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
      status: async () => status(),
      listLocations: async () => ({ locations: [], selected: null }),
      extract: unavailable,
      readAsset: async () => null,
      listAssets: async () => [],
      listFiles: async () => null,
      readFiles: async () => [],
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
    modpacks: modpackServices(),
    fs: createMemoryFileSystem(),
  } as PlatformAdapter;
  const session = new ProjectSession(platform, {
    plugins: builtInPlugins,
    targets: builtInTargets,
    now: () => '2026-01-01T00:00:00.000Z',
    mcfunction: { check: async () => [] },
  });
  const bridge: MsmBridge = {
    ...platform,
    onMenu: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
    onMenuOpenRecent: () => () => {},
    onMinecraftProgress: () => () => {},
    setDirty: () => {},
    onCloseRequest: () => () => {},
    smokeReady: () => {},
  };
  render(<App session={session} bridge={bridge} />);
  return {
    menu: async (command) => {
      await act(async () => listener?.(command));
    },
  };
}

/** The window's bridge as the Studio reads it (`window.msm.bringIn`), set for one test. */
const globals = globalThis as { msm?: unknown };

afterEach(() => {
  cleanup();
  delete globals.msm;
});

beforeAll(async () => {
  // The same `import()` as App's `lazy`, loaded once so the door's wait is for the door alone,
  // with the search modules the window loads after its first paint (as FX2 does for `App`), so
  // none is still loading when the file's environment is torn down.
  await preloadChunks(
    () => import('../../../src/renderer/src/modpacks/ModpackStudio'),
    () => import('../../../src/renderer/src/search/client'),
    () => import('../../../src/renderer/src/search/sources'),
  );
}, PRELOAD_TIMEOUT_MS);

describe('Bring in a modpack… through the window', () => {
  it('opens the Modpack Studio from its lazy chunk and plans the picked modpack', async () => {
    const bringIn = bringInService();
    globals.msm = { bringIn };
    const harness = await renderApp();
    await harness.menu('bringInModpack');
    const review = await screen.findByTestId(
      'modpack-bring-in-review',
      {},
      { timeout: LAZY_CHUNK_TIMEOUT_MS },
    );
    expect(bringIn.open).toHaveBeenCalledWith({
      source: { type: 'pick', what: 'file' },
      accept: 'modpack',
    });
    expect(within(review).getByText('What this modpack is made of')).toBeTruthy();
    // The plan, made in the Studio's chunk: Minecraft's version found and the loader read.
    await waitFor(() =>
      expect(screen.getByTestId('modpack-bring-in-made-for').textContent).toBe(
        `Made for Minecraft ${target.mcVersion} with Fabric Loader ${LOADER}.`,
      ),
    );
  });

  it('keeps the pack reader tree-shaken in the window, so the planning stays lazy', async () => {
    // Without the rule the `@msm/interop` barrel kept `packs/mrpack.ts` whole in the interop
    // chunk the first paint loads (F24, +2,632 bytes); the measure is in B1354's report.
    const config = (await readFile(join(app, 'electron.vite.config.ts'), 'utf8')).replace(
      /\r\n/g,
      '\n',
    );
    const renderer = config.slice(config.indexOf('const RENDERER_SIDE_EFFECTS'));
    const rules = renderer.slice(0, renderer.indexOf('];'));
    expect(rules).toContain(
      '{ test: /[\\\\/]packages[\\\\/]interop[\\\\/]src[\\\\/]packs[\\\\/]/, sideEffects: false }',
    );
  });
});
