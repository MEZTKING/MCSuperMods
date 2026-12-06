/**
 * Several games in one mod and the main lobby (ADR 0132 D10, D11; plan `docs/PLAN-game-studio.md`
 * section 6c, B892, after B886 and B889). A brand-new install (`MSM_E2E_NEW_INSTALL`) opens Home
 * with no mod; Try it runs under SwiftShader WebGL and the live views with reduced motion.
 *
 * 1. Spleef is made from the catalogue in a mod of its own.
 * 2. **All game types**, King of the hill's **Make this**: the name dialog asks where the game
 *    goes, **Add it to this mod** chosen by default; **Make it** makes King of the hill beside
 *    Spleef and a main lobby where players choose one, in one undo step. The hub shows the row of
 *    the mod's games and King of the hill on the Game tab, its round playing to its win.
 * 3. The Lobby tab's **The main lobby**: the Main lobby Studio lists the two games with a pad
 *    each, and its live view **The lobby, played as you edit** plays a visit: the practice players
 *    arrive, choose Spleef by walking onto its pad, play its round and are all back. Chosen to play
 *    King of the hill instead, the visit plays that game.
 * 4. King of the hill's pad moved on the view (**Choose its pad on the view**, a click on open
 *    floor): the pad is drawn where it was put, its area is saved there, and the visit plays again
 *    on the edited files and gets everyone back.
 * 5. **Watch a round** from the main lobby: Try it opens with four practice players, who choose
 *    Spleef, play its round and come back to the main lobby; closing Try it shows the main lobby
 *    again.
 * 6. Test and share, **Export as a data pack**: a zip with both games' and the main lobby's
 *    functions and no assets, and the Problems panel lists nothing above info.
 *
 * Test ids from B731 (`catalogue-*`), B732 (`game-*`), B734 (`game-hub-share-*`), B889
 * (`game-name-*`, `game-hub-games`, `game-hub-lobby-*`, `game-hub-main-lobby-studio`,
 * `main-lobby-*`) and B728 (`tryit-practice*`).
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expect, type Locator, test } from 'playwright/test';
import {
  type LaunchedApp,
  launchApp,
  makeGameTypeInNewMod,
  openDockTab,
  outputDir,
  saveMod,
} from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;

/** The visit's steps, in order (`LOBBY_PHASE_WORDS`). */
const STEPS = ['arrived', 'choosing', 'chosen', 'playing', 'played', 'back'] as const;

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
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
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

/** Every element of `kind` folder `folder` in the mod's namespace `ns`, as saved, by file. */
function saved(
  projectDir: string,
  ns: string,
  folder: string,
): Record<string, Record<string, unknown>> {
  const dir = join(projectDir, 'content', ns, folder);
  if (!existsSync(dir)) return {};
  return Object.fromEntries(
    readdirSync(dir, { recursive: true })
      .map(String)
      .filter((entry) => entry.endsWith('.json'))
      .sort()
      .map((entry) => [
        entry.replaceAll('\\', '/'),
        (JSON.parse(readFileSync(join(dir, entry), 'utf8')) as { data: Record<string, unknown> })
          .data,
      ]),
  );
}

/** The visit in the live view has played every step, `chosen` chosen, and no one is kept. */
async function expectVisitBack(view: Locator, chosen: string): Promise<void> {
  await expect(view.getByTestId('main-lobby-steps')).toBeVisible({ timeout: 60_000 });
  await expect(view.getByTestId('main-lobby-view-none')).toHaveCount(0);
  for (const step of STEPS) {
    await expect(view.getByTestId(`main-lobby-step-${step}`)).toHaveAttribute(
      'data-reached',
      'true',
      { timeout: 30_000 },
    );
  }
  await expect(view.getByTestId('main-lobby-view-stuck')).toHaveCount(0);
  // The picture shown first is the one where the game is chosen.
  await expect(view.getByTestId('main-lobby-view-now')).toHaveText(
    new RegExp(`^${chosen} was chosen\\.`),
  );
}

