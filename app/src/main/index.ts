/**
 * Main-process entry point. Wires the Node platform, IPC, the menu and the window.
 *
 * Smoke mode (`MSM_SMOKE=1`): the window is created hidden; the app exits 0 once the page has
 * loaded and the renderer reports `msm:v1:app:smokeReady`, or 1 after 30 seconds.
 *
 * @packageDocumentation
 */

import { join } from 'node:path';
import { type ModelClient, ScriptedModelClient } from '@msm/ai';
import { createNodeInstallFileSystem, nodeBedrockEnv, nodeEnv } from '@msm/interop/node';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Notification,
  nativeImage,
  safeStorage,
  session,
  shell,
} from 'electron';
import { EventChannels, InvokeChannels } from '../shared/ipc-channels';
import { createAiKeyStore } from './ai/ai-key-store';
import { createAiService } from './ai/ai-service';
import { aiPicturesKeyFile, createAiPicturesService } from './ai-pictures/ai-pictures-service';
import { fakeProvider } from './ai-pictures/fake';
import { registerAppSchemePrivileges } from './app-scheme';
import { nodeStartProcess } from './convert-world/node';
import { smokeConvertWorld } from './convert-world/smoke';
import { smokeCopyBuilding } from './copy-building/smoke';
import { type CrashRecovery, createCrashRecovery, withCrashRecovery } from './crash-recovery';
import { applySoftwareDrawing, createDrawingService, createRestart, smokeDrawing } from './drawing';
import {
  applyE2eHooks,
  e2eConverterDeps,
  e2eOpenExternal,
  e2ePublishDeps,
  readE2eAiScript,
  readE2eCatalogue,
  readE2eConverter,
  readE2eHooks,
  readE2eModrinth,
  readE2eNewInstall,
  readE2eRuntimeDir,
  readE2eTogether,
  readE2eTogetherAutosaveMs,
} from './e2e-hooks';
import {
  registerConvertWorldEvents,
  registerIpc,
  registerLocalServerEvents,
  registerPlayEvents,
} from './ipc';
import { installMenu, registerMenuIpc } from './menu';
import { appOrigins, installPermissionHandlers } from './permissions';
import { bedrockDevE2eDeps, createLazyBedrockDevService } from './platform/bedrock-dev-lazy';
import { createLazyBedrockExportService } from './platform/bedrock-export-lazy';
import { CONVERT_JOBS_HEAP_MB } from './platform/convert-world';
import { processJavaEnv } from './platform/local-server';
import { createNodePlatform, type NativeDialogs } from './platform/node-platform';
import { createPlayScreenshotsReader } from './platform/play-screenshots';
import { createPluginCatalogue } from './platform/plugin-catalogue';
import { cataloguePublicKey } from './platform/plugin-catalogue-facts';
import { withPluginDev } from './platform/plugin-dev';
import { createPluginsService } from './platform/plugins';
import { createLazyHistoryService } from './platform/project-history';
import { createLazyPublishService } from './platform/publish-lazy';
import { startSafeMode, type UsableWatch, watchUsable } from './platform/safe-mode';
import { readSoftwareDrawingSync, resolveMsmHome } from './platform/settings';
import { createLazyTemplatesService } from './platform/templates-lazy';
import { createLazyTogetherService } from './platform/together';
import { createUpdateLog } from './update-log';
import { type AutoUpdaterLike, createUpdater, updateDisabledReason } from './updater';
import { createMainWindow } from './window';
import { registerZoom } from './zoom';

const smoke = process.env.MSM_SMOKE === '1';

// ADR 0035 D1a: the renderer is served from `msm-app://app/`; the scheme's privileges must be
// registered before `app.ready`.
registerAppSchemePrivileges();

/** Whether this is a smoke or end-to-end run (the updater's `test-run` rule). */
function isTestRun(env: NodeJS.ProcessEnv): boolean {
  return updateDisabledReason({ isPackaged: true, platform: 'win32', env }) === 'test-run';
}

