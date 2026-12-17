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
 * Without the catalogue's key (the first test), the Add dialog's **Get more templates…** says
 * the catalogue is not open yet and nothing is asked of it (B1461).
 *
 * The second test (B1461) is Get more's **Templates** against a local stand-in of the community
 * repository, as `plugins-catalogue-path` does for plugins: the spec serves `templates/index.json`,
 * its signature, the card's picture and the packages over HTTPS on 127.0.0.1 with the test-only
 * certificate for `plugin.test` (`e2e/assets/catalogue/`), signs the index with an Ed25519 key
 * pair made for this run, and points the app at it with `MSM_E2E_CATALOGUE`'s `templatesBaseUrl`.
 *
 * 6. Settings > Plugins > **Get more** > **Templates**: the card (picture, what it adds, works
 *    on, the maker; no Bedrock line from an index without the count); its page downloads the
 *    package and **See it** shows it within 2 s of the package's last byte (B1503).
 * 7. **Add to my mod**: kept in My templates, the name asked, added to the mod.
 * 7b. The Templates tab again, from the index main keeps: its cards within 1 s, nothing asked
 *    of the stand-in (B1503).
 * 8. The catalogue lists 1.1.0: **Update ready** and what changed, and its index's Bedrock count
 *    in words: "On Bedrock, 1 of its 2 things are left out." (B1503).
 * 9. The catalogue recalls it: "Turned off by MCSuperMods" with the reason.
 *
 * The third test (B1462) is a template made here and used in another mod:
 *
 * 10. The block's row menu's **Save as a template…** gathers it with its model and picture and
 *     offers its recipe unticked; ticked, the recipe goes in too (with the block's language
 *     line), and **Save** keeps it in My templates ("Made here").
 * 11. A second mod with another namespace (a copy of the starter renamed to `gem_mod`, opened in a
 *     new window over the same MSM folder): the Add dialog's **My templates** adds it as "Topaz
 *     tiles", the block's model, the recipe's result, the language line and the picture in
 *     `gem_mod`'s names; one
 *     **Undo** takes all of it away and **Redo** puts it back.
 * 12. **Save as a file…** writes the `.msmtemplate`; **Remove** takes it out of My templates; the
 *     file dropped on the window (a real file from a file input, so it has a path on disk, in a
 *     drop event built in the page) opens its card, and **Keep it** keeps it again.
 */

import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  elementCounts,
  type TemplateCatalogueVersion,
  type TemplateManifest,
  templateEntries,
} from '@msm/core/template';
import { createZipBytes } from '@msm/exporters';
import { expect, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  openAddDialog,
  saveMod,
  toolbarMenu,
} from './fixtures';
import { openPluginSettings } from './plugins-helpers';
import { checkerPng } from './png';
import { watchNetwork } from './search-helpers';

const NS = 'msm_starter';
const SIMPLE_BLOCK = join(appDir, '..', 'examples', 'starters', 'simple-block');
const ID = 'msmtests.ruby-tiles';
const VERSION = '1.0.0';
const TITLE = 'Ruby tiles';
const SENTENCE = 'A block of ruby tiles with its model and picture.';

/** The template's `.zip`: the starter's block, model and picture with placeholders. */
function templateZip(version = VERSION): Uint8Array {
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
    version,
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
  // Without the catalogue's key, Get more templates… says so and asks nothing (B1461).
  await add.getByTestId('new-element-get-more-templates').click();
  const getMoreDialog = window.getByTestId('get-more-templates-dialog');
  await expect(getMoreDialog.getByTestId('get-more-templates-not-open')).toContainText(
    'The catalogue is not open yet.',
  );
  await getMoreDialog.getByTestId('get-more-templates-dialog-submit').click();
  await expect(getMoreDialog).toBeHidden();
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

  // Nothing left the computer: not the empty key's Get more, not Share it…
  expect(await network()).toEqual([]);
  expect(pageErrors).toEqual([]);
});

// --- Get more's Templates against a stand-in catalogue (B1461) -------------------------------

