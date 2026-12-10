/**
 * Rules on a Paper server in the app (ADR 0144, B1107). A brand-new install
 * (`MSM_E2E_NEW_INSTALL`) opens Home with no mod.
 *
 * 1. Home's Game and map Studio makes Spleef in a new mod, and a rule book comes from the Rules
 *    template **Welcome message** (its chime at the player needs the plugin's script host). The
 *    Rule book Studio adds a chat message when a player respawns (made only of commands, so it
 *    plays from the data pack) and a rule that plays a block's animation, which needs MSM's
 *    Fabric mod.
 * 2. The Welcome book's **What this becomes** (under More options) says each rule's line
 *    "On a Paper server: …".
 * 3. Test and share's Paper row says the plugin works but names the rule left out; the card
 *    **What your server gets** lists **Your rules** with their counts and states.
 * 4. **Export…** still writes the jar: it holds the welcome book's script as `.js`, Rhino's
 *    licence, the respawn message in a data pack function, nothing of the rule left out, and no
 *    sidecar.
 * 5. A block of the mod's own with a rule on it: the card refuses the block by its sentence and
 *    names the rule on it as left out; there is no export button.
 *
 * The Paper runtime and Rhino come from `MSM_E2E_RUNTIME_DIR`: `engine-paper`'s own build when
 * there is one, otherwise stand-in jars named as Gradle names them (CI's e2e job builds no Java,
 * as in `paper-path.spec.ts`).
 */

import {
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
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  makeGameTypeInNewMod,
  moveModTo,
  openAddDialog,
  outputDir,
  saveMod,
  targetWith,
  toolbarMenu,
} from './fixtures';

/** The runtime's plugin class, in the real jar and in the stand-in. */
const RUNTIME_CLASS = 'dev/mcsupermods/paper/MsmPaperPlugin.class';
/** Rhino's licence, where `engine-paper` stages it (ADR 0144 A7). */
const RHINO_LICENCE = 'META-INF/licenses/rhino-LICENSE.txt';
/** The welcome message template's chat line, which its data pack function writes. */
const WELCOME_TEXT = 'Welcome to the world. Have fun!';
/** A new chat message step's words. */
const RESPAWN_TEXT = 'Hello!';
const BLOCK_NAME = 'rule_test_block';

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

/** Sets an environment variable for this test only. */
function setEnv(key: string, value: string): void {
  if (!(key in savedEnv)) savedEnv[key] = process.env[key];
  process.env[key] = value;
}

/** `engine-paper`'s Rhino version, as its build names the staged jar. */
function rhinoVersion(): string {
  const properties = readFileSync(join(appDir, '..', 'engine-paper', 'gradle.properties'), 'utf8');
  return /^rhino_version=(.+)$/m.exec(properties)?.[1]?.trim() ?? '';
}

/**
 * A folder holding the Paper runtime and Rhino for the target with Paper: `engine-paper`'s own
 * build when it has both, otherwise stand-ins named as Gradle names them.
 */
function makeRuntimeDir(into: string): string {
  const dir = join(into, 'runtime');
  mkdirSync(dir, { recursive: true });
  // The default does not have Paper yet (ADR 0149 D6): the new mod is moved to the one that has.
  const mcVersion = targetWith('paper').mcVersion;
  const key = mcVersion.split('-')[0] ?? '';
  const rhino = `rhino-${rhinoVersion()}.jar`;
  const libs = join(appDir, '..', 'engine-paper', 'build', 'libs');
  const built = existsSync(libs)
    ? readdirSync(libs)
        .filter((name) => name.startsWith('msm_paper-') && name.endsWith(`+mc${key}.jar`))
        .filter((name) => !/-(?:sources|dev)\.jar$/.test(name))
        .sort()
    : [];
  const newest = built.at(-1);
  if (newest !== undefined && existsSync(join(libs, rhino))) {
    copyFileSync(join(libs, newest), join(dir, newest));
    copyFileSync(join(libs, rhino), join(dir, rhino));
    return dir;
  }
  writeFileSync(
    join(dir, `msm_paper-0.0.0-e2e+mc${key}.jar`),
    zipSync({
      'paper-plugin.yml': strToU8('name: "stand-in"\n'),
      [RUNTIME_CLASS]: new Uint8Array([0xca, 0xfe, 0xba, 0xbe]),
    }),
  );
  writeFileSync(
    join(dir, rhino),
    zipSync({
      'org/mozilla/javascript/Context.class': new Uint8Array([0xca, 0xfe, 0xba, 0xbe]),
      [RHINO_LICENCE]: strToU8('Mozilla Public License Version 2.0 (stand-in)\n'),
    }),
  );
  return dir;
}

