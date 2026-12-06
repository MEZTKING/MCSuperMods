/**
 * The Game and map Studio's path (ADR 0132; plan `docs/PLAN-game-studio.md`, B737). A brand-new
 * install (`MSM_E2E_NEW_INSTALL`) opens Home; "Start a new mod" makes an empty mod by name.
 *
 * 1. Home's gallery: the lead card of Games and maps (`gallery-card-lead-game-hub`), **Make
 *    this**, opens the Studio on its catalogue of game types (the mod has no game yet): all
 *    eighteen are built, with **Make this** and no card reading "Coming soon" (B892).
 * 2. **Make this** on Lifesteal asks the game's name (`game-name-dialog`, the type's own
 *    question, its default "Lifesteal"); an empty name is refused in plain words; "Heart
 *    Thieves" makes the game in the open mod and the Studio shows it.
 * 3. The Game tab: the heading, then the sections in Lifesteal's fixed order (the live round,
 *    Hearts, When someone has no hearts left, Heart items, World and border, Players and rounds,
 *    Add something to this game), and **What it is made of** says it plays without mods.
 * 4. The round view (reduced motion: its last picture at once): Alex takes Sam's ten hearts one
 *    at a time. Starting hearts 10 to 3 plays the round again on the edited files: fewer
 *    pictures, and three hearts taken from Sam before Alex wins.
 * 5. Each of the nine tabs opened by keyboard from the tab row (arrow keys, Home and End), with
 *    its view shown and focus kept on the tab.
 * 6. Test and share, **Export as a data pack**: a zip with the game's functions and no assets,
 *    and the Problems panel lists nothing above info.
 *
 * Test ids from B731 (`catalogue-*`), B732 (`game-*`), B734 (`game-hub-share-*`) and B735
 * (`lead-game-hub`, `game-name-dialog`, `game-name-field`).
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expect, type Page, test } from 'playwright/test';
import { type LaunchedApp, launchApp, openDockTab, outputDir } from './fixtures';

const MOD_NAME = 'Heart Mod';
const GAME_NAME = 'Heart Thieves';

/** The hub's nine tabs, in the tab row's order (`HUB_TABS`). */
const TABS = [
  'game',
  'teams',
  'timers',
  'areas',
  'command-blocks',
  'map',
  'story',
  'lobby',
  'test-share',
] as const;

/** Lifesteal's Game Studio sections, in order (B732's notes). */
const LIFESTEAL_SECTIONS = [
  'game-live',
  'game-hearts',
  'game-hearts-zero',
  'game-heart-items',
  'game-border',
  'game-round',
  'game-add',
] as const;

let base: string | undefined;
let launched: LaunchedApp | undefined;
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

function readZip(path: string): Record<string, Uint8Array> {
  return unzipSync(new Uint8Array(readFileSync(path)));
}

function isCompleteZip(path: string): boolean {
  try {
    readZip(path);
    return true;
  } catch {
    return false;
  }
}

/** How many times the round's lines say "Alex took a heart from Sam." */
async function heartsTakenFromSam(window: Page): Promise<number> {
  return window
    .getByTestId('game-round-lines')
    .locator('li', { hasText: /^Alex took a heart from Sam\.$/ })
    .count();
}

