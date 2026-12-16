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
 * Versions come from `@msm/targets` by their facts, never from literals here.
 */

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
