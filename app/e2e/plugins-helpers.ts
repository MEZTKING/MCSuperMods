/**
 * Helpers shared by the app plugin specs (ADR 0137; B862): `plugins-app-path`,
 * `plugins-safety-path` and `plugins-catalogue-path`. Plugins are built and packed with the
 * kit's own `msm-plugin` (`packages/plugin-kit/src/workspace-bin.ts`), as a plugin maker does,
 * and added the way a user adds them: Settings > Plugins > Add a plugin from a file…, the
 * question before install, **Add it**.
 *
 * @packageDocumentation
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, type Locator, type Page } from 'playwright/test';
import { appDir, type LaunchedApp, toolbarMenu } from './fixtures';

/** The repository's root. */
export const repoDir = resolve(appDir, '..');

/** The kit's command inside the workspace (Node runs its TypeScript sources). */
const kitBin = join(repoDir, 'packages', 'plugin-kit', 'src', 'workspace-bin.ts');

/** Runs `msm-plugin <args>` in `cwd`. */
export function msmPlugin(cwd: string, ...args: string[]): string {
  return execFileSync(process.execPath, [kitBin, ...args], { cwd, encoding: 'utf8' });
}

/**
 * Packs a built plugin folder with `msm-plugin pack` and returns the `.msmplugin`'s path. Only
 * the folder's own files are packed (`fixtures/hostile-plugin` keeps two more plugins in
 * folders of their own beside the probe).
 */
export function packPlugin(folder: string): string {
  const staging = mkdtempSync(join(tmpdir(), 'msm-pack-'));
  const source = join(staging, 'plugin');
  mkdirSync(source);
  for (const name of readdirSync(folder)) {
    if (statSync(join(folder, name)).isFile()) copyFileSync(join(folder, name), join(source, name));
  }
  const out = join(staging, 'out');
  const report = JSON.parse(msmPlugin(staging, 'pack', source, '--out', out, '--json')) as {
    file?: string;
  };
  if (report.file === undefined) throw new Error(`msm-plugin pack wrote no package for ${folder}.`);
  return report.file;
}

/** Opens Settings and returns its Plugins section. */
export async function openPluginSettings(window: Page): Promise<Locator> {
  await toolbarMenu(window, 'toolbar-settings');
  const settings = window.getByTestId('settings-dialog');
  await expect(settings).toBeVisible();
  // Settings is a list of pages (ADR 0143 D18).
  await settings.getByTestId('settings-page-plugins').click();
  const section = settings.getByTestId('settings-plugins');
  await section.scrollIntoViewIfNeeded();
  await expect(section.getByTestId('plugins-page')).toBeVisible();
  return section;
}

/** Closes Settings. */
export async function closeSettings(window: Page): Promise<void> {
  await window.getByTestId('settings-close').click();
  await expect(window.getByTestId('settings-dialog')).toBeHidden();
}

/**
 * Settings > Plugins > Add a plugin from a file… (the file comes from `MSM_E2E_PICK_FILES`):
 * returns the question before install, open. Nothing of the plugin has run yet.
 */
export async function askToAddFromFile(window: Page): Promise<Locator> {
  const section = await openPluginSettings(window);
  await section.getByTestId('plugins-add-file').click();
  const question = window.getByTestId('plugin-install-question');
  await expect(question).toBeVisible();
  return question;
}

/** Answers the question before install with **Add it**; the plugin is then loaded. */
export async function agree(window: Page, pluginId: string): Promise<void> {
  const question = window.getByTestId('plugin-install-question');
  await question.getByTestId('plugin-install-add').click();
  await expect(question).toBeHidden({ timeout: 20_000 });
  await expect(window.getByTestId(`plugin-${pluginId}-state`)).toHaveText('Loaded', {
    timeout: 20_000,
  });
}

/** Runs a command from the palette by its id, found by typing `query`. */
export async function runFromPalette(window: Page, id: string, query: string): Promise<void> {
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill(query);
  const item = palette.getByTestId(`command-${id}`);
  await expect(item).toBeVisible();
  await item.dispatchEvent('mousedown');
  await expect(palette).toBeHidden();
}

/** Whether the palette lists the command `id` for `query` (closes the palette again). */
export async function paletteHas(window: Page, id: string, query: string): Promise<boolean> {
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill(query);
  // Let the list settle on the query before reading it.
  await expect(palette.getByRole('listbox')).toBeVisible();
  const found = (await palette.getByTestId(`command-${id}`).count()) > 0;
  await window.keyboard.press('Escape');
  await expect(palette).toBeHidden();
  return found;
}

/**
 * Runs `script` in the window's page through main and returns its value, or `null` while the
 * page is down. Playwright's page stays "crashed" after the page stopped although the window
 * loads it again, so a page reloaded after a stop is read this way.
 */
export function inPage(launched: LaunchedApp, script: string): Promise<unknown> {
  return launched.app.evaluate(async ({ BrowserWindow }, code) => {
    const [main] = BrowserWindow.getAllWindows();
    if (main === undefined || main.webContents.isCrashed()) return null;
    try {
      return await main.webContents.executeJavaScript(code);
    } catch {
      return null;
    }
  }, script);
}
