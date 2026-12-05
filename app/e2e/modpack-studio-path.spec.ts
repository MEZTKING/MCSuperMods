/**
 * The Modpack Studio end to end (B750 to B752; PLAN-game-studio D14, ADR 0046, ADR 0133), over a
 * copy of the library's Skyblock starter and the stub launcher of `instances-path.spec.ts`
 * (`assets/stub-launcher.mjs` in a fake Prism data folder, a stand-in `msm_runtime` jar and a
 * cached Fabric API jar: offline).
 *
 * 1. With the mod open, the palette's Modpacks… opens the Studio in the editor area (not a
 *    dialog). A new modpack, renamed; the open mod added: its card (drawn as Your mods draws a
 *    mod) and What players get follow; removed, both follow again; added back.
 * 2. Its own instance says it is not made yet. Test modpack in Minecraft shows the offer card,
 *    Make it and test puts the mod and Fabric API into `MCSuperMods Pack <name> (<mc>)`, the
 *    status line names it and Its own instance now shows it. No test instance was made or cleared.
 * 3. A second launch with no mod open: Home's Your modpacks under Your mods; its Open opens the
 *    Studio on that modpack, its instance still there.
 */

import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  cpSync,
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
import { strToU8, zipSync } from 'fflate';
import { expect, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, outputDir, toolbarMenu } from './fixtures';

const MODPACK_NAME = 'Ruby pack';
/** The Skyblock starter's name, and its content jar (the mod id is made from the name). */
const MOD_NAME = 'Skyblock';
const MOD_JAR = 'skyblock.jar';
const SETUP_ID = 'msm_starter:sky_survival';

function targetFacts(): { mcVersion: string; api: string } {
  const target = targetById(defaultTargetId)?.target;
  if (target?.fabric === undefined) throw new Error('The default target has no Fabric facts.');
  return { mcVersion: target.mcVersion, api: target.fabric.api };
}

/** A fake Prism data folder with the stub as its program (see `play-path.spec.ts`). */
function makePrismRoot(base: string): string {
  const root = join(base, 'prism');
  mkdirSync(join(root, 'instances'), { recursive: true });
  copyFileSync(join(appDir, 'e2e', 'assets', 'stub-launcher.mjs'), join(root, 'stub-launcher.mjs'));
  const program = join(root, 'prismlauncher');
  writeFileSync(
    program,
    `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(root, 'stub-launcher.mjs'))} "$@"\n`,
  );
  chmodSync(program, 0o755);
  return root;
}

/** A stand-in runtime jar for the default target, named as Gradle names it. */
function makeRuntimeDir(base: string): string {
  const dir = join(base, 'runtime');
  mkdirSync(dir, { recursive: true });
  const key = targetFacts().mcVersion.split('-')[0] as string;
  const version = `0.0.0-e2e+mc${key}`;
  const jar = zipSync({
    'fabric.mod.json': strToU8(JSON.stringify({ id: 'msm_runtime', schemaVersion: 1, version })),
  });
  writeFileSync(join(dir, `msm_runtime-${version}.jar`), jar);
  return dir;
}

/** Puts a stand-in Fabric API jar into the app's download cache, so nothing is downloaded. */
async function seedFabricApi(launched: LaunchedApp): Promise<void> {
  const userData = await launched.app.evaluate(({ app }) => app.getPath('userData'));
  const { api } = targetFacts();
  const dir = join(userData, 'downloads', 'fabric-api', api);
  mkdirSync(dir, { recursive: true });
  const jar = zipSync({
    'fabric.mod.json': strToU8(
      JSON.stringify({ id: 'fabric-api', schemaVersion: 1, version: api }),
    ),
  });
  writeFileSync(join(dir, `fabric-api-${api}.jar`), jar);
  writeFileSync(
    join(dir, `fabric-api-${api}.jar.sha512`),
    `${createHash('sha512').update(jar).digest('hex')}\n`,
  );
}

interface StubEvent {
  event: string;
  pid: number;
  args?: string[];
}

function stubLog(prismRoot: string): StubEvent[] {
  const path = join(prismRoot, 'stub-log.jsonl');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as StubEvent);
}

