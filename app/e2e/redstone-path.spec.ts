/**
 * The redstone path (ADR 0138; plan `docs/PLAN-game-studio.md` section 6d, B910, after B904,
 * B906 and B908). Try it runs under SwiftShader WebGL.
 *
 * 1. Try it (B904): a lamp, a piece of dust and a lever taken from the picker's **Redstone** group
 *    and placed on the floor in a line, by key. The lever used: the dust's number 15 is written
 *    over it, the lamp is lit at once and the **Redstone** box words the part pointed at. With the
 *    clock paused, the lever turned off leaves the lamp lit; **Step one tick** moves the clock on
 *    by one game tick at a time, and the lamp goes out after its off delay (4 game ticks), not
 *    before. **Signal strength** off hides the numbers.
 * 2. The Structure Studio's **Run its redstone** (B906) on a copy of the showroom's Wire strength
 *    (two levers, 15 and 16 dust, a lamp at each end): the run starts with the lamps out; the
 *    first lever used carries 15 to 1 along its dust and lights its lamp; the second lever's line
 *    is one dust too long and its lamp stays out; **Step one tick** moves the paused run on by one
 *    tick; the section **Redstone in this building** lists the parts and what powers what.
 * 3. The Game and map Studio's **Command blocks** tab (B908): **Make a chain** started by **A
 *    pressure plate**; the row says "Starts from a pressure plate"; **Try how it starts** runs the
 *    chain's building: held with **Step one tick**, waiting for a signal; the plate stood on and
 *    two ticks on, the chain's blocks are lit and the status says a signal reached the first
 *    command block once.
 *
 * Every wait is on the views' state (data attributes, test ids, the ticks), never on a clock.
 * Test ids from B904 (`tryit-picker-redstone`, `tryit-redstone*`, `tryit-signal-*`,
 * `tryit-clock-step`), B906 (`structure-run-*`, `structure-redstone-*`) and B908
 * (`command-blocks-make-form-start-*`, `command-blocks-row-<c>-start`, `-try-start`, `-run-*`).
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, outputDir, saveMod, toolbarMenu } from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
const NAMESPACE = 'msm_examples';
/** The showroom's Wire strength, as the library's mirror holds it. */
const WIRE_STRENGTH = join(appDir, '..', 'examples', 'redstone', 'wire_strength');
const WIRE_ID = `${NAMESPACE}:redstone/wire_strength`;
/** The mod of the Command blocks test, made by name on a brand-new install. */
const CHAIN_MOD = 'Plate Chain Mod';
/** The lamp's off delay in game ticks (`TargetFacts.redstone.timing.lampOff`, both targets). */
const LAMP_OFF_TICKS = 4;

