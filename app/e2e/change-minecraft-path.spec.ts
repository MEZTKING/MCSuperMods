/**
 * Change anything in Minecraft end to end (ADR 0150, B1231). The "Minecraft" is a made-up
 * `.minecraft` folder: its client jar holds MSM's own stand-ins at Minecraft's paths (pictures
 * from `makePng`, a language file with MSM's words, a recipe, a loot table, a tag and a building
 * MSM wrote) and its asset store MSM's own `sounds.json` with a tone MSM wrote
 * (`test/helpers/synthetic-asset-store.ts`). No Mojang file is read or written, and nothing goes
 * to the network (`watchNetwork`).
 *
 * 1. Home's **Change something in Minecraft** says the Minecraft folder is not set up, offers the
 *    set-up, and lists the game's files once Minecraft has been played (its jar and store there).
 * 2. Words: English changed, Diamond renamed in **Minecraft's lines**, the words view drawing the
 *    new name beside Minecraft's, and **Put Minecraft's back** on that line.
 * 3. A recipe: **Change this in Minecraft** opens the Recipe Studio, the count changed,
 *    **Compare with Minecraft's** draws both, the data pack holds
 *    `data/minecraft/recipe/<path>.json`, **Put Minecraft's back** takes it out and Undo brings
 *    it back.
 * 4. A sound event: the Sounds Studio's **Replace with my sound…** and **Play yours**.
 * 5. A loot table: **Start from this…** under a name, in the user's own namespace, with
 *    **Roll it**.
 * 6. A tag: one of Minecraft's entries taken out, and the sentence that says what that does.
 * 7. A building: Minecraft's structure template opens in the Structure Studio.
 * 8. A screen picture: changed in the painter, Minecraft's sidecar kept beside it in the resource
 *    pack.
 * 9. The sidebar's **Changes to Minecraft** and the Fabric jar dialog's count.
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type StructureTemplateData,
  structureTemplateToNbt,
  writeNbt,
} from '@msm/plugin-structures';
import { defaultTargetId, targetById } from '@msm/targets';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { makeOfficialDir } from '../test/helpers/fake-launchers';
import { makeAssetStore } from '../test/helpers/synthetic-asset-store';
import { KEPT_ENTRIES, makePng } from '../test/helpers/synthetic-jar';
import {
  fakeAudioOut,
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openExport,
  openToolbarMenu,
  outputDir,
  playedSounds,
  saveMod,
} from './fixtures';
import { oggVorbis } from './ogg';
import { watchNetwork } from './search-helpers';

/** The project folder name; a new project's namespace is derived from it. */
const NAMESPACE = 'msm_change_mc';

/** The built-in default target (new projects use it). */
function defaultTarget() {
  const bundle = targetById(defaultTargetId);
  if (bundle === undefined) throw new Error('No default target.');
  return bundle.target;
}

function json(value: unknown): Uint8Array {
  return strToU8(`${JSON.stringify(value, null, 2)}\n`);
}

/** MSM's own building: a 3 by 2 by 3 floor of cobblestone with one oak log post. */
function standInBuilding(dataVersion: number): Uint8Array {
  const data: StructureTemplateData = {
    size: [3, 2, 3],
    palette: ['minecraft:cobblestone', 'minecraft:oak_log[axis=y]'],
    blocks: [
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      [2, 0, 0, 0],
      [0, 0, 1, 0],
      [1, 0, 1, 0],
      [2, 0, 1, 0],
      [0, 0, 2, 0],
      [1, 0, 2, 0],
      [2, 0, 2, 0],
      [1, 1, 1, 1],
    ],
  };
  return writeNbt(structureTemplateToNbt(data, dataVersion));
}

/** The screen sprite's sidecar (MSM's own numbers). */
const BUTTON_SIDECAR = {
  gui: { scaling: { type: 'nine_slice', width: 40, height: 8, border: 2 } },
};

/**
 * A client jar of MSM-made stand-ins at Minecraft's paths: every byte is written here (the
 * pictures by `makePng`, the data with MSM's own made-up contents).
 */
