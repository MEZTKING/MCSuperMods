// @vitest-environment happy-dom
/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createMemoryFileSystem } from '@msm/core';
import { definePlugin, type ElementKind, type Plugin } from '@msm/plugin-api';
import { SCRIPT_KIND } from '@msm/plugin-scripting';
import { structureTemplateToNbt, writeNbt } from '@msm/plugin-structures';
import { builtInTargets, defaultTargetId, targetById } from '@msm/targets';
import {
  act,
  cleanup,
  fireEvent,
  type Matcher,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, focusedLocation, templatesFirst } from '../../src/renderer/src/App';
import { useAiPanelStore } from '../../src/renderer/src/components/ai/ai-controller';
import { fuzzyScore } from '../../src/renderer/src/components/CommandPalette';
import {
  FABRIC_JAR_GECKOLIB_NOTE,
  GECKOLIB_DOWNLOAD_MESSAGE,
} from '../../src/renderer/src/components/ExportFabricJarDialog';
import {
  FOLDER_NOT_EMPTY_CODE,
  JAVA_PROJECT_DIALOG_NOTE,
} from '../../src/renderer/src/components/ExportJavaProjectDialog';
import { registerCaretReader } from '../../src/renderer/src/components/function-editor/caret';
import { BLOCKBENCH_IMPORT_NOTE } from '../../src/renderer/src/components/ImportFilesDialog';
import { useHubStore } from '../../src/renderer/src/gamehub/hub-store';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import { HINTS_LEAD, NO_KEY_LINE } from '../../src/renderer/src/search/ask-ai';
import { recordInstallBackups } from '../../src/renderer/src/session/install-backups';
import type { McfunctionChecker } from '../../src/renderer/src/session/mcfunction-problems';
import { registerPendingEdit } from '../../src/renderer/src/session/pending-edits';
import { type ExportResult, ProjectSession } from '../../src/renderer/src/session/project-session';
import { DEDUPE_WINDOW_MS } from '../../src/renderer/src/shortcuts';
import { useAiStore } from '../../src/renderer/src/store/ai-store';
import { usePreferences } from '../../src/renderer/src/store/preferences';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import {
  MSM_CONTENT_NOTE,
  NO_DATA_PACK_CONTENT,
} from '../../src/renderer/src/studios/export-state';
import type { MenuCommand, UpdateStatus } from '../../src/shared/ipc-channels';
import type {
  AiPlatform,
  AppSettingsPatch,
  CloseRequestHandlers,
  GameLocationView,
  LauncherSettings,
  LaunchNotice,
  MsmBridge,
  PlatformAdapter,
  RecentProjectView,
  TestInMinecraftStatus,
  WorldInfo,
} from '../../src/shared/platform';
import { snapshotFixture, targetWith } from '../helpers/target-with';
import { fakeAi } from './ai-fixtures';
import { PRELOAD_TIMEOUT_MS, preloadChunks } from './lazy-chunks';
import { fakeLibraryPlugin } from './library-fixtures';
import { chooseInToolbarMenu, openToolbarMenu } from './toolbar-menu';

// A heavy component file: under the full app run on 4 shared cores its
// tests took longer than the 15 s default now and then while each passes alone in a few seconds
// (B1009b, B1015), so the file gets a longer limit of its own.
vi.setConfig({ testTimeout: 60_000 });

/** Reports line 1 of any source containing `bogus` as a parse error. */
const stubChecker: McfunctionChecker = {
  check: async (source) => {
    const lines = source.split('\n');
    const line = lines.findIndex((text) => text.includes('bogus'));
    if (line === -1) return [];
    const start = (lines[line] ?? '').indexOf('bogus');
    return [
      {
        severity: 'error',
        code: 'mcfunction.parse',
        message: 'Expected a command.',
        line,
        start,
        end: start + 5,
        offset: { start: 0, end: 0 },
      },
    ];
  },
};

/** Vendored URLs read over Vitest's HTTP server under happy-dom (see `forms/schemas.ts`). */
function toPath(url: URL): string {
  if (url.protocol === 'file:') return fileURLToPath(url.href);
  const prefix = '/@fs/';
  if (url.pathname.startsWith(prefix)) {
    return decodeURIComponent(url.pathname.slice(prefix.length - 1));
  }
  throw new Error(`Cannot read ${url.href} from the file system.`);
}

const defaultTarget = (targetById(defaultTargetId) as (typeof builtInTargets)[number]).target;

const unavailable = async (): Promise<never> => {
  throw new Error('Not available in this test.');
};

/** A neutral Minecraft version that never matches a built-in target. */
const OTHER_VERSION = '9.9-msm-test';

const officialLocation: GameLocationView = {
  ref: { launcher: 'official', root: '/home/me/.minecraft' },
  id: 'official:default',
  displayName: 'Official launcher',
  mcVersion: null,
  loader: null,
  gameDir: '/home/me/.minecraft',
  modsDir: null,
  problems: [],
  warnings: [],
};

const mismatchWarning = {
  code: 'location.version-mismatch',
  message: `This instance runs Minecraft ${OTHER_VERSION}; the project targets ${defaultTarget.mcVersion}.`,
};

const prismLocation: GameLocationView = {
  ref: { launcher: 'prism', root: '/home/me/prism', instance: 'My-Instance' },
  id: 'prism:My-Instance',
  displayName: 'My Instance',
  mcVersion: OTHER_VERSION,
  loader: { kind: 'fabric', version: '0.16.0' },
  gameDir: '/home/me/prism/instances/My-Instance/minecraft',
  modsDir: '/home/me/prism/instances/My-Instance/minecraft/mods',
  problems: [],
  warnings: [mismatchWarning],
};

const unstartedLocation: GameLocationView = {
  ref: { launcher: 'prism', root: '/home/me/prism', instance: 'Fresh' },
  id: 'prism:Fresh',
  displayName: 'Fresh',
  mcVersion: defaultTarget.mcVersion,
  loader: null,
  gameDir: '/home/me/prism/instances/Fresh/minecraft',
  modsDir: null,
  problems: [
    {
      code: 'location.game-dir-missing',
      message: 'Start the instance once so its game folder exists.',
    },
  ],
  warnings: [],
};

interface Harness {
  menu(command: MenuCommand): Promise<void>;
  /** Every path `shell.showItemInFolder` was asked to reveal. */
  revealed: string[];
  /** What `updates.check()` resolves to. */
  updateCheck: UpdateStatus;
  /** What `app.launchNotice()` resolves to (default `null`). */
  launchNotice?: LaunchNotice;
  /** Sends an update status to the renderer's subscribers. */
  pushUpdate(status: UpdateStatus): void;
  session: ProjectSession;
  saved: { defaultName: string }[];
  worlds: WorldInfo[] | Error;
  installs: string[];
  /** `setDirty` reports (`dirty:<value>`) and update installs (`install`), in order. */
  updateEvents: string[];
  /** The handlers the app gave `onCloseRequest` (the window close round trip), while subscribed. */
  closeHandlers: CloseRequestHandlers | null;
  picks: number;
  written: string[];
  /** What `exports.runtimeJar()` resolves to (default `null`: no runtime jar). */
  runtimeJar: Uint8Array | null;
  /** The target id of every `exports.runtimeJar` call, in order. */
  runtimeJarTargets: string[];
  /** What `exports.geckolibJar()` resolves to (default `null`: not cached, offline). */
  geckolibJar: Uint8Array | null;
  /** Every location `listLocations` reports. */
  locations: GameLocationView[];
  /** The id of the install target; `null` makes status report no target at all. */
  selectedId: string | null;
  /** Every `settings.set` patch, in order. */
  settingsSets: AppSettingsPatch[];
  /** How often `minecraft.status` was read. */
  statusReads: number;
  /** The stored launcher folders. */
  launchers: LauncherSettings;
  /** What the folder picker returns. */
  pickedDirectory: string | null;
  /** Resource pack installs, by file name. */
  resourceInstalls: string[];
  /** Whether status reports that the stored target was not found. */
  targetMissing: boolean;
  /** What `project.recent` returns. */
  recent: RecentProjectView[];
  /** The root of every `project.openRecent` call. */
  openedRecent: string[];
  /** Sends "Open Recent" from the application menu. */
  menuOpenRecent(root: string): Promise<void>;
  /** What the "pick files" dialog returns. */
  pickedFiles: { name: string; path: string; data: Uint8Array }[];
  /** The options of every `dialogs.pickFiles` call. */
  pickRequests: { title: string; filters?: { name: string; extensions: string[] }[] | undefined }[];
  /** The folder of every export folder write. */
  writtenFolders: string[];
  /** What `testInMinecraft.status` returns. */
  testStatus: TestInMinecraftStatus;
  /** Every `testInMinecraft.run` call. */
  testRuns: { targetId: string; modId: string; size: number }[];
  /** How often `testInMinecraft.createInstance` ran. */
  testInstances: number;
}

const blockedTestStatus: TestInMinecraftStatus = {
  mcVersion: '26.3',
  loader: '0.20.1',
  api: '0.165.2+26.3',
  location: null,
  mode: 'blocked',
  reason: 'No game location was found.',
  launcherProgram: null,
  managedInstanceName: 'MCSuperMods Test (26.3)',
  managedInstanceSelected: false,
  canCreateInstance: true,
};

