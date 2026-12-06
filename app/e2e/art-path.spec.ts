/**
 * The art path (ADR 0092; plan brief B500; Blockloom only since ADR 0141 D5, B963), in blank
 * projects. Every picture is drawn on this machine by Blockloom (ADR 0135): no key, no network,
 * no Minecraft picture.
 *
 * 1. Block Studio and New texture: a Simple block's picture row in the Block Studio gets
 *    **Draw…**: Bricks, **New looks**, the third variation (seed 8), **Use this picture**; the
 *    texture on disk is exactly the recipe's bytes for that look, and one Undo puts the old
 *    picture back. **New texture…** for a block with **Start from: Drawn picture** draws planks,
 *    the painter opens on them and saves them: the new file's pixels are the drawn planks'. An
 *    item texture has no **Drawn picture** and says "Blockloom can't draw this yet.".
 * 2. Particle Studio and Mob Studio: no **Draw frames…** and no **Draw a skin**; each says
 *    "Blockloom can't draw this yet." with the routes left, and Make with AI is offered.
 * 3. Very easy: from Home, "Make a block" and the Stone set, **Draw it for me** on the stone's
 *    picture shows only Colour and the variations; the picked picture becomes the field's
 *    thumbnail, and after Create the stone's texture on disk is that picture, byte for byte.
 *
 * The expected bytes come from `@msm/plugin-library` on the Node side, with the colour read
 * from the dialog's colour well and the seed from the variation's `data-seed`.
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artLookPng } from '@msm/plugin-library';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openCreator,
  outputDir,
  toast,
} from './fixtures';
import { readPng } from './png';

/** The project folder name; a blank project's namespace is derived from it. */
const NAMESPACE = 'artwork';
const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
const id = (path: string) => `${NAMESPACE}:${path}`;
const CANT_DRAW = "Blockloom can't draw this yet.";

type Rgb = [number, number, number];

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

/** Opens a new blank project in a fresh launch, the project folder named `NAMESPACE`. */
async function blankProject(prefix: string, moreOptions: 'open' | 'closed' = 'open') {
  base = mkdtempSync(join(tmpdir(), prefix));
  const folders = {
    projectDir: join(base, NAMESPACE),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  const launched = await launchApp({ reuse: folders, args: WEBGL_ARGS, moreOptions });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await newProjectInFolder(window);
  // The pack settings sit in the list's folded "More" while the More options start closed.
  await expect.poll(() => existsSync(join(folders.projectDir, 'msm.project.json'))).toBe(true);
  if (moreOptions === 'open') {
    await expect(window.getByTestId(`element-row-${id('pack')}`)).toBeVisible();
  }
  return { window, folders };
}

/** A file under the project's `assets/<namespace>/`. */
function assetFile(projectDir: string, ...path: string[]): string {
  return join(projectDir, 'assets', NAMESPACE, ...path);
}

/** A Blockloom block face (ADR 0135 D7): 16 by 16, every pixel opaque. */
function expectBlockloomFace(bytes: Uint8Array): void {
  const image = rgbaOf(bytes);
  expect([image.width, image.height]).toEqual([16, 16]);
  for (let i = 3; i < image.data.length; i += 4) expect(image.data[i]).toBe(255);
}

/** The RGBA pixels of a PNG file's bytes. */
function rgbaOf(bytes: Buffer | Uint8Array): { width: number; height: number; data: Uint8Array } {
  const png = readPng(Buffer.from(bytes));
  const data = new Uint8Array(png.width * png.height * 4);
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) data.set(png.pixel(x, y), (y * png.width + x) * 4);
  }
  return { width: png.width, height: png.height, data };
}

function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** The Draw dialog's colour (its colour well). */
async function dialogColour(dialog: Locator): Promise<Rgb> {
  return hexToRgb(await dialog.getByTestId('draw-colour').inputValue());
}

/** Chooses variation `index` of the Draw dialog and returns its seed. */
async function chooseVariation(dialog: Locator, index: number): Promise<number> {
  const variation = dialog.getByTestId(`draw-variation-${index}`);
  await variation.click();
  await expect(variation).toHaveAttribute('aria-selected', 'true');
  return Number(await variation.getAttribute('data-seed'));
}