/** The mod's own namespace (the first that is not `minecraft`). */
function namespaceOf(projectDir: string): string {
  const manifest = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    namespaces: string[];
  };
  return manifest.namespaces.find((one) => one !== 'minecraft') ?? '';
}

/** The display name the template gave the element saved as `<path>.json`. */
function savedDisplayName(projectDir: string, path: string): string {
  const root = join(projectDir, 'content', namespaceOf(projectDir));
  const file = readdirSync(root, { recursive: true })
    .map(String)
    .find((entry) => entry.endsWith(`${path}.json`));
  if (file === undefined) return '';
  const data = (
    JSON.parse(readFileSync(join(root, file), 'utf8')) as { data: Record<string, unknown> }
  ).data;
  const name = data.display_name;
  if (typeof name === 'string') return name.trim();
  if (typeof name === 'object' && name !== null) {
    const text = (name as { text?: unknown }).text;
    if (typeof text === 'string') return text.trim();
  }
  return '';
}

/** The Paper jars saved in `outDir`. */
function paperJars(outDir: string): string[] {
  if (!existsSync(outDir)) return [];
  return readdirSync(outDir).filter((name) => name.endsWith('-paper.jar'));
}

/** Adds an element from template `templateId` through the Add dialog, named `name`. */
async function addFromTemplate(
  window: Page,
  filter: string,
  templateId: string,
  name: string,
): Promise<void> {
  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  await expect(add).toBeVisible();
  await add.getByTestId('new-element-filter').fill(filter);
  const template = add.getByTestId(`template-${templateId}`);
  await expect(template).toBeVisible();
  await template.check();
  await add.getByTestId('new-element-name').fill(name);
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();
}

/** Opens a chip's or menu button's popover and chooses an entry by its name or test id. */
async function pickFromMenu(
  window: Page,
  opener: Locator,
  choice: { name: string } | { testId: string },
): Promise<void> {
  await opener.click();
  const entry =
    'name' in choice
      ? window.getByRole('button', { name: choice.name, exact: true })
      : window.getByTestId(choice.testId);
  await expect(entry).toBeAttached();
  await entry.dispatchEvent('click');
}

/** Opens Test and share and returns its Paper row. */
async function paperRow(hub: Locator): Promise<Locator> {
  await hub.getByTestId('game-hub-tab-test-share').click();
  const share = hub.getByTestId('game-hub-tab-test-share-view');
  await expect(share).toBeVisible();
  return share.getByTestId('game-hub-share-export-paper-plugin');
}

/** Opens the card **What your server gets** from the row and waits for it to be worked out. */
async function openCard(window: Page, row: Locator): Promise<Locator> {
  await row.getByTestId('game-hub-share-export-paper-plugin-button').click();
  const dialog = window.getByTestId('paper-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('paper-card')).toHaveAttribute('data-state', 'ready', {
    timeout: 60_000,
  });
  return dialog;
}