async function renderApp(
  options: {
    plugins?: readonly Plugin[];
    launchNotice?: LaunchNotice;
    ai?: AiPlatform;
    /** Start with no project open (Very easy's no-mod Home). */
    noProject?: boolean;
    /** Where new mods go (`project.defaultParent`, Very easy's name-only New). */
    defaultParent?: string;
    /** The target of the project opened at the start; the default target without it. */
    targetId?: string;
    /** The targets the session offers; the built-in ones without it. */
    targets?: typeof builtInTargets;
  } = {},
): Promise<Harness> {
  let listener: ((command: MenuCommand) => void) | null = null;
  let recentListener: ((root: string) => void) | null = null;
  const updateListeners = new Set<(status: UpdateStatus) => void>();
  const harness = {
    updateCheck: { state: 'not-available' },
    launchNotice: options.launchNotice ?? null,
    pushUpdate: (status: UpdateStatus) => {
      act(() => {
        for (const listener of updateListeners) listener(status);
      });
    },
    revealed: [],
    saved: [],
    runtimeJar: null,
    runtimeJarTargets: [],
    geckolibJar: null,
    worlds: [{ dir: 'Survival', name: 'Survival', lastModified: '2026-01-01T00:00:00.000Z' }],
    installs: [],
    updateEvents: [],
    closeHandlers: null,
    picks: 0,
    written: [],
    locations: [officialLocation, prismLocation, unstartedLocation],
    selectedId: 'official:default',
    settingsSets: [],
    statusReads: 0,
    launchers: { prismDataDirs: [], multimcRoots: [], curseForgeRoots: [] },
    pickedDirectory: '/home/me/prism',
    resourceInstalls: [],
    targetMissing: false,
    recent: [],
    openedRecent: [],
    pickedFiles: [],
    pickRequests: [],
    writtenFolders: [],
    testStatus: blockedTestStatus,
    testRuns: [],
    testInstances: 0,
    menu: async (command) => {
      await act(async () => listener?.(command));
    },
    menuOpenRecent: async (root) => {
      await act(async () => recentListener?.(root));
    },
  } as Omit<Harness, 'session'> as Harness;
  const platform: PlatformAdapter = {
    app: {
      info: async () => ({ version: '0.1.0-test', electron: '0', platform: 'test' }),
      launchNotice: async () => harness.launchNotice ?? null,
    },
    dialogs: {
      pickDirectory: async ({ title }) =>
        title.includes('folder') && !title.includes('project')
          ? harness.pickedDirectory
          : '/projects/demo',
      confirmDiscard: async () => true,
      pickFiles: async (options) => {
        harness.pickRequests.push(options);
        return harness.pickedFiles;
      },
      saveFile: async ({ defaultName }) => {
        harness.saved.push({ defaultName });
        return `/exports/${defaultName}`;
      },
    },
    shell: {
      showItemInFolder: async (path) => {
        harness.revealed.push(path);
      },
    },
    targets: {
      readVendored: async (targetId, key) => {
        const bundle =
          targetById(targetId) ?? options.targets?.find((entry) => entry.target.id === targetId);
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
        launchers: harness.launchers,
        installTarget: null,
      }),
      set: async (patch) => {
        harness.settingsSets.push(patch);
        if (patch.installTarget !== undefined) {
          const ref = patch.installTarget;
          harness.selectedId =
            ref === null
              ? 'official:default'
              : (harness.locations.find(
                  (location) =>
                    location.ref.launcher === ref.launcher &&
                    location.ref.root === ref.root &&
                    location.ref.instance === ref.instance,
                )?.id ?? null);
        }
        if (patch.launchers !== undefined) harness.launchers = patch.launchers;
      },
    },
    minecraft: {
      status: async () => {
        harness.statusReads += 1;
        const target = harness.locations.find((location) => location.id === harness.selectedId);
        // `test/helpers/minecraft-status.ts` is outside the web tsconfig; spell it out here.
        return {
          minecraftDir: '/home/me/.minecraft',
          installed: [],
          chosen: null,
          cache: null,
          target: target ?? null,
          targetMissing: harness.targetMissing,
          jar: { versionId: defaultTarget.mcVersion, launcher: 'official' },
          warnings: target?.warnings ?? [],
        };
      },
      listLocations: async () => ({
        locations: harness.locations,
        selected: harness.locations.some((location) => location.id === harness.selectedId)
          ? harness.selectedId
          : null,
      }),
      extract: unavailable,
      readAsset: unavailable,
      listAssets: unavailable,
      readWorldgenFiles: unavailable,
      readDataFiles: unavailable,
      installResourcePack: async (fileName) => {
        harness.resourceInstalls.push(fileName);
        return { path: `/resourcepacks/${fileName}` };
      },
      listWorlds: async () => {
        if (harness.worlds instanceof Error) throw harness.worlds;
        return harness.worlds;
      },
      installDataPack: async (worldDir, fileName) => {
        harness.installs.push(`${worldDir}/${fileName}`);
        return {
          path: `/saves/${worldDir}/datapacks/${fileName}`,
          backup: {
            path: `/msm/backups/official-default-0a1b2c3d/${worldDir}/2026-11-21_10-00-00.zip`,
            fileName: '2026-11-21_10-00-00.zip',
            location: 'official-default-0a1b2c3d',
            worldDir,
          },
        };
      },
    },
    mcfunction: { check: unavailable, complete: unavailable },
    exports: {
      pickFolder: async () => {
        harness.picks += 1;
        return '/exports/both';
      },
      writeFiles: async (folder, files) => {
        harness.writtenFolders.push(folder);
        harness.written.push(...files.map((file) => file.name));
        return { paths: files.map((file) => `${folder}/${file.name}`) };
      },
      runtimeJar: async (targetId) => {
        harness.runtimeJarTargets.push(targetId);
        return harness.runtimeJar;
      },
      geckolibJar: async () => harness.geckolibJar,
      writeTree: unavailable,
      gradleWrapper: async () => null,
    },
    scripting: { transpile: unavailable, check: unavailable },
    testInMinecraft: {
      status: async () => harness.testStatus,
      createInstance: async () => {
        harness.testInstances += 1;
        harness.testStatus = {
          ...harness.testStatus,
          location: { ...prismLocation, displayName: 'MCSuperMods Test (26.3)' },
          mode: 'launch',
          reason: null,
          launcherProgram: '/usr/bin/prismlauncher',
          managedInstanceSelected: true,
        };
        return harness.testStatus;
      },
      run: async (targetId, modId, data) => {
        harness.testRuns.push({ targetId, modId, size: data.byteLength });
        return {
          jarPath: `/prism/instances/Test/minecraft/mods/${modId}.jar`,
          replaced: false,
          removed: [],
          fabricApi: 'installed',
          fabricApiFile: 'fabric-api-0.165.2+26.3.jar',
          launched: true,
          note: null,
        };
      },
      runModpack: unavailable,
      pickLauncherProgram: unavailable,
    },
    thumbnails: { get: unavailable },
    updates: {
      check: async () => harness.updateCheck,
      current: async () => ({ state: 'idle' }),
      install: async () => {
        harness.installs.push('update');
        harness.updateEvents.push('install');
      },
      onStatus: (listener) => {
        updateListeners.add(listener);
        return () => updateListeners.delete(listener);
      },
    },
    project: {
      openRoot: async () => ({ ok: true }),
      createRoot: async () => ({ ok: true }),
      closeRoot: async () => {},
      currentRoot: async () => '/projects/demo',
      recent: async () => harness.recent,
      openRecent: async (root) => {
        harness.openedRecent.push(root);
        return harness.recent.some((entry) => entry.root === root)
          ? { ok: true }
          : { ok: false, reason: `${root} is not in the recent projects list.` };
      },
      removeRecent: async (root) => {
        harness.recent = harness.recent.filter((entry) => entry.root !== root);
      },
      clearRecent: async () => {
        harness.recent = [];
      },
      ...(options.defaultParent === undefined
        ? {}
        : { defaultParent: async () => options.defaultParent ?? '' }),
    },
    fs: createMemoryFileSystem(),
    ...(options.ai === undefined ? {} : { ai: options.ai }),
  };
  const session = new ProjectSession(recordInstallBackups(platform), {
    plugins: options.plugins ?? builtInPlugins,
    targets: options.targets ?? builtInTargets,
    now: () => '2026-01-01T00:00:00.000Z',
    mcfunction: stubChecker,
  });
  harness.session = session;
  const bridge: MsmBridge = {
    ...platform,
    onMenu: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
    onMenuOpenRecent: (next) => {
      recentListener = next;
      return () => {
        recentListener = null;
      };
    },
    onMinecraftProgress: () => () => {},
    setDirty: (dirty) => {
      harness.updateEvents.push(`dirty:${dirty}`);
    },
    onCloseRequest: (handlers) => {
      harness.closeHandlers = handlers;
      return () => {
        harness.closeHandlers = null;
      };
    },
    smokeReady: () => {},
  };
  if (options.noProject !== true) {
    await session.newProject(options.targetId === undefined ? {} : { targetId: options.targetId });
  }
  await session.schemas();
  render(<App session={session} bridge={bridge} />);
  await waitFor(() =>
    expect(useUiStore.getState().minecraft.status?.minecraftDir).toBe('/home/me/.minecraft'),
  );
  return harness;
}

/**
 * Finds the visible status toast's text. Radix Toast also copies a new toast's text, after
 * "Notification", into a visually hidden `role="status"` live region that it portals straight
 * into `body` for screen readers: rendered on the next animation frame and removed after one
 * second (`ToastAnnounce`). That copy is meant to be there, so it is left out here; without
 * this, an unanchored pattern matched both elements whenever the query ran in that second.
 */
const toast = (text: Matcher) =>
  screen.findByText(text, { ignore: 'script, style, body > [role="status"]' });

beforeEach(() => {
  window.msmNoMonaco = true;
  useAiStore.setState({ conversations: {} });
  useAiPanelStore.setState({ keyStatus: null, settings: null, models: {}, drafts: {} });
  useUiStore.setState({
    snapshot: null,
    selectedId: null,
    selectedPointer: null,
    activeTab: 'form',
    rightDock: 'problems',
    homeDockOpen: false,
    message: null,
    exportProblems: [],
    minecraft: { status: null, progress: null, locations: null, launchers: null },
  });
});

afterEach(cleanup);

// Settings is a lazy chunk of the app, and its Plugins, Looks and My style parts are chunks of
// their own. Left to the first test that opens it ("offers Settings when no Minecraft folder is
// set for world install"), their cold imports were transformed inside that test's one-second wait
// for the dialog and overran it on a loaded machine (ADR 0150 F11). Loaded once here, each
// `import()` resolves from the module cache.
beforeAll(async () => {
  await preloadChunks(
    () => import('../../src/renderer/src/components/SettingsDialog'),
    () => import('../../src/renderer/src/components/plugins/PluginsPage'),
    () => import('../../src/renderer/src/themes/LooksSection'),
    () => import('../../src/renderer/src/components/art/MyStyleSection'),
  );
}, PRELOAD_TIMEOUT_MS);

function addFunction(harness: Harness, lines: string[]) {
  act(() => {
    harness.session.addElement({ id: 'demo:greet', kind: 'minecraft:function', data: { lines } });
  });
}

