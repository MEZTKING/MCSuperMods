/**
 * My templates end to end (ADR 0161 D4, D5; started by B1460, extended by B1461 and B1462), over
 * a copy of the library's Simple block starter (`examples/starters/simple-block`), MSM's own
 * made-up mod. The template is made by this spec from the starter's own block, model and picture
 * (placeholders in its names), saved as a `.zip` as a file from an issue would be. Nothing
 * reaches the network: main writes the shared file and the address it would open goes to
 * `opened-links.txt` (B1456's e2e opener).
 *
 * 1. Settings > **Templates**: none yet; **Open a template…** reads the `.zip` from main's picker
 *    and shows its card headed "Not checked by MCSuperMods" (what it adds, works on, the
 *    maker, the licence); **Keep it** puts it in My templates ("Opened from a file").
 * 2. The same `.zip` brought in through **Bring in a pack or mod…** is handed to the card, which
 *    says it is kept already.
 * 3. The Add dialog's **My templates** at the top; Create adds it under the name typed
 *    ("Topaz tiles"): the block and its model with the mod's names, and a sentence.
 * 4. **Share it…** writes `<id>-<version>.zip` and says to drag it into the form; the address
 *    names the form, the title, the sentence and the licence; no request is made.
 * 5. **Save as a file…** writes `<id>-<version>.msmtemplate`, the package as kept.
 *
 * 2b. **File > Open a template…** opens the same file's card, kept already (B1460b).
 *
 * Still to come (B1462): made here by Save as a template… (B1459) and a `.msmtemplate` dropped on
 * the window (a dropped file needs a path on disk, which a page-made `File` has not).
 */

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { elementCounts, type TemplateManifest, templateEntries } from '@msm/core/template';
import { createZipBytes } from '@msm/exporters';
import { expect, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, openAddDialog, toolbarMenu } from './fixtures';
import { watchNetwork } from './search-helpers';

const NS = 'msm_starter';
const SIMPLE_BLOCK = join(appDir, '..', 'examples', 'starters', 'simple-block');
const ID = 'msmtests.ruby-tiles';
const VERSION = '1.0.0';
const TITLE = 'Ruby tiles';
const SENTENCE = 'A block of ruby tiles with its model and picture.';

/** The template's `.zip`: the starter's block, model and picture with placeholders. */
function templateZip(): Uint8Array {
  const picture = new Uint8Array(
    readFileSync(join(SIMPLE_BLOCK, 'assets', NS, 'textures', 'block', 'ruby_tiles.png')),
  );
  const elements = [
    {
      id: '{{namespace}}:{{name}}' as never,
      kind: 'msm:block',
      data: {
        components: { 'msm:breakable': { hardness: 1.5, resistance: 1.5, tool: 'pickaxe' } },
        format: 1,
        item: { creative_tab: 'minecraft:building_blocks' },
        loot: 'self',
        model: '{{namespace}}:block/{{name}}',
        sound_type: 'stone',
      },
    },
    {
      id: '{{namespace}}:block/{{name}}' as never,
      kind: 'minecraft:model',
      data: {
        parent: 'minecraft:block/cube_all',
        textures: { all: '{{namespace}}:block/{{name}}' },
      },
    },
  ];
  const manifest: TemplateManifest = {
    formatVersion: 1,
    id: ID,
    title: TITLE,
    description: SENTENCE,
    category: 'Blocks',
    version: VERSION,
    author: 'MSM tests',
    licence: 'CC-BY-4.0',
    madeWith: '1.5.41',
    targets: ['mc-26.4'],
    editions: ['java'],
    plugins: {},
    elements: elementCounts(elements),
    hasScripts: false,
  };
  const entries = templateEntries(
    {
      elements,
      assets: [{ namespace: '{{namespace}}', path: 'textures/block/{{name}}.png', bytes: picture }],
    },
    manifest,
    picture,
  );
  return createZipBytes(entries.map((entry) => ({ path: entry.path, data: entry.bytes })));
}

async function openTemplatesPage(window: Page) {
  await toolbarMenu(window, 'toolbar-settings');
  const settings = window.getByTestId('settings-dialog');
  await expect(settings).toBeVisible();
  await settings.getByTestId('settings-page-templates').click();
  const page = settings.getByTestId('settings-templates');
  await expect(page).toBeVisible();
  return { settings, page };
}

let base = '';
let launched: LaunchedApp | null = null;

test.afterEach(async () => {
  await launched?.close();
  launched = null;
  if (base !== '') rmSync(base, { recursive: true, force: true });
  base = '';
});

