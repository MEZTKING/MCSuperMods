/**
 * Targets (ADR 0037; ADR 0149 D5): the Custom ore wizard's last step preselects the default
 * target (the newest release, where new mods start) and says, one line each, what that version
 * does not have yet; choosing the release before it clears the lines, and the project is made
 * there; the status bar shows it; "Move to another Minecraft version…" (File menu, here through
 * the command palette) offers the newer version and shows the report of the move (ADR 0136);
 * **Move my mod to Minecraft X** moves the project, the status bar follows, the resource pack zip
 * is named for the new target and its `pack.mcmeta` carries that target's formats; Undo moves
 * the project back.
 *
 * Target ids, versions and pack formats come from `@msm/targets`, never from literals here.
 */

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TargetFacts } from '@msm/plugin-api';
import { builtInTargets, defaultTargetId, targetById } from '@msm/targets';
import { strFromU8, unzipSync } from 'fflate';
import { expect, type Page, test } from 'playwright/test';
import { type LaunchedApp, launchApp, openToolbarMenu, outputDir, toolbarMenu } from './fixtures';

/** The project folder name; a new project's namespace is derived from it. */
const NAMESPACE = 'amber_e2e';

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

type BuiltInTarget = (typeof builtInTargets)[number]['target'];

/** The built-in target the default follows (the release before it). */
function olderTarget(newer: BuiltInTarget): BuiltInTarget {
  const bundle = builtInTargets.find((entry) => entry.target.id === newer.previous);
  if (bundle === undefined) throw new Error('No built-in target before the default.');
  return bundle.target;
}

/** Whether a built-in target has a Java project (a hook the facts leave out). */
function hasJavaProject(id: string): boolean {
  const target = targetById(id)?.target;
  return target?.loadJavaProject !== undefined || target?.javaProject !== undefined;
}

/** The lines the version picker shows for `target` (ADR 0149 D5). */
function notYetLines(target: TargetFacts): string[] {
  return [
    ...(target.paper === undefined ? ['Paper server plugins: not yet for this version'] : []),
    ...(hasJavaProject(target.id) ? [] : ['Export as a Java project: not yet for this version']),
    ...(target.geckolib === undefined ? ['GeckoLib models: not yet for this version'] : []),
  ];
}

