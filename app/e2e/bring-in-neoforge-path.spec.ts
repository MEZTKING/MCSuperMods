/**
 * Brought-in NeoForge mods (ADR 0159 D7; brief B1416), end to end over MSM's own made-up NeoForge
 * mod written here at test time: no mod, picture or class file of anyone else's, nothing of
 * Minecraft's or NeoForge's. Minecraft's version comes from the default target's facts.
 *
 * 1. A made-up Prism Launcher folder with a NeoForge instance holding the mod; **Bring in a pack or
 *    mod…** (the palette) from the game, its review **A NeoForge mod**, **Bring it in**: the new mod is made for
 *    NeoForge, and its card says **A NeoForge mod.** without "Play runs Fabric mods only".
 * 2. **Change this mod**: the add-on, made for NeoForge too; a picture changed.
 * 3. **Make a changed copy for my game**: **Put it in my game…** into the NeoForge instance moves
 *    the mod's own file aside, **Put the original back** swaps them again.
 * 4. **Play with it**: Play's first run makes the test instance and the stub launcher (as in
 *    `play-path`) finds the changed copy in its `mods/` in place of the mod.
 *
 * A stand-in runtime of each loader comes from `MSM_E2E_RUNTIME_DIR` (CI's e2e job builds no Java)
 * and a stand-in Fabric API from the download cache, so the run is offline whichever loader
 * Play's test instance is on.
 */

import { createHash } from 'node:crypto';
import {
  chmodSync,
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
import { strToU8, zipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  jsonText,
  madeUpClassFile,
  zipOf,
} from '../../packages/interop/test/helpers/made-up-packs';
import { makeMmcRoot } from '../test/helpers/fake-launchers';
import { appDir, type LaunchedApp, launchApp, outputDir } from './fixtures';
import { checkerPng } from './png';

const NS = 'msm_neo_glow';
const MOD_NAME = 'MSM Neo Glow';
const JAR = 'msm-neo-glow-1.0.0.jar';
const CHANGED = 'msm-neo-glow-1.0.0-changed.jar';
const INSTANCE = 'MSM Neo Game';

function target() {
  const found = targetById(defaultTargetId)?.target;
  if (found === undefined) throw new Error('No default target.');
  return found;
}

/** A made-up NeoForge mod: its description, its class, a picture and its words; MIT. */
function neoGlowJar(): Uint8Array {
  return zipOf({
    'META-INF/MANIFEST.MF': 'Manifest-Version: 1.0\r\n\r\n',
    'META-INF/neoforge.mods.toml': [
      'modLoader = "javafml"',
      'loaderVersion = "[1,)"',
      'license = "MIT"',
      '[[mods]]',
      `modId = "${NS}"`,
      'version = "1.0.0"',
      `displayName = "${MOD_NAME}"`,
      'authors = "MSM Tester"',
      'description = "A NeoForge mod MSM wrote for its tests."',
      `[[dependencies.${NS}]]`,
      'modId = "neoforge"',
      'type = "required"',
      'versionRange = "[1,)"',
      `[[dependencies.${NS}]]`,
      'modId = "minecraft"',
      'type = "required"',
      `versionRange = "[${target().mcVersion},)"`,
      '',
    ].join('\n'),
    'msm/neoglow/NeoGlowMod.class': madeUpClassFile({ name: 'msm/neoglow/NeoGlowMod' }),
    [`assets/${NS}/textures/item/glow_dust.png`]: new Uint8Array(
      checkerPng(16, [240, 220, 90, 255], [200, 160, 40, 255]),
    ),
    [`assets/${NS}/lang/en_us.json`]: jsonText({ [`item.${NS}.glow_dust`]: 'Glow Dust' }),
  });
}

/** Stand-in runtimes of both loaders for the default version, named as Gradle names them. */
function makeRuntimeDir(into: string): string {
  const dir = join(into, 'runtime');
  mkdirSync(dir, { recursive: true });
  const key = target().mcVersion.split('-')[0] as string;
  const fabric = zipSync({
    'fabric.mod.json': strToU8(
      JSON.stringify({ id: 'msm_runtime', schemaVersion: 1, version: `0.0.0-e2e+mc${key}` }),
    ),
  });
  writeFileSync(join(dir, `msm_runtime-0.0.0-e2e+mc${key}.jar`), fabric);
  const neoforge = zipSync({
    'META-INF/neoforge.mods.toml': strToU8('modLoader = "javafml"\n'),
  });
  writeFileSync(join(dir, `msm_runtime-0.0.0-e2e+mc${key}-neoforge.jar`), neoforge);
  return dir;
}

/** Puts a stand-in Fabric API jar into the app's download cache, so Play never downloads. */
async function seedFabricApi(launched: LaunchedApp): Promise<void> {
  const api = target().fabric?.api;
  if (api === undefined) return;
  const userData = await launched.app.evaluate(({ app }) => app.getPath('userData'));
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

/** The stub launcher as the Prism folder's program (`play-path`'s). */
function addStubLauncher(root: string): void {
  copyFileSync(join(appDir, 'e2e', 'assets', 'stub-launcher.mjs'), join(root, 'stub-launcher.mjs'));
  const program = join(root, 'prismlauncher');
  writeFileSync(
    program,
    `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(root, 'stub-launcher.mjs'))} "$@"\n`,
  );
  chmodSync(program, 0o755);
}

interface StubEvent {
  event: string;
  pid: number;
  mods?: string[];
}

function stubLog(root: string): StubEvent[] {
  const path = join(root, 'stub-log.jsonl');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as StubEvent);
}

/** The settings of the mod named `name` below `root` (its `msm.project.json`, at most 3 deep). */
function settingsOf(root: string, name: string): Record<string, unknown> {
  const walk = (folder: string, depth: number): string[] => {
    if (depth > 3 || !existsSync(folder)) return [];
    const here = existsSync(join(folder, 'msm.project.json')) ? [folder] : [];
    const below = readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .flatMap((entry) => walk(join(folder, entry.name), depth + 1));
    return [...here, ...below];
  };
  for (const folder of walk(root, 0)) {
    const file = JSON.parse(readFileSync(join(folder, 'msm.project.json'), 'utf8')) as {
      name?: string;
      settings?: Record<string, unknown>;
    };
    if (file.name === name) return file.settings ?? {};
  }
  throw new Error(`No mod named ${name} below ${root}.`);
}

let base: string | undefined;
let launched: LaunchedApp | undefined;
let prismRoot: string | undefined;
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  if (prismRoot !== undefined) {
    writeFileSync(join(prismRoot, 'stop'), '');
    for (const pid of new Set(stubLog(prismRoot).map((entry) => entry.pid))) {
      try {
        process.kill(pid);
      } catch {
        // Already gone.
      }
    }
  }
  prismRoot = undefined;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const key of Object.keys(savedEnv)) delete savedEnv[key];
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** Runs a palette command by typing `query` and clicking `command-<id>`. */
async function palette(window: Page, query: string, id: string): Promise<void> {
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const box = window.getByTestId('command-palette');
  await expect(box).toBeVisible();
  await box.getByTestId('command-palette-input').fill(query);
  await box.getByTestId(`command-${id}`).click();
  await expect(box).toBeHidden();
}