describe('App menu commands', () => {
  it('opens the palette, settings and import dialogs', async () => {
    const harness = await renderApp();
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    expect(within(palette).getByTestId('command-exportResourcePack')).toBeTruthy();
    expect(within(palette).queryByTestId('command-exportDataPack')).toBeNull();
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('command-palette')).toBeNull());
    await harness.menu('importAssets');
    expect(await screen.findByTestId('import-assets-dialog')).toBeTruthy();
  });

  it('opens a recent project from the palette quick pick and the Open Recent menu', async () => {
    const harness = await renderApp();
    harness.recent = [
      { root: '/projects/demo', name: 'demo', openedAt: '2026-01-02T00:00:00.000Z', exists: true },
      { root: '/projects/gone', name: 'gone', openedAt: '2026-01-01T00:00:00.000Z', exists: false },
    ];
    const user = userEvent.setup();
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    expect(within(palette).getByTestId('command-openRecent').textContent).toContain(
      'Open recent project…',
    );
    await user.click(within(palette).getByTestId('command-openRecent'));
    const picker = await screen.findByTestId('recent-picker');
    await waitFor(() =>
      expect(within(picker).getByTestId('command-recent-1').textContent).toContain(
        'gone (missing) — /projects/gone',
      ),
    );
    await user.click(within(picker).getByTestId('command-recent-0'));
    await toast('Open project: /projects/demo');
    expect(harness.openedRecent).toEqual(['/projects/demo']);

    await harness.menuOpenRecent('/projects/elsewhere');
    await toast('Open project failed: /projects/elsewhere is not in the recent projects list.');
    expect(harness.openedRecent).toEqual(['/projects/demo', '/projects/elsewhere']);

    await harness.menu('clearRecentProjects');
    await toast('Cleared the recent projects list.');
    expect(harness.recent).toEqual([]);
  });

  it('checks for updates from the menu and the palette, and shows the update banner', async () => {
    const harness = await renderApp();
    await harness.menu('checkForUpdates');
    await toast('You have the latest version (v0.1.0-test).');
    harness.updateCheck = {
      state: 'error',
      message:
        'Could not reach GitHub to check for updates. Check your internet connection and try again.',
    };
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    await userEvent.setup().click(within(palette).getByTestId('command-checkForUpdates'));
    const text = await toast(
      'Could not reach GitHub to check for updates. Check your internet connection and try again.',
    );
    // The toast wraps and is width-limited, so long text never overflows the window.
    expect(text.className).toMatch(/break-words/);
    // The width cap sits on the toast viewport (B1062a), so the empty corner takes no clicks.
    expect(text.closest('ol')?.className ?? '').toMatch(/max-w-\[min\(420px,90vw\)\]/);
    expect(screen.queryByTestId('update-banner')).toBeNull();
    harness.pushUpdate({ state: 'downloaded', version: '9.9.9' });
    expect(
      await screen.findByText(
        'Version 9.9.9 is ready and installs when you close MCSuperMods \u2014',
      ),
    ).toBeTruthy();
    // Held-back editor typing is reported, then the unsaved state, then main closes the
    // window through its unsaved-changes prompt (2026-11-14 updater audit).
    const unregister = registerPendingEdit(() => {
      harness.updateEvents.push('flush');
    });
    try {
      await userEvent.setup().click(screen.getByTestId('update-install'));
    } finally {
      unregister();
    }
    expect(harness.installs).toEqual(['update']);
    expect(harness.updateEvents.slice(-3)).toEqual([
      'flush',
      `dirty:${harness.session.snapshot.dirty}`,
      'install',
    ]);
  });

  it('answers main before a window close with held-back typing as unsaved', async () => {
    const harness = await renderApp();
    await waitFor(() => expect(harness.closeHandlers).not.toBeNull());
    expect(await harness.closeHandlers?.report()).toBe(harness.session.snapshot.dirty);
    // Typing an editor still holds back makes the project unsaved once reported.
    const unregister = registerPendingEdit(() => harness.session.addNamespace('typed'));
    try {
      expect(await harness.closeHandlers?.report()).toBe(true);
    } finally {
      unregister();
    }
  });

  it("opens What's new from the menu, the palette and the update banner", async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    expect(screen.queryByTestId('whats-new-dialog')).toBeNull();
    await harness.menu('whatsNew');
    const dialog = await screen.findByTestId('whats-new-dialog');
    expect(within(dialog).getByText("What's new in MCSuperMods 0.1.0-test")).toBeTruthy();
    // The test version has no changelog section.
    expect(await within(dialog).findByTestId('whats-new-missing')).toBeTruthy();
    await user.click(within(dialog).getByTestId('whats-new-close'));
    expect(screen.queryByTestId('whats-new-dialog')).toBeNull();

    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    await user.click(within(palette).getByTestId('command-whatsNew'));
    await user.click(
      within(await screen.findByTestId('whats-new-dialog')).getByTestId('whats-new-close'),
    );

    harness.pushUpdate({
      state: 'available',
      version: '9.9.9',
      notes: '### Added\n\n- **Shiny** things <script>alert(1)</script>',
    });
    await user.click(await screen.findByRole('button', { name: "What's new" }));
    const notes = await screen.findByTestId('whats-new-dialog');
    expect(within(notes).getByText("What's new in MCSuperMods 9.9.9")).toBeTruthy();
    expect(within(notes).getByText('Shiny').tagName).toBe('STRONG');
    expect(within(notes).getByText(/<script>alert\(1\)<\/script>/)).toBeTruthy();
    expect(notes.querySelector('script')).toBeNull();
  });

  it("shows What's new by itself once after the version changed", async () => {
    await renderApp({ launchNotice: 'whats-new' });
    expect(await screen.findByTestId('whats-new-dialog')).toBeTruthy();
  });

  it('welcomes a new install with the first-mod steps, and reopens from Help', async () => {
    const harness = await renderApp({ launchNotice: 'welcome' });
    const welcome = await screen.findByTestId('welcome-dialog');
    expect(within(welcome).getByText('Welcome to MCSuperMods')).toBeTruthy();
    expect(within(welcome).getByTestId('welcome-steps').querySelectorAll('li')).toHaveLength(5);
    expect(within(welcome).getByTestId('welcome-guide-link').getAttribute('href')).toBe(
      'https://meztking.github.io/MCSuperMods/first-mod',
    );
    // One mode (ADR 0130 D1): no mode question.
    expect(within(welcome).queryByTestId('welcome-modes')).toBeNull();
    fireEvent.click(within(welcome).getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByTestId('welcome-dialog')).toBeNull());
    expect(screen.getByTestId('toolbar-home')).toBeTruthy();
    expect(screen.getByTestId('home')).toBeTruthy();
    await harness.menu('firstMod');
    expect(await screen.findByTestId('welcome-dialog')).toBeTruthy();
  });

  it('exports the resource pack and refuses an empty data pack with the reason', async () => {
    const harness = await renderApp();
    await harness.menu('exportResourcePack');
    await toast(/^Exported the resource pack\.$/);
    expect(harness.saved.map((entry) => entry.defaultName)).toEqual([
      `demo-${defaultTarget.id}.zip`,
    ]);
    await harness.menu('exportDataPack');
    await toast(NO_DATA_PACK_CONTENT);
    expect(harness.saved).toHaveLength(1);
  });

  it('exports the data pack and both packs once there is data pack content', async () => {
    const harness = await renderApp();
    addFunction(harness, ['say hi']);
    await act(() => harness.session.flushValidation());
    await harness.menu('exportDataPack');
    await toast(/^Exported the data pack\./);
    expect(harness.saved.map((entry) => entry.defaultName)).toEqual([
      `demo-${defaultTarget.id}-data.zip`,
    ]);
    await harness.menu('exportCombined');
    await toast(/^Exported the resource pack and the data pack\./);
    // No path in the line: Show in folder reaches it (B1203).
    const shown = screen.getByTestId('status-toast-action');
    expect(shown.textContent).toBe('Show in folder');
    await userEvent.setup().click(shown);
    expect(harness.revealed).toEqual(['/exports/both']);
    expect(harness.picks).toBe(1);
    expect(harness.written).toEqual([
      `demo-${defaultTarget.id}-resources.zip`,
      `demo-${defaultTarget.id}-data.zip`,
    ]);
  });

  it('installs the data pack into the world picked in the world picker', async () => {
    const harness = await renderApp();
    addFunction(harness, ['say hi']);
    await act(() => harness.session.flushValidation());
    await harness.menu('installDataPack');
    const picker = await screen.findByTestId('world-picker');
    expect(
      within(picker).getByText('Install data pack to a world — Official launcher'),
    ).toBeTruthy();
    expect(within(picker).getByTestId('world-row-Survival')).toBeTruthy();
    await userEvent.setup().click(within(picker).getByTestId('world-picker-submit'));
    await toast(/^Installed the data pack in your world\./);
    // ADR 0102 D3: the message names the backup the install made.
    await toast(
      /The world was backed up first as 2026-11-21_10-00-00\.zip \(Settings, World backups\)\./,
    );
    expect(harness.installs).toEqual([`Survival/demo-${defaultTarget.id}-data.zip`]);
  });

  it('offers Settings when no Minecraft folder is set for world install', async () => {
    const harness = await renderApp();
    harness.worlds = new Error('No Minecraft folder is configured.');
    addFunction(harness, ['say hi']);
    await act(() => harness.session.flushValidation());
    await harness.menu('installDataPack');
    const confirm = await screen.findByRole('button', { name: 'Open Settings' });
    expect(screen.getByText(/No Minecraft folder is configured/)).toBeTruthy();
    await userEvent.setup().click(confirm);
    expect(await screen.findByRole('dialog', { name: /Settings/ })).toBeTruthy();
  });

  it('counts rename references with the session registry of a plugin kind', async () => {
    // A kind whose registry (`function`) differs from its id: only the session's registry
    // knows it, so the default (built-in) lookup would count no references.
    const scriptKind: ElementKind = {
      id: 'test:script',
      schema: 'msm:function',
      folder: 'test_script',
      registry: 'function',
      lower: () => [],
    };
    const plugin = definePlugin({
      id: 'test.scripts',
      apiVersion: '^1.0.0',
      contributes: { elementKinds: [scriptKind] },
    });
    const harness = await renderApp({ plugins: [...builtInPlugins, plugin] });
    act(() => {
      harness.session.addElement({ id: 'demo:helper', kind: 'test:script', data: {} });
      harness.session.addElement({
        id: 'demo:all',
        kind: 'minecraft:tag/function',
        data: { values: ['demo:helper'] },
      });
      useUiStore.getState().select('demo:helper');
    });
    await act(() => harness.session.flushValidation());
    await harness.menu('renameElement');
    const dialog = await screen.findByTestId('rename-dialog');
    expect(within(dialog).getByText(/1 reference to demo:helper will be rewritten/)).toBeTruthy();
  });

  it('renames the selected element and reports the rewritten references', async () => {
    const harness = await renderApp();
    await harness.menu('renameElement');
    await toast('Select an element to rename.');
    addFunction(harness, ['say hi']);
    act(() => {
      harness.session.addElement({
        id: 'demo:main',
        kind: 'minecraft:function',
        data: { lines: ['function demo:greet'] },
      });
      useUiStore.getState().select('demo:greet');
    });
    await harness.menu('renameElement');
    const dialog = await screen.findByTestId('rename-dialog');
    expect(within(dialog).getByText(/1 reference to demo:greet will be rewritten/)).toBeTruthy();
    const user = userEvent.setup();
    const input = within(dialog).getByTestId('rename-input');
    await user.clear(input);
    await user.type(input, 'demo:hello');
    await user.click(within(dialog).getByTestId('rename-dialog-submit'));
    await toast('Renamed demo:greet to demo:hello; 1 reference rewritten.');
    expect(useUiStore.getState().selectedId).toBe('demo:hello');
    const main = harness.session.snapshot.project?.namespaces[0]?.elements.find(
      (element) => element.id === 'demo:main',
    );
    expect(main?.data).toEqual({ lines: ['function demo:hello'] });
    act(() => {
      harness.session.undo();
    });
    expect(
      harness.session.snapshot.project?.namespaces[0]?.elements.some((e) => e.id === 'demo:greet'),
    ).toBe(true);
  });
});

describe('App structure import and exports', () => {
  it('imports a structure through the dialog, then exports it as .nbt and .schem', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    harness.pickedFiles = [
      {
        name: 'Hut.nbt',
        path: '/picked/Hut.nbt',
        data: writeNbt(
          structureTemplateToNbt(
            { size: [1, 1, 1], palette: ['minecraft:stone'], blocks: [[0, 0, 0, 0]] },
            defaultTarget.dataVersion,
          ),
        ),
      },
    ];
    await harness.menu('importStructure');
    const dialog = await screen.findByTestId('import-files-dialog');
    expect(within(dialog).getByTestId('import-files-importers').textContent).toContain(
      'Sponge schematic (.schem)',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Choose files…' }));
    await toast('Imported 1 element(s) into demo.');
    expect(screen.queryByTestId('import-files-dialog')).toBeNull();
    expect(useUiStore.getState().selectedId).toBe('demo:hut');
    expect(harness.session.snapshot.undoLabel).toBe('Import 1 file');

    await act(() => harness.session.flushValidation());
    await harness.menu('exportStructures');
    await toast('Exported 1 structure file(s).');
    await harness.menu('exportSchematics');
    await toast('Exported 1 schematic(s).');
    expect(harness.written).toEqual(['demo/hut.nbt', 'demo/hut.schem']);
    expect(harness.writtenFolders).toEqual(['/exports/both', '/exports/both']);
  });

  it('says when there are no structures to export and offers the commands in the palette', async () => {
    const harness = await renderApp();
    await harness.menu('exportStructures');
    await toast('The project has no structure templates to export.');
    expect(harness.picks).toBe(0);
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    for (const id of ['importStructure', 'exportStructures', 'exportSchematics']) {
      expect(within(palette).getByTestId(`command-${id}`)).toBeTruthy();
    }
  });
});

describe('App library (starters and examples)', () => {
  const elementIds = (harness: Harness) =>
    harness.session.snapshot.project?.namespaces.flatMap((namespace) =>
      namespace.elements.map((element) => element.id),
    ) ?? [];

  it('creates a project from a starter chosen in the New project dialog', async () => {
    const harness = await renderApp({ plugins: [...builtInPlugins, fakeLibraryPlugin] });
    await harness.menu('newProjectFromStarter');
    const dialog = await screen.findByTestId('new-project-dialog');
    expect(within(dialog).queryByTestId('starter-needs_missing')).toBeNull();
    const user = userEvent.setup();
    await user.click(within(dialog).getByTestId('starter-test_starter'));
    await user.click(within(dialog).getByTestId('new-project-dialog-submit'));
    await toast(/New project from "Test starter"/);
    expect(elementIds(harness)).toEqual(
      expect.arrayContaining(['demo:item/ruby', 'demo:greet', 'demo:pack', 'minecraft:load']),
    );
  });

  it('offers a blank project when no plugin contributes a blank starter', async () => {
    const harness = await renderApp({
      plugins: builtInPlugins.filter((plugin) => plugin.id !== 'msm.library'),
    });
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    const user = userEvent.setup();
    await user.click(within(palette).getByTestId('command-newProjectFromStarter'));
    const dialog = await screen.findByTestId('new-project-dialog');
    expect(within(dialog).getByTestId('starter-blank')).toBeTruthy();
    await user.click(within(dialog).getByTestId('new-project-dialog-submit'));
    await toast(/^New project: /);
    expect(elementIds(harness)).toEqual(['demo:pack']);
  });

  it('copies an example, reports what it skipped and shows its notes', async () => {
    const harness = await renderApp({ plugins: [...builtInPlugins, fakeLibraryPlugin] });
    await harness.menu('examples');
    const dialog = await screen.findByTestId('examples-dialog');
    expect(within(dialog).queryByTestId('example-needs_missing')).toBeNull();
    const user = userEvent.setup();
    await user.click(within(dialog).getByTestId('example-test_example'));
    expect(within(dialog).getByTestId('example-notes').textContent).toBe(
      'Every face shows the same texture.',
    );
    await user.click(within(dialog).getByTestId('examples-copy'));
    const result = await within(dialog).findByTestId('examples-copy-result');
    expect(result.textContent).toContain('Added 1 element and 1 asset to demo.');
    expect(elementIds(harness)).toContain('demo:block/ruby_ore');
    expect(harness.session.snapshot.undoLabel).toBe('Copy example Ore block model');

    await user.click(within(dialog).getByTestId('examples-copy'));
    await waitFor(() =>
      expect(within(dialog).getByTestId('examples-copy-duplicates').textContent).toContain(
        'demo:block/ruby_ore',
      ),
    );
    expect(within(dialog).getByTestId('examples-copy-skipped-assets').textContent).toContain(
      'demo:textures/block/ruby_ore.png',
    );
    await user.click(within(dialog).getByTestId('examples-close'));
    await waitFor(() => expect(screen.queryByTestId('examples-dialog')).toBeNull());
    expect(useUiStore.getState().selectedId).toBe('demo:block/ruby_ore');
    expect((await screen.findByTestId('element-notes-text')).textContent).toBe(
      'Every face shows the same texture.',
    );
  });

  it('opens an example as a new project', async () => {
    const harness = await renderApp({ plugins: [...builtInPlugins, fakeLibraryPlugin] });
    await harness.menu('examples');
    const dialog = await screen.findByTestId('examples-dialog');
    const user = userEvent.setup();
    await user.click(within(dialog).getByTestId('example-test_example'));
    await user.click(within(dialog).getByTestId('examples-open-new'));
    await toast(/New project from example "Ore block model"/);
    expect(elementIds(harness)).toEqual(['demo:block/ruby_ore', 'demo:pack']);
  });
});

