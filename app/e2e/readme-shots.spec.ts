/**
 * The README's screenshots: real pictures of the built app, taken the way the e2e specs drive it.
 * Not part of the normal e2e run: `playwright.config.ts` ignores this file unless `README_SHOTS`
 * names the folder to write to.
 *
 * ```sh
 * pnpm --filter @msm/app build
 * cd app && README_SHOTS="$PWD/../docs/images" xvfb-run -a -s "-screen 0 1920x1200x24" \
 *   pnpm exec playwright test -c e2e/playwright.config.ts readme-shots
 * ```
 *
 * Each test launches the app on its own temporary folders, opens one view at a window of
 * 1440 by 900 pixels drawn at device scale 2, and saves one PNG named after the view. The runs
 * have no Minecraft folder, so every picture is MCSuperMods' own (placeholders and Blockloom
 * drawings); never add Mojang textures to these pictures. Optimise the PNGs afterwards (for
 * example `pngquant --quality 70-90`) before committing them.
 */

import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openCreator,
  toolbarMenu,
} from './fixtures';

const SHOTS = process.env.README_SHOTS ?? join(appDir, '..', 'docs', 'images');
/** WebGL under xvfb (Try it, the clips) and the window drawn at device scale 2. */
const ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--force-device-scale-factor=2',
] as const;
const WIDTH = 1440;
const HEIGHT = 900;

let base: string | undefined;
const launches: LaunchedApp[] = [];
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
    delete savedEnv[key];
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

function setEnv(key: string, value: string): void {
  if (!(key in savedEnv)) savedEnv[key] = process.env[key];
  process.env[key] = value;
}

/**
 * Launches the app at 1440 by 900; `project` (a folder under the repository) is copied in and
 * opened first. `newInstall` starts it as a brand-new install (Home with no mod).
 */
async function start(
  options: { project?: string; newInstall?: boolean } = {},
): Promise<{ launched: LaunchedApp; window: Page; projectDir: string }> {
  base = mkdtempSync(join(tmpdir(), 'msm-readme-shots-'));
  const projectDir = join(base, 'project');
  if (options.project !== undefined) {
    cpSync(join(appDir, '..', options.project), projectDir, { recursive: true });
  }
  if (options.newInstall === true) setEnv('MSM_E2E_NEW_INSTALL', '1');
  const launched = await launchApp({
    reuse: { projectDir, outDir: join(base, 'out'), msmHome: join(base, 'msm-home') },
    args: ARGS,
    moreOptions: 'closed',
  });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await launched.app.evaluate(
    ({ BrowserWindow }, size) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(size.width, size.height);
    },
    { width: WIDTH, height: HEIGHT },
  );
  await window.waitForTimeout(500);
  if (options.newInstall === true) {
    const welcome = window.getByTestId('welcome-dialog');
    await expect(welcome).toBeVisible();
    await welcome.getByRole('button', { name: 'Got it' }).click();
    await expect(welcome).toBeHidden();
  }
  if (options.project !== undefined) {
    await toolbarMenu(window, 'toolbar-open-project');
    await expect(window.locator('[data-testid^="element-row-"]').first()).toBeVisible({
      timeout: 30_000,
    });
  }
  return { launched, window, projectDir };
}

/** Moves the pointer out of the way, lets the view settle and saves `<name>.png`. */
async function shot(window: Page, name: string, settleMs = 1_500): Promise<void> {
  await window.mouse.move(WIDTH - 2, HEIGHT - 2);
  // No focus ring on the last button pressed.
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
  await window.waitForTimeout(settleMs);
  mkdirSync(SHOTS, { recursive: true });
  await window.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/** Closes the right-hand side panel and the New here? notes, for a wider, calmer picture. */
async function tidy(window: Page): Promise<void> {
  const close = window.getByTestId('dock-close');
  if (await close.isVisible()) await close.click();
  for (const id of ['new-here-dismiss', 'redstone-new-here-dismiss']) {
    const dismiss = window.getByTestId(id);
    if (await dismiss.first().isVisible()) await dismiss.first().click();
  }
  const gotIt = window.getByRole('button', { name: /^Got it$/ });
  for (let i = await gotIt.count(); i > 0; i -= 1) {
    if (await gotIt.first().isVisible()) await gotIt.first().click();
    else break;
  }
}

/** Opens Try it (F6) and closes its first-run card. */
async function openTryIt(window: Page): Promise<Locator> {
  if (!(await window.getByTestId('tryit-view').isVisible())) await window.keyboard.press('F6');
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('tryit-state')).toHaveAttribute('data-blocks', /\d+/, {
    timeout: 30_000,
  });
  const card = window.getByTestId('tryit-card');
  if (await card.isVisible()) await window.getByTestId('tryit-card-close').click();
  return view;
}

test.describe.configure({ timeout: 180_000 });

test('home', async () => {
  const { window } = await start({ newInstall: true });
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();
  await expect(home.getByTestId('home-gallery')).toBeVisible();
  await expect(home.locator('[data-testid^="gallery-picture-"]').first()).toBeVisible({
    timeout: 30_000,
  });
  await shot(window, 'home', 4_000);
});

test('mob-studio', async () => {
  const { window } = await start({ project: 'examples/popular/ember_drake' });
  await window.getByTestId('element-row-msm_examples:ember_drake').first().click();
  await tidy(window);
  await shot(window, 'mob-studio', 6_000);
});

