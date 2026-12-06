/**
 * Batch 3's game types (ADR 0132 D12; plan `docs/PLAN-game-studio.md` section 6c, B892, after B881
 * to B891). A brand-new install (`MSM_E2E_NEW_INSTALL`) opens Home with no mod; the round views run
 * with reduced motion, so each shows its last picture at once.
 *
 * 1. The catalogue with no mod: all eighteen types are built, eighteen **Make this** buttons and
 *    no "Coming soon"; Skyblock, One block, Prison, Capture the flag, King of the hill and Duels
 *    each show their kind, their players and the pill "Plays without mods".
 * 2. Each of the six is made with **Make this** in a mod of its own (the first with no mod open,
 *    the others from **All game types** with **Start a new mod**): the saved `msm:game` is of the
 *    type picked, its own section is in the Game tab, **What it is made of** says "Plays without
 *    mods", and its round view plays a practice round on the game's own lowered files to its
 *    result (the three endless games to the end of the practice, with what happened on the way).
 * 3. Prison once more, from More > **New mod from a starter…** with **Use MSM's mod for real /sell
 *    and /rankup commands and money on the screen**: the mod holds `/sell`, `/rankup`, the money
 *    line on the screen and the mod itself, and Test and share offers no **Export as a data pack**;
 *    its **What it is made of** reads "Needs MSM's mod" (a known failure, B892's finding: see that
 *    test).
 * 4. **Try it** on King of the hill's card in a Spleef mod plays the example High Ground in Try it
 *    in the mod's place, **Back to my mod** puts the mod back, and no file of the mod is changed
 *    (needs the catalogue's `onTryGameType`, wired by B893 in `App.tsx`).
 * 5. **Turn this into a game** on a Skyblock mod made before Skyblock had a game (the starter's
 *    files without its `msm:game`): one endless Skyblock game is added and shown, its round plays,
 *    and nothing the mod had is changed.
 *
 * Test ids from B731 (`catalogue-*`), B732 (`game-*`), B884 to B888 (the new sections), B889
 * (`game-name-*`, `game-hub-turn-into-game*`) and B890 (`tryit-example*`).
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  makeGameTypeInNewMod,
  outputDir,
  saveMod,
  toolbarMenu,
} from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;

/** The result line of a round that never ends (Skyblock, One block, Prison). */
const RAN_OUT = 'The practice ran out before anyone won.';

/**
 * Batch 3's six types: the saved `type`, the card's kind and players, one section of their own,
 * the round strip, how the practice round ends and a line it says on the way (the round scripts of
 * B884 to B888, played on the starters' own files).
 */
