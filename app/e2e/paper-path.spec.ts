/**
 * Export as a Paper plugin in the app (ADR 0134, accepted at B792; brief B791 after
 * B788 part 2). A brand-new install (`MSM_E2E_NEW_INSTALL`) opens Home with no mod.
 *
 * 1. Home's Game and map Studio makes Spleef in a new mod, which starts on the default version;
 *    while that version has no Paper, the row says so with the version to move back to, and the
 *    mod is moved there (ADR 0149 D5); **Keep blocks safe** is turned on
 *    under More options of **Players and rounds** and saved as the game's `on_paper`.
 * 2. Test and share's row **Export as a Paper plugin** reads "Works on Paper servers."; its button
 *    opens the card **What your server gets**, which lists the setting among what the plugin does
 *    beyond the data pack and says where the file goes.
 * 3. **Export…** saves `<mod id>-<version>-paper.jar` (the save dialog answered by
 *    `MSM_E2E_OUT_DIR`), and the jar holds `paper-plugin.yml` with the mod id as its `name` and the
 *    target's `api-version`, the data pack under `msm_pack/`, `msm/paper/index.json` naming the
 *    mod and the game's file, the game's `msm/<ns>/paper/` settings file and the runtime's classes.
 * 4. A block of the mod's own, added from More > Add from the full list, turns the row into the
 *    reason it does not work, and the card names the block by its name in the refusal list, with no
 *    export button.
 *
 * The Paper runtime comes from `MSM_E2E_RUNTIME_DIR`: the jar `engine-paper` built
 * (`engine-paper/build/libs/msm_paper-<version>+mc<mc>.jar`) when there is one, otherwise a stand-in
 * jar named as Gradle names it (CI's e2e job builds no Java, as for the Fabric runtime's stand-ins
 * in `one-mode-path.spec.ts` and `play-path.spec.ts`). Test ids from B788 part 2
 * (`paper-dialog`, `paper-card-*`, `game-paper-*`, `game-hub-share-export-paper-plugin*`).
 */

import {
  copyFileSync,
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
import { defaultTargetId, targetById } from '@msm/targets';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  makeGameTypeInNewMod,
  moveModTo,
  openAddDialog,
  outputDir,
  saveMod,
  targetWith,
  toolbarMenu,
} from './fixtures';

/** The runtime's plugin class, in the real jar and in the stand-in. */
const RUNTIME_CLASS = 'dev/mcsupermods/paper/MsmPaperPlugin.class';

/** The block added at the end, by the name it is given. */
const BLOCK_NAME = 'paper_test_block';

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
  for (const key of Object.keys(savedEnv)) delete savedEnv[key];
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/**
 * The Minecraft version of the target with Paper and its runtime version key (the default does
 * not have Paper yet, ADR 0149 D6, so the new mod is moved there).
 */
function paperVersion(): { mcVersion: string; key: string } {
  const mcVersion = targetWith('paper').mcVersion;
  return { mcVersion, key: mcVersion.split('-')[0] ?? '' };
}

/**
 * A folder holding the Paper runtime for the target with Paper: `engine-paper`'s own build when
 * there is one, otherwise a stand-in named as Gradle names it (its own `paper-plugin.yml`, which
 * the exporter must leave out, and the plugin class's path). Returns the folder and whether the
 * jar is the real one.
 */
function makePaperRuntimeDir(into: string): { dir: string; real: boolean } {
  const dir = join(into, 'runtime');
  mkdirSync(dir, { recursive: true });
  const { key } = paperVersion();
  const libs = join(appDir, '..', 'engine-paper', 'build', 'libs');
  const built = existsSync(libs)
    ? readdirSync(libs)
        .filter((name) => name.startsWith('msm_paper-') && name.endsWith(`+mc${key}.jar`))
        .filter((name) => !/-(?:sources|dev)\.jar$/.test(name))
        .sort()
    : [];
  const newest = built.at(-1);
  if (newest !== undefined) {
    copyFileSync(join(libs, newest), join(dir, newest));
    return { dir, real: true };
  }
  const jar = zipSync({
    'paper-plugin.yml': strToU8('name: "stand-in"\n'),
    [RUNTIME_CLASS]: new Uint8Array([0xca, 0xfe, 0xba, 0xbe]),
  });
  writeFileSync(join(dir, `msm_paper-0.0.0-e2e+mc${key}.jar`), jar);
  return { dir, real: false };
}

