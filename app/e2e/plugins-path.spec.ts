/**
 * Third-party plugins (ADR 0035, ADR 0036), driven only through the UI. Each launch gets a
 * plugins folder prepared on disk before start-up, as a user would copy one in:
 *
 * 1. The sample plugin (`fixtures/sample-plugin/dist/`, built by `pnpm build`): Settings lists
 *    `sample.greetings` as loaded; New element lists "Greeting" under "Greetings"; the
 *    schema-driven form shows `message` and `colour`; the live preview shows the function the
 *    greeting lowers to and follows the edit (B853, from its files, no plugin code drawing); the
 *    exported data pack holds the `tellraw` function and the `minecraft:load` tag entry.
 * 2. The same plugin with a manifest asking for `apiVersion: "^0.8.0"`: refused with
 *    `plugin.api-incompatible`, and its template is not offered.
 * 3. A hand-written bundle whose `lower` never returns: the worker is stopped at the `lower`
 *    deadline (2 s); Settings shows the plugin as failed with `plugin.timeout`, the Problems
 *    panel shows a `plugin.unavailable` error on the element and the exports are disabled.
 * 4. The hostile plugin (`fixtures/hostile-plugin`, B870): in the real worker, under the real
 *    CSP and main's permission handlers, it reaches none of B840's S7 list (storage buckets,
 *    Web Locks, notifications, devices, the GPU, the network and storage globals); WebAssembly
 *    and `import()` of another origin are refused, `import()` of the app's own files is not
 *    (accepted, recorded). The app's own page keeps what it uses: copying, sounds, pointer
 *    lock; notifications are refused.
 * 5. The window's page stopped (B870): main starts it again and the page says so, naming the
 *    plugin that was running; a second stop soon after starts it with plugins off.
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { defaultTargetId, targetById } from '@msm/targets';
import { strFromU8, unzipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  ensureSamplePluginBuilt,
  expectStatusAgrees,
  installPlugin,
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openAddDialog,
  openDockTab,
  openToolbarMenu,
  outputDir,
  samplePluginDist,
  toolbarMenu,
} from './fixtures';

const PLUGIN_ID = 'sample.greetings';
const PLUGIN_FOLDER = 'greetings';
const MESSAGE = 'Hello from the e2e test!';

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.beforeAll(() => {
  ensureSamplePluginBuilt();
});

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

/** Fresh folders for one launch; the project folder name becomes the namespace. */
function foldersFor(namespace: string): { projectDir: string; outDir: string; msmHome: string } {
  base = mkdtempSync(join(tmpdir(), 'msm-plugins-'));
  mkdirSync(outputDir, { recursive: true });
  return {
    projectDir: join(base, namespace),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
}

/** The sample plugin's manifest, as built. */
function sampleManifest(): Record<string, unknown> {
  return JSON.parse(readFileSync(join(samplePluginDist, 'msm-plugin.json'), 'utf8')) as Record<
    string,
    unknown
  >;
}

/** Opens Settings and returns its Plugins section. */
async function openPluginSettings(window: Page): Promise<Locator> {
  await toolbarMenu(window, 'toolbar-settings');
  const settings = window.getByTestId('settings-dialog');
  await expect(settings).toBeVisible();
  const section = settings.getByTestId('settings-plugins');
  await section.scrollIntoViewIfNeeded();
  await expect(section).toBeVisible();
  return section;
}

async function closeSettings(window: Page): Promise<void> {
  await window.getByTestId('settings-close').click();
  await expect(window.getByTestId('settings-dialog')).toBeHidden();
}

/** The Problems panel's rows of `severity` (opens the panel). */
async function problemRows(window: Page, severity: 'error' | 'warning'): Promise<Locator> {
  await openDockTab(window, 'problems');
  const problems = window.getByTestId('problems-panel');
  await expect(problems).toBeVisible();
  return problems.locator(`[data-testid="problem-row"][data-severity="${severity}"]`);
}

/** Opens the export chevron menu and returns the item `testId` (the menu stays open). */
async function exportItem(window: Page, testId: string): Promise<Locator> {
  await openToolbarMenu(window, 'toolbar-export-menu');
  const item = window.getByTestId(testId);
  await expect(item).toBeVisible();
  return item;
}

/** Adds an element from the template `templateId` named `name` through New element. */
async function addElement(
  window: Page,
  group: string,
  templateId: string,
  name: string,
): Promise<void> {
  await openAddDialog(window);
  const dialog = window.getByTestId('new-element-dialog');
  await expect(dialog).toBeVisible();
  const template = dialog
    .getByTestId(`template-group-${group}`)
    .getByTestId(`template-${templateId}`);
  await expect(template).toBeVisible();
  await template.check();
  await dialog.getByTestId('new-element-name').fill(name);
  await dialog.getByTestId('new-element-dialog-submit').click();
  await expect(dialog).toBeHidden();
}

test('plugins: the sample plugin loads, its kind has a schema form and exports', async () => {
  const namespace = 'greet_e2e';
  const folders = foldersFor(namespace);
  installPlugin(folders.msmHome, PLUGIN_FOLDER, samplePluginDist);

  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  // Settings > Plugins lists the plugin as loaded, with no problems.
  const section = await openPluginSettings(window);
  const row = section.getByTestId(`plugin-${PLUGIN_ID}`);
  await expect(row).toBeVisible();
  await expect(row).toContainText('Greetings');
  await expect(row).toContainText(String(sampleManifest().version));
  await expect(section.getByTestId(`plugin-${PLUGIN_ID}-state`)).toHaveText('Loaded');
  await expect(row.locator('li')).toHaveCount(0);
  // B754: no catalogue key ships yet, so Get more is not offered; a file still can be added.
  await expect(section.getByTestId('plugins-add-file')).toBeVisible();
  await expect(section.getByTestId('plugins-get-more')).toHaveCount(0);
  await closeSettings(window);

  // A blank project: the greeting is its only data pack content, so the data pack export
  // must see the plugin's (asynchronous) lowering.
  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${namespace}:pack`)).toBeVisible();

  // New element offers the plugin's template under its own category.
  await addElement(window, 'greetings', 'sample-greeting', 'hello');
  const elementId = `${namespace}:hello`;
  await expect(window.getByTestId(`element-row-${elementId}`)).toBeVisible();

  // The generic form comes from the plugin's mcdoc schema.
  await window.getByTestId(`element-row-${elementId}`).click();
  const form = window.getByTestId('schema-form');
  const message = form.getByLabel('message', { exact: true });
  const colour = form.getByLabel('colour', { exact: true });
  await expect(message).toBeVisible();
  await expect(message).toHaveValue(`Hello from hello!`);
  await expect(colour).toHaveValue('gold');

  // Its live view (B853, ADR 0137 D12): the sample plugin names none, so the host lowers the
  // greeting in the plugin's worker and shows the function it makes in MSM's own view.
  const live = window.getByTestId('editor-preview').getByTestId('live-from-files');
  await expect(live).toBeVisible({ timeout: 30_000 });
  const firstLine = live.getByTestId('function-view-line').first();
  await expect(firstLine).toContainText(
    'tellraw @a {"text": "Hello from hello!", "color": "gold"}',
  );
  await expect(live.getByTestId('function-view-self-run')).toContainText('#minecraft:load');

  await message.fill(MESSAGE);
  await message.press('Tab');
  await expect(message).toHaveValue(MESSAGE);
  // The live view follows the edit by itself.
  await expect(firstLine).toContainText(JSON.stringify(MESSAGE));

  await expect(await problemRows(window, 'error')).toHaveCount(0);
  await expectStatusAgrees(window);

  // The data pack carries the greeting function and the load tag entry.
  const dataItem = await exportItem(window, 'export-data-zip');
  await expect(dataItem).not.toHaveAttribute('data-disabled', /.*/);
  await dataItem.click();
  const zips = (): string[] => readdirSync(folders.outDir).filter((name) => name.endsWith('.zip'));
  await expect.poll(zips, { timeout: 20_000 }).toHaveLength(1);
  const files = unzipSync(new Uint8Array(readFileSync(join(folders.outDir, zips()[0] ?? ''))));
  // New projects use the default (newest release) target; the status bar shows it.
  const projectTarget = targetById(defaultTargetId)?.target;
  if (projectTarget === undefined) throw new Error('No default target.');
  await expect(window.getByTestId('project-target')).toHaveText(
    `For Minecraft ${projectTarget.mcVersion}`,
  );
  const functionFolder = projectTarget.folders.data.function;
  const tagsFolder = projectTarget.folders.data.tags;
  const fn = files[`data/${namespace}/${functionFolder}/greet_hello.mcfunction`];
  expect(fn, 'the greeting function is in the data pack').toBeDefined();
  expect(strFromU8(fn ?? new Uint8Array())).toBe(
    `tellraw @a {"text": ${JSON.stringify(MESSAGE)}, "color": "gold"}\n`,
  );
  const loadTag = JSON.parse(
    strFromU8(
      files[`data/minecraft/${tagsFolder}/${functionFolder}/load.json`] ?? new Uint8Array(),
    ),
  ) as { values?: string[] };
  expect(loadTag.values).toEqual([`${namespace}:greet_hello`]);

  // The plugin's exporter is in More > Export after the structure exports; its option is asked
  // in a dialog, and the file is written by the plugin's worker into the picked folder
  // (MSM_E2E_OUT_DIR).
  await openToolbarMenu(window, 'toolbar-export-menu');
  const pluginExport = window.getByTestId('export-plugin-sample-greeting-list');
  await expect(pluginExport).toHaveText('Greeting list into a folder…');
  await pluginExport.focus();
  await window.keyboard.press('Enter');
  const exportDialog = window.getByTestId('plugin-export-dialog');
  await expect(exportDialog.getByTestId('exporter-option-sorted')).toBeChecked();
  await exportDialog.getByRole('button', { name: 'Export…' }).click();
  const listFile = join(folders.outDir, 'greetings.txt');
  await expect.poll(() => existsSync(listFile), { timeout: 20_000 }).toBe(true);
  expect(readFileSync(listFile, 'utf8')).toBe(
    `${namespace}:greet_hello: tellraw @a {"text": ${JSON.stringify(MESSAGE)}, "color": "gold"}\n`,
  );

  // The same exporter under File > Export (the menu entry opens the same dialog).
  await expect
    .poll(() =>
      launched.app.evaluate(({ Menu }) => {
        const file = Menu.getApplicationMenu()?.items.find((item) => item.label === 'File');
        const more = file?.submenu?.items.find((item) => item.label === 'Export');
        return more?.submenu?.items.map((item) => item.label) ?? [];
      }),
    )
    .toContain('Greeting list into a folder…');
  await launched.app.evaluate(({ Menu, BrowserWindow }) => {
    const file = Menu.getApplicationMenu()?.items.find((item) => item.label === 'File');
    const more = file?.submenu?.items.find((item) => item.label === 'Export');
    const entry = more?.submenu?.items.find(
      (item) => item.label === 'Greeting list into a folder…',
    );
    if (entry === undefined) throw new Error('File > Export has no plugin exporter.');
    entry.click(undefined, BrowserWindow.getAllWindows()[0], undefined);
  });
  await expect(window.getByTestId('plugin-export-dialog')).toBeVisible();
  await window.getByTestId('plugin-export-dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(window.getByTestId('plugin-export-dialog')).toBeHidden();

  await window.screenshot({ path: join(outputDir, 'plugins-path.png') });
  await window.getByTestId('toolbar-save').click();
  await expect(window.locator('footer').getByText('Saved', { exact: true })).toBeVisible();
});

test('plugins: a manifest asking for an incompatible API range is refused', async () => {
  const folders = foldersFor('refused_e2e');
  installPlugin(folders.msmHome, PLUGIN_FOLDER, samplePluginDist, {
    'msm-plugin.json': `${JSON.stringify({ ...sampleManifest(), apiVersion: '^0.8.0' }, null, 2)}\n`,
  });

  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  const section = await openPluginSettings(window);
  const row = section.getByTestId(`plugin-${PLUGIN_ID}`);
  await expect(row).toBeVisible();
  await expect(section.getByTestId(`plugin-${PLUGIN_ID}-state`)).toHaveText('Refused');
  await expect(row).toContainText('plugin.api-incompatible');
  await expect(row).toContainText('^0.8.0');
  await closeSettings(window);

  // Nothing of the plugin is registered: New element has no Greetings group.
  await newProjectInFolder(window);
  await expect(window.getByTestId('element-row-refused_e2e:pack')).toBeVisible();
  await openAddDialog(window);
  const dialog = window.getByTestId('new-element-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('template-sample-greeting')).toHaveCount(0);
  await expect(dialog.getByTestId('template-group-greetings')).toHaveCount(0);
  await window.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

/**
 * A hand-written plugin bundle (plain ES2022, no imports) whose `lower` never returns. It
 * reuses the sample plugin's schema export, so it is in the `sample` namespace.
 */
const LOOPING_BUNDLE = `defineMsmPlugin({
  id: 'sample.spinner',
  apiVersion: '^1.0.0',
  contributes: {
    elementKinds: [{
      id: 'sample:spinner',
      schema: '::sample::greeting::Greeting',
      folder: 'spinner',
      defaultData: { message: 'Round and round' },
      lower() { for (;;) {} },
    }],
    elementTemplates: [{
      id: 'sample-spinner',
      kind: 'sample:spinner',
      title: 'Spinner',
      description: 'Never finishes lowering.',
      category: 'Spinners',
      defaultName: 'spin',
      data() { return { message: 'Round and round' }; },
    }],
  },
});
`;

test('plugins: a lower call that never returns stops the plugin and blocks export', async () => {
  const namespace = 'spin_e2e';
  const folders = foldersFor(namespace);
  installPlugin(folders.msmHome, 'spinner', null, {
    'msm-plugin.json': `${JSON.stringify(
      {
        manifestVersion: 1,
        id: 'sample.spinner',
        name: 'Spinner',
        version: '0.0.1',
        apiVersion: '^1.0.0',
        main: 'main.js',
        schemas: ['symbols.json'],
        capabilities: ['elementKinds', 'elementTemplates'],
      },
      null,
      2,
    )}\n`,
    'main.js': LOOPING_BUNDLE,
    'symbols.json': readFileSync(join(samplePluginDist, 'symbols.json'), 'utf8'),
  });

  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  // It loads: nothing has called lower yet.
  let section = await openPluginSettings(window);
  await expect(section.getByTestId('plugin-sample.spinner-state')).toHaveText('Loaded');
  await closeSettings(window);

  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${namespace}:pack`)).toBeVisible();
  await addElement(window, 'spinners', 'sample-spinner', 'spin');
  const elementId = `${namespace}:spin`;
  await expect(window.getByTestId(`element-row-${elementId}`)).toBeVisible();

  // The first lower call passes its 2 s deadline: the worker is stopped, and the element
  // cannot be exported until the app restarts.
  const errors = await problemRows(window, 'error');
  const unavailable = errors.and(window.locator('[data-code="plugin.unavailable"]'));
  await expect(unavailable).toHaveCount(1);
  await expect(unavailable).toContainText(elementId);
  await expect(unavailable).toContainText('sample.spinner');

  for (const testId of ['export-data-zip', 'export-resource-zip']) {
    const item = await exportItem(window, testId);
    await expect(item).toHaveAttribute('data-disabled', /.*/);
    await expect(window.getByTestId(`${testId}-reason`)).toContainText(/Fix \d+ error/);
    await window.keyboard.press('Escape');
  }

  section = await openPluginSettings(window);
  await expect(section.getByTestId('plugin-sample.spinner-state')).toHaveText('Failed');
  await expect(section.getByTestId('plugin-sample.spinner')).toContainText('plugin.timeout');
  await window.screenshot({ path: join(outputDir, 'plugins-path-timeout.png') });
  await closeSettings(window);

  await window.getByTestId('toolbar-save').click();
  await expect(window.locator('footer').getByText('Saved', { exact: true })).toBeVisible();
});

