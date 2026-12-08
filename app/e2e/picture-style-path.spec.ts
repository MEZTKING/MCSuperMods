/**
 * The picture style path (ADR 0140 D2 to D6; plan brief B948), on a block only (ADR 0141). In a
 * blank project with a fresh `MSM_HOME`:
 *
 * 1. A Simple block's picture row: **Draw it for me** shows eight variations. **I like this** on
 *    three of them, then **More like these** draws a page around them ("Near what you liked").
 * 2. **Match my picture** with a two-colour picture the test draws itself (`MSM_E2E_PICK_FILES`):
 *    two swatches, **Keep these colours in my style**, and the picture used is drawn in those two
 *    colours only.
 * 3. Settings > Pictures > **My style**: on, learned from three picks; **Save my style as a
 *    file…** writes the style file byte for byte; **Forget my style** empties it.
 * 4. A restart (the same `MSM_HOME`): still forgotten; **Use a style file…** takes the saved file
 *    back, and the app's own style file is that file, byte for byte.
 *
 * Nothing here needs a key, the network or a Minecraft picture.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openCreator,
  outputDir,
  toast,
  toolbarMenu,
} from './fixtures';
import { readPng, rgbaPng } from './png';

/** The project folder name; a blank project's namespace is derived from it. */
const NAMESPACE = 'tasteful';
const id = (path: string) => `${NAMESPACE}:${path}`;
/** The two colours of "the user's own picture": a dark red and a pale yellow. */
const DARK = '#6a1b1b';
const LIGHT = '#f0d060';
/** The style file's name as Save my style as a file… suggests it. */
const STYLE_FILE = 'my-style.msmstyle.json';

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

function rgbOf(hex: string): [number, number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255, 255];
}

/** The distinct colours of a PNG's opaque pixels, as `#rrggbb`. */
function coloursOf(bytes: Buffer): Set<string> {
  const png = readPng(bytes);
  const colours = new Set<string>();
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const [r, g, b, a] = png.pixel(x, y);
      if (a === 0) continue;
      colours.add(`#${[r, g, b].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('')}`);
    }
  }
  return colours;
}

/** Creates the open Creator flow `title` with what its fields hold. */
async function create(window: Page, dialog: Locator, title: string): Promise<void> {
  const button = dialog.getByTestId('creator-create');
  await expect(button).toBeEnabled({ timeout: 30_000 });
  await button.click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect(
    toast(window).filter({
      hasText: new RegExp(`^Create ${title}: \\d+ element\\(s\\) and file\\(s\\) changed`),
    }),
  ).toBeVisible();
}

/** Opens Settings from the toolbar and returns its My style section. */
async function openMyStyle(window: Page): Promise<{ settings: Locator; section: Locator }> {
  await toolbarMenu(window, 'toolbar-settings');
  const settings = window.getByTestId('settings-dialog');
  await expect(settings).toBeVisible();
  // Settings is a list of pages (ADR 0143 D18).
  await settings.getByTestId('settings-page-pictures').click();
  const section = settings.getByTestId('settings-my-style');
  await section.scrollIntoViewIfNeeded();
  await expect(section).toBeVisible();
  await expect(section.getByTestId('settings-my-style-count')).not.toHaveText('Loading…');
  return { settings, section };
}

