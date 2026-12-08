/**
 * The World designer's path, part 2 (ADR 0139 Part 2, D18, D20, D21, D22, D25; brief B1043).
 * Try it runs under SwiftShader WebGL. These runs have no Minecraft folder.
 *
 * 1. Blank, then **The Nether** above the map (`designer-dimension-nether`): the Nether group in
 *    the control column, **MCSuperMods Nether** (`designer-nether_kind-2`), which names no
 *    Minecraft data id and so draws without the folder (D18 as amended); a drag of **How open**
 *    redraws the map, coarse pictures while held within D14's 250 ms at the median and a new world
 *    after release; a drag of the first Nether biome's share draws a different Biomes picture;
 *    the design's file holds the Nether. **Walk in it** opens Try it on
 *    **My world generation** with the design's own Nether chosen (its host key ends
 *    `:minecraft:the_nether`) and makes its land, with no stand-in note (B1048). Back in the
 *    designer, **The End** shows its own group with Minecraft's End chosen.
 * 2. Four Climes given one land kind of its own everywhere with its carvers on, and the three
 *    carver files it names brought by the project (a cave carver that always carves; no
 *    Minecraft folder here): the **Side cut** draws carved caves (`data-carved`, the about-right
 *    line), **Carved caves** off redraws the cut without them and on again draws them back
 *    (D20 as amended). The designer's map lays the project's own carver files under the
 *    design's (B1048), so its cut carves too and its line says so; the pictures are read on the
 *    preview panel's cut, and the switch is one setting shared by both cuts.
 * 3. A hand-made world type: Coral Isles' files from before B924 with `noise/land`'s
 *    `base_octave` moved from -7 to -6 by hand, so the recogniser no longer matches it. Its banner
 *    offers **Open in the World designer (nearest)** (`flow-world-nearest-open`); the card finds
 *    the nearest preset (Islands), draws the old world and the design side by side (two
 *    `terrain-compare-view`s, Biomes and Height), and **Open as a design** makes one design and
 *    opens it; **Undo** brings the old files back, byte for byte (D22).
 * 4. Home's Showcase card 14 (through Featured's Show all), **Design your own world** (D21): hovered, it draws the land of Four
 *    Climes; **Make this** asks for "Climes Mod", then the Creator's World designer flow, whose
 *    **Create** opens the World designer on the new design.
 *
 * Test ids from B1035 (`designer-dimension-*`, `designer-nether_kind-*`, the Nether sliders,
 * `data-dimension`), B1037 (`terrain-side-cut`, `terrain-carved-caves`, `terrain-carved-note`),
 * B1038 (`flow-world-nearest`, `nearest-world-card` and its parts) and B1040 (`world-designer`'s
 * showcase card).
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, saveMod, toolbarMenu } from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
/** ADR 0139 D14 and D27: the coarse map while a control is held, at the median, on every dimension. */
const COARSE_BUDGET_MS = 250;
const MOD_NAME = 'Nether World';
const NAMESPACE = 'nether_world';
const DESIGN_ID = `${NAMESPACE}:my_world`;
/** The hand-made world: Coral Isles as the Islands flow wrote it before B924, then edited. */
const OLD_NAMESPACE = 'msm_examples';
const OLD_PRESET_ID = `${OLD_NAMESPACE}:coral_isles`;
const OLD_SETTINGS_ID = `${OLD_NAMESPACE}:coral_isles/terrain`;
const LAND_NOISE = join(
  'content',
  OLD_NAMESPACE,
  'worldgen',
  'noise',
  'coral_isles',
  'noise',
  'land.json',
);

/** Four Climes (the example of Showcase card 14), given a land kind of its own that carves. */
const CLIMES_NAMESPACE = 'msm_examples';
const CLIMES_ID = `${CLIMES_NAMESPACE}:four_climes`;
/** A cave carver that always carves, low under the land (as `carved-caves-engine.test.ts`). */
const CAVE = {
  count: { max_inclusive: 5, min_inclusive: 3, type: 'minecraft:uniform' },
  floor_level: -0.7,
  horizontal_radius_multiplier: 1,
  probability: 1,
  room_vertical_radius_multiplier: 1,
  thickness: { max: 3, min: 0, plateau: 1, type: 'minecraft:trapezoid' },
  type: 'minecraft:cave',
  vertical_radius_multiplier: 1,
  y: {
    max_inclusive: { absolute: 40 },
    min_inclusive: { absolute: -40 },
    type: 'minecraft:uniform',
  },
};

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