test('creator', async () => {
  const { window, projectDir } = await start();
  await newProjectInFolder(window);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await openCreator(window);
  const creator = window.getByTestId('creator-dialog');
  await expect(creator).toBeVisible();
  await creator.getByTestId('creator-flow-gear-set').first().click();
  await creator.getByTestId('param-material_name').fill('Sapphire');
  await creator.getByTestId('param-colour').fill('#2f62d4');
  await creator.getByTestId('param-material_name').blur();
  await shot(window, 'creator', 5_000);
});

/** Home > a new mod > Make a world > Design my own world, on the Islands preset, its map drawn. */
async function islandsDesign(window: Page, modName: string): Promise<Locator> {
  const home = window.getByTestId('home');
  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await newMod.getByTestId('new-mod-name').fill(modName);
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  await home.getByTestId('home-tile-world').click();
  await window.getByTestId('make-chooser').getByTestId('make-choice-blank').click();
  const designer = window.getByTestId('world-designer');
  await expect(designer).toBeVisible({ timeout: 30_000 });
  await designer.getByTestId('designer-preset-islands').click();
  await expect(designer.getByTestId('designer-preset-islands')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const state = window.getByTestId('designer-map-state');
  await expect(state).toHaveAttribute('data-world', /.+/, { timeout: 30_000 });
  await expect(state).toHaveAttribute('data-drawing', 'no', { timeout: 30_000 });
  await expect(state).toHaveAttribute('data-phase', 'release', { timeout: 30_000 });
  return designer;
}

test('try-it', async () => {
  const { window } = await start({ newInstall: true });
  const home = window.getByTestId('home');
  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await newMod.getByTestId('new-mod-name').fill('Castle Doors');
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  await window.getByTestId('toolbar-help').click();
  await window.getByTestId('toolbar-help-redstone-showroom').click();
  const showroom = window.getByTestId('redstone-showroom');
  await expect(showroom).toBeVisible({ timeout: 30_000 });
  await showroom.getByTestId('redstone-see-redstone_piston_door_2x2').click();
  await expect(showroom.getByTestId('redstone-detail-view')).toBeVisible({ timeout: 30_000 });
  await showroom.getByTestId('redstone-detail-tryit').click();
  await openTryIt(window);
  await tidy(window);
  // A few steps back, so the whole contraption is in the picture.
  await window.getByTestId('tryit-canvas').focus();
  await window.keyboard.down('KeyS');
  await window.waitForTimeout(2_000);
  await window.keyboard.up('KeyS');
  await shot(window, 'try-it', 4_000);
});

test('world-designer', async () => {
  const { window } = await start({ newInstall: true });
  await islandsDesign(window, 'Coral Worlds');
  await tidy(window);
  const toggle = window.getByTestId('editor-toggle-preview');
  if (await window.getByTestId('editor-preview').isVisible()) await toggle.click();
  const state = window.getByTestId('designer-map-state');
  await expect(state).toHaveAttribute('data-drawing', 'no', { timeout: 30_000 });
  await window
    .getByTestId('designer-map-canvas')
    .evaluate((canvas) => canvas.scrollIntoView({ block: 'end' }));
  await shot(window, 'world-designer', 4_000);
});

test('game-studio', async () => {
  const { window } = await start({ project: 'examples/games/bed-wars' });
  await toolbarMenu(window, 'toolbar-game-hub');
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await tidy(window);
  await shot(window, 'game-studio', 5_000);
});

test('game-types', async () => {
  const { window } = await start({ newInstall: true });
  const home = window.getByTestId('home');
  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await newMod.getByTestId('new-mod-name').fill('Arena Nights');
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  await window.getByTestId('toolbar-home').click();
  const lead = home.getByTestId('gallery-card-lead-game-hub');
  await lead.scrollIntoViewIfNeeded();
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub.getByTestId('game-hub-catalogue')).toBeVisible({ timeout: 30_000 });
  await tidy(window);
  await shot(window, 'game-types', 4_000);
});

test('draw', async () => {
  const { window, projectDir } = await start();
  await newProjectInFolder(window);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await openCreator(window);
  const creator = window.getByTestId('creator-dialog');
  await creator.getByTestId('creator-flow-simple-block').first().click();
  await creator.getByTestId('param-block_name').fill('Mossy Tile');
  await creator.getByTestId('creator-create').click();
  await expect(creator).toBeHidden({ timeout: 30_000 });
  const row = window.locator('[data-testid^="element-row-"][data-testid$=":mossy_tile"]').first();
  await row.click();
  await tidy(window);
  await window.locator('[data-testid$="-block-mossy-tile-draw"]').first().click();
  const dialog = window.getByTestId('draw-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-testid^="draw-variation-"]')).toHaveCount(8);
  await dialog.getByTestId('draw-description').fill('mossy cobblestone with cyan crystals');
  await shot(window, 'draw', 4_000);
});

test('redstone-showroom', async () => {
  const { window } = await start({ newInstall: true });
  const home = window.getByTestId('home');
  const learn = home.getByTestId('home-learn');
  await learn.scrollIntoViewIfNeeded();
  await learn.getByTestId('home-learn-showroom-open').first().click();
  const showroom = window.getByTestId('redstone-showroom');
  await expect(showroom).toBeVisible({ timeout: 30_000 });
  await expect(showroom.locator('[data-testid^="redstone-picture-"]').first()).toBeVisible({
    timeout: 30_000,
  });
  await tidy(window);
  await shot(window, 'redstone-showroom', 5_000);
});