const certFile = join(appDir, 'e2e', 'assets', 'catalogue', 'cert.pem');
const keyFile = join(appDir, 'e2e', 'assets', 'catalogue', 'key.pem');

/** Serves `files` over HTTPS for `plugin.test` on 127.0.0.1; records each path asked. */
async function standIn(
  files: Map<string, Uint8Array>,
  asked: string[],
  served: Map<string, number> = new Map(),
) {
  const server: Server = createServer(
    { key: readFileSync(keyFile), cert: readFileSync(certFile) },
    (request, response) => {
      const path = new URL(request.url ?? '/', 'https://plugin.test').pathname;
      asked.push(path);
      const body = files.get(path);
      if (body === undefined) {
        response.writeHead(404);
        response.end();
        return;
      }
      response.writeHead(200, { 'content-type': 'application/octet-stream' });
      // When the last byte went out: the start of See it's 2 s (B1503).
      response.on('finish', () => served.set(path, Date.now()));
      response.end(Buffer.from(body));
    },
  );
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { server, port: (server.address() as AddressInfo).port };
}

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

test('Get more’s Templates: the card, See it, Add to my mod, an update, a recall', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-templates-catalogue-'));
  const folders = {
    projectDir: join(base, NS),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  for (const dir of [folders.outDir, folders.msmHome]) mkdirSync(dir, { recursive: true });
  cpSync(SIMPLE_BLOCK, folders.projectDir, { recursive: true });

  // The stand-in catalogue, signed with a key pair made for this run.
  const pair = generateKeyPairSync('ed25519');
  const publicKey = pair.publicKey
    .export({ format: 'der', type: 'spki' })
    .subarray(12)
    .toString('base64');
  const files = new Map<string, Uint8Array>();
  const asked: string[] = [];
  const served = new Map<string, number>();
  const signed = (path: string, value: unknown): void => {
    const bytes = new TextEncoder().encode(`${JSON.stringify(value, null, 2)}\n`);
    files.set(path, bytes);
    files.set(
      `${path}.sig`,
      new TextEncoder().encode(
        `${Buffer.from(sign(null, bytes, pair.privateKey)).toString('base64')}\n`,
      ),
    );
  };
  signed('/plugins/index.json', { indexVersion: 1, plugins: [], recalled: [], updated: null });
  const picture = new Uint8Array(checkerPng(16, [200, 30, 60, 255], [40, 40, 40, 255]));
  const listed = (
    version: string,
    date: string,
    changelog: string,
    more: Partial<TemplateCatalogueVersion> = {},
  ): TemplateCatalogueVersion => {
    const bytes = templateZip(version);
    files.set(`/templates/${ID}/${version}.msmtemplate`, bytes);
    files.set(`/templates/${ID}/${version}.png`, picture);
    return {
      version,
      file: `${ID}/${version}.msmtemplate`,
      sha256: sha256(bytes),
      size: bytes.byteLength,
      date,
      madeWith: '1.5.41',
      targets: ['mc-26.4'],
      editions: ['java'],
      plugins: {},
      elements: { 'minecraft:model': 1, 'msm:block': 1 },
      hasScripts: false,
      licence: 'CC-BY-4.0',
      changelog,
      picture: sha256(picture),
      ...more,
    };
  };
  const publishTemplates = (
    versions: TemplateCatalogueVersion[],
    updated: string,
    recalled: unknown[] = [],
  ): void =>
    signed('/templates/index.json', {
      indexVersion: 1,
      templates: [
        {
          id: ID,
          title: TITLE,
          description: SENTENCE,
          category: 'Blocks',
          author: 'MSM tests',
          versions,
        },
      ],
      recalled,
      updated,
    });
  const first = listed('1.0.0', '2026-12-01', 'The first one.');
  publishTemplates([first], '2026-12-01');
  const { server, port } = await standIn(files, asked, served);
  const seam = join(base, 'catalogue.json');
  writeFileSync(
    seam,
    JSON.stringify({
      baseUrl: `https://plugin.test:${port}/plugins/`,
      templatesBaseUrl: `https://plugin.test:${port}/templates/`,
      hosts: ['plugin.test'],
      publicKey,
      caFile: certFile,
    }),
  );
  process.env.MSM_E2E_CATALOGUE = seam;
  try {
    launched = await launchApp({ reuse: folders });
    const { window } = launched;
    const network = await watchNetwork(launched.app);
    const pageErrors: string[] = [];
    window.on('pageerror', (error) => pageErrors.push(error.message));
    await window.waitForLoadState('domcontentloaded');
    await toolbarMenu(window, 'toolbar-open-project');
    await expect(window.getByTestId(`element-row-${NS}:ruby_tiles`)).toBeVisible({
      timeout: 30_000,
    });

    /** Settings > Plugins > Get more > Templates, read again from the stand-in. */
    const openTemplates = async () => {
      // As if the last read was long ago, so opening Get more reads the catalogue again.
      mkdirSync(join(folders.msmHome, 'template-catalogue'), { recursive: true });
      writeFileSync(
        join(folders.msmHome, 'template-catalogue', 'state.json'),
        `${JSON.stringify({ checkedAt: null, triedAt: '2026-01-01T00:00:00.000Z' })}\n`,
      );
      const section = await openPluginSettings(window);
      await section.getByTestId('plugins-get-more').click();
      await section.getByTestId('get-more-tab-templates').click();
      const tab = section.getByTestId('get-more-templates');
      await expect(tab).toHaveAttribute('data-state', 'ok', { timeout: 20_000 });
      return tab;
    };
    const closeSettings = async () => {
      await window.keyboard.press('Escape');
      await expect(window.getByTestId('settings-dialog')).toBeHidden();
    };

    // 6. The card and See it. ------------------------------------------------------------------
    let tab = await openTemplates();
    let card = tab.getByTestId(`get-more-template-${ID}`);
    await expect(card.getByTestId(`get-more-template-${ID}-card-title`)).toHaveText(TITLE);
    await expect(card.getByTestId(`get-more-template-${ID}-card-adds`)).toContainText('1 block');
    await expect(card.getByTestId(`get-more-template-${ID}-card-works-on`)).toContainText('Java');
    await expect(card.getByTestId(`get-more-template-${ID}-card-by`)).toHaveText(
      'Made by MSM tests',
    );
    await expect(card.getByTestId(`get-more-template-${ID}-card-picture`)).toBeVisible({
      timeout: 20_000,
    });
    // An index without the Bedrock count (as every index before B1503) says nothing more.
    await expect(card.getByTestId(`get-more-template-${ID}-bedrock`)).toHaveCount(0);
    await card.getByTestId(`get-more-template-${ID}-open`).click();
    const page = tab.getByTestId(`get-more-template-page-${ID}`);
    const seeIt = page.getByTestId('get-more-template-see-it');
    // See it within 2 s of its download (ADR 0163 D9): from the stand-in's last byte of the
    // package to the preview on the page.
    await seeIt.getByTestId('see-it').waitFor({ state: 'visible', timeout: 20_000 });
    const shownAt = Date.now();
    const downloaded = served.get(`/templates/${ID}/1.0.0.msmtemplate`);
    expect(downloaded).toBeDefined();
    const seeItMs = shownAt - (downloaded as number);
    test
      .info()
      .annotations.push({ type: 'See it after its download (ms)', description: `${seeItMs}` });
    expect(seeItMs).toBeLessThan(2000);
    const drawn = seeIt.locator('[data-ms]');
    await expect(drawn).toHaveAttribute('data-ms', /^\d+$/);
    expect(Number(await drawn.getAttribute('data-ms'))).toBeLessThan(2000);

    // 7. Add to my mod: kept, the name asked, added. -------------------------------------------
    await page.getByTestId('get-more-template-add').click();
    await page.getByTestId('get-more-template-name').fill('Topaz tiles');
    await page.getByTestId('get-more-template-name-add').click();
    await expect(page.getByTestId('get-more-template-added')).toContainText(
      'Added Ruby tiles: 2 things.',
      { timeout: 30_000 },
    );
    await closeSettings();
    await expect(window.getByTestId(`element-row-${NS}:topaz_tiles`)).toBeVisible();

    // 7b. Get more's Templates tab within 1 s of the kept index (ADR 0163 D9): read a moment
    // ago, so main answers from the index it keeps and asks the stand-in nothing.
    const indexReads = asked.filter((path) => path === '/templates/index.json').length;
    const kept = await openPluginSettings(window);
    await kept.getByTestId('plugins-get-more').click();
    const pressedAt = Date.now();
    await kept.getByTestId('get-more-tab-templates').click();
    await kept
      .getByTestId(`get-more-template-${ID}-card-title`)
      .waitFor({ state: 'visible', timeout: 20_000 });
    const tabMs = Date.now() - pressedAt;
    test.info().annotations.push({
      type: 'Templates tab from the kept index (ms)',
      description: `${tabMs}`,
    });
    expect(tabMs).toBeLessThan(1000);
    expect(asked.filter((path) => path === '/templates/index.json').length).toBe(indexReads);
    await closeSettings();

    // 8. An update: Update ready and what changed. ---------------------------------------------
    // Its index counts what Bedrock leaves out (B1503): the card says so.
    const second = listed('1.1.0', '2026-12-02', 'Smoother tiles.', {
      bedrock: { leftOut: 1, total: 2 },
    });
    publishTemplates([second, first], '2026-12-02');
    tab = await openTemplates();
    card = tab.getByTestId(`get-more-template-${ID}`);
    await expect(card.getByTestId(`get-more-template-${ID}-badge`)).toHaveText('Update ready');
    await expect(card.getByTestId(`get-more-template-${ID}-bedrock`)).toHaveText(
      'On Bedrock, 1 of its 2 things are left out.',
    );
    await card.getByTestId(`get-more-template-${ID}-open`).click();
    await expect(tab.getByTestId('get-more-template-changes')).toContainText(
      'What changed since version 1.0.0',
    );
    await expect(tab.getByTestId('get-more-template-changes')).toContainText('Smoother tiles.');
    await closeSettings();

    // 9. A recall: turned off, with the reason. -------------------------------------------------
    publishTemplates([second, first], '2026-12-03', [
      { id: ID, version: '*', reason: 'Its picture was not the maker’s.', date: '2026-12-03' },
    ]);
    tab = await openTemplates();
    card = tab.getByTestId(`get-more-template-${ID}`);
    await expect(card.getByTestId(`get-more-template-${ID}-recalled`)).toHaveText(
      'Turned off by MCSuperMods: Its picture was not the maker’s.',
    );
    await closeSettings();

    expect(asked).toEqual(
      expect.arrayContaining([
        '/templates/index.json',
        '/templates/index.json.sig',
        `/templates/${ID}/1.0.0.msmtemplate`,
        `/templates/${ID}/1.0.0.png`,
      ]),
    );
    expect((await network()).filter((url) => /github|githubusercontent/.test(url))).toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    delete process.env.MSM_E2E_CATALOGUE;
    await new Promise<void>((done) => server.close(() => done()));
  }
});

