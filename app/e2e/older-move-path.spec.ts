/**
 * Moving a mod between the older Minecraft version and the current ones (ADR 0158 D7, A6;
 * brief B1396), end to end.
 *
 * 1. A library example on the newest version (`examples/flows/snow_coat_cat`, a cat look with a
 *    baby look) moved down: **Move to another Minecraft version…**, found by the words "move my
 *    mod to an older minecraft", lists the older version as "(older version)" before it is
 *    loaded; its report says **What cannot come** (the baby look) and the move is one step. On
 *    the older version the mod is told the newest version is ready, and moves back up as it was.
 * 2. A mod made on the older version from a starter (made as on the newest version and moved
 *    down before it opens) moves up to the newest version through the notice and back down.
 *
 * Versions come from `@msm/targets`, never from literals here.
 */

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { builtInTargets, defaultTargetId } from '@msm/targets';
import { expect, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  outputDir,
  saveMod,
  toast,
  toolbarMenu,
} from './fixtures';

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** The older built-in version and the newest one (the default). */
function versions() {
  const older = builtInTargets.find((entry) => entry.target.support === 'older')?.target;
  const newest = builtInTargets.find((entry) => entry.target.id === defaultTargetId)?.target;
  if (older === undefined || newest === undefined) throw new Error('Two versions are needed.');
  return { older, newest };
}

/** The status bar's version line, with the newer version's mark when there is one. */
const forMinecraft = (label: string): RegExp =>
  new RegExp(`^For ${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:.* is ready)?$`);

