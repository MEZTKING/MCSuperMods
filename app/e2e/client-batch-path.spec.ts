/**
 * The client batch path (ADR 0142; brief B1016), in blank projects:
 *
 * 1. Screens, held items and the exports: the Creator flow "Machine" with **Give it its own
 *    screen** makes the grinder and its screen; the Block Studio's Inventory shows a small copy of
 *    the screen. In the Screen Studio (and the preview panel's screen view) a slot is chosen,
 *    removed, put back with **Add a row of slots** and moved one slot to the right by keyboard;
 *    **Run it** fills sample items and runs the machine a second at a time until it has made
 *    something. A pedestal from its template shows its item (**What it shows**). The flow "Custom
 *    mob" makes a biped; its **Held items** get the arm bone and a bow, and the preview offers
 *    **Aiming**. The Fabric mod jar holds the screen, the display and the held items; the vanilla
 *    data pack lists `blocks-items.screen-needs-jar`, `blocks-items.display-needs-jar` and
 *    `entities.client-needs-jar` under "Last export".
 * 2. Each remaining live view of ADR 0142 D14 once, on things made from the client batch's
 *    templates: the crusher's recipe picture with its byproduct, the chest whose lid plays
 *    **Open**, a mob whose variant has its own model (the preview names that model) and size,
 *    a fluid's **Under the surface**, a wand's **Particles in the hand**, a throwable's
 *    **Trail**, a mob's **Particles** and a portal's **Overlay**.
 *
 * Try it's side of these views (the project's screen where a container opens, displays, fog,
 * held items and emitters in the world) needs a WebGL world and is covered by the unit tests of
 * B1011; `tryit-path` drives Try it itself.
 */

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openAddDialog,
  openCreator,
  openDockTab,
  openExport,
  outputDir,
  toast,
} from './fixtures';

/** The project folder name; a blank project's namespace is derived from it. */
const NAMESPACE = 'clients';
const id = (path: string) => `${NAMESPACE}:${path}`;

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

function readZip(path: string): Record<string, Uint8Array> {
  return unzipSync(new Uint8Array(readFileSync(path)));
}

function isCompleteZip(path: string): boolean {
  try {
    readZip(path);
    return true;
  } catch {
    return false;
  }
}