/** Waits for the Bring in dialog's review. */
async function review(dialog: Locator): Promise<Locator> {
  const shown = dialog.getByTestId('bring-in-review');
  await expect(shown).toBeVisible({ timeout: 60_000 });
  return shown;
}

/** Names the new mod, puts it in the e2e's own folder and brings it in; waits for its page. */
async function bringItIn(window: Page, dialog: Locator, name: string): Promise<Locator> {
  const shown = await review(dialog);
  await shown.getByTestId('bring-in-name').fill(name);
  await shown.getByTestId('bring-in-change-folder').click();
  await expect(shown.getByTestId('bring-in-folder')).toContainText('It goes in');
  await shown.getByTestId('bring-in-bring-it-in').click();
  await expect(dialog).toBeHidden({ timeout: 90_000 });
  const page = window.getByTestId('whats-in-mod');
  await expect(page).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('whats-in-mod-summary')).toBeVisible({ timeout: 60_000 });
  return page;
}

test('Bring in a NeoForge mod: its page, Change this mod, a changed copy, Play with it', async () => {
  test.setTimeout(300_000);
  base = mkdtempSync(join(tmpdir(), 'msm-bring-in-neoforge-'));
  const folders = {
    projectDir: join(base, 'project'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  for (const dir of Object.values(folders)) mkdirSync(dir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });

  // A made-up Prism Launcher folder: a NeoForge game with the mod, and the stub as its program.
  const prism = await makeMmcRoot(join(base, 'PrismLauncher'), {
    instances: [
      {
        folder: INSTANCE,
        name: INSTANCE,
        mcVersion: target().mcVersion,
        loader: { uid: 'net.neoforged', version: '99.0.1-beta' },
        worlds: [],
      },
    ],
  });
  prismRoot = prism.root;
  addStubLauncher(prism.root);
  const gameMods = join(prism.gameDir(INSTANCE), 'mods');
  mkdirSync(gameMods, { recursive: true });
  writeFileSync(join(gameMods, JAR), neoGlowJar());
  writeFileSync(
    join(folders.msmHome, 'settings.json'),
    `${JSON.stringify(
      { launchers: { curseForgeRoots: [], multimcRoots: [], prismDataDirs: [prism.root] } },
      null,
      2,
    )}\n`,
  );
  const env = { PRISMLAUNCHER_DATA_DIR: prism.root, MSM_E2E_RUNTIME_DIR: makeRuntimeDir(base) };
  for (const [key, value] of Object.entries(env)) {
    savedEnv[key] = process.env[key];
    process.env[key] = value;
  }

  launched = await launchApp({ reuse: folders });
  const { window } = launched;
  const pageErrors: string[] = [];
  window.on('pageerror', (error) => pageErrors.push(error.message));
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });
  await expect(window.getByTestId('home')).toBeVisible({ timeout: 30_000 });
  await seedFabricApi(launched);

  // 1. The NeoForge mod from my game, brought in. --------------------------------------------
  await palette(window, 'bring in a pack or mod', 'bringIn');
  const dialog = window.getByTestId('bring-in-dialog');
  await dialog.getByTestId('bring-in-show-game').click();
  const game = dialog.getByTestId('bring-in-game');
  await expect(game).toBeVisible({ timeout: 30_000 });
  await game.getByTestId('bring-in-game-source').filter({ hasText: JAR }).click();
  const shown = await review(dialog);
  await expect(shown.getByTestId('bring-in-what')).toContainText('A NeoForge mod');
  const page = await bringItIn(window, dialog, MOD_NAME);
  const card = page.getByTestId('mod-card-meta');
  await expect(card).toContainText('A NeoForge mod.', { timeout: 30_000 });
  await expect(card).toContainText(MOD_NAME);
  // Play runs NeoForge mods: no "Play runs Fabric mods only" on its card.
  await expect(page.getByTestId('mod-card-loader')).toHaveCount(0);
  await expect(page).not.toContainText('Play runs Fabric mods only');
  expect(settingsOf(base, MOD_NAME)['msm.loaders']).toEqual(['neoforge']);
  await page.screenshot({ path: join(outputDir, 'bring-in-neoforge-path-page.png') });

  // 2. Change this mod: the add-on, made for NeoForge too, and a picture changed. -------------
  await page.getByTestId('add-on-make-button').click();
  const addOn = window.getByTestId('whats-in-mod').getByTestId('add-on-part');
  await expect(addOn).toBeVisible({ timeout: 60_000 });
  await expect(addOn.getByTestId('add-on-no-changes')).toBeVisible({ timeout: 60_000 });
  expect(settingsOf(base, `${MOD_NAME} changes`)['msm.loaders']).toEqual(['neoforge']);
  await addOn.getByRole('searchbox').fill('glow dust');
  const pictureRow = addOn.getByTestId('add-on-files').locator('li').first();
  await expect(pictureRow).toBeVisible();
  await pictureRow.getByTestId('add-on-change-this').click();
  await expect(addOn.getByTestId('add-on-change')).toHaveCount(1, { timeout: 30_000 });

  // 3. A changed copy, into the NeoForge game and back out. -----------------------------------
  const copy = window.getByTestId('whats-in-mod').getByTestId('changed-copy-part');
  await expect(copy).toBeVisible({ timeout: 30_000 });
  await copy.getByTestId('changed-copy-make').click();
  await expect(copy.getByTestId('changed-copy-made')).toContainText('Your changed copy is ready:', {
    timeout: 60_000,
  });
  await copy.getByTestId('changed-copy-put-in').click();
  const games = copy.getByTestId('changed-copy-games');
  await expect(games).toBeVisible({ timeout: 30_000 });
  await games.getByLabel(INSTANCE, { exact: false }).check();
  await games.getByTestId('changed-copy-put-in-go').click();
  await expect(copy.getByTestId('changed-copy-said')).toContainText(
    `${MOD_NAME}'s own file waits beside it until you put it back.`,
    { timeout: 30_000 },
  );
  const inMods = (): string[] => readdirSync(gameMods).filter((name) => name.endsWith('.jar'));
  expect(inMods()).toEqual([CHANGED]);
  expect(readdirSync(join(gameMods, '.msm-replaced'))).toContain(JAR);
  await copy.screenshot({ path: join(outputDir, 'bring-in-neoforge-path-changed-copy.png') });
  await copy.getByTestId('changed-copy-put-back').click();
  await expect(copy.getByTestId('changed-copy-said')).toContainText(
    `${MOD_NAME}'s own file is back in`,
    { timeout: 30_000 },
  );
  expect(inMods()).toEqual([JAR]);

  // 4. Play with it: the test instance gets the changed copy in place of the mod. -------------
  await copy.getByTestId('changed-copy-play').click();
  // The first Play shows what it will make (ADR 0133 D3, B765): make it and play.
  await window.getByTestId('instance-offer-make').click();
  await expect
    .poll(() => stubLog(prism.root).filter((entry) => entry.event === 'play').length, {
      timeout: 60_000,
    })
    .toBe(1);
  // The game started with the changed copy in its mods folder and not the mod's own file.
  const played = stubLog(prism.root).find((entry) => entry.event === 'start');
  expect(played?.mods).toContain(CHANGED);
  expect(played?.mods).not.toContain(JAR);
  await expect(copy.getByTestId('changed-copy-plays')).toBeVisible();
  // The user's own game is as it was.
  expect(inMods()).toEqual([JAR]);

  expect(pageErrors).toEqual([]);
});