describe('App project target (ADR 0037 D4)', () => {
  // No built-in target is a test version since 26.4's release (B1213): a fixture one made from
  // the default, after it, read from the default's vendored data, with no change set and a
  // migration that changes nothing.
  const defaultBundle = targetById(defaultTargetId) as (typeof builtInTargets)[number];
  const { changes: _changes, ...fixture } = snapshotFixture(defaultBundle.target);
  const snapshotTarget: (typeof builtInTargets)[number]['target'] = {
    ...fixture,
    previous: defaultTargetId,
    migrateFrom: () => ({ changes: [], problems: [] }),
  };
  const withSnapshot = [{ ...defaultBundle, target: snapshotTarget }, ...builtInTargets];

  it('creates a project for the target chosen in the New project dialog', async () => {
    const harness = await renderApp({
      plugins: builtInPlugins.filter((plugin) => plugin.id !== 'msm.library'),
      targets: withSnapshot,
    });
    expect(screen.getByTestId('project-target').textContent).toBe(
      `For Minecraft ${targetById(defaultTargetId)?.target.mcVersion}`,
    );
    await harness.menu('newProjectFromStarter');
    const dialog = await screen.findByTestId('new-project-dialog');
    const user = userEvent.setup();
    const select = within(dialog).getByTestId('new-project-target') as HTMLSelectElement;
    expect(select.value).toBe(defaultTargetId);
    await user.selectOptions(select, snapshotTarget.id);
    await user.click(within(dialog).getByTestId('new-project-dialog-submit'));
    await toast(/^New project: /);
    expect(harness.session.snapshot.project?.targets).toEqual([snapshotTarget.id]);
    await waitFor(() =>
      expect(screen.getByTestId('project-target').textContent).toBe(
        `For Minecraft ${snapshotTarget.mcVersion}snapshot`,
      ),
    );
    expect(screen.getByTestId('project-target-snapshot')).toBeTruthy();
  });

  it('upgrades the target from the menu, shows it in the status bar and undoes it', async () => {
    const harness = await renderApp({ targets: withSnapshot });
    expect(screen.queryByTestId('project-target-snapshot')).toBeNull();
    await harness.menu('upgradeTarget');
    const dialog = await screen.findByTestId('upgrade-target-dialog');
    expect(within(dialog).queryByTestId(`upgrade-target-${defaultTargetId}`)).toBeNull();
    const option = within(dialog).getByTestId(`upgrade-target-${snapshotTarget.id}`);
    expect(within(option).getByTestId(`upgrade-target-${snapshotTarget.id}-snapshot`)).toBeTruthy();
    expect((await within(dialog).findByTestId('upgrade-target-summary')).textContent).toBe(
      '0 changes, 0 problems.',
    );
    const user = userEvent.setup();
    await user.click(within(dialog).getByTestId('upgrade-target-dialog-submit'));
    // Upgrading loads the second target and lowers the whole project again, which takes
    // more than findByText's default second when CI runs every package's tests at once.
    await screen.findByText(
      `Your mod now uses Minecraft ${snapshotTarget.mcVersion}.`,
      { ignore: 'script, style, body > [role="status"]' },
      { timeout: 10_000 },
    );
    expect(harness.session.snapshot.project?.targets).toEqual([snapshotTarget.id]);
    expect(screen.getByTestId('project-target').textContent).toBe(
      `For Minecraft ${snapshotTarget.mcVersion}snapshot`,
    );

    // Test in Minecraft and the runtime jar follow the project's target.
    harness.runtimeJar = new Uint8Array([1, 2, 3]);
    await act(async () => {
      await harness.session.testInMinecraft();
    });
    expect(harness.runtimeJarTargets.at(-1)).toBe(snapshotTarget.id);
    expect(harness.testRuns.at(-1)?.targetId).toBe(snapshotTarget.id);

    await act(async () => {
      harness.session.undo();
    });
    expect(harness.session.snapshot.project?.targets).toEqual([defaultTargetId]);
    expect(screen.getByTestId('project-target').textContent).toBe(
      `For Minecraft ${targetById(defaultTargetId)?.target.mcVersion}`,
    );
  });

  it('offers "Move to another Minecraft version…" in the palette', async () => {
    const harness = await renderApp();
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    const user = userEvent.setup();
    await user.click(within(palette).getByTestId('command-upgradeTarget'));
    const dialog = await screen.findByTestId('upgrade-target-dialog');
    await user.click(within(dialog).getByText('Not now'));
    await waitFor(() => expect(screen.queryByTestId('upgrade-target-dialog')).toBeNull());
  });
});

describe('App function problems', () => {
  it('puts the caret at the problem column within the line', async () => {
    const harness = await renderApp();
    addFunction(harness, ['say hi', 'say bogus']);
    await act(() => harness.session.flushValidation());
    const panel = screen.getByTestId('problems-panel');
    const row = await within(panel).findByRole('button', { name: /Expected a command/ });
    expect(row.textContent).toContain('line 2:5');
    await userEvent.setup().click(row);
    const editor = (await screen.findByTestId('function-editor-fallback')) as HTMLTextAreaElement;
    await waitFor(() => expect(document.activeElement).toBe(editor));
    expect(editor.selectionStart).toBe('say hi\nsay '.length);
  });

  it('navigates from a function problem to its line in the editor', async () => {
    const harness = await renderApp();
    addFunction(harness, ['say hi', 'bogus here']);
    await act(() => harness.session.flushValidation());
    const panel = screen.getByTestId('problems-panel');
    const row = await within(panel).findByRole('button', { name: /Expected a command/ });
    expect(row.textContent).toContain('line 2:1');
    await userEvent.setup().click(row);
    const editor = (await screen.findByTestId('function-editor-fallback')) as HTMLTextAreaElement;
    await waitFor(() => expect(document.activeElement).toBe(editor));
    expect(editor.selectionStart).toBe('say hi\n'.length);
    // The menu's export reports the blocking error instead of exporting.
    await harness.menu('exportDataPack');
    await toast('Fix 1 error first (see Problems).');
  });
});

describe('App Fabric mod jar export', () => {
  /** A valid `msm:block` (the "Simple block" template's data). */
  function addBlock(harness: Harness) {
    act(() => {
      harness.session.addElement({
        id: 'demo:ruby_block',
        kind: 'msm:block',
        data: {
          format: 1,
          model: 'minecraft:block/stone',
          display_name: 'Ruby Block',
          sound_type: 'stone',
          loot: 'self',
          item: { creative_tab: 'minecraft:building_blocks' },
          components: { 'msm:breakable': { hardness: 1.5, resistance: 6, tool: 'pickaxe' } },
        },
      });
    });
  }

  it('opens the dialog from the menu and passes the chosen option to the export', async () => {
    const harness = await renderApp();
    await harness.menu('exportFabricJar');
    const dialog = await screen.findByTestId('fabric-jar-dialog');
    const user = userEvent.setup();
    await user.click(within(dialog).getByLabelText('Separate runtime and GeckoLib (for modpacks)'));
    await user.click(within(dialog).getByTestId('fabric-jar-dialog-submit'));
    await toast(
      /^Exported the Fabric mod jar to the place you chose\. Put it in the mods folder with Fabric’s mod library\./,
    );
    expect(screen.getByTestId('status-toast-action').textContent).toBe('Show in folder');
    expect(harness.saved).toHaveLength(1);
    expect(harness.saved[0]?.defaultName).toMatch(/^[a-z][a-z0-9_-]+\.jar$/);
    expect(screen.queryByTestId('fabric-jar-dialog')).toBeNull();
  });

  it('blocks the export when the runtime jar is missing and the runtime is nested', async () => {
    const harness = await renderApp();
    await harness.menu('exportFabricJar');
    await userEvent.setup().click(await screen.findByTestId('fabric-jar-dialog-submit'));
    await toast('Export blocked by 1 error(s); nothing was written. See Problems.');
    expect(harness.saved).toHaveLength(0);
  });

  it('nests the runtime jar the platform supplies', async () => {
    const harness = await renderApp();
    harness.runtimeJar = new Uint8Array([1, 2, 3]);
    await harness.menu('exportFabricJar');
    await userEvent.setup().click(await screen.findByTestId('fabric-jar-dialog-submit'));
    await toast(/^Exported the Fabric mod jar to /);
    expect(harness.saved).toHaveLength(1);
    // ADR 0038 D4: the runtime of the project's target.
    expect(harness.runtimeJarTargets).toEqual([defaultTargetId]);
  });

  it('is gated by errors in any layer and offered in the palette and the Export menu', async () => {
    const harness = await renderApp();
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    expect(within(palette).getByTestId('command-exportFabricJar')).toBeTruthy();
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('command-palette')).toBeNull());
    addFunction(harness, ['bogus here']);
    await act(() => harness.session.flushValidation());
    await harness.menu('exportFabricJar');
    await toast('Fix 1 error first (see Problems).');
    expect(screen.queryByTestId('fabric-jar-dialog')).toBeNull();
  });

  it('notes on a vanilla pack export that blocks and items need the Fabric jar', async () => {
    const harness = await renderApp();
    await harness.menu('exportResourcePack');
    const plain = await toast(/^Exported the resource pack\./);
    expect(plain.textContent).not.toContain(MSM_CONTENT_NOTE);
    addBlock(harness);
    await act(() => harness.session.flushValidation());
    await harness.menu('exportResourcePack');
    // Through `toast`: this matcher also matches Radix's screen-reader copy of the toast.
    await toast((content) => content.includes(MSM_CONTENT_NOTE));
  });
});

describe('App Java project export', () => {
  /** The built-in plugins, which include `@msm/plugin-scripting`. */
  const withScripting: readonly Plugin[] = builtInPlugins;

  /** Replaces the session's Java project export with a stub returning `result`. */
  function stubJavaExport(harness: Harness, result: ExportResult) {
    const calls: (string | undefined)[] = [];
    harness.session.exportJavaProject = async (folder?: string) => {
      calls.push(folder);
      return result;
    };
    return calls;
  }

  async function openFromPalette(harness: Harness) {
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    const command = within(palette).getByTestId('command-exportJavaProject');
    expect(command.textContent).toContain('Export Java project…');
    await userEvent.setup().click(command);
    return screen.findByTestId('java-project-dialog');
  }

  it('opens the dialog from the palette, exports and offers Reveal', async () => {
    const harness = await renderApp();
    const calls = stubJavaExport(harness, {
      ok: true,
      problems: [],
      files: ['build.gradle.kts'],
      location: '/exports/java/demo_mod',
    });
    const dialog = await openFromPalette(harness);
    expect(within(dialog).getByTestId('java-project-note').textContent).toBe(
      JAVA_PROJECT_DIALOG_NOTE,
    );
    expect(within(dialog).queryByTestId('java-project-scripts-note')).toBeNull();
    await userEvent.setup().click(within(dialog).getByTestId('java-project-dialog-submit'));
    await toast('Java project written to /exports/java/demo_mod.');
    expect(calls).toEqual([undefined]);
    expect(screen.queryByTestId('java-project-dialog')).toBeNull();
    const reveal = screen.getByTestId('status-toast-action');
    expect(reveal.textContent).toBe('Reveal');
    await userEvent.setup().click(reveal);
    expect(harness.revealed).toEqual(['/exports/java/demo_mod']);
  });

  it('opens from the toolbar Export menu and stays quiet when the folder pick is cancelled', async () => {
    const harness = await renderApp();
    const calls = stubJavaExport(harness, { ok: true, problems: [], files: [], cancelled: true });
    const user = userEvent.setup();
    await chooseInToolbarMenu('toolbar-export-menu', 'export-java-project');
    await user.click(await screen.findByTestId('java-project-dialog-submit'));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(useUiStore.getState().message).toBeNull();
  });

  it('says why a non-empty folder blocks the export', async () => {
    const harness = await renderApp();
    const message = 'The folder /exports/java/demo_mod already exists and is not empty.';
    stubJavaExport(harness, {
      ok: false,
      problems: [{ code: FOLDER_NOT_EMPTY_CODE, severity: 'error', message }],
      files: [],
    });
    const dialog = await openFromPalette(harness);
    await userEvent.setup().click(within(dialog).getByTestId('java-project-dialog-submit'));
    await waitFor(() => expect(screen.getByTestId('status-toast-text').textContent).toBe(message));
  });

  it('lists the scripts it leaves out', async () => {
    const harness = await renderApp({ plugins: withScripting });
    stubJavaExport(harness, { ok: true, problems: [], files: [] });
    act(() => {
      harness.session.addElement({
        id: 'demo:glow',
        kind: SCRIPT_KIND,
        data: { lines: ['msm.log.info("hi");'] },
      });
    });
    await act(() => harness.session.flushValidation());
    const dialog = await openFromPalette(harness);
    expect(within(dialog).getByTestId('java-project-scripts-note').textContent).toBe(
      'This script goes into the Java project: demo:glow.',
    );
  });

  it('is gated by errors like the Fabric mod jar', async () => {
    const harness = await renderApp();
    const calls = stubJavaExport(harness, { ok: true, problems: [], files: [] });
    addFunction(harness, ['bogus here']);
    await act(() => harness.session.flushValidation());
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    expect(within(palette).queryByTestId('command-exportJavaProject')).toBeNull();
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('command-palette')).toBeNull());
    // File > "Export Java Project…" (main's menu command) reports the reason.
    await harness.menu('exportJavaProject');
    await toast('Fix 1 error first (see Problems).');
    expect(screen.queryByTestId('java-project-dialog')).toBeNull();
    expect(calls).toEqual([]);
  });

  it('edits a script in the Script Studio', async () => {
    const harness = await renderApp({ plugins: withScripting });
    act(() => {
      harness.session.addElement({
        id: 'demo:glow',
        kind: SCRIPT_KIND,
        data: { lines: ['msm.actions.define("demo:glow", (e) => {});'] },
      });
      useUiStore.getState().select('demo:glow');
    });
    const studio = await screen.findByTestId('script-studio');
    expect(within(studio).getByTestId('script-summary-handler').textContent).toBe('Action: Glow');
    expect(screen.getByText('Scripts')).toBeTruthy();
  });
});

