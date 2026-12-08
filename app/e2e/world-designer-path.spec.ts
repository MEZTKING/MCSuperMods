/**
 * The World designer's path (ADR 0139 D7, D9, D10, D14, the close B930; B929, B937, B938). Try it runs
 * under SwiftShader WebGL.
 *
 * 1. Home: a new mod, then **Make a world** (`home-tile-world`) > **Design my own world**
 *    (`make-choice-blank`): two clicks to the World designer on a new design from Blank (the
 *    clicks and the time to the screen and to the map's first answer are logged). Blank names a
 *    few of Minecraft's own land files by id (the bedrock floor, the ore veins, the aquifer
 *    noises); these runs have no Minecraft folder, so its map draws them with MCSuperMods'
 *    stand-ins (`data-stand-ins`, B937). A drag of **How much land** on Blank redraws the map:
 *    coarse pictures while held (`data-coarse-drags`, their median within ADR 0139 D14's 250 ms),
 *    a new world and a different picture after release, and the design's file on disk holds the
 *    new value. **Walk in it** on Blank itself opens Try it on **My world generation** with the
 *    design chosen by its name, and the land is made with the same stand-ins and says so (the
 *    note, `data-stand-ins`, B938). **See the files** lists the files; one
 *    opens read only under **Made by the world design**, and typing in it is refused. **Make them
 *    my own files** says it is one way, then the design becomes a World Type and its files;
 *    **Undo** brings the design back, byte for byte on disk.
 * 2. The palette's **Open the World designer** (`command-openWorldDesigner`) starts a second
 *    design (`my_world_2`) in the same mod.
 * 3. A world an older **Make a world** flow made (Coral Isles' loose files from before B924):
 *    its World Type shows the banner (`flow-world`, Islands, found by the fast path);
 *    **Open in the World designer** (`flow-world-open`) makes it one design, opened in the
 *    designer, and **Undo** brings the old files back.
 *
 * Test ids from B926 (`world-designer`, `designer-*`, `designer-map-state`), B925
 * (`designer-hand-off`, `hand-off-*`, `design-file-*`, `made-by-design`, `flow-world*`) and B927
 * (`home-tile-world`, `make-choice-blank`, `command-openWorldDesigner`).
 */

import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, saveMod, toolbarMenu } from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
/** ADR 0139 D14: the coarse map while a control is held, at the median. */
const COARSE_BUDGET_MS = 250;
/** The mod Home makes, and the namespace its name gives. */
const MOD_NAME = 'Designer World';
const NAMESPACE = 'designer_world';
const DESIGN_ID = `${NAMESPACE}:my_world`;
const SECOND_DESIGN_ID = `${NAMESPACE}:my_world_2`;
/** The older flow's world: Coral Isles as the Islands flow wrote it before B924. */
const OLD_NAMESPACE = 'msm_examples';
const OLD_PRESET_ID = `${OLD_NAMESPACE}:coral_isles`;
const OLD_SETTINGS_ID = `${OLD_NAMESPACE}:coral_isles/terrain`;

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** A fingerprint of a 2D canvas's pixels, read on a 48 by 48 grid. */
async function canvasPrint(canvas: Locator): Promise<{ colours: number; print: string }> {
  // The e2e project has no DOM typings: the few canvas members used are typed here.
  interface Picture {
    readonly width: number;
    readonly height: number;
    getContext(type: '2d'): {
      getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray };
    } | null;
  }
  return canvas.evaluate((element) => {
    const picture = element as unknown as Picture;
    const context = picture.getContext('2d');
    if (context === null || picture.width === 0) return { colours: 0, print: '' };
    const { data } = context.getImageData(0, 0, picture.width, picture.height);
    const colours = new Set<number>();
    let hash = 0;
    for (let i = 0; i < 48; i += 1) {
      for (let j = 0; j < 48; j += 1) {
        const x = Math.floor(((i + 0.5) * picture.width) / 48);
        const y = Math.floor(((j + 0.5) * picture.height) / 48);
        const at = (y * picture.width + x) * 4;
        const colour =
          (data[at] ?? 0) * 0x10000 + (data[at + 1] ?? 0) * 0x100 + (data[at + 2] ?? 0);
        colours.add(colour);
        hash = (Math.imul(hash, 31) + colour) | 0;
      }
    }
    return { colours: colours.size, print: String(hash) };
  });
}

/** Waits until the designer's map has made its world and is not drawing, and returns its readout. */
async function designerSettled(window: Page): Promise<Locator> {
  const state = window.getByTestId('designer-map-state');
  await expect(state).toHaveAttribute('data-world', /.+/, { timeout: 30_000 });
  await expect(state).toHaveAttribute('data-drawing', 'no', { timeout: 30_000 });
  return state;
}

