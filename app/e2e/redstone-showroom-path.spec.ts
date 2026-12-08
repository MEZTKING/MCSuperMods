/**
 * The Redstone showroom's path (ADR 0138, ADR 0132 D13; plan `docs/PLAN-game-studio.md` section
 * 6d, B910, after B907 and B911). Try it runs under SwiftShader WebGL.
 *
 * 1. A mod with a small building (a stone floor with a lamp on it) is open. Help > **Redstone
 *    showroom…** shows the showroom over the editor: its seven groups and 29 cards, one clip
 *    playing at a time; a card's picture pressed plays that card's clip (the picture changes as
 *    it runs).
 * 2. **See how it works** on Lever and lamp: the detail runs the contraption; **Switch the lever**
 *    pressed lights the lamp.
 * 3. **Put it in a building** from the detail: the mod's building picked, its corner put at 1, 1,
 *    1; **Put it here** puts it in as one undo step and the saved building holds the lever and
 *    the lamp on the contraption's floor. **See it in Try it** opens Try it on that building.
 * 4. The palette's **Redstone showroom…** opens it again; **Open in Try it** on Doorbell: Try it
 *    plays the contraption under the banner that says it is not part of the mod, and the mod is
 *    unchanged (no new element, its files as they were); **Back to my mod** takes the banner away.
 * 5. A brand-new install's Home: the row **Learn** with the showroom's card first; **Open the
 *    showroom** opens it, where **Put it in a building** with no mod open offers **Start a new
 *    mod with it**.
 *
 * Test ids from B907 (`redstone-showroom`, `redstone-groups`, `redstone-group-<group>`,
 * `redstone-card-<id>`, `redstone-picture-<id>`, `redstone-clip-<id>`, `redstone-see-<id>`,
 * `redstone-use-<x>-<y>-<z>`, `redstone-detail-*`, `redstone-put-*`), B911
 * (`toolbar-help-redstone-showroom`, `home-learn`, `home-learn-showroom`,
 * `home-learn-showroom-open`, `command-redstoneShowroom`, `tryit-example`,
 * `tryit-example-words`, `tryit-example-leave`) and B904 (`tryit-*`).
 */

import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, outputDir, saveMod, toolbarMenu } from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
const NAMESPACE = 'msm_examples';
const CASTLE_ID = `${NAMESPACE}:castle`;
const LEVER_AND_LAMP = 'redstone_lever_and_lamp';
const DOORBELL = 'redstone_doorbell';
/** The showroom's seven groups, in order (`REDSTONE_SHOWROOM_GROUPS`). */
const GROUP_COUNT = 7;
const CARD_COUNT = 29;

/** A building of the mod: a 3 by 2 by 3 stone floor with a lamp on it (as B907's unit test). */
const CASTLE = {
  blocks: [
    [0, 0, 0, 0],
    [1, 0, 0, 0],
    [2, 0, 0, 0],
    [0, 0, 1, 0],
    [1, 0, 1, 0],
    [2, 0, 1, 0],
    [0, 0, 2, 0],
    [1, 0, 2, 0],
    [2, 0, 2, 0],
    [1, 1, 1, 1],
  ],
  palette: ['minecraft:stone', 'minecraft:redstone_lamp[lit=false]'],
  size: [3, 2, 3],
};