describe('App blocks and items host (Effect Studio)', () => {
  it('enables "Paint icon" and opens the 18 by 18 effect icon in the texture editor', async () => {
    const harness = await renderApp();
    act(() => {
      harness.session.addElement({
        id: 'demo:frost_bite',
        kind: 'msm:effect',
        data: { format: 1, category: 'harmful', color: 0x88ccff },
      });
      useUiStore.getState().select('demo:frost_bite');
    });
    const button = (await screen.findByTestId('effect-paint-icon')) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    await userEvent.setup().click(button);
    const editor = await screen.findByTestId('texture-editor');
    expect(
      within(editor).getByLabelText('demo:textures/mob_effect/frost_bite.png, 18 by 18 pixels'),
    ).toBeTruthy();
  });
});

describe('App Test in Minecraft', () => {
  it('creates the test instance, then installs and launches from the dialog', async () => {
    const harness = await renderApp();
    harness.runtimeJar = new Uint8Array([1, 2, 3]);
    await harness.menu('testInMinecraft');
    const dialog = await screen.findByTestId('test-in-minecraft-dialog');
    expect(await within(dialog).findByTestId('test-in-minecraft-reason')).toBeTruthy();
    const submit = within(dialog).getByTestId('test-in-minecraft-dialog-submit');
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('button', { name: 'Create test instance' }));
    await within(dialog).findByTestId('test-in-minecraft-plan');
    expect(harness.testInstances).toBe(1);
    expect(submit.textContent).toBe('Install and launch');
    await user.click(submit);
    await toast(/^Put your mod in Minecraft’s mods folder\. Fabric’s mod library was added\./);
    expect(harness.testRuns).toHaveLength(1);
    expect(harness.testRuns[0]?.targetId).toBe(defaultTargetId);
    expect(harness.testRuns[0]?.modId).toMatch(/^[a-z][a-z0-9_-]+$/);
    expect(screen.queryByTestId('test-in-minecraft-dialog')).toBeNull();
  });

  it('blocks the run when the export has errors (runtime jar missing)', async () => {
    const harness = await renderApp();
    harness.testStatus = {
      ...blockedTestStatus,
      mode: 'install-only',
      reason: 'Start it.',
      location: officialLocation,
    };
    await harness.menu('testInMinecraft');
    const dialog = await screen.findByTestId('test-in-minecraft-dialog');
    await within(dialog).findByTestId('test-in-minecraft-plan');
    const submit = within(dialog).getByTestId('test-in-minecraft-dialog-submit');
    expect(submit.textContent).toBe('Install');
    await userEvent.setup().click(submit);
    await toast('Test in Minecraft blocked by 1 error(s); nothing was installed. See Problems.');
    expect(harness.testRuns).toHaveLength(0);
  });

  it('is offered in the palette and gated by errors', async () => {
    const harness = await renderApp();
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    expect(within(palette).getByTestId('command-testInMinecraft').textContent).toContain(
      'Test in Minecraft…',
    );
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('command-palette')).toBeNull());
    addFunction(harness, ['bogus here']);
    await act(() => harness.session.flushValidation());
    await harness.menu('testInMinecraft');
    await toast('Fix 1 error first (see Problems).');
    expect(screen.queryByTestId('test-in-minecraft-dialog')).toBeNull();
  });
});

describe('App per-pack export gating', () => {
  it('exports the resource pack while a function has an error, but not the data pack', async () => {
    const harness = await renderApp();
    addFunction(harness, ['bogus here']);
    await act(() => harness.session.flushValidation());
    await harness.menu('exportResourcePack');
    await toast(/^Exported the resource pack\./);
    expect(harness.saved.map((entry) => entry.defaultName)).toEqual([
      `demo-${defaultTarget.id}.zip`,
    ]);
    await harness.menu('exportDataPack');
    await toast('Fix 1 error first (see Problems).');
    await harness.menu('exportCombined');
    expect(harness.picks).toBe(0);
    expect(harness.saved).toHaveLength(1);
  });

  it('exports the data pack while a model has an error, but not the resource pack', async () => {
    const harness = await renderApp();
    addFunction(harness, ['say hi']);
    act(() => {
      harness.session.addElement({
        id: 'demo:broken',
        kind: 'minecraft:model',
        data: { parent: 5 },
      });
    });
    await act(() => harness.session.flushValidation());
    expect(
      harness.session.snapshot.problems.some(
        (problem) => problem.severity === 'error' && problem.elementId === 'demo:broken',
      ),
    ).toBe(true);
    await harness.menu('exportDataPack');
    await toast(/^Exported the data pack\./);
    expect(harness.saved.map((entry) => entry.defaultName)).toEqual([
      `demo-${defaultTarget.id}-data.zip`,
    ]);
    // A data-only export leaves the resource pack files out without a Problems row.
    expect(
      useUiStore
        .getState()
        .exportProblems.some((problem) => problem.code === 'export.layer-skipped'),
    ).toBe(false);
    await harness.menu('exportResourcePack');
    await toast(/^Fix \d+ errors? first/);
    expect(harness.saved).toHaveLength(1);
  });
});

describe('App go to definition', () => {
  it('opens the element under the function editor caret on F12', async () => {
    const harness = await renderApp();
    addFunction(harness, ['say hi']);
    act(() => {
      harness.session.addElement({
        id: 'demo:main',
        kind: 'minecraft:function',
        data: { lines: ['say first', 'function demo:greet'] },
      });
      useUiStore.getState().select('demo:main');
    });
    await act(() => harness.session.flushValidation());
    const editor = (await screen.findByTestId('function-editor-fallback')) as HTMLTextAreaElement;
    editor.focus();
    const caret = 'say first\nfunction demo:gr'.length;
    editor.setSelectionRange(caret, caret);
    fireEvent.keyDown(editor, { key: 'F12' });
    await waitFor(() => expect(useUiStore.getState().selectedId).toBe('demo:greet'));
  });

  it('reads the Monaco caret through the editor instance', () => {
    const host = document.createElement('div');
    host.dataset.testid = 'monaco-host';
    const input = document.createElement('div');
    host.append(input);
    document.body.append(host);
    const unregister = registerCaretReader(host, () => ({ line: 1, column: 12 }));
    expect(focusedLocation(input)).toEqual({ pointer: '/lines/1', column: 12 });
    unregister();
    expect(focusedLocation(input)).toBeNull();
    host.remove();
  });
});

describe('App install targets', () => {
  const openInstallMenu = async () => {
    await openToolbarMenu('toolbar-install-menu');
    return screen.findByTestId('install-target');
  };

  it('switches the install target through the Toolbar submenu and reads the status again', async () => {
    const harness = await renderApp();
    await waitFor(() => expect(useUiStore.getState().minecraft.locations).not.toBeNull());
    expect((await openInstallMenu()).textContent).toBe('Install to: Official launcher');
    // By keyboard: a pointer leaving a sub trigger closes its submenu in happy-dom.
    screen.getByTestId('install-target-change').focus();
    await userEvent.setup().keyboard('{ArrowRight}');
    const item = await screen.findByTestId('install-target-prism:My-Instance');
    const reads = harness.statusReads;
    // happy-dom has no layout; click the item without a pointer move (see Toolbar.test).
    fireEvent.click(item);
    await waitFor(() =>
      expect(useUiStore.getState().minecraft.status?.target?.id).toBe('prism:My-Instance'),
    );
    expect(harness.settingsSets).toEqual([{ installTarget: prismLocation.ref }]);
    expect(harness.statusReads).toBeGreaterThan(reads);
    expect(useUiStore.getState().minecraft.locations?.selected).toBe('prism:My-Instance');
    await toast(`Packs now install to Prism Launcher — My Instance (MC ${OTHER_VERSION}).`);
    const sentence = await openInstallMenu();
    expect(sentence.textContent).toContain(
      `Install to: Prism Launcher — My Instance (MC ${OTHER_VERSION})`,
    );
    // A version mismatch is only a warning: installs stay enabled.
    expect(sentence.textContent).toContain(mismatchWarning.message);
    expect(screen.getByTestId('install-resource').getAttribute('aria-disabled')).toBeNull();
  });

  it('repeats the version-mismatch warning after an install', async () => {
    const harness = await renderApp();
    harness.selectedId = 'prism:My-Instance';
    await act(async () => {
      useUiStore.getState().setMinecraftStatus(await harness.session.minecraftStatus());
    });
    await harness.menu('installResourcePack');
    const message = await toast(
      /^Installed the resource pack in Minecraft’s resource packs folder\./,
    );
    expect(message.textContent).toContain(mismatchWarning.message);
    expect(harness.resourceInstalls).toHaveLength(1);
  });

  it('disables installs with a reason when there is no target or it cannot take packs', async () => {
    const harness = await renderApp();
    harness.selectedId = null;
    await act(async () => {
      useUiStore.getState().setMinecraftStatus(await harness.session.minecraftStatus());
    });
    await harness.menu('installResourcePack');
    await toast('No Minecraft folder or launcher instance was found. Choose one in Settings.');
    expect(harness.resourceInstalls).toEqual([]);
    expect((await openInstallMenu()).textContent).toBe('No install target: choose one in Settings');
    expect(screen.getByTestId('install-resource-reason').textContent).toMatch(/launcher instance/);
    await userEvent.setup().keyboard('{Escape}');

    harness.selectedId = 'prism:Fresh';
    await act(async () => {
      useUiStore.getState().setMinecraftStatus(await harness.session.minecraftStatus());
    });
    await harness.menu('installResourcePack');
    await toast('Start the instance once so its game folder exists.');
    expect(harness.resourceInstalls).toEqual([]);
  });

  it('lists locations and added launcher folders in Settings and adds one', async () => {
    const harness = await renderApp();
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    await userEvent.setup().click(within(palette).getByTestId('command-chooseInstallTarget'));
    const dialog = await screen.findByTestId('settings-dialog');
    const list = await within(dialog).findByTestId('settings-locations');
    expect(
      (within(list).getByTestId('location-select-official:default') as HTMLInputElement).checked,
    ).toBe(true);
    expect(within(list).getByTestId('location-row-prism:Fresh').textContent).toContain(
      'Start the instance once',
    );
    expect(within(dialog).getByTestId('settings-status').textContent).toContain(
      `Official launcher — ${defaultTarget.mcVersion}`,
    );
    await userEvent.setup().click(within(dialog).getByTestId('settings-add-prism'));
    await waitFor(() =>
      expect(harness.settingsSets).toContainEqual({
        launchers: { prismDataDirs: ['/home/me/prism'], multimcRoots: [], curseForgeRoots: [] },
      }),
    );
    const root = await within(dialog).findByTestId('settings-root-0');
    expect(root.textContent).toContain('/home/me/prism');
    // Two Prism locations live under that folder, so no "No instances found" note.
    expect(root.textContent).not.toContain('No instances found');
    await userEvent.setup().click(within(dialog).getByTestId('location-select-prism:My-Instance'));
    await waitFor(() =>
      expect(harness.settingsSets).toContainEqual({ installTarget: prismLocation.ref }),
    );
    await userEvent.setup().click(within(dialog).getByTestId('settings-remove-root-0'));
    await waitFor(() => expect(harness.launchers.prismDataDirs).toEqual([]));
    await waitFor(() => expect(within(dialog).queryByTestId('settings-root-0')).toBeNull());
  });

  it('shows the missing-target line in Settings', async () => {
    const harness = await renderApp();
    harness.targetMissing = true;
    // Opening Settings reads the status (and the locations) again.
    await harness.menu('settings');
    expect((await screen.findByTestId('settings-target-missing')).textContent).toContain(
      'The chosen instance was not found',
    );
  });
});

const encodeJson = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

/** A minimal Bedrock geometry file as Blockbench exports it. */
const GLOOM_GEO = {
  format_version: '1.12.0',
  'minecraft:geometry': [
    {
      description: { identifier: 'geometry.gloom', texture_width: 64, texture_height: 64 },
      bones: [{ name: 'body', pivot: [0, 0, 0] }],
    },
  ],
};

