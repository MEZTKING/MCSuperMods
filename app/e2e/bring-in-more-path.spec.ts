/**
 * Bring in, the approved reserves (ADR 0151's amendment R1 to R4; brief B1346 after B1257 to
 * B1260, B1343 and B1344), end to end over MSM's own made-up modpack, Bedrock pack and jar written
 * here at test time: no pack, mod, modpack, picture, sound or class file of anyone else's, and
 * nothing of Minecraft's or Microsoft's. Bedrock's folder and file names come from the default
 * target's Bedrock facts, Minecraft's version and Fabric Loader from its facts. Modrinth is a
 * local stub (`MSM_E2E_MODRINTH`), the modpack's files from other hosts another
 * (`MSM_E2E_MRPACK_FILES`, B1352), and `watchNetwork` fails the run on any other request.
 *
 * 1. **Bring in a modpack…** in the Modpack Studio: a made-up `.mrpack` with one mod on Modrinth's
 *    host, one file from GitHub, one from GitHub's file host whose bytes are not the ones named,
 *    and overrides on every side. Its review **What this modpack is made of** names Minecraft and
 *    the loader, finds the mod by one batched call to the stub with its licence, lists both files
 *    with **Download them**, which asks the files stub for them (nothing leaves the machine):
 *    the GitHub file is kept in MSM's download folder under its SHA-512 and the wrong one is left
 *    out in words. The review counts the kept files and names the pack inside. **Bring it in** writes the modpack; the Studio shows its
 *    mod and its kept files, a kept text file shown; **Export modpack (.mrpack)…** writes an
 *    index that pins the mod and overrides that hold the kept files byte for byte.
 * 2. **Find online**: the chip **Modpacks** and its note, with nothing sent; **From another site**'s
 *    CurseForge sentence, with no request to CurseForge ever.
 * 3. **Bring in a pack or mod from a file…** on the same `.mrpack`: the refused step's **Open it in
 *    the Modpack Studio** opens the Studio's review of it.
 * 4. A second launch: a made-up Bedrock resource pack (`.mcpack`: PNG and TGA pictures, an Ogg, a
 *    WAV, `.lang` words) through **Bring in a pack or mod from a file…**, its card **What this
 *    Bedrock pack is made of**, **Bring it in**, a picture shown larger and the words on **What
 *    this mod does**.
 * 5. A made-up Fabric mod (all rights reserved) from a made-up Prism Launcher instance, **Change
 *    this mod**, a picture changed, then **Make a changed copy for my game**: no **Save it as a
 *    file…** and the licence's sentence instead; **Put it in my game…** into the instance moves
 *    the mod's own file aside; **Put the original back** swaps them again.
 */

import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { defaultTargetId, targetById } from '@msm/targets';
import { strFromU8, unzipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  jsonText,
  type MadeUpFiles,
  madeUpBedrockResourcePack,
  madeUpClassFile,
  madeUpDataPack,
  madeUpModrinthFile,
  madeUpMrpack,
  zipOf,
} from '../../packages/interop/test/helpers/made-up-packs';
import { makeMmcRoot } from '../test/helpers/fake-launchers';
import { type FileStub, type LaunchedApp, launchApp, outputDir, startFileStub } from './fixtures';
import { checkerPng } from './png';
import { watchNetwork } from './search-helpers';