/** The stub started on `instance` (`--launch <instance>`). */
function startsOn(prismRoot: string, instance: string): StubEvent[] {
  return stubLog(prismRoot).filter((entry) => {
    const args = entry.args ?? [];
    return entry.event === 'start' && args[args.indexOf('--launch') + 1] === instance;
  });
}

/** Ends the stubs that are still running, as a game being closed. */
function closeGames(prismRoot: string): void {
  for (const pid of new Set(stubLog(prismRoot).map((entry) => entry.pid))) {
    try {
      process.kill(pid);
    } catch {
      // Already gone.
    }
  }
}

function instanceFolders(prismRoot: string): string[] {
  return readdirSync(join(prismRoot, 'instances'))
    .filter((name) => !name.startsWith('.'))
    .sort();
}

function modsOf(prismRoot: string, instance: string): string[] {
  const dir = join(prismRoot, 'instances', instance, 'minecraft', 'mods');
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

/** The names in What players get, in the order shown. */
async function playerMods(window: Page): Promise<string[]> {
  return (await window.getByTestId('modpack-player-mod').allTextContents()).map((text) => text);
}

let base: string | undefined;
let prismRoot: string | undefined;
const launches: LaunchedApp[] = [];
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (prismRoot !== undefined) {
    writeFileSync(join(prismRoot, 'stop'), '');
    closeGames(prismRoot);
  }
  prismRoot = undefined;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

test('modpack studio: Home row, live member cards, What players get and its own instance', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-modpack-studio-'));
  const folders = {
    projectDir: join(base, 'skyblock'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
    modpackDir: join(base, 'ruby-pack'),
  };
  cpSync(join(appDir, '..', 'examples', 'starters', 'skyblock'), folders.projectDir, {
    recursive: true,
  });
  mkdirSync(outputDir, { recursive: true });
  const root = makePrismRoot(base);
  prismRoot = root;
  const { mcVersion } = targetFacts();
  const packInstance = `MCSuperMods Pack ${MODPACK_NAME} (${mcVersion})`;
  const env = { PRISMLAUNCHER_DATA_DIR: root, MSM_E2E_RUNTIME_DIR: makeRuntimeDir(base) };
  for (const [key, value] of Object.entries(env)) {
    savedEnv[key] = process.env[key];
    process.env[key] = value;
  }

  // 1. The Studio from the palette, with the mod open. ----------------------------------------
  let launched = await launchApp({ reuse: folders, moreOptions: 'closed' });
  launches.push(launched);
  let window = launched.window;
  await window.waitForLoadState('domcontentloaded');
  await seedFabricApi(launched);
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${SETUP_ID}`)).toBeVisible({ timeout: 30_000 });

  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await palette.getByTestId('command-palette-input').fill('modpack studio');
  await palette.getByTestId('command-modpacks').click();
  const studio = window.getByTestId('modpacks-dialog');
  await expect(studio).toBeVisible();
  // A view in the editor area, not a dialog over it.
  await expect(window.getByRole('dialog')).toHaveCount(0);
  await expect(studio.getByRole('heading', { name: 'Modpack Studio' })).toBeVisible();
  await expect(studio.getByText('No modpacks yet.')).toBeVisible();

  await studio.getByTestId('modpack-new').click();
  await expect(studio.getByTestId('modpack-name')).toHaveValue('My modpack');
  await studio.getByTestId('modpack-name').fill(MODPACK_NAME);
  await studio.getByTestId('modpack-name').press('Tab');
  await expect(studio.getByTestId('modpack-entry')).toHaveText([MODPACK_NAME]);
  // Only Fabric's mod library until a mod is in it.
  await expect(studio.getByTestId('modpack-player-mod')).toHaveCount(1);
  await expect(studio.getByTestId('modpack-players-count')).toHaveText('1 mod');

  // Add: the card and What players get follow.
  await studio.getByTestId('modpack-add-open-project').click();
  const card = studio.getByTestId('modpack-member');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText(MOD_NAME);
  await expect(card.getByTestId('modpack-member-things')).toHaveText(/\d+ things?|No things yet/);
  await expect(card.getByTestId('modpack-member-picture-0')).toBeVisible();
  await expect(studio.getByTestId('modpack-player-mod')).toHaveCount(2);
  expect((await playerMods(window)).join('|')).toContain(`${MOD_NAME}1.0.0Made with MCSuperMods`);
  await expect(studio.getByTestId('modpack-players-count')).toHaveText('2 mods');

  // Remove: both follow again; the file lists no project.
  await card.getByTestId('modpack-member-remove').click();
  await expect(studio.getByTestId('modpack-member')).toHaveCount(0);
  await expect(studio.getByTestId('modpack-player-mod')).toHaveCount(1);
  const file = (): { name: string; projects: { path: string }[] } =>
    JSON.parse(readFileSync(join(folders.modpackDir, 'msm.modpack.json'), 'utf8')) as {
      name: string;
      projects: { path: string }[];
    };
  expect(file().projects).toEqual([]);

  // Added back for the test.
  await studio.getByTestId('modpack-add-open-project').click();
  await expect(studio.getByTestId('modpack-member')).toHaveCount(1);
  await expect(studio.getByTestId('modpack-player-mod')).toHaveCount(2);
  expect(file()).toMatchObject({ name: MODPACK_NAME, projects: [{ path: '../skyblock' }] });

  // 2. Its own instance, through the card. ----------------------------------------------------
  const state = studio.getByTestId('modpack-instance-state');
  await expect(state).toHaveAttribute('data-state', 'not-made');
  await studio.getByTestId('modpack-test').click();
  const offer = window.getByTestId('instance-offer-dialog');
  await expect(offer).toBeVisible({ timeout: 30_000 });
  await expect(offer).toContainText(packInstance);
  await offer.getByTestId('instance-offer-make').click();
  await expect(offer).toBeHidden({ timeout: 30_000 });
  await expect(studio.getByTestId('modpack-message')).toContainText(
    `into ${packInstance}, the modpack's own instance.`,
    { timeout: 30_000 },
  );
  await expect.poll(() => startsOn(root, packInstance).length, { timeout: 30_000 }).toBe(1);
  const packMods = modsOf(root, packInstance);
  expect(packMods).toContain(MOD_JAR);
  expect(packMods).toContain(`fabric-api-${targetFacts().api}.jar`);
  await expect(state).toHaveAttribute('data-state', 'made', { timeout: 30_000 });
  await expect(state).toContainText(packInstance);
  await expect(studio.getByTestId('modpack-instance-show')).toBeVisible();
  // Only the modpack's own instance: no test instance was made or cleared.
  expect(instanceFolders(root)).toEqual([packInstance]);
  await window.screenshot({ path: join(outputDir, 'modpack-studio-path-studio.png') });

  // Close goes back to the mod.
  await studio.getByTestId('modpacks-close').click();
  await expect(studio).toHaveCount(0);
  await launched.close();
  launches.splice(0);

  // 3. A second launch with no mod open: Home's Your modpacks. --------------------------------
  launched = await launchApp({ reuse: folders, moreOptions: 'closed' });
  launches.push(launched);
  window = launched.window;
  await window.waitForLoadState('domcontentloaded');
  const yourMods = window.getByTestId('home-your-mods');
  const row = window.getByTestId('home-your-modpacks');
  await expect(yourMods).toBeVisible({ timeout: 30_000 });
  await expect(row).toBeVisible();
  await expect(row.getByRole('heading', { name: 'Your modpacks' })).toBeVisible();
  // Under Your mods.
  const modsBox = await yourMods.boundingBox();
  const rowBox = await row.boundingBox();
  expect(rowBox?.y ?? 0).toBeGreaterThan(modsBox?.y ?? 0);
  await expect(row.getByTestId('home-modpack-card-0')).toContainText(MODPACK_NAME);
  await window.screenshot({ path: join(outputDir, 'modpack-studio-path-home.png') });
  await row.getByTestId('home-modpack-0').click();

  const again = window.getByTestId('modpacks-dialog');
  await expect(again.getByTestId('modpack-name')).toHaveValue(MODPACK_NAME);
  await expect(again.getByTestId('modpack-member')).toContainText(MOD_NAME);
  await expect(again.getByTestId('modpack-instance-state')).toHaveAttribute('data-state', 'made', {
    timeout: 30_000,
  });
  // No mod is open, so the Studio offers no "Add the open mod".
  await expect(again.getByTestId('modpack-add-open-project')).toHaveCount(0);
});
