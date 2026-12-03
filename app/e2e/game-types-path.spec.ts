/**
 * The game types' path (ADR 0132; plan `docs/PLAN-game-studio.md`, B737). A brand-new install
 * (`MSM_E2E_NEW_INSTALL`) opens Home with no mod. Try it runs under SwiftShader WebGL.
 *
 * 1. Home's lead card opens the Game and map Studio's catalogue with no mod open: Lifesteal,
 *    Manhunt, Bed Wars-style and Spleef are built (Make this, no "Coming soon") and each card's
 *    pill says "Plays without mods", never "Needs MSM's mod".
 * 2. Each of the four is made with **Make this**: the first with no mod open, the others from
 *    **All game types** while a mod holds a game (one game per mod, ADR 0132 D2), so each asks a
 *    new mod's name. The Studio then shows the new game, and its **What it is made of** says
 *    "Plays without mods" from the game's own lowered files.
 * 3. Spleef, Test and share, **Watch a round**: Try it opens over the Studio with the game's
 *    panel and its practice players, ready to watch a round (B735 opens Try it only; no round
 *    starts by itself). Closing Try it shows the Studio again.
 *
 * Test ids from B731 (`catalogue-*`), B732 (`game-made-of`), B734 (`game-hub-share-*`), B735
 * (`lead-game-hub`) and B728 (`tryit-practice*`).
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'playwright/test';
import { type LaunchedApp, launchApp, outputDir } from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;

/** The four community game types (B733), in the catalogue's order. */
const TYPES = ['lifesteal', 'manhunt', 'bed-wars', 'spleef'] as const;

/** Each type's `type` in the saved `msm:game`. */
const GAME_TYPE_VALUES: Readonly<Record<(typeof TYPES)[number], string>> = {
  lifesteal: 'lifesteal',
  manhunt: 'manhunt',
  'bed-wars': 'bed_wars',
  spleef: 'spleef',
};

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

