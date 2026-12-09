/**
 * The Copy a building path (ADR 0145; brief B1131): every way in, the review step, the
 * Building Studio, Put it in my world and Export this building, in the built app.
 *
 * Everything the tests read is made here: a Litematica file and an old MCEdit `.schematic`
 * written by MCSuperMods' own writer or by hand, a cube `.obj`, and a scratch save ("Castle") in
 * a Minecraft folder of the test's own, in the target's layout (never a Mojang file).
 *
 * 1. A `.litematic` (Ctrl+K finds Copy a building first; Home's tile opens it): the review step
 *    names the other mod's block, **Use instead…** swaps it for stone bricks, **Turn**, **Add to
 *    project**; the Building Studio opens. Export this building writes a `.schem` and a Bedrock
 *    `.mcstructure`; **Put it in my world…** goes straight into the scratch save, with a backup,
 *    and **Take it back out** puts the land back; **Walk in it** opens Try it. Home's **Convert a
 *    world** tile opens its dialog.
 * 2. An old `.schematic` through the review step, its unknown old number named, replaced by hand.
 * 3. A model (`.obj`), a box of the scratch save, a plan made by hand and the scripted AI
 *    helper's plan from a photo, each added to the mod.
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
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { CopiedBlocks } from '@msm/buildings';
import type { BuildingFacts } from '@msm/plugin-api';
import { writeLitematic } from '@msm/plugin-structures/formats';
import { defaultTargetId, targetById } from '@msm/targets';
import {
  NbtByteArray,
  NbtCompound,
  NbtDouble,
  NbtFile,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtLong,
  NbtShort,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, newProjectInFolder, outputDir } from './fixtures';
import { rgbaPng } from './png';
import { WEBGL_ARGS } from './search-helpers';

const OVERWORLD = 'minecraft:overworld';
const STONE = 'minecraft:stone';
const PLANKS = 'minecraft:oak_planks';
const OTHER_MOD = 'othermod:fancy_brick';

let base: string | undefined;
let facts: BuildingFacts;
let dataVersion: number;
const launches: LaunchedApp[] = [];

test.beforeAll(async () => {
  const bundle = targetById(defaultTargetId);
  if (bundle?.target.loadBuildingFacts === undefined) throw new Error('No building facts.');
  facts = await bundle.target.loadBuildingFacts();
  dataVersion = bundle.target.dataVersion;
});

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

// ---------------------------------------------------------------------------------------------
// Things the tests make
// ---------------------------------------------------------------------------------------------

/** A copy from a function of the position; `undefined` is air. Sorted y, z, x. */
function blocksOf(
  size: [number, number, number],
  stateAt: (x: number, y: number, z: number) => string | undefined,
): CopiedBlocks {
  const palette: string[] = [];
  const entries: number[] = [];
  for (let y = 0; y < size[1]; y += 1) {
    for (let z = 0; z < size[2]; z += 1) {
      for (let x = 0; x < size[0]; x += 1) {
        const state = stateAt(x, y, z);
        if (state === undefined) continue;
        let index = palette.indexOf(state);
        if (index === -1) index = palette.push(state) - 1;
        entries.push(x, y, z, index);
      }
    }
  }
  return {
    size,
    palette,
    blocks: Int32Array.from(entries),
    blockEntities: [],
    entities: [],
    dataVersion,
  };
}

/** A small hut: a plank floor, stone walls two high and one block of another mod. */
const hut = (): CopiedBlocks =>
  blocksOf([5, 3, 4], (x, y, z) =>
    y === 0
      ? PLANKS
      : x === 2 && y === 1 && z === 0
        ? OTHER_MOD
        : x === 0 || x === 4 || z === 0 || z === 3
          ? STONE
          : undefined,
  );

/**
 * An MCEdit `.schematic` by hand: planks (5) under stone (1), with one block numbered 513 (a
 * mod's number from before 1.13, its high bits in `AddBlocks`) that no table knows.
 */