const TYPES = [
  {
    id: 'skyblock',
    type: 'skyblock',
    kind: 'Survival',
    players: '1-8 players',
    section: 'game-sky-world',
    strip: ['waiting', 'playing'],
    result: RAN_OUT,
    line: 'Lee joined the game as a practice player.',
  },
  {
    id: 'one-block',
    type: 'one_block',
    kind: 'Survival',
    players: '1-8 players',
    section: 'game-magic-block',
    strip: ['waiting', 'playing'],
    result: RAN_OUT,
    line: 'Lee joined the game as a practice player.',
  },
  {
    id: 'prison',
    type: 'prison',
    kind: 'Economy',
    players: '1-50 players',
    section: 'game-mines',
    strip: ['waiting', 'playing'],
    result: RAN_OUT,
    // Alex mines, sells and ranks up to the last rank, which sets a player free.
    line: 'Alex is now Free.',
  },
  {
    id: 'capture-the-flag',
    type: 'capture_the_flag',
    kind: 'Team',
    players: '4-20 players',
    section: 'game-flag',
    strip: ['waiting', 'countdown', 'playing', 'ending'],
    result: 'Won by Alex.',
    line: 'Alex captured the blue flag.',
  },
  {
    id: 'king-of-the-hill',
    type: 'king_of_the_hill',
    kind: 'Team',
    players: '2-20 players',
    section: 'game-hill',
    strip: ['waiting', 'countdown', 'playing', 'ending'],
    result: 'Won by Alex.',
    line: 'Red holds Hill.',
  },
  {
    id: 'duels',
    type: 'duels',
    kind: 'Battle',
    players: '2 players',
    section: 'game-series',
    strip: ['waiting', 'countdown', 'playing', 'ending'],
    result: 'Won by Ann.',
    line: 'Ann has won 1 of the 2 rounds needed.',
  },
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
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

interface Started {
  readonly window: Page;
  readonly folders: { projectDir: string; outDir: string; msmHome: string };
}

/** A new install with Home shown, reduced motion on; `projectDir` is the folder dialogs pick. */
async function start(
  prefix: string,
  options: { webgl?: boolean; before?: (projectDir: string) => void } = {},
): Promise<Started> {
  base = mkdtempSync(join(tmpdir(), prefix));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  options.before?.(folders.projectDir);
  savedEnv.MSM_E2E_NEW_INSTALL = process.env.MSM_E2E_NEW_INSTALL;
  process.env.MSM_E2E_NEW_INSTALL = '1';
  launched = await launchApp({
    reuse: folders,
    ...(options.webgl === true ? { args: WEBGL_ARGS } : {}),
  });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  await expect(window.getByTestId('home')).toBeVisible();
  return { window, folders };
}

/** Home's lead card of Games and maps: the Game and map Studio. */
async function openHubFromHome(window: Page): Promise<Locator> {
  const lead = window.getByTestId('home').getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  return hub;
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
  const newMod = await makeGameTypeInNewMod(window, catalogue, id, !first);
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

/** The mod's own namespace (the first that is not `minecraft`). */
function namespaceOf(projectDir: string): string {
  const manifest = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    namespaces: string[];
  };
  return manifest.namespaces.find((one) => one !== 'minecraft') ?? '';
}

/** Every `msm:game` of the mod in `projectDir`, as saved. */
function savedGames(projectDir: string): { file: string; data: Record<string, unknown> }[] {
  const gameDir = join(projectDir, 'content', namespaceOf(projectDir), 'game');
  if (!existsSync(gameDir)) return [];
  return readdirSync(gameDir, { recursive: true })
    .map(String)
    .filter((entry) => entry.endsWith('.json'))
    .map((file) => ({
      file,
      data: (
        JSON.parse(readFileSync(join(gameDir, file), 'utf8')) as { data: Record<string, unknown> }
      ).data,
    }));
}

/** Every file of the mod's `content/` folder with its text, by path. */
function contentFiles(projectDir: string): Record<string, string> {
  const root = join(projectDir, 'content');
  return Object.fromEntries(
    readdirSync(root, { recursive: true })
      .map(String)
      .filter((entry) => entry.endsWith('.json'))
      .sort()
      .map((entry) => [entry, readFileSync(join(root, entry), 'utf8')]),
  );
}

/** The round view's strip, result and lines, once the round has played. */
async function expectRoundPlayed(
  studio: Locator,
  entry: { strip: readonly string[]; result: string; line: string },
): Promise<void> {
  const round = studio.getByTestId('game-round-view');
  await expect(round.getByTestId('game-round-result')).toBeVisible({ timeout: 60_000 });
  await expect(round.getByTestId('game-round-failed')).toHaveCount(0);
  await expect(round.getByTestId('game-round-no-script')).toHaveCount(0);
  const states = await round
    .getByTestId('game-round-strip')
    .locator('li')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-state') ?? ''));
  expect(states).toEqual([...entry.strip]);
  await expect(round.getByTestId('game-round-result')).toHaveText(entry.result);
  await expect(round.getByTestId('game-round-lines')).toContainText(entry.line);
  await expect(round.getByTestId('game-round-player').first()).toBeVisible();
}

test('game types 3: the six play without mods, each made in its own mod with its round playing', async () => {
  test.setTimeout(480_000);
  const { window, folders } = await start('msm-game-types-3-');
  const hub = await openHubFromHome(window);
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText('Your mod has no game yet.');

  // 1. The catalogue with no mod: eighteen built, the six and their pills. -----------------------
  const catalogue = hub.getByTestId('game-hub-catalogue');
  await expect(catalogue).toBeVisible();
  const types = catalogue.getByTestId('catalogue-types');
  await expect(types.locator('[data-testid^="catalogue-card-"]')).toHaveCount(18);
  await expect(types.locator('[data-testid^="catalogue-make-"]')).toHaveCount(18);
  await expect(catalogue.locator('[data-coming-soon="true"]')).toHaveCount(0);
  await expect(catalogue.locator('[data-testid^="catalogue-soon-"]')).toHaveCount(0);
  await expect(catalogue).not.toContainText('Coming soon');
  for (const entry of TYPES) {
    const card = catalogue.getByTestId(`catalogue-card-${entry.id}`);
    await expect(card).toHaveAttribute('data-coming-soon', 'false');
    await expect(card.getByTestId(`catalogue-make-${entry.id}`)).toBeVisible();
    await expect(card.getByTestId(`catalogue-kind-${entry.id}`)).toHaveText(entry.kind);
    await expect(card.getByTestId(`catalogue-players-${entry.id}`)).toHaveText(entry.players);
    const mark = card.getByTestId(`catalogue-mark-${entry.id}`);
    await expect(mark).toHaveAttribute('data-mark', 'without-mods');
    await expect(mark).toHaveText('Plays without mods');
  }

  // 2. Each made in a mod of its own, its round played to its result. ---------------------------
  const made: string[] = [];
  for (const [index, entry] of TYPES.entries()) {
    const projectDir = await makeInOwnMod(window, hub, folders.msmHome, entry.id, index === 0);
    expect(made).not.toContain(projectDir);
    made.push(projectDir);
    const studio = hub.getByTestId('game-hub-game-studio');
    await expect(studio.getByTestId('game-heading')).toBeVisible({ timeout: 30_000 });
    await expect(studio.getByTestId(entry.section)).toBeVisible();
    const madeOf = studio.getByTestId('game-made-of');
    await expect(madeOf).toHaveAttribute('data-without-mods', 'true', { timeout: 30_000 });
    await expect(madeOf.getByTestId('game-made-of-words')).toContainText('Plays without mods');
    await expect(madeOf.getByTestId('game-made-of-words')).not.toContainText('Needs MSM’s mod');
    // The mod holds one game, of the type picked.
    await expect
      .poll(() => savedGames(projectDir).map((one) => one.data.type))
      .toEqual([entry.type]);
    await expectRoundPlayed(studio, entry);
    await hub.screenshot({ path: join(outputDir, `game-types-3-path-${entry.id}.png`) });
  }
});

/** Prison from More > New mod from a starter…, with the mod's form; returns the hub. */
async function makePrisonWithMod(window: Page, projectDir: string): Promise<Locator> {
  await toolbarMenu(window, 'toolbar-new-from-starter');
  const dialog = window.getByTestId('new-project-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('starter-picker').getByTestId('starter-prison').check();
  await expect(dialog.getByTestId('wizard-progress')).toHaveText('Step 1 of 3');
  await dialog.getByTestId('wizard-next').click();
  await expect(dialog.getByTestId('wizard-progress')).toHaveText('Step 2 of 3');
  const useMod = dialog.getByTestId('param-use_mod');
  await expect(useMod).not.toBeChecked();
  await useMod.check();
  await dialog.getByTestId('wizard-next').click();
  await expect(dialog.getByTestId('wizard-progress')).toHaveText('Step 3 of 3');
  await dialog.getByTestId('new-project-dialog-submit').click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await toolbarMenu(window, 'toolbar-game-hub');
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText('Your game: Prison', {
    timeout: 30_000,
  });
  return hub;
}

test('Prison with the mod’s form: /sell, /rankup and the money on the screen, no data pack export', async () => {
  test.setTimeout(240_000);
  const { window, folders } = await start('msm-prison-mod-');
  const hub = await makePrisonWithMod(window, folders.projectDir);
  const ns = namespaceOf(folders.projectDir);
  const content = join(folders.projectDir, 'content', ns);
  for (const file of ['command/sell.json', 'command/rankup.json', 'mod/mod.json']) {
    expect(existsSync(join(content, file)), file).toBe(true);
  }
  expect(readdirSync(join(content, 'hud'), { recursive: true }).map(String)).toContain(
    join('prison', 'money_hud.json'),
  );
  expect(savedGames(folders.projectDir).map((one) => one.data.type)).toEqual(['prison']);

  const studio = hub.getByTestId('game-hub-game-studio');
  await expect(studio.getByTestId('game-heading')).toHaveText('Prison', { timeout: 30_000 });
  for (const id of ['game-mines', 'game-selling', 'game-ranks']) {
    await expect(studio.getByTestId(id)).toBeVisible();
  }
  await expectRoundPlayed(studio, TYPES[2]);

  // The mod's form needs the Fabric mod jar: Test and share offers no data pack.
  await hub.getByTestId('game-hub-tab-test-share').click();
  const share = hub.getByTestId('game-hub-tab-test-share-view');
  await expect(share.getByTestId('game-hub-share-watch-round')).toHaveAttribute(
    'data-ready',
    'true',
  );
  await expect(share.getByTestId('game-hub-share-export-data-pack')).toHaveCount(0);
  await hub.screenshot({ path: join(outputDir, 'game-types-3-path-prison-mod.png') });
});

test('Prison with the mod’s form: What it is made of reads “Needs MSM’s mod”', async () => {
  // B892's finding, kept as a known failure until it is fixed (then this line goes): **What it is
  // made of** (`MadeOf.tsx`) counts only the files of the game and the games pieces it names
  // (`round-play.ts` `roundElements`, `GAME_PIECE_KINDS`), so the mod's `/sell` and `/rankup`
  // (`msm:command`) and its money line (`msm:hud`), which name the game's functions and score
  // but are not named by the game, are left out, and it says "Plays without mods".
  test.fail(true, 'B892 finding: What it is made of leaves out the mod form’s commands and HUD');
  test.setTimeout(180_000);
  const { window, folders } = await start('msm-prison-mod-pill-');
  const hub = await makePrisonWithMod(window, folders.projectDir);
  const madeOf = hub.getByTestId('game-hub-game-studio').getByTestId('game-made-of');
  await expect(madeOf).toBeVisible({ timeout: 60_000 });
  await expect(madeOf).toHaveAttribute('data-without-mods', /^(true|false)$/, { timeout: 30_000 });
  await expect(madeOf.getByTestId('game-made-of-words')).toContainText('Needs MSM’s mod');
  await expect(madeOf).toHaveAttribute('data-without-mods', 'false');
});

test('Try it on a card plays the example in the mod’s place and changes nothing of the mod', async () => {
  test.setTimeout(240_000);
  const { window, folders } = await start('msm-game-try-card-', { webgl: true });
  const hub = await openHubFromHome(window);
  const projectDir = await makeInOwnMod(window, hub, folders.msmHome, 'spleef', true);
  await saveMod(window);
  const before = contentFiles(projectDir);
  expect(savedGames(projectDir).map((one) => one.data.type)).toEqual(['spleef']);

  await hub.getByTestId('game-hub-catalogue-toggle').click();
  const catalogue = hub.getByTestId('game-hub-catalogue');
  await expect(catalogue).toBeVisible();
  const card = catalogue.getByTestId('catalogue-card-king-of-the-hill');
  await card.getByTestId('catalogue-try-king-of-the-hill').click();

  // Try it opens over the Studio on the example, its round played by practice players.
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('game-hub')).toHaveCount(0);
  const example = view.getByTestId('tryit-example');
  await expect(example).toBeVisible();
  await expect(example.getByTestId('tryit-example-name')).toHaveText('High Ground');
  await expect(example.getByTestId('tryit-example-words')).toHaveText(
    'This is the example. Make this to change it.',
  );
  const tryCard = window.getByTestId('tryit-card');
  if (await tryCard.isVisible()) await window.getByTestId('tryit-card-close').click();
  await expect(view.getByTestId('tryit-practice-row').first()).toBeVisible({ timeout: 60_000 });
  await expect(view.getByTestId('tryit-log')).toContainText('the round has started.', {
    timeout: 60_000,
  });
  await view.screenshot({ path: join(outputDir, 'game-types-3-path-try-card.png') });

  // Back to my mod: the example goes, and the mod is as it was.
  await example.getByTestId('tryit-example-leave').click();
  await expect(view.getByTestId('tryit-example')).toHaveCount(0);
  await window.keyboard.press('F6');
  await expect(view).toBeHidden();
  await expect(window.getByTestId('game-hub')).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('game-hub-game-name')).toHaveText('Your game: Spleef');
  await expect(window.getByTestId('game-hub-games')).toHaveCount(0);
  await saveMod(window);
  expect(contentFiles(projectDir)).toEqual(before);
});