function focusedWindow(): BrowserWindow | null {
  return BrowserWindow.getFocusedWindow();
}

const electronDialogs: NativeDialogs = {
  async pickDirectory({ title, mustBeEmpty, defaultPath }) {
    const parent = focusedWindow();
    const properties: Electron.OpenDialogOptions['properties'] = mustBeEmpty
      ? ['openDirectory', 'createDirectory', 'promptToCreate']
      : ['openDirectory'];
    const options: Electron.OpenDialogOptions = {
      title,
      properties,
      ...(defaultPath === undefined ? {} : { defaultPath }),
    };
    const result =
      parent === null
        ? await dialog.showOpenDialog(options)
        : await dialog.showOpenDialog(parent, options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  },
  async pickExportFolder({ title }) {
    const parent = focusedWindow();
    const options: Electron.OpenDialogOptions = {
      title,
      properties: ['openDirectory', 'createDirectory', 'promptToCreate'],
    };
    const result =
      parent === null
        ? await dialog.showOpenDialog(options)
        : await dialog.showOpenDialog(parent, options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  },
  async confirmDiscard(message) {
    const parent = focusedWindow();
    const options: Electron.MessageBoxOptions = {
      type: 'warning',
      buttons: ['Discard changes', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      message,
    };
    const { response } =
      parent === null
        ? await dialog.showMessageBox(options)
        : await dialog.showMessageBox(parent, options);
    return response === 0;
  },
  async openFiles({ title, filters }) {
    const parent = focusedWindow();
    const options: Electron.OpenDialogOptions = {
      title,
      properties: ['openFile', 'multiSelections'],
      ...(filters === undefined ? {} : { filters }),
    };
    const result =
      parent === null
        ? await dialog.showOpenDialog(options)
        : await dialog.showOpenDialog(parent, options);
    return result.canceled ? [] : result.filePaths;
  },
  async saveFilePath({ title, defaultName, filters }) {
    const parent = focusedWindow();
    const options: Electron.SaveDialogOptions = {
      title,
      defaultPath: defaultName,
      ...(filters === undefined ? {} : { filters }),
    };
    const result =
      parent === null
        ? await dialog.showSaveDialog(options)
        : await dialog.showSaveDialog(parent, options);
    return result.canceled || result.filePath === undefined || result.filePath === ''
      ? null
      : result.filePath;
  },
};

/** Scales a PNG so its longer edge is `size` pixels, keeping the aspect ratio. */
function resizePng(png: Uint8Array, size: number): Uint8Array {
  const image = nativeImage.createFromBuffer(
    Buffer.from(png.buffer, png.byteOffset, png.byteLength),
  );
  if (image.isEmpty()) throw new Error('The texture is not a readable PNG.');
  const { width, height } = image.getSize();
  const resized = image.resize(width >= height ? { width: size } : { height: size });
  return new Uint8Array(resized.toPNG());
}

/**
 * Decodes a model's picture for Copy a building (ADR 0145 A7): PNG or JPEG to BGRA with the
 * alpha multiplied in, made smaller when a side is longer than `maxSide`. `null` when Chromium
 * cannot read it.
 */
async function decodePicture(
  bytes: Uint8Array,
  maxSide: number,
): Promise<{ width: number; height: number; bgra: Uint8Array } | null> {
  // Each of the three steps holds main for as long as the picture is large (about 100 ms for
  // the decoding of 6000 by 3000 pixels, measured by B1123), so other work runs between them.
  const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  let image = nativeImage.createFromBuffer(
    Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength),
  );
  if (image.isEmpty()) return null;
  const { width, height } = image.getSize();
  if (Math.max(width, height) > maxSide) {
    await turn();
    image = image.resize({
      ...(width >= height ? { width: maxSide } : { height: maxSide }),
      quality: 'good',
    });
  }
  await turn();
  const size = image.getSize();
  // A copy over a buffer of its own, so it can be handed to the worker.
  return { width: size.width, height: size.height, bgra: Uint8Array.from(image.toBitmap()) };
}

const msmHome = resolveMsmHome(process.env, app.getPath('home'));

// B1159 (ADR 0147 D15, A14): **Draw without the graphics card**. Its switches go on before
// `ready`; the service listens for `gpu-info-update` from now on, since the WebGL status is
// right only after the first one (30 to 150 ms after `ready`).
const softwareDrawing = readSoftwareDrawingSync(msmHome);
applySoftwareDrawing(softwareDrawing, app.commandLine);
const restart = createRestart({
  relaunch: () => app.relaunch(),
  exit: (code) => app.exit(code),
  closeWindows() {
    for (const window of BrowserWindow.getAllWindows()) window.close();
  },
  hasWindows: () => BrowserWindow.getAllWindows().length > 0,
});
const drawing = createDrawingService({
  app,
  softwareDrawing,
  save: (on) => platform.settings.setSoftwareDrawing(on),
  restart: () => restart.request(),
});

// ADR 0035: third-party plugin folders under `<msmHome>/plugins/`; main reads, never runs them.
// B870: when the window's page stops, main starts it again and names the plugins that were
// running; a second stop soon after turns third-party plugins off for the rest of this run.
// Smoke runs end on a stop instead (`runSmoke`).
// B843 (ADR 0137 D8): safe mode, by `--safe-mode` or after two starts in a row that never
// reached a usable window; its marks are not kept in smoke and end-to-end runs.
const safeMode = startSafeMode({
  msmHome,
  argv: process.argv,
  keepMarks: !smoke && (!isTestRun(process.env) || process.env.MSM_E2E_SAFE_MODE_MARKS === '1'),
});
const crashes = smoke ? undefined : createCrashRecovery();
// A stop of the page also counts toward safe mode while the run is not yet usable.
const recovery: CrashRecovery | undefined =
  crashes === undefined
    ? undefined
    : {
        ...crashes,
        onGone(reason) {
          if (reason !== 'clean-exit') usableWatch?.gone(reason);
          return crashes.onGone(reason);
        },
      };
// B858 (ADR 0137 D8, D9): the catalogue's signed index, links, updates and recall. Test runs
// never reach the network, but for an e2e run pointed at its local fixture server (B862).
const e2eCatalogue = readE2eCatalogue(process.env);
const catalogue = createPluginCatalogue({
  msmHome,
  publicKey: cataloguePublicKey(),
  installer: () => pluginFolders,
  network: !smoke && !isTestRun(process.env),
  ...(e2eCatalogue === null
    ? {}
    : (({ templatesBaseUrl: _templates, ...plugins }) => ({ ...plugins, network: true }))(
        e2eCatalogue,
      )),
});
// B1456 (ADR 0161 D4, D8): My templates and the templates catalogue, a lazy chunk, read with the
// plugins' one key and rules; an e2e run may point it at its local fixture server too.
const templateDialogs = applyE2eHooks(electronDialogs, readE2eHooks(process.env));
const templates = createLazyTemplatesService({
  msmHome,
  publicKey: cataloguePublicKey(),
  network: !smoke && !isTestRun(process.env),
  lookForUpdates: async () => (await catalogue.view('never')).lookForUpdates,
  openFiles: (opts) => templateDialogs.openFiles(opts),
  saveFilePath: (opts) => templateDialogs.saveFilePath(opts),
  openExternal: e2eOpenExternal(process.env) ?? ((url) => shell.openExternal(url)),
  ...(e2eCatalogue === null
    ? {}
    : {
        publicKey: e2eCatalogue.publicKey,
        network: e2eCatalogue.templatesBaseUrl !== null,
        baseUrls: e2eCatalogue.templatesBaseUrl === null ? [] : [e2eCatalogue.templatesBaseUrl],
        hosts: e2eCatalogue.hosts,
        ca: e2eCatalogue.ca,
        resolve: e2eCatalogue.resolve,
        isForbiddenAddress: e2eCatalogue.isForbiddenAddress,
      }),
});
const pluginFolders = createPluginsService({
  msmHome,
  openPath: (path) => shell.openPath(path),
  safeMode,
  stoppedTwice: () => crashes?.pluginsOff() ?? false,
  turnBackOnAfterStops: () => crashes?.turnPluginsBackOn(),
  pickPackageFile: () => pickPluginPackage(),
  trashItem: (path) => shell.trashItem(path),
  recalls: () => catalogue.recalls(),
});
// Dev mode (ADR 0137 D11, B859): folders of plugins being built, watched, outside the lock file.
const pluginDev = withPluginDev(pluginFolders, {
  msmHome,
  pickFolder: () =>
    applyE2eHooks(electronDialogs, readE2eHooks(process.env)).pickDirectory({
      title: 'Load a plugin I am building',
    }),
});
pluginDev.onDevChange((change) => {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.webContents.isDestroyed()) {
      window.webContents.send(EventChannels.pluginsDevChanged, change);
    }
  }
});
const pluginsAndCatalogue = {
  ...pluginDev,
  catalogue: catalogue.view,
  cataloguePicture: catalogue.picture,
  stageFromCatalogue: catalogue.stage,
  stageFromLink: catalogue.stageLink,
  setLookForUpdates: catalogue.setLookForUpdates,
};
const plugins =
  recovery === undefined ? pluginsAndCatalogue : withCrashRecovery(pluginsAndCatalogue, recovery);