function oldSchematic(): Uint8Array {
  const [w, h, l] = [3, 2, 3];
  const blocks = new Array<number>(w * h * l).fill(0);
  const add = new Array<number>(Math.ceil((w * h * l) / 2)).fill(0);
  for (let y = 0; y < h; y += 1) {
    for (let z = 0; z < l; z += 1) {
      for (let x = 0; x < w; x += 1) {
        const at = (y * l + z) * w + x;
        blocks[at] = y === 0 ? 5 : 1;
        if (y === 1 && x === 1 && z === 1) {
          // 513 = 2 << 8 | 1: the high bits two positions a byte, the even one in the high half.
          add[at >> 1] = (add[at >> 1] ?? 0) | ((at & 1) === 0 ? 0x20 : 0x02);
        }
      }
    }
  }
  const root = new NbtCompound()
    .set('Width', new NbtShort(w))
    .set('Height', new NbtShort(h))
    .set('Length', new NbtShort(l))
    .set('Materials', new NbtString('Alpha'))
    .set('Blocks', new NbtByteArray(blocks))
    .set('AddBlocks', new NbtByteArray(add))
    .set('Data', new NbtByteArray(new Array<number>(w * h * l).fill(0)))
    .set('Entities', new NbtList<NbtTag>([]))
    .set('TileEntities', new NbtList<NbtTag>([]));
  return new NbtFile('Schematic', root, 'gzip', false, undefined).write();
}

/** A cube four units a side as an `.obj` with no materials. */
function cubeObj(): string {
  const v = [
    [0, 0, 0],
    [4, 0, 0],
    [4, 4, 0],
    [0, 4, 0],
    [0, 0, 4],
    [4, 0, 4],
    [4, 4, 4],
    [0, 4, 4],
  ];
  const faces = [
    [1, 2, 3, 4],
    [5, 8, 7, 6],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 8, 4],
    [4, 8, 5, 1],
  ];
  return [...v.map((p) => `v ${p.join(' ')}`), ...faces.map((f) => `f ${f.join(' ')}`), ''].join(
    '\n',
  );
}

/** A synthetic gzip `level.dat` (never a Mojang file). */
function levelDat(name: string): Uint8Array {
  const data = new NbtCompound()
    .set('LevelName', new NbtString(name))
    .set('DataVersion', new NbtInt(dataVersion))
    .set('LastPlayed', new NbtLong(BigInt(Date.UTC(2026, 10, 1))))
    .set('Version', new NbtCompound().set('Name', new NbtString('9.9-msm-test')))
    .set(
      'spawn',
      new NbtCompound()
        .set('dimension', new NbtString(OVERWORLD))
        .set('pos', new NbtIntArray([0, 64, 0])),
    )
    .set(
      'Player',
      new NbtCompound()
        .set('Dimension', new NbtString(OVERWORLD))
        .set('Pos', new NbtList<NbtTag>([8.5, 64, 8.5].map((n) => new NbtDouble(n)))),
    );
  return new NbtFile('', new NbtCompound().set('Data', data), 'gzip', false, undefined).write();
}

