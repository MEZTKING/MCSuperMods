/**
 * Export for Bedrock in the app (ADR 0155; brief B1315 after B1311 to B1313 and B1317), over
 * `fixtures/sample-bedrock-addon`, MSM's own made-up mod (blocks, items, recipes, a mob with its
 * own geo model, a function that carries and one that does not), copied to a temporary folder.
 *
 * 1. The On Bedrock tab (B1313) on the Ruby Table block: **Goes to Bedrock**, its own geometry
 *    drawn in the geo model view and its pictures named; on the function `java_only`: **Left
 *    out**, its first line marked as the one that does not carry; on `greet`: Java's and
 *    Bedrock's lines side by side.
 * 2. File > Export > **Export for Bedrock…**: the card **What Bedrock gets** with its counts, the
 *    version line and **Left out** naming `java_only` and the smelting of redstone ore (ADR 0160
 *    F22); **Export…** writes the `.mcaddon` (the save
 *    dialog answered by `MSM_E2E_OUT_DIR`) and `MSM Bedrock report.txt` beside it. The add-on
 *    holds both packs' manifests (the behaviour pack depending on the resource pack), the blocks,
 *    items, recipes, the mob and the functions that carry, never `java_only`.
 * 3. The Ruby Table's name changed in the Block Studio, then **Export for Bedrock…** from the
 *    palette: the add-on's version is one higher (manifests, the dialog and the report), its
 *    UUIDs are the same and its words carry the new name.
 * 4. After a new start, Home's mod card: **Export for Bedrock…** in its menu opens the mod and
 *    the same card, whose next version is one higher again (the record was saved with the mod).
 *
 * Test ids from B1312 (`bedrock-*`, `home-recent-bedrock`) and B1313 (`preview-tab-bedrock`,
 * `on-bedrock`, `on-bedrock-status` with `data-status`, `on-bedrock-line` with `data-mark`,
 * `on-bedrock-faces`).
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, outputDir, saveMod, toolbarMenu } from './fixtures';

const NS = 'msm_sample_bedrock';
const SAMPLE = join(appDir, '..', 'fixtures', 'sample-bedrock-addon');
const REPORT = 'MSM Bedrock report.txt';
const NEW_NAME = 'Shiny Table';
/** Software WebGL, so the geo model view draws under xvfb (as in `redstone-2-path`). */
const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;

let base: string | undefined;
let launched: LaunchedApp | undefined;

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** Clicks File > `labels[0]` > `labels[1]`… in the application menu. */
async function fileMenu(app: LaunchedApp, ...labels: string[]): Promise<void> {
  await app.app.evaluate(({ Menu, BrowserWindow }, names) => {
    let items = Menu.getApplicationMenu()?.items.find((item) => item.label === 'File')?.submenu;
    let entry: Electron.MenuItem | undefined;
    for (const name of names) {
      entry = items?.items.find((item) => item.label === name);
      if (entry === undefined) throw new Error(`File has no entry ${names.join(' > ')}.`);
      items = entry.submenu;
    }
    entry?.click(undefined, BrowserWindow.getAllWindows()[0], undefined);
  }, labels);
}

/** The `.mcaddon` files saved in `outDir`. */
function addons(outDir: string): string[] {
  if (!existsSync(outDir)) return [];
  return readdirSync(outDir).filter((name) => name.endsWith('.mcaddon'));
}

/** The add-on's entries, each `.mcpack` inside it opened too (`<pack>.mcpack/<path>`). */
function addonEntries(file: string): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  for (const [path, bytes] of Object.entries(unzipSync(new Uint8Array(readFileSync(file))))) {
    if (path.endsWith('.mcpack')) {
      for (const [inner, innerBytes] of Object.entries(unzipSync(bytes))) {
        out[`${path}/${inner}`] = innerBytes;
      }
    } else {
      out[path] = bytes;
    }
  }
  return out;
}

interface Manifest {
  header: { uuid: string; version: number[] };
  modules: { type: string }[];
  dependencies?: { uuid?: string; version?: number[] }[];
}

/** The two manifests of an add-on, the behaviour pack's (module `data`) and the resource pack's. */
function manifests(entries: Record<string, Uint8Array>): {
  behaviour: Manifest;
  resources: Manifest;
} {
  const all = Object.entries(entries)
    .filter(([path]) => path.endsWith('/manifest.json'))
    .map(([, bytes]) => JSON.parse(strFromU8(bytes)) as Manifest);
  expect(all).toHaveLength(2);
  const behaviour = all.find((one) => one.modules.some((module) => module.type === 'data'));
  const resources = all.find((one) => one.modules.some((module) => module.type === 'resources'));
  if (behaviour === undefined || resources === undefined) throw new Error('A pack is missing.');
  return { behaviour, resources };
}

/** The paths of the add-on below a pack folder (`<pack>/` cut off). */
function packPaths(entries: Record<string, Uint8Array>): string[] {
  return Object.keys(entries).map((path) => path.slice(path.indexOf('/') + 1));
}

