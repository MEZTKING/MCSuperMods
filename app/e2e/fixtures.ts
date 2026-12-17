/**
 * Shared launcher for the Electron e2e tests. Every launch gets its own temporary `MSM_HOME`,
 * user-data folder, project folder and export folder, so tests never share state with each
 * other or with a running instance of the app.
 *
 * @packageDocumentation
 */

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtInTargets } from '@msm/targets';
import {
  _electron,
  type ElectronApplication,
  expect,
  type Locator,
  type Page,
} from 'playwright/test';

/** The `app/` folder. */
/**
 * The status toast's text. Use this, never a page-wide `getByText`: Radix Toast also renders a
 * hidden screen-reader announcer that copies the text for about a second (two matches).
 */
export function toast(window: Page): Locator {
  return window.getByTestId('status-toast-text');
}

export const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Where tests write screenshots (uploaded by CI on failure). */
export const outputDir = join(appDir, 'e2e', 'output');

/** A running app plus the temporary folders it uses. */
export interface LaunchedApp {
  app: ElectronApplication;
  window: Page;
  /** `MSM_E2E_PROJECT_DIR`: returned by every "pick directory" dialog. */
  projectDir: string;
  /** `MSM_E2E_OUT_DIR`: "save file" dialogs write here. */
  outDir: string;
  /** `MSM_HOME`: settings and the asset cache. */
  msmHome: string;
  /** `MSM_E2E_MODPACK_DIR`: returned by the modpack folder pickers (ADR 0046). */
  modpackDir: string;
  /** Closes the app (killing it if it does not exit) and removes the temporary folders. */
  close(): Promise<void>;
}

export interface LaunchOptions {
  /** Files returned by "pick files" dialogs (`MSM_E2E_PICK_FILES`). */
  pickFiles?: readonly string[];
  /**
   * Reuse folders from an earlier launch (for reopen tests); they are then not removed. A reused
   * `modpackDir` keeps a modpack made in the earlier launch (B752).
   */
  reuse?: Pick<LaunchedApp, 'projectDir' | 'outDir' | 'msmHome'> &
    Partial<Pick<LaunchedApp, 'modpackDir'>>;
  /** Extra Chromium or Electron switches, for example to enable software WebGL. */
  args?: readonly string[];
  /**
   * Absolute path of a scripted AI model script (`MSM_E2E_AI_SCRIPT`, ADR 0041 D9): one scripted
   * client serves every AI helper run of the launch, and the key reads as set ("e2e!").
   */
  aiScript?: string;
  /**
   * Absolute path of a Node script run in place of the world converter (`MSM_E2E_CONVERTER`,
   * B1149): Convert a world then needs neither Java nor the network.
   */
  converter?: string;
  /**
   * The base address of a local Modrinth stub (`MSM_E2E_MODRINTH`, B1240), such as
   * `http://127.0.0.1:<port>/v2`: Find online then asks it in place of Modrinth.
   */
  modrinth?: string;
  /**
   * The base address of a local stub for a modpack's files from other hosts
   * (`MSM_E2E_MRPACK_FILES`, B1352), such as {@link FileStub.base}: **Download them** then asks it
   * for `<base>/<host><path>` in place of the host.
   */
  mrpackFiles?: string;
  /**
   * Whether every More options never opened starts open (ADR 0130): `'open'` by default, so the
   * specs written before one mode find each field; `'closed'` is what people see.
   */
  moreOptions?: 'open' | 'closed';
  /**
   * Working together's seam (`MSM_E2E_TOGETHER=1`, ADR 0162 D-h, E11; B1483): main gives every
   * link a configuration with no ICE server at all, whatever Settings say, and keeps a relay's
   * password in memory. Without it the variable is never passed on, even when the runner's
   * environment has it.
   */
  together?: boolean;
}

const CLOSE_TIMEOUT_MS = 10_000;