/** Waits for one new complete file with `extension` in `dir`, and reads it. */
async function newZip(
  dir: string,
  extension: string,
): Promise<{ name: string; files: Record<string, Uint8Array> }> {
  let name = '';
  await expect
    .poll(
      () => {
        name = readdirSync(dir).find((entry) => entry.endsWith(extension)) ?? '';
        return name !== '' && isCompleteZip(join(dir, name));
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  return { name, files: readZip(join(dir, name)) };
}

/** A JSON file of an exported zip. */
function zipJson<T>(files: Record<string, Uint8Array>, path: string): T {
  const bytes = files[path];
  if (bytes === undefined) throw new Error(`${path} is missing from the export.`);
  return JSON.parse(strFromU8(bytes)) as T;
}

/** Opens a new blank project in a fresh launch, with the project folder named `NAMESPACE`. */
async function blankProject(prefix: string) {
  base = mkdtempSync(join(tmpdir(), prefix));
  const folders = {
    projectDir: join(base, NAMESPACE),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  const launched = await launchApp({ reuse: folders });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${id('pack')}`)).toBeVisible();
  return { window, folders };
}

/** Opens the Creator and picks `flowId` from `group`. */
async function openFlow(window: Page, group: string, flowId: string): Promise<Locator> {
  await openCreator(window);
  const dialog = window.getByTestId('creator-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId(`creator-group-${group}`).getByTestId(`creator-flow-${flowId}`).click();
  return dialog;
}

/** Creates the open Creator flow and waits for its toast. */
async function createFlow(window: Page, dialog: Locator, title: string): Promise<void> {
  await dialog.getByTestId('creator-create').click();
  await expect(dialog).toBeHidden();
  await expect(
    toast(window).filter({
      hasText: new RegExp(`^Create ${title}: \\d+ element\\(s\\) and file\\(s\\) changed`),
    }),
  ).toBeVisible();
}

/** Adds an element from template `template` with the name `name` (Add dialog). */
async function fromTemplate(
  window: Page,
  filter: string,
  template: string,
  name: string,
): Promise<void> {
  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  await expect(add).toBeVisible();
  await add.getByTestId('new-element-filter').fill(filter);
  const choice = add.getByTestId(`template-${template}`);
  await expect(choice).toBeVisible();
  await choice.check();
  await expect(add.getByTestId('new-element-namespace')).toHaveValue(NAMESPACE);
  await add.getByTestId('new-element-name').fill(name);
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();
  await expect(window.getByTestId(`element-row-${id(name)}`)).toBeVisible();
}

/** Opens the element `path` from the element list. */
async function openElement(window: Page, path: string): Promise<void> {
  await window.getByTestId(`element-row-${id(path)}`).click();
}

/** Types `value` into an id field and commits it with Enter. */
async function commitId(field: Locator, value: string): Promise<void> {
  await field.fill(value);
  await field.press('Enter');
  await expect(field).toHaveValue(value);
}

/** Saves the project and waits for the footer's "Saved". */
async function save(window: Page): Promise<void> {
  const footer = window.locator('footer');
  await expect(footer.getByText('Not saved yet', { exact: true })).toBeVisible();
  await window.getByTestId('toolbar-save').click();
  await expect(footer.getByText('Saved', { exact: true })).toBeVisible();
}

/** The `data` of a saved element file in the project folder. */
function savedData(projectDir: string, folder: string, path: string): Record<string, unknown> {
  const file = join(projectDir, 'content', NAMESPACE, folder, `${path}.json`);
  return (JSON.parse(readFileSync(file, 'utf8')) as { data: Record<string, unknown> }).data;
}

test('client batch: an own screen with Run it, a pedestal, a mob with a bow, the exports', async () => {
  test.setTimeout(240_000);
  const { window, folders } = await blankProject('msm-client-batch-');

  // The Machine flow with its own screen. ------------------------------------------------
  const machine = await openFlow(window, 'blocks', 'machine');
  const ownScreen = machine.getByTestId('param-own_screen');
  await expect(ownScreen).not.toBeChecked();
  await ownScreen.check();
  await createFlow(window, machine, 'Machine');
  await expect(window.getByTestId(`element-row-${id('grinder_screen')}`)).toBeVisible();

  // The Block Studio's Inventory: the screen picked and its small copy.
  await openElement(window, 'grinder');
  const block = window.getByTestId('block-studio');
  await expect(block).toBeVisible();
  const inventory = block.getByTestId('block-inventory');
  await expect(inventory).toBeVisible();
  await expect(inventory.getByTestId('block-machine-screen-copy')).toBeVisible();

  // The Screen Studio and the preview panel's screen view.
  await openElement(window, 'grinder_screen');
  const studio = window.getByTestId('screen-studio');
  await expect(studio).toBeVisible();
  await expect(window.getByTestId('editor-preview').getByTestId('screen-view')).toBeVisible();
  const count = studio.getByTestId('screen-slot-count');
  await expect(count).toHaveText(/^3 slots/);
  const drawing = studio.getByTestId('screen-drawing');
  // Choose the input slot and remove it.
  const first = drawing.getByTestId('screen-drawing-slot-0');
  await expect(first).toHaveAttribute('data-role', 'input');
  await first.focus();
  await first.press('Enter');
  await expect(studio.getByTestId('screen-slot-chosen')).toBeVisible();
  await studio.getByTestId('screen-slot-remove').click();
  await expect(count).toHaveText(/^2 slots/);
  // Add a row puts the block's free slot back, with the machine's role there.
  await studio.getByTestId('screen-add-row').click();
  await expect(count).toHaveText(/^3 slots/);
  const placed = drawing.getByTestId('screen-drawing-slot-2');
  await expect(placed).toHaveAttribute('data-index', '0');
  await expect(placed).toHaveAttribute('data-role', 'input');
  // Move it one slot to the right by keyboard.
  const x = Number(await placed.getAttribute('data-x'));
  await placed.focus();
  await placed.press('Shift+ArrowRight');
  await expect(drawing.getByTestId('screen-drawing-slot-2')).toHaveAttribute(
    'data-x',
    String(x + 18),
  );

  // Run it: sample items in the player's inventory, the first recipe's input and the coal
  // shift-clicked into the machine, then a second at a time until it has made something.
  const runIt = studio.getByTestId('screen-run-it');
  await runIt.getByTestId('screen-run-start').click();
  const status = runIt.getByTestId('screen-run-status');
  await expect(status).toHaveText('Waiting. Made 0 times.');
  const moves = runIt.getByTestId('screen-run-moves');
  await moves.getByRole('button', { name: /^Move \d+ Cobblestone from the player/ }).click();
  await moves.getByRole('button', { name: /^Move \d+ Coal from the player/ }).click();
  await expect
    .poll(
      async () => {
        await runIt.getByTestId('screen-run-second').click();
        return Number(await status.getAttribute('data-made'));
      },
      { timeout: 30_000, intervals: [50] },
    )
    .toBeGreaterThan(0);
  await expect(status).toContainText(/Made [1-9]/);
  await runIt.getByTestId('screen-run-stop').click();
  await expect(status).toHaveCount(0);
  await save(window);
  const screen = savedData(folders.projectDir, 'screen', 'grinder_screen') as {
    slots: { index: number; role: string; x: number; y: number }[];
  };
  expect(screen.slots).toHaveLength(3);
  expect(screen.slots[2]).toMatchObject({ index: 0, role: 'input' });

  // A pedestal that shows its item. ------------------------------------------------------
  await fromTemplate(window, 'pedestal', 'msm_block_pedestal', 'pedestal');
  const display = block.getByTestId('block-display');
  await expect(display).toBeVisible();
  await expect(display.getByTestId('block-display-on')).toBeChecked();
  await expect(display.getByTestId('block-display-playing')).toHaveText(
    'No model: only the items show.',
  );

  // A biped mob with a bow in its right hand, and Aiming in the preview. -------------------
  const mob = await openFlow(window, 'mobs', 'custom_mob');
  await createFlow(window, mob, 'Custom mob');
  await openElement(window, 'ruby_golem');
  const mobStudio = window.getByTestId('entity-studio');
  await expect(mobStudio).toBeVisible();
  const held = mobStudio.getByTestId('mob-held-items');
  await expect(held).toBeVisible();
  const preview = window.getByTestId('editor-preview');
  await held.getByTestId('mob-hand-right').selectOption('right_arm');
  await expect(held.getByTestId('mob-hand-right')).toHaveValue('right_arm');
  await commitId(held.getByTestId('mob-held-main'), 'minecraft:bow');
  const aiming = preview.getByTestId('preview-entity-aiming');
  await expect(aiming).toBeVisible();
  await aiming.check();
  await expect(aiming).toBeChecked();
  await save(window);
  const golem = savedData(folders.projectDir, 'entity', 'ruby_golem') as {
    components: Record<string, Record<string, unknown>>;
  };
  expect(golem.components['msm:held_items']).toMatchObject({
    main_hand: { id: 'minecraft:bow' },
  });
  expect(golem.components['msm:animated_model']).toMatchObject({
    hands: { right: 'right_arm' },
  });

  // The Fabric mod jar: the screen, the display and the held items. -----------------------
  await openExport(window, 'export-fabric-jar');
  const jarDialog = window.getByTestId('fabric-jar-dialog');
  await expect(jarDialog).toBeVisible();
  // CI's `ci` job builds no runtime jar to nest.
  await jarDialog.getByTestId('exporter-option-separateRuntime').check();
  await jarDialog.getByTestId('fabric-jar-dialog-submit').click();
  await expect(jarDialog).toBeHidden();
  const jar = await newZip(folders.outDir, '.jar');
  const ownScreenFile = zipJson<{ slots: unknown[] }>(
    jar.files,
    `msm/${NAMESPACE}/screen/grinder_screen.json`,
  );
  expect(ownScreenFile.slots).toHaveLength(3);
  const grinder = zipJson<{ components: Record<string, Record<string, unknown>> }>(
    jar.files,
    `msm/${NAMESPACE}/block/grinder.json`,
  );
  expect(grinder.components['msm:machine']?.screen).toBe(id('grinder_screen'));
  const pedestal = zipJson<{ components: Record<string, unknown> }>(
    jar.files,
    `msm/${NAMESPACE}/block/pedestal.json`,
  );
  expect(pedestal.components['msm:display']).toBeDefined();
  const entity = zipJson<{ components: Record<string, unknown> }>(
    jar.files,
    `msm/${NAMESPACE}/entity/ruby_golem.json`,
  );
  expect(entity.components['msm:held_items']).toBeDefined();

  // The vanilla data pack: one info line each for the screen, the display and the held items.
  await openExport(window, 'export-data-zip');
  const data = await newZip(folders.outDir, '.zip');
  expect(Object.keys(data.files).some((name) => name.startsWith('msm/'))).toBe(false);
  await openDockTab(window, 'problems');
  const last = window.getByTestId('export-problems');
  for (const code of [
    'blocks-items.screen-needs-jar',
    'blocks-items.display-needs-jar',
    'entities.client-needs-jar',
  ]) {
    await expect(
      last.locator(`[data-testid="problem-row"][data-code="${code}"]`),
      code,
    ).toHaveCount(1);
  }
  await window.screenshot({ path: join(outputDir, 'client-batch-path-exports.png') });
});

test("client batch: each of ADR 0142 D14's live views once", async () => {
  test.setTimeout(240_000);
  const { window } = await blankProject('msm-client-views-');
  const block = window.getByTestId('block-studio');
  const preview = window.getByTestId('editor-preview');

  // Machine slots and recipes v2: the crusher's byproduct in its recipe picture.
  await fromTemplate(window, 'crusher screen', 'msm_screen_crusher', 'crusher_screen');
  await expect(window.getByTestId('screen-studio')).toBeVisible();
  await fromTemplate(window, 'byproduct', 'msm_block_crusher', 'crusher');
  const inventory = block.getByTestId('block-inventory');
  await expect(inventory).toBeVisible();
  await expect(inventory.getByTestId('block-machine-outputs')).toHaveValue('2');
  await expect(inventory.getByTestId('block-machine-recipe-0-picture-output-1')).toBeVisible();
  await expect(inventory.getByTestId('block-machine-recipe-0-sentence')).toContainText('flint');

  // msm:display with a model: the lid plays Open.
  await fromTemplate(window, 'lid', 'msm_block_lid_chest', 'lid_chest');
  const display = block.getByTestId('block-display');
  await expect(display).toBeVisible();
  const playing = display.getByTestId('block-display-playing');
  await expect(playing).toHaveText('The model stands still.');
  await display.getByTestId('block-display-toggle-open').check();
  await expect(playing).toHaveText('The model plays open.');

  // Variant geometry and scale: the preview switches to the variant's own model.
  await fromTemplate(window, 'three models', 'msm_entity_model_variants', 'shifter');
  const mobStudio = window.getByTestId('entity-studio');
  await expect(mobStudio).toBeVisible();
  const variants = mobStudio.getByTestId('entity-variants');
  await expect(variants.getByTestId('entity-variant-2-geometry')).toHaveValue(
    id('entity/shifter_big'),
  );
  const scale = variants.getByTestId('entity-variant-2-scale');
  await expect(scale).toHaveValue('1.5');
  await scale.fill('2');
  await scale.press('Enter');
  await expect(scale).toHaveValue('2');
  const switcher = preview.getByTestId('preview-entity-variant');
  await expect(switcher).toBeVisible();
  await switcher.selectOption('big');
  await expect(preview.getByTestId('preview-geo-message')).toHaveText(
    `Geo model ${id('entity/shifter_big')} is not in the project.`,
  );

  // A mob's own particles.
  const particles = mobStudio.getByTestId('mob-particles');
  await particles.getByTestId('mob-particles-enabled').check();
  await expect(particles.getByTestId('mob-particles-preview')).toBeVisible();

  // A fluid's own fog: Under the surface.
  await fromTemplate(window, 'fog', 'msm_fluid_foggy', 'bog_water');
  const under = window.getByTestId('fluid-under-surface');
  await expect(under).toBeVisible();
  await expect(under.getByTestId('fluid-fog-on')).toBeChecked();
  await expect(under.getByTestId('fluid-under-surface-picture')).toBeVisible();

  // Particles in the hand, and a thrown item's trail.
  await fromTemplate(window, 'wand', 'msm_item_sparkling_wand', 'sparkling_wand');
  const inHand = window.getByTestId('item-held-particles');
  await expect(inHand.getByTestId('item-held-particles-on')).toBeChecked();
  await expect(inHand.getByTestId('item-held-particles-preview')).toBeVisible();
  await fromTemplate(window, 'trail', 'msm_item_trail_throwable', 'smoke_ball');
  const trail = window.getByTestId('item-trail');
  await expect(trail.getByTestId('item-trail-on')).toBeChecked();
  await expect(trail.getByTestId('item-trail-preview')).toBeVisible();

  // A portal's own overlay over MSM's test picture, with Play beside its sound.
  await fromTemplate(window, 'overlay', 'msm_block_portal_own_overlay', 'sea_portal');
  const overlay = block.getByTestId('portal-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay.getByTestId('portal-overlay-preview')).toBeVisible();
  await expect(overlay.getByTestId('portal-overlay-play')).toBeVisible();
  await window.screenshot({ path: join(outputDir, 'client-batch-path-views.png') });
});