let usableWatch: UsableWatch | null = null;

/** Asks for a `.msmplugin` with the system dialog. */
async function pickPluginPackage(): Promise<string | null> {
  // Through the e2e hooks too (`MSM_E2E_PICK_FILES`), so a spec can add a plugin from a file.
  const [path] = await applyE2eHooks(electronDialogs, readE2eHooks(process.env)).openFiles({
    title: 'Add a plugin',
    filters: [{ name: 'MCSuperMods plugins', extensions: ['msmplugin'] }],
  });
  return path ?? null;
}

/** Watches the first window for safe mode's usable mark (ADR 0137 D8, S11). */
function watchWindow(window: BrowserWindow): void {
  if (usableWatch !== null || smoke) return;
  const watch = watchUsable(safeMode, () =>
    window.webContents.isDestroyed()
      ? Promise.resolve(false)
      : window.webContents.executeJavaScript('1').then(
          () => true,
          () => false,
        ),
  );
  usableWatch = watch;
  const contentsId = window.webContents.id;
  window.webContents.on('did-finish-load', () => watch.loaded());
  window.on('unresponsive', () => watch.unresponsive());
  window.on('closed', () => watch.closed());
  ipcMain.on(EventChannels.pluginsStarted, (event) => {
    if (event.sender.id === contentsId) watch.pluginsStarted();
  });
}