/** Waits until the Side cut has drawn and is not drawing. */
async function cutDrawn(cut: Locator): Promise<void> {
  await expect(cut.getByTestId('terrain-cut')).toBeVisible({ timeout: 30_000 });
  await expect(cut.getByTestId('terrain-cut-drawing')).toHaveCount(0, { timeout: 30_000 });
}

test('Blank: the Nether on the map, an MCSuperMods Nether dragged, Walk in it there', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-world-designer-2-'));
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

  // A new mod, then Make a world > Design my own world (Blank). -------------------------------
  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await expect(newMod).toBeVisible();
  await newMod.getByTestId('new-mod-name').fill(MOD_NAME);
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  const projectDir = join(msmHome, 'Documents', 'MCSuperMods', MOD_NAME);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await home.getByTestId('home-tile-world').click();
  await window.getByTestId('make-chooser').getByTestId('make-choice-blank').click();
  const designer = window.getByTestId('world-designer');
  await expect(designer).toBeVisible({ timeout: 30_000 });
  let state = await designerDrawn(window);
  await expect(state).toHaveAttribute('data-dimension', 'overworld');

  // The Nether above the map: its group in the control column, Minecraft's Nether at first. ----
  const dimensions = designer.getByTestId('designer-dimensions');
  await expect(dimensions.getByTestId('designer-dimension-overworld')).toHaveText('Overworld');
  await expect(dimensions.getByTestId('designer-dimension-nether')).toHaveText('The Nether');
  await expect(dimensions.getByTestId('designer-dimension-end')).toHaveText('The End');
  await dimensions.getByTestId('designer-dimension-nether').click();
  await expect(dimensions.getByTestId('designer-dimension-nether')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(state).toHaveAttribute('data-dimension', 'nether');
  await expect(designer.getByTestId('designer-group-nether')).toBeVisible();
  await expect(designer.getByTestId('designer-group-land_and_sea')).toHaveCount(0);
  const kind = designer.getByTestId('designer-control-nether_kind');
  await expect(kind.getByTestId('designer-nether_kind-0')).toHaveAttribute('aria-checked', 'true');
  // Minecraft's Nether cannot be walked in: Try it lists only a design's own Nether.
  await expect(designer.getByTestId('designer-walk-in')).toBeDisabled();

  // MCSuperMods Nether: drawn without the Minecraft folder (it names no Minecraft data id). ----
  await kind.getByTestId('designer-nether_kind-2').click();
  await expect(kind.getByTestId('designer-nether_kind-2')).toHaveAttribute('aria-checked', 'true');
  await expect(designer.getByTestId('designer-nether_open')).toBeVisible();
  await expect(designer.getByTestId('designer-nether_lava_sea')).toBeVisible();
  await expect(designer.getByTestId('designer-nether_roof')).toBeVisible();
  await expect(designer.getByTestId('designer-nether_rock')).toBeVisible();
  state = await designerDrawn(window);
  await expect(state).toHaveAttribute('data-dimension', 'nether');
  await expect(state).toHaveAttribute('data-stand-ins', 'no');
  const canvas = designer.getByTestId('designer-map-canvas');
  await expect.poll(async () => (await canvasPrint(canvas)).colours).toBeGreaterThan(1);
  await saveMod(window);
  const chosen = JSON.parse(savedElement(projectDir, 'world_design', DESIGN_ID) ?? '{}') as {
    data?: { nether?: { kind?: string } };
  };
  expect(chosen.data?.nether?.kind).toBe('msm');

  // Drag How open: coarse pictures while held, a new world on release (its caverns are seen
  // on the Side cut, not on the Biomes map from above). ---------------------------------------
  let drawsBefore = Number(await state.getAttribute('data-coarse-drags'));
  let worldBefore = await state.getAttribute('data-world');
  const value = designer.getByTestId('designer-nether_open-value');
  const valueBefore = await value.textContent();
  await dragSlider(window, designer.getByTestId('designer-nether_open'), 120);
  await expect(value).not.toHaveText(valueBefore ?? '');
  await expect(state).not.toHaveAttribute('data-world', worldBefore ?? '', { timeout: 30_000 });
  state = await designerDrawn(window);
  await expect(state).toHaveAttribute('data-dimension', 'nether');
  await expect
    .poll(async () => Number(await state.getAttribute('data-coarse-drags')))
    .toBeGreaterThan(drawsBefore);
  let median = Number(await state.getAttribute('data-coarse-drag-median'));
  console.log(
    `[world-designer-2-path] How open dragged to ${await value.textContent()} on the MCSuperMods Nether: ${await state.getAttribute('data-coarse-drags')} coarse pictures while held, median ${median} ms`,
  );
  expect(median).toBeGreaterThan(0);
  expect(median).toBeLessThanOrEqual(COARSE_BUDGET_MS);

  // Drag the first Nether biome's share: the Biomes map draws it again. -----------------------
  const mix = designer.getByTestId('designer-control-nether_biomes');
  await expect(mix.getByTestId('designer-nether_biomes-layout')).toHaveValue('mix');
  drawsBefore = Number(await state.getAttribute('data-coarse-drags'));
  worldBefore = await state.getAttribute('data-world');
  const printBefore = (await canvasPrint(canvas)).print;
  await dragSlider(window, mix.getByTestId('designer-nether_biomes-0-share'), 160);
  await expect(state).not.toHaveAttribute('data-world', worldBefore ?? '', { timeout: 30_000 });
  state = await designerDrawn(window);
  await expect
    .poll(async () => Number(await state.getAttribute('data-coarse-drags')))
    .toBeGreaterThan(drawsBefore);
  median = Number(await state.getAttribute('data-coarse-drag-median'));
  console.log(
    `[world-designer-2-path] the first Nether biome's share dragged: ${await state.getAttribute('data-coarse-drags')} coarse pictures in all, median ${median} ms`,
  );
  expect(median).toBeLessThanOrEqual(COARSE_BUDGET_MS);
  await expect.poll(async () => (await canvasPrint(canvas)).print).not.toBe(printBefore);
  await saveMod(window);
  const dragged = JSON.parse(savedElement(projectDir, 'world_design', DESIGN_ID) ?? '{}') as {
    data?: {
      nether?: {
        kind?: string;
        open?: number;
        biomes?: { list?: { biome: string; share: number }[] };
      };
    };
  };
  expect(dragged.data?.nether?.kind).toBe('msm');
  expect(typeof dragged.data?.nether?.open).toBe('number');
  expect(dragged.data?.nether?.biomes?.list?.[0]?.share).toBeGreaterThan(20);

  // Walk in it in the Nether: Try it on My world generation, the design's own Nether chosen. --
  await expect(designer.getByTestId('designer-walk-in')).toBeEnabled();
  await expect(designer.getByTestId('designer-walk-in-line')).toContainText('The Nether');
  await designer.getByTestId('designer-walk-in').click();
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible();
  const grounds = window.getByTestId('tryit-grounds');
  await expect(grounds).toBeVisible({ timeout: 30_000 });
  await expect(grounds.getByTestId('tryit-ground-generated')).toHaveAttribute(
    'aria-checked',
    'true',
  );
  const source = grounds.getByTestId('tryit-generated-source').and(grounds.locator(':checked'));
  await expect(source).toHaveCount(1);
  await expect(source).toHaveAttribute('data-key', /:minecraft:the_nether$/);
  await grounds.getByTestId('tryit-ground-apply').click();
  await expect(grounds).toBeHidden({ timeout: 30_000 });
  const card = window.getByTestId('tryit-card');
  if (await card.isVisible()) await window.getByTestId('tryit-card-close').click();
  await expect(window.getByTestId('tryit-state')).toHaveAttribute('data-ground', 'generated');
  const ground = window.getByTestId('tryit-generated-state');
  await expect(ground).toHaveAttribute('data-status', 'ready', { timeout: 60_000 });
  await expect(ground).toHaveAttribute('data-stage', 'features', { timeout: 60_000 });
  // The MCSuperMods Nether names no Minecraft id, so its ground carries no stand-in note though
  // the design's overworld names them (B1048).
  await expect(ground).toHaveAttribute('data-stand-ins', 'no');

  // Back to the designer: The End shows its own group, Minecraft's End at first. -------------
  await window.getByTestId(`element-row-${DESIGN_ID}`).click();
  await expect(view).toBeHidden();
  await expect(designer).toBeVisible();
  await designer.getByTestId('designer-dimension-end').click();
  state = await designerSettled(window);
  await expect(state).toHaveAttribute('data-dimension', 'end');
  await expect(designer.getByTestId('designer-group-end')).toBeVisible();
  await expect(designer.getByTestId('designer-group-nether')).toHaveCount(0);
  await expect(designer.getByTestId('designer-end_kind-0')).toHaveAttribute('aria-checked', 'true');
});