/** A finished chunk as the target's game marks one: stone below y 64, air above. */
function chunk(cx: number, cz: number): Uint8Array {
  const sections = new NbtList<NbtTag>();
  for (let y = -4; y <= 19; y += 1) {
    sections.add(
      new NbtCompound()
        .set('Y', new NbtInt(y))
        .set(
          'block_states',
          new NbtCompound().set(
            'palette',
            new NbtList([
              new NbtCompound().set('Name', new NbtString(y < 4 ? STONE : 'minecraft:air')),
            ]),
          ),
        ),
    );
  }
  const root = new NbtCompound()
    .set('DataVersion', new NbtInt(dataVersion))
    .set('xPos', new NbtInt(cx))
    .set('yPos', new NbtInt(-4))
    .set('zPos', new NbtInt(cz))
    .set(facts.save.statusKey, new NbtString(facts.save.fullStatus))
    .set('sections', sections)
    .set('block_entities', new NbtList<NbtTag>([]));
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** A region file holding the given chunks (zlib), keyed by world chunk coordinates. */
function region(chunks: [number, number, Uint8Array][]): Uint8Array {
  const parts: Uint8Array[] = [];
  const header = new Uint8Array(8192);
  let sector = 2;
  for (const [cx, cz, nbt] of chunks) {
    const data = deflateSync(nbt);
    const sectors = Math.ceil((data.length + 5) / 4096);
    const stored = new Uint8Array(sectors * 4096);
    new DataView(stored.buffer).setUint32(0, data.length + 1);
    stored[4] = 2;
    stored.set(data, 5);
    new DataView(header.buffer).setUint32(
      (((cz & 31) << 5) | (cx & 31)) * 4,
      (sector << 8) | sectors,
    );
    parts.push(stored);
    sector += sectors;
  }
  const out = new Uint8Array(sector * 4096);
  out.set(header);
  let offset = 8192;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** The scratch save "Castle": chunks (0..2, 0..2) finished, stone below y 64. */
function makeWorld(saves: string): string {
  const world = join(saves, 'Castle');
  const folders = facts.save.folders.current[OVERWORLD];
  if (folders === undefined) throw new Error('The target has no Overworld layout.');
  const regionDir = join(world, ...folders.region.split('/'));
  mkdirSync(regionDir, { recursive: true });
  writeFileSync(join(world, 'level.dat'), levelDat('Castle'));
  const chunks: [number, number, Uint8Array][] = [];
  for (let cx = 0; cx <= 2; cx += 1) {
    for (let cz = 0; cz <= 2; cz += 1) chunks.push([cx, cz, chunk(cx, cz)]);
  }
  writeFileSync(join(regionDir, 'r.0.0.mca'), region(chunks));
  return world;
}

/** Every file under `dir`, as paths relative to it. */
function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1));
}

/** The scratch save's one region file. */
function regionBytes(world: string): Buffer {
  const folders = facts.save.folders.current[OVERWORLD];
  if (folders === undefined) throw new Error('The target has no Overworld layout.');
  return readFileSync(join(world, ...folders.region.split('/'), 'r.0.0.mca'));
}

/** The folders and files of one test: a Minecraft folder with the scratch save, and its inputs. */
function makeBase(): { files: string; minecraftDir: string; world: string } {
  base = mkdtempSync(join(tmpdir(), 'msm-e2e-copy-building-'));
  const files = join(base, 'files');
  const minecraftDir = join(base, 'minecraft');
  mkdirSync(files, { recursive: true });
  const world = makeWorld(join(minecraftDir, 'saves'));
  const litematic = writeLitematic(hut(), { dataVersion });
  if (litematic.bytes === undefined) throw new Error(JSON.stringify(litematic.problems));
  writeFileSync(join(files, 'castle.litematic'), litematic.bytes);
  writeFileSync(join(files, 'old.schematic'), oldSchematic());
  writeFileSync(join(files, 'hut.obj'), cubeObj());
  return { files, minecraftDir, world };
}