test('Rules on Paper: the card names each rule, a rule left out does not stop the jar, a rule on a block of the mod’s own is refused', async () => {
  test.setTimeout(300_000);
  base = mkdtempSync(join(tmpdir(), 'msm-rules-paper-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  setEnv('MSM_E2E_RUNTIME_DIR', makeRuntimeDir(base));
  setEnv('MSM_E2E_NEW_INSTALL', '1');
  launched = await launchApp({ reuse: folders });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  await expect(window.getByTestId('home')).toBeVisible();

  // 1. Spleef in a new mod, two rule books from the Rules templates, a rule left out. --------
  const lead = window.getByTestId('home').getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  const catalogue = hub.getByTestId('game-hub-catalogue');
  await expect(catalogue).toBeVisible();
  const newMod = await makeGameTypeInNewMod(window, catalogue, 'spleef', false);
  const modName = await newMod.getByTestId('new-mod-name').inputValue();
  expect(modName).not.toBe('');
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden({ timeout: 30_000 });
  const projectDir = join(folders.msmHome, 'Documents', 'MCSuperMods', modName);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  await expect(hub.getByTestId('game-hub-game-name')).toHaveText(/^Your game: /, {
    timeout: 30_000,
  });
  const ns = namespaceOf(projectDir);
  expect(ns).not.toBe('');
  // New mods start on the default; Paper is on another version (ADR 0149 D5, D6).
  if (targetById(defaultTargetId)?.target.paper === undefined) {
    await moveModTo(window, targetWith('paper'));
  }

  await addFromTemplate(window, 'welcome message', 'msm_rules_welcome_message', 'welcome');
  await window.getByTestId(`element-row-${ns}:welcome`).click();
  const studio = window.getByTestId('rule-book-studio');
  await expect(studio).toBeVisible();
  const cards = studio.getByTestId('rule-card');
  await expect(cards).toHaveCount(1);

  // A rule made only of commands on a player respawning: it plays from the data pack.
  await studio.getByTestId('rule-add').click();
  await expect(cards).toHaveCount(2);
  const respawned = cards.nth(1);
  await pickFromMenu(window, respawned.getByTestId('rules-chip-trigger'), {
    testId: 'rules-trigger-player_respawned',
  });
  await pickFromMenu(window, respawned.getByTestId('rules-add-step-do'), {
    name: 'Show a chat message',
  });
  await expect(respawned.getByTestId('rule-sentence')).toHaveText(
    `When a player respawns, show the player the message "${RESPAWN_TEXT}".`,
  );

  // A rule that plays a block's animation: MSM's Fabric mod only, so it is left out.
  await studio.getByTestId('rule-add').click();
  await expect(cards).toHaveCount(3);
  const animated = cards.nth(2);
  await expect(animated.getByTestId('rule-sentence')).toHaveText('When a player joins, nothing.');
  await pickFromMenu(window, animated.getByTestId('rules-add-step-do'), {
    name: "Play the block's animation",
  });
  await animated.getByTestId('rules-chip-animation').click();
  const animation = window.getByTestId('rules-text');
  await expect(animation).toBeVisible();
  await animation.fill('open');
  await window.keyboard.press('Escape');
  await expect(animated.getByTestId('rule-sentence')).toContainText('animation "open"');
  await saveMod(window);

  // 2. What this becomes: each rule's line on a Paper server. ---------------------------------
  const drawer = studio.getByTestId('rules-what-this-becomes');
  await expect(drawer).toBeAttached();
  await drawer.locator('summary').click();
  await expect(drawer.getByTestId('rules-on-paper')).toHaveText([
    'On a Paper server: runs by the plugin, as a script.',
    'On a Paper server: plays as a data pack function, even without the plugin.',
    'On a Paper server: left out. Playing a block’s animation needs MSM’s Fabric mod.',
  ]);
  await expect(drawer.getByTestId('rules-in-data-pack').nth(1)).toHaveText(
    'In a data pack or a Map: plays as a data pack function, with no mod and no plugin.',
  );
  await studio.screenshot({ path: join(outputDir, 'rules-paper-path-what-this-becomes.png') });

  // 3. Test and share's pill and the card's Your rules. ---------------------------------------
  await toolbarMenu(window, 'toolbar-game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  const row = await paperRow(hub);
  const state = row.getByTestId('game-hub-share-export-paper-plugin-state');
  await expect(state).toContainText('Works on Paper servers, but one rule is left out:', {
    timeout: 60_000,
  });
  await expect(state).toContainText('animation "open"');
  const dialog = await openCard(window, row);
  const rules = dialog.getByTestId('paper-card-rules');
  await expect(rules.getByRole('heading', { name: 'Your rules' })).toBeVisible();
  await expect(rules.getByTestId('paper-card-rules-count')).toHaveText(
    '2 rules run on your server: 1 from the data pack and 1 by the plugin. 1 rule is left out, named below.',
  );
  const list = rules.getByTestId('paper-card-rule-list').locator('li');
  await expect(list).toHaveCount(3);
  await expect(list.nth(0)).toContainText('When a player joins, show the player the title');
  await expect(list.nth(0)).toContainText('Runs on your server.');
  await expect(list.nth(1)).toContainText('When a player respawns');
  await expect(list.nth(1)).toContainText('Plays from the data pack, even without the plugin.');
  await expect(list.nth(2)).toHaveAttribute('data-runs', 'false');
  await expect(list.nth(2)).toContainText('animation "open"');
  await expect(list.nth(2)).toContainText(
    'Left out on your server: Playing a block’s animation needs MSM’s Fabric mod.',
  );
  await expect(dialog.getByTestId('paper-card-refusals')).toHaveCount(0);
  await dialog.screenshot({ path: join(outputDir, 'rules-paper-path-card.png') });

  // 4. Export… still writes the jar, with the script, Rhino and no sidecar. -------------------
  await dialog.getByTestId('paper-dialog-export').click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => paperJars(folders.outDir), { timeout: 60_000 }).toHaveLength(1);
  const jarName = paperJars(folders.outDir)[0] ?? '';
  const jar = unzipSync(new Uint8Array(readFileSync(join(folders.outDir, jarName))));
  const paths = Object.keys(jar);
  const read = (path: string): string => strFromU8(jar[path] ?? new Uint8Array());
  expect(paths).toContain(RUNTIME_CLASS);
  // The welcome rule's script, run by the plugin, as JavaScript.
  const script = `msm/${ns}/script/rules/welcome.js`;
  expect(paths).toContain(script);
  expect(read(script)).toContain(WELCOME_TEXT);
  expect(paths.filter((path) => path.endsWith('.ts'))).toEqual([]);
  // Rhino goes in with a script, with its licence.
  expect(paths).toContain(RHINO_LICENCE);
  // The respawn rule plays from a function of the data pack.
  const functions = paths.filter(
    (path) => path.startsWith('msm_pack/data/') && path.endsWith('.mcfunction'),
  );
  expect(functions.some((path) => read(path).includes(RESPAWN_TEXT))).toBe(true);
  // The left-out rule is in neither the script nor a function.
  for (const path of [script, ...functions]) expect(read(path)).not.toContain('"open"');
  // No sidecar: the books' routes stay in the app.
  expect(paths.filter((path) => path.includes('/paper/rules/'))).toEqual([]);

  // 5. A block of the mod's own with a rule on it is refused by its sentence. -----------------
  await addFromTemplate(window, 'simple block', 'msm_block_simple', BLOCK_NAME);
  await window.getByTestId(`element-row-${ns}:${BLOCK_NAME}`).click();
  const section = window.getByTestId('rules-section');
  await expect(section).toBeVisible();
  await section.getByTestId('rules-section-add').click();
  await expect(section.getByTestId('rule-card')).toHaveCount(1);
  await saveMod(window);
  const blockName = savedDisplayName(projectDir, BLOCK_NAME);
  expect(blockName).not.toBe('');

  await toolbarMenu(window, 'toolbar-game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  const refusedRow = await paperRow(hub);
  const refusedState = refusedRow.getByTestId('game-hub-share-export-paper-plugin-state');
  await expect(refusedState).toContainText(blockName, { timeout: 60_000 });
  const refused = await openCard(window, refusedRow);
  await expect(refused.getByTestId('paper-card-refusal-list')).toContainText(
    `${blockName} needs MSM’s Fabric mod, so it cannot go into a Paper plugin.`,
  );
  await expect(
    refused
      .getByTestId('paper-card-rule-list')
      .locator('li[data-runs="false"]')
      .filter({ hasText: 'A rule about your own blocks needs MSM’s Fabric mod.' }),
  ).toHaveCount(1);
  await expect(refused.getByTestId('paper-dialog-export')).toHaveCount(0);
  await refused.screenshot({ path: join(outputDir, 'rules-paper-path-refused.png') });
  await refused.getByTestId('paper-dialog-close').click();
  await expect(refused).toBeHidden();
  expect(paperJars(folders.outDir)).toEqual([jarName]);
});