test('the Game and map Studio: Home to the catalogue, Lifesteal, its sections and round, tabs by keyboard, data pack', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-game-hub-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  savedEnv.MSM_E2E_NEW_INSTALL = process.env.MSM_E2E_NEW_INSTALL;
  process.env.MSM_E2E_NEW_INSTALL = '1';

  launched = await launchApp({ reuse: folders });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  // The round view shows its last picture at once, so what it shows does not depend on timing.
  await window.emulateMedia({ reducedMotion: 'reduce' });
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await newMod.getByTestId('new-mod-name').fill(MOD_NAME);
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  const projectDir = join(folders.msmHome, 'Documents', 'MCSuperMods', MOD_NAME);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  const manifest = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    namespaces: string[];
  };
  const ns = manifest.namespaces[0] ?? '';
  expect(ns).not.toBe('');

  // 1. Home's lead card to the catalogue. -------------------------------------------------------
  await window.getByTestId('toolbar-home').click();
  const lead = home.getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText('Your mod has no game yet.');
  await expect(hub.getByTestId('game-hub-tab-game')).toHaveAttribute('aria-selected', 'true');
  const catalogue = hub.getByTestId('game-hub-catalogue');
  await expect(catalogue).toBeVisible();
  await expect(catalogue.getByTestId('catalogue-has-game')).toHaveCount(0);
  const types = catalogue.getByTestId('catalogue-types');
  await expect(types.locator('[data-testid^="catalogue-card-"]')).toHaveCount(18);
  await expect(types.locator('[data-testid^="catalogue-make-"]')).toHaveCount(18);
  await expect(catalogue.locator('[data-coming-soon="true"]')).toHaveCount(0);
  await expect(catalogue.locator('[data-testid^="catalogue-soon-"]')).toHaveCount(0);
  await expect(catalogue).not.toContainText('Coming soon');
  const card = catalogue.getByTestId('catalogue-card-lifesteal');
  await expect(card).toHaveAttribute('data-coming-soon', 'false');
  await expect(card.getByTestId('catalogue-mark-lifesteal')).toHaveText('Plays without mods');

  // 2. Make this: the game's name. ---------------------------------------------------------------
  await card.getByTestId('catalogue-make-lifesteal').click();
  const nameDialog = window.getByTestId('game-name-dialog');
  await expect(nameDialog).toBeVisible();
  await expect(nameDialog).toContainText('Make Lifesteal');
  const nameField = nameDialog.getByTestId('game-name-field');
  await expect(nameField).toHaveValue('Lifesteal');
  await nameField.fill('');
  await nameDialog.getByTestId('game-name-dialog-submit').click();
  await expect(nameDialog).toContainText('Type a name.');
  await nameField.fill(GAME_NAME);
  await nameDialog.getByTestId('game-name-dialog-submit').click();
  await expect(nameDialog).toBeHidden();
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText(`Your game: ${GAME_NAME}`, {
    timeout: 30_000,
  });
  await expect(hub.getByTestId('game-hub-catalogue')).toHaveCount(0);

  // 3. The Game tab's sections, in Lifesteal's order. --------------------------------------------
  const studio = hub.getByTestId('game-hub-game-studio');
  await expect(studio.getByTestId('game-heading')).toHaveText(GAME_NAME, { timeout: 30_000 });
  for (const id of LIFESTEAL_SECTIONS) await expect(studio.getByTestId(id)).toBeVisible();
  const order = await studio
    .locator('section[data-testid]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid') ?? ''));
  expect(order.filter((id) => (LIFESTEAL_SECTIONS as readonly string[]).includes(id))).toEqual([
    ...LIFESTEAL_SECTIONS,
  ]);
  await expect(studio.getByTestId('game-hearts-start')).toHaveValue('10');
  const madeOf = studio.getByTestId('game-made-of');
  await expect(madeOf).toHaveAttribute('data-without-mods', 'true', { timeout: 30_000 });
  await expect(madeOf.getByTestId('game-made-of-words')).toContainText('Plays without mods');

  // 4. An edit plays the round again. ------------------------------------------------------------
  const round = studio.getByTestId('game-round-view');
  await expect(round.getByTestId('game-round-player')).toHaveCount(3, { timeout: 30_000 });
  await expect(round.getByTestId('game-round-result')).toBeVisible();
  const slider = studio.getByTestId('game-round-slider');
  const framesBefore = Number(await slider.getAttribute('max'));
  // Alex knocks Sam out one heart at a time: as many times as Sam's starting hearts.
  await expect.poll(() => heartsTakenFromSam(window)).toBe(10);
  await studio.getByTestId('game-hearts-start').fill('3');
  await expect
    .poll(async () => Number(await slider.getAttribute('max')), { timeout: 30_000 })
    .toBeLessThan(framesBefore);
  await expect.poll(() => heartsTakenFromSam(window)).toBe(3);
  await expect(round.getByTestId('game-round-lines')).toContainText('Sam has no hearts left.');
  await expect(round.getByTestId('game-round-result')).toHaveText('Won by Alex.');
  await expect(round.getByTestId('game-round-line')).not.toHaveText('');
  await hub.screenshot({ path: join(outputDir, 'game-hub-path-lifesteal.png') });

  // 5. Every tab by keyboard. -------------------------------------------------------------------
  const tab = (id: string) => hub.getByTestId(`game-hub-tab-${id}`);
  await tab('game').focus();
  await expect(tab('game')).toBeFocused();
  for (const id of TABS.slice(1)) {
    await window.keyboard.press('ArrowRight');
    await expect(tab(id)).toHaveAttribute('aria-selected', 'true');
    await expect(tab(id)).toBeFocused();
    await expect(hub.getByTestId(`game-hub-tab-${id}-view`)).toBeVisible();
  }
  await window.keyboard.press('Home');
  await expect(tab('game')).toHaveAttribute('aria-selected', 'true');
  await expect(hub.getByTestId('game-hub-tab-game-view')).toBeVisible();
  await window.keyboard.press('End');
  await expect(tab('test-share')).toHaveAttribute('aria-selected', 'true');
  await expect(tab('test-share')).toBeFocused();
  const share = hub.getByTestId('game-hub-tab-test-share-view');
  await expect(share).toBeVisible();

  // 6. Export as a data pack. -------------------------------------------------------------------
  const exportRow = share.getByTestId('game-hub-share-export-data-pack');
  await expect(exportRow).toHaveAttribute('data-ready', 'true');
  await expect(exportRow.getByTestId('game-hub-share-export-data-pack-state')).toHaveText(
    'Ready: your game plays without mods.',
  );
  for (const entry of readdirSync(folders.outDir)) rmSync(join(folders.outDir, entry));
  await exportRow.getByTestId('game-hub-share-export-data-pack-button').click();
  let zipName = '';
  await expect
    .poll(
      () => {
        zipName = readdirSync(folders.outDir).find((entry) => entry.endsWith('.zip')) ?? '';
        return zipName !== '' && isCompleteZip(join(folders.outDir, zipName));
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  const files = readZip(join(folders.outDir, zipName));
  const names = Object.keys(files);
  expect(names).toContain('pack.mcmeta');
  expect(names.some((name) => name.startsWith('assets/'))).toBe(false);
  const functions = names.filter(
    (name) => name.startsWith(`data/${ns}/function/`) && name.endsWith('.mcfunction'),
  );
  expect(functions.length).toBeGreaterThan(0);
  expect(functions.some((name) => name.includes('heart_thieves'))).toBe(true);
  // Hearts are the players' own health, set by the pack's functions (no mod needed).
  const texts = functions.map((name) => strFromU8(files[name] as Uint8Array)).join('\n');
  expect(texts).toMatch(/max_health/);

  await openDockTab(window, 'problems');
  const problems = window.getByTestId('problems-panel');
  await expect(problems).toBeVisible();
  await expect(
    problems.locator(
      '[data-testid="problem-row"][data-severity="error"], [data-testid="problem-row"][data-severity="warning"]',
    ),
  ).toHaveCount(0);
  await expect(window.getByTestId('status-things-to-fix')).toHaveCount(0);
});
