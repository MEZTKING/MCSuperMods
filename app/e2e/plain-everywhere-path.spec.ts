/**
 * Plain everywhere (ADR 0148; plan B1204), with every More options closed as people first see
 * them (`moreOptions: 'closed'`). The default views are checked by the rule of the unit sweeps
 * (`test/components/plain-sweep.ts`): every readable string (text, an input's value, a
 * placeholder, title, aria-label or alt) through the AI words' `forbiddenIn`, so no id, kind id
 * or forbidden word shows.
 *
 * 1. A copy of `examples/all-kinds`: **Add to your mod** asks only for a name ("Ruby block"); the
 *    namespace and the id made from the name wait under its More options, and a second "Ruby
 *    block" is numbered (ADR 0148 D3, B1198). A biome, a recipe, a structure and an advancement
 *    (a kind with no Studio, its schema form in words: D2, B1195) open plain (D1: B1193, B1194,
 *    B1197); then each More options shows the ids, and an id is edited there: the recipe's result
 *    and the advancement's icon by their id fields, the biome and the structure by **Change id…**
 *    in their Name. The Rule book opens plain (B1199).
 * 2. A wolf sound variant (D5, B1201) naming the mod's own sound: its preview plays it from the
 *    grown-up set's **Play** (the page's audio out faked, as in `live-views-looks-path`).
 */

import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { forbiddenIn } from '../src/renderer/src/components/ai/ai-words';
import {
  appDir,
  fakeAudioOut,
  type LaunchedApp,
  launchApp,
  openAddDialog,
  openMoreOptions,
  outputDir,
  playedSounds,
  toolbarMenu,
} from './fixtures';
import { oggVorbis } from './ogg';

/** One readable string of a surface and the nearest test id around it. */
interface Readable {
  text: string;
  at: string;
}

/** A clock time or a ratio (`1:30`, `8:00`): not an id, though `forbiddenIn` matches it. */
const DIGITS_ONLY = /^\d+:\d+(?:\.\d+)?$/;
/** "api" as a word of its own, not inside one ("Lapis", "rapid"). */
const API_WORD = /\bapi\b/i;

/** The few DOM shapes the page function reads (the e2e project has no DOM types). */
interface PageNode {
  textContent: string | null;
  parentElement: PageElement | null;
}
interface PageElement extends PageNode {
  tagName: string;
  type?: string;
  value?: string;
  closest(selector: string): PageElement | null;
  getAttribute(name: string): string | null;
  querySelectorAll(selector: string): Iterable<PageElement>;
}
interface PageDocument {
  createTreeWalker(root: unknown, show: number): { nextNode(): PageNode | null };
}

/** Every readable string under an element, with the nearest test id (run in the page). */
function readableStrings(root: unknown): Readable[] {
  const element = root as PageElement;
  const out: Readable[] = [];
  const placeOf = (node: PageElement | null): string =>
    node?.closest('[data-testid]')?.getAttribute('data-testid') ?? '?';
  const page = globalThis as unknown as { document: PageDocument };
  // NodeFilter.SHOW_TEXT.
  const walker = page.document.createTreeWalker(element, 4);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.parentElement?.closest('style, script') != null) continue;
    const text = node.textContent?.trim() ?? '';
    if (text !== '') out.push({ text, at: placeOf(node.parentElement) });
  }
  for (const child of element.querySelectorAll('*')) {
    for (const attribute of ['placeholder', 'title', 'aria-label', 'alt']) {
      const value = child.getAttribute(attribute);
      if (value !== null && value.trim() !== '') out.push({ text: value, at: placeOf(child) });
    }
    const typed =
      (child.tagName === 'INPUT' && ['text', 'search'].includes(child.type ?? '')) ||
      child.tagName === 'TEXTAREA';
    const value = child.value ?? '';
    if (typed && value.trim() !== '') out.push({ text: value, at: placeOf(child) });
  }
  return out;
}

