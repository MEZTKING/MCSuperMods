/**
 * Batch 2's game types (ADR 0132; plan `docs/PLAN-game-studio.md`, B749 part 2, after B745 to
 * B748). A brand-new install (`MSM_E2E_NEW_INSTALL`) opens Home with no mod; the round views run
 * with reduced motion, so each shows its last picture at once.
 *
 * 1. The catalogue with no mod: Sky battles, Survival games, UHC, TNT run, Parkour, Murder
 *    mystery, Hide and seek and Build battle are built (Make this, no "Coming soon"), each pill
 *    "Plays without mods", never "Needs MSM's mod".
 * 2. Each is made with **Make this** in a mod of its own (the first with no mod open, the others
 *    from **All game types**, one game per mod): the saved `msm:game` is of the type picked, its
 *    own section is in the Game tab, **What it is made of** says "Plays without mods", and its
 *    round view plays a practice round on the game's own lowered files to its end.
 * 3. The lobby's team areas (B745): in a Bed Wars-style game, two areas made on the Areas tab and
 *    set beside the lobby, the Lobby tab's teams picked by walking with a team area each; the
 *    lobby's view shows the practice players walked into the areas and on those areas' teams,
 *    and the Game tab's round view starts from the lobby with the players walking into their
 *    teams' areas.
 *
 * Test ids from B731 (`catalogue-*`), B732 (`game-*`), B745 (`game-lobby-*`) and B746 to B748
 * (the new sections).
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { type LaunchedApp, launchApp, outputDir, saveMod } from './fixtures';

/**
 * Batch 2's eight types: the saved `type`, one section of their own and how their practice round
 * ends (the round scripts of B746 to B748, played on the starters' own files).
 */
const TYPES = [
  { id: 'sky-battles', type: 'sky_battles', section: 'game-start-spots', won: 'Won by Alex.' },
  {
    id: 'survival-games',
    type: 'survival_games',
    section: 'game-loot-refill',
    won: 'Won by Kai.',
  },
  { id: 'uhc', type: 'uhc', section: 'game-healing', won: 'Won by Alex.' },
  { id: 'tnt-run', type: 'tnt_run', section: 'game-vanishing-floor', won: 'Won by Alex.' },
  { id: 'parkour', type: 'parkour', section: 'game-checkpoints', won: 'Won by Alex.' },
  {
    id: 'murder-mystery',
    type: 'murder_mystery',
    section: 'game-secret-roles',
    // The detective shoots the murderer, and the innocents win with the detective (B753).
    won: 'Won by Alex, Sam and Ann.',
  },
  {
    id: 'hide-and-seek',
    type: 'hide_and_seek',
    section: 'game-disguise-map',
    // Every hider is found and seeks too, so the seekers, all three, win.
    won: 'Won by Alex, Sam and Kai.',
  },
  { id: 'build-battle', type: 'build_battle', section: 'game-plots-map', won: 'Won by Alex.' },
] as const;

/** The chat colours red and blue, as the scenes draw a team's players. */
const RED = '#ff5555';
const BLUE = '#5555ff';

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

/** A new install with Home shown, reduced motion on. */
async function start(prefix: string): Promise<{ window: Page; msmHome: string }> {
  base = mkdtempSync(join(tmpdir(), prefix));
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
  await window.emulateMedia({ reducedMotion: 'reduce' });
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  await expect(window.getByTestId('home')).toBeVisible();
  return { window, msmHome: folders.msmHome };
}

/** Makes `id` from the catalogue in a new mod of its own; returns the mod's folder. */
async function makeInOwnMod(
  window: Page,
  hub: Locator,
  msmHome: string,
  id: string,
  first: boolean,
): Promise<string> {
  const catalogue = hub.getByTestId('game-hub-catalogue');
  if (!first) {
    await hub.getByTestId('game-hub-catalogue-toggle').click();
    await expect(catalogue).toBeVisible();
    await expect(catalogue.getByTestId('catalogue-has-game')).toBeVisible();
  }
  await catalogue.getByTestId(`catalogue-make-${id}`).click();
  const newMod = window.getByTestId('new-mod-dialog');
  await expect(newMod).toBeVisible();
  await expect(window.getByTestId('game-name-dialog')).toHaveCount(0);
  const name = await newMod.getByTestId('new-mod-name').inputValue();
  expect(name).not.toBe('');
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden({ timeout: 30_000 });
  const projectDir = join(msmHome, 'Documents', 'MCSuperMods', name);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await expect(hub.getByTestId('game-hub-tab-game')).toHaveAttribute('aria-selected', 'true');
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText(/^Your game: /, {
    timeout: 30_000,
  });
  return projectDir;
}