// --- Made here, used in another mod, dropped back in (B1462) ---------------------------------

const OTHER = 'gem_mod';
const MADE_ID = 'msm_tests.ruby_tiles';

/** Copies `from` to `to` with every `msm_starter` in names and contents made `gem_mod`. */
function renamedCopy(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const source = join(from, name);
    const target = join(to, name.replaceAll(NS, OTHER));
    if (statSync(source).isDirectory()) renamedCopy(source, target);
    else if (name.endsWith('.json')) {
      writeFileSync(target, readFileSync(source, 'utf8').replaceAll(NS, OTHER));
    } else cpSync(source, target);
  }
}

/** Drops `path` on the window: a real file from a file input, in a drop event made in the page. */
async function dropFile(window: Page, path: string): Promise<void> {
  // Page code as text: the e2e project has no DOM types.
  await window.evaluate(`(() => {
    const field = document.createElement('input');
    field.type = 'file';
    field.dataset.e2eDrop = '';
    field.style.display = 'none';
    document.body.append(field);
  })()`);
  const input = window.locator('input[data-e2e-drop]');
  await input.setInputFiles(path);
  await window.evaluate(`(() => {
    const field = document.querySelector('input[data-e2e-drop]');
    const transfer = new DataTransfer();
    for (const file of field.files) transfer.items.add(file);
    document.body.dispatchEvent(
      new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }),
    );
    field.remove();
  })()`);
}

