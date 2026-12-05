/**
 * The live views path of batch 4, assembled structures (ADR 0122; plan briefs B635 stub, B643).
 *
 * The project is a copy of `fixtures/structures-parity` (MSM's own templates, pools, processor
 * lists and jigsaw structures; target 26.3) in a temp folder. Its lattice piece `grid` holds only
 * jigsaw blocks, so the copy gives it a stone floor and a post with a light (the fixture itself is
 * never edited). No Minecraft folder is set up in these runs, so every view works from the
 * project's files alone.
 *
 * 1. A pool's **Assemble from here** (the preview panel of `pool/start_grid`): the assembly plays
 *    to its end, **Start over** and **Step** add one piece at a time (the newest one lit), a new
 *    seed changes the steps, and an edit to the pool in its Studio (the start piece's building
 *    from Grid to Cube) assembles again.
 * 2. A list element (`structure/misc`, B712): its piece is listed with all its parts ("2 parts")
 *    and the parts line is in the notes.
 * 3. A processor list (`processors/rule_block`: stone to iron blocks) on the building it is placed
 *    with: before and after in one 3D view split by the swipe line, the count of changed blocks
 *    and its one row.
 * 4. The Jigsaw structure flow's Live tab shows an assembly. Marked `fixme`: the library's
 *    `jigsaw_structure` starter carries no `creator`, so the Creator lists no such flow (B643's
 *    report names the change).
 * 5. **Walk in it** on `structure/grid_s7` (B642): Try it opens with the assembly as its ground,
 *    said in What happened with "N of M pieces shown"; Change ground lists the same structure
 *    under "Put together from your pools:".
 *
 * Every wait is on the views' state (counts, test ids, data attributes), never on a clock.
 */

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  type LaunchOptions,
  launchApp,
  openCreator,
  openMoreOptions,
  toolbarMenu,
} from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;

const NAMESPACE = 'structures_parity';
const FIXTURE = join(appDir, '..', 'fixtures', 'structures-parity');
const START_GRID = `${NAMESPACE}:pool/start_grid`;
const MISC = `${NAMESPACE}:structure/misc`;
const RULE_BLOCK = `${NAMESPACE}:processors/rule_block`;
const GRID_S7 = `${NAMESPACE}:structure/grid_s7`;
/** The count line once the whole assembly is in and shown: "N of N pieces". */
const ALL_SHOWN = /^(\d+) of \1 pieces$/;

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

/**
 * Gives the copy's lattice piece (5 by 3 by 5, its four jigsaw blocks at y 1) solid blocks: a
 * stone floor, an oak post in one corner and a glowstone light on it.
 */
function solidGrid(projectDir: string): void {
  const path = join(projectDir, 'content', NAMESPACE, 'structure', 'grid.json');
  const file = JSON.parse(readFileSync(path, 'utf8')) as {
    data: { blocks: number[][]; palette: string[] };
  };
  const { blocks, palette } = file.data;
  const stone = palette.push('minecraft:stone') - 1;
  const log = palette.push('minecraft:oak_log[axis=y]') - 1;
  const light = palette.push('minecraft:glowstone') - 1;
  for (let x = 0; x < 5; x += 1) {
    for (let z = 0; z < 5; z += 1) blocks.push([x, 0, z, stone]);
  }
  blocks.push([0, 1, 0, log], [0, 2, 0, light]);
  writeFileSync(path, `${JSON.stringify(file, null, 2)}\n`);
}