/** Waits until the designer's map says a world is drawn in full, and returns its readout. */
async function designerDrawn(window: Page): Promise<Locator> {
  const state = await designerSettled(window);
  await expect(state).toHaveAttribute('data-banner', 'no');
  await expect(state).toHaveAttribute('data-phase', 'release');
  await expect(window.getByTestId('designer-map-error')).toHaveCount(0);
  return state;
}

/** The saved element file of `id` (`<ns>:<path>`) in `folder` of the project, or undefined. */
function savedElement(projectDir: string, folder: string, id: string): string | undefined {
  const [ns, path] = id.split(':') as [string, string];
  const file = join(projectDir, 'content', ns, folder, `${path}.json`);
  return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

/** Every file under `dir`, by its path relative to `dir`, with its text. */
function filesOf(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (at: string, rel: string): void => {
    for (const name of readdirSync(at)) {
      const full = join(at, name);
      const path = rel === '' ? name : `${rel}/${name}`;
      if (statSync(full).isDirectory()) walk(full, path);
      else out.set(path, readFileSync(full, 'utf8'));
    }
  };
  walk(dir, '');
  return out;
}

/** Drags a range input from its middle by `dx` pixels in steps, slowly enough for several frames. */
async function dragSlider(window: Page, slider: Locator, dx: number): Promise<void> {
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  if (box === null) throw new Error('The slider has no box.');
  const y = box.y + box.height / 2;
  const x = box.x + box.width / 2;
  await window.mouse.move(x, y);
  await window.mouse.down();
  const steps = 12;
  for (let step = 1; step <= steps; step += 1) {
    await window.mouse.move(x + (dx * step) / steps, y);
    await window.waitForTimeout(80);
  }
  await window.mouse.up();
}

test('Home > Make a world > Design my own world: drag, Walk in it, See the files, Make them my own files and Undo, the palette', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-world-designer-'));
  const launched = await launchApp({
    reuse: {
      projectDir: join(base, 'picked'),
      outDir: join(base, 'out'),
      msmHome: join(base, 'msm-home'),
    },
    args: WEBGL_ARGS,
  });
  launches.push(launched);
  const { window, msmHome } = launched;
  await window.waitForLoadState('domcontentloaded');
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  // A new mod from Home. ---------------------------------------------------------------------
  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await expect(newMod).toBeVisible();
  await newMod.getByTestId('new-mod-name').fill(MOD_NAME);
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  const projectDir = join(msmHome, 'Documents', 'MCSuperMods', MOD_NAME);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);

  // Two clicks: Make a world, then Design my own world. ------------------------------------
  const started = Date.now();
  let clicks = 0;
  await home.getByTestId('home-tile-world').click();
  clicks += 1;
  const chooser = window.getByTestId('make-chooser');
  await expect(chooser).toBeVisible();
  // Design my own world is the chooser's first choice (ADR 0139 D10).
  await expect(chooser.locator('[data-testid^="make-choice-"]').first()).toHaveAttribute(
    'data-testid',
    'make-choice-blank',
  );
  await expect(chooser.getByTestId('make-choice-blank')).toContainText('Design my own world');
  await chooser.getByTestId('make-choice-blank').click();
  clicks += 1;
  const designer = window.getByTestId('world-designer');
  await expect(designer).toBeVisible({ timeout: 30_000 });
  const openedMs = Date.now() - started;
  let state = await designerSettled(window);
  const settledMs = Date.now() - started;
  console.log(
    `[world-designer-path] Home to the designer: ${clicks} clicks, designer shown ${openedMs} ms, map settled ${settledMs} ms after the first click (set-up banner: ${await state.getAttribute('data-banner')})`,
  );
  expect(clicks).toBe(2);
  await expect(window.getByTestId('thing-name-text')).toHaveText('My World');
  // One map, the designer's own; one Name, the shared section's (ADR 0143 D21).
  await expect(window.getByTestId('designer-map')).toHaveCount(1);
  await expect(window.getByTestId('editor-preview')).toHaveCount(0);
  await expect(window.getByTestId('dock-tab-preview')).toHaveCount(0);
  await expect(window.getByTestId('designer-name')).toHaveCount(0);
  await expect(designer.getByTestId('designer-preset-blank')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(designer.getByTestId('designer-land-msm')).toHaveAttribute('aria-checked', 'true');
  await saveMod(window);
  expect(savedElement(projectDir, 'world_design', DESIGN_ID)).toBeDefined();

  // Blank names a few of Minecraft's own land files by id, which these runs have not got (no
  // Minecraft folder): its map draws with MCSuperMods' stand-ins and says so (B937).
  state = await designerDrawn(window);
  await expect(state).toHaveAttribute('data-stand-ins', 'yes');
  const canvas = designer.getByTestId('designer-map-canvas');
  await expect.poll(async () => (await canvasPrint(canvas)).colours).toBeGreaterThan(1);

  // Drag How much land: coarse pictures while held, a new world on release. ------------------
  const before = await state.getAttribute('data-world');
  const beforePrint = (await canvasPrint(canvas)).print;
  const value = designer.getByTestId('designer-how_much_land-value');
  const beforeValue = await value.textContent();
  await dragSlider(window, designer.getByTestId('designer-how_much_land'), 120);
  await expect(value).not.toHaveText(beforeValue ?? '');
  await expect(state).not.toHaveAttribute('data-world', before ?? '', { timeout: 30_000 });
  state = await designerDrawn(window);
  await expect
    .poll(async () => Number(await state.getAttribute('data-coarse-drags')))
    .toBeGreaterThan(0);
  const median = Number(await state.getAttribute('data-coarse-drag-median'));
  console.log(
    `[world-designer-path] How much land dragged to ${await value.textContent()}: ${await state.getAttribute('data-coarse-drags')} coarse pictures while held, median ${median} ms`,
  );
  expect(median).toBeGreaterThan(0);
  expect(median).toBeLessThanOrEqual(COARSE_BUDGET_MS);
  await expect.poll(async () => (await canvasPrint(canvas)).print).not.toBe(beforePrint);
  await saveMod(window);
  const dragged = JSON.parse(savedElement(projectDir, 'world_design', DESIGN_ID) ?? '{}') as {
    data?: { land_and_sea?: { continents?: { how_much_land?: number } } };
  };
  expect(dragged.data?.land_and_sea?.continents?.how_much_land).toBeGreaterThan(0);

  // Walk in it on Blank itself: Try it on My world generation, the design chosen by its name.
  // Try it's ground reads the project's files through `terrain/files.ts`, which hands on the same
  // stand-ins without the Minecraft folder (B938), so the land is made and says it is approximate.
  await designer.getByTestId('designer-walk-in').click();
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible();
  const grounds = window.getByTestId('tryit-grounds');
  await expect(grounds).toBeVisible({ timeout: 30_000 });
  await expect(grounds.getByTestId('tryit-ground-generated')).toHaveAttribute(
    'aria-checked',
    'true',
  );
  const chosen = grounds.getByTestId('tryit-generated-source').and(grounds.locator(':checked'));
  await expect(chosen).toHaveCount(1);
  await expect(grounds.getByTestId('tryit-generated-source').first()).toBeVisible();
  await grounds.getByTestId('tryit-ground-apply').click();
  await expect(grounds).toBeHidden({ timeout: 30_000 });
  const card = window.getByTestId('tryit-card');
  if (await card.isVisible()) await window.getByTestId('tryit-card-close').click();
  await expect(window.getByTestId('tryit-state')).toHaveAttribute('data-ground', 'generated');
  const ground = window.getByTestId('tryit-generated-state');
  await expect(ground).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
  await expect(ground).toHaveAttribute('data-stand-ins', 'yes');
  await expect(window.getByTestId('tryit-generated-notes')).toContainText(
    'Approximate without your Minecraft folder',
  );

  // Back to the designer. -------------------------------------------------------------------
  await window.getByTestId(`element-row-${DESIGN_ID}`).click();
  await expect(view).toBeHidden();
  await expect(designer).toBeVisible();
  await designerDrawn(window);

  // See the files: read only under the banner. ----------------------------------------------
  const handOff = designer.getByTestId('designer-hand-off');
  await handOff.getByTestId('hand-off-see-files').click();
  const files = handOff.getByTestId('hand-off-files');
  await expect(files).toBeVisible({ timeout: 30_000 });
  const preset = files.locator(
    `[data-testid="hand-off-file"][data-file="data/${NAMESPACE}/worldgen/world_preset/my_world.json"]`,
  );
  await expect(preset).toHaveCount(1);
  expect(await files.getByTestId('hand-off-file').count()).toBeGreaterThan(3);
  await preset.click();
  const fileView = handOff.getByTestId('design-file-view');
  await expect(fileView).toBeVisible();
  await expect(fileView.getByTestId('made-by-design')).toContainText(
    'Made by the world design My World',
  );
  const text = fileView.getByTestId('design-file-text');
  await expect(text).toHaveValue(/minecraft:noise/);
  const shownText = await text.inputValue();
  await text.click();
  await window.keyboard.press('x');
  await expect(fileView.getByTestId('design-file-refused')).toBeVisible();
  await expect(text).toHaveValue(shownText);
  await handOff.getByTestId('hand-off-back').click();
  await expect(fileView).toBeHidden();
  await handOff.getByTestId('hand-off-see-files').click();
  await expect(files).toBeHidden();

  // Make them my own files: one way, said first; then Undo brings the design back. -----------
  await saveMod(window);
  const designBefore = savedElement(projectDir, 'world_design', DESIGN_ID);
  await handOff.getByTestId('hand-off-make-own').click();
  const confirm = handOff.getByTestId('hand-off-confirm');
  await expect(confirm.getByTestId('hand-off-one-way')).toContainText('This is one way.');
  await confirm.getByTestId('hand-off-confirm-yes').click();
  await expect(designer).toBeHidden({ timeout: 30_000 });
  await expect(window.getByTestId(`element-row-${DESIGN_ID}`)).toBeVisible();
  await saveMod(window);
  expect(savedElement(projectDir, 'world_design', DESIGN_ID)).toBeUndefined();
  expect(savedElement(projectDir, 'worldgen/world_preset', DESIGN_ID)).toBeDefined();

  await window.getByTestId('toolbar-undo').click();
  await window.getByTestId(`element-row-${DESIGN_ID}`).click();
  await expect(designer).toBeVisible({ timeout: 30_000 });
  await saveMod(window);
  expect(savedElement(projectDir, 'world_design', DESIGN_ID)).toBe(designBefore);
  expect(savedElement(projectDir, 'worldgen/world_preset', DESIGN_ID)).toBeUndefined();

  // The palette's Open the World designer starts a second design. ---------------------------
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill('world designer');
  await palette.getByTestId('command-openWorldDesigner').click();
  await expect(palette).toBeHidden();
  await expect(designer).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('thing-name-text')).toHaveText('My World 2');
  await designerSettled(window);
  await saveMod(window);
  expect(savedElement(projectDir, 'world_design', SECOND_DESIGN_ID)).toBeDefined();
});

