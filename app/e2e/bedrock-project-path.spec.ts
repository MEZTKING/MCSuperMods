/**
 * Bedrock projects (ADR 0160), end to end. New project's steps (brief B1427); Test in Bedrock's
 * steps follow in B1434 and the whole path in B1442.
 *
 * 1. Home's **What do you want to make?** with "new bedrock project" runs **New project for Bedrock…**: New project opens with
 *    **Which Minecraft is it for?** on Bedrock, the Bedrock version said first ("For Bedrock …,
 *    made with Minecraft Java …"), the Java version under More options among the versions that
 *    can make Bedrock add-ons only, and no mod loader question.
 * 2. The mod is made: `msm.project.json` says `"msm.edition": "bedrock"` on such a version.
 * 3. Pack settings says the Bedrock version first; **Java** applies at once (one undo step);
 *    **Bedrock** again lists what Bedrock will leave out before it applies.
 *
 * Test in Bedrock's steps (brief B1434, ADR 0160 D5), on a Windows computer made up by
 * `MSM_E2E_BEDROCK_DEV_DIR` (a scratch folder standing for `%APPDATA%`, the links main would open
 * written to its `opened-links.txt`):
 *
 * 4. In a mod for Bedrock the toolbar's door is **Test in Bedrock**: both packs land in the made-up
 *    Bedrock's development folders, `minecraft://` is asked once, and the first time's words say
 *    how to switch the packs on.
 * 5. **Reload** writes them again and says "Leave the world and open it again in Bedrock".
 * 6. **Put it in a Bedrock world…** lists the made-up world by its name and switches the packs on
 *    in it, a copy of its pack lists kept first.
 *
 * Versions come from `@msm/targets` by their facts, never from literals here.
 */

import {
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
import { writeBedrockLevelDat } from '@msm/interop';
import { builtInTargets } from '@msm/targets';
import { expect, test } from 'playwright/test';
import { type LaunchedApp, launchApp, outputDir, saveMod } from './fixtures';

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** The built-in versions that can make Bedrock add-ons (their facts measured; ADR 0160 D-b). */
const bedrockIds = builtInTargets
  .filter((entry) => entry.target.placeTemplate !== undefined)
  .map((entry) => entry.target.id);

/** The mod's settings as saved. */
function savedSettings(projectDir: string): {
  settings: Record<string, unknown>;
  targets: string[];
} {
  return JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    settings: Record<string, unknown>;
    targets: string[];
  };
}