/** Launches the app over a fresh copy of the fixture project (with the solid grid) and opens it. */
async function launchFixture(options: LaunchOptions = {}): Promise<LaunchedApp> {
  base = mkdtempSync(join(tmpdir(), 'msm-live-structures-'));
  const folders = {
    projectDir: join(base, NAMESPACE),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  cpSync(join(FIXTURE, 'content'), join(folders.projectDir, 'content'), { recursive: true });
  cpSync(join(FIXTURE, 'msm.project.json'), join(folders.projectDir, 'msm.project.json'));
  solidGrid(folders.projectDir);
  const launched = await launchApp({ ...options, reuse: folders });
  launches.push(launched);
  await launched.window.waitForLoadState('domcontentloaded');
  await toolbarMenu(launched.window, 'toolbar-open-project');
  await expect(launched.window.getByTestId(`element-row-${START_GRID}`)).toBeVisible();
  return launched;
}

/** Opens an element and returns its live view in the editor's preview, checked for the frame. */
async function openView(window: Page, id: string): Promise<Locator> {
  // A click that lands while the sidebar settles after the project opens can be lost: click
  // until the row is the selected one.
  const row = window.getByTestId(`element-row-${id}`);
  await expect(async () => {
    await row.scrollIntoViewIfNeeded();
    await row.click();
    await expect(row).toHaveAttribute('aria-current', 'true', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  const view = window.getByTestId('editor-preview').getByTestId('live-view').first();
  // The first view of a launch loads its chunk and starts the structures worker.
  await expect(view).toBeVisible({ timeout: 30_000 });
  await expect(view.getByTestId('live-view-tag').first()).toHaveText('Preview');
  await expect(view.getByTestId('live-view-fidelity').first()).toHaveAttribute(
    'data-fidelity',
    /.+/,
  );
  await expect(view.getByTestId('live-view-not-yet')).toHaveCount(0);
  return view;
}

/** Waits for the whole assembly to be in and shown, and returns its piece count. */
async function assembled(view: Locator): Promise<number> {
  const count = view.getByTestId('assembly-count');
  await expect(count).toHaveText(ALL_SHOWN, { timeout: 30_000 });
  const total = Number(/^(\d+)/.exec((await count.textContent()) ?? '')?.[1]);
  expect(total).toBeGreaterThan(0);
  return total;
}

/** The count line with the words it has said since {@link reassembled} began watching it. */
interface Watched {
  readonly textContent: string | null;
  seen?: string[];
}

/**
 * Runs `action` and waits for the assembly it starts to be whole: the count line must first say
 * "pieces so far" (a new run has begun; it is never said once a run is done) and then "N of N".
 * A watcher on the count line records the words it passes through, so a run quicker than the
 * test's polling is still seen.
 */
async function reassembled(view: Locator, action: () => Promise<void>): Promise<number> {
  const count = view.getByTestId('assembly-count');
  await count.evaluate((node) => {
    const watched = node as unknown as Watched;
    const seen: string[] = [];
    watched.seen = seen;
    const page = globalThis as unknown as {
      MutationObserver: new (
        changed: () => void,
      ) => { observe(target: unknown, options: Record<string, boolean>): void };
    };
    new page.MutationObserver(() => seen.push(watched.textContent ?? '')).observe(node, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  });
  await action();
  await expect
    .poll(() =>
      count.evaluate((node) =>
        ((node as unknown as Watched).seen ?? []).some((text) => text.endsWith('pieces so far')),
      ),
    )
    .toBe(true);
  return assembled(view);
}

/** The step list's lines, in order. */
async function stepLines(view: Locator): Promise<string[]> {
  return view.getByTestId('assembly-step').allTextContents();
}

/** The placed pieces' lines of the step list. */
function placedSteps(view: Locator): Locator {
  return view.locator('[data-testid="assembly-step"][data-kind="placed"]');
}

test('a pool assembles, steps one piece at a time, and changes with a seed and an edit', async () => {
  test.setTimeout(150_000);
  const { window } = await launchFixture({ args: WEBGL_ARGS });
  const view = await openView(window, START_GRID);
  await expect(view).toHaveAttribute('aria-label', 'Assemble from here');
  await expect(view.getByTestId('assembly-depth')).toHaveValue('4');
  const total = await assembled(view);
  // The lattice from one grid piece to depth 4 is more than a handful of pieces.
  expect(total).toBeGreaterThan(5);
  await expect(placedSteps(view)).toHaveCount(total);
  await expect(placedSteps(view).first()).toHaveText('Piece 1: Grid, the start piece.');
  await expect(view.getByTestId('assembly-steps')).toContainText(`Done: ${total} pieces.`);
  // SwiftShader draws the pieces in the 3D view.
  await expect(view.getByTestId('assembly-canvas')).toBeVisible();
  await expect(view.getByTestId('assembly-walk-in')).toHaveCount(0);

  // Start over, then Step: one more piece each time, the newest lit.
  await view.getByTestId('assembly-start-over').click();
  await expect(view.getByTestId('assembly-count')).toHaveText(`1 of ${total} pieces`);
  await expect(placedSteps(view)).toHaveCount(1);
  await expect(view.getByTestId('assembly-play')).toHaveText('Play');
  for (const shown of [2, 3]) {
    await view.getByTestId('assembly-step-button').click();
    await expect(view.getByTestId('assembly-count')).toHaveText(`${shown} of ${total} pieces`);
    await expect(placedSteps(view)).toHaveCount(shown);
    const newest = view.locator('[data-testid="assembly-step"][data-newest="true"]');
    await expect(newest).toHaveCount(1);
    await expect(newest).toHaveText(
      new RegExp(
        `^Piece ${shown}: Grid, joined to piece \\d+; the two jigsaw blocks that met are lit\\.$`,
      ),
    );
  }
  // Play shows the rest.
  await view.getByTestId('assembly-play').click();
  await expect(view.getByTestId('assembly-count')).toHaveText(`${total} of ${total} pieces`);
  const first = await stepLines(view);

  // A new seed assembles again; the steps differ (which jigsaw each piece took is a draw).
  const seed = view.getByTestId('live-view-seed');
  let changed = false;
  for (const next of ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11']) {
    await reassembled(view, async () => {
      await seed.fill(next);
      await seed.press('Enter');
    });
    await expect(seed).toHaveValue(next);
    const lines = await stepLines(view);
    if (lines.join('\n') !== first.join('\n')) {
      changed = true;
      break;
    }
  }
  expect(changed, 'no seed of ten changed the steps').toBe(true);

  // An edit to the pool in its Studio: the start piece's building from Grid to Cube (its id
  // field is under the field's own More options).
  await expect(window.getByTestId('pool-piece-0-location-plain')).toHaveText('Grid');
  await openMoreOptions(window, 'id-pool-piece-0-location');
  const location = window.getByTestId('pool-piece-0-location');
  await expect(location).toHaveValue(`${NAMESPACE}:grid`);
  const cubes = await reassembled(view, async () => {
    await location.fill(`${NAMESPACE}:cube`);
    await location.press('Enter');
  });
  await expect(window.getByTestId('pool-piece-0-location-plain')).toHaveText('Cube');
  // The 3D lattice of cubes, not the grid's. The list draws only its newest 300 steps (here all
  // refusals at the depth limit), so Start over shows the start piece's line.
  expect(cubes).not.toBe(total);
  await expect(view.getByTestId('assembly-steps')).toContainText(`Done: ${cubes} pieces.`);
  await view.getByTestId('assembly-start-over').click();
  await expect(view.getByTestId('assembly-count')).toHaveText(`1 of ${cubes} pieces`);
  await expect(placedSteps(view)).toHaveText(['Piece 1: Cube, the start piece.']);
  await view.getByTestId('assembly-step-button').click();
  await expect(placedSteps(view).nth(1)).toHaveText(/^Piece 2: Cube, joined to piece 1;/);
  await expect(view.getByTestId('assembly-steps')).not.toContainText('Grid');
});

test('a list element shows all its parts', async () => {
  const { window } = await launchFixture();
  const view = await openView(window, MISC);
  await expect(view).toHaveAttribute('aria-label', 'Assembled');
  // J18: the hub, the list element of l1 and l2, and a feature; three pieces on every seed.
  expect(await assembled(view)).toBe(3);
  const steps = placedSteps(view);
  await expect(steps).toHaveCount(3);
  await expect(steps.filter({ hasText: /^Piece \d: L1, 2 parts, joined to piece 1/ })).toHaveCount(
    1,
  );
  await expect(view.getByTestId('live-view-notes')).toContainText(
    'A piece of several parts draws all of them in the same place and turn',
  );
});

test('a processor list changes a template: before and after, and the blocks changed', async () => {
  const { window } = await launchFixture({ args: WEBGL_ARGS });
  const view = await openView(window, RULE_BLOCK);
  await expect(view).toHaveAttribute('aria-label', 'Processors');
  // The building a pool places with this list comes first.
  const building = view.getByTestId('processors-template');
  await expect(building).toHaveValue(`${NAMESPACE}:sample`);
  await expect(building.locator('option:checked')).toHaveText('Sample (placed with this list)');

  // The count of changed blocks: the sample's stone turned to iron blocks, and nothing else.
  const changed = view.getByTestId('processors-changed');
  await expect(changed).toHaveText(/^\d+ of \d+ blocks changed$/);
  const [, count, total] = /^(\d+) of (\d+)/.exec((await changed.textContent()) ?? '') ?? [];
  expect(Number(count)).toBeGreaterThan(0);
  expect(Number(count)).toBeLessThan(Number(total));
  // One row per processor: the jigsaw blocks to their final block (every placement does that
  // first), then the list's one rule.
  const rows = view.locator('[data-testid^="processors-rule-"]');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute('data-type', 'minecraft:jigsaw_replacement');
  await expect(rows.nth(0)).toContainText('1 block changed');
  const rule = rows.nth(1);
  await expect(rule).toHaveAttribute('data-type', 'minecraft:rule');
  await expect(rule).toContainText(`${Number(count) - 1} blocks changed`);

  // Before and after in one 3D view: the swipe line moves where the building is cut.
  const canvas = view.getByTestId('processors-canvas');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('data-cut', '4');
  const swipe = view.getByTestId('processors-swipe');
  await swipe.fill('0');
  await expect(canvas).toHaveAttribute('data-cut', '0');
  await swipe.fill('8');
  await expect(canvas).toHaveAttribute('data-cut', '8');
  await expect(view.getByTestId('live-view-notes')).toContainText(
    'Left of the swipe line is the building before the list; right of it, after.',
  );

  // Another building: the copy's grid piece, whose 25 stone floor blocks the rule changes.
  await building.selectOption(`${NAMESPACE}:grid`);
  await expect(rule).toContainText('25 blocks changed');
  await expect(rows.nth(0)).toContainText('4 blocks changed');
  await expect(changed).toHaveText('29 of 31 blocks changed');
});

test.fixme('the Jigsaw structure flow’s Live tab shows an assembly', async () => {
  // Needs the library's `jigsaw_structure` starter to carry `creator` (see the module comment).
  const { window } = await launchFixture();
  await openCreator(window);
  const dialog = window.getByTestId('creator-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('creator-flow-jigsaw_structure').click();
  await expect(dialog.getByTestId('creator-tab-live')).toHaveAttribute('aria-selected', 'true');
  const live = dialog.getByTestId('creator-live');
  const hamlet = live.locator('[data-testid^="creator-live-thing-"][data-element$=":hamlet"]');
  await hamlet.click();
  const view = live.getByTestId('live-view');
  await expect(view).toHaveAttribute('aria-label', 'Assembled');
  await assembled(view);
  await expect(placedSteps(view).first()).toContainText('the start piece');

  // Looking made nothing.
  await window.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(window.locator('[data-testid^="element-row-"][data-testid$=":hamlet"]')).toHaveCount(
    0,
  );
});

test('Walk in it opens Try it with the assembled structure as the ground', async () => {
  test.setTimeout(150_000);
  const { window } = await launchFixture({ args: WEBGL_ARGS });
  const view = await openView(window, GRID_S7);
  const walkIn = view.getByTestId('assembly-walk-in');
  await expect(walkIn).toHaveText('Walk in it');
  const total = await assembled(view);
  // The lattice of 113 pieces (expectations.json, every start).
  expect(total).toBe(113);
  await expect(walkIn).toBeEnabled();
  await walkIn.click();

  await expect(window.getByTestId('tryit-view')).toBeVisible();
  const state = window.getByTestId('tryit-state');
  await expect(state).toHaveAttribute('data-ground', 'structure', { timeout: 60_000 });
  await expect
    .poll(async () => Number(await state.getAttribute('data-blocks')), { timeout: 30_000 })
    .toBeGreaterThan(0);
  const log = window.getByTestId('tryit-log');
  await expect(log).toContainText(
    `Grid s7 is the ground: ${total} pieces assembled from its start pool, the start piece in the middle.`,
  );
  const shown = /(\d+) of (\d+) pieces shown \((\d+) cut at the edge\)\./.exec(
    (await log.textContent()) ?? '',
  );
  expect(shown, 'no "N of M pieces shown" line').not.toBeNull();
  expect(Number(shown?.[2])).toBe(total);
  expect(Number(shown?.[1])).toBeGreaterThan(0);
  expect(Number(shown?.[1])).toBeLessThan(total);

  // Change ground lists the same structure under "Put together from your pools:".
  await window.getByTestId('tryit-ground-change').click();
  const grounds = window.getByTestId('tryit-grounds');
  await expect(grounds).toBeVisible();
  await grounds.getByTestId('tryit-ground-structure').click();
  await expect(grounds).toContainText('Put together from your pools:');
  const pick = grounds.locator(`[data-testid="tryit-structure-jigsaw"][data-id="${GRID_S7}"]`);
  await pick.check();
  await expect(pick).toBeChecked();
  await expect(grounds.getByTestId('tryit-structure-jigsaw-line')).toBeVisible();
  await grounds.getByTestId('tryit-ground-apply').click();
  const confirm = grounds.getByTestId('tryit-ground-confirm-yes');
  await expect
    .poll(async () => (await confirm.isVisible()) || !(await grounds.isVisible()), {
      timeout: 30_000,
    })
    .toBe(true);
  if (await confirm.isVisible()) await confirm.click();
  await expect(grounds).toBeHidden({ timeout: 30_000 });
  await expect(state).toHaveAttribute('data-ground', 'structure');
});