function standInJar(dataVersion: number): Uint8Array {
  const assets = 'assets/minecraft';
  const data = 'data/minecraft';
  return zipSync(
    {
      'META-INF/MANIFEST.MF': strToU8('Manifest-Version: 1.0\r\n'),
      ...KEPT_ENTRIES,
      [`${assets}/lang/en_us.json`]: json({
        'block.minecraft.msm_test': 'MSM Test Block',
        'block.minecraft.stone': 'Stone',
        'item.minecraft.diamond': 'Diamond',
        'item.minecraft.stick': 'Stick',
        'subtitles.entity.cow.ambient': 'Cow moos',
      }),
      [`${assets}/textures/block/stone.png`]: makePng(16, 16),
      [`${assets}/textures/gui/sprites/widget/button.png`]: makePng(40, 8),
      [`${assets}/textures/gui/sprites/widget/button.png.mcmeta`]: json(BUTTON_SIDECAR),
      [`${data}/recipe/stone_bricks.json`]: json({
        type: 'minecraft:crafting_shaped',
        category: 'building',
        key: { '#': 'minecraft:gravel' },
        pattern: ['#', '#'],
        result: { count: 2, id: 'minecraft:stone_bricks' },
      }),
      [`${data}/loot_table/blocks/stone.json`]: json({
        type: 'minecraft:block',
        pools: [
          {
            rolls: 1,
            entries: [
              { type: 'minecraft:item', name: 'minecraft:gravel', weight: 3 },
              { type: 'minecraft:item', name: 'minecraft:flint', weight: 1 },
            ],
          },
        ],
      }),
      [`${data}/tags/block/mineable/shovel.json`]: json({
        values: ['minecraft:dirt', 'minecraft:gravel', 'minecraft:sand'],
      }),
      [`${data}/structure/igloo/top.nbt`]: standInBuilding(dataVersion),
    },
    { level: 6, mtime: new Date(2000, 0, 1) },
  );
}

/** The asset store's objects: MSM's own `sounds.json` and a one-second tone MSM writes. */
function standInStore(): Record<string, Uint8Array> {
  return {
    'minecraft/sounds.json': json({
      'entity.cow.ambient': {
        sounds: ['mob/cow/say1'],
        subtitle: 'subtitles.entity.cow.ambient',
      },
    }),
    'minecraft/sounds/mob/cow/say1.ogg': new Uint8Array(oggVorbis(1, 1)),
  };
}

let base: string | undefined;
let launched: LaunchedApp | undefined;

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

/** Opens Home's tile and waits for the picker's groups. */
async function openPicker(window: Page): Promise<Locator> {
  await window.getByTestId('toolbar-home').click();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();
  await home.getByTestId('home-tile-minecraft-texture').click();
  const files = window.getByTestId('mc-files-dialog');
  await expect(files).toBeVisible();
  await expect(files.getByTestId('mc-files-group-pictures')).toBeVisible({ timeout: 30_000 });
  return files;
}

/** Picks one of the picker's files by its path in a group. */
async function pick(files: Locator, group: string, path: string): Promise<void> {
  await files.getByTestId(`mc-files-group-${group}`).click();
  const entry = files.getByTestId(`mc-files-entry-${path.replace(/[^a-z0-9]+/gi, '-')}`);
  await expect(entry).toBeVisible();
  await entry.click();
}

/**
 * The project's element file named `<name>.json` below `content/<namespace>/<folder>/` (the
 * folder's own subfolders included), read as JSON, or `null` when there is none.
 */
function readElement(projectDir: string, namespace: string, folder: string, name: string) {
  const root = join(projectDir, 'content', namespace, folder);
  if (!existsSync(root)) return null;
  const found = readdirSync(root, { recursive: true, encoding: 'utf8' }).find(
    (path) => path === `${name}.json` || path.endsWith(`/${name}.json`),
  );
  return found === undefined
    ? null
    : (JSON.parse(readFileSync(join(root, found), 'utf8')) as unknown);
}