/** Launches the app with the Minecraft folder set in its settings, and a blank mod. */
async function launch(
  minecraftDir: string,
  pickFiles: readonly string[],
  aiScript?: string,
): Promise<Page> {
  const msmHome = join(base as string, 'msm-home');
  mkdirSync(msmHome, { recursive: true });
  writeFileSync(join(msmHome, 'settings.json'), JSON.stringify({ minecraftDir }));
  const projectDir = join(base as string, 'castles');
  const outDir = join(base as string, 'out');
  mkdirSync(projectDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const launched = await launchApp({
    args: WEBGL_ARGS,
    pickFiles,
    reuse: { projectDir, outDir, msmHome },
    ...(aiScript === undefined ? {} : { aiScript }),
  });
  launches.push(launched);
  await newProjectInFolder(launched.window);
  await expect(launched.window.getByTestId('toolbar-home')).toBeVisible();
  return launched.window;
}

/** Opens Copy a building from Home's tile and picks a source card. */
async function openSource(window: Page, source: string): Promise<Locator> {
  await window.getByTestId('toolbar-home').click();
  await window.getByTestId('home').getByTestId('home-tile-copy-building').click();
  const dialog = window.getByTestId('copy-building-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId(`copy-building-source-${source}`).click();
  return dialog;
}

/** Waits for the review step, then adds the building and waits for the Building Studio. */
async function addFromReview(window: Page, dialog: Locator): Promise<void> {
  const review = dialog.getByTestId('copy-building-review');
  await expect(review).toBeVisible({ timeout: 30_000 });
  await expect(review.getByTestId('copy-building-stats')).toContainText(
    'blocks (wide, high, deep)',
  );
  await review.getByTestId('copy-building-add').click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect(window.getByTestId('building-studio').first()).toBeVisible({ timeout: 30_000 });
}

// ---------------------------------------------------------------------------------------------
// The tests
// ---------------------------------------------------------------------------------------------

test('a Litematica file: review, the Building Studio, export, put it in my world and back', async () => {
  test.setTimeout(240_000);
  const { files, minecraftDir, world } = makeBase();
  const window = await launch(minecraftDir, [join(files, 'castle.litematic')]);

  // Ctrl+K finds the palette's command first.
  await window.keyboard.press('Control+k');
  const search = window.getByTestId('search-dialog');
  await expect(search).toBeVisible();
  await search.getByRole('combobox', { name: 'Search' }).fill('copy a building');
  await expect(search.getByRole('option', { selected: true })).toHaveAttribute(
    'data-testid',
    'search-row-command:copyBuilding',
    { timeout: 15_000 },
  );
  await window.keyboard.press('Escape');
  await expect(search).toBeHidden();

  // From a file, through the review step.
  const dialog = await openSource(window, 'file');
  await dialog.getByTestId('copy-building-choose-file').click();
  const review = dialog.getByTestId('copy-building-review');
  await expect(review).toBeVisible({ timeout: 30_000 });
  const change = review.getByTestId('copy-building-change').first();
  await expect(change).toContainText('fancy brick');
  await expect(change).toContainText('From another mod');
  await change.getByTestId('copy-building-use-instead').click();
  await change.getByLabel(/Use instead of/).fill('stone_bricks');
  await change.getByRole('button', { name: 'Use', exact: true }).click();
  await expect(change).toContainText('stone bricks');
  await review.getByTestId('copy-building-turn').click();
  await expect(review).toContainText('(a quarter turn)');
  await addFromReview(window, dialog);
  const studio = window.getByTestId('building-studio').first();
  await window.screenshot({ path: join(outputDir, 'copy-a-building-studio.png') });

  // Export this building: WorldEdit and Bedrock.
  const outDir = join(base as string, 'out');
  await studio.getByTestId('building-export-building-sponge-schematic').click();
  await expect.poll(() => filesUnder(outDir).some((f) => f.endsWith('.schem'))).toBe(true);
  await studio.getByTestId('building-export-building-mcstructure').click();
  await expect.poll(() => filesUnder(outDir).some((f) => f.endsWith('.mcstructure'))).toBe(true);

  // Put it in my world: straight into the scratch save, then back out.
  const regionBefore = regionBytes(world);
  await studio.getByTestId('building-put-in-world').click();
  const place = window.getByTestId('put-in-world');
  await expect(place).toBeVisible();
  // The scratch save is read first: the spot starts where its player stood.
  await expect(place.getByTestId('place-spot-x')).toHaveValue('8', { timeout: 30_000 });
  await place.getByTestId('place-spot-x').fill('16');
  await place.getByTestId('place-spot-y').fill('64');
  await place.getByTestId('place-spot-z').fill('16');
  await expect(place.getByTestId('place-spot-z')).toHaveValue('16');
  await expect(place.getByTestId('place-show-replaces')).toBeVisible({ timeout: 60_000 });
  await place.getByTestId('place-show-replaces').click();
  await expect(place.getByTestId('place-way-save')).toBeEnabled({ timeout: 30_000 });
  await place.getByTestId('place-way-save').check();
  await place.getByTestId('place-put-in').click();
  const outcome = place.getByTestId('place-outcome');
  await expect(outcome).toContainText('Put in:', { timeout: 60_000 });
  await window.screenshot({ path: join(outputDir, 'copy-a-building-placed.png') });
  await expect(outcome).toContainText('The world was backed up first as');
  expect(Buffer.compare(regionBytes(world), regionBefore)).not.toBe(0);
  await outcome.getByTestId('place-take-out').click();
  await expect(outcome).toContainText('Taken back out', { timeout: 60_000 });
  await place.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(place).toBeHidden();

  // Walk in it: Try it opens on the building.
  await studio.getByTestId('building-walk-in').click();
  await expect(window.getByTestId('tryit-view')).toBeVisible({ timeout: 30_000 });
  await window.keyboard.press('Escape');

  // Home's Convert a world tile opens its dialog.
  await window.getByTestId('toolbar-home').click();
  await window.getByTestId('home').getByTestId('home-tile-convert-world').click();
  await expect(window.getByTestId('convert-world-dialog')).toBeVisible();
});

test('an old .schematic: its unknown number named and replaced by hand', async () => {
  test.setTimeout(150_000);
  const { files, minecraftDir } = makeBase();
  const window = await launch(minecraftDir, [join(files, 'old.schematic')]);
  const dialog = await openSource(window, 'file');
  await dialog.getByTestId('copy-building-choose-file').click();
  const review = dialog.getByTestId('copy-building-review');
  await expect(review).toBeVisible({ timeout: 30_000 });
  const change = review.getByTestId('copy-building-change').first();
  await expect(change).toContainText('An old number the game no longer knows');
  await change.getByTestId('copy-building-use-instead').click();
  await change.getByLabel(/Use instead of/).fill('glass');
  await change.getByRole('button', { name: 'Use', exact: true }).click();
  await expect(change).toContainText('Your choice');
  await addFromReview(window, dialog);
});

test('a model, a box of my world, a plan by hand and the AI helper’s plan', async () => {
  test.setTimeout(240_000);
  const { files, minecraftDir } = makeBase();
  const window = await launch(
    minecraftDir,
    [join(files, 'hut.obj')],
    join(appDir, 'test', 'fixtures', 'ai', 'building-plan.script.json'),
  );

  // A model.
  let dialog = await openSource(window, 'model');
  await dialog.getByTestId('copy-building-choose-model').click();
  await addFromReview(window, dialog);

  // A box of the scratch save.
  dialog = await openSource(window, 'world');
  const select = dialog.getByTestId('copy-building-world-select');
  await expect(select.locator('option', { hasText: 'Castle' })).toHaveCount(1, {
    timeout: 30_000,
  });
  const castle = await select.locator('option', { hasText: 'Castle' }).getAttribute('value');
  await select.selectOption(castle ?? '');
  await expect(dialog.getByTestId('copy-building-spot-0')).toBeVisible({ timeout: 30_000 });
  for (const [id, value] of [
    ['copy-building-spot-0', '20'],
    ['copy-building-spot-1', '62'],
    ['copy-building-spot-2', '20'],
    ['copy-building-size-0', '5'],
    ['copy-building-size-1', '4'],
    ['copy-building-size-2', '5'],
  ] as const) {
    await dialog.getByTestId(id).fill(value);
  }
  await dialog.getByTestId('copy-building-read-box').click();
  await addFromReview(window, dialog);

  // A plan made by hand.
  dialog = await openSource(window, 'photos');
  await dialog.getByTestId('copy-building-plan-name').fill('Little house');
  await expect(dialog.getByTestId('copy-building-plan-stats')).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByTestId('copy-building-plan-next')).toBeEnabled({ timeout: 30_000 });
  await dialog.getByTestId('copy-building-plan-next').click();
  await addFromReview(window, dialog);

  // The scripted AI helper's plan from a photo.
  dialog = await openSource(window, 'photos');
  await dialog.getByTestId('copy-building-photo-input').setInputFiles({
    name: 'cottage.png',
    mimeType: 'image/png',
    buffer: rgbaPng(32, 32, () => [200, 190, 170, 255]),
  });
  await expect(dialog.getByTestId('copy-building-photo')).toHaveCount(1);
  await dialog.getByTestId('copy-building-read-photos').click();
  await expect(dialog.getByTestId('copy-building-photos-line')).toContainText(
    /reading your photos|plan is open/,
  );
  await expect(dialog.getByTestId('copy-building-plan-name')).toHaveValue('Gabled cottage', {
    timeout: 60_000,
  });
  await expect(dialog.getByTestId('copy-building-plan-next')).toBeEnabled({ timeout: 30_000 });
  await dialog.getByTestId('copy-building-plan-next').click();
  await addFromReview(window, dialog);
  await window.screenshot({ path: join(outputDir, 'copy-a-building-cottage.png') });
});