/** The one `msm:game` of the mod in `projectDir`, as saved. */
function savedGame(projectDir: string): { id: string; ns: string; data: Record<string, unknown> } {
  const manifest = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    namespaces: string[];
  };
  const ns = manifest.namespaces[0] ?? '';
  const gameDir = join(projectDir, 'content', ns, 'game');
  const games = readdirSync(gameDir).filter((entry) => entry.endsWith('.json'));
  expect(games).toHaveLength(1);
  const file = games[0] as string;
  const game = JSON.parse(readFileSync(join(gameDir, file), 'utf8')) as {
    data: Record<string, unknown>;
  };
  return { id: `${ns}:${file.replace(/\.json$/, '')}`, ns, data: game.data };
}

test('game types 2: the eight play without mods, each made in its own mod with its round playing', async () => {
  test.setTimeout(480_000);
  const { window, msmHome } = await start('msm-game-types-2-');
  const home = window.getByTestId('home');

  // 1. The catalogue with no mod: the eight and their pills. -------------------------------------
  const lead = home.getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText('Your mod has no game yet.');
  const catalogue = hub.getByTestId('game-hub-catalogue');
  await expect(catalogue).toBeVisible();
  for (const { id } of TYPES) {
    const card = catalogue.getByTestId(`catalogue-card-${id}`);
    await expect(card).toHaveAttribute('data-coming-soon', 'false');
    await expect(card.getByTestId(`catalogue-soon-${id}`)).toHaveCount(0);
    await expect(card.getByTestId(`catalogue-make-${id}`)).toBeVisible();
    const mark = card.getByTestId(`catalogue-mark-${id}`);
    await expect(mark).toHaveAttribute('data-mark', 'without-mods');
    await expect(mark).toHaveText('Plays without mods');
    await expect(card).not.toContainText('Needs MSM’s mod');
  }

  // 2. Each made in a mod of its own, its round played. ------------------------------------------
  const made: string[] = [];
  for (const [index, entry] of TYPES.entries()) {
    const projectDir = await makeInOwnMod(window, hub, msmHome, entry.id, index === 0);
    expect(made).not.toContain(projectDir);
    made.push(projectDir);
    const studio = hub.getByTestId('game-hub-game-studio');
    await expect(studio.getByTestId('game-heading')).toBeVisible({ timeout: 30_000 });
    await expect(studio.getByTestId(entry.section)).toBeVisible();
    const madeOf = studio.getByTestId('game-made-of');
    await expect(madeOf).toHaveAttribute('data-without-mods', 'true', { timeout: 30_000 });
    await expect(madeOf.getByTestId('game-made-of-words')).toContainText('Plays without mods');
    await expect(madeOf.getByTestId('game-made-of-words')).not.toContainText('Needs MSM’s mod');
    await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
    await expect.poll(() => savedGame(projectDir).data.type).toBe(entry.type);

    // The round view plays a practice round to its end.
    const round = studio.getByTestId('game-round-view');
    await expect(round.getByTestId('game-round-result')).toBeVisible({ timeout: 60_000 });
    await expect(round.getByTestId('game-round-failed')).toHaveCount(0);
    await expect(round.getByTestId('game-round-no-script')).toHaveCount(0);
    const states = await round
      .getByTestId('game-round-strip')
      .locator('li')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-state') ?? ''));
    expect(states).toEqual(['waiting', 'countdown', 'playing', 'ending']);
    await expect(round.getByTestId('game-round-result')).toHaveText(entry.won);
    await expect(round.getByTestId('game-round-player').first()).toBeVisible();
    await hub.screenshot({ path: join(outputDir, `game-types-2-path-${entry.id}.png`) });
  }
});

/** Makes an area on the Areas tab named `name`, from `from` to `to`; returns its id. */
async function makeArea(
  window: Page,
  hub: Locator,
  ns: string,
  name: string,
  from: readonly number[],
  to: readonly number[],
): Promise<string> {
  await hub.getByTestId('game-hub-tab-areas').click();
  const tab = hub.getByTestId('game-hub-tab-areas-view');
  await tab.getByTestId('game-hub-make-areas').click();
  const add = window.getByTestId('new-element-dialog');
  await expect(add).toBeVisible();
  await expect(add.getByTestId('new-element-namespace')).toHaveValue(ns);
  await add.getByTestId('new-element-name').fill(name);
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();
  const studio = tab.getByTestId('game-hub-studio');
  await expect(studio.getByTestId('area-from')).toBeVisible({ timeout: 30_000 });
  for (const [at, axis] of ['x', 'y', 'z'].entries()) {
    await studio.getByTestId(`area-from-${axis}`).fill(String(from[at]));
    await studio.getByTestId(`area-to-${axis}`).fill(String(to[at]));
  }
  for (const [at, axis] of ['x', 'y', 'z'].entries()) {
    await expect(studio.getByTestId(`area-from-${axis}`)).toHaveValue(String(from[at]));
    await expect(studio.getByTestId(`area-to-${axis}`)).toHaveValue(String(to[at]));
  }
  return `${ns}:${name}`;
}