/** Sets an environment variable for this test only. */
function setEnv(key: string, value: string): void {
  if (!(key in savedEnv)) savedEnv[key] = process.env[key];
  process.env[key] = value;
}

/** The mod's own namespace (the first that is not `minecraft`). */
function namespaceOf(projectDir: string): string {
  const manifest = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    namespaces: string[];
  };
  return manifest.namespaces.find((one) => one !== 'minecraft') ?? '';
}

/** Every `msm:game` of the mod in `projectDir`, as saved. */
function savedGames(projectDir: string): Record<string, unknown>[] {
  const gameDir = join(projectDir, 'content', namespaceOf(projectDir), 'game');
  if (!existsSync(gameDir)) return [];
  return readdirSync(gameDir, { recursive: true })
    .map(String)
    .filter((entry) => entry.endsWith('.json'))
    .map(
      (file) =>
        (
          JSON.parse(readFileSync(join(gameDir, file), 'utf8')) as {
            data: Record<string, unknown>;
          }
        ).data,
    );
}

/** The display name the template gave the element saved as `<path>.json` (its `display_name`). */
function savedDisplayName(projectDir: string, path: string): string {
  const root = join(projectDir, 'content', namespaceOf(projectDir));
  const file = readdirSync(root, { recursive: true })
    .map(String)
    .find((entry) => entry.endsWith(`${path}.json`));
  if (file === undefined) return '';
  const data = (
    JSON.parse(readFileSync(join(root, file), 'utf8')) as { data: Record<string, unknown> }
  ).data;
  const name = data.display_name;
  if (typeof name === 'string') return name.trim();
  if (typeof name === 'object' && name !== null) {
    const text = (name as { text?: unknown }).text;
    if (typeof text === 'string') return text.trim();
  }
  return '';
}

/** The Paper jars saved in `outDir`. */
function paperJars(outDir: string): string[] {
  if (!existsSync(outDir)) return [];
  return readdirSync(outDir).filter((name) => name.endsWith('-paper.jar'));
}

/** `paper-plugin.yml`'s keys and their (JSON-quoted) values. */
function ymlValues(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const match = /^([a-z-]+): (".*")$/.exec(line);
    if (match?.[1] !== undefined && match[2] !== undefined) {
      values[match[1]] = JSON.parse(match[2]) as string;
    }
  }
  return values;
}

/** Opens Test and share and returns its Paper row once its state line has settled. */
async function paperRow(hub: Locator): Promise<Locator> {
  await hub.getByTestId('game-hub-tab-test-share').click();
  const share = hub.getByTestId('game-hub-tab-test-share-view');
  await expect(share).toBeVisible();
  return share.getByTestId('game-hub-share-export-paper-plugin');
}

/** Opens the card **What your server gets** from the row and waits for it to be worked out. */
async function openCard(window: Page, row: Locator): Promise<Locator> {
  await row.getByTestId('game-hub-share-export-paper-plugin-button').click();
  const dialog = window.getByTestId('paper-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('paper-card')).toHaveAttribute('data-state', 'ready', {
    timeout: 60_000,
  });
  return dialog;
}