test('the main lobby: a second game added to a Spleef mod, its lobby, a pad moved, a visit watched, the data pack', async () => {
  test.setTimeout(360_000);
  base = mkdtempSync(join(tmpdir(), 'msm-main-lobby-'));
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
  await window.emulateMedia({ reducedMotion: 'reduce' });
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  // 1. A Spleef mod. -----------------------------------------------------------------------------
  const lead = home.getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  const catalogue = hub.getByTestId('game-hub-catalogue');
  const newMod = await makeGameTypeInNewMod(window, catalogue, 'spleef', false);
  const modName = await newMod.getByTestId('new-mod-name').inputValue();
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden({ timeout: 30_000 });
  const projectDir = join(folders.msmHome, 'Documents', 'MCSuperMods', modName);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  const manifest = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    namespaces: string[];
  };
  const ns = manifest.namespaces[0] ?? '';
  expect(ns).not.toBe('');
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText('Your game: Spleef', {
    timeout: 30_000,
  });
  await expect(hub.getByTestId('game-hub-games')).toHaveCount(0);

  // 2. King of the hill added to this mod, with a main lobby. -----------------------------------
  await hub.getByTestId('game-hub-catalogue-toggle').click();
  await expect(catalogue).toBeVisible();
  await expect(catalogue.getByTestId('catalogue-has-game')).toBeVisible();
  await catalogue.getByTestId('catalogue-make-king-of-the-hill').click();
  const nameDialog = window.getByTestId('game-name-dialog');
  await expect(nameDialog).toBeVisible();
  await expect(nameDialog).toContainText('Make King of the hill');
  await expect(nameDialog.getByTestId('game-name-where')).toBeVisible();
  await expect(nameDialog.getByTestId('game-name-add')).toBeChecked();
  await expect(nameDialog.getByTestId('game-name-new-mod')).not.toBeChecked();
  await expect(nameDialog.getByTestId('game-name-field')).toHaveValue('King of the hill');
  await expect(nameDialog.getByTestId('game-name-dialog-submit')).toHaveText('Make it');
  await nameDialog.getByTestId('game-name-dialog-submit').click();
  await expect(nameDialog).toBeHidden();
  await expect(window.getByTestId('new-mod-dialog')).toHaveCount(0);
  await expect(hub.getByTestId('game-hub-message')).toHaveText(
    'Made King of the hill beside your other game, and a main lobby where players choose one. Undo takes it all back.',
  );
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText(
    '2 games in this mod. Showing: King of the hill',
  );
  const row = hub.getByTestId('game-hub-games');
  await expect(row.getByRole('button')).toHaveText(['King of the hill', 'Spleef']);
  await expect(row.getByRole('button', { name: 'King of the hill' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(hub.getByTestId('game-hub-tab-game')).toHaveAttribute('aria-selected', 'true');
  const studio = hub.getByTestId('game-hub-game-studio');
  await expect(studio.getByTestId('game-heading')).toHaveText('King of the hill', {
    timeout: 30_000,
  });
  await expect(studio.getByTestId('game-hill')).toBeVisible();
  const round = studio.getByTestId('game-round-view');
  await expect(round.getByTestId('game-round-result')).toHaveText('Won by Alex.', {
    timeout: 60_000,
  });
  await expect(round.getByTestId('game-round-failed')).toHaveCount(0);
  // Saved: the two games and one main lobby listing both, in the mod's one namespace.
  await saveMod(window);
  expect(Object.values(saved(projectDir, ns, 'game')).map((one) => one.type)).toEqual(
    expect.arrayContaining(['spleef', 'king_of_the_hill']),
  );
  expect(Object.keys(saved(projectDir, ns, 'game'))).toHaveLength(2);
  const lobbies = Object.values(saved(projectDir, ns, 'main_lobby'));
  expect(lobbies).toHaveLength(1);
  const listed = (lobbies[0]?.games ?? []) as { game: string; pad?: string }[];
  expect(listed.map((one) => one.game)).toEqual([`${ns}:spleef`, `${ns}:king_of_the_hill`]);
  expect(listed.every((one) => typeof one.pad === 'string')).toBe(true);

  // 3. The main lobby's Studio and its live view. -----------------------------------------------
  await hub.getByTestId('game-hub-tab-lobby').click();
  const lobbyTab = hub.getByTestId('game-hub-tab-lobby-view');
  await expect(lobbyTab.getByTestId('game-hub-lobby-parts')).toBeVisible();
  await expect(lobbyTab.getByTestId('game-hub-lobby-part-main')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const lobby = lobbyTab.getByTestId('game-hub-main-lobby-studio');
  await expect(lobby).toBeVisible({ timeout: 30_000 });
  await expect(lobby.getByTestId('main-lobby-heading')).toHaveText('Main lobby');
  await expect(lobby.getByTestId('main-lobby-sentence')).toContainText(
    'choose which of your 2 games to play next',
  );
  await expect(lobby.getByTestId('main-lobby-game-0-title')).toHaveText('1. Spleef');
  await expect(lobby.getByTestId('main-lobby-game-1-title')).toHaveText('2. King of the hill');
  const view = lobby.getByTestId('main-lobby-view');
  await expectVisitBack(view, 'Spleef');
  const pad = (game: string) =>
    view.locator(`[data-testid="main-lobby-scene-pad"][data-game="${game}"]`);
  await expect(pad('Spleef')).toHaveCount(1);
  await expect(pad('King of the hill')).toHaveCount(1);
  // Chosen to play King of the hill, the visit plays that game.
  const pick = lobby.getByTestId('main-lobby-pick');
  await pick.selectOption('2');
  await expectVisitBack(view, 'King of the hill');
  await pick.selectOption('1');
  await expectVisitBack(view, 'Spleef');
  await hub.screenshot({ path: join(outputDir, 'main-lobby-path-studio.png') });

  // 4. King of the hill's pad moved on the view. ------------------------------------------------
  const padAt = async (game: string) => [
    Number(await pad(game).getAttribute('data-x')),
    Number(await pad(game).getAttribute('data-z')),
  ];
  const [padX, padZ] = await padAt('King of the hill');
  const spleefPad = await padAt('Spleef');
  await lobby.getByTestId('main-lobby-game-1-pick-pad').click();
  await expect(lobby.getByTestId('main-lobby-game-1-pick-pad')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(lobby.getByTestId('main-lobby-picking')).toContainText(
    'Click an area on the view to make it King of the hill’s pad',
  );
  const scene = view.getByTestId('main-lobby-scene');
  await expect(scene).toHaveAttribute('data-picking', 'true');
  const box = await scene.boundingBox();
  if (box === null) throw new Error('The main lobby view is not shown.');
  // Open floor in the scene's lower left, away from the pads and the spawn.
  await scene.click({ position: { x: box.width * 0.15, y: box.height * 0.85 } });
  await expect(lobby.getByTestId('main-lobby-message')).toHaveText('King of the hill’s pad moved.');
  await expect(lobby.getByTestId('main-lobby-picking')).toHaveCount(0);
  await expect(scene).toHaveAttribute('data-picking', 'false');
  await expect.poll(() => padAt('King of the hill')).not.toEqual([padX, padZ]);
  const [movedX, movedZ] = await padAt('King of the hill');
  expect(movedX).toBeLessThan(padX as number);
  expect(movedZ).toBeGreaterThan(padZ as number);
  expect(await padAt('Spleef')).toEqual(spleefPad);
  // The visit plays again on the edited files.
  await expectVisitBack(view, 'Spleef');
  await saveMod(window);
  const kothPadId = listed[1]?.pad ?? '';
  const padFile = `${kothPadId.slice(kothPadId.indexOf(':') + 1)}.json`;
  const padArea = saved(projectDir, ns, 'area')[padFile] as { from: number[]; to: number[] };
  expect(padArea, padFile).toBeDefined();
  expect(Math.min(padArea.from[0] as number, padArea.to[0] as number)).toBe(movedX);
  expect(Math.min(padArea.from[2] as number, padArea.to[2] as number)).toBe(movedZ);
  await hub.screenshot({ path: join(outputDir, 'main-lobby-path-pad.png') });

  // 5. Watch a round from the main lobby in Try it. ---------------------------------------------
  await lobby.getByTestId('main-lobby-watch').click();
  const tryIt = window.getByTestId('tryit-view');
  await expect(tryIt).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('game-hub')).toHaveCount(0);
  const card = window.getByTestId('tryit-card');
  if (await card.isVisible()) await window.getByTestId('tryit-card-close').click();
  const practice = tryIt.getByTestId('tryit-practice');
  await expect(practice).toBeVisible({ timeout: 30_000 });
  await expect(practice.getByTestId('tryit-practice-row')).toHaveCount(5, { timeout: 60_000 });
  for (const name of ['Ann', 'Sam', 'Kim', 'Lee']) {
    await expect(practice).toContainText(name);
  }
  const log = tryIt.getByTestId('tryit-log');
  await expect(log).toContainText('Next game: Spleef.', { timeout: 90_000 });
  await expect(log).toContainText('Back in Main lobby.', { timeout: 90_000 });
  await tryIt.screenshot({ path: join(outputDir, 'main-lobby-path-watch.png') });
  await window.keyboard.press('F6');
  await expect(tryIt).toBeHidden();
  await expect(window.getByTestId('game-hub')).toBeVisible({ timeout: 30_000 });
  await expect(hub.getByTestId('game-hub-tab-lobby')).toHaveAttribute('aria-selected', 'true');
  await expect(hub.getByTestId('game-hub-main-lobby-studio')).toBeVisible({ timeout: 30_000 });

  // 6. Export as a data pack. -------------------------------------------------------------------
  await hub.getByTestId('game-hub-tab-test-share').click();
  const share = hub.getByTestId('game-hub-tab-test-share-view');
  const exportRow = share.getByTestId('game-hub-share-export-data-pack');
  await expect(exportRow).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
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
  for (const part of [
    'msm_games/game/spleef/',
    'msm_games/game/king_of_the_hill/',
    'msm_games/main_lobby/',
  ]) {
    expect(
      functions.some((name) => name.includes(part)),
      part,
    ).toBe(true);
  }
  // Each game is chosen and released by the main lobby.
  const texts = functions.map((name) => strFromU8(files[name] as Uint8Array)).join('\n');
  expect(texts).toContain(`function ${ns}:msm_games/game/king_of_the_hill/choose`);
  expect(texts).toContain(`function ${ns}:msm_games/game/spleef/release`);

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