test('My templates: opened from a file and kept, through Bring in, added, shared as a file, saved as a file', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-templates-'));
  const folders = {
    projectDir: join(base, NS),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  for (const dir of [folders.outDir, folders.msmHome]) mkdirSync(dir, { recursive: true });
  cpSync(SIMPLE_BLOCK, folders.projectDir, { recursive: true });
  const zip = join(base, `${ID}-${VERSION}.zip`);
  const bytes = templateZip();
  writeFileSync(zip, bytes);

  launched = await launchApp({ reuse: folders, pickFiles: [zip] });
  const { window } = launched;
  const network = await watchNetwork(launched.app);
  const pageErrors: string[] = [];
  window.on('pageerror', (error) => pageErrors.push(error.message));
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${NS}:ruby_tiles`)).toBeVisible({
    timeout: 30_000,
  });

  // 1. Settings > Templates: Open a template… and Keep it. -------------------------------------
  let { settings, page } = await openTemplatesPage(window);
  await expect(page.getByTestId('settings-templates-none')).toBeVisible();
  await page.getByTestId('settings-templates-open').click();
  let card = window.getByTestId('open-template');
  await expect(card.getByTestId('open-template-heading')).toHaveText('Not checked by MCSuperMods');
  await expect(card.getByTestId('open-template-card-title')).toHaveText(TITLE);
  await expect(card.getByTestId('open-template-card-adds')).toContainText('1 block');
  await expect(card.getByTestId('open-template-card-adds')).toContainText('1 model');
  await expect(card.getByTestId('open-template-card-works-on')).toContainText('Java');
  await expect(card.getByTestId('open-template-card-by')).toHaveText('Made by MSM tests');
  await expect(card.getByTestId('open-template-card-licence')).toContainText('CC BY 4.0');
  await card.getByTestId('open-template-submit').click();
  await expect(card.getByTestId('open-template-kept')).toHaveText('It is in My templates now.');
  await card.getByTestId('open-template-submit').click();
  await expect(card).toBeHidden();
  await expect(page.getByTestId('settings-template-0')).toContainText(TITLE);
  await expect(page.getByTestId('settings-template-0')).toContainText('Opened from a file');
  await window.keyboard.press('Escape');
  await expect(settings).toBeHidden();

  // 2. The same .zip through Bring in: handed to the card, kept already. -----------------------
  // The palette's Bring in a pack or mod from a file… opens the dialog on main's picker.
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const box = window.getByTestId('command-palette');
  await expect(box).toBeVisible();
  await box.getByTestId('command-palette-input').fill('bring in a pack or mod from a file');
  await box.getByTestId('command-bringInFile').click();
  await expect(box).toBeHidden();
  const bringIn = window.getByTestId('bring-in-dialog');
  card = window.getByTestId('open-template');
  await expect(card.getByTestId('open-template-kept')).toHaveText(
    'This version is in My templates already.',
    { timeout: 30_000 },
  );
  await expect(bringIn).toBeHidden();
  await card.getByTestId('open-template-submit').click();
  await expect(card).toBeHidden();

  // 2b. File > Open a template… (B1460b): the same file, kept already. -----------------------
  await launched.app.evaluate(({ Menu, BrowserWindow }) => {
    const file = Menu.getApplicationMenu()?.items.find((entry) => entry.label === 'File');
    const entry = file?.submenu?.items.find((item) => item.label === 'Open a template…');
    if (entry === undefined) throw new Error('File > Open a template… is missing.');
    entry.click(undefined, BrowserWindow.getAllWindows()[0], undefined);
  });
  await expect(card.getByTestId('open-template-kept')).toHaveText(
    'This version is in My templates already.',
    { timeout: 30_000 },
  );
  await card.getByTestId('open-template-submit').click();
  await expect(card).toBeHidden();

  // 3. The Add dialog's My templates: Create adds it under the name typed. --------------------
  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  await expect(add).toBeVisible();
  const group = add.getByTestId('template-group-my-templates');
  await expect(group).toBeVisible();
  await group.getByTestId(`my-template-${ID}`).check();
  await add.getByTestId('new-element-name').fill('Topaz tiles');
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden({ timeout: 30_000 });
  await expect(window.getByTestId(`element-row-${NS}:topaz_tiles`)).toBeVisible();
  await expect(window.getByTestId('status-toast-text')).toContainText(
    'Added Ruby tiles: 2 things.',
  );

  // 4. Share it…: the .zip, the sentence, the address; no request. -----------------------------
  ({ settings, page } = await openTemplatesPage(window));
  await page.getByTestId('settings-template-share-0').click();
  await expect(page.getByTestId('settings-template-said-0')).toContainText(
    'Drag the file MCSuperMods just saved into the form and press Submit.',
  );
  const shared = join(folders.outDir, `${ID}-${VERSION}.zip`);
  expect(new Uint8Array(readFileSync(shared))).toEqual(bytes);
  const links = readFileSync(join(folders.outDir, 'opened-links.txt'), 'utf8').trim().split('\n');
  expect(links).toHaveLength(1);
  const address = new URL(links[0] as string);
  expect(address.searchParams.get('template')).toBe('share-a-template.yml');
  expect(address.searchParams.get('title')).toBe(TITLE);
  expect(address.searchParams.get('description')).toBe(SENTENCE);
  expect(address.searchParams.get('licence')).toBe('CC-BY-4.0');

  // 5. Save as a file…: the package as kept. ---------------------------------------------------
  await page.getByTestId('settings-template-save-0').click();
  await expect(page.getByTestId('settings-template-said-0')).toContainText('.msmtemplate');
  expect(
    new Uint8Array(readFileSync(join(folders.outDir, `${ID}-${VERSION}.msmtemplate`))),
  ).toEqual(bytes);
  await window.keyboard.press('Escape');
  await expect(settings).toBeHidden();

  expect((await network()).filter((url) => /github|githubusercontent/.test(url))).toEqual([]);
  expect(pageErrors).toEqual([]);
});