let base: string | undefined;
const launches: LaunchedApp[] = [];
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** Every file of the mod's `content/` folder, by path, as text. */
function contentFiles(projectDir: string): Record<string, string> {
  const content = join(projectDir, 'content');
  const out: Record<string, string> = {};
  for (const entry of readdirSync(content, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    out[path.slice(content.length + 1)] = readFileSync(path, 'utf8');
  }
  return out;
}

/** The block at a place of a saved structure template, by its palette entry. */
function blockAt(
  data: { palette: string[]; blocks: number[][] },
  x: number,
  y: number,
  z: number,
): string | undefined {
  const tuple = data.blocks.find((one) => one[0] === x && one[1] === y && one[2] === z);
  return tuple === undefined ? undefined : data.palette[tuple[3] as number];
}

/** Help > **Redstone showroom…** (B911). */
async function openShowroomFromHelp(window: Page): Promise<Locator> {
  await window.getByTestId('toolbar-help').click();
  const entry = window.getByTestId('toolbar-help-redstone-showroom');
  await expect(entry).toHaveText('Redstone showroom…');
  await entry.click();
  const showroom = window.getByTestId('redstone-showroom');
  await expect(showroom).toBeVisible({ timeout: 30_000 });
  return showroom;
}

/** The palette's **Redstone showroom…** (B911). */
async function openShowroomFromPalette(window: Page): Promise<Locator> {
  await window.keyboard.press('Control+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill('redstone showroom');
  await palette.getByTestId('command-redstoneShowroom').click();
  await expect(palette).toBeHidden();
  const showroom = window.getByTestId('redstone-showroom');
  await expect(showroom).toBeVisible({ timeout: 30_000 });
  return showroom;
}

/** The detail's readout (`redstone-detail-state`). */
async function detailReadout(
  showroom: Locator,
): Promise<{ tick: number; blocks: Record<string, string>; strengths: Record<string, number> }> {
  return JSON.parse((await showroom.getByTestId('redstone-detail-state').textContent()) ?? '{}');
}

test('Help > Redstone showroom: a clip, the detail, Put it in a building, See it and Open in Try it', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-showroom-'));
  const folders = {
    projectDir: join(base, 'castle'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  // A mod of the examples' namespace with one building of its own, the Castle.
  cpSync(
    join(appDir, '..', 'examples', 'redstone', 'lever_and_lamp', 'msm.project.json'),
    join(folders.projectDir, 'msm.project.json'),
  );
  const structureDir = join(folders.projectDir, 'content', NAMESPACE, 'structure');
  mkdirSync(structureDir, { recursive: true });
  const castleFile = join(structureDir, 'castle.json');
  writeFileSync(
    castleFile,
    `${JSON.stringify(
      {
        data: CASTLE,
        formatVersion: 1,
        id: CASTLE_ID,
        kind: 'minecraft:structure_template',
        meta: { createdAt: '2026-12-06T00:00:00.000Z' },
      },
      null,
      2,
    )}\n`,
  );
  const launched = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${CASTLE_ID}`)).toBeVisible();
  const rows = window.locator('[data-testid^="element-row-"]');
  const rowsBefore = await rows.count();

  // 1. Help > Redstone showroom…: the groups, the cards, one clip at a time. --------------------
  const showroom = await openShowroomFromHelp(window);
  await expect(showroom.getByTestId('redstone-showroom-intro')).toContainText(
    'See how redstone works.',
  );
  await expect(showroom.locator('[data-testid^="redstone-group-"]')).toHaveCount(GROUP_COUNT);
  await expect(showroom.locator('[data-testid^="redstone-card-"]')).toHaveCount(CARD_COUNT);
  await expect(showroom.locator('[data-testid^="redstone-clip-"]')).toHaveCount(1);
  // The card's picture pressed plays its clip, and only that one.
  const picture = showroom.getByTestId(`redstone-picture-${LEVER_AND_LAMP}`);
  await picture.scrollIntoViewIfNeeded();
  if ((await picture.getAttribute('data-live')) !== 'true') await picture.click();
  await expect(picture).toHaveAttribute('data-live', 'true');
  await expect(picture).toHaveAttribute('aria-pressed', 'true');
  await expect(showroom.locator('[data-live="true"]')).toHaveCount(1);
  const clip = showroom.getByTestId(`redstone-clip-${LEVER_AND_LAMP}`);
  await expect(clip).toBeVisible();
  // It runs: the picture changes as the lever switches and the lamp lights and goes out.
  const first = await clip.innerHTML();
  await expect.poll(() => clip.innerHTML(), { timeout: 15_000 }).not.toBe(first);

  // 2. The detail, pressed. ----------------------------------------------------------------------
  await showroom.getByTestId(`redstone-see-${LEVER_AND_LAMP}`).click();
  const detail = showroom.getByTestId('redstone-detail');
  await expect(detail.getByTestId('redstone-detail-view')).toBeVisible({ timeout: 30_000 });
  // Held by Step one tick, so the press is what lights the lamp. The run's own first step
  // switches the lever on at tick 0 (Run it again plays it at once), so the lever is first taken
  // by hand and left off: the first press hands the run to the user and drops its steps.
  await detail.getByTestId('redstone-detail-again').click();
  const step = detail.getByTestId('redstone-detail-step');
  await step.click();
  await expect(detail.getByTestId('redstone-detail-play')).toHaveText('Play');
  const lever = detail.getByTestId('redstone-use-0-1-0');
  if ((await lever.textContent()) === 'Switch the lever (off)') {
    await lever.click();
    await expect(lever).toHaveText('Switch the lever (on)');
  }
  await lever.click();
  await expect(lever).toHaveText('Switch the lever (off)');
  // The lamp goes out two redstone ticks (four game ticks) after its signal; then it stays out.
  for (let i = 0; i < 8; i++) {
    if ((await detailReadout(showroom)).blocks['1,1,0']?.includes('lit=false')) break;
    await step.click();
  }
  for (let i = 0; i < 3; i++) await step.click();
  await expect(lever).toHaveText('Switch the lever (off)');
  expect((await detailReadout(showroom)).blocks['1,1,0']).toContain('lit=false');
  await lever.click();
  await step.click();
  await expect(lever).toHaveText('Switch the lever (on)');
  await expect
    .poll(async () => (await detailReadout(showroom)).blocks['1,1,0'])
    .toContain('lit=true');
  await expect(detail.getByTestId('redstone-detail-lines')).toContainText(/lever/i);

  // 3. Put it in a building: the Castle, corner at 1, 1, 1. --------------------------------------
  await detail.getByTestId('redstone-detail-put').click();
  const put = showroom.getByTestId('redstone-put');
  await expect(put).toBeVisible();
  await put.getByTestId('redstone-put-building').selectOption(CASTLE_ID);
  for (const axis of ['x', 'y', 'z']) await put.getByTestId(`redstone-put-place-${axis}`).fill('1');
  const confirm = put.getByTestId('redstone-put-confirm');
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(put.getByTestId('redstone-put-done')).toBeVisible();
  await expect(put.getByTestId('redstone-put-try')).toBeVisible();
  await saveMod(window);
  const castle = JSON.parse(readFileSync(castleFile, 'utf8')) as {
    data: { palette: string[]; blocks: number[][]; size: number[] };
  };
  // The contraption's floor at y 1, its lever and lamp at y 2; the castle grew to hold it.
  expect(castle.data.size).toEqual([3, 3, 3]);
  expect(blockAt(castle.data, 1, 1, 1)).toBe('minecraft:smooth_stone');
  expect(blockAt(castle.data, 1, 2, 1)).toMatch(/^minecraft:lever\[/);
  expect(blockAt(castle.data, 2, 2, 1)).toBe('minecraft:redstone_lamp[lit=false]');
  expect(blockAt(castle.data, 0, 0, 0)).toBe('minecraft:stone');

  // See it in Try it: Try it on the Castle (B911's ground for a plain building).
  await put.getByTestId('redstone-put-try').click();
  const state = window.getByTestId('tryit-state');
  await expect(window.getByTestId('tryit-view')).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(async () => Number(await state.getAttribute('data-blocks')), { timeout: 30_000 })
    .toBeGreaterThan(0);
  mkdirSync(outputDir, { recursive: true });
  await window.getByTestId('tryit-view').screenshot({
    path: join(outputDir, 'redstone-showroom-path-castle.png'),
  });

  // 4. The palette, then Open in Try it on Doorbell: played without changing the mod. ------------
  const savedFiles = contentFiles(folders.projectDir);
  await openShowroomFromPalette(window);
  const back = showroom.getByTestId('redstone-back');
  if (await back.isVisible()) await back.click();
  await showroom.getByTestId(`redstone-see-${DOORBELL}`).click();
  await expect(showroom.getByTestId('redstone-detail-view')).toBeVisible({ timeout: 30_000 });
  await expect(showroom.getByTestId('redstone-detail-map')).toBeVisible();
  await showroom.getByTestId('redstone-detail-tryit').click();
  await expect(window.getByTestId('tryit-view')).toBeVisible({ timeout: 30_000 });
  // The banner: the showroom's contraption, not part of the mod.
  const banner = window.getByTestId('tryit-example');
  await expect(banner).toBeVisible({ timeout: 30_000 });
  await expect(banner.getByTestId('tryit-example-words')).toHaveText(
    'This is the showroom’s contraption, not part of your mod. Put it in a building to keep it.',
  );
  await expect
    .poll(async () => Number(await state.getAttribute('data-blocks')), { timeout: 30_000 })
    .toBeGreaterThan(0);
  // It plays: the clock runs.
  const tick = Number(await state.getAttribute('data-tick'));
  await expect
    .poll(async () => Number(await state.getAttribute('data-tick')), { timeout: 15_000 })
    .toBeGreaterThan(tick);
  // The mod is unchanged: no new element, the files as saved.
  await expect(rows).toHaveCount(rowsBefore);
  expect(contentFiles(folders.projectDir)).toEqual(savedFiles);
  // Back to my mod: the banner goes.
  const leave = banner.getByTestId('tryit-example-leave');
  await expect(leave).toHaveText('Back to my mod');
  await leave.click();
  await expect(banner).toHaveCount(0);
  await expect(rows).toHaveCount(rowsBefore);
});

test('Home’s Learn row opens the showroom; with no mod, Put it in a building offers a new mod', async () => {
  base = mkdtempSync(join(tmpdir(), 'msm-showroom-learn-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  savedEnv.MSM_E2E_NEW_INSTALL = process.env.MSM_E2E_NEW_INSTALL;
  process.env.MSM_E2E_NEW_INSTALL = '1';
  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  // The row Learn, the showroom's card first.
  const learn = home.getByTestId('home-learn');
  await expect(learn).toBeVisible({ timeout: 30_000 });
  await expect(learn.getByRole('heading', { name: 'Learn' })).toBeVisible();
  const firstCard = learn.getByRole('listitem').first();
  await expect(firstCard).toHaveAttribute('data-testid', 'home-learn-showroom');
  await expect(firstCard).toContainText('Redstone showroom');
  const open = firstCard.getByTestId('home-learn-showroom-open');
  await expect(open).toHaveText('Open the showroom');
  await open.click();
  const showroom = window.getByTestId('redstone-showroom');
  await expect(showroom).toBeVisible({ timeout: 30_000 });
  await expect(showroom.locator('[data-testid^="redstone-card-"]')).toHaveCount(CARD_COUNT);

  // No mod open: Put it in a building offers Start a new mod with it.
  await showroom.getByTestId(`redstone-put-${LEVER_AND_LAMP}`).click();
  const put = showroom.getByTestId('redstone-put');
  await expect(put.getByTestId('redstone-put-no-mod')).toHaveText(
    'No mod is open. Start a new mod with this contraption as its first building, then add more to it.',
  );
  await expect(put.getByTestId('redstone-put-new-mod')).toHaveText('Start a new mod with it');
  await put.getByTestId('redstone-put-cancel').click();
  await expect(put).toHaveCount(0);

  // Closing the showroom goes back to Home.
  await showroom.getByTestId('redstone-showroom-close').click();
  await expect(showroom).toHaveCount(0);
  await expect(home).toBeVisible();
});