const e2eConverter = readE2eConverter(process.env);
const e2eModrinth = readE2eModrinth(process.env);
const platform = createNodePlatform({
  async info() {
    return {
      version: app.getVersion(),
      electron: process.versions.electron ?? 'unknown',
      platform: process.platform,
    };
  },
  dialogs: applyE2eHooks(electronDialogs, readE2eHooks(process.env)),
  showItemInFolder: (path) => shell.showItemInFolder(path),
  // ADR 0133 D5: instances and servers MSM made are removed into the recycle bin.
  trashItem: (path) => shell.trashItem(path),
  openPath: (path) => shell.openPath(path),
  resizePng,
  decodePicture,
  msmHome,
  installEnv: nodeEnv(),
  // ADR 0083 D6: Very easy's new projects; test runs keep them under the MSM home.
  documentsDir: isTestRun(process.env) ? join(msmHome, 'Documents') : app.getPath('documents'),
  // "What's new" never opens by itself in smoke and end-to-end runs (unless an e2e run asks
  // for a brand-new install's Welcome, `MSM_E2E_NEW_INSTALL`).
  suppressWhatsNew: isTestRun(process.env) && !readE2eNewInstall(process.env),
  // The menu exists only once the app is ready; before that the start-up read installs it.
  onRecentChanged: (recent) => {
    if (app.isReady()) installMenu(recent);
  },
  // The Windows taskbar jump list; elsewhere a no-op.
  addRecentDocument: (root) => {
    if (process.platform === 'win32') app.addRecentDocument(root);
  },
  clearRecentDocuments: () => {
    if (process.platform === 'win32') app.clearRecentDocuments();
  },
  // ADR 0038 D4: packaged, `resources/runtime/msm_runtime-mc-<mc>.jar`; from source, the
  // Gradle output of `engine-mod/` next to `app/` (the app path is `app/` under electron-vite).
  // ADR 0159 D6 (B1412): the NeoForge runtime beside it, `msm_runtime-neoforge-mc-<mc>.jar`, from
  // source `engine-mod/neoforge/`'s output; an e2e folder holds both (the patterns never mix).
  runtimeJar: {
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    ...(readE2eRuntimeDir(process.env) === null
      ? {
          devLibsDir: join(app.getAppPath(), '..', 'engine-mod', 'build', 'libs'),
          devNeoForgeLibsDir: join(
            app.getAppPath(),
            '..',
            'engine-mod',
            'neoforge',
            'build',
            'libs',
          ),
        }
      : { devLibsDir: readE2eRuntimeDir(process.env) as string }),
  },
  // ADR 0134 (B788): packaged, `resources/runtime/msm_paper-mc-<mc>.jar` beside the Fabric
  // runtime; from source, the Gradle output of `engine-paper/`. The e2e folder may hold both
  // runtimes: their name patterns never match each other's jars.
  paperRuntimeJar: {
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    devLibsDir:
      readE2eRuntimeDir(process.env) ??
      join(app.getAppPath(), '..', 'engine-paper', 'build', 'libs'),
  },
  // ADR 0033 D2: packaged, `resources/runtime/gradle-wrapper/`; from source, `engine-mod/`'s
  // own wrapper.
  gradleWrapper: {
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    devEngineModDir: join(app.getAppPath(), '..', 'engine-mod'),
  },
  // ADR 0026 D5: Fabric API downloads are cached in the app's user-data folder; so is the
  // GeckoLib jar (ADR 0029 D4), under `downloads/geckolib/`.
  testInMinecraft: {
    cacheDir: join(app.getPath('userData'), 'downloads'),
    env: { localAppData: process.env.LOCALAPPDATA, programFiles: process.env.ProgramFiles },
  },
  // ADR 0133 D9: the local server's Java search reads JAVA_HOME, PATH and LOCALAPPDATA.
  localServer: { javaEnv: processJavaEnv(process.env) },
  // B1149: an e2e run's stand-in converter (`MSM_E2E_CONVERTER`), run with Electron's Node.
  ...(e2eConverter === null
    ? {}
    : { convertWorld: e2eConverterDeps(e2eConverter, process.execPath, nodeStartProcess) }),
  // B1240: an e2e run's local Modrinth stub (`MSM_E2E_MODRINTH`) for Find online.
  ...(e2eModrinth === null ? {} : { onlinePacks: { stubBase: e2eModrinth } }),
});

