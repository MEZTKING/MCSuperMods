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
 * The whole path (brief B1442, ADR 0160 D10), over MSM's own made-up mod and computer:
 *
 * 7. `fixtures/sample-bedrock-addon` exported for Bedrock in a first launch, so Bring in has
 *    MSM's own `.mcaddon` to read later.
 * 8. A new mod for Bedrock. The Add dialog marks each template (**Goes to Bedrock**, **Goes with
 *    changes**) and folds the Java-only ones under **Java only** with the kind's sentence.
 * 9. A block whose id Bedrock does not take (`-`): the Name section's note and **Fix it**; a
 *    stack size Bedrock leaves out: its note at its field in Every setting, the section head's
 *    note in the Studio's head box **On Bedrock**.
 * 10. The status bar's count, a Java-only thing's badge in the element list, a Things to fix
 *    warning with **Show me** and the name's error put right by **Fix it** (one rename).
 * 11. **On Bedrock** the first preview tab; More options > **Bedrock only** adds a component to
 *    the block's Bedrock file, shown merged in the tab; **A Bedrock file of your own** in its
 *    Studio and the tab; a recipe's **Bedrock only** ticks the stonecutter, shown merged in the
 *    tab (B1446).
 * 12. Pack settings to **Both**: Play first and **Test in Bedrock** beside it, which writes the
 *    packs into `MSM_E2E_BEDROCK_DEV_DIR`'s made-up Bedrock.
 * 13. Bring in of the sample's add-on into the open mod: its files come back as Bedrock files of
 *    your own.
 * 14. A mod for Java in a third launch shows none of it.
 *
 * A mod made for Bedrock alone in the app (brief B1496, ADR 0163 D7):
 *
 * 15. New project for Bedrock in a folder named `minecraft` makes nothing and says why.
 * 16. File > **Play** and the palette's **Reload** go to Test in Bedrock and its Reload.
 * 17. **Move to another Minecraft version…** refuses a version that cannot make Bedrock add-ons.
 *
 * Versions come from `@msm/targets` by their facts, never from literals here.
 */

import {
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
import { writeBedrockLevelDat } from '@msm/interop';
import { builtInTargets } from '@msm/targets';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  type LaunchOptions,
  launchApp,
  openAddDialog,
  openEverySetting,
  outputDir,
  saveMod,
  toolbarMenu,
} from './fixtures';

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

