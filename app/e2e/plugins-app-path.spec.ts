/**
 * An app plugin from start to end (ADR 0137; B862), driven through the UI as a user would:
 *
 * 1. The sample app plugin (`fixtures/sample-app-plugin`, `sample.welcome`, "Welcome kit"),
 *    built and packed with the kit's `msm-plugin`, is added from its file: the question before
 *    install names its nine permissions in plain words and the combined line about sending the
 *    mod; **Add it** loads it.
 * 2. Its command **Add a welcome** runs from the palette and adds a `sample:welcome`.
 * 3. Its Studio from data (`studioLayouts`) edits the title, a line and the colour, and its live
 *    view (`liveViews`, mode `view`) follows each edit by itself.
 * 4. Its data section on items (`studioSections`, `where: 'meta'`) and a coded section (Tier 3)
 *    from `e2e/assets/plugins/stamp` (the sample has none of its own) change an item; the
 *    board (a dialog view) reads the data section's mark.
 * 5. Its fix: a welcome without a title is in Things to fix with the plugin's sentence, and
 *    **Fix it: Call it Welcome!** gives it its title back.
 * 6. Its theme, Sunrise, in Settings > Looks colours the window.
 * 7. **Off for this mod**: its commands are gone from the palette.
 * 8. **Remove**: its card is gone, its theme with it; the welcome made with it stays in the mod.
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page, test } from 'playwright/test';
import {
  appDir,
  installPlugin,
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openAddDialog,
  outputDir,
} from './fixtures';
import {
  agree,
  askToAddFromFile,
  closeSettings,
  msmPlugin,
  openPluginSettings,
  paletteHas,
  repoDir,
  runFromPalette,
} from './plugins-helpers';

const WELCOME = 'sample.welcome';
const STAMP = 'e2e.stamp';
const NAMESPACE = 'welcome_e2e';
const WELCOME_ID = `${NAMESPACE}:welcome`;
const ITEM_ID = `${NAMESPACE}:bun`;

let welcomePackage = '';
let base: string | undefined;
const launches: LaunchedApp[] = [];

test.beforeAll(() => {
  // As a plugin maker does: `msm-plugin build`, then `msm-plugin pack`.
  const sample = join(repoDir, 'fixtures', 'sample-app-plugin');
  msmPlugin(sample, 'build');
  const out = mkdtempSync(join(tmpdir(), 'msm-welcome-pack-'));
  const report = JSON.parse(msmPlugin(sample, 'pack', '--out', out, '--json')) as {
    file?: string;
  };
  if (report.file === undefined) throw new Error('msm-plugin pack wrote no Welcome kit package.');
  welcomePackage = report.file;
});

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

/** Adds an item from the "Food item" template, named `name`. */
async function addFoodItem(window: Page, name: string): Promise<void> {
  await openAddDialog(window);
  const dialog = window.getByTestId('new-element-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('new-element-filter').fill('food');
  await dialog.getByTestId('template-msm_item_food').check();
  await dialog.getByTestId('new-element-name').fill(name);
  await dialog.getByTestId('new-element-dialog-submit').click();
  await expect(dialog).toBeHidden();
}

test('app plugin: add from a file, command, Studio, sections, live view, fix, theme, off, remove', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-plugins-app-'));
  const folders = {
    projectDir: join(base, NAMESPACE),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  // The coded section's plugin is copied in by hand: it asks for nothing.
  installPlugin(folders.msmHome, 'stamp', join(appDir, 'e2e', 'assets', 'plugins', 'stamp'));
  const launched = await launchApp({ reuse: folders, pickFiles: [welcomePackage] });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${NAMESPACE}:pack`)).toBeVisible();

  // 1. Add it from its file: the question before install, every permission in plain words.
  const question = await askToAddFromFile(window);
  await expect(question).toContainText('Add Welcome kit?');
  await expect(question.getByTestId('plugin-install-unchecked')).toHaveText(
    'Not checked by MCSuperMods',
  );
  const may = question.getByTestId('plugin-install-may');
  for (const line of [
    'See everything in the mod you have open',
    "See your mod's pictures, sounds and models",
    'Change your mod. Every change can be undone',
    'Send and get things from',
    'Read or save a file you choose',
    'Copy things for you to paste',
    'Remember its own settings',
    'Give the AI helper new skills',
    'Run when you export or press Play',
    'It can send what is in your mod to',
  ]) {
    await expect(may).toContainText(line);
  }
  await agree(window, WELCOME);
  const section = window.getByTestId('settings-plugins');
  await expect(section.getByTestId(`plugin-${STAMP}-state`)).toHaveText('Loaded');
  await closeSettings(window);

  // 2. Its command, from the palette.
  await runFromPalette(window, 'sample.welcome.add', 'welcome');
  // A new thing is more than the open one, so the plugin's change is shown first (D5).
  const sheet = window.getByTestId('plugin-change-sheet');
  await expect(sheet.getByTestId('plugin-change-sheet-heading')).toHaveText(
    'Welcome kit wants to change 1 thing',
  );
  await sheet.getByTestId('plugin-change-sheet-thing-1-see').click();
  await expect(sheet.getByTestId('plugin-change-sheet-see-it')).toBeVisible();
  await expect(window.getByTestId(`element-row-${WELCOME_ID}`)).toHaveCount(0);
  await sheet.getByTestId('plugin-change-sheet-do').click();
  await expect(sheet).toBeHidden();
  const row = window.getByTestId(`element-row-${WELCOME_ID}`);
  await expect(row).toBeVisible({ timeout: 20_000 });
  await row.click();

  // 3. Its Studio from data, and its live view following each edit.
  const studio = window.getByTestId('plugin-layout-studio');
  await expect(studio).toBeVisible({ timeout: 20_000 });
  const title = studio.getByTestId('layout-field-title');
  await expect(title).toHaveValue('Welcome!');
  const live = window.getByTestId('editor-preview').getByTestId('live-plugin-view');
  await expect(live).toBeVisible({ timeout: 30_000 });
  await expect(live).toContainText('Welcome!', { timeout: 20_000 });
  await title.fill('Hello, builders');
  await expect(live).toContainText('Hello, builders', { timeout: 20_000 });
  await studio.getByTestId('layout-list-add-lines').click();
  const line = studio.getByTestId('layout-list-lines').getByRole('textbox').first();
  await line.fill('Be kind.');
  await expect(live).toContainText('Be kind.', { timeout: 20_000 });
  const colour = studio.getByTestId('layout-field-colour');
  await colour.selectOption({ label: 'Aqua' });
  await expect(colour.locator('option:checked')).toHaveText('Aqua');

  // 5. Its fix: no title, then the plugin's own sentence and button in Things to fix (a row: warnings count, ADR 0143 D20).
  await title.fill('');
  const fix = window.getByTestId('things-to-fix');
  const problem = fix.locator('[data-code="sample.welcome.no-title"]');
  await expect(problem).toHaveCount(1, { timeout: 30_000 });
  await expect(problem).toContainText('This welcome has no title. (from Welcome kit)');
  const fixIt = problem.locator('[data-plugin-fix="true"]');
  await expect(fixIt).toHaveText('Fix it: Call it Welcome!');
  await fixIt.click();
  await expect(title).toHaveValue('Welcome!', { timeout: 20_000 });
  await expect(problem).toHaveCount(0, { timeout: 30_000 });
  await expect(live).toContainText('Welcome!');
  await expect(live).toContainText('Be kind.');

  // 4. Sections on an item: the Welcome kit's from data, the stamp's drawn by its view.
  await addFoodItem(window, 'bun');
  await expect(window.getByTestId(`element-row-${ITEM_ID}`)).toBeVisible();
  await expect(window.getByTestId('item-studio')).toBeVisible();
  const dataSection = window.getByTestId('plugin-section-sample-welcome-on-items');
  await expect(dataSection).toContainText('From Welcome kit');
  const mention = dataSection.getByTestId('layout-field-mention');
  await mention.check();
  await expect(mention).toBeChecked();
  const coded = window.getByTestId('plugin-view-section-e2e-stamp-on-items');
  await expect(coded).toContainText('From Stamp');
  await expect(coded.getByTestId('view-stamped')).toHaveText('Not stamped yet.', {
    timeout: 20_000,
  });
  await coded.getByTestId('view-word').fill('golden');
  await coded.getByTestId('view-stamp').click();
  await expect(coded.getByTestId('view-stamped')).toHaveText('Stamped: golden', {
    timeout: 20_000,
  });
  // The board (a dialog view) reads the mark the data section left on the item.
  await runFromPalette(window, 'sample.welcome.open-board', 'welcome board');
  const board = window.getByTestId('plugin-dialog');
  await expect(board).toBeVisible();
  await expect(board).toContainText(`On the board: ${ITEM_ID}`, { timeout: 20_000 });
  await expect(board).toContainText('Welcome!');
  await board.getByTestId('plugin-dialog-close').click();
  await expect(board).toBeHidden();

  // 6. Its theme in Settings > Looks.
  let plugins = await openPluginSettings(window);
  await window.getByTestId('settings-page-looks').click();
  const sunrise = window.getByTestId(`settings-looks-theme-${WELCOME}.sunrise`);
  await sunrise.check();
  await expect(sunrise).toBeChecked();
  await expect(window.locator('html')).toHaveAttribute('data-theme', `${WELCOME}.sunrise`);
  const background = await window.evaluate(() =>
    (
      globalThis as unknown as {
        document: { documentElement: { style: { getPropertyValue(name: string): string } } };
      }
    ).document.documentElement.style.getPropertyValue('--color-bg'),
  );
  expect(['#fdf6ec', '#1d1712']).toContain(background);

  // 7. Off for this mod: its commands leave the palette.
  await window.getByTestId('settings-page-plugins').click();
  const offForMod = plugins.getByTestId(`plugin-${WELCOME}-off-for-mod`);
  // Checked once the plugin is stopped for this mod (the box follows the saved state).
  await offForMod.click();
  await expect(offForMod).toBeChecked({ timeout: 20_000 });
  await expect(plugins.getByTestId(`plugin-${WELCOME}-line`)).toHaveText('Off for this mod.', {
    timeout: 20_000,
  });
  await window.screenshot({ path: join(outputDir, 'plugins-app-path.png') });
  await closeSettings(window);
  expect(await paletteHas(window, 'sample.welcome.add', 'welcome')).toBe(false);

  // 8. Remove: the card is gone; what was made with it stays in the mod.
  plugins = await openPluginSettings(window);
  await plugins.getByTestId(`plugin-${WELCOME}-remove`).click();
  await plugins.getByTestId(`plugin-${WELCOME}-remove-yes`).click();
  await expect(plugins.getByTestId('plugins-notice')).toHaveText('Welcome kit is removed.', {
    timeout: 20_000,
  });
  await expect(plugins.getByTestId(`plugin-${WELCOME}`)).toHaveCount(0);
  await expect(plugins.getByTestId(`plugin-${STAMP}`)).toBeVisible();
  // Its theme went with it: MCSuperMods' own look, and Looks says why.
  await expect(window.locator('html')).not.toHaveAttribute('data-theme', /.+/);
  await window.getByTestId('settings-page-looks').click();
  await expect(window.getByTestId('settings-looks-missing')).toContainText('is not available now');
  await closeSettings(window);
  await expect(window.getByTestId(`element-row-${WELCOME_ID}`)).toBeVisible();
  expect(await paletteHas(window, 'sample.welcome.open-board', 'welcome board')).toBe(false);
});