describe('App Blockbench import', () => {
  it('imports from File > Import Blockbench Model… and reports refused files', async () => {
    const harness = await renderApp();
    harness.pickedFiles = [
      { name: 'Gloom.geo.json', path: '/picked/Gloom.geo.json', data: encodeJson(GLOOM_GEO) },
      { name: 'notes.json', path: '/picked/notes.json', data: encodeJson({}) },
    ];
    await harness.menu('importBlockbench');
    const dialog = await screen.findByTestId('import-files-dialog');
    expect(within(dialog).getByRole('heading', { name: 'Import Blockbench model' })).toBeTruthy();
    const listed = within(dialog).getByTestId('import-files-importers').textContent ?? '';
    expect(listed).toContain('Blockbench model (.bbmodel, .geo.json, .animation.json)');
    expect(listed).not.toContain('.schem');
    expect(within(dialog).getByTestId('import-files-note').textContent).toBe(
      BLOCKBENCH_IMPORT_NOTE,
    );
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('button', { name: 'Choose files…' }));
    await toast('Imported 1 element(s).');
    expect(harness.pickRequests.at(-1)).toEqual({
      title: 'Import Blockbench models',
      filters: [
        {
          name: 'Blockbench model (.bbmodel, .geo.json, .animation.json)',
          extensions: ['bbmodel', 'json'],
        },
      ],
    });
    expect(await within(dialog).findByText(/notes\.json is not a Blockbench model/)).toBeTruthy();
    expect(useUiStore.getState().selectedId).toBe('demo:entity/gloom');
    expect(harness.session.snapshot.undoLabel).toBe('Import 1 file');
  });

  it('keeps Blockbench out of the structure import and offers both in the palette', async () => {
    const harness = await renderApp();
    await harness.menu('importStructure');
    const dialog = await screen.findByTestId('import-files-dialog');
    expect(within(dialog).getByTestId('import-files-importers').textContent).not.toContain(
      'Blockbench',
    );
    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    expect(within(palette).getByTestId('command-importBlockbench').textContent).toContain(
      'Import Blockbench model…',
    );
    expect(within(palette).getByTestId('command-importStructure')).toBeTruthy();
  });
});

describe('App Fabric mod jar with entities', () => {
  function addEntity(harness: Harness) {
    act(() => {
      harness.session.addElement({
        id: 'demo:entity/gloom',
        kind: 'msm:geo_model',
        data: GLOOM_GEO,
      });
      harness.session.addElement({
        id: 'demo:gloom',
        kind: 'msm:entity',
        data: {
          format: 1,
          category: 'monster',
          size: { width: 0.6, height: 1.8 },
          spawn_egg: false,
          components: {
            'msm:animated_model': { model: 'demo:entity/gloom', texture: 'demo:entity/gloom' },
          },
        },
      });
    });
  }

  it('notes the GeckoLib download in the dialog and explains a failed download', async () => {
    // GeckoLib is on the versions that have its facts (ADR 0149 D6).
    const harness = await renderApp({ targetId: targetWith('geckolib') });
    harness.runtimeJar = new Uint8Array([1, 2, 3]);
    addEntity(harness);
    await act(() => harness.session.flushValidation());
    await harness.menu('exportFabricJar');
    const dialog = await screen.findByTestId('fabric-jar-dialog');
    expect(within(dialog).getByTestId('fabric-jar-geckolib-note').textContent).toBe(
      FABRIC_JAR_GECKOLIB_NOTE,
    );
    await userEvent.setup().click(within(dialog).getByTestId('fabric-jar-dialog-submit'));
    await toast(GECKOLIB_DOWNLOAD_MESSAGE);
    expect(harness.saved).toHaveLength(0);

    harness.geckolibJar = new Uint8Array([4, 5, 6]);
    await harness.menu('exportFabricJar');
    await userEvent.setup().click(await screen.findByTestId('fabric-jar-dialog-submit'));
    await toast(/^Exported the Fabric mod jar to /);
    expect(harness.saved).toHaveLength(1);
  });
});

describe('App AI helper (ADR 0041 D8)', () => {
  it('toggles the AI helper tab from the menu and the toolbar', async () => {
    const harness = await renderApp({ ai: fakeAi() });
    expect(screen.getByTestId('dock-tab-assistant').textContent).toBe('AI helper');
    await harness.menu('toggleAiHelper');
    expect(useUiStore.getState().rightDock).toBe('assistant');
    expect(await screen.findByTestId('ai-input')).toBeTruthy();
    await harness.menu('toggleAiHelper');
    expect(useUiStore.getState().rightDock).toBe('problems');
    await userEvent.setup().click(screen.getByTestId('toolbar-ai-helper'));
    expect(useUiStore.getState().rightDock).toBe('assistant');
  });

  it('lists the three AI helper commands in the palette', async () => {
    const harness = await renderApp({ ai: fakeAi() });
    addFunction(harness, ['say bogus']);
    await act(() => harness.session.flushValidation());
    await waitFor(() => expect(useAiPanelStore.getState().keyStatus?.set).toBe(true));
    act(() => useUiStore.getState().select('demo:greet'));
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    expect(within(palette).getByTestId('command-aiHelper').textContent).toContain('Open AI helper');
    expect(within(palette).getByTestId('command-aiExplainProblem').textContent).toContain(
      'Explain this problem with the AI helper',
    );
    expect(within(palette).getByTestId('command-aiAskElement').textContent).toContain(
      'Ask the AI helper about this element',
    );
  });

  it('hides "Explain this problem" without a key', async () => {
    const harness = await renderApp({ ai: fakeAi({ set: false, tail: null }) });
    addFunction(harness, ['say bogus']);
    await act(() => harness.session.flushValidation());
    await waitFor(() => expect(useAiPanelStore.getState().keyStatus?.set).toBe(false));
    act(() => useUiStore.getState().select('demo:greet'));
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    expect(within(palette).getByTestId('command-aiHelper')).toBeTruthy();
    expect(within(palette).queryByTestId('command-aiExplainProblem')).toBeNull();
  });

  it('opens the panel with the context block from "Explain" on a problem', async () => {
    const harness = await renderApp({ ai: fakeAi() });
    addFunction(harness, ['say bogus']);
    await act(() => harness.session.flushValidation());
    const panel = screen.getByTestId('problems-panel');
    await waitFor(() =>
      expect(
        within(panel)
          .getAllByTestId('problem-row')
          .some((row) => row.dataset.code === 'mcfunction.parse'),
      ).toBe(true),
    );
    const index = within(panel)
      .getAllByTestId('problem-row')
      .findIndex((row) => row.dataset.code === 'mcfunction.parse');
    await userEvent.setup().click(screen.getByTestId(`problem-explain-${index}`));
    expect(useUiStore.getState().rightDock).toBe('assistant');
    const context = await screen.findByTestId('ai-context');
    // The chip says it in plain words (ADR 0130 D5); the block sent keeps the code and message.
    expect(context.textContent).toContain('something in Greet needs fixing');
  });

  it("opens Settings on the helper's section from the panel without a key (ADR 0125 D5)", async () => {
    const scrolled: string[] = [];
    const scroll = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.dataset.testid ?? '');
    };
    try {
      await renderApp({ ai: fakeAi({ set: false, tail: null }) });
      const user = userEvent.setup();
      await user.click(screen.getByTestId('toolbar-ai-helper'));
      expect(await screen.findByTestId('ai-setup')).toBeTruthy();
      await user.click(screen.getByTestId('ai-open-settings'));
      const section = await screen.findByTestId('settings-ai');
      expect(section).toBeTruthy();
      await waitFor(() => expect(scrolled).toContain('settings-ai'));
      expect(within(section).getByTestId('ai-setup-key')).toBe(document.activeElement);
    } finally {
      HTMLElement.prototype.scrollIntoView = scroll;
    }
  });

  it('starts a new mod with the helper by its name, not a folder', async () => {
    const ai = fakeAi();
    const harness = await renderApp({ ai, noProject: true, defaultParent: '/docs/MCSuperMods' });
    const user = userEvent.setup();
    await harness.menu('newWithAi');
    const dialog = await screen.findByTestId('ai-start-dialog');
    expect(within(dialog).queryByText('Choose folder and build…')).toBeNull();
    await user.type(within(dialog).getByTestId('ai-start-name'), 'Ruby Mod');
    await user.type(within(dialog).getByTestId('ai-start-input'), 'A ruby sword.');
    await user.click(within(dialog).getByRole('button', { name: 'Make my mod' }));
    await waitFor(() => expect(harness.session.snapshot.root).toBe('/docs/MCSuperMods/Ruby Mod'));
    expect(harness.picks).toBe(0);
    await waitFor(() => expect(ai.starts.length).toBe(1));
    expect(ai.starts[0]?.text).toBe('A ruby sword.');
    expect(ai.starts[0]?.mode).toBe('build');
  });

  it('has no AI helper tab or toolbar button without the AI services', async () => {
    await renderApp();
    expect(screen.queryByTestId('dock-tab-assistant')).toBeNull();
    expect(screen.queryByTestId('toolbar-ai-helper')).toBeNull();
  });
});

describe('App Creator (ADR 0043 D3)', () => {
  /** How long a flow may take to run and lower its set (see the case below). */
  const CREATOR_FLOW_MS = 5000;

  it('opens the Creator from the menu, the toolbar and the palette', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    await harness.menu('creator');
    expect(await screen.findByTestId('creator-dialog')).toBeTruthy();
    await user.click(screen.getByTestId('creator-cancel'));
    await waitFor(() => expect(screen.queryByTestId('creator-dialog')).toBeNull());

    await openToolbarMenu();
    expect(screen.getByTestId('toolbar-creator').textContent).toBe('Make something…');
    fireEvent.click(screen.getByTestId('toolbar-creator'));
    expect(await screen.findByTestId('creator-dialog')).toBeTruthy();
    await user.click(screen.getByTestId('creator-cancel'));

    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    const command = within(palette).getByTestId('command-creator');
    expect(command.textContent).toContain('Create with the Creator…');
    await user.click(command);
    expect(await screen.findByTestId('creator-dialog')).toBeTruthy();
    await user.click(screen.getByTestId('creator-cancel'));
  });

  it('creates a set, selects its first element and reopens it with "Edit in Creator"', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    await chooseInToolbarMenu('toolbar-creator');
    await user.click(await screen.findByTestId('creator-flow-food'));
    // Choosing a flow runs it and lowers its set before the tabs show: about 0.5 s on its own
    // (measured, B1203), so the one-second default overran under the whole suite's load.
    await screen.findByTestId('creator-tab-elements', {}, { timeout: CREATOR_FLOW_MS });
    await waitFor(
      () =>
        expect((screen.getByTestId('creator-create') as HTMLButtonElement).disabled).toBe(false),
      { timeout: CREATOR_FLOW_MS },
    );
    await user.click(screen.getByTestId('creator-create'));
    await toast(
      /^Create Food: \d+ element\(s\) and file\(s\) changed\. Undo reverts them in one step\.$/,
    );
    expect(harness.session.snapshot.undoLabel).toBe('Create Food');
    const selected = useUiStore.getState().selectedId;
    expect(selected).not.toBeNull();
    act(() => useUiStore.getState().select('demo:ruby_apple'));
    await user.click(await screen.findByTestId('editor-edit-in-creator'));
    const dialog = await screen.findByTestId('creator-dialog');
    expect(within(dialog).getByRole('heading', { name: 'Edit: Food' })).toBeTruthy();
    expect(
      (
        await within(dialog).findByTestId(
          'creator-element-demo:ruby_apple',
          {},
          { timeout: CREATOR_FLOW_MS },
        )
      ).dataset.status,
    ).toBe('unchanged');
  });

  it('hides "Edit in Creator" for elements the Creator did not make', async () => {
    const harness = await renderApp();
    addFunction(harness, ['say hi']);
    act(() => useUiStore.getState().select('demo:greet'));
    expect(await screen.findByTestId('editor-studio')).toBeTruthy();
    expect(screen.queryByTestId('editor-edit-in-creator')).toBeNull();
  });
});