test('picture style: like, More like these, Match my picture, My style saved, forgotten and used again', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-picture-style-'));
  const folders = {
    projectDir: join(base, NAMESPACE),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  // The user's own picture: two colours in a checker, drawn here (no binary fixture).
  const mine = join(base, 'my-picture.png');
  writeFileSync(
    mine,
    rgbaPng(16, 16, (x, y) => (((x >> 2) + (y >> 2)) % 2 === 0 ? rgbOf(DARK) : rgbOf(LIGHT))),
  );
  const styleFile = join(folders.msmHome, 'art', 'my-style.json');

  const first = await launchApp({ reuse: folders, pickFiles: [mine] });
  launches.push(first);
  let window = first.window;
  await window.waitForLoadState('domcontentloaded');
  await newProjectInFolder(window);
  await expect.poll(() => existsSync(join(folders.projectDir, 'msm.project.json'))).toBe(true);

  // A Simple block, then Draw it for me on its picture row. ---------------------------------------
  await openCreator(window);
  const creator = window.getByTestId('creator-dialog');
  await expect(creator).toBeVisible();
  await creator.getByTestId('creator-flow-simple-block').first().click();
  await creator.getByTestId('param-block_name').fill('Taste Tile');
  await create(window, creator, 'Simple block');
  const tileFile = join(
    folders.projectDir,
    'assets',
    NAMESPACE,
    'textures',
    'block',
    'taste_tile.png',
  );
  await expect.poll(() => existsSync(tileFile)).toBe(true);

  await window.getByTestId(`element-row-${id('taste_tile')}`).click();
  await window.getByTestId(`block-model-ai-${NAMESPACE}-block-taste-tile-draw`).click();
  const dialog = window.getByTestId('draw-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-testid^="draw-variation-"]')).toHaveCount(8);

  // I like this on three variations; More like these needs at least one. -------------------------
  await expect(dialog.getByTestId('draw-more-like-these')).toBeDisabled();
  for (const index of [0, 1, 2]) {
    const like = dialog.getByTestId(`draw-like-${index}`);
    await like.click();
    await expect(like).toHaveAttribute('aria-pressed', 'true');
  }
  // Three picks reach the style file (main keeps it, ADR 0140 D4).
  await expect
    .poll(() => {
      if (!existsSync(styleFile)) return 0;
      const style = JSON.parse(readFileSync(styleFile, 'utf8')) as {
        picks?: Record<string, unknown[]>;
      };
      return Object.values(style.picks ?? {}).reduce((sum, list) => sum + list.length, 0);
    })
    .toBe(3);
  await dialog.getByTestId('draw-more-like-these').click();
  await expect(dialog.getByTestId('draw-style-note')).toHaveText(
    'These are drawn around the pictures you liked here.',
  );
  await expect(dialog.locator('[data-testid^="draw-variation-"]')).toHaveCount(8);
  await expect(
    dialog.locator('[data-testid^="draw-role-"]', { hasText: 'Near what you liked' }).first(),
  ).toBeVisible();

  // Match my picture: the two colours, kept in my style, and a two-colour drawing. ---------------
  await dialog.getByTestId('draw-match-choose').click();
  await expect(dialog.locator('[data-testid^="draw-match-swatch-"]')).toHaveCount(2);
  await expect(dialog.getByTestId('draw-match-swatch-0')).toHaveAttribute('aria-label', DARK);
  await expect(dialog.getByTestId('draw-match-swatch-1')).toHaveAttribute('aria-label', LIGHT);
  await dialog.getByTestId('draw-match-keep').click();
  await expect(dialog.getByTestId('draw-match-kept')).toHaveText('Kept in your style.');
  await dialog.getByTestId('draw-variation-0').click();
  await expect(dialog.getByTestId('draw-variation-0')).toHaveAttribute('aria-selected', 'true');
  await dialog.getByTestId('draw-use').click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => [...coloursOf(readFileSync(tileFile))].sort()).toEqual([DARK, LIGHT]);
  await window.screenshot({ path: join(outputDir, 'picture-style-path.png') });

  // Settings > Pictures > My style: on, three picks; save it as a file; forget it. ---------------
  let { settings, section } = await openMyStyle(window);
  await expect(section.getByTestId('settings-my-style-on')).toBeChecked();
  await expect(section.getByTestId('settings-my-style-count')).toHaveText('Learned from 3 picks.');
  await section.getByTestId('settings-my-style-save').click();
  const saved = join(folders.outDir, STYLE_FILE);
  await expect(section.getByTestId('settings-my-style-status')).toHaveText(`Saved as ${saved}.`);
  expect(readFileSync(saved).equals(readFileSync(styleFile))).toBe(true);
  const savedText = readFileSync(saved, 'utf8');
  expect(savedText).toContain(DARK);

  await section.getByTestId('settings-my-style-forget').click();
  await section.getByTestId('settings-my-style-forget-yes').click();
  await expect(section.getByTestId('settings-my-style-status')).toHaveText(
    'Your style is forgotten.',
  );
  await expect(section.getByTestId('settings-my-style-count')).toHaveText(/^No picks yet\./);
  await window.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await window.getByTestId('toolbar-save').click();
  await expect(window.locator('footer').getByText('Saved', { exact: true })).toBeVisible();
  await first.close();
  launches.splice(0);

  // A restart with the same MSM_HOME: still forgotten; Use a style file… takes it back. ----------
  const second = await launchApp({ reuse: folders, pickFiles: [saved] });
  launches.push(second);
  window = second.window;
  await window.waitForLoadState('domcontentloaded');
  ({ settings, section } = await openMyStyle(window));
  await expect(section.getByTestId('settings-my-style-count')).toHaveText(/^No picks yet\./);
  await section.getByTestId('settings-my-style-use-file').click();
  await expect(section.getByTestId('settings-my-style-status')).toHaveText(
    'Now using that style, learned from 3 picks.',
  );
  await expect(section.getByTestId('settings-my-style-count')).toHaveText('Learned from 3 picks.');
  await expect.poll(() => existsSync(styleFile) && readFileSync(styleFile, 'utf8')).toBe(savedText);
  await window.screenshot({ path: join(outputDir, 'picture-style-path-settings.png') });
  await window.keyboard.press('Escape');
  await expect(settings).toBeHidden();
});
