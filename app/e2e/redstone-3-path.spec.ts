/**
 * The Redstone follow-ups' path (ADR 0138 Part 3 with its amendment after the B1184 probe; brief
 * B1187 of `docs/PLAN-redstone-follow-ups.md`, after B1091, B1089, B1089b and B1186). Try it runs
 * under SwiftShader WebGL; Minecraft's measured block facts come from the target (the lazy
 * `PreviewFacts`), so no Minecraft folder is needed.
 *
 * 1. **Item frames by hand** (B1091, D20 as amended): with the clock paused, an item frame taken
 *    from the picker's **Redstone** group is hung on the face of a plain block (stone has no use
 *    of its own, so no sneaking) with a comparator behind the block and dust after it. A lever
 *    put in gives the dust 1, and each of three turns one more (2, 3, 4), one game tick after the
 *    click; a hit empties the frame and the dust goes out. The stone set to air with the chat
 *    box leaves the frame up, tick after tick, until its check (`firstCheck`, 100 game ticks
 *    after it was hung, R43): then it falls, with its line in **What happened**.
 * 2. **Sculk sensors** (B1089, B1089b, D21 as amended): a sculk sensor with a comparator beside
 *    it and dust after that, and a calibrated sculk sensor with a redstone block at its back (it
 *    listens for frequency 15 only). Walking sneaking past them is not heard; walking without
 *    sneaking is: "The sculk sensor hears footsteps", the sensor's teal number is 1 (a step's
 *    frequency) and the comparator reads it while the sensor is active. The calibrated sensor
 *    hears nothing.
 *
 * Every wait is on the views' state (the readout's tick, What happened, the signal labels),
 * never on a clock.
 */

import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, outputDir, toolbarMenu } from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
const NAMESPACE = 'msm_examples';
/** A mod to open Try it on: the showroom's Wire strength, as the library's mirror holds it. */
const WIRE_STRENGTH = join(appDir, '..', 'examples', 'redstone', 'wire_strength');
const WIRE_ID = `${NAMESPACE}:redstone/wire_strength`;
/**
 * A frame's first check, in game ticks after it was hung (`PreviewFacts.frames.check.firstCheck`
 * of both targets, R43); the next ones come every 101.
 */