/** Opens an element's Studio from the element list and chooses the On Bedrock tab. */
async function onBedrock(window: Page, id: string): Promise<Locator> {
  await window.getByTestId(`element-row-${id}`).click();
  const tab = window.getByTestId('preview-tab-bedrock');
  await expect(tab).toBeVisible({ timeout: 30_000 });
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  const view = window.getByTestId('on-bedrock');
  await expect(view).toBeVisible({ timeout: 30_000 });
  return view;
}

/** Waits for the dialog's card to be worked out and returns the dialog. */
async function readyDialog(window: Page): Promise<Locator> {
  const dialog = window.getByTestId('bedrock-dialog');
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByTestId('bedrock-card-state')).toHaveAttribute('data-state', 'ready', {
    timeout: 60_000,
  });
  return dialog;
}

/** Presses Export… and waits for the files written. */
async function exportNow(dialog: Locator): Promise<void> {
  await dialog.getByTestId('bedrock-export').click();
  await expect(dialog.getByTestId('bedrock-done')).toBeVisible({ timeout: 60_000 });
}

test('Export for Bedrock: the On Bedrock tab, the card, the .mcaddon and its report, a second export one version higher, the palette and Home', async () => {
  test.setTimeout(300_000);
  base = mkdtempSync(join(tmpdir(), 'msm-bedrock-'));
  const folders = {
    projectDir: join(base, NS),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  // The mod without its goldens (the add-on the exporter's tests compare with).
  cpSync(SAMPLE, folders.projectDir, {
    recursive: true,
    filter: (source) => !source.startsWith(join(SAMPLE, 'addon')),
  });
  mkdirSync(outputDir, { recursive: true });
  launched = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${NS}:ruby_table`)).toBeVisible({
    timeout: 30_000,
  });

  // 1. The On Bedrock tab. --------------------------------------------------------------------
  const block = await onBedrock(window, `${NS}:ruby_table`);
  await expect(block.getByTestId('on-bedrock-status')).toHaveAttribute('data-status', 'goes');
  await expect(block.getByTestId('on-bedrock-status-words')).toHaveText('Goes to Bedrock');
  const drawn = block.getByTestId('on-bedrock-block');
  await expect(drawn).toBeVisible();
  // Its own geometry, drawn by the geo model view.
  await expect(drawn.getByTestId('preview-geo-canvas')).toBeVisible({ timeout: 30_000 });
  await expect(drawn.getByTestId('on-bedrock-geo-message')).toHaveCount(0);
  await expect(drawn.getByTestId('on-bedrock-faces')).not.toBeEmpty();
  const answerMs = Number(await block.getAttribute('data-answer-ms'));
  expect(answerMs).toBeGreaterThanOrEqual(0);
  await block.screenshot({ path: join(outputDir, 'export-bedrock-path-block.png') });

  const javaOnly = await onBedrock(window, `${NS}:java_only`);
  await expect(javaOnly.getByTestId('on-bedrock-status')).toHaveAttribute(
    'data-status',
    'left-out',
  );
  await expect(javaOnly.getByTestId('on-bedrock-status-words')).toHaveText('Left out');
  const javaOnlyLines = javaOnly.getByTestId('on-bedrock-line');
  await expect(javaOnlyLines.first()).toHaveAttribute('data-mark', 'left-out');
  await expect(javaOnlyLines.first()).toContainText('data merge entity');
  await javaOnly.screenshot({ path: join(outputDir, 'export-bedrock-path-function.png') });

  const greet = await onBedrock(window, `${NS}:greet`);
  await expect(greet.getByTestId('on-bedrock-status')).toHaveAttribute('data-status', 'goes');
  const greetLines = greet.getByTestId('on-bedrock-line');
  await expect(greetLines.first()).toBeVisible();
  // Side by side: Java's line, Bedrock's line and its mark.
  await expect(greetLines.first().locator('td')).toHaveCount(4);
  for (const mark of await greetLines.evaluateAll((rows) =>
    rows.map((row) => row.getAttribute('data-mark')),
  )) {
    expect(['goes', 'changed']).toContain(mark);
  }

  // 2. File > Export > Export for Bedrock…, the card, then Export…. ---------------------------
  await fileMenu(launched, 'Export', 'Export for Bedrock…');
  let dialog = await readyDialog(window);
  await expect(dialog.getByRole('heading', { name: 'What Bedrock gets' })).toBeVisible();
  await expect(dialog.getByTestId('bedrock-count-blocks')).toHaveText('7 blocks');
  await expect(dialog.getByTestId('bedrock-count-items')).toHaveText('3 items');
  await expect(dialog.getByTestId('bedrock-count-mobs')).toBeVisible();
  await expect(dialog.getByTestId('bedrock-count-functions')).toBeVisible();
  // `java_only`, and the smelting of redstone ore, which Minecraft's own Bedrock recipes cook
  // (ADR 0160 F22).
  await expect(dialog.getByTestId('bedrock-card-summary')).toContainText('2 are left out.');
  await expect(dialog.getByTestId('bedrock-version')).toContainText('Add-on version 1.0.0');
  const wholeRows = dialog.locator('[data-testid="bedrock-left-out-row"][data-whole="true"]');
  await expect(wholeRows).toHaveCount(2);
  await expect(wholeRows.filter({ hasText: /java.only/i })).toHaveCount(1);
  await expect(wholeRows.filter({ hasText: /Minecraft's own recipes already cook/ })).toHaveCount(
    1,
  );
  await expect(dialog.getByTestId('bedrock-save-as-words')).toHaveText(
    'One .mcaddon file, which Bedrock opens and imports with both packs.',
  );
  await dialog.screenshot({ path: join(outputDir, 'export-bedrock-path-card.png') });
  await exportNow(dialog);
  await expect(dialog.getByTestId('bedrock-done')).toContainText('Add-on version 1.0.0.');

  await expect.poll(() => addons(folders.outDir), { timeout: 30_000 }).toHaveLength(1);
  const addonName = addons(folders.outDir)[0] ?? '';
  await expect(dialog.getByTestId('bedrock-written')).toContainText(addonName);
  const first = addonEntries(join(folders.outDir, addonName));
  const firstManifests = manifests(first);
  expect(firstManifests.behaviour.header.version).toEqual([1, 0, 0]);
  expect(firstManifests.resources.header.version).toEqual([1, 0, 0]);
  expect(firstManifests.behaviour.dependencies?.map((one) => one.uuid)).toContain(
    firstManifests.resources.header.uuid,
  );
  const paths = packPaths(first);
  for (const path of [
    `blocks/${NS}/ruby_table.json`,
    `items/${NS}/ruby_sword.json`,
    `recipes/${NS}/ruby_block_from_rubies.json`,
    `entities/${NS}/moss_boar.json`,
    `entity/${NS}/moss_boar.entity.json`,
    `functions/${NS}/greet.mcfunction`,
    'functions/tick.json',
    'texts/en_US.lang',
  ]) {
    expect(paths, path).toContain(path);
  }
  expect(paths.some((path) => path.includes('java_only'))).toBe(false);

  const report = readFileSync(join(folders.outDir, REPORT), 'utf8');
  expect(report).toContain('add-on version 1.0.0');
  expect(report).toContain('Left out (2)');
  expect(report).toContain(
    'Java only: A line of it has no Bedrock form, so the whole function is left out.',
  );
  await expect(dialog.getByTestId('bedrock-report')).toContainText('Left out (2)');
  await dialog.getByTestId('bedrock-close').click();
  await expect(dialog).toBeHidden();

  // 3. A change, then the palette's Export for Bedrock…: one version higher. -------------------
  await window.getByTestId(`element-row-${NS}:ruby_table`).click();
  const studio = window.getByTestId('block-studio');
  await expect(studio).toBeVisible();
  await studio.getByTestId('block-display-name').fill(NEW_NAME);
  await saveMod(window);

  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill('export for bedrock');
  const command = palette.getByTestId('command-exportForBedrock');
  await expect(command).toContainText('Export for Bedrock…');
  await command.click();
  await expect(palette).toBeHidden();
  dialog = await readyDialog(window);
  await exportNow(dialog);
  await expect(dialog.getByTestId('bedrock-done')).toContainText('Add-on version 1.0.1.');
  await expect.poll(() => addons(folders.outDir)).toEqual([addonName]);
  const second = addonEntries(join(folders.outDir, addonName));
  const secondManifests = manifests(second);
  expect(secondManifests.behaviour.header.version).toEqual([1, 0, 1]);
  expect(secondManifests.resources.header.version).toEqual([1, 0, 1]);
  // The same add-on: Bedrock replaces the old one.
  expect(secondManifests.behaviour.header.uuid).toBe(firstManifests.behaviour.header.uuid);
  expect(secondManifests.resources.header.uuid).toBe(firstManifests.resources.header.uuid);
  const words = Object.entries(second)
    .filter(([path]) => path.endsWith('texts/en_US.lang'))
    .map(([, bytes]) => strFromU8(bytes))
    .join('\n');
  expect(words).toContain(NEW_NAME);
  expect(readFileSync(join(folders.outDir, REPORT), 'utf8')).toContain('add-on version 1.0.1');
  await dialog.getByTestId('bedrock-close').click();
  await expect(dialog).toBeHidden();
  await saveMod(window);

  // 4. Home's mod card, after a new start: the record was saved with the mod. -----------------
  await launched.close();
  launched = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  const again = launched.window;
  await again.waitForLoadState('domcontentloaded');
  const card = again.getByTestId('home-recent-card-0');
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.getByTestId('home-recent-menu-0').click();
  const fromHome = again.getByTestId('home-recent-bedrock');
  await expect(fromHome).toHaveText('Export for Bedrock…');
  await fromHome.click();
  dialog = await readyDialog(again);
  await expect(dialog.getByTestId('bedrock-count-blocks')).toHaveText('7 blocks');
  await expect(dialog.getByTestId('bedrock-version')).toContainText('Add-on version 1.0.2');
  await dialog.getByTestId('bedrock-close').click();
  await expect(dialog).toBeHidden();
  // Nothing more was written.
  expect(addons(folders.outDir)).toEqual([addonName]);
});