const MODPACK_NAME = 'MSM Soft Stone Pack';
const MOD_TITLE = 'MSM Soft Stone';
const MOD_PROJECT = 'MsmProjA';
const MOD_VERSION = 'MsmVersA';
const HELPER_JAR = 'msm-helper.jar';
const HELPER_URL = `https://github.com/msm-made-up/msm-helper/releases/download/1/${HELPER_JAR}`;
const BROKEN_JAR = 'msm-broken.jar';
const BROKEN_URL = `https://raw.githubusercontent.com/msm-made-up/msm-helper/main/${BROKEN_JAR}`;
/** The bytes the modpack names for {@link BROKEN_JAR}; the files stub serves others. */
const BROKEN_NAMED = new TextEncoder().encode('MSM made-up bytes the modpack names\n');
const BROKEN_SERVED = new TextEncoder().encode('MSM made-up bytes that are not the named file\n');
const KEPT_CONFIG = 'config/msm-soft-stone.toml';
const KEPT_CONFIG_TEXT = 'softness = 3\n';
const KEPT_OPTIONS = 'options.txt';
const KEPT_OPTIONS_TEXT = 'msmMadeUp:true\n';
const KEPT_DATA_PACK = 'datapacks/msm-made-up-data.zip';
const INSTANCE = 'MSM Copy Test';
const JAR = 'msm-glow-mod.jar';
const GLOW = 'msm_glow';
const GLOW_NAME = 'MSM Glow Mod';

/** The default target's facts: the Minecraft and Fabric Loader the made-up modpack names. */
function target() {
  const bundle = targetById(defaultTargetId);
  if (bundle === undefined) throw new Error(`No target ${defaultTargetId}.`);
  return bundle.target;
}

/** The default target's Bedrock add-on facts, the names a Bedrock pack is laid out with. */
async function bedrockFacts(): Promise<BedrockAddonFacts> {
  const load = target().loadBedrockAddonFacts;
  if (load === undefined) throw new Error('The default target has no Bedrock add-on facts.');
  return load();
}

/** The GitHub file the modpack downloads: MSM's own made-up mod. */
function helperJar(): Uint8Array {
  return zipOf({
    'fabric.mod.json': jsonText({
      schemaVersion: 1,
      id: 'msm_helper',
      version: '1.0.0',
      name: 'MSM Helper',
    }),
  });
}

function sha(bytes: Uint8Array, algorithm: 'sha1' | 'sha512'): string {
  return createHash(algorithm).update(bytes).digest('hex');
}

/** The made-up modpack: a Modrinth mod, two files from GitHub and overrides on every side. */
function modpackFile(helper: Uint8Array): Uint8Array {
  const facts = target();
  const loader = facts.fabric?.loader;
  if (loader === undefined) throw new Error('The default target has no Fabric Loader.');
  const overrides: { both: MadeUpFiles; client: MadeUpFiles; server: MadeUpFiles } = {
    both: { [KEPT_CONFIG]: KEPT_CONFIG_TEXT, [KEPT_DATA_PACK]: zipOf(madeUpDataPack()) },
    client: { [KEPT_OPTIONS]: KEPT_OPTIONS_TEXT },
    server: { 'server.properties': 'motd=MSM made-up server\n' },
  };
  return zipOf(
    madeUpMrpack({
      index: {
        name: MODPACK_NAME,
        summary: 'A modpack MSM made up for its tests',
        dependencies: { minecraft: facts.mcVersion, 'fabric-loader': loader },
      },
      files: [
        madeUpModrinthFile('msm-soft-stone', 'a'),
        {
          path: `mods/${HELPER_JAR}`,
          hashes: { sha1: sha(helper, 'sha1'), sha512: sha(helper, 'sha512') },
          downloads: [HELPER_URL],
          fileSize: helper.byteLength,
        },
        {
          path: `mods/${BROKEN_JAR}`,
          hashes: { sha1: sha(BROKEN_NAMED, 'sha1'), sha512: sha(BROKEN_NAMED, 'sha512') },
          downloads: [BROKEN_URL],
          fileSize: BROKEN_SERVED.byteLength,
        },
      ],
      overrides,
    }),
  );
}

/** A made-up Fabric mod: metadata, its class, a picture and its words; all rights reserved. */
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
      depends: { fabricloader: '*', minecraft: `~${target().mcVersion}` },
    }),
    'msm/glow/GlowMod.class': madeUpClassFile({ name: 'msm/glow/GlowMod' }),
    [`assets/${GLOW}/textures/item/glow_dust.png`]: new Uint8Array(
      checkerPng(16, [240, 220, 90, 255], [200, 160, 40, 255]),
    ),
    [`assets/${GLOW}/lang/en_us.json`]: jsonText({ [`item.${GLOW}.glow_dust`]: 'Glow Dust' }),
  });
}

