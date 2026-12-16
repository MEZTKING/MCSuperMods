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
 * Play on NeoForge joins this spec with B1414.
 */

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultTargetId, targetById } from '@msm/targets';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { expect, test } from 'playwright/test';
import { type LaunchedApp, launchApp, openExport, outputDir, toast } from './fixtures';

const MOD_NAME = 'Neo Bricks';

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
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  // 1. A new mod for Both, then a block. ------------------------------------------------------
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