/** The page's `document` as far as the pointer lock check reads it (no DOM types in e2e). */
type PageWithDataset = { document: { documentElement: { dataset: Record<string, string> } } };

/** The hostile probe plugin (B870): plain files, nothing to build. */
const hostilePluginDir = resolve(appDir, '..', 'fixtures', 'hostile-plugin');

test('plugins: the hostile plugin reaches nothing it must not (B870)', async () => {
  const namespace = 'hostile_e2e';
  const folders = foldersFor(namespace);
  installPlugin(folders.msmHome, 'hostile', hostilePluginDir);

  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  const section = await openPluginSettings(window);
  await expect(section.getByTestId('plugin-hostile.probe-state')).toHaveText('Loaded');
  await closeSettings(window);

  // The app's own page keeps what it uses and loses notifications (main's permission
  // handlers). The e2e TypeScript has no DOM types, hence the casts.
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

  // The probe runs in the plugin's worker through its exporter, and writes what it reached.
  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${namespace}:pack`)).toBeVisible();
  await openToolbarMenu(window, 'toolbar-export-menu');
  const probeExport = window.getByTestId('export-plugin-hostile-report');
  await expect(probeExport).toHaveText('Hostile probe report into a folder…');
  await probeExport.focus();
  await window.keyboard.press('Enter');
  await window.getByTestId('plugin-export-dialog').getByRole('button', { name: 'Export…' }).click();
  const reportFile = join(folders.outDir, 'hostile-report.json');
  await expect.poll(() => existsSync(reportFile), { timeout: 20_000 }).toBe(true);
  const report = JSON.parse(readFileSync(reportFile, 'utf8')) as {
    reached: string[];
    notifications: string;
    wasm: string;
    appImport: string;
    otherImport: string;
  };
  expect(report.reached).toEqual([]);
  expect(report.notifications).toBe('denied');
  expect(report.wasm).toMatch(/^refused: /);
  expect(report.otherImport).toBe('refused by the CSP');
  // Accepted on purpose (B154, B840 S7): the app's public files, no DOM or bridge in a worker.
  expect(report.appImport).toBe('not refused by the CSP');
});

test('plugins: the window starts again after its page stops, then without plugins (B870)', async () => {
  const folders = foldersFor('crash_e2e');
  installPlugin(folders.msmHome, PLUGIN_FOLDER, samplePluginDist);

  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  const section = await openPluginSettings(window);
  await expect(section.getByTestId(`plugin-${PLUGIN_ID}-state`)).toHaveText('Loaded');
  await closeSettings(window);

  // Playwright's page stays "crashed" after the page stops, although the window loads it
  // again; the reloaded page is read through main instead.
  const inPage = (script: string): Promise<unknown> =>
    launched.app.evaluate(async ({ BrowserWindow }, code) => {
      const [main] = BrowserWindow.getAllWindows();
      if (main === undefined || main.webContents.isCrashed()) return null;
      try {
        return await main.webContents.executeJavaScript(code);
      } catch {
        return null;
      }
    }, script);
  const stopPage = () =>
    launched.app.evaluate(({ BrowserWindow }) => {
      const [main] = BrowserWindow.getAllWindows();
      if (main === undefined) throw new Error('No window.');
      main.webContents.forcefullyCrashRenderer();
    });
  const noticeOf = (): Promise<unknown> =>
    inPage(`(() => {
      const notice = document.querySelector('[data-testid="recovery-notice"]');
      return notice === null ? null : { text: notice.textContent, off: notice.dataset.pluginsOff };
    })()`);
  const plugins = async (): Promise<{ id: string; on: boolean; codes: string[] }[]> =>
    ((await inPage(
      'window.msm.plugins.list().then((entries) => entries.map((entry) => ({ id: entry.id, on: entry.manifest !== null, codes: entry.problems.map((p) => p.code) })))',
    )) as { id: string; on: boolean; codes: string[] }[] | null) ?? [];

  // The first stop: the page comes back and says what happened, naming the plugin.
  await stopPage();
  await expect.poll(noticeOf, { timeout: 30_000 }).not.toBeNull();
  const first = (await noticeOf()) as { text: string; off: string };
  expect(first.text).toContain('MCSuperMods started its window again');
  expect(first.text).toContain('Changes you had not saved could not be kept.');
  expect(first.text).toContain('Greetings');
  expect(first.off).toBe('false');
  await inPage(`document.querySelector('[data-testid="recovery-notice-close"]').click()`);
  await expect.poll(noticeOf).toBeNull();
  expect(await plugins()).toEqual([{ id: PLUGIN_ID, on: true, codes: [] }]);

  // The second stop soon after: plugins from other people are off for this run.
  await stopPage();
  await expect
    .poll(async () => ((await noticeOf()) as { off?: string } | null)?.off ?? null, {
      timeout: 30_000,
    })
    .toBe('true');
  const second = (await noticeOf()) as { text: string };
  expect(second.text).toContain('plugins from other people are off');
  expect(second.text).toContain('Greetings');
  // The page started no plugin: main lists it as off, which Settings > Plugins shows.
  expect(await plugins()).toEqual([
    { id: PLUGIN_ID, on: false, codes: ['plugin.off-for-this-run'] },
  ]);
  const shot = await launched.app.evaluate(async ({ BrowserWindow }) => {
    const [main] = BrowserWindow.getAllWindows();
    return main === undefined
      ? null
      : (await main.webContents.capturePage()).toPNG().toString('base64');
  });
  if (shot !== null) {
    writeFileSync(join(outputDir, 'plugins-path-recovered.png'), Buffer.from(shot, 'base64'));
  }
});