test('the Side cut with Carved caves on and off, on a design whose land kind of its own carves', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-world-designer-carved-'));
  const projectDir = join(base, 'four_climes');
  cpSync(join(appDir, '..', 'examples', 'worlds', 'four_climes'), projectDir, { recursive: true });
  // Four Climes with one land kind of its own everywhere, its carvers switch on.
  const designFile = join(
    projectDir,
    'content',
    CLIMES_NAMESPACE,
    'world_design',
    'four_climes.json',
  );
  const design = JSON.parse(readFileSync(designFile, 'utf8')) as {
    data: { biomes: { list: unknown[]; sea_biomes?: boolean }; lands?: unknown[] };
  };
  design.data.lands = [{ carvers: true, id: 'gold', look: 'plains', name: 'Gold hills' }];
  design.data.biomes.list = [{ land: 'gold', share: 100 }];
  // Under the sea too: the sea's own biomes (Minecraft's oceans) would bring no carver file.
  design.data.biomes.sea_biomes = false;
  writeFileSync(designFile, `${JSON.stringify(design, null, 2)}\n`);
  // The carvers a land kind of my own names are Minecraft's by id; without the Minecraft folder
  // the project brings them itself, a cave carver that always carves.
  const projectFile = join(projectDir, 'msm.project.json');
  const project = JSON.parse(readFileSync(projectFile, 'utf8')) as { namespaces: string[] };
  project.namespaces = ['minecraft', ...project.namespaces];
  writeFileSync(projectFile, `${JSON.stringify(project, null, 2)}\n`);
  const carverDir = join(projectDir, 'content', 'minecraft', 'worldgen', 'carver');
  mkdirSync(carverDir, { recursive: true });
  for (const name of ['canyon', 'cave', 'cave_extra_underground']) {
    writeFileSync(
      join(carverDir, `${name}.json`),
      `${JSON.stringify({ data: CAVE, formatVersion: 1, id: `minecraft:${name}`, kind: 'minecraft:worldgen/carver', meta: { createdAt: '2026-12-07T00:00:00.000Z' } }, null, 2)}\n`,
    );
  }
  const launched = await launchApp({
    reuse: { projectDir, outDir: join(base, 'out'), msmHome: join(base, 'msm-home') },
  });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  await window.getByTestId(`element-row-${CLIMES_ID}`).click();
  const designer = window.getByTestId('world-designer');
  await expect(designer).toBeVisible({ timeout: 30_000 });
  const state = await designerDrawn(window);
  await expect(state).toHaveAttribute('data-dimension', 'overworld');

  // The maps from above say where carved caves are drawn. -------------------------------------
  await expect(designer).toContainText(
    'Carved caves are not drawn on this map: the Side cut and Try it draw them.',
  );

  // The Side cut: carved, then Carved caves off and on again, read on the preview panel's map;
  // the switch is one setting of the view, shared by both cuts. -------------------------------
  await designer.getByTestId('designer-mode-side_cut').click();
  const designerCut = designer.getByTestId('terrain-side-cut');
  await expect(designerCut).toBeVisible({ timeout: 30_000 });
  await expect(designerCut).toHaveAttribute('data-carved', 'yes');
  // The designer's map lays the project's own carver files under the design's (B1048), so its
  // cut carves too and its line says so, not that nothing is carved.
  await expect(designerCut.getByTestId('terrain-carved-note')).toHaveAttribute(
    'data-nothing-carved',
    'no',
    { timeout: 30_000 },
  );
  await expect(designerCut.getByTestId('terrain-carved-note')).toContainText(
    'Carved caves and ravines are about right here',
  );
  const panel = window.getByRole('complementary', { name: 'Live preview' });
  const cut = panel.getByTestId('terrain-side-cut');
  await expect(cut).toBeVisible({ timeout: 30_000 });
  const carved = cut.getByTestId('terrain-carved-caves');
  await expect(carved).toBeChecked();
  await expect(cut).toHaveAttribute('data-carved', 'yes');
  await expect(cut.getByTestId('terrain-carved-note')).toContainText(
    'Carved caves and ravines are about right here',
  );
  await cutDrawn(cut);
  const cutCanvas = cut.getByTestId('terrain-cut');
  await expect.poll(async () => (await canvasPrint(cutCanvas)).colours).toBeGreaterThan(1);
  const carvedPrint = (await canvasPrint(cutCanvas)).print;
  await carved.uncheck();
  await expect(cut).toHaveAttribute('data-carved', 'no');
  await expect(designerCut).toHaveAttribute('data-carved', 'no');
  await expect(cut.getByTestId('terrain-carved-note')).toContainText(
    'Carved caves are switched off',
  );
  await cutDrawn(cut);
  await expect
    .poll(async () => (await canvasPrint(cutCanvas)).print, { timeout: 30_000 })
    .not.toBe(carvedPrint);
  await carved.check();
  await expect(cut).toHaveAttribute('data-carved', 'yes');
  await expect(designerCut).toHaveAttribute('data-carved', 'yes');
  await cutDrawn(cut);
  await expect
    .poll(async () => (await canvasPrint(cutCanvas)).print, { timeout: 30_000 })
    .toBe(carvedPrint);
});