/**
 * The plain-words leaks of a surface by the rule of the unit sweeps (`test/components/
 * plain-sweep.ts`, ADR 0130 D2): every readable string under `root` (text, an input's value, a
 * placeholder, title, aria-label or alt) run through the AI words' `forbiddenIn`. Each leak reads
 * `[<test id>] <hits> in "<text>"`; an empty list means the surface is plain.
 */
async function plainLeaks(root: Locator): Promise<string[]> {
  const readable = await root.evaluate(readableStrings);
  return readable
    .map((entry) => ({
      ...entry,
      found: forbiddenIn(entry.text).filter(
        (hit) => !DIGITS_ONLY.test(hit) && (hit !== 'api' || API_WORD.test(entry.text)),
      ),
    }))
    .filter((entry) => entry.found.length > 0)
    .map((entry) => `[${entry.at}] ${entry.found.join(', ')} in "${entry.text.slice(0, 160)}"`);
}

const NS = 'msm_examples';

let base: string | undefined;
let launched: LaunchedApp | undefined;

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

/** Launches the app over the project files in `projectDir` and opens it. */
async function launchProject(projectDir: string, first: string): Promise<Page> {
  if (base === undefined) throw new Error('No base folder');
  launched = await launchApp({
    reuse: { projectDir, outDir: join(base, 'out'), msmHome: join(base, 'msm-home') },
    moreOptions: 'closed',
  });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${first}`)).toBeVisible({ timeout: 30_000 });
  return window;
}

/**
 * Selects an element in the list (clicked until it is the selected one: a click while the list
 * settles after opening can be lost, B616) and waits for `studio` in the editor.
 */
async function openElement(window: Page, id: string, studio: string): Promise<Locator> {
  const row = window.getByTestId(`element-row-${id}`).first();
  await row.scrollIntoViewIfNeeded();
  await expect(async () => {
    await row.click();
    await expect(row).toHaveAttribute('aria-current', 'true', { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  const editor = window.getByTestId('editor-form');
  await expect(editor.getByTestId(studio).first()).toBeVisible({ timeout: 30_000 });
  return editor;
}

/** The More options of `key` is closed, then the surface is plain. */
async function expectPlainDefault(editor: Locator, keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    await expect(editor.getByTestId(`more-options-${key}`)).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  }
  expect(await plainLeaks(editor)).toEqual([]);
}

/** **Change id…** in the Name section's More options, to `next`. */
async function changeId(window: Page, editor: Locator, from: string, next: string): Promise<void> {
  await openMoreOptions(editor, 'thing-name');
  await expect(editor.getByTestId('element-id')).toHaveText(from);
  await editor.getByTestId('thing-change-id').click();
  const rename = window.getByTestId('rename-dialog');
  await expect(rename).toBeVisible();
  await rename.getByTestId('rename-input').fill(next);
  await rename.getByTestId('rename-dialog-submit').click();
  await expect(rename).toBeHidden();
  await expect(window.getByTestId(`element-row-${next}`)).toBeVisible();
  await expect(window.getByTestId(`element-row-${from}`)).toHaveCount(0);
}

/** Types a new id into an id field of an open More options and leaves the field. */
async function editId(field: Locator, value: string): Promise<void> {
  await field.fill(value);
  await field.press('Tab');
  await expect(field).toHaveValue(value);
}

test('plain everywhere: Add by a name, four Studios plain with their ids under More options, the Rule book', async () => {
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-plain-everywhere-'));
  mkdirSync(outputDir, { recursive: true });
  const projectDir = join(base, 'project');
  cpSync(join(appDir, '..', 'examples', 'all-kinds'), projectDir, { recursive: true });
  const window = await launchProject(projectDir, `${NS}:quiet_meadow`);

  // Add asks only for a name. ------------------------------------------------------------------
  const addRuby = async (): Promise<void> => {
    await openAddDialog(window);
    const add = window.getByTestId('new-element-dialog');
    await expect(add).toBeVisible();
    await expect(add).toContainText('Add to your mod');
    await add.getByTestId('new-element-filter').fill('simple block');
    await add.getByTestId('template-msm_block_simple').check();
    const name = add.getByTestId('new-element-name');
    await expect(name).toHaveAttribute('placeholder', 'Ruby block');
    await name.fill('Ruby block');
    // The id and the namespace wait under More options.
    await expect(add.getByTestId('more-options-new-element')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(add.getByTestId('new-element-id-field')).toBeHidden();
    await expect(add.getByTestId('new-element-namespace')).toBeHidden();
    expect(await plainLeaks(add.getByTestId('kind-picker'))).toEqual([]);
    expect(forbiddenIn(await name.inputValue())).toEqual([]);
    await add.getByTestId('new-element-dialog-submit').click();
    await expect(add).toBeHidden();
  };
  await addRuby();
  await expect(window.getByTestId(`element-row-${NS}:ruby_block`)).toBeVisible();
  await expect(window.getByTestId('thing-name-text')).toHaveText('Ruby block');
  // A second "Ruby block": the id made from the name is numbered; More options shows it.
  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  await add.getByTestId('new-element-filter').fill('simple block');
  await add.getByTestId('template-msm_block_simple').check();
  await add.getByTestId('new-element-name').fill('Ruby block');
  await add.getByTestId('more-options-new-element').click();
  await expect(add.getByTestId('new-element-namespace')).toHaveValue(NS);
  await expect(add.getByTestId('new-element-id-field')).toHaveValue('ruby_block_2');
  await expect(add.getByTestId('new-element-id')).toHaveText(`Creates ${NS}:ruby_block_2`);
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();
  await expect(window.getByTestId(`element-row-${NS}:ruby_block_2`)).toBeVisible();

  // Four Studios plain by default. --------------------------------------------------------------
  let editor = await openElement(window, `${NS}:quiet_meadow`, 'biome-studio');
  await expect(editor.getByTestId('biome-map')).toBeVisible();
  await expectPlainDefault(editor, ['biome-carvers', 'thing-name', 'every-setting']);

  editor = await openElement(window, `${NS}:lucky_lantern`, 'recipe-studio');
  await expect(editor.getByTestId('recipe-result-plain')).toHaveText('Lantern');
  await expectPlainDefault(editor, ['recipe-result', 'recipe-book-section']);

  editor = await openElement(window, `${NS}:stone_well`, 'structure-studio');
  await expectPlainDefault(editor, ['structure-made-of', 'structure-jigsaws']);

  // A kind with no Studio: the schema form in words, its ids in each field's More options.
  editor = await openElement(window, `${NS}:adventure/far_traveller`, 'schema-form');
  await expect(editor).toContainText('Filled map');
  await expectPlainDefault(editor, ['field/parent', 'field/display/icon/id']);

  // The Rule book.
  editor = await openElement(window, `${NS}:lucky_block_rules`, 'rule-book-studio');
  await expect(editor.getByTestId('rule-card').first()).toBeVisible();
  expect(await plainLeaks(editor)).toEqual([]);
  await window.screenshot({ path: join(outputDir, 'plain-everywhere-path-rules.png') });

  // More options open: the ids are there, and one is edited. ---------------------------------
  editor = await openElement(window, `${NS}:lucky_lantern`, 'recipe-studio');
  await openMoreOptions(editor, 'recipe-result');
  const result = editor.getByTestId('recipe-result');
  await expect(result).toHaveValue('minecraft:lantern');
  // The sweep sees the id once its More options is open.
  expect((await plainLeaks(editor)).join('\n')).toContain('minecraft:lantern');
  await editId(result, 'minecraft:soul_lantern');
  await expect(editor.getByTestId('recipe-result-plain')).toHaveText('Soul lantern');

  editor = await openElement(window, `${NS}:adventure/far_traveller`, 'schema-form');
  await openMoreOptions(editor, 'field/display/icon/id');
  const icon = editor.getByTestId('more-options-field/display/icon/id-content').locator('input');
  await expect(icon).toHaveValue('minecraft:filled_map');
  await editId(icon, 'minecraft:compass');
  await expect(editor.getByTestId('more-options-field/display/icon/id')).toBeVisible();
  await expect(editor).not.toContainText('Filled map');

  editor = await openElement(window, `${NS}:stone_well`, 'structure-studio');
  await openMoreOptions(editor, 'structure-made-of');
  await expect(editor.getByTestId('structure-palette')).toContainText('Cobblestone');
  await expect(editor.getByTestId('structure-palette-ids')).toContainText('minecraft:cobblestone');
  await changeId(window, editor, `${NS}:stone_well`, `${NS}:old_well`);

  editor = await openElement(window, `${NS}:quiet_meadow`, 'biome-studio');
  await openMoreOptions(editor, 'biome-carvers');
  await expect(
    editor.getByTestId('more-options-biome-carvers-content').locator('input').first(),
  ).toHaveValue('minecraft:cave');
  await changeId(window, editor, `${NS}:quiet_meadow`, `${NS}:calm_meadow`);
  await window.screenshot({ path: join(outputDir, 'plain-everywhere-path.png') });
});

test('plain everywhere: a wolf sound variant plays its sound from its preview', async () => {
  test.setTimeout(120_000);
  base = mkdtempSync(join(tmpdir(), 'msm-plain-wolf-'));
  const ns = 'wolf_demo';
  const projectDir = join(base, ns);
  const element = (id: string, kind: string, data: unknown) => ({
    data,
    formatVersion: 1,
    id: `${ns}:${id}`,
    kind,
    meta: { createdAt: '2026-12-10T00:00:00.000Z' },
  });
  const howl = `${ns}:entity.howl`;
  const set = {
    ambient_sound: howl,
    death_sound: howl,
    growl_sound: howl,
    hurt_sound: howl,
    pant_sound: howl,
    step_sound: howl,
    whine_sound: howl,
  };
  const files: Record<string, unknown> = {
    'msm.project.json': {
      formatVersion: 1,
      name: 'Wolf Sounds',
      namespaces: ['minecraft', ns],
      plugins: ['msm.resourcepack', 'msm.datapack'],
      settings: {},
      targets: ['mc-26.3'],
    },
    [`content/${ns}/sounds/sounds.json`]: element('sounds', 'minecraft:sounds', {
      'entity.howl': { sounds: [`${ns}:howl`], subtitle: 'Howling' },
    }),
    [`content/${ns}/wolf_sound_variant/night_wolf.json`]: element(
      'night_wolf',
      'minecraft:wolf_sound_variant',
      { adult_sounds: set, baby_sounds: set },
    ),
    [`assets/${ns}/sounds/howl.ogg`]: oggVorbis(2, 1),
  };
  for (const [path, contents] of Object.entries(files)) {
    const file = join(projectDir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      Buffer.isBuffer(contents) ? contents : `${JSON.stringify(contents, null, 2)}\n`,
    );
  }
  const window = await launchProject(projectDir, `${ns}:night_wolf`);
  await fakeAudioOut(window);
  const row = window.getByTestId(`element-row-${ns}:night_wolf`);
  await expect(row).toHaveAccessibleName(/Night wolf/);
  await expect(async () => {
    await row.click();
    await expect(row).toHaveAttribute('aria-current', 'true', { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  const view = window
    .getByTestId('editor-preview')
    .getByTestId('live-view')
    .and(window.getByLabel('Wolf voice', { exact: true }))
    .first();
  await expect(view).toBeVisible({ timeout: 30_000 });
  await expect(view.getByTestId('sound-variant-words')).toContainText('14 sounds');
  expect(await plainLeaks(view)).toEqual([]);
  const play = view.getByTestId('sound-variant-play-adult_sounds-growl_sound');
  await expect(play).toHaveAttribute('data-state', 'idle');
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => (await playedSounds(window)).length).toBe(1);
  expect((await playedSounds(window))[0]?.seconds).toBeCloseTo(2, 3);
  await play.click();
  await expect(play).toHaveAttribute('data-state', 'idle');
  await expect(view.getByTestId('sound-variant-picked')).toBeVisible();
});