test('the lobby: team areas picked by walking, in the lobby view and the round view', async () => {
  test.setTimeout(240_000);
  const { window, msmHome } = await start('msm-game-lobby-2-');
  const home = window.getByTestId('home');
  const lead = home.getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  const projectDir = await makeInOwnMod(window, hub, msmHome, 'bed-wars', true);
  await expect.poll(() => savedGame(projectDir).data.type).toBe('bed_wars');
  const game = savedGame(projectDir);
  const lobby = game.data.lobby as { spawn: [number, number, number] };
  const [x, y, z] = lobby.spawn;
  const teamOf = (word: string) => `${game.id}/${word}`;

  // Two areas on the middle island, either side of where players wait.
  const redArea = await makeArea(
    window,
    hub,
    game.ns,
    'red_corner',
    [x + 2, y, z - 1],
    [x + 4, y + 2, z + 1],
  );
  const blueArea = await makeArea(
    window,
    hub,
    game.ns,
    'blue_corner',
    [x - 4, y, z - 1],
    [x - 2, y + 2, z + 1],
  );

  // The Lobby tab: each player picks a team by walking into its area.
  await hub.getByTestId('game-hub-tab-lobby').click();
  const tab = hub.getByTestId('game-hub-tab-lobby-view');
  const back = tab.getByTestId('game-hub-back-to-lobby');
  if (await back.isVisible()) await back.click();
  const section = tab.getByTestId('game-lobby');
  await expect(section).toBeVisible({ timeout: 30_000 });
  await section.getByTestId('game-lobby-teams').selectOption('pick');
  for (const [n, [word, area]] of [
    ['red', redArea],
    ['blue', blueArea],
  ].entries()) {
    await section.getByTestId('game-lobby-team-area-add').click();
    await section
      .getByTestId(`game-lobby-team-area-${n}-team-plain`)
      .selectOption(teamOf(word as string));
    await section.getByTestId(`game-lobby-team-area-${n}-area-plain`).selectOption(area as string);
  }
  await expect(section.getByTestId('game-lobby-team-area')).toHaveCount(2);

  const view = section.getByTestId('game-lobby-view');
  await expect(view.getByTestId('game-lobby-scene-area')).toHaveCount(2, { timeout: 30_000 });
  await expect(
    view
      .getByTestId('game-lobby-scene-area')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-team'))),
  ).resolves.toEqual(['Red', 'Blue']);
  // Four practice players walk in turn into the two areas and are put on their teams.
  const teamsNow = view.getByTestId('game-lobby-teams-now');
  await expect(teamsNow.getByTestId('game-lobby-player')).toHaveText(
    ['Alex: Red', 'Sam: Blue', 'Kai: Red', 'Ann: Blue'],
    { timeout: 30_000 },
  );
  await expect(
    view
      .getByTestId('game-lobby-scene-player')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-team'))),
  ).resolves.toEqual(['Red', 'Blue', 'Red', 'Blue']);
  await expect(view.getByTestId('game-lobby-ready-none')).toHaveText(
    'Nobody is asked to say ready.',
  );
  await expect(view.getByTestId('game-lobby-view-failed')).toHaveCount(0);
  await hub.screenshot({ path: join(outputDir, 'game-types-2-path-lobby.png') });

  // The Game tab's round view starts from the lobby: the players walk into their teams' areas.
  await hub.getByTestId('game-hub-tab-game').click();
  const studio = hub.getByTestId('game-hub-game-studio');
  const round = studio.getByTestId('game-round-view');
  await expect(round.getByTestId('game-round-result')).toBeVisible({ timeout: 60_000 });
  await expect(round.getByTestId('game-round-failed')).toHaveCount(0);
  const lines = round.getByTestId('game-round-lines');
  await expect(lines).toContainText('To Sam: Walk into a team’s area to join that team.');
  const slider = studio.getByTestId('game-round-slider');
  const max = Number(await slider.getAttribute('max'));
  /** Each player's colour and place across the scene, at the countdown's pictures. */
  const counted: { name: string; fill: string; x: number }[][] = [];
  for (let at = 0; at <= max; at += 1) {
    await slider.fill(String(at));
    const line = (await round.getByTestId('game-round-line').textContent()) ?? '';
    if (!line.startsWith('Above the hotbar: Bed Wars starts in')) continue;
    counted.push(
      await round.getByTestId('game-round-player-dot').evaluateAll((nodes) =>
        nodes.map((node) => {
          const circle = node.querySelector('circle');
          return {
            name: node.querySelector('text')?.textContent ?? '',
            fill: circle?.getAttribute('fill') ?? '',
            x: Number(circle?.getAttribute('cx')),
          };
        }),
      ),
    );
  }
  // The whole countdown: Alex in the Red area to the east, on Red; Sam in the Blue one, on Blue.
  expect(counted.length).toBeGreaterThan(0);
  for (const dots of counted) {
    const alex = dots.find((dot) => dot.name === 'Alex');
    const sam = dots.find((dot) => dot.name === 'Sam');
    expect(alex?.fill).toBe(RED);
    expect(sam?.fill).toBe(BLUE);
    expect((alex?.x ?? 0) - (sam?.x ?? 0)).toBe(6);
  }
  // Saved, so the app closes without asking about unsaved work.
  await saveMod(window);
});