let base: string | undefined;
const launches: LaunchedApp[] = [];
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** Opens a copy of the showroom's Wire strength as the mod. */
async function openWireStrength(webgl: boolean): Promise<LaunchedApp> {
  base = mkdtempSync(join(tmpdir(), 'msm-redstone-'));
  const folders = {
    projectDir: join(base, 'wire_strength'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  cpSync(WIRE_STRENGTH, folders.projectDir, { recursive: true });
  const launched = await launchApp({ reuse: folders, ...(webgl ? { args: WEBGL_ARGS } : {}) });
  launches.push(launched);
  await launched.window.waitForLoadState('domcontentloaded');
  await toolbarMenu(launched.window, 'toolbar-open-project');
  await expect(launched.window.getByTestId(`element-row-${WIRE_ID}`)).toBeVisible();
  return launched;
}

async function press(canvas: Locator, ...codes: string[]): Promise<void> {
  for (const code of codes) await canvas.press(code);
}

/** Puts a part of the picker's Redstone group in the selected hotbar slot. */
async function holdRedstone(window: Page, canvas: Locator, id: string): Promise<void> {
  await window.getByTestId('tryit-picker-open').click();
  const group = window.getByTestId('tryit-picker-redstone');
  await expect(group).toBeVisible();
  await group.getByTestId(`tryit-picker-item-minecraft:${id}`).click();
  await expect(window.getByTestId('tryit-picker')).toBeHidden();
  await canvas.focus();
}

/**
 * Turns the look by 15-degree steps (the arrow keys): `yaw` steps to the right from the look Try
 * it starts with and `pitch` steps down from straight ahead, whatever the look was before.
 * Twelve turns up reach the top (the pitch stops at 90 degrees up), then 6 + `pitch` turns down.
 */
function aimer(canvas: Locator): (yaw: number, pitch: number) => Promise<void> {
  let yawNow = 0;
  return async (yaw, pitch) => {
    const turn = yaw - yawNow;
    await press(
      canvas,
      ...Array.from({ length: Math.abs(turn) }, () => (turn > 0 ? 'ArrowRight' : 'ArrowLeft')),
    );
    yawNow = yaw;
    await press(canvas, ...Array.from({ length: 12 }, () => 'ArrowUp'));
    await press(canvas, ...Array.from({ length: 6 + pitch }, () => 'ArrowDown'));
  };
}

/*
 * Where the parts go: the player stands at the middle of a floor cell, eyes 1.62 above it, and the
 * parts stand in a line going away from the player, one cell to the right and one to three cells
 * ahead: the lever nearest (90 degrees to the right, 60 degrees down), the dust next to it (45 and
 * 45) and the lamp beyond (30 and 30), so the lever joins the dust and the line points into the
 * lamp. Dust and a lever have their thin shapes in Try it, as in the game (a dot or line one pixel
 * high, a lever's small base), so each aim lands on the middle of its part, and no ray to one part
 * meets another part's box: the parts can be pointed at in any order.
 */
const LAMP = [2, 2] as const;
const LEVER = [6, 4] as const;
const DUST = [3, 3] as const;

test('Try it: a lever, dust and a lamp from the Redstone group, the numbers, Step one tick', async () => {
  const { window } = await openWireStrength(true);
  await window.keyboard.press('F6');
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible();
  const state = window.getByTestId('tryit-state');
  await expect(state).toHaveAttribute('data-blocks', '0');
  await window.getByTestId('tryit-card-close').click();
  const canvas = window.getByTestId('tryit-canvas');
  await canvas.focus();
  const aim = aimer(canvas);
  // Nothing of redstone yet: no Redstone box.
  await expect(window.getByTestId('tryit-redstone')).toHaveCount(0);

  // The lamp, the lever, then the dust between them, each on the floor.
  await aim(...LAMP);
  await expect(state).toHaveAttribute('data-pointed', 'the floor');
  await holdRedstone(window, canvas, 'redstone_lamp');
  // Holding a part shows the box before any stands in the area.
  await expect(window.getByTestId('tryit-redstone')).toHaveAttribute('data-parts', '0');
  await press(canvas, 'KeyC');
  await expect(state).toHaveAttribute('data-blocks', '1');
  await expect(state).toHaveAttribute('data-pointed', 'minecraft:redstone_lamp[lit=false]');

  await aim(...LEVER);
  await expect(state).toHaveAttribute('data-pointed', 'the floor');
  await holdRedstone(window, canvas, 'lever');
  await press(canvas, 'KeyC');
  await expect(state).toHaveAttribute('data-blocks', '2');
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:lever\[.*face=floor/);
  await expect(state).toHaveAttribute('data-pointed', /powered=false/);
  await expect(window.getByTestId('tryit-redstone-pointed')).toHaveText('Pointing at: Lever, off.');

  await aim(...DUST);
  await expect(state).toHaveAttribute('data-pointed', 'the floor');
  await holdRedstone(window, canvas, 'redstone_wire');
  await press(canvas, 'KeyC');
  await expect(state).toHaveAttribute('data-blocks', '3');
  await expect(window.getByTestId('tryit-redstone')).toHaveAttribute('data-parts', '3');
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:redstone_wire\[.*power=0/);

  // The lever used: 15 over the dust, the lamp lit at once.
  await aim(...LEVER);
  await press(canvas, 'KeyC');
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:lever\[.*powered=true/);
  await expect(window.getByTestId('tryit-redstone-pointed')).toHaveText('Pointing at: Lever, on.');
  const numbers = view.locator('[data-testid="tryit-signal-label"][data-kind="strength"]');
  await expect(window.getByTestId('tryit-signal-strength')).toBeChecked();
  await expect(window.getByTestId('tryit-signal-legend')).toBeVisible();
  // The numbers are written over the dust in sight.
  await aim(...DUST);
  await expect(numbers.filter({ visible: true })).toHaveText(['15']);
  await expect(numbers.filter({ visible: true }).first()).toHaveAttribute('data-strength', '15');
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:redstone_wire\[.*power=15/);
  await expect(window.getByTestId('tryit-redstone-pointed')).toHaveText(
    'Pointing at: Redstone Dust, signal 15.',
  );
  await aim(...LAMP);
  await expect(state).toHaveAttribute('data-pointed', 'minecraft:redstone_lamp[lit=true]');
  await expect(window.getByTestId('tryit-redstone-pointed')).toContainText('lit');
  // The lamp gets a signal: a red mark on it.
  await expect(
    view
      .locator('[data-testid="tryit-signal-label"][data-kind="powered"]')
      .filter({ visible: true }),
  ).not.toHaveCount(0);

  // Paused, the lever turned off: the lamp stays lit until its off delay has passed, one tick
  // at a time.
  const step = window.getByTestId('tryit-clock-step');
  await expect(step).toHaveText('Step one tick');
  await expect(step).toBeDisabled();
  await window.getByTestId('tryit-clock-pause').click();
  await expect(state).toHaveAttribute('data-paused', 'true');
  await expect(step).toBeEnabled();
  await canvas.focus();
  await aim(...LEVER);
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:lever\[/);
  await press(canvas, 'KeyC');
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:lever\[.*powered=false/);
  // The dust loses its signal at once, the clock still paused.
  await aim(...DUST);
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:redstone_wire\[.*power=0/);
  await expect(numbers.filter({ visible: true })).toHaveCount(0);
  await aim(...LAMP);
  await expect(state).toHaveAttribute('data-pointed', 'minecraft:redstone_lamp[lit=true]');
  const tick = Number(await state.getAttribute('data-tick'));
  for (let n = 1; n < LAMP_OFF_TICKS; n += 1) {
    await step.click();
    await expect(state).toHaveAttribute('data-tick', String(tick + n));
    await expect(state).toHaveAttribute('data-pointed', 'minecraft:redstone_lamp[lit=true]');
  }
  await step.click();
  await expect(state).toHaveAttribute('data-tick', String(tick + LAMP_OFF_TICKS));
  await expect(state).toHaveAttribute('data-pointed', 'minecraft:redstone_lamp[lit=false]');
  await expect(state).toHaveAttribute('data-paused', 'true');

  // On again, then Signal strength off hides the numbers; on shows them again.
  await window.getByTestId('tryit-clock-pause').click();
  await expect(state).toHaveAttribute('data-paused', 'false');
  await canvas.focus();
  await aim(...LEVER);
  await press(canvas, 'KeyC');
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:lever\[.*powered=true/);
  await aim(...DUST);
  await expect(numbers.filter({ visible: true })).toHaveText(['15']);
  await window.getByTestId('tryit-signal-strength').uncheck();
  await expect(window.getByTestId('tryit-signal-legend')).toHaveCount(0);
  await expect(numbers.filter({ visible: true })).toHaveCount(0);
  await window.getByTestId('tryit-signal-strength').check();
  await expect(numbers.filter({ visible: true })).toHaveText(['15']);
  mkdirSync(outputDir, { recursive: true });
  await view.screenshot({ path: join(outputDir, 'redstone-path-tryit.png') });
});

/** The structure run's readout (`structure-run-state`): its tick, parts and dust strengths. */
interface RunReadout {
  tick: number;
  parts: Record<string, string>;
  strengths: Record<string, number>;
}

async function runReadout(preview: Locator): Promise<RunReadout> {
  const text = await preview.getByTestId('structure-run-state').textContent();
  return JSON.parse(text ?? '{}') as RunReadout;
}

test('the Structure Studio: Run its redstone on a building with two levers, dust and lamps', async () => {
  const { window } = await openWireStrength(true);
  // A click that lands while the sidebar settles after the project opens can be lost: click
  // until the row is the selected one.
  const row = window.getByTestId(`element-row-${WIRE_ID}`);
  await expect(async () => {
    await row.click();
    await expect(row).toHaveAttribute('aria-current', 'true', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  const preview = window.getByTestId('editor-preview');
  const button = preview.getByTestId('structure-run-redstone');
  // Off by default (F8).
  await expect(button).toHaveText('Run its redstone', { timeout: 30_000 });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(preview.getByTestId('structure-run')).toHaveCount(0);

  // The Studio's section says what is in the building and what powers what.
  const section = window.getByTestId('structure-redstone');
  await expect(section).toBeVisible({ timeout: 30_000 });
  await expect(section.getByTestId('structure-redstone-dust')).toHaveText(
    'Redstone dust: 31 pieces. It carries a signal, one weaker with each block.',
  );
  const links = section.getByTestId('structure-redstone-links').getByRole('listitem');
  await expect(links).toHaveText(
    [
      /^The lever at 0, 1, 0 reaches .*the redstone lamp at 16, 1, 0\.$/,
      'The lever at 0, 1, 2 reaches nothing that acts on a signal yet.',
    ],
    { timeout: 30_000 },
  );

  await button.click();
  await expect(button).toHaveText('Stop its redstone');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  const run = preview.getByTestId('structure-run');
  await expect(run).toBeVisible();
  await expect(preview.getByTestId('structure-run-view')).toBeVisible();
  // It plays by itself, 20 ticks a second.
  await expect
    .poll(async () => (await runReadout(preview)).tick, { timeout: 15_000 })
    .toBeGreaterThan(5);
  let readout = await runReadout(preview);
  expect(readout.parts['16,1,0']).toBe('minecraft:redstone_lamp[lit=false]');
  expect(readout.parts['17,1,2']).toBe('minecraft:redstone_lamp[lit=false]');
  expect(readout.strengths).toEqual({});

  // The first lever: 15 to 1 along its 15 dust, its lamp lit.
  const first = run.getByTestId('structure-run-use-0-1-0');
  await expect(first).toHaveText('Switch the lever at 0, 1, 0 (off)');
  await first.click();
  await expect(first).toHaveText('Switch the lever at 0, 1, 0 (on)');
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(async () => (await runReadout(preview)).parts['16,1,0'], { timeout: 15_000 })
    .toBe('minecraft:redstone_lamp[lit=true]');
  readout = await runReadout(preview);
  for (let x = 1; x <= 15; x += 1) expect(readout.strengths[`${x},1,0`]).toBe(16 - x);

  // The second lever: its line is one dust too long, so its lamp stays out.
  await run.getByTestId('structure-run-use-0-1-2').click();
  await expect
    .poll(async () => (await runReadout(preview)).strengths['16,1,2'] ?? 0, { timeout: 15_000 })
    .toBe(0);
  await expect.poll(async () => (await runReadout(preview)).strengths['1,1,2']).toBe(15);
  await expect.poll(async () => (await runReadout(preview)).strengths['15,1,2']).toBe(1);
  readout = await runReadout(preview);
  expect(readout.parts['17,1,2']).toBe('minecraft:redstone_lamp[lit=false]');
  expect(readout.parts['16,1,0']).toBe('minecraft:redstone_lamp[lit=true]');
  await expect(run.getByTestId('structure-run-lines')).toContainText('lever');

  // Step one tick pauses the run and moves it on by one tick at a time.
  const step = run.getByTestId('structure-run-step');
  await expect(step).toHaveText('Step one tick');
  await step.click();
  await expect(run.getByTestId('structure-run-play')).toHaveText('Play');
  const paused = (await runReadout(preview)).tick;
  await expect(run.getByTestId('structure-run-tick')).toHaveText(`Tick ${paused}`);
  await step.click();
  await expect(run.getByTestId('structure-run-tick')).toHaveText(`Tick ${paused + 1}`);
  await step.click();
  await expect(run.getByTestId('structure-run-tick')).toHaveText(`Tick ${paused + 2}`);
  expect((await runReadout(preview)).tick).toBe(paused + 2);

  // Start again: the run is placed afresh, both levers off and the lamps out.
  await run.getByTestId('structure-run-restart').click();
  await expect(run.getByTestId('structure-run-use-0-1-0')).toHaveText(
    'Switch the lever at 0, 1, 0 (off)',
  );
  readout = await runReadout(preview);
  expect(readout.parts['16,1,0']).toBe('minecraft:redstone_lamp[lit=false]');
  expect(readout.strengths).toEqual({});
  await button.click();
  await expect(button).toHaveText('Run its redstone');
  await expect(preview.getByTestId('structure-run')).toHaveCount(0);
});

test('the Command blocks tab: a chain started by a pressure plate, tried on the signal engine', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-redstone-chain-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  savedEnv.MSM_E2E_NEW_INSTALL = process.env.MSM_E2E_NEW_INSTALL;
  process.env.MSM_E2E_NEW_INSTALL = '1';
  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await newMod.getByTestId('new-mod-name').fill(CHAIN_MOD);
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  const projectDir = join(folders.msmHome, 'Documents', 'MCSuperMods', CHAIN_MOD);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);

  await window.getByTestId('toolbar-home').click();
  const lead = home.getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await hub.getByTestId('game-hub-tab-command-blocks').click();
  const panel = hub
    .getByTestId('game-hub-tab-command-blocks-view')
    .getByTestId('command-blocks-panel');
  await expect(panel.getByTestId('command-blocks-no-chains')).toBeVisible();

  // Make a chain: How it starts, A pressure plate.
  await panel.getByTestId('command-blocks-make-chain').click();
  const form = panel.getByTestId('command-blocks-make-form');
  await expect(form).toBeVisible();
  await form.getByTestId('command-blocks-make-form-name').fill('plate_chain');
  await form.getByTestId('command-blocks-make-form-add').click();
  await expect(form.getByTestId('command-blocks-make-form-start-always')).toBeChecked();
  await expect(form.getByTestId('command-blocks-make-form-start-sentence')).toHaveText(
    'The chain runs once as soon as it is placed, with nothing to press.',
  );
  await form.getByTestId('command-blocks-make-form-start-plate').check();
  await expect(form.getByTestId('command-blocks-make-form-start-sentence')).toHaveText(
    'A stone pressure plate on top of the first block: stepping on it runs the chain once. Its first command block then needs redstone.',
  );
  await expect(form.getByTestId('command-blocks-make-form-done')).toHaveText('Make it');
  await form.getByTestId('command-blocks-make-form-done').click();
  await expect(form).toBeHidden();

  // The row says how it starts.
  const row = panel.getByTestId('command-blocks-row-0');
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(row).toHaveAttribute('data-start', 'plate');
  await expect(row.getByTestId('command-blocks-row-0-start')).toHaveText(
    'Starts from a pressure plate',
  );
  await expect(row.getByTestId('command-blocks-row-0-block-0')).toContainText('Needs redstone');

  // Try how it starts: held by Step one tick, the plate stood on, two ticks on: the chain lit.
  const tryStart = row.getByTestId('command-blocks-row-0-try-start');
  await expect(tryStart).toHaveText('Try how it starts');
  await tryStart.click();
  await expect(tryStart).toHaveText('Stop trying it');
  const run = row.getByTestId('command-blocks-row-0-run');
  await expect(run).toBeVisible({ timeout: 30_000 });
  const step = run.getByTestId('command-blocks-row-0-run-step');
  await expect(step).toHaveText('Step one tick');
  await step.click();
  await expect(run.getByTestId('command-blocks-row-0-run-play')).toHaveText('Play');
  const status = run.getByTestId('command-blocks-row-0-run-status');
  await expect(status).toHaveText('Waiting for a signal.');
  const chainBlocks = run.locator('[data-testid^="command-blocks-row-0-run-block-"]');
  await expect(chainBlocks).toHaveCount(2);
  for (const n of [0, 1]) {
    await expect(run.getByTestId(`command-blocks-row-0-run-block-${n}`)).toHaveAttribute(
      'data-lit',
      'false',
    );
  }
  const plate = run.getByTestId('command-blocks-row-0-run-use-0-1-0');
  await expect(plate).toHaveText('Stand on the stone pressure plate');
  await plate.click();
  await expect(plate).toHaveText('Step off the stone pressure plate');
  const tick = Number(
    /\d+/.exec((await run.getByTestId('command-blocks-row-0-run-tick').textContent()) ?? '')?.[0],
  );
  await step.click();
  await step.click();
  await expect(run.getByTestId('command-blocks-row-0-run-tick')).toHaveText(`Tick ${tick + 2}`);
  for (const n of [0, 1]) {
    await expect(run.getByTestId(`command-blocks-row-0-run-block-${n}`)).toHaveAttribute(
      'data-lit',
      'true',
    );
  }
  await expect(status).toHaveText('A signal reached the first command block once.');

  // The building is saved with the plate on top of the chain's first command block.
  await saveMod(window);
  const structureDir = join(projectDir, 'content');
  const files = readdirSync(structureDir, { recursive: true })
    .map(String)
    .filter((entry) => entry.includes('structure') && entry.endsWith('.json'));
  expect(files).toHaveLength(1);
  const template = JSON.parse(readFileSync(join(structureDir, files[0] as string), 'utf8')) as {
    kind: string;
    data: { palette: string[] };
  };
  expect(template.kind).toBe('minecraft:structure_template');
  expect(
    template.data.palette.some((name) => name.startsWith('minecraft:stone_pressure_plate')),
  ).toBe(true);
  expect(template.data.palette.some((name) => name.startsWith('minecraft:command_block'))).toBe(
    true,
  );
});