const FRAME_FIRST_CHECK = 100;

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** Opens a copy of the showroom's Wire strength as the mod, with software WebGL. */
async function openWireStrength(): Promise<LaunchedApp> {
  base = mkdtempSync(join(tmpdir(), 'msm-redstone-3-'));
  const folders = {
    projectDir: join(base, 'mod'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  cpSync(WIRE_STRENGTH, folders.projectDir, { recursive: true });
  const launched = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  launches.push(launched);
  await launched.window.waitForLoadState('domcontentloaded');
  await toolbarMenu(launched.window, 'toolbar-open-project');
  await expect(launched.window.getByTestId(`element-row-${WIRE_ID}`)).toBeVisible();
  return launched;
}

/** Opens Try it on the mod's Grid and returns the player's cell (the floor is below it). */
async function openTryIt(window: Page): Promise<{ canvas: Locator; at: [number, number, number] }> {
  await window.keyboard.press('F6');
  await expect(window.getByTestId('tryit-view')).toBeVisible();
  const state = window.getByTestId('tryit-state');
  await expect(state).toHaveAttribute('data-blocks', '0');
  await window.getByTestId('tryit-card-close').click();
  const canvas = window.getByTestId('tryit-canvas');
  await canvas.focus();
  await expect(state).toHaveAttribute('data-pointed', /.+/);
  const where = (await state.getAttribute('data-position')) ?? '';
  const [x, y, z] = where.split(' ').map((n) => Math.floor(Number(n)));
  return { canvas, at: [x ?? 0, y ?? 0, z ?? 0] };
}

/** Runs commands in Try it's chat box, each answered with a changed block, then closes it. */
async function setBlocks(window: Page, canvas: Locator, ...commands: string[]): Promise<void> {
  await canvas.focus();
  await canvas.press('KeyT');
  const input = window.getByTestId('tryit-chat-input');
  await expect(input).toBeFocused();
  const lines = window.getByTestId('tryit-chat-line');
  for (const command of commands) {
    const before = await lines.count();
    await input.fill(command);
    await input.press('Enter');
    await expect(lines).toHaveCount(before + 1);
    await expect(lines.last()).toContainText('Changed the block at ');
  }
  await input.press('Escape');
  await expect(window.getByTestId('tryit-chat')).toBeHidden();
  await canvas.focus();
}

/** Puts a thing of the picker's Redstone group in the selected hotbar slot. */
async function holdRedstone(window: Page, canvas: Locator, id: string): Promise<void> {
  await window.getByTestId('tryit-picker-open').click();
  const group = window.getByTestId('tryit-picker-redstone');
  await expect(group).toBeVisible();
  await group.getByTestId(`tryit-picker-item-minecraft:${id}`).click();
  await expect(window.getByTestId('tryit-picker')).toBeHidden();
  await expect(window.getByTestId('tryit-state')).toHaveAttribute(
    'data-selected',
    `minecraft:${id}`,
  );
  await canvas.focus();
}

/** Turns the look to `pitch` 15-degree steps below straight ahead (Try it starts looking south). */
async function lookDown(canvas: Locator, pitch: number): Promise<void> {
  for (let n = 0; n < 12; n += 1) await canvas.press('ArrowUp');
  for (let n = 0; n < 6 + pitch; n += 1) await canvas.press('ArrowDown');
}

/** The readout's game tick. */
async function tickOf(state: Locator): Promise<number> {
  return Number(await state.getAttribute('data-tick'));
}

/** Moves the paused clock on by `count` game ticks with N, one at a time. */
async function stepTicks(canvas: Locator, state: Locator, count: number): Promise<void> {
  const from = await tickOf(state);
  for (let n = 1; n <= count; n += 1) {
    await canvas.press('KeyN');
    await expect(state).toHaveAttribute('data-tick', String(from + n));
  }
}

/** The lines of What happened that contain `text`. */
function logLines(window: Page, text: string): Locator {
  return window.getByTestId('tryit-log').getByTestId('tryit-log-line').filter({ hasText: text });
}

/*
 * Where the parts go: the player stands at the middle of a floor cell looking south (+z). The
 * stone stands two cells ahead, the comparator behind it (its input side, `facing`, towards the
 * stone) and the dust after the comparator, all on the floor. Looking 30 degrees down, the ray
 * meets the stone's north face about three quarters up, so the frame hangs in the cell between
 * the player and the stone, facing north, and the same look points at the frame from then on.
 */

test('Try it: an item frame hung by hand, filled, turned, emptied and falling at its check', async () => {
  test.setTimeout(180_000);
  const { window } = await openWireStrength();
  const { canvas, at } = await openTryIt(window);
  const [x, y, z] = at;
  const cell = (dx: number, dy: number, dz: number): string => `${x + dx} ${y + dy} ${z + dz}`;
  const view = window.getByTestId('tryit-view');
  const state = window.getByTestId('tryit-state');

  await setBlocks(
    window,
    canvas,
    `/setblock ${cell(0, 0, 2)} minecraft:stone`,
    `/setblock ${cell(0, 0, 3)} minecraft:comparator[facing=north]`,
    `/setblock ${cell(0, 0, 4)} minecraft:redstone_wire`,
  );
  await expect(state).toHaveAttribute('data-blocks', '3');
  await lookDown(canvas, 2);
  await expect(state).toHaveAttribute('data-pointed', 'minecraft:stone');

  // Paused, so the frame's clock and the comparator's tick are counted here, one at a time.
  await canvas.press('KeyZ');
  await expect(state).toHaveAttribute('data-paused', 'true');

  // The item frame from the Redstone group, hung on the stone's face.
  await holdRedstone(window, canvas, 'item_frame');
  await canvas.press('KeyC');
  await expect(logLines(window, 'An item frame is hung up.')).toHaveCount(1);
  // A click while the clock is paused belongs to the next game tick, as a player's action does
  // in the game: the frame is hung in that tick.
  const hungIn = (await tickOf(state)) + 1;
  // Stone has no use of its own: the frame hangs without sneaking, and the gap is said once.
  await expect(
    window
      .getByTestId('tryit-log')
      .getByTestId('tryit-log-only')
      .filter({ hasText: 'uses the block unless you sneak' }),
  ).toHaveCount(1);

  // A lever put in, then turned three times: the dust after the comparator reads the turn + 1,
  // at the end of the next game tick.
  const numbers = view
    .locator('[data-testid="tryit-signal-label"][data-kind="strength"]')
    .filter({ visible: true });
  await expect(numbers).toHaveCount(0);
  await holdRedstone(window, canvas, 'lever');
  await canvas.press('KeyC');
  await expect(logLines(window, 'Something is put in the item frame.')).toHaveCount(1);
  await stepTicks(canvas, state, 2);
  await expect(numbers).toHaveText(['1']);
  for (let turn = 1; turn <= 3; turn += 1) {
    await canvas.press('KeyC');
    await expect(logLines(window, 'The item in the item frame is turned.')).toHaveCount(turn);
    await stepTicks(canvas, state, 2);
    await expect(numbers).toHaveText([String(turn + 1)]);
  }
  mkdirSync(outputDir, { recursive: true });
  await view.screenshot({ path: join(outputDir, 'redstone-3-path-frame.png') });

  // A hit empties it: the dust goes out.
  await canvas.press('KeyX');
  await expect(logLines(window, 'The item frame is emptied.')).toHaveCount(1);
  await stepTicks(canvas, state, 2);
  await expect(numbers).toHaveCount(0);

  // The stone set to air: the frame stays up until its first check, then falls.
  await setBlocks(window, canvas, `/setblock ${cell(0, 0, 2)} minecraft:air`);
  const brokenAt = await tickOf(state);
  expect(brokenAt).toBeLessThan(hungIn + FRAME_FIRST_CHECK - 1);
  const falls = logLines(window, 'Nothing holds it up any more, so it falls.');
  await stepTicks(canvas, state, hungIn + FRAME_FIRST_CHECK - 1 - brokenAt);
  await expect(falls).toHaveCount(0);
  await expect(logLines(window, 'An item frame is taken down.')).toHaveCount(0);
  // The next tick is its first check: it falls.
  await stepTicks(canvas, state, 1);
  await expect(falls).toHaveCount(1);
  // One line for the fall, not "taken down" as well.
  await expect(logLines(window, 'An item frame is taken down.')).toHaveCount(0);
  expect(await tickOf(state)).toBe(hungIn + FRAME_FIRST_CHECK);
});

/** Holds `key` until the player's position along z has moved by `blocks` (signed) from now. */
async function walk(window: Page, state: Locator, key: string, blocks: number): Promise<void> {
  const zNow = async (): Promise<number> =>
    Number(((await state.getAttribute('data-position')) ?? '0 0 0').split(' ')[2]);
  const from = await zNow();
  await window.keyboard.down(key);
  await expect
    .poll(async () => ((await zNow()) - from) * Math.sign(blocks), { timeout: 30_000 })
    .toBeGreaterThanOrEqual(Math.abs(blocks));
  await window.keyboard.up(key);
}

/** Waits until `count` more game ticks have passed (the readout refreshes every few ticks). */
async function ticksPass(state: Locator, count: number): Promise<void> {
  const now = await tickOf(state);
  await expect
    .poll(async () => tickOf(state), { timeout: 15_000 })
    .toBeGreaterThanOrEqual(now + count);
}

/*
 * Where the parts go: six cells straight ahead of the player a sculk sensor, and two cells to
 * its east a calibrated sculk sensor facing north, its back (south) against a redstone block.
 * Behind the plain sensor a comparator reads it (its input side towards the sensor), with dust
 * after it, so the sensor's number and the dust's stay in the middle of the picture. The player
 * walks towards them and back, within the sensors' range all the way.
 */

test('Try it: a sculk sensor hears walking but not sneaking, its comparator reads the frequency', async () => {
  test.setTimeout(180_000);
  const { window } = await openWireStrength();
  const { canvas, at } = await openTryIt(window);
  const [x, y, z] = at;
  const cell = (dx: number, dy: number, dz: number): string => `${x + dx} ${y + dy} ${z + dz}`;
  const view = window.getByTestId('tryit-view');
  const state = window.getByTestId('tryit-state');

  await setBlocks(
    window,
    canvas,
    `/setblock ${cell(0, 0, 7)} minecraft:comparator[facing=north]`,
    `/setblock ${cell(0, 0, 8)} minecraft:redstone_wire`,
    `/setblock ${cell(2, 0, 7)} minecraft:redstone_block`,
    `/setblock ${cell(2, 0, 6)} minecraft:calibrated_sculk_sensor[facing=north]`,
    `/setblock ${cell(0, 0, 6)} minecraft:sculk_sensor`,
  );
  await expect(state).toHaveAttribute('data-blocks', '5');
  const log = window.getByTestId('tryit-log');
  const frequencies = view
    .locator('[data-testid="tryit-signal-label"][data-kind="frequency"]')
    .filter({ visible: true });
  const numbers = view
    .locator('[data-testid="tryit-signal-label"][data-kind="strength"]')
    .filter({ visible: true });

  // Sneaking towards them: no step is sent, so nothing is heard. Shift is held for some ticks
  // first, so every tick of the walk hears it (each frame sends the held keys).
  await window.keyboard.down('ShiftLeft');
  await ticksPass(state, 10);
  await walk(window, state, 'KeyW', 2.5);
  await ticksPass(state, 10);
  await window.keyboard.up('ShiftLeft');
  await ticksPass(state, 40);
  await expect(log).not.toContainText('hears');
  await expect(frequencies).toHaveCount(0);

  // Walking back without sneaking: the plain sensor hears the steps; the calibrated one listens
  // for frequency 15 only (its back input) and hears nothing.
  await ticksPass(state, 10);
  const heard = logLines(window, 'The sculk sensor hears footsteps');
  await window.keyboard.down('KeyS');
  await expect(heard.first()).toBeVisible({ timeout: 30_000 });
  // Paused while the sensor is active: the comparator reads its frequency, 1.
  await canvas.press('KeyZ');
  await window.keyboard.up('KeyS');
  await expect(state).toHaveAttribute('data-paused', 'true');
  for (let n = 0; n < 3 && (await numbers.count()) === 0; n += 1) {
    await stepTicks(canvas, state, 1);
  }
  await expect(numbers).toHaveText(['1']);
  await expect(frequencies).toHaveText(['1']);
  await expect(log).not.toContainText('The calibrated sculk sensor hears');
  mkdirSync(outputDir, { recursive: true });
  await view.screenshot({ path: join(outputDir, 'redstone-3-path-sensor.png') });

  // On again: the reading goes when the sensor's active phase ends; its number stays.
  await canvas.press('KeyZ');
  await expect(state).toHaveAttribute('data-paused', 'false');
  await expect(numbers).toHaveCount(0, { timeout: 15_000 });
  await expect(frequencies).toHaveText(['1']);
  await expect(log).not.toContainText('The calibrated sculk sensor hears');
});
