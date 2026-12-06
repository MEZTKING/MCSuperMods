/**
 * The command blocks' path (ADR 0132; plan `docs/PLAN-game-studio.md`, B749 part 2, after B743).
 * A brand-new install (`MSM_E2E_NEW_INSTALL`) makes an empty mod by name.
 *
 * 1. The Game and map Studio's **Command blocks** tab: the sentence that recommends functions, no
 *    chains yet. **Make a chain** opens the tab's form; a name and three commands make the chain
 *    building (three command blocks in a row);
 *    the tab then lists the chain, its three blocks in running order, each with its command's
 *    sentence, "Always on" on all three (How it starts, B908); the building's
 *    Studio is beside the list with the drawing of the chain.
 * 2. A command built in plain words in the second block's command builder: Give items, to every
 *    player, a diamond, then a count of 3. The line, its sentence, Try it's mark and no problem
 *    from the checker follow each pick, and the tab's row says the new sentence.
 * 3. The third block runs only if the block behind it succeeded: the drawing marks its behind
 *    side (it reads the block before), and the tab's row says "Only if the block behind it
 *    succeeded".
 * 4. **Give me this block** on the tab's second block: the exact `/give` of a chain command block
 *    with its command, Copy, and "Only an operator in creative can place it."
 * 5. **Turn into a function**: a function with the chain's commands is made and listed under
 *    Functions; saved, its lines are the chain's commands in running order, the conditional
 *    block's run only if the line before worked (that line's result kept in a storage).
 *
 * Test ids from B743 (`command-blocks-*`, `command-block-<n>-*`, the builder's `<id>-*`).
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'playwright/test';
import { type LaunchedApp, launchApp, outputDir, saveMod } from './fixtures';

const MOD_NAME = 'Chain Mod';
const CHAIN_NAME = 'door_chain';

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
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

test('command blocks: a chain made, a command built in plain words, behind, Give me this block, Turn into a function', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-command-blocks-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  savedEnv.MSM_E2E_NEW_INSTALL = process.env.MSM_E2E_NEW_INSTALL;
  process.env.MSM_E2E_NEW_INSTALL = '1';

  launched = await launchApp({ reuse: folders });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await newMod.getByTestId('new-mod-name').fill(MOD_NAME);
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  const projectDir = join(folders.msmHome, 'Documents', 'MCSuperMods', MOD_NAME);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  const manifest = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    namespaces: string[];
  };
  const ns = manifest.namespaces[0] ?? '';
  expect(ns).not.toBe('');

  // 1. The Command blocks tab: Make a chain. -----------------------------------------------------
  await window.getByTestId('toolbar-home').click();
  const lead = home.getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await hub.getByTestId('game-hub-tab-command-blocks').click();
  const tab = hub.getByTestId('game-hub-tab-command-blocks-view');
  const panel = tab.getByTestId('command-blocks-panel');
  await expect(panel.getByTestId('command-blocks-functions-first')).toHaveText(
    'A function does everything a chain of command blocks does: try one first. Functions are easier to change and run the same way.',
  );
  await expect(panel.getByTestId('command-blocks-no-chains')).toBeVisible();

  // The hub sits inside the Studio host (B749 part 3), so Make a chain opens the tab's own form:
  // a name and the commands, the first one ready, two more added.
  await panel.getByTestId('command-blocks-make-chain').click();
  const form = panel.getByTestId('command-blocks-make-form');
  await expect(form).toBeVisible();
  await form.getByTestId('command-blocks-make-form-name').fill(CHAIN_NAME);
  await form.getByTestId('command-blocks-make-form-add').click();
  await form.getByTestId('command-blocks-make-form-add').click();
  await form.getByTestId('command-blocks-make-form-done').click();
  await expect(form).toBeHidden();

  const row = panel.getByTestId('command-blocks-row-0');
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(panel.getByTestId('command-blocks-row-1')).toHaveCount(0);
  await expect(row).toContainText('Starts on its own');
  const block = (n: number) => row.getByTestId(`command-blocks-row-0-block-${n}`);
  for (const n of [0, 1, 2]) await expect(block(n)).toBeVisible();
  await expect(row.getByTestId('command-blocks-row-0-block-3')).toHaveCount(0);
  // How it starts is Always on by default (B908), so the first block needs no redstone either.
  await expect(block(0)).toContainText('Always on');
  await expect(block(1)).toContainText('Always on');
  await expect(block(0).getByTestId('command-blocks-row-0-block-0-sentence')).toHaveText(
    'Says “The chain starts here” in the chat.',
  );
  for (const n of [0, 1, 2]) {
    await expect(block(n)).toHaveAttribute('data-conditional', 'false');
    await expect(block(n)).not.toContainText('behind');
  }

  const studio = tab.getByTestId('game-hub-studio');
  const section = studio.getByTestId('structure-command-blocks');
  await expect(section).toBeVisible({ timeout: 30_000 });
  const diagram = section.getByTestId('command-blocks-diagram');
  await expect(diagram.getByTestId('command-blocks-diagram-chain-0')).toHaveAttribute(
    'data-starts',
    'true',
  );
  await expect(diagram.locator('[data-testid^="command-blocks-arrow-0-"]')).toHaveCount(2);
  const blocks = section.locator('li[data-testid^="command-block-"]');
  await expect(blocks).toHaveCount(3);

  // 2. A command built in plain words. -----------------------------------------------------------
  const second = blocks.nth(1);
  const secondId = (await second.getAttribute('data-testid')) ?? '';
  const builder = second.getByTestId(`${secondId}-builder`);
  await expect(builder.getByTestId(`${secondId}-builder-command`)).toHaveValue('say');
  const pick = (name: string) => builder.getByTestId(`${secondId}-builder-${name}`);
  await pick('command').selectOption('give');
  // Each pick commits the line, its sentence and Try it's mark.
  await expect(pick('line')).toHaveText('give @p bread');
  await expect(pick('sentence')).toHaveText('Gives the nearest player 1 bread.');
  await pick('step-1').selectOption('@a');
  await expect(pick('line')).toHaveText('give @a bread');
  await pick('step-2').selectOption({ label: 'Diamond' });
  await expect(pick('line')).toHaveText('give @a diamond');
  await pick('next').selectOption('argument:count');
  const count = pick('step-3');
  await count.fill('3');
  await count.press('Enter');
  await expect(pick('line')).toHaveText('give @a diamond 3');
  await expect(pick('sentence')).toHaveText('Gives every player 3 diamonds.');
  await expect(pick('tryit')).toHaveAttribute('data-runs', 'true');
  await expect(pick('tryit')).toHaveText('Try it runs this in the app.');
  await expect(pick('problems')).toHaveCount(0);
  await expect(second.getByTestId(`${secondId}-problems`)).toHaveCount(0);
  // The tab's row follows the building.
  await expect(block(1).getByTestId('command-blocks-row-0-block-1-sentence')).toHaveText(
    'Gives every player 3 diamonds.',
  );

  // 3. The third block runs only if the block behind it succeeded. -------------------------------
  const third = blocks.nth(2);
  const thirdId = (await third.getAttribute('data-testid')) ?? '';
  await expect(diagram.getByTestId('command-blocks-behind-0-2')).toHaveCount(0);
  await third.getByTestId(`${thirdId}-conditional`).check();
  await expect(third.getByTestId(`${thirdId}-conditional`)).toBeChecked();
  await expect(diagram.getByTestId('command-blocks-behind-0-2')).toHaveAttribute(
    'data-reads',
    'the block before',
  );
  await expect(block(2)).toHaveAttribute('data-conditional', 'true');
  await expect(block(2)).toContainText('Only if the block behind it succeeded');
  await expect(block(1)).toHaveAttribute('data-conditional', 'false');
  await expect(block(1)).not.toContainText('behind');

  // 4. Give me this block. -----------------------------------------------------------------------
  const giveButton = block(1).getByTestId('command-blocks-row-0-block-1-give');
  await expect(giveButton).toHaveText('Give me this block');
  await expect(giveButton).toHaveAttribute('aria-expanded', 'false');
  await giveButton.click();
  await expect(giveButton).toHaveAttribute('aria-expanded', 'true');
  const give = row.getByTestId('command-blocks-give');
  await expect(give).toBeVisible();
  // K29's line: a chain command block carrying its command, always on, as the tab's block is.
  await expect(give.getByTestId('command-blocks-give-line')).toHaveText(
    '/give @p minecraft:chain_command_block[minecraft:block_entity_data={id:"minecraft:command_block",Command:"give @a diamond 3",auto:1b}]',
  );
  await expect(give.getByTestId('command-blocks-give-copy')).toBeVisible();
  await expect(give.getByTestId('command-blocks-give-note')).toHaveText(
    'Only an operator in creative can place it.',
  );
  await hub.screenshot({ path: join(outputDir, 'command-blocks-path-tab.png') });

  // 5. Turn into a function. ---------------------------------------------------------------------
  const functions = tab.getByTestId('game-hub-group-functions');
  await expect(functions.getByTestId('game-hub-group-functions-empty')).toBeVisible();
  await section.getByTestId('command-blocks-chain-0-function').click();
  await expect(functions.getByTestId('game-hub-item')).toHaveCount(1, { timeout: 30_000 });
  await saveMod(window);
  const functionDir = join(projectDir, 'content', ns, 'function');
  await expect.poll(() => existsSync(functionDir), { timeout: 30_000 }).toBe(true);
  const made = readdirSync(functionDir, { recursive: true }).filter((entry) =>
    String(entry).endsWith('.json'),
  );
  expect(made).toHaveLength(1);
  const fn = JSON.parse(readFileSync(join(functionDir, String(made[0])), 'utf8')) as {
    data: { lines: string[] };
  };
  // The chain's commands in running order; the conditional block still runs only if the line
  // before worked, by that line's result kept in the storage `<ns>:msm_chain` (B890, B903).
  expect(fn.data.lines).toEqual([
    'say The chain starts here',
    `execute store result storage ${ns}:msm_chain ok int 1 run give @a diamond 3`,
    `execute unless data storage ${ns}:msm_chain {ok:0} run say Then this runs`,
  ]);
});