const readJson = (path: string): { data: Record<string, unknown> } =>
  JSON.parse(readFileSync(path, 'utf8'));

test('Save as a template: made here, added to another mod in one undo step, saved as a file and dropped back in', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-templates-made-'));
  const outDir = join(base, 'out');
  const msmHome = join(base, 'msm-home');
  for (const dir of [outDir, msmHome]) mkdirSync(dir, { recursive: true });
  const first = join(base, NS);
  cpSync(SIMPLE_BLOCK, first, { recursive: true });
  const second = join(base, OTHER);
  renamedCopy(SIMPLE_BLOCK, second);
  const pageErrors: string[] = [];

  // 10. Picked in the list, Save as a template… from the row's menu. --------------------------
  launched = await launchApp({ reuse: { projectDir: first, outDir, msmHome } });
  let { window } = launched;
  let network = await watchNetwork(launched.app);
  window.on('pageerror', (error) => pageErrors.push(error.message));
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  const block = window.getByTestId(`element-row-${NS}:ruby_tiles`);
  await expect(block).toBeVisible({ timeout: 30_000 });
  await block.click({ button: 'right' });
  await window.getByTestId('element-menu-save-template').click();
  const save = window.getByTestId('save-template');
  await expect(save).toBeVisible({ timeout: 20_000 });
  // The block's recipe is offered, not ticked; ticked, it goes in too.
  const tick = save.getByTestId(`save-template-tick-${NS}:ruby_tiles_from_stone`);
  await expect(tick).not.toBeChecked();
  await tick.check();
  const things = save.getByTestId('save-template-things');
  await expect(things.getByTestId(`save-template-thing-${NS}:ruby_tiles`)).toBeVisible();
  await expect(things.getByTestId(`save-template-thing-${NS}:ruby_tiles_from_stone`)).toBeVisible();
  await expect(things.getByTestId(`save-template-thing-${NS}:block/ruby_tiles`)).toBeVisible();
  await expect(save.getByTestId('save-template-files')).toContainText('ruby_tiles.png');
  await save.getByTestId('save-template-title').fill(TITLE);
  await save.getByTestId('save-template-description').fill(SENTENCE);
  await save.getByTestId('save-template-author').fill('MSM tests');
  await save.getByTestId('save-template-own').check();
  await save.getByTestId('save-template-submit').click();
  await expect(save.getByTestId('save-template-saved')).toContainText(
    `${TITLE} 1.0.0 is in My templates.`,
    { timeout: 30_000 },
  );
  await save.getByTestId('save-template-submit').click();
  await expect(save).toBeHidden();
  let { settings, page } = await openTemplatesPage(window);
  await expect(page.getByTestId('settings-template-0')).toContainText(TITLE);
  await expect(page.getByTestId('settings-template-0')).toContainText('Made here');
  await window.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  expect(await network()).toEqual([]);
  await launched.close();

  // 11. Another mod, another namespace: added under a new name, one undo step. ----------------
  launched = await launchApp({ reuse: { projectDir: second, outDir, msmHome } });
  ({ window } = launched);
  network = await watchNetwork(launched.app);
  window.on('pageerror', (error) => pageErrors.push(error.message));
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${OTHER}:ruby_tiles`)).toBeVisible({
    timeout: 30_000,
  });
  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  const group = add.getByTestId('template-group-my-templates');
  await expect(group).toBeVisible();
  await group.getByTestId(`my-template-${MADE_ID}`).check();
  await add.getByTestId('new-element-name').fill('Topaz tiles');
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden({ timeout: 30_000 });
  const added = window.getByTestId(`element-row-${OTHER}:topaz_tiles`);
  const addedRecipe = window.getByTestId(`element-row-${OTHER}:topaz_tiles_from_stone`);
  await expect(added).toBeVisible();
  await expect(addedRecipe).toBeVisible();
  await expect(window.getByTestId('status-toast-text')).toContainText(`Added ${TITLE}: 4 things.`);
  await saveMod(window);
  const content = join(second, 'content', OTHER);
  expect(readJson(join(content, 'block', 'topaz_tiles.json')).data.model).toBe(
    `${OTHER}:block/topaz_tiles`,
  );
  expect(readJson(join(content, 'model', 'block', 'topaz_tiles.json')).data.textures).toEqual({
    all: `${OTHER}:block/topaz_tiles`,
  });
  expect(readJson(join(content, 'recipe', 'topaz_tiles_from_stone.json')).data.result).toEqual({
    count: 4,
    id: `${OTHER}:topaz_tiles`,
  });
  expect(existsSync(join(second, 'assets', OTHER, 'textures', 'block', 'topaz_tiles.png'))).toBe(
    true,
  );
  // The block's language line comes along under the new name; the mod's own stays.
  expect(Object.keys(readJson(join(content, 'lang', 'en_us.json')).data)).toEqual(
    expect.arrayContaining([`block.${OTHER}.ruby_tiles`, `block.${OTHER}.topaz_tiles`]),
  );
  // The mod's own block is as it was.
  expect(readJson(join(content, 'block', 'ruby_tiles.json')).data.model).toBe(
    `${OTHER}:block/ruby_tiles`,
  );
  await window.getByTestId('toolbar-undo').click();
  await expect(added).toBeHidden();
  await expect(addedRecipe).toBeHidden();
  await expect(window.getByTestId(`element-row-${OTHER}:ruby_tiles`)).toBeVisible();
  await window.getByTestId('toolbar-redo').click();
  await expect(added).toBeVisible();
  await expect(addedRecipe).toBeVisible();
  await saveMod(window);

  // 12. Saved as a file, removed, dropped on the window, kept again. --------------------------
  ({ settings, page } = await openTemplatesPage(window));
  await page.getByTestId('settings-template-save-0').click();
  await expect(page.getByTestId('settings-template-said-0')).toContainText('.msmtemplate');
  const file = join(outDir, `${MADE_ID}-1.0.0.msmtemplate`);
  expect(existsSync(file)).toBe(true);
  await page.getByTestId('settings-template-remove-0').click();
  await expect(page.getByTestId('settings-templates-none')).toBeVisible();
  await window.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  // Dropped as a friend's file would be: from another folder.
  const friend = join(base, 'from-a-friend.msmtemplate');
  renameSync(file, friend);
  await dropFile(window, friend);
  const card = window.getByTestId('open-template');
  await expect(card.getByTestId('open-template-heading')).toHaveText('Not checked by MCSuperMods', {
    timeout: 30_000,
  });
  await expect(card.getByTestId('open-template-card-title')).toHaveText(TITLE);
  await expect(card.getByTestId('open-template-card-adds')).toContainText('1 block');
  await expect(card.getByTestId('open-template-card-adds')).toContainText('1 recipe');
  await expect(card.getByTestId('open-template-card-by')).toHaveText('Made by MSM tests');
  await card.getByTestId('open-template-submit').click();
  await expect(card.getByTestId('open-template-kept')).toHaveText('It is in My templates now.');
  await card.getByTestId('open-template-submit').click();
  await expect(card).toBeHidden();
  ({ settings, page } = await openTemplatesPage(window));
  await expect(page.getByTestId('settings-template-0')).toContainText(TITLE);
  await expect(page.getByTestId('settings-template-0')).toContainText('Opened from a file');
  await window.keyboard.press('Escape');
  await expect(settings).toBeHidden();

  expect(await network()).toEqual([]);
  expect(pageErrors).toEqual([]);
});