/** The status bar's line for `version`, with the newer version's mark when it shows (ADR 0136 D6). */
function forMinecraft(version: string, newer: string): RegExp {
  const quote = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^For Minecraft ${quote(version)}(?:${quote(newer)} is ready)?$`);
}

/** `.zip` names in `dir`, sorted. */
function zipsIn(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.zip'))
    .sort();
}

/** Exports the resource pack zip into `outDir` (emptied first); returns its name and files. */
async function exportResourcePack(
  window: Page,
  outDir: string,
): Promise<{ name: string; files: Record<string, Uint8Array> }> {
  for (const name of zipsIn(outDir)) rmSync(join(outDir, name));
  await openToolbarMenu(window, 'toolbar-export-menu');
  const item = window.getByTestId('export-resource-zip');
  await expect(item).toBeVisible();
  await expect(item).not.toHaveAttribute('data-disabled', /.*/);
  await item.click();
  await expect.poll(() => zipsIn(outDir), { timeout: 20_000 }).toHaveLength(1);
  const [name] = zipsIn(outDir);
  if (name === undefined) throw new Error('No resource pack zip.');
  return { name, files: unzipSync(new Uint8Array(readFileSync(join(outDir, name)))) };
}

/** The `pack` object of a zip's `pack.mcmeta`. */
function packOf(files: Record<string, Uint8Array>): Record<string, unknown> {
  const bytes = files['pack.mcmeta'];
  if (bytes === undefined) throw new Error('pack.mcmeta is missing from the zip.');
  return (JSON.parse(strFromU8(bytes)) as { pack: Record<string, unknown> }).pack;
}

test('targets: Custom ore wizard on the release before the default, move up, export, undo', async () => {
  base = mkdtempSync(join(tmpdir(), 'msm-targets-'));
  const folders = {
    projectDir: join(base, NAMESPACE),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  // `newer` is the default (where new mods start); the mod is made on `release`, the version
  // before it, and moved up.
  const newer = targetById(defaultTargetId)?.target;
  if (newer === undefined) throw new Error('No default target.');
  const release = olderTarget(newer);
  expect(newer.channel).toBe('release');

  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  // The Custom ore wizard: a new gem name, then Next through the steps. --------------------
  await toolbarMenu(window, 'toolbar-new-from-starter');
  const dialog = window.getByTestId('new-project-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('starter-custom_ore-wizard')).toHaveText('Asks a few questions');
  await dialog.getByTestId('starter-picker').getByTestId('starter-custom_ore').check();
  await expect(dialog.getByTestId('wizard-progress')).toHaveText('Step 1 of 5');
  await dialog.getByTestId('wizard-next').click();
  await expect(dialog.getByTestId('wizard-progress')).toHaveText('Step 2 of 5');
  const oreName = dialog.getByTestId('param-ore_name');
  await expect(oreName).toHaveValue('Ruby');
  await oreName.fill('Amber');
  for (let step = 2; step < 5; step += 1) await dialog.getByTestId('wizard-next').click();
  await expect(dialog.getByTestId('wizard-progress')).toHaveText('Step 5 of 5');
  // The last step's Minecraft version select preselects the default (newest release) target and
  // says what it does not have yet, one line each.
  const select = dialog.getByTestId('new-project-target');
  await expect(select).toHaveValue(newer.id);
  const notYet = dialog.getByTestId('new-project-target-not-yet').locator('li');
  const newerLines = notYetLines(newer);
  expect(newerLines.length).toBeGreaterThan(0);
  await expect(notYet).toHaveText(newerLines);
  // The release before it: the lines follow the choice.
  await select.selectOption(release.id);
  const releaseLines = notYetLines(release);
  if (releaseLines.length === 0) {
    await expect(dialog.getByTestId('new-project-target-not-yet')).toHaveCount(0);
  } else {
    await expect(notYet).toHaveText(releaseLines);
  }
  await expect(dialog.getByTestId('new-project-target-snapshot')).toHaveCount(0);
  await dialog.getByTestId('new-project-dialog-submit').click();
  await expect(dialog).toBeHidden();
  await expect(window.getByTestId(`element-row-${NAMESPACE}:amber_ore`)).toBeVisible();
  await expect(window.getByTestId(`element-row-${NAMESPACE}:amber`)).toBeVisible();

  // The status bar shows the release target without a snapshot badge. ---------------------
  const status = window.getByTestId('project-target');
  await expect(status).toHaveText(forMinecraft(release.mcVersion, newer.mcVersion));
  await expect(window.getByTestId('project-target-snapshot')).toHaveCount(0);

  const before = await exportResourcePack(window, folders.outDir);
  expect(before.name.endsWith(`-${release.id}.zip`)).toBe(true);
  expect(packOf(before.files).pack_format).toBe(release.packFormats.resource.major);

  // Move to another Minecraft version through the palette, by the words people use. --------
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill('new minecraft version');
  await palette.getByTestId('command-upgradeTarget').click();
  await expect(palette).toBeHidden();
  const upgrade = window.getByTestId('upgrade-target-dialog');
  await expect(upgrade).toBeVisible();
  await expect(upgrade.getByTestId('upgrade-target-current')).toContainText(release.mcVersion);
  await expect(upgrade.getByTestId(`upgrade-target-${release.id}`)).toHaveCount(0);
  const option = upgrade.getByTestId(`upgrade-target-${newer.id}`);
  await expect(option).toBeVisible();
  await expect(upgrade.getByTestId(`upgrade-target-${newer.id}-snapshot`)).toHaveCount(0);
  await option.click();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  // The Custom ore project uses no id the newer version removed: nothing to change.
  await expect(upgrade.getByTestId('upgrade-target-summary')).toHaveText('0 changes, 0 problems.');
  await expect(upgrade.getByTestId('upgrade-report-summary')).toHaveText(
    'Nothing in your mod needs changing.',
  );
  await expect(upgrade.getByTestId('upgrade-nothing')).toHaveText(
    /^Nothing in your mod needs changing for Minecraft /,
  );
  await expect(upgrade.getByTestId('upgrade-target-changes')).toHaveCount(0);
  await upgrade.getByTestId('upgrade-target-dialog-submit').click();
  await expect(upgrade).toBeHidden();
  await expect(window.getByTestId('status-toast-text')).toContainText(
    `Your mod now uses Minecraft ${newer.mcVersion}.`,
  );

  // The status bar follows, without a snapshot badge (the newer version is a release). -----
  await expect(status).toHaveText(`For Minecraft ${newer.mcVersion}`);
  await expect(window.getByTestId('project-target-snapshot')).toHaveCount(0);

  // The resource pack is named and formatted for the newer target. -------------------------
  const after = await exportResourcePack(window, folders.outDir);
  expect(after.name.endsWith(`-${newer.id}.zip`)).toBe(true);
  const pack = packOf(after.files);
  const { major, minor } = newer.packFormats.resource;
  expect(pack.pack_format).toBe(major);
  expect(pack.min_format).toEqual([major, minor]);
  expect(pack.max_format).toEqual([major, minor]);
  expect(Object.keys(after.files)).toContain(`assets/${NAMESPACE}/textures/block/amber_ore.png`);

  await window.screenshot({ path: join(outputDir, 'targets-path.png') });

  // Undo moves the project back to the release target; its label is in plain words. --------
  await expect(window.locator('footer')).toContainText(
    `Undo: Move to Minecraft ${newer.mcVersion}`,
  );
  await window.getByTestId('toolbar-undo').click();
  await expect(status).toHaveText(forMinecraft(release.mcVersion, newer.mcVersion));
  await expect(window.getByTestId('project-target-snapshot')).toHaveCount(0);
  const undone = await exportResourcePack(window, folders.outDir);
  expect(undone.name.endsWith(`-${release.id}.zip`)).toBe(true);
  expect(packOf(undone.files).pack_format).toBe(release.packFormats.resource.major);

  await window.getByTestId('toolbar-save').click();
  await expect(window.locator('footer').getByText('Saved', { exact: true })).toBeVisible();
});