test('a mod for Bedrock: New project for Bedrock…, the edition saved, Pack settings', async () => {
  test.setTimeout(180_000);
  expect(bedrockIds.length).toBeGreaterThan(0);
  base = mkdtempSync(join(tmpdir(), 'msm-bedrock-project-'));
  const folders = {
    projectDir: join(base, 'ruby_bedrock'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  // 1. Home's What do you want to make? starts a mod for Bedrock. ----------------------------
  await window.getByTestId('home-search-field').click();
  const search = window.getByTestId('search-dialog');
  await expect(search).toBeVisible();
  const field = search.getByTestId('search-field');
  const row = search.getByTestId('search-row-command:newBedrockProject').first();
  // The search's index fills in its worker after the window opens: ask again until it answers.
  await expect(async () => {
    await field.fill('');
    await field.fill('new bedrock project');
    await expect(row).toHaveAttribute('aria-selected', 'true', { timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await window.keyboard.press('Enter');
  await expect(search).toBeHidden();

  const dialog = window.getByTestId('new-project-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('edition-choice')).toContainText('Which Minecraft is it for?');
  await expect(dialog.getByTestId('edition-choice-bedrock')).toBeChecked();
  await dialog.getByTestId('starter-picker').getByTestId('starter-function_starter').check();
  await expect(dialog.getByTestId('edition-made-for')).toHaveText(
    /^For Bedrock \d+\.\d+, made with Minecraft Java \S+$/,
    { timeout: 30_000 },
  );
  await expect(dialog.getByTestId('loader-choice')).toHaveCount(0);
  const select = dialog.getByTestId('new-project-target');
  const offered = await select
    .locator('option')
    .evaluateAll((options) => options.map((option) => option.getAttribute('value') ?? ''));
  expect(offered.length).toBeGreaterThan(0);
  for (const id of offered) expect(bedrockIds).toContain(id);
  await dialog.screenshot({ path: join(outputDir, 'bedrock-project-path-new.png') });

  // Java brings Java's picker back, with every version and the loader question. ------------
  await dialog.getByTestId('edition-choice-java').check();
  await expect(dialog.getByTestId('edition-made-for')).toHaveCount(0);
  await expect(dialog.getByTestId('loader-choice')).toBeVisible();
  expect(await select.locator('option').count()).toBeGreaterThanOrEqual(offered.length);
  await dialog.getByTestId('edition-choice-bedrock').check();

  // 2. The mod is made for Bedrock. ----------------------------------------------------------
  await dialog.getByTestId('new-project-dialog-submit').click();
  await expect(dialog).toBeHidden();
  await expect(window.getByTestId('project-target')).toBeVisible({ timeout: 30_000 });
  await saveMod(window);
  const made = savedSettings(folders.projectDir);
  expect(made.settings['msm.edition']).toBe('bedrock');
  expect(bedrockIds).toContain(made.targets[0]);

  // 3. Pack settings: the Bedrock version first, then a change to Java and back. -------------
  await window.getByTestId('element-row-ruby_bedrock:pack').click();
  const edition = window.getByTestId('pack-edition');
  await expect(edition).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('edition-made-for')).toHaveText(/^For Bedrock /, {
    timeout: 30_000,
  });
  await expect(edition.getByTestId('edition-choice-bedrock')).toBeChecked();
  await edition.getByTestId('edition-choice-java').check();
  await expect(edition.getByTestId('edition-choice-java')).toBeChecked();
  await expect(edition.getByTestId('pack-edition-left-out')).toHaveCount(0);
  await expect(window.getByTestId('pack-made-for')).toBeVisible();
  await saveMod(window);
  expect(savedSettings(folders.projectDir).settings['msm.edition']).toBe('java');

  await edition.getByTestId('edition-choice-bedrock').check();
  const leftOut = edition.getByTestId('pack-edition-left-out');
  await expect(leftOut).toBeVisible();
  await expect(leftOut).toContainText('Before your mod is made for Bedrock', { timeout: 30_000 });
  // Worked out by the export's own plan: no failure line.
  await expect(edition.getByRole('alert')).toHaveCount(0);
  await window.screenshot({ path: join(outputDir, 'bedrock-project-path-pack.png') });
  await leftOut.getByTestId('pack-edition-confirm').click();
  await expect(leftOut).toHaveCount(0);
  await expect(edition.getByTestId('edition-choice-bedrock')).toBeChecked();
  await saveMod(window);
  expect(savedSettings(folders.projectDir).settings['msm.edition']).toBe('bedrock');
});

test('Test in Bedrock: the packs in the development folders, Reload, Put it in a Bedrock world…', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-bedrock-test-'));
  const appData = join(base, 'Roaming');
  const comMojang = join(appData, 'Minecraft Bedrock', 'Users', 'Shared', 'games', 'com.mojang');
  const worldDir = join(comMojang, 'minecraftWorlds', 'AbCdEf=');
  mkdirSync(join(worldDir, 'db'), { recursive: true });
  writeFileSync(
    join(worldDir, 'level.dat'),
    writeBedrockLevelDat(10, { t: 10, v: { LevelName: { t: 8, v: 'Ruby world' } } }),
  );
  writeFileSync(join(worldDir, 'db', 'CURRENT'), 'MANIFEST-000001\n');
  const folders = {
    projectDir: join(base, 'ruby_bedrock'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  const before = process.env.MSM_E2E_BEDROCK_DEV_DIR;
  process.env.MSM_E2E_BEDROCK_DEV_DIR = appData;
  let launched: LaunchedApp;
  try {
    launched = await launchApp({ reuse: folders });
  } finally {
    if (before === undefined) delete process.env.MSM_E2E_BEDROCK_DEV_DIR;
    else process.env.MSM_E2E_BEDROCK_DEV_DIR = before;
  }
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  // A mod for Bedrock, as in the first test. -------------------------------------------------
  await window.getByTestId('home-search-field').click();
  const search = window.getByTestId('search-dialog');
  const field = search.getByTestId('search-field');
  const row = search.getByTestId('search-row-command:newBedrockProject').first();
  await expect(async () => {
    await field.fill('');
    await field.fill('new bedrock project');
    await expect(row).toHaveAttribute('aria-selected', 'true', { timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await window.keyboard.press('Enter');
  const dialog = window.getByTestId('new-project-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('starter-picker').getByTestId('starter-function_starter').check();
  await expect(dialog.getByTestId('edition-made-for')).toBeVisible({ timeout: 30_000 });
  await dialog.getByTestId('new-project-dialog-submit').click();
  await expect(dialog).toBeHidden();
  await saveMod(window);

  // 4. Test in Bedrock. ----------------------------------------------------------------------
  const door = window.getByTestId('bedrock-door-test');
  await expect(door).toBeVisible({ timeout: 60_000 });
  await expect(window.getByTestId('play-controls')).toHaveCount(0);
  await door.click();
  const result = window.getByTestId('bedrock-test-dialog');
  await expect(result.getByTestId('bedrock-test-done')).toBeVisible({ timeout: 60_000 });
  await expect(result.getByTestId('bedrock-test-first-time')).toContainText(
    'Switch the packs on in a world',
  );
  await window.screenshot({ path: join(outputDir, 'bedrock-project-path-test.png') });
  expect(readFileSync(join(appData, 'opened-links.txt'), 'utf8')).toBe('minecraft://\n');
  const behaviour = readdirSync(join(comMojang, 'development_behavior_packs')).filter(
    (name) => !name.startsWith('.'),
  );
  const resources = readdirSync(join(comMojang, 'development_resource_packs')).filter(
    (name) => !name.startsWith('.'),
  );
  expect(behaviour).toHaveLength(1);
  expect(resources).toHaveLength(1);
  expect(behaviour[0]).toMatch(/ behaviour$/);
  expect(resources[0]).toMatch(/ resources$/);
  const manifest = JSON.parse(
    readFileSync(
      join(comMojang, 'development_behavior_packs', behaviour[0] ?? '', 'manifest.json'),
      'utf8',
    ),
  ) as { header: { uuid: string } };
  await result.getByTestId('bedrock-test-close').click();
  await expect(result).toBeHidden();

  // 5. Reload. -------------------------------------------------------------------------------
  await window.getByTestId('bedrock-door-menu').click();
  await window.getByTestId('bedrock-door-reload').click();
  await expect(result.getByTestId('bedrock-test-reloaded')).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('Leave the world and open it again in Bedrock.');
  await expect(result).toContainText('If it does not change, close Bedrock and open it again.');
  expect(readFileSync(join(appData, 'opened-links.txt'), 'utf8')).toBe('minecraft://\n');
  await result.getByTestId('bedrock-test-close').click();

  // 6. Put it in a Bedrock world…. -----------------------------------------------------------
  await window.getByTestId('bedrock-door-menu').click();
  await window.getByTestId('bedrock-door-put-in-world').click();
  const worlds = result.getByTestId('bedrock-test-worlds');
  await expect(worlds).toContainText('Ruby world', { timeout: 30_000 });
  await result.getByTestId('bedrock-test-put-in').click();
  await expect(result.getByTestId('bedrock-test-put-done')).toContainText('Ruby world', {
    timeout: 60_000,
  });
  const list = JSON.parse(readFileSync(join(worldDir, 'world_behavior_packs.json'), 'utf8')) as {
    pack_id: string;
  }[];
  expect(list.map((entry) => entry.pack_id)).toEqual([manifest.header.uuid]);
  expect(existsSync(join(folders.msmHome, 'backups', 'bedrock-worlds', 'AbCdEf='))).toBe(true);
});