test('game types: the four play without mods, and Watch a round opens Try it for Spleef', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-game-types-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  savedEnv.MSM_E2E_NEW_INSTALL = process.env.MSM_E2E_NEW_INSTALL;
  process.env.MSM_E2E_NEW_INSTALL = '1';

  launched = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  // 1. The catalogue with no mod: the four types and their pills. --------------------------------
  const lead = home.getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText('Your mod has no game yet.');
  const catalogue = hub.getByTestId('game-hub-catalogue');
  await expect(catalogue).toBeVisible();
  for (const id of TYPES) {
    const card = catalogue.getByTestId(`catalogue-card-${id}`);
    await expect(card).toHaveAttribute('data-coming-soon', 'false');
    await expect(card.getByTestId(`catalogue-soon-${id}`)).toHaveCount(0);
    await expect(card.getByTestId(`catalogue-make-${id}`)).toBeVisible();
    const mark = card.getByTestId(`catalogue-mark-${id}`);
    await expect(mark).toHaveAttribute('data-mark', 'without-mods');
    await expect(mark).toHaveText('Plays without mods');
    await expect(card).not.toContainText('Needs MSM’s mod');
  }

  // 2. Each type made in a mod of its own. -------------------------------------------------------
  const madeMods: string[] = [];
  for (const [index, id] of TYPES.entries()) {
    if (index > 0) {
      await hub.getByTestId('game-hub-catalogue-toggle').click();
      await expect(catalogue).toBeVisible();
      await expect(catalogue.getByTestId('catalogue-has-game')).toBeVisible();
    }
    await catalogue.getByTestId(`catalogue-make-${id}`).click();
    // No mod, or a mod with a game already: a new mod named for the game.
    const newMod = window.getByTestId('new-mod-dialog');
    await expect(newMod).toBeVisible();
    await expect(window.getByTestId('game-name-dialog')).toHaveCount(0);
    const name = await newMod.getByTestId('new-mod-name').inputValue();
    expect(name).not.toBe('');
    expect(madeMods).not.toContain(name);
    await newMod.getByTestId('new-mod-dialog-submit').click();
    await expect(newMod).toBeHidden({ timeout: 30_000 });
    const projectDir = join(folders.msmHome, 'Documents', 'MCSuperMods', name);
    await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
    madeMods.push(name);

    await expect(hub).toBeVisible({ timeout: 30_000 });
    await expect(hub.getByTestId('game-hub-tab-game')).toHaveAttribute('aria-selected', 'true');
    await expect(hub.getByTestId('game-hub-game-name')).toHaveText(/^Your game: /, {
      timeout: 30_000,
    });
    const studio = hub.getByTestId('game-hub-game-studio');
    // Known (B737's report): a game made in a new mod opens the Game tab with nothing selected
    // today (`openWith` clears the selection after the hub selected the game), so the tab offers
    // Back to my game; drop the click once the hub selects the game itself.
    const heading = studio.getByTestId('game-heading');
    const back = hub.getByTestId('game-hub-back-to-game');
    await expect(heading.or(back)).toBeVisible({ timeout: 30_000 });
    if (await back.isVisible()) await back.click();
    await expect(heading).toBeVisible();
    const madeOf = studio.getByTestId('game-made-of');
    await expect(madeOf).toHaveAttribute('data-without-mods', 'true', { timeout: 30_000 });
    await expect(madeOf.getByTestId('game-made-of-words')).toContainText('Plays without mods');
    await expect(madeOf.getByTestId('game-made-of-words')).not.toContainText('Needs MSM’s mod');
    // The mod holds one game, of the type picked.
    const manifest = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
      namespaces: string[];
    };
    const ns = manifest.namespaces[0] ?? '';
    const gameDir = join(projectDir, 'content', ns, 'game');
    await expect.poll(() => existsSync(gameDir)).toBe(true);
    const games = readdirSync(gameDir).filter((entry) => entry.endsWith('.json'));
    expect(games).toHaveLength(1);
    const game = JSON.parse(readFileSync(join(gameDir, games[0] as string), 'utf8')) as {
      data: { type: string };
    };
    expect(game.data.type).toBe(GAME_TYPE_VALUES[id]);
  }

  // 3. Spleef: Watch a round opens Try it. -------------------------------------------------------
  const gameName = ((await hub.getByTestId('game-hub-game-name').textContent()) ?? '').replace(
    'Your game: ',
    '',
  );
  await hub.getByTestId('game-hub-tab-test-share').click();
  const share = hub.getByTestId('game-hub-tab-test-share-view');
  const watchRow = share.getByTestId('game-hub-share-watch-round');
  await expect(watchRow).toHaveAttribute('data-ready', 'true');
  await expect(watchRow.getByTestId('game-hub-share-watch-round-state')).toHaveText(
    `Ready to play a round of ${gameName}.`,
  );
  await watchRow.getByTestId('game-hub-share-watch-round-button').click();

  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible({ timeout: 30_000 });
  // Try it covers the Studio while it is open.
  await expect(window.getByTestId('game-hub')).toHaveCount(0);
  const state = window.getByTestId('tryit-state');
  await expect(state).toHaveAttribute('data-blocks', /\d+/, { timeout: 30_000 });
  const card = window.getByTestId('tryit-card');
  if (await card.isVisible()) await window.getByTestId('tryit-card-close').click();
  const games = window.getByTestId('tryit-games');
  await expect(games).toBeVisible({ timeout: 30_000 });
  const practice = games.getByTestId('tryit-practice');
  await expect(practice).toBeVisible();
  await expect(practice.getByTestId('tryit-practice-add')).toBeEnabled();
  // Spleef has a practice round to watch; none has started yet.
  await expect(practice.getByTestId('tryit-practice-watch')).toBeVisible();
  await expect(practice.getByTestId('tryit-practice-round')).toHaveCount(0);
  await view.screenshot({ path: join(outputDir, 'game-types-path-spleef.png') });

  await window.keyboard.press('F6');
  await expect(view).toBeHidden();
  await expect(window.getByTestId('game-hub')).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('game-hub-game-name')).toHaveText(`Your game: ${gameName}`);
});