test('a world an older Make a world flow made: Open in the World designer, then Undo', async () => {
  test.setTimeout(120_000);
  base = mkdtempSync(join(tmpdir(), 'msm-world-designer-old-'));
  const projectDir = join(base, 'coral_isles');
  cpSync(
    join(appDir, 'test', 'fixtures', 'world-flows-design', 'before', 'coral_isles'),
    projectDir,
    { recursive: true },
  );
  const launched = await launchApp({
    reuse: { projectDir, outDir: join(base, 'out'), msmHome: join(base, 'msm-home') },
  });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  const presetRow = window.getByTestId(`element-row-${OLD_PRESET_ID}`);
  await expect(presetRow).toBeVisible();
  const contentBefore = filesOf(join(projectDir, 'content'));

  // The World Type carries the banner: Islands, found by the fast path. ----------------------
  await presetRow.click();
  const banner = window.getByTestId('flow-world');
  await expect(banner).toBeVisible({ timeout: 30_000 });
  await expect(banner).toHaveAttribute('data-flow', 'world-islands');
  await expect(banner).toHaveAttribute('data-world', OLD_PRESET_ID);
  await expect(banner).toHaveAttribute('data-via', 'parse');
  await expect(banner).toContainText('Coral Isles was made by Make a world > Islands.');
  // Its land settings carry it too.
  await window.getByTestId(`element-row-${OLD_SETTINGS_ID}`).click();
  await expect(banner).toBeVisible({ timeout: 30_000 });

  // Open in the World designer: one design in the world's place, opened. --------------------
  await banner.getByTestId('flow-world-open').click();
  await expect(window.getByTestId('flow-world-problem')).toHaveCount(0);
  const designer = window.getByTestId('world-designer');
  await expect(designer).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('thing-name-text')).toHaveText('Coral Isles');
  await expect(designer.getByTestId('designer-land-msm')).toHaveAttribute('aria-checked', 'true');
  await designerDrawn(window);
  await expect(window.getByTestId(`element-row-${OLD_SETTINGS_ID}`)).toHaveCount(0);
  await saveMod(window);
  expect(savedElement(projectDir, 'world_design', OLD_PRESET_ID)).toBeDefined();
  expect(savedElement(projectDir, 'worldgen/noise_settings', OLD_SETTINGS_ID)).toBeUndefined();

  // Undo brings the old files back, byte for byte. -----------------------------------------
  await window.getByTestId('toolbar-undo').click();
  await expect(window.getByTestId(`element-row-${OLD_SETTINGS_ID}`)).toBeVisible();
  await saveMod(window);
  const contentAfter = filesOf(join(projectDir, 'content'));
  expect([...contentAfter.keys()].sort()).toEqual([...contentBefore.keys()].sort());
  for (const [path, text] of contentBefore) expect(contentAfter.get(path), path).toBe(text);
});