/** The sample external plugin's build output (`fixtures/sample-plugin/dist/`, ADR 0035). */
export const samplePluginDist = resolve(appDir, '..', 'fixtures', 'sample-plugin', 'dist');

/**
 * Makes sure `fixtures/sample-plugin/dist/` exists: `pnpm build` builds it through turbo; a
 * local run without it builds the plugin once with the kit's `msm-plugin build` (B860).
 */
export function ensureSamplePluginBuilt(): void {
  if (existsSync(join(samplePluginDist, 'msm-plugin.json'))) return;
  execFileSync(
    process.execPath,
    [resolve(appDir, '..', 'packages', 'plugin-kit', 'src', 'workspace-bin.ts'), 'build'],
    { cwd: dirname(samplePluginDist), stdio: 'inherit' },
  );
}

/**
 * Installs a plugin the way a user does: copies `fromDir` (a plugin's `dist/` folder) into
 * `<msmHome>/plugins/<folder>/`, then writes `files` over it (to vary the manifest or the
 * bundle). Call it before {@link launchApp}: plugins load at start-up.
 *
 * @returns The plugin folder.
 */
export function installPlugin(
  msmHome: string,
  folder: string,
  fromDir: string | null,
  files: Readonly<Record<string, string>> = {},
): string {
  const dir = join(msmHome, 'plugins', folder);
  mkdirSync(dir, { recursive: true });
  if (fromDir !== null) cpSync(fromDir, dir, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

/**
 * The process `pid` and every process below it (Linux, from `/proc`; elsewhere only `pid`).
 * Chromium's helpers (zygote, GPU, network and storage services, renderers) are children of the
 * main process.
 */
function processTree(pid: number): number[] {
  if (process.platform !== 'linux') return [pid];
  const parents = new Map<number, number[]>();
  for (const entry of readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, 'utf8');
      // "pid (name) state ppid ...": the name may hold spaces, so read after its last ')'.
      const ppid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
      const list = parents.get(ppid) ?? [];
      list.push(Number(entry));
      parents.set(ppid, list);
    } catch {
      // The process ended while the list was read.
    }
  }
  const out: number[] = [];
  const queue = [pid];
  while (queue.length > 0) {
    const next = queue.shift() as number;
    out.push(next);
    queue.push(...(parents.get(next) ?? []));
  }
  return out;
}

/** Whether process `pid` is still running (a zombie counts as gone). */
function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  if (process.platform !== 'linux') return true;
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return stat.slice(stat.lastIndexOf(')') + 2, stat.lastIndexOf(')') + 3) !== 'Z';
  } catch {
    return false;
  }
}

/**
 * Waits until every process of `pids` has exited; any still running after
 * {@link CLOSE_TIMEOUT_MS} is killed.
 */
async function waitForExit(pids: readonly number[]): Promise<number> {
  const until = Date.now() + CLOSE_TIMEOUT_MS;
  while (pids.some(running) && Date.now() < until) {
    await new Promise((settle) => setTimeout(settle, 50));
  }
  const left = pids.filter(running);
  for (const pid of left) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // Gone already.
    }
  }
  return left.length;
}

/** A local stub for a modpack's files from other hosts (`MSM_E2E_MRPACK_FILES`, B1352). */
export interface FileStub {
  /** `http://127.0.0.1:<port>/files`, for {@link LaunchOptions.mrpackFiles}. */
  readonly base: string;
  /** Each request's path, in order. */
  readonly requests: string[];
  close(): Promise<void>;
}

/**
 * Starts a {@link FileStub} on this machine serving `files`, keyed by the file's own address
 * without its scheme (`github.com/<path>`); anything else answers 404.
 */
export async function startFileStub(
  files: Readonly<Record<string, Uint8Array>>,
): Promise<FileStub> {
  const requests: string[] = [];
  const server: Server = createServer((request, response) => {
    const path = request.url ?? '/';
    requests.push(path);
    const bytes = path.startsWith('/files/') ? files[path.slice('/files/'.length)] : undefined;
    if (request.method !== 'GET' || bytes === undefined) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(bytes.byteLength),
    });
    response.end(Buffer.from(bytes));
  });
  await new Promise<void>((settle) => server.listen(0, '127.0.0.1', settle));
  return {
    base: `http://127.0.0.1:${(server.address() as AddressInfo).port}/files`,
    requests,
    close: () => new Promise((settle) => server.close(() => settle())),
  };
}

