/**
 * **Export as a mod…** for a mod made for both loaders (ADR 0159 D6; brief B1412). A brand-new
 * install (`MSM_E2E_NEW_INSTALL`) opens Home with no mod.
 *
 * 1. Home's **New** makes a mod by name with **Both** chosen under More options' **Which mod
 *    loader is it for?** (B1407), and the Creator's Simple block puts a block in it.
 * 2. More > Export > **Export as a mod…** opens the dialog with one row a loader, Fabric and
 *    NeoForge, both ticked; **Export…** saves `<mod id>-<version>+fabric.jar` and
 *    `<mod id>-<version>+neoforge.jar` (the save dialogs answered by `MSM_E2E_OUT_DIR`).
 * 3. The two jars hold the same `msm/`, `data/` and `assets/` entries byte for byte, the block's
 *    among them; the NeoForge jar has `META-INF/neoforge.mods.toml` and the NeoForge runtime under
 *    `META-INF/jarjar/`, the Fabric jar `fabric.mod.json`.
 *
 * Both runtimes come from `MSM_E2E_RUNTIME_DIR` as stand-ins named as Gradle names them (CI's e2e
 * job builds no Java, as for the Fabric runtime's stand-in in `one-mode-path.spec.ts`).
 *
 * **Play on NeoForge** (ADR 0159 D6, B1414), against `play-path.spec.ts`' stub launcher in a fake
 * Prism data folder (`PRISMLAUNCHER_DATA_DIR`): the same mod for Both, then Play's menu offers
 * **Play on NeoForge**; the card makes `MCSuperMods Test NeoForge (<mc>)`, whose `mmc-pack.json`
 * holds the target's NeoForge component at its pinned build and no Fabric Loader, its `mods/`
 * the NeoForge jar alone (no Fabric API is downloaded or put in), its dev files as Fabric's, and
 * the stub opens the test world.
 */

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
import { strToU8, unzipSync, zipSync } from 'fflate';
import { expect, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, openExport, outputDir, toast } from './fixtures';

const MOD_NAME = 'Neo Bricks';

let base: string | undefined;
let launched: LaunchedApp | undefined;
let prismRoot: string | undefined;
const savedEnv: Record<string, string | undefined> = {};

