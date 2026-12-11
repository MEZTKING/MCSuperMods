/**
 * Bring in a pack or mod end to end (ADR 0151; brief B1254 after B1237 to B1253 and B1255), over
 * MSM's own made-up packs and jar written here at test time: no pack, mod, picture or class file
 * of anyone else's, and nothing of Minecraft's. The data pack's land is MSM's own worldgen
 * fixture (`fixtures/worldgen-parity/mc-26.3/lowered/`, drawn without the client jar); its
 * format numbers come from the default target's facts. The game folder is a made-up Prism
 * Launcher instance with a world; Find online asks a local Modrinth stub (`MSM_E2E_MODRINTH`),
 * and `watchNetwork` fails the run on any other request.
 *
 * 1. **From a file** (the palette's **Bring in a pack or mod from a file…**): the data pack's review (what it is, the version line, What
 *    this pack is made of, Kept as is, the licence line), **Bring it in** into a folder of the
 *    e2e's own, and the new mod on **What this mod does**: **Every tick** under What runs when,
 *    the recipe in words, opened in the Recipe Studio and its count changed, the first biome on
 *    the live world map; Export > data pack: the changed recipe, the tick tag and the kept file
 *    byte for byte; the Fabric jar dialog's licence warning.
 * 2. **From my game** (File menu): the world's data pack listed by its world and opened to its
 *    review, then **Choose something else**.
 * 3. **Find online**: nothing sent before **Search**, one result, **Bring it in**
 *    with the checked download, **Add to my open mod** with **Keep both** for the recipe of the
 *    same name, and one Undo that takes every file back out.
 * 4. **From my game** (Home's tile, its four source cards), a made-up Fabric jar: its review, **Bring it in**, its card and its Mixin
 *    in words; **Change this mod** makes the add-on, a picture of the mod changed in it with
 *    **Change this in <mod>**, **Compare with <mod>'s** and **Put <mod>'s back**.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { defaultTargetId, targetById } from '@msm/targets';
import { strFromU8, unzipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  jsonText,
  type MadeUpFiles,
  madeUpClassFile,
  zipOf,
} from '../../packages/interop/test/helpers/made-up-packs';
import { makeMmcRoot } from '../test/helpers/fake-launchers';
import { appDir, type LaunchedApp, launchApp, openExport, outputDir, saveMod } from './fixtures';
import { checkerPng } from './png';
import { watchNetwork } from './search-helpers';

const GARDEN = 'msm_garden';
const RECIPE_ID = `${GARDEN}:glow_torch`;
const KEPT_PATH = `data/${GARDEN}/msm_notes/readme.txt`;
const KEPT_TEXT = 'Notes MSM wrote for its own test pack.\n';
/** The land's own version: MSM's worldgen fixture is written for it, so the garden comes in on it. */
const LAND_TARGET = 'mc-26.3';
const WORLDGEN = join(appDir, '..', 'fixtures', 'worldgen-parity', LAND_TARGET, 'lowered');
const INSTANCE = 'MSM Pack Test';
const WORLD = 'MSM Garden World';
const GAME_PACK = 'msm-world-rules.zip';
const JAR = 'msm-glow-mod.jar';
const GLOW = 'msm_glow';
const GLOW_NAME = 'MSM Glow Mod';
const ONLINE_ID = 'MSMlant01';
const ONLINE_TITLE = 'MSM Lantern Recipes';

/** A target's facts (the default's when no id is given): the formats the made-up packs declare. */
function target(id: string = defaultTargetId) {
  const bundle = targetById(id);
  if (bundle === undefined) throw new Error(`No target ${id}.`);
  return bundle.target;
}

/** A `pack.mcmeta` for a target, in the form MSM's own exporter writes. */
function packMcmeta(description: string, targetId: string = defaultTargetId): string {
  const { major, minor } = target(targetId).packFormats.data;
  return jsonText({
    pack: {
      description,
      max_format: [major, minor],
      min_format: [major, minor],
      pack_format: major,
    },
  });
}

/** Every file below `dir` by its path from `dir` (forward slashes). */
function filesBelow(dir: string, into: MadeUpFiles = {}, root = dir): MadeUpFiles {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) filesBelow(path, into, root);
    else into[relative(root, path).split('\\').join('/')] = new Uint8Array(readFileSync(path));
  }
  return into;
}