describe('App in one mode (ADR 0083, ADR 0130)', () => {
  it('shows Home beside the list, runs a tile, lists My things and Things to fix', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    expect(screen.getByTestId('toolbar-home')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Things in this mod' })).toBeTruthy();
    expect(screen.getByTestId('things-to-fix')).toBeTruthy();
    expect(screen.getByTestId('my-things-empty')).toBeTruthy();

    // The food tile offers its flows; the set lands in My things.
    await user.click(screen.getByTestId('home-tile-food'));
    await user.click(await screen.findByTestId('creator-flow-food'));
    await waitFor(() =>
      expect((screen.getByTestId('creator-create') as HTMLButtonElement).disabled).toBe(false),
    );
    await user.click(screen.getByTestId('creator-create'));
    await waitFor(() => expect(harness.session.snapshot.undoLabel).toBe('Create Food'));
    await user.click(screen.getByTestId('toolbar-home'));
    const things = await screen.findByTestId('my-things');
    expect(things.querySelectorAll('li').length).toBe(1);
    expect(things.textContent).toContain('Food');

    // Delete is one undo step.
    const card = things.querySelector('li');
    const key = card?.getAttribute('data-testid')?.replace('my-thing-', '') ?? '';
    await user.click(screen.getByTestId(`my-thing-menu-${key}`));
    await user.click(await screen.findByTestId('my-thing-delete'));
    await waitFor(() => expect(screen.queryByTestId('my-things')).toBeNull());
    expect(harness.session.snapshot.undoLabel).toMatch(/^Delete /);
    await user.click(screen.getByTestId('toolbar-undo'));
    expect(await screen.findByTestId('my-things')).toBeTruthy();
  });

  it('warns in plain words before deleting a thing that was already played (ADR 0102 D5)', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('home-tile-food'));
    await user.click(await screen.findByTestId('creator-flow-food'));
    await waitFor(() =>
      expect((screen.getByTestId('creator-create') as HTMLButtonElement).disabled).toBe(false),
    );
    await user.click(screen.getByTestId('creator-create'));
    await waitFor(() => expect(harness.session.snapshot.undoLabel).toBe('Create Food'));
    await act(() => harness.session.recordPlayed('play'));
    await user.click(screen.getByTestId('toolbar-home'));
    const things = await screen.findByTestId('my-things');
    const key = things.querySelector('li')?.getAttribute('data-testid')?.replace('my-thing-', '');
    await user.click(screen.getByTestId(`my-thing-menu-${key ?? ''}`));
    await user.click(await screen.findByTestId('my-thing-delete'));
    const confirm = await screen.findByTestId('confirm-dialog');
    expect(confirm.textContent).toContain('You have already played with');
    expect(confirm.textContent).not.toMatch(/[a-z0-9_]+:[a-z0-9_/]+/);
    expect(screen.getByTestId('my-things')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Delete anyway' }));
    await waitFor(() => expect(screen.queryByTestId('my-things')).toBeNull());
    expect(harness.session.snapshot.undoLabel).toMatch(/^Delete /);
  });

  it('opens the rule book from "Make things happen", making one when there is none', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    await user.click(screen.getByTestId('home-tile-rules'));
    await waitFor(() => expect(useUiStore.getState().selectedId).toMatch(/:rules$/));
    const id = useUiStore.getState().selectedId ?? '';
    expect(
      harness.session.snapshot.project?.namespaces
        .flatMap((namespace) => namespace.elements)
        .find((element) => element.id === id)?.kind,
    ).toBe('msm:rules');
    expect(screen.queryByTestId('home')).toBeNull();
    await harness.menu('home');
    expect(await screen.findByTestId('home')).toBeTruthy();
  });

  it('has no mode commands in the palette', async () => {
    const harness = await renderApp();
    addFunction(harness, ['say hi']);
    act(() => useUiStore.getState().select('demo:greet'));
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    for (const id of ['veryEasyMode', 'easyMode', 'advancedMode', 'toggleMode']) {
      expect(within(palette).queryByTestId(`command-${id}`)).toBeNull();
    }
    expect(within(palette).getByTestId('command-toggleRawJson').textContent).toContain(
      'Edit as raw text',
    );
  });
});

describe('App warnings for exported ids (ADR 0102 D5)', () => {
  it('asks before removing an exported element from the sidebar, not a fresh one', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    act(() => {
      harness.session.addElement({ id: 'demo:ruby', kind: 'msm:item' });
    });
    await act(() => harness.session.recordPlayed('play'));
    act(() => {
      harness.session.addElement({ id: 'demo:fresh', kind: 'msm:item' });
    });
    // The list names things (ADR 0130): each row's Remove sits beside its name.
    const removeOf = (id: string) =>
      within(screen.getByTestId(`element-row-${id}`).parentElement as HTMLElement).getByRole(
        'button',
        { name: /^Remove / },
      );
    await screen.findByTestId('element-row-demo:fresh');
    await user.click(removeOf('demo:fresh'));
    await waitFor(() => expect(harness.session.snapshot.undoLabel).toBe('Remove demo:fresh'));
    expect(screen.queryByTestId('confirm-dialog')).toBeNull();
    await user.click(removeOf('demo:ruby'));
    const confirm = await screen.findByTestId('confirm-dialog');
    expect(confirm.textContent).toContain('demo:ruby (item)');
    await user.click(within(confirm).getByRole('button', { name: 'Remove anyway' }));
    await waitFor(() =>
      expect(
        harness.session.snapshot.project?.namespaces[0]?.elements.some(
          (element) => element.id === 'demo:ruby',
        ),
      ).toBe(false),
    );
  });
});

describe('App showcase (ADR 0118 D1, D10; B569)', () => {
  afterEach(() => {
    usePreferences.setState({ showcaseOpen: false, showcaseClips: true });
  });

  /** The starter title of a library flow, as the Creator shows it. */
  function flowTitle(harness: Harness, id: string): string {
    const starter = harness.session.library.starters.find((entry) => entry.id === id);
    if (starter === undefined) throw new Error(`no flow ${id}`);
    return starter.title;
  }

  it('shows the cards on the Home of a mod with no things, and Make this opens the flow', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    const showcase = await screen.findByTestId('home-showcase');
    // Featured, the gallery's first row (ADR 0129 D1).
    expect(within(showcase).getByTestId('gallery-group-featured')).toBeTruthy();
    expect(within(showcase).getAllByText('Featured').length).toBeGreaterThan(0);
    expect(within(showcase).getByTestId('showcase-card-wood-set')).toBeTruthy();
    // A row shows only the cards that fit (ADR 0143 D2); later ones are behind Show all.
    await user.click(within(showcase).getByTestId('gallery-show-all-featured'));
    expect(within(showcase).getByTestId('showcase-card-rules')).toBeTruthy();
    // The Rules card has See the example as its main button, no Make this.
    expect(within(showcase).queryByTestId('showcase-make-rules')).toBeNull();
    await user.click(within(showcase).getByTestId('showcase-make-crop'));
    const creator = await screen.findByTestId('creator-dialog');
    expect(creator.textContent).toContain(flowTitle(harness, 'crop'));
  });

  it('shows every group of the gallery, and a deep card’s Make this opens its flow (ADR 0129 D1)', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    const gallery = await screen.findByTestId('home-gallery');
    expect(within(gallery).getByTestId('gallery-group-games')).toBeTruthy();
    // A row shows only the cards that fit (ADR 0143 D2): the deep card is behind Show all.
    await user.click(within(gallery).getByTestId('gallery-show-all-games'));
    const games = within(gallery).getByTestId('gallery-all-grid');
    const card = within(games)
      .getAllByTestId(/^gallery-make-flow-/)
      .at(-1);
    if (card === undefined) throw new Error('no games card');
    const flowId = (card.dataset.testid ?? '').replace('gallery-make-flow-', '');
    await user.click(card);
    const creator = await screen.findByTestId('creator-dialog');
    expect(creator.textContent).toContain(flowTitle(harness, flowId));
  });

  it('shows Home with the gallery while no mod is open', async () => {
    await renderApp({ noProject: true });
    expect(await screen.findByTestId('home-hero')).toBeTruthy();
    expect(await screen.findByTestId('home-gallery')).toBeTruthy();
  });

  it('gives Home the whole window with no mod open, and the dock only once opened (B970)', async () => {
    await renderApp({ noProject: true });
    await screen.findByTestId('home-hero');
    const main = screen.getByTestId('main-area');
    expect(main.dataset.layout).toBe('home');
    expect(main.className).toContain('grid-cols-[minmax(0,1fr)]');
    expect(screen.queryByText('No mod is open. Start one or open one from Home.')).toBeNull();
    expect(screen.queryByTestId('dock-tab-problems')).toBeNull();

    act(() => useUiStore.getState().setRightDock('problems'));
    expect(screen.getByTestId('main-area').dataset.layout).toBe('home-dock');
    expect(screen.getByTestId('dock-tab-problems')).toBeTruthy();
    expect(screen.queryByText('No mod is open. Start one or open one from Home.')).toBeNull();

    await userEvent.setup().click(screen.getByTestId('dock-close'));
    expect(screen.getByTestId('main-area').dataset.layout).toBe('home');
    expect(screen.queryByTestId('dock-tab-problems')).toBeNull();
    expect(screen.getByTestId('home-hero')).toBeTruthy();
  });

  it('keeps the sidebar and the dock, with no Close, while a mod is open (B970)', async () => {
    await renderApp();
    expect(screen.getByTestId('main-area').dataset.layout).toBe('mod');
    expect(screen.getByRole('navigation', { name: 'Things in this mod' })).toBeTruthy();
    expect(screen.getByTestId('dock-tab-problems')).toBeTruthy();
    expect(screen.queryByTestId('dock-close')).toBeNull();
  });

  it('folds to a link once the mod has things and remembers the choice', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    await screen.findByTestId('home-showcase');
    act(() => {
      harness.session.addElement({ id: 'demo:lamp', kind: 'msm:block', data: {} });
    });
    const show = await screen.findByTestId('home-showcase-show');
    expect(show.textContent).toBe('Show what you can make');
    expect(screen.queryByTestId('home-showcase')).toBeNull();
    await user.click(show);
    expect(await screen.findByTestId('home-showcase')).toBeTruthy();
    expect(usePreferences.getState().showcaseOpen).toBe(true);
    await user.click(screen.getByTestId('home-showcase-hide'));
    expect(await screen.findByTestId('home-showcase-show')).toBeTruthy();
    expect(usePreferences.getState().showcaseOpen).toBe(false);
  });

  it('See the example copies the Rules example into the open mod and shows its Rule book', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    // The Rules card is behind Featured's Show all (ADR 0143 D2).
    await user.click(await screen.findByTestId('gallery-show-all-featured'));
    await user.click(await screen.findByTestId('showcase-example-rules'));
    await waitFor(() => expect(harness.session.snapshot.undoLabel).toMatch(/^Copy example /));
    await waitFor(() => {
      const id = useUiStore.getState().selectedId ?? '';
      const element = harness.session.snapshot.project?.namespaces
        .flatMap((namespace) => namespace.elements)
        .find((entry) => entry.id === id);
      expect(element?.kind).toBe('msm:rules');
    });
  });

  it('without a mod, Make this asks for a name prefilled from the card, then opens the flow', async () => {
    const harness = await renderApp({ noProject: true, defaultParent: '/docs/MCSuperMods' });
    const user = userEvent.setup();
    const home = await screen.findByTestId('home');
    expect(within(home).getByTestId('home-new')).toBeTruthy();
    const showcase = within(home).getByTestId('home-showcase');
    await user.click(within(showcase).getByTestId('showcase-make-wood-set'));
    const name = (await screen.findByTestId('new-mod-name')) as HTMLInputElement;
    expect(name.value).toBe('Elm Mod');
    await user.click(screen.getByTestId('new-mod-dialog-submit'));
    await waitFor(() => expect(harness.session.snapshot.project).not.toBeNull());
    const creator = await screen.findByTestId('creator-dialog');
    expect(creator.textContent).toContain(flowTitle(harness, 'wood-set'));
  });

  it('puts the strip in New project, where Make this goes on to the flow wizard', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    await harness.menu('newProjectFromStarter');
    const strip = await screen.findByTestId('new-project-showcase');
    expect(within(strip).getByText('See what you can make')).toBeTruthy();
    await user.click(within(strip).getByTestId('showcase-make-crop'));
    expect(await screen.findByTestId('wizard-step-2')).toBeTruthy();
    expect(screen.queryByTestId('new-project-showcase')).toBeNull();
  });

  it('shows a showcased example clip card in the Examples gallery detail pane', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    await harness.menu('examples');
    await user.type(await screen.findByTestId('examples-search'), 'Onion crop');
    await user.click(await screen.findByTestId('example-example_msm_crop'));
    const clip = await screen.findByTestId('example-detail-clip');
    expect(within(clip).getByTestId('showcase-card-crop')).toBeTruthy();
    expect(within(clip).getByTestId('showcase-make-crop')).toBeTruthy();
  });
});