// ADR 0041: the AI helper. The key is encrypted with `safeStorage` in `<msmHome>/ai-key.bin`;
// the Claude SDK is a lazy chunk (`ai-client-*.js`) loaded on the first run or key test.
const e2eAiScript = readE2eAiScript(process.env);
const aiService = createAiService({
  keyStore: createAiKeyStore({ msmHome, safeStorage }),
  settings: () => platform.settings.aiSettings(),
  async loadClient(apiKey): Promise<ModelClient> {
    const { createAnthropicModelClient } = await import('@msm/ai/sdk');
    return createAnthropicModelClient({ apiKey });
  },
  // Copy a building (B1124): the plan tool of a photo run, its schema and checker from
  // `@msm/buildings`, loaded at the first photo run.
  async buildingPlanTool() {
    const plan = await import('@msm/buildings/plan');
    return {
      inputSchema: plan.buildingPlanProposalJsonSchema('lean') as unknown as Record<
        string,
        unknown
      >,
      check: plan.checkBuildingPlanProposal,
    };
  },
  ...(e2eAiScript === null ? {} : { scriptedClient: new ScriptedModelClient(e2eAiScript) }),
});

// ADR 0093: AI pictures. One encrypted key per image service in
// `<msmHome>/ai-pictures-<service>-key.bin`; requests go out from main only.
const aiPictures = createAiPicturesService({
  msmHome,
  keyStore: (service) =>
    createAiKeyStore({
      msmHome,
      safeStorage,
      fileName: aiPicturesKeyFile(service),
      logLabel: 'MSM AI pictures',
    }),
  ...(process.env.MSM_E2E_AI_PICTURES_FAKE === '1' ? { fake: fakeProvider } : {}),
});