/** Opens the move dialog through the command palette with the words people use. */
async function openMoveDialog(window: Page, words: string) {
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill(words);
  await palette.getByTestId('command-upgradeTarget').click();
  await expect(palette).toBeHidden();
  const dialog = window.getByTestId('upgrade-target-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Chooses `targetId` in the open dialog and waits for its report and the move button. */
async function chooseAndWait(window: Page, targetId: string) {
  const dialog = window.getByTestId('upgrade-target-dialog');
  await dialog.getByTestId(`upgrade-target-${targetId}`).click();
  await expect(dialog.getByTestId('upgrade-report')).toBeVisible({ timeout: 90_000 });
  await expect(dialog.getByTestId('upgrade-target-dialog-submit')).toBeEnabled({
    timeout: 90_000,
  });
  return dialog;
}

/** Moves with the open dialog and waits for the toast and the status bar. */
async function move(window: Page, mcVersion: string, label: string) {
  const dialog = window.getByTestId('upgrade-target-dialog');
  await expect(dialog.getByTestId('upgrade-target-dialog-submit')).toHaveText(
    `Move my mod to Minecraft ${mcVersion}`,
  );
  await dialog.getByTestId('upgrade-target-dialog-submit').click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect(toast(window)).toContainText(`Your mod now uses Minecraft ${mcVersion}.`);
  await expect(window.getByTestId('project-target')).toHaveText(forMinecraft(label), {
    timeout: 30_000,
  });
}

function targetsOf(projectDir: string): string[] {
  return (
    JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as { targets: string[] }
  ).targets;
}

test('a library example moved down with what cannot come, and back up as it was', async () => {
  test.setTimeout(300_000);
  const { older, newest } = versions();
  const olderLabel = `Minecraft ${older.mcVersion} (older version)`;
  base = mkdtempSync(join(tmpdir(), 'msm-older-move-'));
  const folders = {
    projectDir: join(base, 'snow_coat_cat'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  cpSync(join(appDir, '..', 'examples', 'flows', 'snow_coat_cat'), folders.projectDir, {
    recursive: true,
  });
  expect(targetsOf(folders.projectDir)).toEqual([newest.id]);
  const catFile = join(
    folders.projectDir,
    'content',
    'msm_examples',
    'cat_variant',
    'snow_coat.json',
  );
  const catBefore = JSON.parse(readFileSync(catFile, 'utf8')) as { data: unknown };
  mkdirSync(outputDir, { recursive: true });

  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  const status = window.getByTestId('project-target');
  await expect(status).toHaveText(forMinecraft(`Minecraft ${newest.mcVersion}`), {
    timeout: 30_000,
  });
  // A mod on the newest version is never told about the older one.
  await expect(window.getByTestId('project-target-newer')).toHaveCount(0);

  // 1. Found by its words; the older version offered before it is loaded. -------------------
  const dialog = await openMoveDialog(window, 'move my mod to an older minecraft');
  await expect(dialog.getByTestId(`upgrade-target-${older.id}`)).toContainText(olderLabel);
  await chooseAndWait(window, older.id);
  const cannot = dialog.getByTestId('upgrade-cannot-come');
  await expect(cannot).toBeVisible();
  await expect(cannot.getByRole('heading')).toHaveText(
    `What cannot come to Minecraft ${older.mcVersion} (1)`,
  );
  await expect(cannot.getByTestId('upgrade-cannot-come-0')).toContainText(
    `The look of a baby of this kind is not on this older version of Minecraft (${older.mcVersion}), so it is left out.`,
  );
  await expect(dialog.getByTestId('upgrade-report-summary')).toContainText(
    `1 part of your mod cannot come to Minecraft ${older.mcVersion}.`,
  );
  await dialog.screenshot({ path: join(outputDir, 'older-move-path-down.png') });
  await move(window, older.mcVersion, olderLabel);

  // 2. On the older version: the newest is ready, and the mod moves back up as it was. ------
  await expect(window.getByTestId('project-target-newer')).toHaveText(
    `${newest.mcVersion} is ready`,
    { timeout: 60_000 },
  );
  await saveMod(window);
  await expect.poll(() => targetsOf(folders.projectDir)).toEqual([older.id]);
  await window.getByTestId('project-target-newer').click();
  await chooseAndWait(window, newest.id);
  await expect(dialog.getByTestId('upgrade-cannot-come')).toHaveCount(0);
  await move(window, newest.mcVersion, `Minecraft ${newest.mcVersion}`);
  await saveMod(window);
  await expect.poll(() => targetsOf(folders.projectDir)).toEqual([newest.id]);
  expect((JSON.parse(readFileSync(catFile, 'utf8')) as { data: unknown }).data).toEqual(
    catBefore.data,
  );
});

test('a mod made on the older version from a starter moves up and back down', async () => {
  test.setTimeout(300_000);
  const { older, newest } = versions();
  const olderLabel = `Minecraft ${older.mcVersion} (older version)`;
  base = mkdtempSync(join(tmpdir(), 'msm-older-made-'));
  const folders = {
    projectDir: join(base, 'ruby_functions'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  await toolbarMenu(window, 'toolbar-new-from-starter');
  const made = window.getByTestId('new-project-dialog');
  await expect(made).toBeVisible();
  await made.getByTestId('starter-picker').getByTestId('starter-function_starter').check();
  await made.getByTestId('new-project-target').selectOption(older.id);
  await expect(made.getByTestId('new-project-target-not-yet')).toBeVisible();
  await made.getByTestId('new-project-dialog-submit').click();
  await expect(made).toBeHidden();
  const status = window.getByTestId('project-target');
  await expect(status).toHaveText(forMinecraft(olderLabel), { timeout: 30_000 });

  // The notice: the newest version is ready for a mod on the older one. ----------------------
  const notice = window.getByTestId('things-to-fix').getByTestId('upgrade-notice');
  await expect(notice).toBeVisible({ timeout: 60_000 });
  await expect(notice.getByTestId('upgrade-notice-text')).toContainText(
    `Minecraft ${newest.mcVersion} is ready for this mod`,
  );
  await notice.getByTestId('upgrade-notice-see').click();
  await expect(window.getByTestId('upgrade-target-dialog')).toBeVisible();
  await chooseAndWait(window, newest.id);
  await move(window, newest.mcVersion, `Minecraft ${newest.mcVersion}`);
  await saveMod(window);
  await expect.poll(() => targetsOf(folders.projectDir)).toEqual([newest.id]);

  // And back down, putting back what the move up recorded. ----------------------------------
  await openMoveDialog(window, 'move to another minecraft version');
  await chooseAndWait(window, older.id);
  await move(window, older.mcVersion, olderLabel);
  await saveMod(window);
  await expect.poll(() => targetsOf(folders.projectDir)).toEqual([older.id]);
});