/** The built-in versions that cannot make Bedrock add-ons (no add-on facts' hook). */
const noBedrockIds = builtInTargets
  .filter((entry) => entry.target.loadBedrockAddonFacts === undefined)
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
  const { appData, comMojang, worldDir } = madeUpBedrock(base);
  const folders = {
    projectDir: join(base, 'ruby_bedrock'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  const launched = await launchWithBedrock(appData, { reuse: folders });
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

// The whole path (B1442). ----------------------------------------------------------------------

/** `fixtures/sample-bedrock-addon`, MSM's own made-up mod, and its namespace. */
const SAMPLE = join(appDir, '..', 'fixtures', 'sample-bedrock-addon');
const SAMPLE_NS = 'msm_sample_bedrock';
/** Software WebGL, so the On Bedrock tab's views draw under xvfb (as in `export-bedrock-path`). */
const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
/** The status bar's count once worked out (B1437). */
const COUNT = /^Bedrock: (\d+) things? goe?s?, (\d+) with changes, (\d+) left out$/;

/**
 * A made-up Windows computer for Test in Bedrock: its `%APPDATA%` (for `MSM_E2E_BEDROCK_DEV_DIR`)
 * with Bedrock's `com.mojang` folder and one closed world, "Ruby world".
 */
function madeUpBedrock(base: string): { appData: string; comMojang: string; worldDir: string } {
  const appData = join(base, 'Roaming');
  const comMojang = join(appData, 'Minecraft Bedrock', 'Users', 'Shared', 'games', 'com.mojang');
  const worldDir = join(comMojang, 'minecraftWorlds', 'AbCdEf=');
  mkdirSync(join(worldDir, 'db'), { recursive: true });
  writeFileSync(
    join(worldDir, 'level.dat'),
    writeBedrockLevelDat(10, { t: 10, v: { LevelName: { t: 8, v: 'Ruby world' } } }),
  );
  writeFileSync(join(worldDir, 'db', 'CURRENT'), 'MANIFEST-000001\n');
  return { appData, comMojang, worldDir };
}

/** Launches the app with `MSM_E2E_BEDROCK_DEV_DIR` set to `appData` for this launch only. */
async function launchWithBedrock(appData: string, options: LaunchOptions): Promise<LaunchedApp> {
  const before = process.env.MSM_E2E_BEDROCK_DEV_DIR;
  process.env.MSM_E2E_BEDROCK_DEV_DIR = appData;
  try {
    return await launchApp(options);
  } finally {
    if (before === undefined) delete process.env.MSM_E2E_BEDROCK_DEV_DIR;
    else process.env.MSM_E2E_BEDROCK_DEV_DIR = before;
  }
}

/**
 * A new mod from Home's **What do you want to make?** ("new bedrock project"), made for
 * `edition`, from `starter`, in the launch's project folder.
 */
async function newModFor(
  window: Page,
  edition: 'bedrock' | 'java',
  starter = 'function_starter',
): Promise<void> {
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
  await dialog.getByTestId(`edition-choice-${edition}`).check();
  await dialog.getByTestId('starter-picker').getByTestId(`starter-${starter}`).check();
  if (edition === 'bedrock') {
    await expect(dialog.getByTestId('edition-made-for')).toBeVisible({ timeout: 30_000 });
  }
  await dialog.getByTestId('new-project-dialog-submit').click();
  await expect(dialog).toBeHidden();
  await expect(window.getByTestId('project-target')).toBeVisible({ timeout: 30_000 });
  await saveMod(window);
}

/** Adds a thing from template `templateId` through the Add dialog, with its own id `path`. */
async function addThing(
  window: Page,
  filter: string,
  templateId: string,
  name: string,
  path: string,
): Promise<Locator> {
  await openAddDialog(window);
  const dialog = window.getByTestId('new-element-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('new-element-filter').fill(filter);
  const template = dialog.getByTestId(`template-${templateId}`);
  await expect(template).toBeVisible();
  await template.check();
  await dialog.getByTestId('new-element-name').fill(name);
  await dialog.getByTestId('new-element-id-field').fill(path);
  await dialog.getByTestId('new-element-dialog-submit').click();
  await expect(dialog).toBeHidden();
  return dialog;
}

/** Opens the command palette, types `query` and runs command `id`. */
async function runCommand(window: Page, query: string, id: string): Promise<void> {
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill(query);
  await palette.getByTestId(`command-${id}`).click();
  await expect(palette).toBeHidden();
}

/** Clicks File > `labels[0]` > `labels[1]`… in the application menu. */
async function fileMenu(app: LaunchedApp, ...labels: string[]): Promise<void> {
  await app.app.evaluate(({ Menu, BrowserWindow }, names) => {
    let items = Menu.getApplicationMenu()?.items.find((item) => item.label === 'File')?.submenu;
    let entry: Electron.MenuItem | undefined;
    for (const name of names) {
      entry = items?.items.find((item) => item.label === name);
      if (entry === undefined) throw new Error(`File has no entry ${names.join(' > ')}.`);
      items = entry.submenu;
    }
    entry?.click(undefined, BrowserWindow.getAllWindows()[0], undefined);
  }, labels);
}

/** The saved files of kind folder `folder` under the mod's `content/<ns>/`, by path, sorted. */
function savedThings(projectDir: string, ns: string, folder: string): string[] {
  const dir = join(projectDir, 'content', ns, folder);
  if (!existsSync(dir)) return [];
  return (readdirSync(dir, { recursive: true }) as string[])
    .filter((path) => path.endsWith('.json'))
    .map((path) => path.split('\\').join('/'))
    .sort();
}

test('a mod for Bedrock, whole: marks, notes, Things to fix, the count, Bedrock only, Both, Test in Bedrock, Bring in, and a Java mod without any of it', async () => {
  test.setTimeout(480_000);
  base = mkdtempSync(join(tmpdir(), 'msm-bedrock-whole-'));
  const { appData, comMojang } = madeUpBedrock(base);
  const outDir = join(base, 'out');
  const msmHome = join(base, 'msm-home');

  // 7. The sample's add-on, exported in a first launch. --------------------------------------
  const sampleDir = join(base, SAMPLE_NS);
  cpSync(SAMPLE, sampleDir, {
    recursive: true,
    filter: (source) => !source.startsWith(join(SAMPLE, 'addon')),
  });
  const first = await launchApp({ reuse: { projectDir: sampleDir, outDir, msmHome } });
  launches.push(first);
  await first.window.waitForLoadState('domcontentloaded');
  await toolbarMenu(first.window, 'toolbar-open-project');
  await expect(first.window.getByTestId(`element-row-${SAMPLE_NS}:ruby_table`)).toBeVisible({
    timeout: 30_000,
  });
  await fileMenu(first, 'Export', 'Export for Bedrock…');
  const exportDialog = first.window.getByTestId('bedrock-dialog');
  await expect(exportDialog.getByTestId('bedrock-card-state')).toHaveAttribute(
    'data-state',
    'ready',
    { timeout: 60_000 },
  );
  await exportDialog.getByTestId('bedrock-export').click();
  await expect(exportDialog.getByTestId('bedrock-done')).toBeVisible({ timeout: 60_000 });
  const mcaddons = readdirSync(outDir).filter((name) => name.endsWith('.mcaddon'));
  expect(mcaddons).toHaveLength(1);
  const mcaddon = join(outDir, mcaddons[0] ?? '');
  await first.close();
  launches.splice(0);

  // 8. A mod for Bedrock; the Add dialog's marks. --------------------------------------------
  const projectDir = join(base, 'ruby_bedrock');
  const ns = 'ruby_bedrock';
  const launched = await launchWithBedrock(appData, {
    reuse: { projectDir, outDir, msmHome },
    pickFiles: [mcaddon],
    args: WEBGL_ARGS,
  });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });
  await newModFor(window, 'bedrock', 'bedrock-blocks');
  expect(savedSettings(projectDir).settings['msm.edition']).toBe('bedrock');
  const blockId = `${ns}:slate_bricks`;
  await expect(window.getByTestId(`element-row-${blockId}`)).toBeVisible({ timeout: 30_000 });

  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  await add.getByTestId('new-element-filter').fill('simple block');
  await expect(add.getByTestId('template-mark-msm_block_simple')).toHaveText(
    /^(Goes to Bedrock|Goes with changes)$/,
    { timeout: 30_000 },
  );
  await add.getByTestId('new-element-filter').fill('advancement');
  const javaOnlyGroup = add.getByTestId('template-group-java-only');
  await expect(javaOnlyGroup).toBeVisible({ timeout: 30_000 });
  await expect(javaOnlyGroup.getByTestId('template-advancement')).toBeVisible();
  await expect(add.getByTestId('template-mark-advancement')).toHaveText(/^Java only: \S/);
  await add.screenshot({ path: join(outputDir, 'bedrock-project-path-add.png') });
  await add.getByTestId('template-advancement').check();
  await add.getByTestId('new-element-name').fill('Ruby found');
  await add.getByTestId('new-element-id-field').fill('ruby_found');
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();

  // 9. A block: a field's note, the Studio's head, the Name section's note. ------------------
  await window.getByTestId(`element-row-${blockId}`).click();
  const block = window.getByTestId('block-studio');
  await expect(block).toBeVisible({ timeout: 30_000 });
  await block.getByTestId('block-item-stack').fill('16');
  const head = window.getByTestId('bedrock-head-notes');
  await expect(head).toContainText('Its item stacks to 64 on Bedrock.', { timeout: 30_000 });
  await openEverySetting(window);
  const stackField = window.locator('[data-pointer="/item/max_stack_size"]').first();
  await expect(stackField).toContainText('Bedrock leaves this out: Its item stacks to 64', {
    timeout: 30_000,
  });
  // Said at its field now, so no longer at the head.
  await expect(
    window.getByTestId('bedrock-head-note').filter({ hasText: 'Its item stacks to 64' }),
  ).toHaveCount(0);
  await window.screenshot({ path: join(outputDir, 'bedrock-project-path-field.png') });

  const dashed = `${ns}:slate-bricks`;
  await runCommand(window, 'rename', 'renameElement');
  const rename = window.getByTestId('rename-dialog');
  await expect(rename).toBeVisible();
  await rename.getByTestId('rename-input').fill(dashed);
  await rename.getByTestId('rename-dialog-submit').click();
  await expect(rename).toBeHidden();
  await expect(window.getByTestId(`element-row-${dashed}`)).toBeVisible();
  const nameNotes = window.getByTestId('bedrock-name-notes');
  await expect(nameNotes).toBeVisible({ timeout: 30_000 });
  await expect(nameNotes.getByTestId('bedrock-name-fix')).toBeVisible();
  await window.screenshot({ path: join(outputDir, 'bedrock-project-path-notes.png') });

  // 10. The count, the badge, Things to fix. -------------------------------------------------
  const count = window.getByTestId('status-bedrock');
  await expect(count).toHaveText(COUNT, { timeout: 30_000 });
  const badge = window.getByTestId(`element-java-only-${ns}:ruby_found`);
  await expect(badge).toBeVisible();
  await expect(badge).toHaveAttribute('title', /^Java only: \S/);
  await window.getByTestId('toolbar-home').click();
  const fix = window.getByTestId('things-to-fix');
  const rows = fix.getByTestId(/^things-to-fix-\d+$/);
  const nameRow = rows.filter({ hasText: 'does not keep to Bedrock' }).first();
  await expect(nameRow).toBeVisible({ timeout: 30_000 });
  const stackRow = rows.filter({ hasText: 'Bedrock leaves out its stack size' }).first();
  await expect(stackRow).toBeVisible();
  await fix.screenshot({ path: join(outputDir, 'bedrock-project-path-fix.png') });
  await nameRow.getByTestId(/^things-to-fix-\d+-fix$/).click();
  await expect(window.getByTestId(`element-row-${blockId}`)).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId(`element-row-${dashed}`)).toHaveCount(0);
  await expect(rows.filter({ hasText: 'does not keep to Bedrock' })).toHaveCount(0, {
    timeout: 30_000,
  });
  await window.getByTestId('toolbar-home').click();
  await rows
    .filter({ hasText: 'Bedrock leaves out its stack size' })
    .first()
    .getByTestId(/^things-to-fix-\d+-show$/)
    .click();
  await expect(block).toBeVisible({ timeout: 30_000 });

  // 11. On Bedrock first, Bedrock only, a Bedrock file of your own. --------------------------
  const tabs = window.getByTestId('preview-tabs').getByRole('tab');
  await expect(tabs.first()).toHaveAttribute('data-testid', 'preview-tab-bedrock', {
    timeout: 30_000,
  });
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  const only = window.getByTestId('bedrock-only');
  await expect(only).toBeVisible({ timeout: 30_000 });
  await only.getByTestId('bedrock-component-name').fill('map_color');
  await only.getByTestId('bedrock-component-add').click();
  await expect(only.getByTestId('bedrock-component')).toHaveCount(1);
  await expect(window.getByTestId(`element-row-${ns}:slate_bricks_bedrock`)).toBeVisible({
    timeout: 30_000,
  });
  const merged = window.getByTestId('on-bedrock-merged');
  await expect(merged).toContainText('minecraft:map_color', { timeout: 30_000 });
  await window.screenshot({ path: join(outputDir, 'bedrock-project-path-only.png') });

  await addThing(window, 'bedrock file', 'msm_bedrock_file', 'Ruby trades', 'ruby_trades');
  await window.getByTestId(`element-row-${ns}:ruby_trades`).click();
  const fileStudio = window.getByTestId('bedrock-file-studio');
  await expect(fileStudio).toBeVisible({ timeout: 30_000 });
  await expect(fileStudio.getByTestId('bedrock-file-text')).toBeVisible();
  await expect(window.getByTestId('on-bedrock')).toContainText('tiers', { timeout: 30_000 });
  // 11b. A recipe's Bedrock only setting (B1446): made at the stonecutter too, seen On Bedrock.
  const recipeId = `${ns}:slate_bricks_from_stone`;
  await window.getByTestId(`element-row-${recipeId}`).click();
  await expect(window.getByTestId('recipe-studio')).toBeVisible({ timeout: 30_000 });
  const recipeOnly = window.getByTestId('bedrock-only');
  await expect(recipeOnly).toBeVisible({ timeout: 30_000 });
  const recipeMore = recipeOnly.getByTestId('more-options-bedrock-only');
  if ((await recipeMore.getAttribute('aria-expanded')) !== 'true') await recipeMore.click();
  const stonecutter = recipeOnly.locator(
    '[data-testid="bedrock-recipe-station"][data-station="stonecutter"]',
  );
  await expect(stonecutter).toBeVisible({ timeout: 30_000 });
  await expect(stonecutter).not.toBeChecked();
  await stonecutter.check();
  await expect(window.getByTestId(`element-row-${recipeId}_bedrock`)).toBeVisible({
    timeout: 30_000,
  });
  await window.getByTestId('preview-tab-bedrock').click();
  await expect(window.getByTestId('on-bedrock-merged')).toContainText('stonecutter', {
    timeout: 30_000,
  });
  await window.screenshot({ path: join(outputDir, 'bedrock-project-path-recipe-only.png') });

  await saveMod(window);
  expect(savedThings(projectDir, ns, 'bedrock_extras')).toEqual([
    'slate_bricks_bedrock.json',
    'slate_bricks_from_stone_bedrock.json',
  ]);
  expect(savedThings(projectDir, ns, 'bedrock_file')).toEqual(['ruby_trades.json']);

  // 12. Pack settings to Both; Play first, then Test in Bedrock. -----------------------------
  await window.getByTestId(`element-row-${ns}:pack`).click();
  const edition = window.getByTestId('pack-edition');
  await expect(edition).toBeVisible({ timeout: 30_000 });
  await edition.getByTestId('edition-choice-both').check();
  const confirm = edition.getByTestId('pack-edition-confirm');
  if (await confirm.isVisible()) await confirm.click();
  await expect(edition.getByTestId('edition-choice-both')).toBeChecked();
  await saveMod(window);
  expect(savedSettings(projectDir).settings['msm.edition']).toBe('both');
  await expect(window.getByTestId('play-controls')).toBeVisible({ timeout: 30_000 });
  const door = window.getByTestId('bedrock-door-test');
  await expect(door).toBeVisible();
  await door.click();
  const result = window.getByTestId('bedrock-test-dialog');
  await expect(result.getByTestId('bedrock-test-done')).toBeVisible({ timeout: 60_000 });
  expect(readFileSync(join(appData, 'opened-links.txt'), 'utf8')).toBe('minecraft://\n');
  for (const folder of ['development_behavior_packs', 'development_resource_packs']) {
    expect(
      readdirSync(join(comMojang, folder)).filter((name) => !name.startsWith('.')),
    ).toHaveLength(1);
  }
  await result.getByTestId('bedrock-test-close').click();
  await expect(result).toBeHidden();

  // 13. Bring in the sample's add-on: back as Bedrock files of your own. ---------------------
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill('bring in a pack or mod from a file');
  await palette.getByTestId('command-bringInFile').click();
  const bringIn = window.getByTestId('bring-in-dialog');
  const review = bringIn.getByTestId('bring-in-review');
  await expect(review).toBeVisible({ timeout: 60_000 });
  const own = review.getByTestId('bring-in-bedrock-group-own');
  await expect(own).toContainText('Bedrock files of your own', { timeout: 30_000 });
  await review.screenshot({ path: join(outputDir, 'bedrock-project-path-bring-in.png') });
  const moreOptions = review.getByTestId('more-options-bring-in-review');
  if ((await moreOptions.getAttribute('aria-expanded')) !== 'true') await moreOptions.click();
  await review.getByTestId('bring-in-add-to-mod').click();
  await expect(bringIn).toBeHidden({ timeout: 90_000 });
  await saveMod(window);
  const ownFiles = savedThings(projectDir, SAMPLE_NS, 'bedrock_file');
  expect(ownFiles.length).toBeGreaterThan(0);
  expect(ownFiles.some((path) => path.includes('ruby_table'))).toBe(true);
  await launched.close();
  launches.splice(0);

  // 14. A mod for Java shows none of it. -----------------------------------------------------
  const javaDir = join(base, 'ruby_java');
  const java = await launchWithBedrock(appData, {
    reuse: { projectDir: javaDir, outDir, msmHome },
    args: WEBGL_ARGS,
  });
  launches.push(java);
  const javaWindow = java.window;
  await javaWindow.waitForLoadState('domcontentloaded');
  await newModFor(javaWindow, 'java');
  expect(savedSettings(javaDir).settings['msm.edition'] ?? 'java').toBe('java');
  await openAddDialog(javaWindow);
  const javaAdd = javaWindow.getByTestId('new-element-dialog');
  await javaAdd.getByTestId('new-element-filter').fill('advancement');
  await expect(javaAdd.getByTestId('template-advancement')).toBeVisible();
  await expect(javaAdd.getByTestId('template-group-java-only')).toHaveCount(0);
  await expect(javaAdd.locator('[data-testid^="template-mark-"]')).toHaveCount(0);
  await javaAdd.getByTestId('new-element-filter').fill('simple block');
  await javaAdd.getByTestId('template-msm_block_simple').check();
  await javaAdd.getByTestId('new-element-name').fill('Ruby block');
  await javaAdd.getByTestId('new-element-id-field').fill('ruby-block');
  await javaAdd.getByTestId('new-element-dialog-submit').click();
  await expect(javaAdd).toBeHidden();
  await javaWindow.getByTestId('element-row-ruby_java:ruby-block').click();
  const javaBlock = javaWindow.getByTestId('block-studio');
  await expect(javaBlock).toBeVisible({ timeout: 30_000 });
  await javaBlock.getByTestId('block-item-stack').fill('16');
  await expect(javaWindow.getByTestId('play-controls')).toBeVisible();
  // On Bedrock stays the second tab, after Java's own.
  const javaTabs = javaWindow.getByTestId('preview-tabs').getByRole('tab');
  await expect(javaTabs.nth(1)).toHaveAttribute('data-testid', 'preview-tab-bedrock');
  await expect(javaTabs.first()).toHaveAttribute('aria-selected', 'true');
  await saveMod(javaWindow);
  for (const id of [
    'status-bedrock',
    'bedrock-door',
    'bedrock-door-test',
    'bedrock-only',
    'bedrock-head-notes',
    'bedrock-name-notes',
  ]) {
    await expect(javaWindow.getByTestId(id)).toHaveCount(0);
  }
  await expect(javaWindow.locator('[data-testid^="element-java-only-"]')).toHaveCount(0);
  await expect(javaWindow.getByText(/Bedrock leaves/)).toHaveCount(0);
  await javaWindow.screenshot({ path: join(outputDir, 'bedrock-project-path-java.png') });
});

