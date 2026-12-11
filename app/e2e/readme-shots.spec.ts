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
 * have no real Minecraft folder, so every picture is MCSuperMods' own (placeholders and Blockloom
 * drawings); the picker of Minecraft's files and Convert a world read a stand-in Minecraft folder
 * made here, every byte MCSuperMods' own (as `change-minecraft-path` and `convert-world-path`
 * do), and Convert a world's converter is a stand-in script that never runs (the picture is taken
 * before Convert). Never add Mojang textures to these pictures. Optimise the PNGs afterwards (for
 * example `pngquant --quality 70-90`) before committing them.
 */

import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { BuildingFacts } from '@msm/plugin-api';
import { defaultTargetId, targetById } from '@msm/targets';
import {
  NbtCompound,
  NbtFile,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtLong,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import { strToU8, zipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { makeOfficialDir } from '../test/helpers/fake-launchers';
import { makeAssetStore } from '../test/helpers/synthetic-asset-store';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openCreator,
  toolbarMenu,
} from './fixtures';
import { rgbaPng } from './png';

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
  options: {
    project?: string;
    newInstall?: boolean;
    /** Makes a stand-in Minecraft folder under the run's folder and sets it in Settings. */
    minecraft?: (minecraftDir: string) => Promise<void>;
    /** A Node script run in place of the world converter (`MSM_E2E_CONVERTER`). */
    converter?: string;
  } = {},
): Promise<{ launched: LaunchedApp; window: Page; projectDir: string }> {
  base ??= mkdtempSync(join(tmpdir(), 'msm-readme-shots-'));
  const projectDir = join(base, 'project');
  const msmHome = join(base, 'msm-home');
  if (options.project !== undefined) {
    cpSync(join(appDir, '..', options.project), projectDir, { recursive: true });
  }
  if (options.minecraft !== undefined) {
    const minecraftDir = join(base, 'minecraft');
    mkdirSync(minecraftDir, { recursive: true });
    await options.minecraft(minecraftDir);
    mkdirSync(msmHome, { recursive: true });
    writeFileSync(join(msmHome, 'settings.json'), `${JSON.stringify({ minecraftDir }, null, 2)}\n`);
  }
  if (options.newInstall === true) setEnv('MSM_E2E_NEW_INSTALL', '1');
  const launched = await launchApp({
    reuse: { projectDir, outDir: join(base, 'out'), msmHome },
    args: ARGS,
    moreOptions: 'closed',
    ...(options.converter === undefined ? {} : { converter: options.converter }),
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

// ---------------------------------------------------------------------------------------------
// Stand-ins for the shots that need a Minecraft folder: every byte is MCSuperMods' own.
// ---------------------------------------------------------------------------------------------

function json(value: unknown): Uint8Array {
  return strToU8(`${JSON.stringify(value, null, 2)}\n`);
}

/** A 16 by 16 picture of speckles in shades of one colour, drawn here (never Minecraft's). */
function speckles(rgb: readonly [number, number, number], seed: number): Uint8Array {
  let state = seed;
  return new Uint8Array(
    rgbaPng(16, 16, () => {
      state = (state * 1103515245 + 12345) >>> 0;
      const shade = 0.75 + ((state >>> 24) / 255) * 0.35;
      return [
        Math.min(255, Math.round(rgb[0] * shade)),
        Math.min(255, Math.round(rgb[1] * shade)),
        Math.min(255, Math.round(rgb[2] * shade)),
        255,
      ];
    }),
  );
}

/** A client jar of MCSuperMods' stand-ins at Minecraft's paths, for the picker. */
function standInJar(): Uint8Array {
  const assets = 'assets/minecraft';
  const data = 'data/minecraft';
  const blocks: Record<string, readonly [number, number, number]> = {
    stone: [125, 125, 125],
    dirt: [134, 96, 67],
    gravel: [131, 127, 126],
    oak_planks: [162, 130, 78],
    stone_bricks: [122, 121, 122],
    sand: [219, 207, 163],
    glowstone: [222, 178, 96],
    moss_block: [89, 109, 45],
  };
  const items: Record<string, readonly [number, number, number]> = {
    diamond: [92, 219, 213],
    stick: [137, 103, 39],
    flint: [70, 70, 72],
  };
  const files: Record<string, Uint8Array> = {
    'META-INF/MANIFEST.MF': strToU8('Manifest-Version: 1.0\r\n'),
  };
  let seed = 1;
  for (const [name, rgb] of Object.entries(blocks)) {
    seed += 7;
    files[`${assets}/textures/block/${name}.png`] = speckles(rgb, seed);
  }
  for (const [name, rgb] of Object.entries(items)) {
    seed += 7;
    files[`${assets}/textures/item/${name}.png`] = speckles(rgb, seed);
  }
  files[`${assets}/lang/en_us.json`] = json({
    'block.minecraft.stone': 'Stone',
    'block.minecraft.stone_bricks': 'Stone Bricks',
    'block.minecraft.gravel': 'Gravel',
    'item.minecraft.diamond': 'Diamond',
    'item.minecraft.stick': 'Stick',
  });
  files[`${data}/recipe/stone_bricks.json`] = json({
    type: 'minecraft:crafting_shaped',
    category: 'building',
    key: { '#': 'minecraft:stone' },
    pattern: ['##', '##'],
    result: { count: 4, id: 'minecraft:stone_bricks' },
  });
  files[`${data}/loot_table/blocks/gravel.json`] = json({
    type: 'minecraft:block',
    pools: [
      {
        rolls: 1,
        entries: [
          { type: 'minecraft:item', name: 'minecraft:gravel', weight: 9 },
          { type: 'minecraft:item', name: 'minecraft:flint', weight: 1 },
        ],
      },
    ],
  });
  files[`${data}/tags/block/mineable/shovel.json`] = json({
    values: ['minecraft:dirt', 'minecraft:gravel', 'minecraft:sand'],
  });
  return zipSync(files, { level: 6, mtime: new Date(2000, 0, 1) });
}

test('change-minecraft', async () => {
  const target = targetById(defaultTargetId)?.target;
  if (target === undefined) throw new Error('No default target.');
  const { window, projectDir } = await start({
    minecraft: async (minecraftDir) => {
      await makeOfficialDir(minecraftDir, { jars: { [target.mcVersion]: standInJar() } });
      await makeAssetStore(minecraftDir, target.mcVersion, {
        'minecraft/sounds.json': json({}),
      });
    },
  });
  await newProjectInFolder(window);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await window.getByTestId('toolbar-home').click();
  await window.getByTestId('home').getByTestId('home-tile-minecraft-texture').click();
  const files = window.getByTestId('mc-files-dialog');
  await expect(files.getByTestId('mc-files-group-crafting')).toBeVisible({ timeout: 30_000 });
  await files.getByTestId('mc-files-group-crafting').click();
  const entry = files.getByTestId('mc-files-entry-data-minecraft-recipe-stone-bricks-json');
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(files.getByTestId('mc-files-preview')).toBeVisible({ timeout: 30_000 });
  await shot(window, 'change-minecraft', 4_000);
});

test('copy-a-building', async () => {
  const { window, projectDir } = await start();
  await newProjectInFolder(window);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await window.getByTestId('toolbar-home').click();
  await window.getByTestId('home').getByTestId('home-tile-copy-building').click();
  const dialog = window.getByTestId('copy-building-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('copy-building-source-file')).toBeVisible();
  await shot(window, 'copy-a-building', 3_000);
});

/** A Java world of the target's layout, for Convert a world: stone below y 64, air above. */
function javaWorld(dir: string, name: string, facts: BuildingFacts, dataVersion: number): void {
  const overworld = 'minecraft:overworld';
  const folders = facts.save.folders.current[overworld];
  if (folders === undefined) throw new Error('The target has no Overworld layout.');
  const level = new NbtCompound()
    .set('LevelName', new NbtString(name))
    .set('DataVersion', new NbtInt(dataVersion))
    .set('LastPlayed', new NbtLong(BigInt(Date.UTC(2026, 10, 1))))
    .set(
      'spawn',
      new NbtCompound()
        .set('dimension', new NbtString(overworld))
        .set('pos', new NbtIntArray([0, 64, 0])),
    );
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'level.dat'),
    new NbtFile('', new NbtCompound().set('Data', level), 'gzip', false, undefined).write(),
  );
  const sections = new NbtList<NbtTag>();
  for (let y = -4; y <= 19; y += 1) {
    const block = y < 4 ? 'minecraft:stone' : 'minecraft:air';
    sections.add(
      new NbtCompound()
        .set('Y', new NbtInt(y))
        .set(
          'block_states',
          new NbtCompound().set(
            'palette',
            new NbtList([new NbtCompound().set('Name', new NbtString(block))]),
          ),
        ),
    );
  }
  const chunk = new NbtCompound()
    .set('DataVersion', new NbtInt(dataVersion))
    .set('xPos', new NbtInt(0))
    .set('yPos', new NbtInt(-4))
    .set('zPos', new NbtInt(0))
    .set(facts.save.statusKey, new NbtString(facts.save.fullStatus))
    .set('sections', sections)
    .set('block_entities', new NbtList<NbtTag>([]));
  const data = deflateSync(new NbtFile('', chunk, 'none', false, undefined).write());
  const sectors = Math.ceil((data.length + 5) / 4096);
  const region = new Uint8Array((2 + sectors) * 4096);
  new DataView(region.buffer).setUint32(0, (2 << 8) | sectors);
  new DataView(region.buffer).setUint32(8192, data.length + 1);
  region[8196] = 2;
  region.set(data, 8197);
  const regionDir = join(dir, ...folders.region.split('/'));
  mkdirSync(regionDir, { recursive: true });
  writeFileSync(join(regionDir, 'r.0.0.mca'), region);
}

test('convert-world', async () => {
  const bundle = targetById(defaultTargetId);
  const facts = await bundle?.target.loadBuildingFacts?.();
  const conversion = await bundle?.target.loadConversionFacts?.();
  if (bundle === undefined || facts === undefined || conversion === undefined) {
    throw new Error('No building or conversion facts.');
  }
  base = mkdtempSync(join(tmpdir(), 'msm-readme-shots-'));
  // The stand-in converter: the shot is taken before Convert, so it never runs.
  const converter = join(base, 'convert.mjs');
  writeFileSync(converter, 'process.exitCode = 1;\n');
  const { window, projectDir } = await start({
    converter,
    minecraft: async (minecraftDir) => {
      javaWorld(join(minecraftDir, 'saves', 'Castle'), 'Castle', facts, bundle.target.dataVersion);
    },
  });
  await newProjectInFolder(window);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await window.getByTestId('toolbar-home').click();
  await window.getByTestId('home').getByTestId('home-tile-convert-world').click();
  const dialog = window.getByTestId('convert-world-dialog');
  await expect(dialog).toBeVisible();
  const from = dialog.getByTestId('convert-world-from');
  const castle = from.locator('option', { hasText: 'Castle' });
  await expect(castle).toHaveCount(1, { timeout: 30_000 });
  await from.selectOption({ label: (await castle.textContent()) ?? '' });
  const bedrock = dialog.getByTestId(
    `convert-world-to-format:${conversion.formats.bedrock.format}`,
  );
  await expect(bedrock).toBeVisible({ timeout: 60_000 });
  await bedrock.check();
  await expect(dialog.getByTestId('convert-world-survey')).toBeHidden({ timeout: 60_000 });
  await expect(dialog.getByTestId('convert-world-panel')).toContainText('What will not come along');
  await shot(window, 'convert-world', 3_000);
});

test('try-it-night', async () => {
  const { window } = await start({ project: 'fixtures/sample-mod' });
  await openTryIt(window);
  await tidy(window);
  const canvas = window.getByTestId('tryit-canvas');
  await canvas.focus();
  await canvas.press('KeyT');
  const input = window.getByTestId('tryit-chat-input');
  await expect(input).toBeFocused();
  for (const line of TRY_IT_SCENE) {
    await input.fill(line);
    await input.press('Enter');
  }
  await input.press('Escape');
  await expect(window.getByTestId('tryit-chat')).toBeHidden();
  await expect(window.getByTestId('tryit-light')).toBeChecked();
  await expect(window.getByTestId('tryit-light-state')).toHaveAttribute('data-lit', 'on', {
    timeout: 10_000,
  });
  // A few steps back, so the whole yard is in the picture.
  await canvas.focus();
  await window.keyboard.down('KeyS');
  await window.waitForTimeout(1_500);
  await window.keyboard.up('KeyS');
  await shot(window, 'try-it-night', 5_000);
});

/** Try it's night scene, built from its chat box out of the sample mod's own blocks. */
const M = 'msm_sample_mod';
const TRY_IT_SCENE: readonly string[] = [
  '/time set 18000',
  `/fill ~-4 ~ ~6 ~4 ~ ~6 ${M}:ruby_bricks`,
  `/fill ~-4 ~1 ~6 ~4 ~1 ~6 ${M}:ruby_bricks_wall`,
  `/fill ~-3 ~ ~4 ~-1 ~ ~4 ${M}:maple_stairs`,
  `/fill ~1 ~ ~4 ~3 ~ ~4 ${M}:maple_slab`,
  `/fill ~-4 ~ ~2 ~-4 ~ ~5 ${M}:maple_fence`,
  `/fill ~4 ~ ~2 ~4 ~ ~5 ${M}:maple_fence`,
  `/setblock ~-4 ~1 ~2 ${M}:glow_stone`,
  `/setblock ~4 ~1 ~2 ${M}:glow_stone`,
  `/setblock ~ ~2 ~6 ${M}:glow_stone`,
];