describe('App search doors (ADR 0124 D10, B667)', () => {
  // The panel is lazy: load its modules (and the module graph Vite transforms for them) before
  // the first test, so the field's wait measures the app and not the first transform under load.
  beforeAll(async () => {
    await Promise.all([
      import('../../src/renderer/src/search/SearchPanel'),
      import('../../src/renderer/src/search/run-action'),
      import('../../src/renderer/src/search/ResultPreview'),
    ]);
  });

  const ctrlK = () =>
    act(() => {
      fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    });

  it('opens from Ctrl/Cmd+K, Edit > Search… and the toolbar field, and gives focus back', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    const settings = screen.getByTestId('toolbar-save');
    settings.focus();
    await ctrlK();
    const dialog = await screen.findByTestId('search-dialog');
    expect(dialog.getAttribute('data-door')).toBe('toolbar');
    const field = await screen.findByTestId('search-field');
    await waitFor(() => expect(document.activeElement).toBe(field));
    // A second Ctrl+K while it is open does nothing.
    await ctrlK();
    expect(screen.getAllByTestId('search-dialog')).toHaveLength(1);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('search-dialog')).toBeNull());
    expect(document.activeElement).toBe(settings);

    // The app runs a command that arrives from the menu within DEDUPE_WINDOW_MS of the same
    // command from the keyboard only once, as the key press's menu echo. Here no echo comes and
    // a person's next door is far later than the test's, so the clock moves past the window
    // first: otherwise Edit > Search… is dropped whenever the steps above run in under 300 ms.
    const realNow = performance.now.bind(performance);
    const clock = vi
      .spyOn(performance, 'now')
      .mockImplementation(() => realNow() + DEDUPE_WINDOW_MS + 1);
    try {
      await harness.menu('search');
    } finally {
      clock.mockRestore();
    }
    expect(await screen.findByTestId('search-panel')).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('search-dialog')).toBeNull());

    const toolbarField = screen.getByTestId('toolbar-search');
    expect(toolbarField.getAttribute('aria-label')).toBe('Search or make anything');
    await user.click(toolbarField);
    expect((await screen.findByTestId('search-dialog')).getAttribute('data-door')).toBe('toolbar');
  });

  it('has the large bar on Home, and a letter typed on a door is kept', async () => {
    await renderApp();
    const bar = await screen.findByTestId('home-search-field');
    expect(bar.getAttribute('aria-label')).toBe('What do you want to make?');
    act(() => {
      bar.focus();
      fireEvent.keyDown(bar, { key: 'b' });
    });
    const dialog = await screen.findByTestId('search-dialog');
    expect(dialog.getAttribute('data-door')).toBe('start');
    const field = (await screen.findByTestId('search-field')) as HTMLInputElement;
    expect(field.value).toBe('b');
  });

  it('has the large bar on Home with and without a mod', async () => {
    const harness = await renderApp({ noProject: true, defaultParent: '/docs/MCSuperMods' });
    const home = await screen.findByTestId('home');
    expect(within(home).getByTestId('home-search-field')).toBeTruthy();
    expect(screen.queryByTestId('editor-search-field')).toBeNull();
    await act(async () => {
      await harness.session.newProject();
    });
    const withMod = await screen.findByTestId('home');
    await userEvent.setup().click(within(withMod).getByTestId('home-search-field'));
    expect((await screen.findByTestId('search-dialog')).getAttribute('data-door')).toBe('start');
  });

  it('finds a setting through the engine and opens Settings at its line', async () => {
    await renderApp();
    const user = userEvent.setup();
    await ctrlK();
    const field = await screen.findByTestId('search-field');
    await user.type(field, 'remember my searches');
    const row = await screen.findByTestId(
      'search-row-setting:remember-searches',
      {},
      { timeout: 20_000 },
    );
    await user.click(row);
    await waitFor(() => expect(screen.queryByTestId('search-dialog')).toBeNull());
    await waitFor(() =>
      expect(
        document.querySelector('[data-setting="remember-searches"]')?.getAttribute('data-marked'),
      ).toBe('true'),
    );
  }, 40_000);

  it('Make this with no mod asks the mod name, then opens the Creator with the answers', async () => {
    const harness = await renderApp({ noProject: true, defaultParent: '/docs/MCSuperMods' });
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('home-search-field'));
    await user.type(await screen.findByTestId('search-field'), 'blue sword');
    await user.click(await screen.findByTestId('search-row-flow:weapon', {}, { timeout: 20_000 }));
    const name = (await screen.findByTestId('new-mod-name')) as HTMLInputElement;
    expect(name.value).toMatch(/Mod$/);
    await user.click(screen.getByTestId('new-mod-dialog-submit'));
    await waitFor(() => expect(harness.session.snapshot.project).not.toBeNull());
    const creator = await screen.findByTestId('creator-dialog');
    expect(within(creator).getByTestId('creator-start-note')).toBeTruthy();
  }, 40_000);

  it('ranks the palette by the engine (the palette door) and offers Search everything', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    const ids = within(palette)
      .getAllByRole('option')
      .map((option) => option.getAttribute('data-testid'));
    // The empty query keeps the palette's order; Search everything comes last of the built-ins.
    expect(ids[0]).toBe('command-newProject');
    expect(ids).toContain('command-searchEverything');
    // No title holds these letters in order: the engine finds the packs by their words.
    expect(fuzzyScore('texture pack', 'Export resource pack…')).toBeNull();
    await user.type(within(palette).getByTestId('command-palette-input'), 'texture pack');
    expect(
      await within(palette).findByTestId('command-exportResourcePack', {}, { timeout: 20_000 }),
    ).toBeTruthy();
    await user.clear(within(palette).getByTestId('command-palette-input'));
    await user.type(within(palette).getByTestId('command-palette-input'), 'search everything');
    await user.click(await within(palette).findByTestId('command-searchEverything'));
    expect(await screen.findByTestId('search-dialog')).toBeTruthy();
  }, 40_000);
});

describe('App search: Ask the AI helper (ADR 0124 D12, B669)', () => {
  it('with a mod opens the panel with the words and the hints, and starts no run', async () => {
    const ai = fakeAi();
    await renderApp({ ai });
    const user = userEvent.setup();
    await waitFor(() => expect(useAiPanelStore.getState().keyStatus?.set).toBe(true));
    await act(() => {
      fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    });
    await user.type(await screen.findByTestId('search-field'), 'blue sword');
    await screen.findByTestId('search-row-flow:weapon', {}, { timeout: 20_000 });
    await user.click(await screen.findByTestId('search-ask-ai'));
    await waitFor(() => expect(screen.queryByTestId('search-dialog')).toBeNull());
    expect(useUiStore.getState().rightDock).toBe('assistant');
    const input = (await screen.findByTestId('ai-input')) as HTMLTextAreaElement;
    expect(input.value).toBe('blue sword');
    expect((await screen.findByTestId('ai-context')).textContent).toContain(
      'What the search found',
    );
    expect(ai.starts).toHaveLength(0);
  }, 40_000);

  it('with no mod opens New project with the AI helper and sends the hints with the first message', async () => {
    const ai = fakeAi();
    const harness = await renderApp({ ai, noProject: true, defaultParent: '/docs/MCSuperMods' });
    const user = userEvent.setup();
    await waitFor(() => expect(useAiPanelStore.getState().keyStatus?.set).toBe(true));
    await user.click(await screen.findByTestId('home-search-field'));
    await user.type(await screen.findByTestId('search-field'), 'blue sword');
    await screen.findByTestId('search-row-flow:weapon', {}, { timeout: 20_000 });
    await user.click(await screen.findByTestId('search-ask-ai'));
    const dialog = await screen.findByTestId('ai-start-dialog');
    expect(screen.queryByTestId('search-dialog')).toBeNull();
    expect((within(dialog).getByTestId('ai-start-input') as HTMLTextAreaElement).value).toBe(
      'blue sword',
    );
    expect(within(dialog).getByTestId('ai-start-context').textContent).toContain(
      'What the search found',
    );
    expect(ai.starts).toHaveLength(0);
    await user.type(within(dialog).getByTestId('ai-start-name'), 'Blue Mod');
    await user.click(within(dialog).getByRole('button', { name: 'Make my mod' }));
    await waitFor(() => expect(harness.session.snapshot.root).toBe('/docs/MCSuperMods/Blue Mod'));
    await waitFor(() => expect(ai.starts.length).toBe(1));
    const start = ai.starts[0];
    expect(start?.text).toBe('blue sword');
    expect(start?.mode).toBe('build');
    // The project block first, then the search's hints.
    expect(start?.contextBlocks).toHaveLength(2);
    expect(start?.contextBlocks[1]).toContain(HINTS_LEAD);
    expect(start?.contextBlocks[1]).toMatch(/- flow \S+ \(add_starter\)/);
  }, 40_000);

  it('without a key shows only the quiet line, no Ask the AI helper row', async () => {
    const ai = fakeAi({ set: false, tail: null });
    await renderApp({ ai });
    const user = userEvent.setup();
    await waitFor(() => expect(useAiPanelStore.getState().keyStatus?.set).toBe(false));
    await act(() => {
      fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    });
    await user.type(await screen.findByTestId('search-field'), 'blue sword');
    await screen.findByTestId('search-row-flow:weapon', {}, { timeout: 20_000 });
    expect(screen.queryByTestId('search-ask-ai')).toBeNull();
    expect(screen.getByTestId('search-ask-ai-line').textContent).toBe(NO_KEY_LINE);
  }, 40_000);
});

describe('templatesFirst (the search: Make a new one)', () => {
  const list = [
    { id: 'a', kind: 'msm:block' },
    { id: 'b', kind: 'msm:item' },
    { id: 'c', kind: 'msm:item' },
  ];
  it('puts the template, else the kind, first and leaves the list as it is without either', () => {
    expect(templatesFirst(list).map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
    expect(templatesFirst(list, 'msm:item').map((entry) => entry.id)).toEqual(['b', 'c', 'a']);
    expect(templatesFirst(list, 'msm:item', 'c').map((entry) => entry.id)).toEqual(['c', 'a', 'b']);
    expect(templatesFirst(list, 'unknown').map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('the Game and map Studio (ADR 0132 D1; B735)', () => {
  // The hub is a lazy view: its first import is transformed and evaluated here, outside the
  // one-second waits below, which a loaded machine's cold import overran (whole-suite run).
  beforeAll(async () => {
    await import('../../src/renderer/src/gamehub/GameHub');
  }, 60_000);
  beforeEach(() => {
    useHubStore.setState({
      open: false,
      projectKey: null,
      tab: 'game',
      catalogue: false,
      chosen: {},
    });
  });

  /** Adds a game to the open mod. */
  function addGame(harness: Harness): void {
    act(() => {
      harness.session.addElement({ id: 'demo:heart_thieves', kind: 'msm:game', data: {} });
    });
  }

  /** Closes the Studio and waits for it to go. */
  async function closeHub(): Promise<void> {
    fireEvent.click(await screen.findByTestId('game-hub-close'));
    await waitFor(() => expect(screen.queryByTestId('game-hub')).toBeNull());
  }

  it('opens for a mod with a game from its row, More, the palette and Home’s row', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    addGame(harness);

    // A game's row in the element list.
    await user.click(await screen.findByTestId('element-row-demo:heart_thieves'));
    expect(await screen.findByTestId('game-hub')).toBeTruthy();
    expect(useHubStore.getState().tab).toBe('game');
    expect((await screen.findByTestId('game-hub-game-name')).textContent).toContain('Your game');
    await closeHub();

    // More > Make a game or map….
    await openToolbarMenu();
    expect(screen.getByTestId('toolbar-game-hub').textContent).toBe('Make a game or map…');
    fireEvent.click(screen.getByTestId('toolbar-game-hub'));
    expect(await screen.findByTestId('game-hub')).toBeTruthy();
    await closeHub();

    // The palette, on a tab.
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    await user.click(within(palette).getByTestId('command-gameHubTeams'));
    expect(await screen.findByTestId('game-hub')).toBeTruthy();
    expect(useHubStore.getState().tab).toBe('teams');
    await closeHub();
    await harness.menu('commandPalette');
    await user.click(
      within(await screen.findByTestId('command-palette')).getByTestId('command-gameHub'),
    );
    expect(await screen.findByTestId('game-hub')).toBeTruthy();
    expect(useHubStore.getState().tab).toBe('game');
    await closeHub();

    // Home's Games and maps row: its lead card.
    act(() => useUiStore.getState().select(null));
    const gallery = await screen.findByTestId('home-gallery');
    const games = within(gallery).getByTestId('gallery-group-games');
    await user.click(within(games).getByTestId('gallery-make-lead-game-hub'));
    expect(await screen.findByTestId('game-hub')).toBeTruthy();
  });

  it('lets another row of the element list leave the Studio', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    addGame(harness);
    act(() => {
      harness.session.addElement({ id: 'demo:lamp', kind: 'msm:block', data: {} });
    });
    await user.click(await screen.findByTestId('element-row-demo:heart_thieves'));
    expect(await screen.findByTestId('game-hub')).toBeTruthy();
    await user.click(screen.getByTestId('element-row-demo:lamp'));
    await waitFor(() => expect(screen.queryByTestId('game-hub')).toBeNull());
    expect(useUiStore.getState().selectedId).toBe('demo:lamp');
  });

  it('makes a game type in a mod with no game: asks its name, adds it, opens the Studio', async () => {
    const harness = await renderApp();
    const user = userEvent.setup();
    const gallery = await screen.findByTestId('home-gallery');
    // Spleef is behind the Games row's Show all (ADR 0143 D2).
    await user.click(within(gallery).getByTestId('gallery-show-all-games'));
    const games = within(gallery).getByTestId('gallery-all-grid');
    await user.click(within(games).getByTestId('gallery-make-starter-spleef'));
    const dialog = await screen.findByTestId('game-name-dialog');
    const field = within(dialog).getByTestId('game-name-field') as HTMLInputElement;
    expect(field.value).toBe('Spleef');
    await user.clear(field);
    await user.type(field, 'Snow Pit');
    await user.click(within(dialog).getByTestId('game-name-dialog-submit'));
    expect(await screen.findByTestId('game-hub')).toBeTruthy();
    const game = harness.session.snapshot.project?.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((element) => element.kind === 'msm:game');
    expect(game?.id).toBe('demo:snow_pit');
    expect(harness.session.snapshot.undoLabel).toBe('Make Spleef');
  });

  it('finds Play with friends and the Studio’s tabs in the palette', async () => {
    const harness = await renderApp();
    await harness.menu('commandPalette');
    const palette = await screen.findByTestId('command-palette');
    for (const id of [
      'gameHub',
      'gameTypes',
      'gameHubTeams',
      'gameHubTimers',
      'gameHubAreas',
      'gameHubCommandBlocks',
      'gameHubMap',
      'gameHubStory',
      'gameHubLobby',
      'gameHubTestShare',
    ]) {
      expect(within(palette).getByTestId(`command-${id}`), id).toBeTruthy();
    }
  });
});