/** What the stub launcher logged, one object per line. */
function stubLog(root: string): { event: string; pid: number; world?: string }[] {
  const path = join(root, 'stub-log.jsonl');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as { event: string; pid: number; world?: string });
}

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  if (prismRoot !== undefined) {
    // Stop every stub still running (it also stops by itself after five minutes).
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

/** A folder with stand-in Fabric and NeoForge runtimes for the default version. */
function makeRuntimeDir(into: string): string {
  const dir = join(into, 'runtime');
  mkdirSync(dir, { recursive: true });
  const mcVersion = targetById(defaultTargetId)?.target.mcVersion ?? '';
  const key = mcVersion.split('-')[0];
  const fabric = zipSync({
    'fabric.mod.json': strToU8(
      JSON.stringify({ id: 'msm_runtime', schemaVersion: 1, version: '0.0.0-e2e' }),
    ),
  });
  writeFileSync(join(dir, `msm_runtime-0.0.0-e2e+mc${key}.jar`), fabric);
  const neoforge = zipSync({
    'META-INF/neoforge.mods.toml': strToU8('modLoader = "javafml"\n'),
  });
  writeFileSync(join(dir, `msm_runtime-0.0.0-e2e+mc${key}-neoforge.jar`), neoforge);
  return dir;
}

/** A fake Prism data folder whose program is the stub launcher (as `play-path.spec.ts`). */
function makePrismRoot(into: string): string {
  const root = join(into, 'prism');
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

/** Home's New makes a mod for Both, and the Creator's Simple block puts a block in it. */
async function newModForBoth(window: Page): Promise<void> {
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await newMod.getByTestId('new-mod-name').fill(MOD_NAME);
  const both = newMod.getByTestId('loader-choice-both');
  if (!(await both.isVisible())) await newMod.getByTestId('more-options-new-mod').click();
  await both.check();
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();

  await window.getByTestId('toolbar-home').click();
  await home.getByTestId('home-tile-block').click();
  const creator = window.getByTestId('creator-dialog');
  await expect(creator).toBeVisible();
  await creator.getByTestId('creator-flow-simple-block').first().click();
  await creator.getByTestId('param-block_name').fill('Neo Brick');
  const create = creator.getByTestId('creator-create');
  await expect(create).toBeEnabled({ timeout: 30_000 });
  await create.click();
  await expect(creator).toBeHidden({ timeout: 30_000 });
}

/** Sets an environment variable for this test only. */
function setEnv(key: string, value: string): void {
  if (!(key in savedEnv)) savedEnv[key] = process.env[key];
  process.env[key] = value;
}

/** A jar's entries under `msm/`, `data/` and `assets/`. */
function contentOf(entries: Record<string, Uint8Array>): Record<string, Uint8Array> {
  return Object.fromEntries(
    Object.entries(entries).filter(([path]) => /^(msm|data|assets)\//.test(path)),
  );
}

test('neoforge: a mod made for both loaders exports one jar a loader with the same files', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-e2e-neoforge-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  setEnv('MSM_E2E_NEW_INSTALL', '1');
  setEnv('MSM_E2E_RUNTIME_DIR', makeRuntimeDir(base));

  launched = await launchApp({ reuse: folders });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  // 1. A new mod for Both, then a block. ------------------------------------------------------
  await newModForBoth(window);

  // 2. Export as a mod…: a row a loader, both ticked. ----------------------------------------
  await openExport(window, 'export-fabric-jar');
  const dialog = window.getByTestId('fabric-jar-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('mod-loader-row-fabric')).toContainText('Fabric');
  await expect(dialog.getByTestId('mod-loader-row-neoforge')).toContainText(
    'For Minecraft with NeoForge.',
  );
  await expect(dialog.getByTestId('mod-loader-tick-fabric')).toBeChecked();
  await expect(dialog.getByTestId('mod-loader-tick-neoforge')).toBeChecked();
  await dialog.getByTestId('fabric-jar-dialog-submit').click();
  await expect(dialog).toBeHidden();
  await expect(toast(window)).toContainText('one for NeoForge', { timeout: 60_000 });

  // 3. Two jars with the same content. -------------------------------------------------------
  const jars = readdirSync(folders.outDir).filter((name) => name.endsWith('.jar'));
  const fabricName = jars.find((name) => name.endsWith('+fabric.jar'));
  const neoforgeName = jars.find((name) => name.endsWith('+neoforge.jar'));
  expect(fabricName).toBeDefined();
  expect(neoforgeName).toBeDefined();
  expect(fabricName?.replace('+fabric.jar', '')).toBe(neoforgeName?.replace('+neoforge.jar', ''));
  const fabric = unzipSync(readFileSync(join(folders.outDir, fabricName ?? '')));
  const neoforge = unzipSync(readFileSync(join(folders.outDir, neoforgeName ?? '')));
  expect(fabric['fabric.mod.json']).toBeDefined();
  expect(neoforge['META-INF/neoforge.mods.toml']).toBeDefined();
  expect(neoforge['fabric.mod.json']).toBeUndefined();
  expect(
    Object.keys(neoforge).some((path) => /^META-INF\/jarjar\/msm_runtime-.+\.jar$/.test(path)),
  ).toBe(true);
  const content = contentOf(fabric);
  expect(Object.keys(content).some((path) => /^assets\/.+\/neo_brick\.json$/.test(path))).toBe(
    true,
  );
  expect(contentOf(neoforge)).toEqual(content);
});

test('neoforge: Play on NeoForge makes the NeoForge test instance with the NeoForge jar alone', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-e2e-neoforge-play-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  const root = makePrismRoot(base);
  prismRoot = root;
  setEnv('MSM_E2E_NEW_INSTALL', '1');
  setEnv('MSM_E2E_RUNTIME_DIR', makeRuntimeDir(base));
  setEnv('PRISMLAUNCHER_DATA_DIR', root);
  const target = targetById(defaultTargetId)?.target;
  const facts = await target?.loadNeoForgeFacts?.();
  expect(facts).toBeDefined();
  const mcVersion = target?.mcVersion ?? '';

  launched = await launchApp({ reuse: folders });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await newModForBoth(window);

  // Play's menu: the mod is made for both, so the other loader is offered. -------------------
  await window.getByTestId('play-menu').click();
  const playOn = window.getByTestId('play-menu-play-neoforge');
  await expect(playOn).toContainText('Play on NeoForge');
  await playOn.click();
  await window.getByTestId('instance-offer-make').click();
  await expect(toast(window)).toContainText('Made the test instance', { timeout: 30_000 });
  const chip = window.getByTestId('play-chip');
  await expect(chip).toHaveAttribute('data-state', 'test-world', { timeout: 30_000 });

  // The NeoForge test instance by its recipe. ------------------------------------------------
  const instanceDir = join(root, 'instances', `MCSuperMods Test NeoForge (${mcVersion})`);
  const pack = JSON.parse(readFileSync(join(instanceDir, 'mmc-pack.json'), 'utf8')) as {
    components: { uid: string; version?: string }[];
  };
  expect(pack.components).toContainEqual(
    expect.objectContaining({ uid: facts?.launchers.prism.uid, version: facts?.version }),
  );
  expect(pack.components.some((component) => component.uid.includes('fabric'))).toBe(false);
  // The Fabric test instance was not made.
  expect(existsSync(join(root, 'instances', `MCSuperMods Test (${mcVersion})`))).toBe(false);

  const gameDir = join(instanceDir, 'minecraft');
  const mods = readdirSync(join(gameDir, 'mods')).filter((name) => name.endsWith('.jar'));
  expect(mods).toHaveLength(1);
  const jar = unzipSync(readFileSync(join(gameDir, 'mods', mods[0] ?? '')));
  expect(jar['META-INF/neoforge.mods.toml']).toBeDefined();
  expect(jar['fabric.mod.json']).toBeUndefined();
  expect(Object.keys(jar).some((path) => /^assets\/.+\/neo_brick\.json$/.test(path))).toBe(true);

  // The dev files as Fabric's, and the stub opened the test world.
  const dev = JSON.parse(readFileSync(join(gameDir, 'msm-dev', 'dev.json'), 'utf8')) as {
    world: string;
  };
  expect(dev.world).toMatch(/^msm-test-/);
  expect(readFileSync(join(gameDir, 'options.txt'), 'utf8')).toContain('file/msm-dev');
  await expect.poll(() => stubLog(root).filter((entry) => entry.event === 'play').length).toBe(1);
  expect(stubLog(root).find((entry) => entry.event === 'play')?.world).toBe(dev.world);
});