/** Opens the Creator from the toolbar and picks `flowId` (the first card of that flow). */
async function openFlow(window: Page, flowId: string): Promise<Locator> {
  await openCreator(window);
  const dialog = window.getByTestId('creator-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId(`creator-flow-${flowId}`).first().click();
  return dialog;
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

test('art: Draw on a Block Studio row with Undo, New texture from a drawn block picture', async () => {
  test.setTimeout(150_000);
  const { window, folders } = await blankProject('msm-art-');

  // A Simple block, then Draw… on its picture row: Bricks, New looks, the third variation. -------
  const simple = await openFlow(window, 'simple-block');
  await simple.getByTestId('param-block_name').fill('Amber Tile');
  await create(window, simple, 'Simple block');
  const tileFile = assetFile(folders.projectDir, 'textures', 'block', 'amber_tile.png');
  await expect.poll(() => existsSync(tileFile)).toBe(true);
  const before = readFileSync(tileFile);

  await window.getByTestId(`element-row-${id('amber_tile')}`).click();
  const drawRow = window.getByTestId(`block-model-ai-${NAMESPACE}-block-amber-tile-draw`);
  await expect(drawRow).toHaveText('Draw it for me');
  await drawRow.click();
  const dialog = window.getByTestId('draw-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading')).toContainText('Draw it for me');
  await dialog.getByTestId('draw-option-bricks').click();
  await expect(dialog.getByTestId('draw-option-bricks')).toHaveAttribute('aria-selected', 'true');
  // New looks shows the next eight seeds and chooses the first (ADR 0140 D2).
  await expect(dialog.getByTestId('draw-variation-0')).toHaveAttribute('data-seed', '0');
  await dialog.getByTestId('draw-new-looks').click();
  await expect(dialog.getByTestId('draw-variation-0')).toHaveAttribute('data-seed', '8');
  await expect(dialog.getByTestId('draw-variation-0')).toHaveAttribute('aria-selected', 'true');
  const seed = await chooseVariation(dialog, 2);
  expect(seed).toBe(10);
  const colour = await dialogColour(dialog);
  await dialog.getByTestId('draw-use').click();
  await expect(dialog).toBeHidden();

  const bricks = artLookPng({ recipe: 'bricks', colour, detail: 'normal', seed });
  await expect.poll(() => readFileSync(tileFile).equals(Buffer.from(bricks))).toBe(true);
  // Blockloom draws the bricks (ADR 0135): its pictures are checked for size and hard alpha.
  expectBlockloomFace(bricks);
  // One Undo puts the old picture back.
  await window.getByTestId('toolbar-undo').click();
  await expect.poll(() => readFileSync(tileFile).equals(before)).toBe(true);

  // New texture… from a drawn picture: planks for a block, opened in the painter and saved. ---
  await window.getByTestId(`assets-new-texture-${NAMESPACE}`).click();
  const newTexture = window.getByTestId('new-texture-dialog');
  await expect(newTexture).toBeVisible();
  await newTexture.getByTestId('new-texture-name').fill('drawn_planks');
  // A mob skin cannot start from a drawing; an item can since core 1.17.0 (B950).
  await newTexture.getByTestId('new-texture-kind').selectOption('skin');
  await expect(newTexture.getByTestId('new-texture-start-drawn')).toHaveCount(0);
  await expect(newTexture.getByTestId('new-texture-cant-draw')).toContainText(CANT_DRAW);
  await newTexture.getByTestId('new-texture-kind').selectOption('item');
  await expect(newTexture.getByTestId('new-texture-cant-draw')).toHaveCount(0);
  await newTexture.getByTestId('new-texture-kind').selectOption('block');
  await expect(newTexture.getByTestId('new-texture-cant-draw')).toHaveCount(0);
  await newTexture.getByTestId('new-texture-start-drawn').check();
  await newTexture.getByRole('button', { name: 'Draw…' }).click();
  const planksDialog = window.getByTestId('draw-dialog');
  await expect(planksDialog).toBeVisible();
  await expect(planksDialog.getByTestId('draw-option-planks')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(planksDialog.getByTestId('draw-option-sword')).toHaveCount(0);
  const planksSeed = await chooseVariation(planksDialog, 1);
  const planksColour = await dialogColour(planksDialog);
  await planksDialog.getByTestId('draw-use').click();
  await expect(planksDialog).toBeHidden();
  const painter = window.getByTestId('texture-editor');
  await expect(painter.getByTestId('texture-canvas')).toBeVisible();
  await expect(painter.getByTestId('texture-save')).toBeEnabled();
  await painter.getByTestId('texture-save').click();
  await expect(painter).toBeHidden();
  const planksFile = assetFile(folders.projectDir, 'textures', 'block', 'drawn_planks.png');
  await expect.poll(() => existsSync(planksFile)).toBe(true);
  const planks = artLookPng({
    recipe: 'planks',
    colour: planksColour,
    detail: 'normal',
    seed: planksSeed,
  });
  expectBlockloomFace(planks);
  // The painter encodes the canvas itself, so compare pixels rather than bytes.
  expect(rgbaOf(readFileSync(planksFile))).toEqual(rgbaOf(planks));
  await window.screenshot({ path: join(outputDir, 'art-path.png') });
});

test('art: Draw… on a particle and on a mob skin, Make with AI beside it', async () => {
  test.setTimeout(150_000);
  const { window } = await blankProject('msm-art-mobs-');

  // The Particle flow's particle: Blockloom 1.17.0 draws particle frames (B950), so Draw… is there
  // beside New picture, and no sentence. ------------------------------------------------------
  const particleFlow = await openFlow(window, 'particle');
  await create(window, particleFlow, 'Particle');
  await window.getByTestId(`element-row-${id('golden_spark')}`).click();
  const particleStudio = window.getByTestId('particle-studio');
  await expect(particleStudio).toBeVisible();
  await expect(particleStudio.getByTestId('particle-draw')).toBeVisible();
  await expect(particleStudio.getByTestId('particle-draw-cant')).toHaveCount(0);
  await expect(particleStudio.getByTestId('particle-new-picture')).toBeVisible();

  // The Pet flow's mob: Draw… paints a coat on the model (B955), Make with AI beside it. ---------
  const petFlow = await openFlow(window, 'pet');
  await create(window, petFlow, 'Pet');
  await window.getByTestId(`element-row-${id('ember_fox')}`).click();
  const studio = window.getByTestId('entity-studio');
  await expect(studio).toBeVisible();
  await expect(studio.getByTestId('entity-draw-skin')).toBeVisible();
  await expect(studio.getByTestId('entity-draw-skin')).toBeEnabled();
  await expect(studio.getByTestId('entity-draw-skin-cant')).toHaveCount(0);
  await expect(studio.getByTestId('entity-skin-cant-draw')).toHaveCount(0);
  // Without a key the button asks for one; with a key it reads "Make it with AI".
  await expect(
    studio.getByTestId('entity-ai-skin').or(studio.getByTestId('entity-ai-skin-setup')),
  ).toBeVisible();
  await window.screenshot({ path: join(outputDir, 'art-path-mobs.png') });
});

test('art: "Draw it for me" on a Creator picture field, More options closed', async () => {
  test.setTimeout(120_000);
  const { window, folders } = await blankProject('msm-art-very-easy-', 'closed');
  await window.getByTestId('toolbar-home').click();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  await home.getByTestId('home-tile-block').click();
  const creator = window.getByTestId('creator-dialog');
  await expect(creator).toBeVisible();
  await creator.getByTestId('creator-flow-stone-set').first().click();
  const draw = creator.getByTestId('param-picture_stone-draw');
  await expect(draw).toHaveText('Draw it for me');
  await expect(creator.getByTestId('param-picture_stone-empty')).toBeVisible();
  await draw.click();

  // The dialog's default view: its title, Colour and the variations; the rest in More options.
  const dialog = window.getByTestId('draw-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading')).toContainText('Draw it for me');
  await expect(dialog.locator('[data-testid^="draw-option-"]')).toHaveCount(0);
  await expect(dialog.getByTestId('draw-finish')).toHaveCount(0);
  await expect(dialog.getByTestId('draw-accent')).toHaveCount(0);
  await expect(dialog.locator('[data-testid^="draw-detail-"]')).toHaveCount(0);
  await expect(dialog.locator('[data-testid^="draw-variation-"]')).toHaveCount(8);
  await dialog.getByTestId('draw-swatch-moss').click();
  await expect(dialog.getByTestId('draw-swatch-moss')).toHaveAttribute('aria-pressed', 'true');
  const seed = await chooseVariation(dialog, 1);
  const colour = await dialogColour(dialog);
  await dialog.getByTestId('draw-use').click();
  await expect(dialog).toBeHidden();

  // The field holds the drawn stone.
  const thumbnail = creator.getByTestId('param-picture_stone-thumbnail');
  await expect(thumbnail).toBeVisible();
  const src = (await thumbnail.getAttribute('src')) ?? '';
  expect(src.startsWith('data:image/png;base64,')).toBe(true);
  const picked = Buffer.from(src.slice('data:image/png;base64,'.length), 'base64');
  const stone = artLookPng({ recipe: 'stone', colour, detail: 'normal', seed });
  expect(picked.equals(Buffer.from(stone))).toBe(true);
  expectBlockloomFace(picked);

  await create(window, creator, 'Stone set');
  // The stone's texture on disk is the picked picture, byte for byte.
  const blockTextures = assetFile(folders.projectDir, 'textures', 'block');
  await expect
    .poll(
      () =>
        existsSync(blockTextures) &&
        readdirSync(blockTextures).some((name) =>
          readFileSync(join(blockTextures, name)).equals(picked),
        ),
    )
    .toBe(true);
  await window.screenshot({ path: join(outputDir, 'art-path-very-easy.png') });
});
