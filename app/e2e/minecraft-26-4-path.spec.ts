/**
 * Minecraft 26.4, the release (ADR 0149, brief B1216; the plan is folded into the ADR's
 * "Close (B1217)"), under SwiftShader WebGL for Try it.
 *
 * 1. A new mod starts on the default version, the newest release, and the version picker says in
 *    one line each what that version does not have yet (D5): Paper server plugins, the Java
 *    project and GeckoLib models, read from the facts.
 * 2. A mod made for the release before it (a copy of the Simple block starter put on that
 *    version): Things to fix says the newer Minecraft is ready; the report names the newer version
 *    and its data and resource pack formats under **What your players need**; **Move my mod**
 *    moves it (D5, ADR 0136).
 * 3. On the newer version a dispense behaviour is added by its name ("Ruby launcher", from
 *    **Dispenser drops it**), set to place a block in its Studio, and named by the block's item
 *    (Edit as raw text). In Try it a dispenser holding the block, powered by a redstone block,
 *    places it (D4).
 * 4. Moved back to the older version, the behaviour is refused in words: its form says that
 *    Minecraft does not have it, and Things to fix names it.
 *
 * Target ids, versions and pack formats come from `@msm/targets`, never from literals here.
 */

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TargetFacts } from '@msm/plugin-api';
import { builtInTargets, defaultTargetId, targetById } from '@msm/targets';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  moveModTo,
  openAddDialog,
  openRawText,
  outputDir,
  putOnTarget,
  toast,
  toolbarMenu,
} from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
const NS = 'msm_starter';
const SIMPLE_BLOCK = join(appDir, '..', 'examples', 'starters', 'simple-block');
const BLOCK = `${NS}:ruby_tiles`;
const BEHAVIOUR = `${NS}:ruby_launcher`;

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

type BuiltInTarget = (typeof builtInTargets)[number]['target'];

/** The default target (where new mods start) and the built-in release before it. */
function versions(): { newer: BuiltInTarget; older: BuiltInTarget } {
  const newer = targetById(defaultTargetId)?.target;
  if (newer === undefined) throw new Error('No default target.');
  const older = builtInTargets.find((entry) => entry.target.id === newer.previous)?.target;
  if (older === undefined) throw new Error('No built-in target before the default.');
  return { newer, older };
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

/** A pack format as the report words it: the major number, and the minor one when it has one. */
const format = (value: { major: number; minor: number }): string =>
  value.minor === 0 ? String(value.major) : `${value.major}.${value.minor}`;

/** A regular expression matching `text` exactly. */
const exactly = (text: string): RegExp =>
  new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);

/** Presses keys on Try it's picture (it holds the keys). */
async function press(canvas: Locator, ...codes: string[]): Promise<void> {
  for (const code of codes) await canvas.press(code);
}

/** Runs commands in Try it's chat box, one after another. */
async function chat(window: Page, canvas: Locator, ...lines: string[]): Promise<void> {
  await canvas.focus();
  await press(canvas, 'KeyT');
  const input = window.getByTestId('tryit-chat-input');
  await expect(input).toBeFocused();
  for (const line of lines) {
    await input.fill(line);
    await input.press('Enter');
  }
  await input.press('Escape');
  await expect(window.getByTestId('tryit-chat')).toBeHidden();
}