/** The data pack From a file: MSM's own land, a recipe, a tick function and a kept note. */
function gardenPack(): Uint8Array {
  return zipOf({
    'pack.mcmeta': packMcmeta('MSM Garden: a made-up pack for the tests', LAND_TARGET),
    ...filesBelow(WORLDGEN),
    [`data/${GARDEN}/recipe/glow_torch.json`]: jsonText({
      type: 'minecraft:crafting_shapeless',
      category: 'misc',
      ingredients: ['minecraft:stick', 'minecraft:glowstone_dust'],
      result: { count: 4, id: 'minecraft:torch' },
    }),
    [`data/${GARDEN}/function/sparkle.mcfunction`]:
      'particle minecraft:glow ~ ~1 ~ 0.2 0.2 0.2 0 1\n',
    'data/minecraft/tags/function/tick.json': jsonText({ values: [`${GARDEN}:sparkle`] }),
    [KEPT_PATH]: KEPT_TEXT,
  });
}

/** The world's data pack in the game folder. */
function worldPack(): Uint8Array {
  return zipOf({
    'pack.mcmeta': packMcmeta('MSM World Rules'),
    'data/msm_world/function/hello.mcfunction': 'say MSM made-up words\n',
  });
}

/** The data pack the Modrinth stub serves: a recipe of the garden's name and one of its own. */
function lanternPack(): Uint8Array {
  return zipOf({
    'pack.mcmeta': packMcmeta(ONLINE_TITLE, LAND_TARGET),
    [`data/${GARDEN}/recipe/glow_torch.json`]: jsonText({
      type: 'minecraft:crafting_shapeless',
      category: 'misc',
      ingredients: ['minecraft:stick', 'minecraft:coal'],
      result: { count: 2, id: 'minecraft:torch' },
    }),
    'data/msm_lanterns/recipe/lantern_from_torches.json': jsonText({
      type: 'minecraft:crafting_shapeless',
      category: 'misc',
      ingredients: ['minecraft:torch', 'minecraft:iron_nugget'],
      result: { count: 1, id: 'minecraft:lantern' },
    }),
  });
}

/** A made-up Fabric mod: metadata, a Mixin on zombies, a picture and its words. */
function glowJar(): Uint8Array {
  return zipOf({
    'fabric.mod.json': jsonText({
      schemaVersion: 1,
      id: GLOW,
      version: '1.0.0',
      name: GLOW_NAME,
      description: 'A mod MSM wrote for its tests.',
      authors: ['MSM Tester'],
      license: 'All-Rights-Reserved',
      environment: '*',
      entrypoints: { main: ['msm.glow.GlowMod'] },
      mixins: ['msm_glow.mixins.json'],
      depends: { fabricloader: '*', minecraft: `~${target().mcVersion}` },
    }),
    'msm_glow.mixins.json': jsonText({
      required: true,
      package: 'msm.glow.mixin',
      mixins: ['GlowZombieMixin'],
    }),
    'msm/glow/GlowMod.class': madeUpClassFile({ name: 'msm/glow/GlowMod' }),
    'msm/glow/mixin/GlowZombieMixin.class': madeUpClassFile({
      name: 'msm/glow/mixin/GlowZombieMixin',
      mixinValue: ['net/minecraft/world/entity/monster/Zombie'],
    }),
    [`assets/${GLOW}/textures/item/glow_dust.png`]: new Uint8Array(
      checkerPng(16, [240, 220, 90, 255], [200, 160, 40, 255]),
    ),
    [`assets/${GLOW}/lang/en_us.json`]: jsonText({ [`item.${GLOW}.glow_dust`]: 'Glow Dust' }),
  });
}

/** Hex digests of `bytes`. */
function hashes(bytes: Uint8Array): { sha1: string; sha512: string } {
  return {
    sha1: createHash('sha1').update(bytes).digest('hex'),
    sha512: createHash('sha512').update(bytes).digest('hex'),
  };
}

/** A local Modrinth stub: the search, the project, its versions and the file. */
interface Stub {
  readonly base: string;
  readonly requests: string[];
  close(): Promise<void>;
}