/** A local Modrinth stub: the batched look-up by SHA-512 and the projects' titles. */
interface Stub {
  readonly base: string;
  readonly requests: string[];
  close(): Promise<void>;
}

async function startStub(): Promise<Stub> {
  const requests: string[] = [];
  let base = '';
  const mod = madeUpModrinthFile('msm-soft-stone', 'a');
  const server: Server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    requests.push(`${request.method} ${url.pathname}${url.search}`);
    const json = (status: number, value: unknown): void => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(value));
    };
    if (request.method === 'POST' && url.pathname === '/v2/version_files') {
      let body = '';
      request.on('data', (chunk: Buffer) => {
        body += chunk.toString('utf8');
      });
      request.on('end', () => {
        const asked = (JSON.parse(body) as { hashes?: string[] }).hashes ?? [];
        const answer: Record<string, unknown> = {};
        const sha512 = mod.hashes?.sha512 ?? '';
        if (asked.includes(sha512)) {
          answer[sha512] = {
            id: MOD_VERSION,
            project_id: MOD_PROJECT,
            version_number: '1.0.0',
            loaders: ['fabric'],
            game_versions: [target().mcVersion],
            files: [
              {
                hashes: mod.hashes,
                url: `${base}/files/msm-soft-stone.jar`,
                filename: 'msm-soft-stone.jar',
                size: mod.fileSize,
                primary: true,
              },
            ],
          };
        }
        json(200, answer);
      });
      return;
    }
    if (url.pathname === '/v2/projects') {
      json(200, [
        {
          id: MOD_PROJECT,
          title: MOD_TITLE,
          license: { id: 'MIT', name: 'MIT License', url: null },
        },
      ]);
      return;
    }
    json(404, { error: 'not_found' });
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
const launches: LaunchedApp[] = [];
let stub: Stub | undefined;
let fileStub: FileStub | undefined;

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  await stub?.close();
  stub = undefined;
  await fileStub?.close();
  fileStub = undefined;
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** Runs a palette command by typing `query` and clicking `command-<id>`. */
async function palette(window: Page, query: string, id: string): Promise<void> {
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const box = window.getByTestId('command-palette');
  await expect(box).toBeVisible();
  await box.getByTestId('command-palette-input').fill(query);
  await box.getByTestId(`command-${id}`).click();
  await expect(box).toBeHidden();
}

/** Waits for the Bring in dialog's review. */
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

/** Fails on any request but the stubs'; never one to CurseForge. */
async function onlyTheStub(network: () => Promise<string[]>): Promise<void> {
  const sent = await network();
  expect(sent.filter((url) => /curseforge/i.test(url))).toEqual([]);
  expect(
    sent.filter(
      (url) => !url.startsWith(stub?.base ?? '-') && !url.startsWith(fileStub?.base ?? '-'),
    ),
  ).toEqual([]);
}

