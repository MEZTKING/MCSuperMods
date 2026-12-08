/**
 * Redstone part 2's path (ADR 0138 Part 2; brief B1087 of the plan folded into ADR 0138 at B1088, after
 * B1079 to B1086 and B1092 to B1094). Try it and the showroom run under SwiftShader WebGL.
 *
 * 1. Try it: a sticky piston, a slime block and two blocks stuck to it, put down by commands in
 *    the chat box. Pointed at, the piston "carries 3 blocks" and the slime block "takes the blocks
 *    touching it along when a piston moves it". A redstone block beside the piston: the slime
 *    block and both stuck blocks move one block on; the redstone block taken away: the piston
 *    pulls all three back.
 * 2. Try it: a piston with a redstone block two above it is "powered from the block above it"
 *    and stays in (quasi-connectivity); a block put down beside it is a neighbour change, and the
 *    piston pushes the block in front of it.
 * 3. The Structure Studio's **Run its redstone** on a building of the mod's own holding an item
 *    frame (kept as the structures plugin keeps entities: `block_pos` and SNBT, B1095): a
 *    comparator reading it through a block gives the frame's rotation + 1 once the lever beside
 *    it is switched.
 * 4. The showroom's **Flying machine**: **See how it works** plays it; it flies west, carrying its
 *    note block, until the obsidian wall stops it, and stays there.
 * 5. A Spleef example mod in the Game and map Studio: the **Map** tab's **Redstone in your map**
 *    says no building holds redstone; the **Lobby** tab's **A button that starts the round** makes
 *    a lobby building with the button; **Try the button** runs it and a signal reaches the command
 *    block; the Map tab then counts that building, and **Open it** opens it in its Studio, with
 *    **Redstone in this building**.
 *
 * Every wait is on the views' state (the chat's answers, data attributes, the readouts' JSON),
 * never on a clock. Blocks are read with `/execute if block`, which answers "Test passed".
 */