test('a mod for Bedrock alone: a namespace Bedrock keeps refused, Play and Reload to Test in Bedrock, no move without Bedrock', async () => {
  test.setTimeout(300_000);
  expect(noBedrockIds.length).toBeGreaterThan(0);
  base = mkdtempSync(join(tmpdir(), 'msm-bedrock-alone-'));
  const { appData, comMojang } = madeUpBedrock(base);
  const outDir = join(base, 'out');
  const msmHome = join(base, 'msm-home');

  // 15. A folder named minecraft makes nothing. ----------------------------------------------
  const refusedDir = join(base, 'minecraft');
  const first = await launchWithBedrock(appData, {
    reuse: { projectDir: refusedDir, outDir, msmHome },
  });
  launches.push(first);
  await first.window.waitForLoadState('domcontentloaded');
  await first.window.getByTestId('home-search-field').click();
  const search = first.window.getByTestId('search-dialog');
  const field = search.getByTestId('search-field');
  const row = search.getByTestId('search-row-command:newBedrockProject').first();
  await expect(async () => {
    await field.fill('');
    await field.fill('new bedrock project');
    await expect(row).toHaveAttribute('aria-selected', 'true', { timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await first.window.keyboard.press('Enter');
  const dialog = first.window.getByTestId('new-project-dialog');
  await expect(dialog.getByTestId('edition-choice-bedrock')).toBeChecked();
  await dialog.getByTestId('starter-picker').getByTestId('starter-function_starter').check();
  await expect(dialog.getByTestId('edition-made-for')).toBeVisible({ timeout: 30_000 });
  await dialog.getByTestId('new-project-dialog-submit').click();
  await expect(dialog).toBeHidden();
  await expect(first.window.getByTestId('status-toast-text')).toContainText(
    "“minecraft” is Minecraft's own; pick another short name.",
    { timeout: 30_000 },
  );
  expect(existsSync(join(refusedDir, 'msm.project.json'))).toBe(false);
  await first.close();
  launches.splice(0);

  // 16. File > Play and the palette's Reload go to Test in Bedrock. --------------------------
  const projectDir = join(base, 'ruby_bedrock');
  const launched = await launchWithBedrock(appData, {
    reuse: { projectDir, outDir, msmHome },
  });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await newModFor(window, 'bedrock');
  await expect(window.getByTestId('bedrock-door-test')).toBeVisible({ timeout: 60_000 });
  await expect(window.getByTestId('play-controls')).toHaveCount(0);
  await fileMenu(launched, 'Play');
  const result = window.getByTestId('bedrock-test-dialog');
  await expect(result.getByTestId('bedrock-test-done')).toBeVisible({ timeout: 60_000 });
  expect(readFileSync(join(appData, 'opened-links.txt'), 'utf8')).toBe('minecraft://\n');
  for (const folder of ['development_behavior_packs', 'development_resource_packs']) {
    expect(
      readdirSync(join(comMojang, folder)).filter((name) => !name.startsWith('.')),
    ).toHaveLength(1);
  }
  await result.getByTestId('bedrock-test-close').click();
  await expect(result).toBeHidden();
  await runCommand(window, 'reload the mod in the running game', 'reloadGame');
  await expect(result.getByTestId('bedrock-test-reloaded')).toBeVisible({ timeout: 60_000 });
  await result.getByTestId('bedrock-test-close').click();
  await expect(result).toBeHidden();

  // 17. No move to a version that cannot make Bedrock add-ons. -------------------------------
  await fileMenu(launched, 'Move to another Minecraft version…');
  const move = window.getByTestId('upgrade-target-dialog');
  await expect(move).toBeVisible();
  await move.getByTestId(`upgrade-target-${noBedrockIds[0]}`).click();
  await expect(move.getByTestId('upgrade-target-no-bedrock')).toHaveText(
    'This version cannot make Bedrock add-ons, so a mod for Bedrock cannot move to it. Make it a Java mod first.',
    { timeout: 30_000 },
  );
  await expect(move.getByTestId('upgrade-target-dialog-submit')).toBeDisabled();
  await window.screenshot({ path: join(outputDir, 'bedrock-project-path-no-move.png') });
  await move.getByTestId('upgrade-target-dialog-cancel').click();
  await expect(move).toBeHidden();
  expect(savedSettings(projectDir).settings['msm.edition']).toBe('bedrock');
});