test('a hand-made world type: Open in the World designer (nearest), the card and its two maps, then Undo', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-world-designer-nearest-'));
  const projectDir = join(base, 'coral_isles');
  cpSync(
    join(appDir, 'test', 'fixtures', 'world-flows-design', 'before', 'coral_isles'),
    projectDir,
    { recursive: true },
  );
  // By hand: the islands' lowest octave from -7 to -6, so no flow's files match any more.
  const landFile = join(projectDir, LAND_NOISE);
  const land = readFileSync(landFile, 'utf8');
  expect(land).toContain('"base_octave": -7,');
  writeFileSync(landFile, land.replace('"base_octave": -7,', '"base_octave": -6,'));
  const launched = await launchApp({
    reuse: { projectDir, outDir: join(base, 'out'), msmHome: join(base, 'msm-home') },
    args: WEBGL_ARGS,
  });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  const presetRow = window.getByTestId(`element-row-${OLD_PRESET_ID}`);
  await expect(presetRow).toBeVisible();
  const contentBefore = filesOf(join(projectDir, 'content'));

  // Not a flow's files: the banner offers the nearest preset. ---------------------------------
  await presetRow.click();
  const banner = window.getByTestId('flow-world-nearest');
  await expect(banner).toBeVisible({ timeout: 30_000 });
  await expect(banner).toHaveAttribute('data-offered', 'yes');
  await expect(window.getByTestId('flow-world')).toHaveCount(0);
  await banner.getByTestId('flow-world-nearest-open').click();

  // The card: the nearest preset, the two maps, what changes and what it replaces. ------------
  const card = window.getByTestId('nearest-world-card');
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(card).toHaveAttribute('data-state', 'found', { timeout: 120_000 });
  await expect(card).toHaveAttribute('data-preset', 'islands');
  await expect(card).toHaveAttribute('data-drawn', 'yes');
  await expect(card.getByTestId('nearest-world-summary')).toContainText(
    /The nearest preset is .+\. About \d+ % of the map stays the same\./,
  );
  console.log(
    `[world-designer-2-path] the nearest preset of the hand-made Coral Isles: ${await card.getAttribute('data-preset')}, share ${await card.getAttribute('data-share')}`,
  );
  // Below half the map kept, the card first says it will look quite different (D22).
  const share = Number(await card.getAttribute('data-share'));
  await expect(card.getByTestId('nearest-world-different')).toHaveCount(share < 0.5 ? 1 : 0);
  const maps = card.getByTestId('nearest-world-maps');
  await expect(maps.getByTestId('terrain-compare-view')).toHaveCount(2);
  await expect(card.getByTestId('nearest-world-mode-biomes')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await card.getByTestId('nearest-world-mode-height').click();
  await expect(card.getByTestId('nearest-world-mode-height')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(maps.getByTestId('terrain-compare-view')).toHaveCount(2);
  await expect(card.getByTestId('nearest-world-changes')).toContainText('Islands preset');
  await expect(card.getByTestId('nearest-world-replaces')).toContainText(OLD_SETTINGS_ID);

  // Open as a design: one design in the world's place, opened in the designer. ----------------
  await card.getByTestId('nearest-world-open').click();
  await expect(window.getByTestId('nearest-world-problem')).toHaveCount(0);
  const designer = window.getByTestId('world-designer');
  await expect(designer).toBeVisible({ timeout: 30_000 });
  await expect(designer.getByTestId('designer-name')).toHaveValue('Coral Isles');
  await designerDrawn(window);
  await expect(window.getByTestId(`element-row-${OLD_SETTINGS_ID}`)).toHaveCount(0);
  await saveMod(window);
  expect(savedElement(projectDir, 'world_design', OLD_PRESET_ID)).toBeDefined();
  expect(savedElement(projectDir, 'worldgen/noise_settings', OLD_SETTINGS_ID)).toBeUndefined();

  // Undo brings the hand-made files back, byte for byte. --------------------------------------
  await window.getByTestId('toolbar-undo').click();
  await expect(window.getByTestId(`element-row-${OLD_SETTINGS_ID}`)).toBeVisible();
  await saveMod(window);
  const contentAfter = filesOf(join(projectDir, 'content'));
  expect([...contentAfter.keys()].sort()).toEqual([...contentBefore.keys()].sort());
  for (const [path, text] of contentBefore) expect(contentAfter.get(path), path).toBe(text);
});

test('Home: the Showcase card Design your own world draws its land, and Make this opens the World designer', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-world-designer-card-'));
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
  const showcase = home.getByTestId('home-showcase');
  await expect(showcase).toBeVisible();

  // Card 14, the last of Featured, behind its Show all (a row shows only the cards that fit). --
  await showcase.getByTestId('gallery-show-all-featured').click();
  await expect(showcase.getByTestId('gallery-all')).toBeVisible();
  const cards = showcase.locator('[data-testid^="showcase-card-"]');
  await expect(cards).toHaveCount(14);
  await expect(cards.nth(13)).toHaveAttribute('data-testid', 'showcase-card-world-designer');
  const card = showcase.getByTestId('showcase-card-world-designer');
  await expect(card).toContainText('Design your own world');
  await expect(card).toContainText('Your own world, drawn live as you move its sliders.');
  // Hovered, it draws Four Climes' land, with the still taken away.
  await card.scrollIntoViewIfNeeded();
  await card.getByTestId('showcase-picture-world-designer').hover();
  await expect(card.locator('canvas')).toHaveCount(1);
  await expect(card.getByTestId('showcase-clip-cover')).toHaveCount(0, { timeout: 30_000 });
  await expect(card.getByTestId('showcase-land-failed')).toHaveCount(0);

  // Make this: the mod's name, then the World designer flow, then the designer. -------------
  await showcase.getByTestId('showcase-make-world-designer').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await expect(newMod).toBeVisible();
  await expect(newMod.getByTestId('new-mod-name')).toHaveValue('Climes Mod');
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  const projectDir = join(msmHome, 'Documents', 'MCSuperMods', 'Climes Mod');
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  const creator = window.getByTestId('creator-dialog');
  await expect(creator).toBeVisible();
  await expect(creator.getByRole('heading', { name: /^Create: / })).toBeVisible();
  await expect(creator.getByTestId('creator-create')).toBeEnabled({ timeout: 30_000 });
  await creator.getByTestId('creator-create').click();
  const designer = window.getByTestId('world-designer');
  await expect(designer).toBeVisible({ timeout: 30_000 });
  await designerSettled(window);
  await saveMod(window);
  const designs = join(projectDir, 'content', 'climes_mod', 'world_design');
  await expect.poll(() => existsSync(designs) && readdirSync(designs).length > 0).toBe(true);
});
