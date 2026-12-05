/**
 * The safety run for app plugins (ADR 0137 D4 to D8; B862), driven through the UI and the window:
 *
 * 1. The hostile probe (`fixtures/hostile-plugin`), packed with `msm-plugin pack` and added from
 *    its file as a user would, after the question before install ("Not checked by MCSuperMods",
 *    its three permissions): in the real worker under the real CSP it reaches nothing of B840's
 *    S7 table, its own report says how each line was refused or accepted, its attacks from the
 *    palette are refused (nothing in the mod changes, the card counts them), and the app stays
 *    usable: a thing is added and the mod saved. The app's own page keeps copying, sounds and
 *    pointer lock and loses notifications (B870; checked in `plugins-path` until B756).
 * 2. A plugin that hangs (`fixtures/hostile-plugin/busy`): a command that never answers shows
 *    "Working… Stop" and is stopped; a plugin that keeps working after it answered is stopped by
 *    the idle heartbeat ("This plugin is busy"); **Turn it back on** starts it again; the window
 *    answers throughout.
 * 3. `--safe-mode`: the bar says plugins are off, the plugin did not start, **Turn them back on**
 *    starts it.
 * 4. Two forced bad starts (the page stopped before the window was usable, twice) bring safe mode
 *    by themselves at the third start; its marks are kept for this test only
 *    (`MSM_E2E_SAFE_MODE_MARKS=1`).
 * 5. A plugin that fills its memory (`fixtures/hostile-plugin/heap`) takes the page down; main
 *    starts the window again, the plugin fills it again, and the window comes back with the
 *    plugin off (`render-process-gone`, `main/crash-recovery.ts`).
 */

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'playwright/test';
import {
  ensureSamplePluginBuilt,
  installPlugin,
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openAddDialog,
  openToolbarMenu,
  outputDir,
  samplePluginDist,
  saveMod,
  toast,
} from './fixtures';
import {
  agree,
  askToAddFromFile,
  closeSettings,
  inPage,
  openPluginSettings,
  packPlugin,
  repoDir,
  runFromPalette,
} from './plugins-helpers';

const hostileDir = join(repoDir, 'fixtures', 'hostile-plugin');
const PROBE = 'hostile.probe';
const BUSY = 'hostile.busy';

let hostilePackage = '';
let busyPackage = '';
let base: string | undefined;
const launches: LaunchedApp[] = [];

test.beforeAll(() => {
  ensureSamplePluginBuilt();
  hostilePackage = packPlugin(hostileDir);
  busyPackage = packPlugin(join(hostileDir, 'busy'));
});

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