// ADR 0152 (B1263): Publish to Modrinth. The token is encrypted with `safeStorage` in
// `<msmHome>/modrinth-token.bin`; the write client is a lazy chunk loaded on the first call. An
// e2e run with `MSM_E2E_MODRINTH` sends to its local stub with a made-up token in memory.
// Screenshots from Play (B1262) are read from the game folder Play last reported.
let playGameDir: string | null = null;
platform.play.onStatus((status) => {
  if (status.gameDir !== null) playGameDir = status.gameDir;
});
const publish = createLazyPublishService({
  ...(e2eModrinth === null
    ? { token: { kind: 'file', msmHome, safeStorage } }
    : e2ePublishDeps(e2eModrinth)),
  screenshots: createPlayScreenshotsReader(() => playGameDir),
});

// ADR 0153 (B1276): project history in the open mod's `.msm/history/`, a lazy chunk loaded on
// the first call; it follows the open mod and lets its lock go when the app quits.
const history = createLazyHistoryService({
  currentRoot: () => platform.project.currentRoot(),
  // B1475 (ADR 0162 D1 as found): nothing for a guest's working folder; the host keeps history.
  guestRoot: (root) => platform.project.isGuestRoot(root),
});

// ADR 0162 (B1475): working together, a lazy chunk; `MSM_E2E_TOGETHER=1` links with no ICE servers.
const e2eTogether = readE2eTogether(process.env);
const e2eTogetherAutosave = readE2eTogetherAutosaveMs(process.env);
const togetherDialogs = applyE2eHooks(electronDialogs, readE2eHooks(process.env));
const together = createLazyTogetherService({
  msmHome,
  password: e2eTogether ? { kind: 'memory' } : { kind: 'file', msmHome, safeStorage },
  e2e: e2eTogether,
  ...(e2eTogetherAutosave === undefined ? {} : { e2eAutosaveMs: e2eTogetherAutosave }),
  project: platform.project,
  pickDirectory: (options) => togetherDialogs.pickDirectory(options),
});

// ADR 0155 D8 (B1311): Export for Bedrock. The assembler and the add-on facts are lazy chunks,
// loaded on the first call; the save dialogs go through the e2e hooks in end-to-end runs.
const bedrockExport = createLazyBedrockExportService({
  currentRoot: () => platform.project.currentRoot(),
  msmVersion: app.getVersion(),
  dialogs: applyE2eHooks(electronDialogs, readE2eHooks(process.env)),
  openPath: (path) => shell.openPath(path),
  showItemInFolder: (path) => shell.showItemInFolder(path),
});