/** Opens an element of the mod by its row and waits for its editor. */
async function openElement(window: Page, id: string): Promise<void> {
  const row = window.getByTestId(`element-row-${id}`);
  await expect(async () => {
    await row.click();
    await expect(row).toHaveAttribute('aria-current', 'true', { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/**
 * Replaces the Raw JSON editor's text with `data` and applies it. The text is inserted in one
 * input event on a single line, so Monaco's auto-closing and auto-indent do not touch it.
 */
async function applyRawJson(window: Page, data: unknown): Promise<void> {
  await openRawText(window);
  const panel = window.getByRole('region', { name: 'Raw JSON' });
  const lines = panel.locator('.monaco-editor .view-lines');
  await expect(lines).toBeVisible();
  await panel.locator('.monaco-editor').click({ position: { x: 80, y: 10 } });
  await window.keyboard.press('ControlOrMeta+A');
  await window.keyboard.press('Delete');
  await window.keyboard.insertText(JSON.stringify(data));
  await panel.getByRole('button', { name: 'Apply' }).click();
  await expect(panel.getByRole('button', { name: 'Apply' })).toBeDisabled();
}

test('Minecraft 26.4: new mods start there, a mod moves up, a dispense behaviour plays in Try it, moving back refuses it', async () => {
  test.setTimeout(300_000);
  const { newer, older } = versions();
  expect(newer.channel).toBe('release');
  expect(newer.items?.dispenseBehaviours).toBeDefined();
  expect(older.items?.dispenseBehaviours).toBeUndefined();
  base = mkdtempSync(join(tmpdir(), 'msm-26-4-'));
  const folders = {
    projectDir: join(base, NS),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  cpSync(SIMPLE_BLOCK, folders.projectDir, { recursive: true });
  putOnTarget(folders.projectDir, older.id);
  mkdirSync(outputDir, { recursive: true });

  const launched = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  // 1. A new mod starts on the newest release and says what it does not have yet. -------------
  await toolbarMenu(window, 'toolbar-new-from-starter');
  const dialog = window.getByTestId('new-project-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('starter-picker').getByTestId('starter-recipe_pack').check();
  const select = dialog.getByTestId('new-project-target');
  await expect(select).toHaveValue(newer.id);
  await expect(dialog.getByTestId('new-project-target-snapshot')).toHaveCount(0);
  const lines = notYetLines(newer);
  // Since B1342 the newest release has the Java project; its facts say what else it lacks.
  expect(lines).toHaveLength(
    (newer.paper === undefined ? 1 : 0) + (newer.geckolib === undefined ? 1 : 0),
  );
  expect(lines).not.toContain('Export as a Java project: not yet for this version');
  await expect(dialog.getByTestId('new-project-target-not-yet').locator('li')).toHaveText(lines);
  await window.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // 2. The older mod: the notice, the report's versions and formats, the move. -----------------
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${BLOCK}`)).toBeVisible();
  const status = window.getByTestId('project-target');
  await expect(status).toContainText(`For Minecraft ${older.mcVersion}`);
  await expect(window.getByTestId('project-target-newer')).toHaveText(
    `${newer.mcVersion} is ready`,
  );
  const notice = window.getByTestId('things-to-fix').getByTestId('upgrade-notice');
  await expect(notice).toBeVisible({ timeout: 60_000 });
  await expect(notice.getByTestId('upgrade-notice-text')).toHaveText(
    new RegExp(`^Minecraft ${newer.mcVersion.replaceAll('.', '\\.')} is ready for this mod`),
  );
  await notice.getByTestId('upgrade-notice-see').click();
  const upgrade = window.getByTestId('upgrade-target-dialog');
  await expect(upgrade).toBeVisible();
  await expect(upgrade.getByTestId('upgrade-report')).toBeVisible({ timeout: 60_000 });
  const players = upgrade.getByTestId('upgrade-players');
  const row = (fact: string): Locator => players.getByTestId(`upgrade-players-${fact}`);
  await expect(row('minecraft').locator('td')).toHaveText([older.mcVersion, newer.mcVersion]);
  await expect(row('data-pack-format').locator('td')).toHaveText([
    format(older.packFormats.data),
    format(newer.packFormats.data),
  ]);
  await expect(row('resource-pack-format').locator('td')).toHaveText([
    format(older.packFormats.resource),
    format(newer.packFormats.resource),
  ]);
  const submit = upgrade.getByTestId('upgrade-target-dialog-submit');
  await expect(submit).toHaveText(`Move my mod to Minecraft ${newer.mcVersion}`);
  await expect(submit).toBeEnabled({ timeout: 60_000 });
  await window.screenshot({ path: join(outputDir, 'minecraft-26-4-path-report.png') });
  await submit.click();
  await expect(upgrade).toBeHidden({ timeout: 30_000 });
  await expect(toast(window)).toContainText(`Your mod now uses Minecraft ${newer.mcVersion}.`);
  await expect(status).toHaveText(exactly(`For Minecraft ${newer.mcVersion}`));

  // 3. A dispense behaviour by its name, set to place a block. ---------------------------------
  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  await expect(add).toBeVisible();
  await add.getByTestId('new-element-filter').fill('dispenser drops it');
  await add.getByTestId('template-dispense_drop_item').check();
  await add.getByTestId('new-element-name').fill('Ruby launcher');
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();
  await expect(window.getByTestId(`element-row-${BEHAVIOUR}`)).toBeVisible();
  const studio = window.getByTestId('dispense-studio');
  await expect(studio).toBeVisible({ timeout: 30_000 });
  await expect(studio.getByTestId('dispense-steps-words')).toHaveText('Drops the item.');
  await studio.getByTestId('dispense-step-0-type').selectOption('place_block');
  await expect(studio.getByTestId('dispense-steps-words')).toHaveText(
    /^Places the item.s block in front\.$/,
  );
  // Its live view says what a dispenser does with it, as Try it plays it.
  await expect(window.getByTestId('dispense-live-view')).toBeVisible();

  // The block's item names the behaviour (When a dispenser uses it, written as raw text).
  await openElement(window, BLOCK);
  const file = JSON.parse(
    readFileSync(join(SIMPLE_BLOCK, 'content', NS, 'block', 'ruby_tiles.json'), 'utf8'),
  ) as { data: { item: Record<string, unknown> } };
  const data = {
    ...file.data,
    item: {
      ...file.data.item,
      components: { 'msm:components': { 'minecraft:dispense_behavior': BEHAVIOUR } },
    },
  };
  await applyRawJson(window, data);

  // Try it: a dispenser facing up holds the block; a redstone block beside it powers it. -------
  await window.keyboard.press('F6');
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible();
  await window.getByTestId('tryit-card-close').click();
  const state = window.getByTestId('tryit-state');
  const canvas = window.getByTestId('tryit-canvas');
  const log = window.getByTestId('tryit-log');
  await window.getByTestId('tryit-clock-pause').click();
  await expect(state).toHaveAttribute('data-paused', 'true');
  await chat(
    window,
    canvas,
    `/setblock ~2 ~ ~ minecraft:dispenser[facing=up]{Items:[{Slot:0b,id:"${BLOCK}",count:1}]}`,
    '/setblock ~2 ~ ~1 minecraft:redstone_block',
  );
  await canvas.focus();
  for (let tick = 0; tick < 10; tick += 1) await press(canvas, 'KeyN');
  await expect(log).toContainText(/The dispenser places .*ruby tiles\./);
  await view.screenshot({ path: join(outputDir, 'minecraft-26-4-path-tryit.png') });
  await window.keyboard.press('F6');
  await expect(view).toBeHidden();

  // 4. Moved back, the behaviour is refused in words. -------------------------------------------
  await moveModTo(window, older);
  await openElement(window, BEHAVIOUR);
  await expect(window.getByTestId('element-form-newer-only')).toContainText(
    `Minecraft ${older.mcVersion} does not have this`,
  );
  await expect(window.getByTestId('things-to-fix')).toContainText('Ruby launcher');
});