/** The Skyblock starter as it was before Skyblock had a game (B887): its files, no `msm:game`. */
function olderSkyblockMod(projectDir: string): void {
  const starter = join(appDir, '..', 'examples', 'starters', 'skyblock');
  cpSync(starter, projectDir, { recursive: true });
  rmSync(join(projectDir, 'content', 'msm_starter', 'game'), { recursive: true, force: true });
}

test('Turn this into a game on an older Skyblock mod', async () => {
  test.setTimeout(240_000);
  const { window, folders } = await start('msm-turn-into-game-', { before: olderSkyblockMod });
  const projectDir = folders.projectDir;
  const before = contentFiles(projectDir);
  expect(savedGames(projectDir)).toEqual([]);
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId('element-row-msm_starter:sky_survival')).toBeVisible({
    timeout: 30_000,
  });

  await toolbarMenu(window, 'toolbar-game-hub');
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText('Your mod has no game yet.');
  const turn = hub.getByTestId('game-hub-turn-into-game');
  await expect(turn).toBeVisible();
  await expect(turn).toContainText('Nothing you made is changed.');
  await turn.getByTestId('game-hub-turn-into-game-button').click();
  await expect(hub.getByTestId('game-hub-turn-into-game')).toHaveCount(0);
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText(/^Your game: /, {
    timeout: 30_000,
  });
  const studio = hub.getByTestId('game-hub-game-studio');
  await expect(studio.getByTestId('game-heading')).toBeVisible({ timeout: 30_000 });
  await expect(studio.getByTestId('game-sky-world')).toBeVisible();
  const madeOf = studio.getByTestId('game-made-of');
  await expect(madeOf).toHaveAttribute('data-without-mods', 'true', { timeout: 30_000 });
  await expectRoundPlayed(studio, TYPES[0]);
  await hub.screenshot({ path: join(outputDir, 'game-types-3-path-turn-into-game.png') });

  // One endless Skyblock game is added; every file the mod had is as it was.
  await saveMod(window);
  const games = savedGames(projectDir);
  expect(games.map((one) => one.data.type)).toEqual(['skyblock']);
  expect((games[0]?.data.round as { kind?: string } | undefined)?.kind).toBe('endless');
  const after = contentFiles(projectDir);
  const added = Object.keys(after).filter((path) => !(path in before));
  expect(added).toHaveLength(1);
  expect(added[0]).toMatch(/^msm_starter[\\/]game[\\/]/);
  for (const [path, text] of Object.entries(before)) expect(after[path], path).toBe(text);
});