// ADR 0160 D5 (B1434): Test in Bedrock, a lazy chunk loaded on the first call. Main opens Bedrock
// by its registered link; an e2e run (`MSM_E2E_BEDROCK_DEV_DIR`) writes the links to a file.
const bedrockDev = createLazyBedrockDevService({
  currentRoot: () => platform.project.currentRoot(),
  msmVersion: app.getVersion(),
  msmHome,
  settings: platform.settings,
  dialogs: applyE2eHooks(electronDialogs, readE2eHooks(process.env)),
  fs: createNodeInstallFileSystem({ rename: true }),
  ...(bedrockDevE2eDeps(process.env) ?? {
    env: nodeBedrockEnv(),
    openExternal: (url: string) => shell.openExternal(url),
  }),
});

// `<userData>/logs/updater.log`, created on the first logged error.
let updateLog: { path: string; write: ReturnType<typeof createUpdateLog> } | null = null;
const updateLogFile = () => {
  if (updateLog === null) {
    const path = join(app.getPath('userData'), 'logs', 'updater.log');
    updateLog = { path, write: createUpdateLog(path) };
  }
  return updateLog;
};

// Shown notifications stay referenced until closed, so their click handler survives
// garbage collection.
const updateNotifications = new Set<Notification>();

const updater = createUpdater({
  gate: { isPackaged: app.isPackaged, platform: process.platform, env: process.env },
  // Loaded on the first check only, so runs where the updater is inactive never load it.
  async load() {
    const { autoUpdater } = await import('electron-updater');
    return autoUpdater as unknown as AutoUpdaterLike;
  },
  autoCheckEnabled: () => platform.settings.autoCheckUpdates(),
  broadcast(status) {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) {
        window.webContents.send(EventChannels.updatesStatus, status);
      }
    }
  },
  // A native notification once the update has downloaded, where the OS supports them;
  // clicking it brings the window (and its "Restart to update" banner) forward.
  notify(version) {
    if (!Notification.isSupported()) return;
    const notification = new Notification({
      title: 'MCSuperMods update ready',
      body: `Version ${version} has downloaded. It installs when you close MCSuperMods, or choose Restart to update.`,
    });
    notification.on('click', () => {
      const [window] = BrowserWindow.getAllWindows();
      if (window === undefined) return;
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
    });
    updateNotifications.add(notification);
    notification.on('close', () => updateNotifications.delete(notification));
    notification.show();
  },
  // Each window's close handler shows the unsaved-changes prompt when needed (window.ts).
  closeWindows() {
    for (const window of BrowserWindow.getAllWindows()) window.close();
  },
  // The full error (headers, cookies, feed XML, stack) goes to the log file only; the
  // console gets the one-line message.
  log(message, error) {
    if (error === undefined) console.log(message);
    else {
      const log = updateLogFile();
      console.error(`${message} Details: ${log.path}`);
      void log.write(message, error);
    }
  },
});