import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, outputDir, toolbarMenu } from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
const NAMESPACE = 'msm_examples';
/** A mod to open Try it on: the showroom's Wire strength, as the library's mirror holds it. */
const WIRE_STRENGTH = join(appDir, '..', 'examples', 'redstone', 'wire_strength');
const WIRE_ID = `${NAMESPACE}:redstone/wire_strength`;
/** The Spleef example: a game with a lobby and no redstone. */
const SPLEEF = join(appDir, '..', 'examples', 'games', 'spleef');
const FLYING_MACHINE = 'redstone_flying_machine';

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** Opens a copy of `from` as the mod (`prepare` may add files to the copy first). */
async function openCopy(
  from: string,
  rowId: string,
  webgl: boolean,
  prepare?: (projectDir: string) => void,
): Promise<LaunchedApp> {
  base = mkdtempSync(join(tmpdir(), 'msm-redstone-2-'));
  const folders = {
    projectDir: join(base, 'mod'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  cpSync(from, folders.projectDir, { recursive: true });
  prepare?.(folders.projectDir);
  const launched = await launchApp({ reuse: folders, ...(webgl ? { args: WEBGL_ARGS } : {}) });
  launches.push(launched);
  await launched.window.waitForLoadState('domcontentloaded');
  await toolbarMenu(launched.window, 'toolbar-open-project');
  await expect(launched.window.getByTestId(`element-row-${rowId}`)).toBeVisible();
  return launched;
}

/** Try it's chat box: commands and the answers to them. */
interface Chat {
  /** Runs a command and waits for its answer. */
  run(command: string): Promise<void>;
  /** Waits until `/execute if block <test>` passes (the engine moves blocks over a few ticks). */
  holds(test: string): Promise<void>;
  close(): Promise<void>;
}

async function openChat(window: Page, canvas: Locator): Promise<Chat> {
  await canvas.focus();
  await canvas.press('KeyT');
  const input = window.getByTestId('tryit-chat-input');
  await expect(input).toBeFocused();
  const lines = window.getByTestId('tryit-chat-line');
  let marks = 0;
  /** Sends a line, then a `/say` with a mark of its own, and waits for the mark. */
  const send = async (command: string): Promise<string> => {
    await input.fill(command);
    await input.press('Enter');
    const mark = `mark ${++marks}`;
    await input.fill(`/say ${mark}`);
    await input.press('Enter');
    const marked = lines.filter({ hasText: new RegExp(`${mark}$`) });
    await expect(marked).toHaveCount(1);
    // The command's line (what was typed, then the answer) is the one before the mark's.
    const all = await lines.allTextContents();
    const at = all.findIndex((text) => text.endsWith(mark));
    return all[at - 1] ?? '';
  };
  return {
    async run(command) {
      expect(await send(command)).toContain('Changed the block at ');
    },
    async holds(test) {
      await expect
        .poll(async () => send(`/execute if block ${test}`), { timeout: 15_000 })
        .toMatch(/Test passed$/);
    },
    async close() {
      await input.press('Escape');
      await expect(window.getByTestId('tryit-chat')).toBeHidden();
      await canvas.focus();
    },
  };
}

/**
 * Turns the look to `pitch` 15-degree steps below straight ahead (the arrow keys; Try it starts
 * looking south, level): twelve turns up reach the top, then 6 + `pitch` down.
 */
async function lookDown(canvas: Locator, pitch: number): Promise<void> {
  for (let n = 0; n < 12; n += 1) await canvas.press('ArrowUp');
  for (let n = 0; n < 6 + pitch; n += 1) await canvas.press('ArrowDown');
}

/** Waits until `count` game ticks have passed in Try it. */
async function ticksPass(state: Locator, count: number): Promise<void> {
  const now = Number(await state.getAttribute('data-tick'));
  await expect
    .poll(async () => Number(await state.getAttribute('data-tick')), { timeout: 15_000 })
    .toBeGreaterThanOrEqual(now + count);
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

/*
 * Where the parts go: the player looks south (+z), so a block one cell ahead (z + 1) is pointed
 * at 45 degrees down (its top face) and one two cells ahead (z + 2) at 15 degrees down, the ray
 * passing over the first. The structure stands south of the player, the piston pushing south.
 */

test('Try it: a sticky piston moves a slime block and what sticks to it, and pulls it back', async () => {
  const { window } = await openCopy(WIRE_STRENGTH, WIRE_ID, true);
  const { canvas, at } = await openTryIt(window);
  const [x, y, z] = at;
  const cell = (dx: number, dy: number, dz: number): string => `${x + dx} ${y + dy} ${z + dz}`;
  const state = window.getByTestId('tryit-state');
  const pointed = window.getByTestId('tryit-redstone-pointed');

  // A sticky piston facing south, a slime block in front of it and a stone on each side of that.
  let chat = await openChat(window, canvas);
  await chat.run(`/setblock ${cell(0, 0, 1)} minecraft:sticky_piston[facing=south]`);
  await chat.run(`/setblock ${cell(0, 0, 2)} minecraft:slime_block`);
  await chat.run(`/setblock ${cell(-1, 0, 2)} minecraft:stone`);
  await chat.run(`/setblock ${cell(1, 0, 2)} minecraft:stone`);
  await chat.close();
  await expect(state).toHaveAttribute('data-blocks', '4');

  // Pointed at: what the piston would carry, and what the slime block does.
  await lookDown(canvas, 3);
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:sticky_piston\[.*extended=false/);
  await expect(pointed).toContainText('pulled in');
  await expect(pointed).toContainText('carries 3 blocks');
  await lookDown(canvas, 1);
  await expect(state).toHaveAttribute('data-pointed', 'minecraft:slime_block');
  await expect(pointed).toContainText('takes the blocks touching it along when a piston moves it');

  // Powered: the slime block and both stones move one block south.
  chat = await openChat(window, canvas);
  await chat.run(`/setblock ${cell(1, 0, 1)} minecraft:redstone_block`);
  await chat.holds(`${cell(0, 0, 1)} minecraft:sticky_piston[extended=true]`);
  await chat.holds(`${cell(0, 0, 3)} minecraft:slime_block`);
  await chat.holds(`${cell(-1, 0, 3)} minecraft:stone`);
  await chat.holds(`${cell(1, 0, 3)} minecraft:stone`);
  await chat.holds(`${cell(-1, 0, 2)} minecraft:air`);
  await chat.holds(`${cell(0, 0, 2)} minecraft:piston_head`);

  // The power taken away: the sticky piston pulls all three back.
  await chat.run(`/setblock ${cell(1, 0, 1)} minecraft:air`);
  await chat.holds(`${cell(0, 0, 1)} minecraft:sticky_piston[extended=false]`);
  await chat.holds(`${cell(0, 0, 2)} minecraft:slime_block`);
  await chat.holds(`${cell(-1, 0, 2)} minecraft:stone`);
  await chat.holds(`${cell(1, 0, 2)} minecraft:stone`);
  await chat.holds(`${cell(0, 0, 3)} minecraft:air`);
  await chat.close();
  mkdirSync(outputDir, { recursive: true });
  await window
    .getByTestId('tryit-view')
    .screenshot({ path: join(outputDir, 'redstone-2-path-slime.png') });
});

test('Try it: a piston powered from the block above it moves on a neighbour change', async () => {
  const { window } = await openCopy(WIRE_STRENGTH, WIRE_ID, true);
  const { canvas, at } = await openTryIt(window);
  const [x, y, z] = at;
  const cell = (dx: number, dy: number, dz: number): string => `${x + dx} ${y + dy} ${z + dz}`;
  const state = window.getByTestId('tryit-state');

  // A piston facing south with a stone in front of it, and a redstone block two above it: the
  // block above the piston gets a signal, the piston itself none.
  let chat = await openChat(window, canvas);
  await chat.run(`/setblock ${cell(0, 0, 1)} minecraft:piston[facing=south]`);
  await chat.run(`/setblock ${cell(0, 0, 2)} minecraft:stone`);
  // In the same tick or the next: each command's neighbour updates go out before the next
  // command's (B1095), so the stone's update finds the piston unpowered.
  await chat.run(`/setblock ${cell(0, 2, 1)} minecraft:redstone_block`);
  await chat.close();
  // It stays in, tick after tick.
  await ticksPass(state, 10);
  await lookDown(canvas, 3);
  await expect(state).toHaveAttribute('data-pointed', /^minecraft:piston\[.*extended=false/);
  await expect(window.getByTestId('tryit-redstone-pointed')).toContainText(
    'powered from the block above it',
  );

  // A block put down beside it: the piston wakes and pushes the stone.
  chat = await openChat(window, canvas);
  await chat.holds(`${cell(0, 0, 1)} minecraft:piston[extended=false]`);
  await chat.run(`/setblock ${cell(1, 0, 1)} minecraft:stone`);
  await chat.holds(`${cell(0, 0, 1)} minecraft:piston[extended=true]`);
  await chat.holds(`${cell(0, 0, 3)} minecraft:stone`);
  await chat.holds(`${cell(0, 0, 2)} minecraft:piston_head`);
  await chat.close();
});

/** A building of the mod's own: a lever, a comparator reading east through stone, a frame. */
const FRAMED_ID = `${NAMESPACE}:redstone/framed`;
/** The item's rotation in the frame (the comparator gives this + 1). */
const FRAME_ROTATION = 3;

/** Writes the framed building into the mod as a structure element, as the app saves one. */
function addFramedBuilding(projectDir: string): void {
  const palette = [
    'minecraft:smooth_stone',
    'minecraft:lever[face=floor,facing=east,powered=false]',
    // A diode's `facing` names its input side: it reads the stone and the frame to the east.
    'minecraft:comparator[facing=east,mode=compare,powered=false]',
    'minecraft:stone',
  ];
  const element = {
    data: {
      blocks: [
        [0, 0, 0, 0],
        [1, 0, 0, 0],
        [2, 0, 0, 0],
        [3, 0, 0, 0],
        [0, 1, 0, 1],
        [1, 1, 0, 2],
        [2, 1, 0, 3],
      ],
      entities: [
        {
          block_pos: [3, 1, 0],
          nbt: `{Facing:5b,Item:{count:1,id:"minecraft:stone"},ItemRotation:${FRAME_ROTATION}b,id:"minecraft:item_frame"}`,
          pos: [3.03125, 1.5, 0.5],
        },
      ],
      palette,
      size: [4, 2, 1],
    },
    formatVersion: 1,
    id: FRAMED_ID,
    kind: 'minecraft:structure_template',
    meta: { createdAt: '2026-12-08T00:00:00.000Z', tags: ['redstone'] },
  };
  const file = join(projectDir, 'content', NAMESPACE, 'structure', 'redstone', 'framed.json');
  writeFileSync(file, `${JSON.stringify(element, null, 2)}\n`);
}

/** The structure run's readout (`structure-run-state`): its tick and the parts' strengths. */
async function runState(
  preview: Locator,
): Promise<{ tick: number; strengths: Record<string, number> }> {
  const text = await preview.getByTestId('structure-run-state').textContent();
  const state = JSON.parse(text ?? '{}') as { tick?: number; strengths?: Record<string, number> };
  return { tick: state.tick ?? 0, strengths: state.strengths ?? {} };
}

test('Run its redstone: a comparator reads an item frame in a building of the mod’s own', async () => {
  const { window } = await openCopy(WIRE_STRENGTH, WIRE_ID, true, addFramedBuilding);
  const row = window.getByTestId(`element-row-${FRAMED_ID}`);
  await expect(async () => {
    await row.click();
    await expect(row).toHaveAttribute('aria-current', 'true', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  const preview = window.getByTestId('editor-preview');
  const button = preview.getByTestId('structure-run-redstone');
  await expect(button).toHaveText('Run its redstone', { timeout: 30_000 });
  await button.click();
  const run = preview.getByTestId('structure-run');
  await expect(run).toBeVisible();
  await expect
    .poll(async () => (await runState(preview)).tick, { timeout: 15_000 })
    .toBeGreaterThan(2);
  // Hung quietly with the building (R35): the comparator has not looked yet.
  expect((await runState(preview)).strengths['1,1,0'] ?? 0).toBe(0);
  // The lever at its front is a neighbour update: the comparator reads the frame.
  const lever = run.getByTestId('structure-run-use-0-1-0');
  await expect(lever).toHaveText('Switch the lever at 0, 1, 0 (off)');
  await lever.click();
  await expect
    .poll(async () => (await runState(preview)).strengths['1,1,0'] ?? 0, { timeout: 15_000 })
    .toBe(FRAME_ROTATION + 1);
  mkdirSync(outputDir, { recursive: true });
  await preview.screenshot({ path: join(outputDir, 'redstone-2-path-frame.png') });
});

/** The showroom detail's readout (`redstone-detail-state`). */
async function detailReadout(
  showroom: Locator,
): Promise<{ tick: number; blocks: Record<string, string> }> {
  return JSON.parse((await showroom.getByTestId('redstone-detail-state').textContent()) ?? '{}');
}

test('the showroom: the Flying machine flies to the obsidian wall and stops there', async () => {
  test.setTimeout(120_000);
  const { window } = await openCopy(WIRE_STRENGTH, WIRE_ID, true);
  await window.getByTestId('toolbar-help').click();
  await window.getByTestId('toolbar-help-redstone-showroom').click();
  const showroom = window.getByTestId('redstone-showroom');
  await expect(showroom).toBeVisible({ timeout: 30_000 });
  const card = showroom.getByTestId(`redstone-card-${FLYING_MACHINE}`);
  await expect(card).toContainText('Flying machine');
  await showroom.getByTestId(`redstone-see-${FLYING_MACHINE}`).click();
  const detail = showroom.getByTestId('redstone-detail');
  await expect(detail.getByTestId('redstone-detail-view')).toBeVisible({ timeout: 30_000 });
  // Its own step plays the note block at once: the machine starts west.
  await expect
    .poll(async () => (await detailReadout(showroom)).blocks['15,4,2'] ?? 'air', {
      timeout: 15_000,
    })
    .toBe('air');
  // It flies until the wall: its top observer ends four blocks short of the obsidian, and the
  // machine's last change is at tick 99 (the contraption's own expectations).
  await expect
    .poll(
      async () => {
        const now = await detailReadout(showroom);
        return now.tick >= 100 && (now.blocks['6,4,2'] ?? '').startsWith('minecraft:observer[');
      },
      { timeout: 60_000 },
    )
    .toBe(true);
  const stopped = await detailReadout(showroom);
  expect(stopped.blocks['2,3,2']).toBe('minecraft:obsidian');
  // It stays there: twenty ticks on, nothing has moved.
  await expect
    .poll(async () => (await detailReadout(showroom)).tick, { timeout: 15_000 })
    .toBeGreaterThan(stopped.tick + 20);
  const later = await detailReadout(showroom);
  expect(later.tick).toBeGreaterThan(stopped.tick);
  expect(later.blocks).toEqual(stopped.blocks);
  await expect(detail.getByTestId('redstone-detail-lines')).toContainText(/piston/i);
});

test('the Game and map Studio: A button that starts the round, Try the button, Redstone in your map', async () => {
  test.setTimeout(180_000);
  const { window } = await openCopy(SPLEEF, `${NAMESPACE}:snow_pit`, false);
  await toolbarMenu(window, 'toolbar-game-hub');
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });

  // The Map tab: no redstone yet.
  await hub.getByTestId('game-hub-tab-map').click();
  const map = hub.getByTestId('game-hub-tab-map-view');
  const redstone = map.getByTestId('game-hub-map-redstone');
  await expect(redstone.getByRole('heading', { name: 'Redstone in your map' })).toBeVisible();
  await expect(redstone.getByTestId('game-hub-map-redstone-count')).toHaveText(
    'No redstone in your buildings yet. Add a contraption from the Redstone showroom: a door, a trap or a start button.',
  );

  // The Lobby tab: a lobby building made with the start button.
  await hub.getByTestId('game-hub-tab-lobby').click();
  const button = hub.getByTestId('lobby-start-button');
  await expect(button).toBeVisible({ timeout: 30_000 });
  await expect(button.getByRole('heading')).toHaveText('A button that starts the round');
  const said = button.getByTestId('lobby-start-button-state');
  await expect(said).toHaveText('Your lobby has no building yet.');
  await button.getByTestId('lobby-start-button-make').click();
  await expect(said).toHaveText('The lobby’s building has a start button.', { timeout: 30_000 });

  // Try the button: pressed, a signal reaches the command block that starts the round.
  const tryIt = button.getByTestId('lobby-start-button-try');
  await expect(tryIt).toHaveText('Try the button');
  await tryIt.click();
  await expect(tryIt).toHaveText('Stop trying it');
  const run = button.getByTestId('lobby-start-button-run');
  await expect(run).toBeVisible({ timeout: 30_000 });
  const status = run.getByTestId('lobby-start-button-run-status');
  await expect(status).toHaveText('Waiting for a signal.');
  const uses = run.locator('[data-testid^="lobby-start-button-run-use-"]');
  await expect(uses).toHaveCount(1);
  await expect(uses.first()).toContainText('button');
  await uses.first().click();
  await expect(status).toHaveText('A signal reached the first command block once.', {
    timeout: 15_000,
  });
  await tryIt.click();
  await expect(run).toHaveCount(0);

  // Back on the Map tab: the lobby's building holds redstone; Open it shows Run its redstone.
  await hub.getByTestId('game-hub-tab-map').click();
  await expect(redstone.getByTestId('game-hub-map-redstone-count')).toHaveText(
    '1 building holds redstone.',
  );
  const row = redstone.getByTestId('game-hub-map-redstone-row-0');
  await expect(row.getByTestId('game-hub-map-redstone-row-0-words')).toContainText(/button/i);
  await row.getByTestId('game-hub-map-redstone-row-0-open').click();
  const section = hub.getByTestId('structure-redstone');
  await expect(section).toBeVisible({ timeout: 30_000 });
  await expect(section).toContainText('Turn on Run its redstone in the preview');
  await expect(section.getByTestId('structure-redstone-dust')).toHaveText(
    'Redstone dust: 2 pieces. It carries a signal, one weaker with each block.',
  );
});