test('Paper: Spleef with Keep blocks safe exports as a plugin; a block of the mod’s own is refused by its name', async () => {
  test.setTimeout(300_000);
  base = mkdtempSync(join(tmpdir(), 'msm-paper-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  const runtime = makePaperRuntimeDir(base);
  setEnv('MSM_E2E_RUNTIME_DIR', runtime.dir);
  setEnv('MSM_E2E_NEW_INSTALL', '1');
  launched = await launchApp({ reuse: folders });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  await expect(window.getByTestId('home')).toBeVisible();

  // 1. Spleef in a new mod, from Home's Game and map Studio. ------------------------------------
  const lead = window.getByTestId('home').getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  const catalogue = hub.getByTestId('game-hub-catalogue');
  await expect(catalogue).toBeVisible();
  const newMod = await makeGameTypeInNewMod(window, catalogue, 'spleef', false);
  const modName = await newMod.getByTestId('new-mod-name').inputValue();
  expect(modName).not.toBe('');
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden({ timeout: 30_000 });
  const projectDir = join(folders.msmHome, 'Documents', 'MCSuperMods', modName);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText(/^Your game: /, {
    timeout: 30_000,
  });
  expect(savedGames(projectDir).map((game) => game.type)).toEqual(['spleef']);
  const ns = namespaceOf(projectDir);
  expect(ns).not.toBe('');

  // The new mod is on the default, which has no Paper yet: the pill says so with the version to
  // move back to (ADR 0149 D5), then the mod moves there.
  const start = targetById(defaultTargetId)?.target;
  const paperTarget = targetWith('paper');
  if (start?.paper === undefined && start !== undefined) {
    const startRow = await paperRow(hub);
    await expect(startRow.getByTestId('game-hub-share-export-paper-plugin-state')).toHaveText(
      `Minecraft ${start.mcVersion} does not have Paper server plugins yet: move your mod back to Minecraft ${paperTarget.mcVersion} with File, Move to another Minecraft version… to make one.`,
      { timeout: 60_000 },
    );
    await moveModTo(window, paperTarget);
    await hub.getByTestId('game-hub-tab-game').click();
  }

  // Keep blocks safe, under More options of Players and rounds.
  const studio = hub.getByTestId('game-hub-game-studio');
  const round = studio.getByTestId('game-round');
  await expect(round).toBeVisible({ timeout: 30_000 });
  const more = round.locator('[data-testid^="more-options-"]').first();
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
  const paper = round.getByTestId('game-paper');
  await expect(paper).toBeVisible();
  await expect(paper.getByTestId('game-paper-protect-blocks-only')).toHaveText(
    'Only on a Paper server with this game’s plugin.',
  );
  const keepSafe = paper.getByTestId('game-paper-protect-blocks');
  await expect(keepSafe).not.toBeChecked();
  await keepSafe.check();
  await expect(keepSafe).toBeChecked();
  await saveMod(window);
  await expect
    .poll(() => savedGames(projectDir).map((game) => game.on_paper))
    .toEqual([{ protect_blocks: true }]);

  // 2. Test and share's pill, then the card. ---------------------------------------------------
  const row = await paperRow(hub);
  await expect(row.getByTestId('game-hub-share-export-paper-plugin-state')).toHaveText(
    'Works on Paper servers.',
    { timeout: 60_000 },
  );
  await expect(row).toHaveAttribute('data-ready', 'true');
  await hub.screenshot({ path: join(outputDir, 'paper-path-test-and-share.png') });
  const dialog = await openCard(window, row);
  await expect(dialog.getByRole('heading', { name: 'What your server gets' })).toBeVisible();
  await expect(dialog.getByTestId('paper-card-refusals')).toHaveCount(0);
  await expect(dialog.getByTestId('paper-card-extra-list')).toContainText(
    'blocks are broken and placed only where the game allows it.',
  );
  const where = dialog.getByTestId('paper-card-where');
  await expect(where).toHaveText(
    /^Put this file in your server’s plugins folder, then start the server again\. \(.+-paper\.jar\)$/,
  );
  const named = /\((.+-paper\.jar)\)$/.exec((await where.textContent()) ?? '')?.[1];
  await dialog.screenshot({ path: join(outputDir, 'paper-path-card.png') });

  // 3. Export… and read the jar. ---------------------------------------------------------------
  await dialog.getByTestId('paper-dialog-export').click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => paperJars(folders.outDir), { timeout: 60_000 }).toHaveLength(1);
  const jarName = paperJars(folders.outDir)[0] ?? '';
  // The card named the file that was saved.
  expect(jarName).toBe(named);
  const jar = unzipSync(new Uint8Array(readFileSync(join(folders.outDir, jarName))));
  const paths = Object.keys(jar);

  const ymlBytes = jar['paper-plugin.yml'];
  expect(ymlBytes, 'paper-plugin.yml').toBeDefined();
  const yml = ymlValues(strFromU8(ymlBytes ?? new Uint8Array()));
  const modId = yml.name ?? '';
  expect(modId).toMatch(/^[a-z0-9_]+$/);
  expect(jarName.startsWith(`${modId}-`)).toBe(true);
  expect(yml['api-version']).toBe(targetWith('paper').paper?.apiVersion);
  expect(yml['api-version']).toBe(paperVersion().key);
  expect(yml.main).toBe('dev.mcsupermods.paper.MsmPaperPlugin');

  // The data pack in its folder, with its pack.mcmeta and the game's functions.
  expect(paths).toContain('msm_pack/pack.mcmeta');
  expect(paths.some((path) => path.startsWith(`msm_pack/data/${ns}/`))).toBe(true);

  // The index names the mod and the game's settings file, which is there.
  const indexBytes = jar['msm/paper/index.json'];
  expect(indexBytes, 'msm/paper/index.json').toBeDefined();
  const indexText = strFromU8(indexBytes ?? new Uint8Array());
  const index = JSON.parse(indexText) as { mod?: string };
  expect(index.mod).toBe(modId);
  const gameFiles = paths.filter(
    (path) => path.startsWith(`msm/${ns}/paper/`) && path.endsWith('.json'),
  );
  expect(gameFiles).toHaveLength(1);
  const gameFile = gameFiles[0] ?? '';
  expect(indexText).toContain(gameFile.slice(`msm/${ns}/paper/`.length, -'.json'.length));
  const settings = JSON.parse(strFromU8(jar[gameFile] ?? new Uint8Array())) as Record<
    string,
    unknown
  >;
  expect(JSON.stringify(settings)).toContain('protect_blocks');

  // The runtime's classes, without its own plugin file.
  expect(paths).toContain(RUNTIME_CLASS);
  if (!runtime.real) expect(yml.name).not.toBe('stand-in');

  // 4. A block of the mod's own is refused by its name. -----------------------------------------
  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  await expect(add).toBeVisible();
  await add.getByTestId('new-element-filter').fill('simple block');
  const template = add.getByTestId('template-msm_block_simple');
  await expect(template).toBeVisible();
  await template.check();
  await add.getByTestId('new-element-name').fill(BLOCK_NAME);
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();
  await expect(window.getByTestId(`element-row-${ns}:${BLOCK_NAME}`)).toBeVisible();
  await saveMod(window);
  const blockName = savedDisplayName(projectDir, BLOCK_NAME);
  expect(blockName).not.toBe('');

  await toolbarMenu(window, 'toolbar-game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  const refusedRow = await paperRow(hub);
  const state = refusedRow.getByTestId('game-hub-share-export-paper-plugin-state');
  await expect(state).not.toHaveText('Works on Paper servers.', { timeout: 60_000 });
  await expect(state).toContainText(blockName);
  const refused = await openCard(window, refusedRow);
  const refusals = refused.getByTestId('paper-card-refusal-list');
  await expect(refusals).toBeVisible();
  await expect(refusals).toContainText(
    `${blockName} needs MSM’s Fabric mod, so it cannot go into a Paper plugin.`,
  );
  await expect(refused.getByTestId('paper-dialog-export')).toHaveCount(0);
  await expect(refused.getByTestId('paper-dialog-close')).toHaveText('Close');
  await refused.screenshot({ path: join(outputDir, 'paper-path-refused.png') });
  await refused.getByTestId('paper-dialog-close').click();
  await expect(refused).toBeHidden();
  // Nothing more was written.
  expect(paperJars(folders.outDir)).toEqual([jarName]);
});