function runSmoke(window: BrowserWindow): void {
  let loaded = false;
  let ready = false;
  let worker = false;
  const timer = setTimeout(() => {
    console.error('MSM smoke: timed out after 30 s.');
    app.exit(1);
  }, 30_000);
  let windowStarted: () => void = () => undefined;
  const started = new Promise<void>((resolve) => {
    windowStarted = resolve;
  });
  const check = (): void => {
    if (loaded && ready) windowStarted();
    if (loaded && ready && worker) {
      clearTimeout(timer);
      console.log('MSM smoke: renderer ready.');
      app.exit(0);
    }
  };
  window.webContents.once('did-finish-load', () => {
    loaded = true;
    check();
  });
  window.webContents.once('did-fail-load', (_event, code, description) => {
    console.error(`MSM smoke: load failed (${code}) ${description}`);
    app.exit(1);
  });
  window.webContents.once('render-process-gone', (_event, details) => {
    console.error(`MSM smoke: renderer gone (${details.reason}).`);
    app.exit(1);
  });
  ipcMain.once(EventChannels.smokeReady, () => {
    ready = true;
    check();
  });
  // B1123, B1123b: Copy a building's worker starts as a utility process and answers, from the
  // build and from app.asar; a job past its heap cap is refused and the app lives.
  // B1145: Convert a world's channels and its jobs process, from the build and from app.asar.
  Promise.all([
    smokeCopyBuilding(platform.copyBuilding, process.env.MSM_SMOKE_COPY_BUILDING, started),
    smokeConvertWorld(platform.convertWorld, CONVERT_JOBS_HEAP_MB),
    // B1159: the software drawing channels and how this run draws.
    smokeDrawing(drawing, [InvokeChannels.appDrawing, InvokeChannels.appSetSoftwareDrawing]),
  ]).then(
    (groups) => {
      for (const line of groups.flat()) console.log(`MSM smoke: ${line}`);
      worker = true;
      check();
    },
    (error: unknown) => {
      console.error(
        `MSM smoke: a worker failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      app.exit(1);
    },
  );
}

void app.whenReady().then(() => {
  // B870: the page and its workers get only the permissions the app uses (no notifications,
  // no devices); before this Electron granted every request.
  installPermissionHandlers(session.defaultSession, appOrigins(process.env.ELECTRON_RENDERER_URL));
  registerIpc(
    platform,
    updater,
    plugins,
    aiService,
    aiPictures,
    drawing,
    publish,
    history,
    bedrockExport,
    bedrockDev,
    templates,
    together,
  );
  // B1475: the sessions' folders a run left behind (a crash) are deleted at start.
  void together.sweep().catch(() => undefined);
  registerPlayEvents(platform.play, app);
  registerLocalServerEvents(platform.localServer, app);
  registerConvertWorldEvents(platform.convertWorld, app);
  registerMenuIpc();
  // ADR 0143 D11: Size of everything follows the stored setting in every window.
  registerZoom(platform.settings);
  installMenu();
  platform.settings.recentProjects().then(
    (recent) => installMenu(recent),
    () => {
      // Unreadable settings: the menu keeps "No recent projects".
    },
  );
  const window = createMainWindow({
    show: !smoke,
    ...(recovery === undefined ? {} : { recovery }),
  });
  if (smoke) runSmoke(window);
  watchWindow(window);
  window.webContents.once('did-finish-load', () => updater.scheduleStartupCheck());

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0)
      createMainWindow(recovery === undefined ? {} : { recovery });
  });
});

// A clean quit before the window was usable does not count toward safe mode.
app.on('will-quit', () => {
  safeMode.cleanQuit();
  pluginDev.closeDev();
  platform.copyBuilding.dispose();
  // B1475: a guest's working folders are deleted on the way out; the next start sweeps the rest.
  void together.dispose().catch(() => undefined);
});

app.on('window-all-closed', () => {
  // After "Restart to update" every window has closed: start the silent installer, which
  // quits this app and starts the new version (ADR 0018). Otherwise the app quits, and a
  // downloaded update installs on that quit (electron-updater's `autoInstallOnAppQuit`, ADR
  // 0018 amendment of 2026-11-21); a close the unsaved-changes prompt cancelled never gets here.
  const install = updater.finishInstall();
  if (install === 'installing') return;
  if (install === 'failed') {
    // Never leave a running app with no window: open it again and say why.
    reopenAfterFailedInstall();
    return;
  }
  // B1159: Draw without the graphics card was changed: start again with it.
  if (restart.windowsClosed()) return;
  if (process.platform !== 'darwin') app.quit();
});

/** Opens the main window again after the update installer could not start. */
function reopenAfterFailedInstall(): void {
  const window = createMainWindow(recovery === undefined ? {} : { recovery });
  const status = updater.status;
  const detail =
    status.state === 'error' ? status.message : 'The update installer could not start.';
  window.webContents.once('did-finish-load', () => {
    void dialog.showMessageBox(window, {
      type: 'error',
      message: 'MCSuperMods could not install the update.',
      detail: `${detail} The version you have keeps working. Details are in ${updateLogFile().path}.`,
    });
  });
}