/** Launches the built app (`out/main/index.js`) in e2e mode. */
export async function launchApp(options: LaunchOptions = {}): Promise<LaunchedApp> {
  const temp = mkdtempSync(join(tmpdir(), 'msm-e2e-'));
  const projectDir = options.reuse?.projectDir ?? join(temp, 'project');
  const outDir = options.reuse?.outDir ?? join(temp, 'out');
  const msmHome = options.reuse?.msmHome ?? join(temp, 'msm-home');
  const userData = join(temp, 'user-data');
  for (const dir of [projectDir, outDir, msmHome, userData]) mkdirSync(dir, { recursive: true });

  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (
      value !== undefined &&
      key !== 'MSM_SMOKE' &&
      key !== 'ELECTRON_RENDERER_URL' &&
      key !== 'MSM_E2E_TOGETHER'
    ) {
      env[key] = value;
    }
  }
  env.MSM_E2E_PROJECT_DIR = projectDir;
  env.MSM_E2E_OUT_DIR = outDir;
  env.MSM_HOME = msmHome;
  const modpackDir = options.reuse?.modpackDir ?? join(temp, 'modpack');
  env.MSM_E2E_MODPACK_DIR = modpackDir;
  const delimiter = process.platform === 'win32' ? ';' : ':';
  if (options.pickFiles !== undefined) env.MSM_E2E_PICK_FILES = options.pickFiles.join(delimiter);
  if (options.aiScript !== undefined) env.MSM_E2E_AI_SCRIPT = options.aiScript;
  if (options.converter !== undefined) env.MSM_E2E_CONVERTER = options.converter;
  if (options.modrinth !== undefined) env.MSM_E2E_MODRINTH = options.modrinth;
  if (options.mrpackFiles !== undefined) env.MSM_E2E_MRPACK_FILES = options.mrpackFiles;
  if ((options.moreOptions ?? 'open') === 'open') env.MSM_E2E_MORE_OPTIONS = 'open';
  if (options.together === true) env.MSM_E2E_TOGETHER = '1';

  const app = await _electron.launch({
    args: [appDir, '--no-sandbox', `--user-data-dir=${userData}`, ...(options.args ?? [])],
    cwd: appDir,
    env,
    timeout: 30_000,
  });
  const window = await app.firstWindow({ timeout: 30_000 });

  return {
    app,
    window,
    projectDir,
    outDir,
    msmHome,
    modpackDir,
    async close() {
      const child = app.process();
      // Every process of the app, found before the main process goes (B749).
      const tree = child.pid === undefined ? [] : processTree(child.pid);
      let timer: NodeJS.Timeout | undefined;
      const timedOut = new Promise<'timeout'>((settle) => {
        timer = setTimeout(() => settle('timeout'), CLOSE_TIMEOUT_MS);
      });
      const result = await Promise.race([app.close().then(() => 'closed' as const), timedOut]);
      clearTimeout(timer);
      if (result === 'timeout' && child.exitCode === null) child.kill('SIGKILL');
      // A main process killed after a close that timed out (an app asking about unsaved work)
      // leaves Chromium's helpers running for a moment, still writing into the user-data folder,
      // so removing it met files made after it emptied a folder (ENOTEMPTY, B867b). Remove the
      // folders only once every process of the app has gone; on systems where the helpers cannot
      // be listed, a few retries cover them.
      await waitForExit(tree);
      rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}

/**
 * Opens a dock tab (`dock-tab-<name>`). Moves the mouse away, takes focus off the toolbar and waits until no
 * tooltip is shown, so that a toolbar tooltip left open by an earlier click cannot sit over the
 * tab and swallow the click (the app keeps such tooltips shut; this guards the test as well).
 */
export async function openDockTab(window: Page, name: string): Promise<void> {
  await window.mouse.move(0, 0);
  // Take focus off any toolbar trigger (a menu hands focus back to it) without a key press,
  // then wait until no tooltip is shown.
  await window.evaluate(() => {
    const doc = (
      globalThis as unknown as { document: { activeElement: { blur?: () => void } | null } }
    ).document;
    doc.activeElement?.blur?.();
  });
  await window
    .getByRole('tooltip')
    .first()
    .waitFor({ state: 'detached', timeout: 5_000 })
    .catch(() => undefined);
  await window.getByTestId(`dock-tab-${name}`).click();
}

/**
 * Opens the toolbar's **More** menu (ADR 0131 D1), unless it is open already, then each submenu
 * in `submenus` (`toolbar-export-menu`, `toolbar-install-menu`, `toolbar-open-menu`, or the
 * Install submenu's `install-target-change`) by keyboard: a pointer moving from a submenu's
 * trigger into the submenu can cross other entries and close it again. Returns once the last
 * submenu is open.
 */
export async function openToolbarMenu(window: Page, ...submenus: string[]): Promise<void> {
  const more = window.getByTestId('toolbar-more');
  if ((await more.getAttribute('aria-expanded')) !== 'true') {
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
  }
  for (const id of submenus) {
    const trigger = window.getByTestId(id);
    await trigger.focus();
    await window.keyboard.press('ArrowRight');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  }
}

/**
 * Chooses an entry of the toolbar's More menu: `ids` are the submenus on the way and, last, the
 * entry, which is clicked (`toolbarMenu(window, 'toolbar-export-menu', 'export-data-zip')`).
 */
export async function toolbarMenu(window: Page, ...ids: [...string[], string]): Promise<void> {
  const entry = ids[ids.length - 1] as string;
  await openToolbarMenu(window, ...ids.slice(0, -1));
  await window.getByTestId(entry).click();
}

/**
 * The status bar agrees with the Problems panel (plan B703): it counts warnings and errors as
 * things to fix, so with no error it says how many warnings there are, or nothing. With the panel
 * shut it must say nothing.
 */
export async function expectStatusAgrees(window: Page): Promise<void> {
  const status = window.getByTestId('status-things-to-fix');
  const panel = window.getByTestId('problems-panel');
  if (!(await panel.isVisible())) {
    await expect(status).toHaveCount(0);
    return;
  }
  await expect(panel.locator('[data-testid="problem-row"][data-severity="error"]')).toHaveCount(0);
  // Both are read together until they agree: validation that finishes between two reads (a
  // warning that appears a moment later) moves both, so one read of each could disagree (B1213).
  const said = async (): Promise<{ panel: string; status: string }> => {
    const warnings = await panel
      .locator('[data-testid="problem-row"][data-severity="warning"]')
      .count();
    const shown = (await status.count()) === 0 ? '' : ((await status.textContent()) ?? '');
    return {
      panel: warnings === 0 ? '' : warnings === 1 ? '1 thing to fix' : `${warnings} things to fix`,
      status: shown,
    };
  };
  await expect
    .poll(async () => {
      const now = await said();
      return now.panel === now.status ? 'agree' : `panel "${now.panel}", status "${now.status}"`;
    })
    .toBe('agree');
}

/** Saves the mod with the toolbar's Save and waits for the status bar's "Saved". */
export async function saveMod(window: Page): Promise<void> {
  await window.getByTestId('toolbar-save').click();
  await expect(window.locator('footer').getByText('Saved', { exact: true })).toBeVisible();
}

/** Opens the Creator: More > Make something… (ADR 0131 D1). */
export async function openCreator(window: Page): Promise<void> {
  await toolbarMenu(window, 'toolbar-creator');
}

/** Opens the Add dialog: More > Add from the full list… (ADR 0131 D1). */
export async function openAddDialog(window: Page): Promise<void> {
  await toolbarMenu(window, 'toolbar-add-element');
}

/** Runs an entry of More > Export (`export-data-zip`, `export-fabric-jar`, ...). */
export async function openExport(window: Page, id: string): Promise<void> {
  await toolbarMenu(window, 'toolbar-export-menu', id);
}

/**
 * A blank project in the e2e project folder (named after it): More > **New mod…**, then the New
 * mod dialog's More options **Use a folder of my own…** (ADR 0130), which picks
 * `MSM_E2E_PROJECT_DIR` without a dialog.
 */
export async function newProjectInFolder(window: Page): Promise<void> {
  await toolbarMenu(window, 'toolbar-new-project');
  const dialog = window.getByTestId('new-mod-dialog');
  await dialog.waitFor({ state: 'visible' });
  const choose = dialog.getByTestId('new-mod-choose-folder');
  if (!(await choose.isVisible())) await dialog.getByTestId('more-options-new-mod').click();
  await choose.click();
}

/** Opens a More options by its key (a section's test id), unless it is open already. */
export async function openMoreOptions(window: Page | Locator, key: string): Promise<void> {
  const toggle = window.getByTestId(`more-options-${key}`).first();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

/** Opens **Edit as raw text** under Where it goes (ADR 0130 D4; before it the Raw JSON tab). */
export async function openRawText(window: Page): Promise<void> {
  await openMoreOptions(window, 'where-it-goes');
  await openMoreOptions(window, 'where-raw-text');
}

/** Opens **Every setting** (ADR 0130 D3; before it a Studio's "Advanced (all fields)"). */
export async function openEverySetting(window: Page): Promise<void> {
  await openMoreOptions(window, 'every-setting');
}

/**
 * A game type's **Make this** that makes the game in a new mod (ADR 0132 D2; B889 E5): clicks
 * `catalogue-make-<id>` in `catalogue`; when the open mod has a game already, the name dialog
 * first asks where the new game goes (**Add it to this mod** chosen by default), and **Start a new
 * mod** with **Next** goes on to the New mod dialog. With no mod open the New mod dialog opens at
 * once. Returns the New mod dialog, shown, with the name dialog gone.
 */
export async function makeGameTypeInNewMod(
  window: Page,
  catalogue: Locator,
  id: string,
  modHasGame: boolean,
): Promise<Locator> {
  await catalogue.getByTestId(`catalogue-make-${id}`).click();
  const nameDialog = window.getByTestId('game-name-dialog');
  if (modHasGame) {
    await expect(nameDialog).toBeVisible();
    await expect(nameDialog.getByTestId('game-name-add')).toBeChecked();
    await nameDialog.getByTestId('game-name-new-mod').check();
    // The new mod's name is asked next; the game takes it.
    await expect(nameDialog.getByTestId('game-name-field')).toHaveCount(0);
    await expect(nameDialog.getByTestId('game-name-dialog-submit')).toHaveText('Next');
    await nameDialog.getByTestId('game-name-dialog-submit').click();
  }
  const newMod = window.getByTestId('new-mod-dialog');
  await expect(newMod).toBeVisible();
  await expect(nameDialog).toHaveCount(0);
  return newMod;
}

/**
 * Fakes the page's audio out (as `live-views-looks-path` does): the player makes its
 * `AudioContext` at its first sound, so this runs before any Play press. Nothing is heard; every
 * sound started is recorded in `window.__msmPlayed` with its file's length (from the Ogg header),
 * its volume and its pitch.
 */
export async function fakeAudioOut(window: Page): Promise<void> {
  await window.evaluate(() => {
    interface FakeBuffer {
      duration: number;
      length: number;
      numberOfChannels: number;
    }
    interface FakeGain {
      gain: { value: number };
      connect(node: unknown): unknown;
    }
    const played: { seconds: number; volume: number; pitch: number }[] = [];
    (window as unknown as { __msmPlayed: typeof played }).__msmPlayed = played;
    const proto = (
      globalThis as unknown as { AudioContext: { prototype: Record<string, unknown> } }
    ).AudioContext.prototype;
    proto.decodeAudioData = (data: ArrayBuffer): Promise<FakeBuffer> => {
      const bytes = new Uint8Array(data);
      let last = -1;
      for (let i = 0; i + 4 <= bytes.length; i += 1) {
        if (bytes[i] === 0x4f && bytes[i + 1] === 0x67 && bytes[i + 2] === 0x67) {
          if (bytes[i + 3] === 0x53) last = i;
        }
      }
      if (last < 0) return Promise.reject(new Error('Not an Ogg file.'));
      const granule = new DataView(data).getUint32(last + 6, true);
      return Promise.resolve({ duration: granule / 44_100, length: granule, numberOfChannels: 1 });
    };
    proto.createGain = (): FakeGain => ({ gain: { value: 1 }, connect: (node) => node });
    proto.createBufferSource = () => {
      let out: FakeGain | null = null;
      const source = {
        buffer: null as FakeBuffer | null,
        playbackRate: { value: 1 },
        onended: null as (() => void) | null,
        connect(node: FakeGain) {
          out = node;
          return node;
        },
        start() {
          played.push({
            seconds: source.buffer?.duration ?? -1,
            volume: out?.gain.value ?? -1,
            pitch: source.playbackRate.value,
          });
        },
        stop() {
          const ended = source.onended;
          source.onended = null;
          ended?.();
        },
      };
      return source;
    };
  });
}

/** The sounds the fake audio out of {@link fakeAudioOut} has started so far. */
export function playedSounds(
  window: Page,
): Promise<{ seconds: number; volume: number; pitch: number }[]> {
  return window.evaluate(() => [
    ...(window as unknown as { __msmPlayed: { seconds: number; volume: number; pitch: number }[] })
      .__msmPlayed,
  ]);
}

/**
 * The first built-in target (newest first) that has `member`: Paper (`paper`), the Java project
 * (`loadJavaProject`) or GeckoLib (`geckolib`). The default target does not have all three yet
 * (ADR 0149 D5), so a spec that needs one picks its target by the facts (B1213).
 */
export function targetWith(
  member: 'geckolib' | 'loadJavaProject' | 'paper',
): (typeof builtInTargets)[number]['target'] {
  const found = builtInTargets.find((entry) => entry.target[member] !== undefined);
  if (found === undefined) throw new Error(`No built-in target has ${member}.`);
  return found.target;
}

/**
 * Puts the project copied into `projectDir` on `targetId` (its `msm.project.json`'s targets):
 * the fixtures follow the default target, and a spec that needs another one names it (B1213).
 */
export function putOnTarget(projectDir: string, targetId: string): void {
  const path = join(projectDir, 'msm.project.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as { targets: string[] };
  manifest.targets = [targetId];
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
}

/**
 * Moves the open mod to `target` through **Move to another Minecraft version…** (the command
 * palette), and waits for the toast and the status bar (B1213: a spec that needs Paper, the Java
 * project or GeckoLib moves a new mod off the default).
 */
export async function moveModTo(
  window: Page,
  target: { id: string; mcVersion: string },
): Promise<void> {
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill('new minecraft version');
  await palette.getByTestId('command-upgradeTarget').click();
  await expect(palette).toBeHidden();
  const upgrade = window.getByTestId('upgrade-target-dialog');
  await expect(upgrade).toBeVisible();
  await upgrade.getByTestId(`upgrade-target-${target.id}`).click();
  await upgrade.getByTestId('upgrade-target-dialog-submit').click();
  await expect(upgrade).toBeHidden({ timeout: 30_000 });
  await expect(toast(window)).toContainText(`Your mod now uses Minecraft ${target.mcVersion}.`);
  await expect(window.getByTestId('project-target')).toContainText(
    `For Minecraft ${target.mcVersion}`,
  );
}