test('change anything in Minecraft: words, a recipe, a sound, drops, a tag, a building, a screen picture', async () => {
  test.setTimeout(300_000);
  const target = defaultTarget();
  const version = target.mcVersion;
  base = mkdtempSync(join(tmpdir(), 'msm-change-mc-'));
  const folders = {
    projectDir: join(base, NAMESPACE),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  // A Minecraft folder where the version has not been played yet: no client jar, no store.
  const minecraftDir = await makeOfficialDir(join(base, 'minecraft'));
  mkdirSync(folders.msmHome, { recursive: true });
  writeFileSync(
    join(folders.msmHome, 'settings.json'),
    `${JSON.stringify({ minecraftDir }, null, 2)}\n`,
  );
  mkdirSync(outputDir, { recursive: true });
  const mySound = join(base, 'my_moo.ogg');
  writeFileSync(mySound, oggVorbis(2, 1));

  launched = await launchApp({ reuse: folders, pickFiles: [mySound] });
  const { app, window } = launched;
  const network = await watchNetwork(app);
  await window.waitForLoadState('domcontentloaded');
  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${NAMESPACE}:pack`)).toBeVisible();

  // 1. Home's tile: not set up, then Minecraft's files. ------------------------------------------
  await window.getByTestId('toolbar-home').click();
  const home = window.getByTestId('home');
  await expect(home.getByTestId('home-tile-minecraft-texture')).toContainText(
    'Change something in Minecraft',
  );
  await home.getByTestId('home-tile-minecraft-texture').click();
  let files = window.getByTestId('mc-files-dialog');
  await expect(files.getByTestId('mc-files-not-set-up')).toBeVisible();
  // Minecraft is played once: its client jar and its asset store arrive.
  await makeOfficialDir(minecraftDir, { jars: { [version]: standInJar(target.dataVersion) } });
  await makeAssetStore(minecraftDir, version, standInStore());
  await files.getByTestId('mc-files-set-up').click();
  const settings = window.getByTestId('settings-dialog');
  await expect(settings).toBeVisible();
  await window.getByTestId('settings-close').click();
  await expect(settings).toBeHidden();
  if (!(await files.isVisible())) {
    await home.getByTestId('home-tile-minecraft-texture').click();
    files = window.getByTestId('mc-files-dialog');
  }
  await expect(files.getByTestId('mc-files-not-set-up')).toHaveCount(0, { timeout: 30_000 });
  for (const group of ['pictures', 'sounds', 'words', 'crafting', 'drops', 'tags', 'buildings']) {
    await expect(files.getByTestId(`mc-files-group-${group}`)).toBeVisible();
  }
  await files.screenshot({ path: join(outputDir, 'change-minecraft-picker.png') });

  // 2. Words: rename Diamond, see it drawn, put Minecraft's back. -------------------------------
  await pick(files, 'words', 'assets/minecraft/lang/en_us.json');
  await files.getByTestId('mc-files-change').click();
  await expect(files).toBeHidden();
  const lines = window.getByTestId('lang-lines');
  await expect(lines).toBeVisible({ timeout: 30_000 });
  await lines.getByTestId('lang-lines-search').fill('diamond');
  const diamond = lines.getByTestId('lang-line-text-item.minecraft.diamond');
  await expect(diamond).toHaveAttribute('placeholder', 'Diamond');
  await diamond.fill('Shiny gem');
  const words = window.getByTestId('words-view');
  await expect(words).toBeVisible();
  await expect(words).toContainText('Diamond');
  const yours = words.getByTestId('words-yours');
  if ((await yours.getAttribute('data-drawn')) === 'yes') {
    await expect(yours).toHaveAttribute('aria-label', 'Yours: Shiny gem');
  } else {
    await expect(yours).toHaveText('Shiny gem');
  }
  await saveMod(window);
  await expect
    .poll(() => readElement(folders.projectDir, 'minecraft', 'lang', 'en_us'))
    .toMatchObject({ data: { 'item.minecraft.diamond': 'Shiny gem' } });
  await window.screenshot({ path: join(outputDir, 'change-minecraft-words.png') });
  await lines.getByTestId('lang-line-back-item.minecraft.diamond').click();
  await expect(diamond).toHaveValue('');
  await expect(lines.getByTestId('lang-line-back-item.minecraft.diamond')).toHaveCount(0);

  // 3. A recipe: change, count, compare, the data pack, put back, undo. -------------------------
  files = await openPicker(window);
  await pick(files, 'crafting', 'data/minecraft/recipe/stone_bricks.json');
  await files.getByTestId('mc-files-change').click();
  await expect(files).toBeHidden();
  const recipe = window.getByTestId('recipe-studio');
  await expect(recipe).toBeVisible({ timeout: 30_000 });
  const count = recipe.getByTestId('recipe-result-section').getByLabel('Count', { exact: true });
  await expect(count).toHaveValue('2');
  await count.fill('5');
  await count.press('Tab');
  await saveMod(window);
  await expect
    .poll(() => readElement(folders.projectDir, 'minecraft', 'recipe', 'stone_bricks'))
    .toMatchObject({ data: { result: { count: 5 } } });
  const banner = window.getByTestId('minecraft-change-banner');
  await expect(banner.getByTestId('minecraft-change-title')).toHaveText(
    'This changes Minecraft itself',
  );
  await banner.getByTestId('minecraft-change-compare').click();
  const compare = banner.getByTestId('compare-view');
  await expect(compare).toBeVisible({ timeout: 30_000 });
  await expect(compare.getByTestId('compare-data-minecraft')).toBeVisible();
  await expect(compare.getByTestId('compare-data-yours')).toBeVisible();
  await window.screenshot({ path: join(outputDir, 'change-minecraft-recipe-compare.png') });
  await banner.getByTestId('minecraft-change-compare').click();

  await openExport(window, 'export-data-zip');
  await expect
    .poll(() => readdirSync(folders.outDir).filter((name) => name.endsWith('.zip')), {
      timeout: 20_000,
    })
    .toHaveLength(1);
  const dataZip = readdirSync(folders.outDir).find((name) => name.endsWith('.zip')) as string;
  const dataEntries = unzipSync(new Uint8Array(readFileSync(join(folders.outDir, dataZip))));
  const exported = dataEntries['data/minecraft/recipe/stone_bricks.json'];
  expect(exported).toBeDefined();
  expect(JSON.parse(new TextDecoder().decode(exported))).toMatchObject({ result: { count: 5 } });
  rmSync(join(folders.outDir, dataZip));

  await banner.getByTestId('minecraft-change-put-back').click();
  await saveMod(window);
  await expect
    .poll(() => readElement(folders.projectDir, 'minecraft', 'recipe', 'stone_bricks'))
    .toBeNull();
  await window.getByTestId('toolbar-undo').click();
  await saveMod(window);
  await expect
    .poll(() => readElement(folders.projectDir, 'minecraft', 'recipe', 'stone_bricks'))
    .toMatchObject({ data: { result: { count: 5 } } });

  // 4. A sound event: replace Minecraft's moo with the user's own sound, and play it. ---------
  await fakeAudioOut(window);
  files = await openPicker(window);
  await pick(files, 'sounds', 'minecraft/sounds.json-entity.cow.ambient');
  await files.getByTestId('mc-files-change').click();
  await expect(files).toBeHidden();
  const event = window.getByTestId('sounds-event-entity.cow.ambient');
  await expect(event).toBeVisible({ timeout: 30_000 });
  await expect(event).toContainText('Cow moos');
  await expect(event.getByTestId('sounds-mc-file-entity.cow.ambient-0')).toBeVisible();
  await event.getByTestId('sounds-replace-entity.cow.ambient').click();
  await expect(event).toHaveAttribute('data-replaces', 'true');
  await expect(event.getByTestId('sounds-own-entity.cow.ambient-0')).toBeVisible();
  const play = event.getByTestId('sounds-play-yours-entity.cow.ambient');
  const before = (await playedSounds(window)).length;
  await play.click();
  await expect.poll(async () => (await playedSounds(window)).length).toBe(before + 1);
  // The user's two-second sound plays, not Minecraft's one-second tone.
  expect((await playedSounds(window))[before]?.seconds).toBeCloseTo(2, 3);
  await saveMod(window);
  await expect
    .poll(() => readElement(folders.projectDir, 'minecraft', 'sounds', 'sounds'))
    .toMatchObject({ data: { 'entity.cow.ambient': { replace: true } } });
  await window.screenshot({ path: join(outputDir, 'change-minecraft-sound.png') });

  // 5. A loot table: start my own from Minecraft's, named, with Roll it. ----------------------
  files = await openPicker(window);
  await pick(files, 'drops', 'data/minecraft/loot_table/blocks/stone.json');
  await files.getByTestId('mc-files-start').click();
  await files.getByTestId('mc-files-name').fill('Gravelly stone');
  await files.getByTestId('mc-files-start-confirm').click();
  await expect(files).toBeHidden();
  // Named in the user's own namespace (where in it the copy keeps Minecraft's folder or not).
  const ownRow = window
    .getByTestId(`element-row-${NAMESPACE}:blocks/gravelly_stone`)
    .or(window.getByTestId(`element-row-${NAMESPACE}:gravelly_stone`));
  await expect(ownRow).toHaveAttribute('aria-current', 'true', { timeout: 30_000 });
  const roll = window.getByTestId('editor-preview').getByTestId('live-view').first();
  await expect(roll).toBeVisible({ timeout: 30_000 });
  const odds = roll.getByTestId('odds');
  await expect(odds.getByTestId('odds-row-0')).toHaveAttribute('data-item', 'minecraft:gravel', {
    timeout: 30_000,
  });

  // 6. A tag: take one of Minecraft's entries out, and the sentence that says what that does. -
  files = await openPicker(window);
  await pick(files, 'tags', 'data/minecraft/tags/block/mineable/shovel.json');
  await files.getByTestId('mc-files-change').click();
  await expect(files).toBeHidden();
  const tag = window.getByTestId('tag-change');
  await expect(tag).toBeVisible({ timeout: 30_000 });
  await expect(tag.getByTestId('tag-minecraft-entry')).toHaveCount(3);
  await expect(tag.getByTestId('tag-change-line')).toHaveAttribute('data-replaces', 'false');
  await tag.getByRole('button', { name: /^Take .*Sand.* out$/ }).click();
  const line = tag.getByTestId('tag-change-line');
  await expect(line).toHaveAttribute('data-replaces', 'true');
  await expect(line).toContainText('what other mods add to it goes too');
  await saveMod(window);
  await expect
    .poll(() => readElement(folders.projectDir, 'minecraft', 'tags', 'shovel'))
    .toMatchObject({ data: { replace: true, values: ['minecraft:dirt', 'minecraft:gravel'] } });

  // 7. A building: Minecraft's template in the Structure Studio. ------------------------------
  files = await openPicker(window);
  await pick(files, 'buildings', 'data/minecraft/structure/igloo/top.nbt');
  await files.getByTestId('mc-files-change').click();
  await expect(files).toBeHidden();
  await expect(window.getByTestId('structure-studio')).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('minecraft-change-banner')).toBeVisible();

  // 8. A screen picture: painted, and Minecraft's sidecar kept beside it. ---------------------
  files = await openPicker(window);
  await pick(files, 'pictures', 'assets/minecraft/textures/gui/sprites/widget/button.png');
  await files.getByTestId('mc-files-change').click();
  await expect(files).toBeHidden();
  const painter = window.getByTestId('texture-editor');
  await expect(painter).toBeVisible();
  await painter.getByTestId('texture-canvas').click({ position: { x: 4, y: 4 } });
  await painter.getByTestId('texture-save').click();
  await expect(painter).toBeHidden();
  const button = join(
    folders.projectDir,
    'assets',
    'minecraft',
    'textures',
    'gui',
    'sprites',
    'widget',
    'button.png',
  );
  await expect.poll(() => existsSync(`${button}.mcmeta`)).toBe(true);
  expect(JSON.parse(readFileSync(`${button}.mcmeta`, 'utf8'))).toEqual(BUTTON_SIDECAR);
  await openToolbarMenu(window, 'toolbar-export-menu');
  await window.getByTestId('export-resource-zip').click();
  await expect
    .poll(() => readdirSync(folders.outDir).filter((name) => name.endsWith('.zip')), {
      timeout: 20_000,
    })
    .toHaveLength(1);
  const packZip = readdirSync(folders.outDir).find((name) => name.endsWith('.zip')) as string;
  const pack = unzipSync(new Uint8Array(readFileSync(join(folders.outDir, packZip))));
  const sprite = 'assets/minecraft/textures/gui/sprites/widget/button.png';
  expect(pack[sprite]).toEqual(new Uint8Array(readFileSync(button)));
  expect(JSON.parse(new TextDecoder().decode(pack[`${sprite}.mcmeta`]))).toEqual(BUTTON_SIDECAR);

  // 9. The sidebar's Changes to Minecraft, and the Fabric jar dialog's count. ------------------
  const changes = window.getByRole('region', { name: 'Changes to Minecraft' });
  await expect(changes.getByTestId('element-row-minecraft:stone_bricks')).toBeVisible();
  await expect(changes.getByTestId('element-row-minecraft:sounds')).toBeVisible();
  await expect(changes.getByTestId('element-row-minecraft:mineable/shovel')).toBeVisible();
  await openExport(window, 'export-fabric-jar');
  const jar = window.getByTestId('fabric-jar-dialog');
  await expect(jar).toBeVisible();
  // Five things (English, the recipe, the sounds, the tag, the building) and the screen picture.
  await expect(jar.getByTestId('fabric-jar-minecraft-changes')).toHaveText(
    "Changes 6 of Minecraft's own files.",
  );
  await window.screenshot({ path: join(outputDir, 'change-minecraft-path.png') });
  await window.keyboard.press('Escape');

  expect(await network()).toEqual([]);
});