async function startStub(file: Uint8Array): Promise<Stub> {
  const requests: string[] = [];
  let base = '';
  const fileName = 'msm-lantern-recipes.zip';
  const project = {
    id: ONLINE_ID,
    slug: 'msm-lantern-recipes',
    title: ONLINE_TITLE,
    description: 'Lantern recipes MSM wrote for its tests.',
    project_type: 'datapack',
    all_project_types: ['datapack'],
    license: { id: 'MIT', name: 'MIT License', url: null },
    source_url: null,
    issues_url: null,
    icon_url: null,
  };
  const server: Server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    requests.push(`${url.pathname}${url.search}`);
    const json = (status: number, value: unknown): void => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(value));
    };
    const path = url.pathname;
    if (path === '/v2/search') {
      json(200, {
        hits: [
          {
            project_id: ONLINE_ID,
            slug: project.slug,
            title: ONLINE_TITLE,
            author: 'MSM Tester',
            description: project.description,
            downloads: 1234,
            license: 'MIT',
            date_modified: '2026-12-01T00:00:00Z',
            project_type: 'mod',
            all_project_types: ['datapack'],
            icon_url: null,
          },
        ],
        total_hits: 1,
        offset: 0,
        limit: 20,
      });
    } else if (path === `/v2/project/${ONLINE_ID}` || path === `/v2/project/${project.slug}`) {
      json(200, project);
    } else if (path.endsWith('/members')) {
      json(200, [{ user: { username: 'MSM Tester' } }]);
    } else if (path.endsWith('/version')) {
      json(200, [
        {
          id: 'MSMver001',
          project_id: ONLINE_ID,
          name: '1.0.0',
          version_number: '1.0.0',
          date_published: '2026-12-01T00:00:00Z',
          loaders: ['datapack'],
          game_versions: JSON.parse(url.searchParams.get('game_versions') ?? '[]'),
          files: [
            {
              filename: fileName,
              size: file.length,
              primary: true,
              url: `${base}/files/${fileName}`,
              hashes: hashes(file),
            },
          ],
        },
      ]);
    } else if (path === `/v2/files/${fileName}`) {
      response.writeHead(200, { 'Content-Type': 'application/zip' });
      response.end(Buffer.from(file));
    } else {
      json(404, { error: 'not_found' });
    }
  });
  await new Promise<void>((settle) => server.listen(0, '127.0.0.1', settle));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v2`;
  return {
    base,
    requests,
    close: () => new Promise((settle) => server.close(() => settle())),
  };
}

let base: string | undefined;
let launched: LaunchedApp | undefined;
let stub: Stub | undefined;

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  await stub?.close();
  stub = undefined;
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** Clicks File > `label` in the application menu. */
async function fileMenu(app: LaunchedApp, label: string): Promise<void> {
  await app.app.evaluate(({ Menu, BrowserWindow }, name) => {
    const entry = Menu.getApplicationMenu()
      ?.items.find((item) => item.label === 'File')
      ?.submenu?.items.find((item) => item.label === name);
    if (entry === undefined) throw new Error(`File has no entry ${name}.`);
    entry.click(undefined, BrowserWindow.getAllWindows()[0], undefined);
  }, label);
}

/** Runs a palette command by typing `query` and clicking `command-<id>`. */
async function palette(window: Page, query: string, id: string): Promise<void> {
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const box = window.getByTestId('command-palette');
  await expect(box).toBeVisible();
  await box.getByTestId('command-palette-input').fill(query);
  await box.getByTestId(`command-${id}`).click();
  await expect(box).toBeHidden();
}

/** Waits for the dialog's review. */
async function review(dialog: Locator): Promise<Locator> {
  const shown = dialog.getByTestId('bring-in-review');
  await expect(shown).toBeVisible({ timeout: 60_000 });
  return shown;
}

/** Names the new mod, puts it in the e2e's own folder and brings it in; waits for its page. */
async function bringItIn(window: Page, dialog: Locator, name: string): Promise<Locator> {
  const shown = await review(dialog);
  await shown.getByTestId('bring-in-name').fill(name);
  await shown.getByTestId('bring-in-change-folder').click();
  await expect(shown.getByTestId('bring-in-folder')).toContainText('It goes in');
  await shown.getByTestId('bring-in-bring-it-in').click();
  await expect(dialog).toBeHidden({ timeout: 90_000 });
  const page = window.getByTestId('whats-in-mod');
  await expect(page).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('whats-in-mod-summary')).toBeVisible({ timeout: 60_000 });
  return page;
}

/** The game's world data pack row in From my game. */
async function gamePanel(window: Page): Promise<Locator> {
  const dialog = window.getByTestId('bring-in-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('bring-in-show-game').click();
  const game = dialog.getByTestId('bring-in-game');
  await expect(game).toBeVisible({ timeout: 30_000 });
  return game;
}

test('Bring in a pack or mod: from a file, from my game, found online, a mod and its add-on', async () => {
  test.setTimeout(480_000);
  base = mkdtempSync(join(tmpdir(), 'msm-bring-in-'));
  const folders = {
    projectDir: join(base, 'project'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  for (const dir of Object.values(folders)) mkdirSync(dir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });

  // The made-up packs and the made-up game folder. ----------------------------------------------
  const gardenZip = join(base, 'msm-garden.zip');
  writeFileSync(gardenZip, gardenPack());
  const prism = await makeMmcRoot(join(base, 'PrismLauncher'), {
    instances: [
      {
        folder: INSTANCE,
        name: INSTANCE,
        mcVersion: target().mcVersion,
        loader: { uid: 'net.fabricmc.fabric-loader', version: '0.1.0' },
        worlds: [WORLD],
      },
    ],
  });
  const gameDir = prism.gameDir(INSTANCE);
  mkdirSync(join(gameDir, 'saves', WORLD, 'datapacks'), { recursive: true });
  writeFileSync(join(gameDir, 'saves', WORLD, 'datapacks', GAME_PACK), worldPack());
  mkdirSync(join(gameDir, 'mods'), { recursive: true });
  writeFileSync(join(gameDir, 'mods', JAR), glowJar());
  writeFileSync(
    join(folders.msmHome, 'settings.json'),
    `${JSON.stringify(
      { launchers: { curseForgeRoots: [], multimcRoots: [], prismDataDirs: [prism.root] } },
      null,
      2,
    )}\n`,
  );
  stub = await startStub(lanternPack());

  launched = await launchApp({ reuse: folders, pickFiles: [gardenZip], modrinth: stub.base });
  const { window } = launched;
  const network = await watchNetwork(launched.app);
  // A page that throws shows nothing (the page once did, a lazy inside a lazy: B1254).
  const pageErrors: string[] = [];
  window.on('pageerror', (error) => pageErrors.push(error.message));
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });

  // 1. From a file, by the palette's Bring in a pack or mod from a file…. ----------------------
  await expect(window.getByTestId('home')).toBeVisible({ timeout: 30_000 });
  await palette(window, 'bring in a pack or mod from a file', 'bringInFile');
  let dialog = window.getByTestId('bring-in-dialog');
  await expect(dialog).toBeVisible();
  let shown = await review(dialog);
  await expect(shown.getByTestId('bring-in-what')).toContainText('data pack');
  await expect(shown.getByTestId('bring-in-version-line')).toContainText(
    target(LAND_TARGET).mcVersion,
  );
  await expect(shown.getByTestId('bring-in-made-of')).toBeVisible();
  await expect(shown.getByTestId('bring-in-kept')).toContainText('Kept as is (1 file)');
  await expect(shown.getByTestId('bring-in-kept')).toContainText(`the mod that owns “${GARDEN}”`);
  await expect(shown.getByTestId('bring-in-licence')).toContainText('No licence found');
  await expect(shown.getByTestId('bring-in-keep-original')).toBeChecked();
  await shown.screenshot({ path: join(outputDir, 'bring-in-path-review.png') });
  let page = await bringItIn(window, dialog, 'MSM Garden');

  // What this mod does: Every tick, the recipe in words, the land on the map.
  const runs = page.getByTestId('whats-in-mod-part-runs');
  await expect(runs).toContainText('Every tick');
  await expect(runs).toContainText('sparkle', { ignoreCase: true });
  const recipes = page.getByTestId('whats-in-mod-part-recipes');
  const recipeLine = recipes
    .getByTestId('whats-in-mod-line')
    .filter({ hasText: /glow torch/i })
    .first();
  await expect(recipeLine.getByTestId('whats-in-mod-sentence')).toHaveText(
    /^4 Torch from 1 Stick and 1 Glowstone dust, at a crafting table\.$/i,
  );
  const worldgen = page.getByTestId('whats-in-mod-part-worldgen');
  await expect(worldgen.getByTestId('whats-in-mod-worldgen-note')).toBeVisible();
  await worldgen.getByTestId('studio-see-map').click();
  const map = worldgen.getByTestId('studio-map');
  await expect(map).toBeVisible({ timeout: 30_000 });
  const state = map.getByTestId('terrain-state');
  await expect(state).toHaveAttribute('data-world', /.+/, { timeout: 60_000 });
  await expect(state).toHaveAttribute('data-pass', 'fine', { timeout: 60_000 });
  await expect(state).toHaveAttribute('data-drawing', 'no', { timeout: 60_000 });
  await page.screenshot({ path: join(outputDir, 'bring-in-path-page.png') });

  // The recipe opened in its Studio and changed.
  await recipeLine.getByTestId('whats-in-mod-open').first().click();
  const studio = window.getByTestId('recipe-studio');
  await expect(studio).toBeVisible({ timeout: 30_000 });
  const count = studio.getByTestId('recipe-result-section').getByLabel('Count', { exact: true });
  await expect(count).toHaveValue('4');
  await count.fill('6');
  await count.press('Tab');
  await saveMod(window);

  // Export > data pack: the change, the tick tag and the kept file as it was.
  await openExport(window, 'export-data-zip');
  const zips = (): string[] => readdirSync(folders.outDir).filter((name) => name.endsWith('.zip'));
  await expect.poll(zips, { timeout: 30_000 }).toHaveLength(1);
  const zip = join(folders.outDir, zips()[0] ?? '');
  await expect
    .poll(() => {
      try {
        return Object.keys(unzipSync(new Uint8Array(readFileSync(zip)))).length;
      } catch {
        return 0;
      }
    })
    .toBeGreaterThan(0);
  const entries = unzipSync(new Uint8Array(readFileSync(zip)));
  expect(Object.keys(entries)).toContain('pack.mcmeta');
  expect(
    JSON.parse(strFromU8(entries[`data/${GARDEN}/recipe/glow_torch.json`] ?? new Uint8Array())),
  ).toMatchObject({ result: { count: 6 } });
  expect(
    JSON.parse(strFromU8(entries['data/minecraft/tags/function/tick.json'] ?? new Uint8Array())),
  ).toMatchObject({ values: [`${GARDEN}:sparkle`] });
  expect(strFromU8(entries[KEPT_PATH] ?? new Uint8Array())).toBe(KEPT_TEXT);
  expect(Object.keys(entries)).toContain('data/worldgen_parity/worldgen/biome/meadow.json');

  // The licence warning on Export: no licence was found, so sharing needs the author's word.
  await palette(window, 'fabric mod jar', 'exportFabricJar');
  const jarDialog = window.getByTestId('fabric-jar-dialog');
  await expect(jarDialog).toBeVisible();
  await expect(jarDialog.getByTestId('fabric-jar-licence')).toContainText('This mod holds files');
  await expect(jarDialog.getByTestId('fabric-jar-licence')).toContainText('No licence found');
  await jarDialog.screenshot({ path: join(outputDir, 'bring-in-path-licence.png') });
  await window.keyboard.press('Escape');
  await expect(jarDialog).toBeHidden();

  // 2. From my game: the world's data pack, by its world, to its review. -----------------------
  await fileMenu(launched, 'Bring in a pack or mod…');
  let game = await gamePanel(window);
  dialog = window.getByTestId('bring-in-dialog');
  const worldRow = game.getByTestId('bring-in-game-source').filter({ hasText: GAME_PACK });
  await expect(worldRow).toContainText(`in ${WORLD}`);
  await expect(game.getByTestId('bring-in-game-folder').first()).toContainText(INSTANCE);
  await worldRow.click();
  shown = await review(dialog);
  await expect(shown.getByTestId('bring-in-what')).toContainText('data pack');
  await shown.getByTestId('bring-in-back').click();
  await expect(game).toBeVisible();
  await dialog.getByTestId('bring-in-panel-back').click();
  await expect(dialog.getByTestId('bring-in-sources')).toBeVisible();

  // 3. Find online: nothing sent before Search; Add to my open mod with Keep both; one Undo. ----
  expect(stub.requests).toEqual([]);
  await dialog.getByTestId('bring-in-show-online').click();
  const online = dialog.getByTestId('bring-in-online');
  await expect(online).toBeVisible();
  await expect(online.getByTestId('bring-in-online-idle')).toBeVisible();
  expect(stub.requests).toEqual([]);
  await online.getByTestId('bring-in-online-query').fill('lantern');
  await online.getByTestId('bring-in-online-search').click();
  const result = online.getByTestId('bring-in-result');
  await expect(result).toHaveCount(1, { timeout: 30_000 });
  await expect(result).toContainText(ONLINE_TITLE);
  await expect(result.getByTestId('bring-in-result-licence')).toContainText('MIT');
  expect(stub.requests.filter((path) => path.startsWith('/v2/search'))).toHaveLength(1);
  await result.getByTestId('bring-in-result-bring').click();
  shown = await review(dialog);
  expect(stub.requests).toContain('/v2/files/msm-lantern-recipes.zip');
  await expect(shown.getByTestId('bring-in-review-name')).toBeVisible();
  await shown.getByTestId('more-options-bring-in-review').click();
  const clashes = shown.getByTestId('bring-in-clashes');
  await expect(clashes).toBeVisible();
  await expect(clashes).toContainText(RECIPE_ID);
  await shown.getByTestId('bring-in-clash-0').selectOption('both');
  await shown.getByTestId('bring-in-add-to-mod').click();
  await expect(dialog).toBeHidden({ timeout: 60_000 });
  await expect(window.getByTestId(`element-row-${RECIPE_ID}_2`)).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('element-row-msm_lanterns:lantern_from_torches')).toBeVisible();
  await expect(window.getByTestId(`element-row-${RECIPE_ID}`)).toBeVisible();
  await window.getByTestId('toolbar-undo').click();
  await expect(window.getByTestId(`element-row-${RECIPE_ID}_2`)).toHaveCount(0);
  await expect(window.getByTestId('element-row-msm_lanterns:lantern_from_torches')).toHaveCount(0);
  await expect(window.getByTestId(`element-row-${RECIPE_ID}`)).toBeVisible();
  await saveMod(window);

  // 4. A made-up Fabric mod from my game (Home's tile): its card, its Mixin, its add-on. --------
  await window.getByTestId('toolbar-home').click();
  await window.getByTestId('home').getByTestId('home-tile-bring-in').click();
  for (const source of ['file', 'game', 'online', 'site']) {
    await expect(window.getByTestId(`bring-in-source-${source}`)).toBeVisible();
  }
  game = await gamePanel(window);
  dialog = window.getByTestId('bring-in-dialog');
  await game.getByTestId('bring-in-game-source').filter({ hasText: JAR }).click();
  shown = await review(dialog);
  await expect(shown.getByTestId('bring-in-what')).toContainText(/mod/i);
  await expect(shown.getByTestId('bring-in-licence')).toContainText('All rights reserved');
  page = await bringItIn(window, dialog, 'MSM Glow');
  await expect(page.getByTestId('mod-card')).toContainText(GLOW_NAME);
  const code = page.getByTestId('mod-code');
  await expect(code.getByTestId('mod-code-change')).toContainText(['Changes how zombies work']);
  await expect(code.getByTestId('mod-code-not-shown')).toBeVisible();
  await page.screenshot({ path: join(outputDir, 'bring-in-path-mod.png') });

  await page.getByTestId('add-on-make-button').click();
  const addOn = window.getByTestId('whats-in-mod').getByTestId('add-on-part');
  await expect(addOn).toBeVisible({ timeout: 60_000 });
  await expect(addOn.getByTestId('add-on-no-changes')).toBeVisible({ timeout: 60_000 });
  await addOn.getByRole('searchbox').fill('glow dust');
  const pictureRow = addOn.getByTestId('add-on-files').locator('li').first();
  await expect(pictureRow).toBeVisible();
  await pictureRow.getByTestId('add-on-change-this').click();
  const change = addOn.getByTestId('add-on-change');
  await expect(change).toHaveCount(1, { timeout: 30_000 });
  await change.getByTestId('add-on-compare').click();
  await expect(change.getByTestId('compare-view')).toBeVisible({ timeout: 30_000 });
  await addOn.screenshot({ path: join(outputDir, 'bring-in-path-add-on.png') });
  await change.getByTestId('add-on-put-back').click();
  await expect(addOn.getByTestId('add-on-no-changes')).toBeVisible({ timeout: 30_000 });

  // Every request went to the stub, and only on a press; nothing threw.
  const sent = await network();
  expect(sent.filter((url) => !url.startsWith(stub?.base ?? '-'))).toEqual([]);
  expect(pageErrors).toEqual([]);
});