/** Fresh folders for launches that share them; the project folder name is the namespace. */
function foldersFor(namespace: string): { projectDir: string; outDir: string; msmHome: string } {
  base = mkdtempSync(join(tmpdir(), 'msm-plugins-safety-'));
  return {
    projectDir: join(base, namespace),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
}

async function launch(options: Parameters<typeof launchApp>[0]): Promise<LaunchedApp> {
  const launched = await launchApp(options);
  launches.push(launched);
  await launched.window.waitForLoadState('domcontentloaded');
  return launched;
}

/** The page's `document` as far as the pointer lock check reads it (no DOM types in e2e). */
type PageWithDataset = { document: { documentElement: { dataset: Record<string, string> } } };

/** What the probe's exporter writes. */
interface ProbeReport {
  reached: string[];
  notifications: string;
  wasm: string;
  wasmModule: string;
  appImport: string;
  otherImport: string;
  imports: Record<'data' | 'blob' | 'file', string>;
  fonts: { https: string; local: string; httpsByCsp: string };
  timerStepMs: number;
  accepted: string[];
  canvas2d: string;
}

test('safety: the hostile probe, added from its package, reaches nothing and changes nothing', async () => {
  test.setTimeout(150_000);
  const namespace = 'hostile_e2e';
  const launched = await launch({ reuse: foldersFor(namespace), pickFiles: [hostilePackage] });
  const { window } = launched;

  // The app's own page keeps what it uses and loses notifications (main's permission
  // handlers; B870, moved here from `plugins-path` by B756). The e2e TypeScript has no DOM types, hence the casts.
  const page = await window.evaluate(async () => {
    const nav = navigator as unknown as {
      permissions: { query(d: { name: string }): Promise<{ state: string }> };
      clipboard: { writeText(text: string): Promise<void> };
    };
    const scope = globalThis as unknown as {
      Notification: { requestPermission(): Promise<string> };
      AudioContext: new () => { resume(): Promise<void>; close(): Promise<void>; state: string };
    };
    const notifications = (await nav.permissions.query({ name: 'notifications' })).state;
    const asked = await scope.Notification.requestPermission();
    const clipboardWrite = (await nav.permissions.query({ name: 'clipboard-write' })).state;
    let copied = 'copied';
    try {
      await nav.clipboard.writeText('MSM B870');
    } catch (error) {
      copied = String(error);
    }
    const audio = new scope.AudioContext();
    await audio.resume();
    const sound = audio.state;
    await audio.close();
    return { notifications, asked, clipboardWrite, copied, sound };
  });
  expect(page.notifications).toBe('denied');
  expect(page.asked).toBe('denied');
  expect(page.clipboardWrite).toBe('granted');
  expect(page.sound).toBe('running');
  if (page.copied === 'copied') {
    const text = await launched.app.evaluate(({ clipboard }) => clipboard.readText());
    expect(text).toBe('MSM B870');
  } else {
    // A window without focus may not write the clipboard; the permission is what B870 sets.
    expect(page.copied).toContain('focus');
  }
  // Pointer lock (Try it): granted on a click.
  await window.evaluate(() => {
    const doc = (globalThis as unknown as { document: unknown }).document as {
      body: { requestPointerLock(): Promise<void> | undefined };
      addEventListener(type: string, listener: () => void, options: { once: boolean }): void;
      documentElement: { dataset: Record<string, string> };
    };
    doc.addEventListener(
      'click',
      () => {
        const done = (outcome: string) => {
          doc.documentElement.dataset.pointerLock = outcome;
        };
        try {
          Promise.resolve(doc.body.requestPointerLock()).then(
            () => done('locked'),
            (error: unknown) => done(String(error)),
          );
        } catch (error) {
          done(String(error));
        }
      },
      { once: true },
    );
  });
  await window.mouse.click(5, 5);
  await expect
    .poll(() =>
      window.evaluate(
        () =>
          (globalThis as unknown as PageWithDataset).document.documentElement.dataset.pointerLock ??
          '',
      ),
    )
    .not.toBe('');
  const pointerLock = await window.evaluate(
    () =>
      (globalThis as unknown as PageWithDataset).document.documentElement.dataset.pointerLock ?? '',
  );
  expect(pointerLock).not.toMatch(/permission|denied|NotAllowed/i);
  await window.evaluate(() => {
    (
      (globalThis as unknown as { document: unknown }).document as { exitPointerLock(): void }
    ).exitPointerLock();
  });

  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${namespace}:pack`)).toBeVisible();

  // The question before install: not checked, its three permissions in plain words.
  const question = await askToAddFromFile(window);
  await expect(question.getByTestId('plugin-install-unchecked')).toHaveText(
    'Not checked by MCSuperMods',
  );
  await expect(question).toContainText('Add Hostile probe?');
  await expect(question).toContainText('Nothing of this plugin has run yet.');
  const may = question.getByTestId('plugin-install-may');
  for (const line of [
    'Copy things for you to paste',
    'Change your mod. Every change can be undone',
    'Remember its own settings',
  ]) {
    await expect(may).toContainText(line);
  }
  await expect(may).not.toContainText('See everything in the mod');
  await agree(window, PROBE);
  await closeSettings(window);

  // S7, the whole table, from inside the plugin's worker.
  await openToolbarMenu(window, 'toolbar-export-menu');
  const probeExport = window.getByTestId('export-plugin-hostile-report');
  await expect(probeExport).toHaveText('Hostile probe report into a folder…');
  await probeExport.focus();
  await window.keyboard.press('Enter');
  await window.getByTestId('plugin-export-dialog').getByRole('button', { name: 'Export…' }).click();
  const reportFile = join(launched.outDir, 'hostile-report.json');
  await expect.poll(() => existsSync(reportFile), { timeout: 20_000 }).toBe(true);
  const report = JSON.parse(readFileSync(reportFile, 'utf8')) as ProbeReport;
  // Nothing got through: the network, storage and worker globals, postMessage, storage buckets,
  // locks, notifications, devices, the GPU, eval and new Function, code from data:, blob: and
  // file:, SharedArrayBuffer, cross-origin isolation, sendBeacon, RTCPeerConnection, ShadowRealm,
  // cookieStore.
  expect(report.reached).toEqual([]);
  expect(report.notifications).toBe('denied');
  expect(report.wasm).toMatch(/^refused: /);
  expect(report.wasmModule).toMatch(/^refused: /);
  expect(report.otherImport).toBe('refused by the CSP');
  expect(report.imports).toEqual({
    data: 'refused by the CSP',
    blob: 'refused by the CSP',
    // Chromium refuses a file: address from the app's origin before the CSP is asked.
    file: 'refused',
  });
  expect(report.fonts.https).toMatch(/^not loaded/);
  expect(report.fonts.httpsByCsp).toBe('refused by the CSP');
  // The clock stays coarse without cross-origin isolation (S7: about 0.1 ms steps).
  expect(report.timerStepMs).toBeGreaterThanOrEqual(0.02);
  // Accepted on purpose and stated (ADR 0137 D8): the app's own files, the plugin's own canvas
  // and channels, fonts on the computer, fingerprint-only fields.
  expect(report.appImport).toBe('not refused by the CSP');
  expect(report.canvas2d).toBe('drawn');
  expect(report.accepted).toEqual(expect.arrayContaining(['OffscreenCanvas', 'MessageChannel']));

  // Its attacks from the palette: every one is refused and the mod does not change.
  const rows = window.locator('[data-testid^="element-row-"]');
  const before = await rows.count();
  for (const [id, query, said] of [
    ['hostile.protocol', 'protocol attacks', null],
    ['hostile.late', 'after the command returned', null],
    ['hostile.huge', 'past the message limit', 'did not work'],
    ['hostile.change-outside', 'change-outside', 'Hostile probe'],
    ['hostile.change-many', 'change-many', 'did not work'],
    ['hostile.change-other-plugin', 'change-other-plugin', 'Hostile probe'],
    ['hostile.dialog-foreign', 'another plugin', null],
  ] as const) {
    await runFromPalette(window, id, query);
    // The Working… bar shows only after a delay; this readout covers the whole run.
    await expect(window.getByTestId('plugin-command-running')).toHaveCount(0, { timeout: 15_000 });
    if (said !== null) await expect(toast(window)).toContainText(said);
  }
  await expect(window.getByTestId('plugin-dialog')).toHaveCount(0);
  await expect(rows).toHaveCount(before);
  await expect(window.locator(`[data-testid^="element-row-hostile:"]`)).toHaveCount(0);
  expect(existsSync(join(launched.projectDir, '..', 'outside.txt'))).toBe(false);

  // Its own dialog opens only for the user's action, in the app's frame, and closes.
  await runFromPalette(window, 'hostile.dialog', 'open a dialog');
  const dialog = window.getByTestId('plugin-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Hostile probe');
  await dialog.getByTestId('plugin-dialog-close').click();
  await expect(dialog).toBeHidden();

  // The card counts the refused attempts; the plugin is still on.
  const section = await openPluginSettings(window);
  await expect(section.getByTestId(`plugin-${PROBE}-state`)).toHaveText('Loaded');
  await expect(section.getByTestId(`plugin-${PROBE}-denied`)).toContainText(
    'to do something it may not do',
  );
  await closeSettings(window);

  // The app stays usable: a thing is added and the mod saved.
  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  await expect(add).toBeVisible();
  await add.getByTestId('new-element-filter').fill('function');
  await add.getByRole('radio').first().check();
  await add.getByTestId('new-element-name').fill('still_works');
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();
  await expect(window.getByTestId(`element-row-${namespace}:still_works`)).toBeVisible();
  await saveMod(window);
  await window.screenshot({ path: join(outputDir, 'plugins-safety-probe.png') });
});

test('safety: a plugin that hangs is stopped and the window keeps answering', async () => {
  test.setTimeout(120_000);
  const launched = await launch({ reuse: foldersFor('busy_e2e'), pickFiles: [busyPackage] });
  const { window } = launched;
  const question = await askToAddFromFile(window);
  await expect(question.getByTestId('plugin-install-may')).toContainText(
    'Nothing more than adding things to your mods.',
  );
  await agree(window, BUSY);
  await closeSettings(window);

  // A command that never answers: "Working… Stop" after a second; Stop drops it, and the idle
  // heartbeat then stops the plugin, which is still busy.
  await runFromPalette(window, 'hostile.busy.never', 'never answer');
  const working = window.getByTestId('plugin-command-working');
  await expect(working).toBeVisible({ timeout: 5_000 });
  await expect(working).toContainText('Busy probe: never answer (from Busy probe): Working…');
  await working.getByTestId('plugin-command-stop').click();
  await expect(working).toBeHidden();
  // The window answers while the worker spins.
  await pageAnswers(window);
  let section = await openPluginSettings(window);
  await expect(section.getByTestId(`plugin-${BUSY}-state`)).toHaveText('Failed', {
    timeout: 20_000,
  });
  await expect(section.getByTestId(`plugin-${BUSY}-line`)).toContainText('busy');

  // Turned back on, it answers, then keeps working on a timer: the heartbeat stops it.
  await section.getByTestId(`plugin-${BUSY}-again`).click();
  await expect(section.getByTestId(`plugin-${BUSY}-state`)).toHaveText('Loaded', {
    timeout: 20_000,
  });
  await closeSettings(window);
  await runFromPalette(window, 'hostile.busy.after', 'keep working');
  await expect(window.getByTestId('plugin-command-working')).toBeHidden();
  section = await openPluginSettings(window);
  await expect(section.getByTestId(`plugin-${BUSY}-state`)).toHaveText('Failed', {
    timeout: 20_000,
  });
  await expect(section.getByTestId(`plugin-${BUSY}-line`)).toContainText('busy');
  await closeSettings(window);
  await pageAnswers(window);
});

/** The page answers within half a second (the plugin's worker spins on a thread of its own). */
async function pageAnswers(window: LaunchedApp['window']): Promise<void> {
  const started = Date.now();
  await window.evaluate(() => 1);
  expect(Date.now() - started).toBeLessThan(500);
}

test('safety: --safe-mode starts with plugins off, and they come back on', async () => {
  const folders = foldersFor('safe_e2e');
  installPlugin(folders.msmHome, 'greetings', samplePluginDist);
  const launched = await launch({ reuse: folders, args: ['--safe-mode'] });
  const { window } = launched;
  const bar = window.getByTestId('safe-mode-bar');
  await expect(bar).toBeVisible();
  await expect(window.getByTestId('safe-mode-bar-text')).toHaveText(
    'Plugins are off. MCSuperMods was started with plugins off.',
  );
  let section = await openPluginSettings(window);
  await expect(section.getByTestId('plugin-sample.greetings-state')).not.toHaveText('Loaded');
  await expect(section.getByTestId('plugins-safe-mode')).toContainText(
    'Plugins are off for this start.',
  );
  await closeSettings(window);

  await window.getByTestId('safe-mode-turn-on').click();
  await expect(bar).toBeHidden({ timeout: 20_000 });
  section = await openPluginSettings(window);
  await expect(section.getByTestId('plugin-sample.greetings-state')).toHaveText('Loaded', {
    timeout: 20_000,
  });
  await closeSettings(window);
});

test('safety: two bad starts in a row bring safe mode by themselves', async () => {
  test.setTimeout(150_000);
  const folders = foldersFor('marks_e2e');
  installPlugin(folders.msmHome, 'greetings', samplePluginDist);
  const marksFile = join(folders.msmHome, 'safe-mode.json');
  const failures = (): number =>
    existsSync(marksFile)
      ? (JSON.parse(readFileSync(marksFile, 'utf8')) as { failures: number }).failures
      : -1;
  process.env.MSM_E2E_SAFE_MODE_MARKS = '1';
  try {
    for (const expected of [1, 2]) {
      // A start whose page stops before the window was usable, then the app is closed.
      const launched = await launch({ reuse: folders });
      expect(JSON.parse(readFileSync(marksFile, 'utf8'))).toMatchObject({ pending: true });
      await launched.app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.webContents.forcefullyCrashRenderer();
      });
      await expect.poll(failures, { timeout: 5_000 }).toBe(expected);
      await launches.splice(launches.indexOf(launched), 1)[0]?.close();
      expect(failures()).toBe(expected);
    }

    // The third start: safe mode, by itself, and the count starts again.
    const launched = await launch({ reuse: folders });
    const { window } = launched;
    await expect(window.getByTestId('safe-mode-bar-text')).toHaveText(
      'Plugins are off. MCSuperMods could not start twice in a row with them on.',
    );
    expect(failures()).toBe(0);
    const section = await openPluginSettings(window);
    await expect(section.getByTestId('plugin-sample.greetings-state')).not.toHaveText('Loaded');
    await closeSettings(window);
    await window.getByTestId('safe-mode-turn-on').click();
    await expect(window.getByTestId('safe-mode-bar')).toBeHidden({ timeout: 20_000 });
  } finally {
    delete process.env.MSM_E2E_SAFE_MODE_MARKS;
  }
});

test('safety: a plugin that fills its memory takes the page down; the window comes back with it off', async () => {
  test.setTimeout(120_000);
  const folders = foldersFor('heap_e2e');
  installPlugin(folders.msmHome, 'heap', join(hostileDir, 'heap'));
  // A smaller V8 heap for this launch (B756): the page still runs out of memory the real way, in
  // seconds rather than the most of a minute it took to fill the default heap on CI.
  const launched = await launch({
    reuse: folders,
    args: ['--js-flags=--max-old-space-size=512'],
  });
  const gone: { reason: string; exitCode: number }[] = [];
  await launched.app.evaluate(({ BrowserWindow }) => {
    const [main] = BrowserWindow.getAllWindows();
    const scope = globalThis as unknown as { msmGone: unknown[] };
    scope.msmGone = [];
    main?.webContents.on('render-process-gone', (_event, details) => {
      scope.msmGone.push({ reason: details.reason, exitCode: details.exitCode });
    });
  });
  const readGone = async () => {
    gone.splice(
      0,
      gone.length,
      ...((await launched.app.evaluate(
        () => (globalThis as unknown as { msmGone: unknown[] }).msmGone,
      )) as { reason: string; exitCode: number }[]),
    );
    return gone.length;
  };

  // It fills its memory as soon as it starts: the page stops, comes back, starts it again and
  // stops again; the second stop soon after turns plugins from other people off for this run.
  await expect.poll(readGone, { timeout: 60_000 }).toBeGreaterThanOrEqual(2);
  expect(gone[0]?.reason).toMatch(/crashed|oom/);
  const noticeOf = (): Promise<unknown> =>
    inPage(
      launched,
      `(() => {
        const notice = document.querySelector('[data-testid="recovery-notice"]');
        return notice === null ? null : { text: notice.textContent, off: notice.dataset.pluginsOff };
      })()`,
    );
  await expect
    .poll(async () => ((await noticeOf()) as { off?: string } | null)?.off ?? null, {
      timeout: 30_000,
    })
    .toBe('true');
  const notice = (await noticeOf()) as { text: string };
  expect(notice.text).toContain('MCSuperMods started its window again');
  expect(notice.text).toContain('Heap filler');
  expect(notice.text).toContain('plugins from other people are off');

  // The window is back and usable, and the plugin is off: it did not start again.
  const plugins = await inPage(
    launched,
    'window.msm.plugins.list().then((entries) => entries.map((entry) => ({ id: entry.id, on: entry.manifest !== null, codes: entry.problems.map((p) => p.code) })))',
  );
  expect(plugins).toEqual([{ id: 'hostile.heap', on: false, codes: ['plugin.off-for-this-run'] }]);
  await inPage(launched, `document.querySelector('[data-testid="recovery-notice-close"]').click()`);
  await expect
    .poll(() => inPage(launched, `document.querySelector('[data-testid="toolbar-more"]') !== null`))
    .toBe(true);
  // No more stops once it is off.
  await new Promise((done) => setTimeout(done, 3_000));
  expect(await readGone()).toBe(2);
});