test('Bring in more: a Modrinth modpack, the Modpacks chip, CurseForge, a Bedrock pack and a changed copy', async () => {
  test.setTimeout(480_000);
  base = mkdtempSync(join(tmpdir(), 'msm-bring-in-more-'));
  const folders = {
    projectDir: join(base, 'project'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
    modpackDir: join(base, 'modpack'),
  };
  for (const dir of Object.values(folders)) mkdirSync(dir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });

  // The made-up modpack, the Bedrock pack and the made-up game folder. -------------------------
  const helper = helperJar();
  const mrpack = join(base, 'msm-soft-stone.mrpack');
  writeFileSync(mrpack, modpackFile(helper));
  const facts = await bedrockFacts();
  const mcpack = join(base, `msm-made-up-looks${facts.paths.extensions.pack}`);
  writeFileSync(mcpack, zipOf(madeUpBedrockResourcePack(facts)));
  const prism = await makeMmcRoot(join(base, 'PrismLauncher'), {
    instances: [
      {
        folder: INSTANCE,
        name: INSTANCE,
        mcVersion: target().mcVersion,
        loader: { uid: 'net.fabricmc.fabric-loader', version: '0.1.0' },
        worlds: [],
      },
    ],
  });
  const gameMods = join(prism.gameDir(INSTANCE), 'mods');
  mkdirSync(gameMods, { recursive: true });
  writeFileSync(join(gameMods, JAR), glowJar());
  writeFileSync(
    join(folders.msmHome, 'settings.json'),
    `${JSON.stringify(
      { launchers: { curseForgeRoots: [], multimcRoots: [], prismDataDirs: [prism.root] } },
      null,
      2,
    )}\n`,
  );
  stub = await startStub();
  // The files from GitHub's hosts, served on this machine under each file's own address.
  fileStub = await startFileStub({
    [HELPER_URL.slice('https://'.length)]: helper,
    [BROKEN_URL.slice('https://'.length)]: BROKEN_SERVED,
  });

  let launched = await launchApp({
    reuse: folders,
    pickFiles: [mrpack],
    modrinth: stub.base,
    mrpackFiles: fileStub.base,
  });
  launches.push(launched);
  let { window } = launched;
  let network = await watchNetwork(launched.app);
  const pageErrors: string[] = [];
  window.on('pageerror', (error) => pageErrors.push(error.message));
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });
  await expect(window.getByTestId('home')).toBeVisible({ timeout: 30_000 });
  // MSM's download folder starts without the GitHub files: Download them fetches them.
  const userData = await launched.app.evaluate(({ app }) => app.getPath('userData'));
  const downloads = join(userData, 'downloads', 'modpack-files');
  expect(existsSync(downloads)).toBe(false);

  // 1. Bring in a modpack… in the Modpack Studio. -----------------------------------------------
  await palette(window, 'modpacks', 'modpacks');
  const studio = window.getByTestId('modpacks-dialog');
  await expect(studio).toBeVisible();
  expect(stub.requests).toEqual([]);
  await studio.getByTestId('modpack-bring-in').first().click();
  let modpackReview = studio.getByTestId('modpack-bring-in-review');
  await expect(modpackReview).toBeVisible({ timeout: 60_000 });
  await expect(modpackReview).toContainText('What this modpack is made of');
  await expect(modpackReview).toContainText(MODPACK_NAME);
  await expect(modpackReview.getByTestId('modpack-bring-in-made-for')).toHaveText(
    `Made for Minecraft ${target().mcVersion} with Fabric Loader ${target().fabric?.loader}.`,
  );
  // The Modrinth mod, found by one batched call with its licence.
  const mods = modpackReview.getByTestId('modpack-bring-in-mod');
  await expect(mods).toHaveCount(1, { timeout: 30_000 });
  await expect(mods).toContainText(MOD_TITLE);
  await expect(mods).toContainText('MIT');
  expect(stub.requests.filter((line) => line.startsWith('POST /v2/version_files'))).toHaveLength(1);
  // The GitHub files, downloaded only on Download them, over the files stub, and checked.
  const downloadRows = modpackReview.getByTestId('modpack-bring-in-download');
  await expect(downloadRows).toHaveCount(2);
  const download = downloadRows.filter({ hasText: HELPER_JAR });
  const broken = downloadRows.filter({ hasText: BROKEN_JAR });
  await expect(download).toContainText('github.com');
  await expect(download).toContainText('Not downloaded yet.');
  await expect(broken).toContainText('raw.githubusercontent.com');
  await expect(broken).toContainText('Not downloaded yet.');
  expect(fileStub.requests).toEqual([]);
  await modpackReview.getByTestId('modpack-bring-in-download-them').click();
  await expect(download).toContainText('Downloaded and checked.', { timeout: 30_000 });
  await expect(broken).toContainText(
    `The download of ${BROKEN_JAR} is not the file the modpack names, so MCSuperMods leaves it out.`,
  );
  expect(fileStub.requests).toEqual([
    `/files/${HELPER_URL.slice('https://'.length)}`,
    `/files/${BROKEN_URL.slice('https://'.length)}`,
  ]);
  // The GitHub file kept under its SHA-512 with those very bytes; the wrong one not kept.
  expect(readdirSync(downloads)).toEqual([sha(helper, 'sha512')]);
  expect(sha(new Uint8Array(readFileSync(join(downloads, sha(helper, 'sha512')))), 'sha512')).toBe(
    sha(helper, 'sha512'),
  );
  // The kept files by side, and the pack inside.
  const kept = modpackReview.getByTestId('modpack-bring-in-kept');
  await expect(kept).toContainText('4 files of settings and extras: 2 for both, 1 for players’');
  await expect(kept).toContainText(KEPT_CONFIG);
  await expect(modpackReview.getByTestId('modpack-bring-in-packs')).toContainText(
    'msm-made-up-data.zip',
  );
  await modpackReview.screenshot({ path: join(outputDir, 'bring-in-more-path-modpack.png') });
  await modpackReview.getByTestId('modpack-bring-in-go').click();
  await expect(modpackReview).toBeHidden({ timeout: 60_000 });
  await expect(studio.getByTestId('modpack-message')).toContainText(
    `Brought in ${MODPACK_NAME}: 1 mod from Modrinth and 5 files kept as they are.`,
  );
  expect(existsSync(join(folders.modpackDir, 'msm.modpack.json'))).toBe(true);

  // The modpack in the Studio: its Modrinth mod and its kept files, one shown.
  await expect(studio.getByTestId('modpack-mod')).toContainText(MOD_TITLE);
  await expect(studio.getByTestId('modpack-kept-count')).toContainText('5 files kept as they are');
  await expect(studio.getByTestId('modpack-kept-pack')).toContainText('msm-made-up-data');
  await studio.getByTestId('modpack-kept-file').filter({ hasText: KEPT_CONFIG }).click();
  await expect(studio.getByTestId('modpack-kept-shown')).toContainText('softness = 3');

  // Export modpack (.mrpack)…: the mod pinned, the kept files back in the overrides.
  await studio.getByTestId('modpack-export').click();
  const mrpacks = (): string[] =>
    readdirSync(folders.outDir).filter((name) => name.endsWith('.mrpack'));
  await expect.poll(mrpacks, { timeout: 60_000 }).toHaveLength(1);
  const exported = join(folders.outDir, mrpacks()[0] ?? '');
  await expect
    .poll(() => {
      try {
        return Object.keys(unzipSync(new Uint8Array(readFileSync(exported)))).length;
      } catch {
        return 0;
      }
    })
    .toBeGreaterThan(0);
  const entries = unzipSync(new Uint8Array(readFileSync(exported)));
  const index = JSON.parse(strFromU8(entries['modrinth.index.json'] ?? new Uint8Array())) as {
    name?: string;
    files?: { path: string; downloads: string[] }[];
    dependencies?: Record<string, string>;
  };
  expect(index.name).toBe(MODPACK_NAME);
  expect(index.dependencies?.minecraft).toBe(target().mcVersion);
  expect(index.files?.map((file) => file.path)).toContain('mods/msm-soft-stone.jar');
  expect(strFromU8(entries[`overrides/${KEPT_CONFIG}`] ?? new Uint8Array())).toBe(KEPT_CONFIG_TEXT);
  expect(strFromU8(entries[`client-overrides/${KEPT_OPTIONS}`] ?? new Uint8Array())).toBe(
    KEPT_OPTIONS_TEXT,
  );
  expect(entries[`overrides/mods/${HELPER_JAR}`]).toEqual(helper);
  expect(entries[`overrides/mods/${BROKEN_JAR}`]).toBeUndefined();
  expect(index.files?.map((file) => file.path)).not.toContain(`mods/${BROKEN_JAR}`);
  await studio.getByTestId('modpacks-close').click();
  await expect(studio).toBeHidden();

  // 2. Find online's Modpacks chip, and From another site's CurseForge sentence. ----------------
  await palette(window, 'bring in a pack or mod', 'bringIn');
  let dialog = window.getByTestId('bring-in-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('bring-in-curseforge-why')).toHaveText(
    'CurseForge’s rules for apps don’t allow keeping files downloaded through them, and bringing a mod in keeps it. Download the file on CurseForge’s site, then bring it in From a file.',
  );
  const before = stub.requests.length;
  await dialog.getByTestId('bring-in-show-online').click();
  const online = dialog.getByTestId('bring-in-online');
  await expect(online).toBeVisible();
  await online.getByTestId('bring-in-online-chip-modpack').click();
  await expect(online.getByTestId('bring-in-online-modpack-note')).toHaveText(
    'A modpack opens in the Modpack Studio, where you see what it is made of before it comes in.',
  );
  await expect(online.getByTestId('bring-in-online-idle')).toBeVisible();
  expect(stub.requests).toHaveLength(before);
  await window.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // 3. The same .mrpack through Bring in a pack or mod: refused, and Open it in the Modpack Studio.
  await palette(window, 'bring in a pack or mod from a file', 'bringInFile');
  dialog = window.getByTestId('bring-in-dialog');
  const refused = dialog.getByTestId('bring-in-refused');
  await expect(refused).toBeVisible({ timeout: 60_000 });
  await expect(refused).toContainText('This is a Modrinth modpack, not one pack or mod.');
  await dialog.getByTestId('bring-in-open-modpack').click();
  await expect(dialog).toBeHidden();
  modpackReview = window.getByTestId('modpacks-dialog').getByTestId('modpack-bring-in-review');
  await expect(modpackReview).toBeVisible({ timeout: 60_000 });
  await expect(modpackReview).toContainText(MODPACK_NAME);
  await modpackReview.getByTestId('modpack-bring-in-cancel').click();
  await expect(modpackReview).toBeHidden();
  await onlyTheStub(network);
  expect(pageErrors).toEqual([]);
  await launched.close();
  launches.splice(0);

  // 4. A Bedrock pack, in a second launch whose file picker answers it. --------------------------
  launched = await launchApp({ reuse: folders, pickFiles: [mcpack], modrinth: stub.base });
  launches.push(launched);
  ({ window } = launched);
  network = await watchNetwork(launched.app);
  window.on('pageerror', (error) => pageErrors.push(error.message));
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });
  await expect(window.getByTestId('home')).toBeVisible({ timeout: 30_000 });
  await palette(window, 'bring in a pack or mod from a file', 'bringInFile');
  dialog = window.getByTestId('bring-in-dialog');
  const shown = await review(dialog);
  const card = shown.getByTestId('bring-in-bedrock');
  await expect(card).toContainText('What this Bedrock pack is made of');
  await expect(card.getByTestId('bring-in-bedrock-summary')).toContainText('pictures');
  await expect(card.getByTestId('bring-in-bedrock-group-own-pictures')).toBeVisible();
  await expect(card.getByTestId('bring-in-bedrock-note-own-pictures')).toHaveText(
    'Set up Minecraft so MCSuperMods can match these to Java’s pictures.',
  );
  await expect(card.getByTestId('bring-in-bedrock-group-sounds')).toBeVisible();
  await expect(card.getByTestId('bring-in-bedrock-group-words')).toBeVisible();
  await expect(card.getByTestId('bring-in-bedrock-group-left-out')).toContainText(
    'Java plays Ogg Vorbis only.',
  );
  await shown.screenshot({ path: join(outputDir, 'bring-in-more-path-bedrock.png') });
  let page = await bringItIn(window, dialog, 'MSM Looks');
  const looks = page.getByTestId('whats-in-mod-part-looks');
  const pictures = looks.getByTestId('whats-in-mod-picture');
  await expect(pictures.first()).toBeVisible({ timeout: 30_000 });
  await pictures.first().click();
  await expect(looks.getByTestId('whats-in-mod-picture-big')).toBeVisible();
  await expect(looks.getByTestId('whats-in-mod-sounds')).toBeVisible();
  await expect(looks.getByTestId('whats-in-mod-words')).toBeVisible();

  // 5. A made-up mod from my game, its add-on, and a changed copy of its jar. -------------------
  await window.getByTestId('toolbar-home').click();
  await window.getByTestId('home').getByTestId('home-tile-bring-in').click();
  dialog = window.getByTestId('bring-in-dialog');
  await dialog.getByTestId('bring-in-show-game').click();
  const game = dialog.getByTestId('bring-in-game');
  await expect(game).toBeVisible({ timeout: 30_000 });
  await game.getByTestId('bring-in-game-source').filter({ hasText: JAR }).click();
  const jarReview = await review(dialog);
  await expect(jarReview.getByTestId('bring-in-licence')).toContainText('All rights reserved');
  page = await bringItIn(window, dialog, 'MSM Glow');
  await page.getByTestId('add-on-make-button').click();
  const addOn = window.getByTestId('whats-in-mod').getByTestId('add-on-part');
  await expect(addOn).toBeVisible({ timeout: 60_000 });
  await expect(addOn.getByTestId('add-on-no-changes')).toBeVisible({ timeout: 60_000 });
  await addOn.getByRole('searchbox').fill('glow dust');
  const pictureRow = addOn.getByTestId('add-on-files').locator('li').first();
  await expect(pictureRow).toBeVisible();
  await pictureRow.getByTestId('add-on-change-this').click();
  await expect(addOn.getByTestId('add-on-change')).toHaveCount(1, { timeout: 30_000 });

  const copy = window.getByTestId('whats-in-mod').getByTestId('changed-copy-part');
  await expect(copy).toBeVisible({ timeout: 30_000 });
  await copy.getByTestId('changed-copy-make').click();
  await expect(copy.getByTestId('changed-copy-made')).toContainText('Your changed copy is ready:', {
    timeout: 60_000,
  });
  // All rights reserved: the user's own games only, never a file to share.
  await expect(copy.getByTestId('changed-copy-save')).toHaveCount(0);
  await expect(copy.getByTestId('changed-copy-not-shared')).toHaveText(
    `Your changed copy of ${GLOW_NAME} goes only into your own games: its licence does not let a changed copy be saved or shared as a file. Ask its author if you want to share it.`,
  );
  await copy.getByTestId('changed-copy-put-in').click();
  const games = copy.getByTestId('changed-copy-games');
  await expect(games).toBeVisible({ timeout: 30_000 });
  await games.getByLabel(INSTANCE, { exact: false }).check();
  await games.getByTestId('changed-copy-put-in-go').click();
  await expect(copy.getByTestId('changed-copy-said')).toContainText(
    `${GLOW_NAME}'s own file waits beside it until you put it back.`,
    { timeout: 30_000 },
  );
  const inMods = (): string[] => readdirSync(gameMods).filter((name) => name.endsWith('.jar'));
  expect(inMods()).toHaveLength(1);
  expect(inMods()).not.toContain(JAR);
  expect(readdirSync(join(gameMods, '.msm-replaced'))).toContain(JAR);
  await copy.screenshot({ path: join(outputDir, 'bring-in-more-path-changed-copy.png') });
  await copy.getByTestId('changed-copy-put-back').click();
  await expect(copy.getByTestId('changed-copy-said')).toContainText(
    `${GLOW_NAME}'s own file is back in`,
    { timeout: 30_000 },
  );
  expect(inMods()).toEqual([JAR]);
  await expect(copy.getByTestId('changed-copy-places')).toHaveCount(0);

  // Nothing but the stub was asked, CurseForge never; nothing threw.
  await onlyTheStub(network);
  expect(pageErrors).toEqual([]);
});
