/**
 * Managed instances end to end (ADR 0133 D1 to D6; plan B770), against the stub launcher of
 * `play-path.spec.ts` (`assets/stub-launcher.mjs` in a fake Prism data folder, a stand-in
 * `msm_runtime` jar and a cached Fabric API jar: offline). The Prism folder also holds two
 * instances of the user's own, which MCSuperMods must never change.
 *
 * A copy of the library's Skyblock starter (`examples/starters/skyblock`: a void world setup,
 * data only, so it plays without mods) is opened. Then:
 *
 * 1. Play > "Play my game": the offer card says what will be made, once; "Make it" makes
 *    `MCSuperMods Test (<mc>)` and the stub opens the game world. The game closes, and the next
 *    Play my game starts at once, without the card.
 * 2. Play > "Play without mods": the card for `MCSuperMods Plain (<mc>)`; making it copies the
 *    game world with the project's data pack into the Plain instance (no loader, no mods) and
 *    starts it with `--world`.
 * 3. A modpack of the open project, "Test modpack in Minecraft": the card for
 *    `MCSuperMods Pack <name> (<mc>)`; the modpack's jar and Fabric API go into that instance,
 *    and the test instance's mods are as before.
 *
 * After each step the two instances of the user's own are byte for byte as they were.
 */

import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { defaultTargetId, targetById } from '@msm/targets';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { expect, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, outputDir, toast, toolbarMenu } from './fixtures';

/** The Skyblock starter's namespace and world setup. */
const NAMESPACE = 'msm_starter';
const SETUP_ID = `${NAMESPACE}:sky_survival`;
const GAME_WORLD = `msm-game-${NAMESPACE}`;
const MODPACK_NAME = 'Ruby pack';
/** The content jar: its mod id is the project folder's name. */
const MOD_JAR = 'skyblock.jar';

/** The default target's facts, read rather than written here. */
function targetFacts(): { mcVersion: string; api: string } {
  const target = targetById(defaultTargetId)?.target;
  if (target?.fabric === undefined) throw new Error('The default target has no Fabric facts.');
  return { mcVersion: target.mcVersion, api: target.fabric.api };
}

/** The instance folders MCSuperMods makes for the default target. */
function instanceNames(): { test: string; plain: string; pack: string } {
  const { mcVersion } = targetFacts();
  return {
    test: `MCSuperMods Test (${mcVersion})`,
    plain: `MCSuperMods Plain (${mcVersion})`,
    pack: `MCSuperMods Pack ${MODPACK_NAME} (${mcVersion})`,
  };
}

/** What the stub logged, one object per line. */
interface StubEvent {
  event: string;
  pid: number;
  args?: string[];
  dev?: boolean;
  mods?: string[];
  world?: string;
  kind?: string;
}

function stubLog(prismRoot: string): StubEvent[] {
  const path = join(prismRoot, 'stub-log.jsonl');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as StubEvent);
}

function eventsOf(prismRoot: string, event: string): StubEvent[] {
  return stubLog(prismRoot).filter((entry) => entry.event === event);
}

/** The stub started on `instance` (`--launch <instance>`), in the order they started. */
function startsOn(prismRoot: string, instance: string): StubEvent[] {
  return eventsOf(prismRoot, 'start').filter((entry) => {
    const args = entry.args ?? [];
    return args[args.indexOf('--launch') + 1] === instance;
  });
}

/** A fake Prism data folder with the stub as its program (see `play-path.spec.ts`). */
function makePrismRoot(base: string): string {
  const root = join(base, 'prism');
  mkdirSync(join(root, 'instances'), { recursive: true });
  copyFileSync(join(appDir, 'e2e', 'assets', 'stub-launcher.mjs'), join(root, 'stub-launcher.mjs'));
  const program = join(root, 'prismlauncher');
  writeFileSync(
    program,
    `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(root, 'stub-launcher.mjs'))} "$@"\n`,
  );
  chmodSync(program, 0o755);
  return root;
}

/** Writes `files` (relative path to text or bytes) under `dir`. */
function writeTree(dir: string, files: Record<string, string | Uint8Array>): void {
  for (const [path, data] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, data);
  }
}

/** The user's own instances: one with Fabric and mods, one vanilla with a `.minecraft` folder. */
const FOREIGN = ["Ann's Survival", 'Vanilla 1.21'] as const;

function makeForeignInstances(prismRoot: string): void {
  const { mcVersion } = targetFacts();
  writeTree(join(prismRoot, 'instances', FOREIGN[0]), {
    'instance.cfg': `InstanceType=OneSix\nname=${FOREIGN[0]}\niconKey=grass\n`,
    'mmc-pack.json': `${JSON.stringify(
      {
        components: [
          { uid: 'net.minecraft', version: mcVersion },
          { uid: 'net.fabricmc.fabric-loader', version: '0.17.0' },
        ],
        formatVersion: 1,
      },
      null,
      2,
    )}\n`,
    'minecraft/mods/fabric-api-0.1.0.jar': zipSync({ 'fabric.mod.json': strToU8('{}') }),
    'minecraft/mods/her-own-mod.jar': zipSync({ 'fabric.mod.json': strToU8('{"id":"own"}') }),
    'minecraft/options.txt': 'resourcePacks:["vanilla"]\n',
    'minecraft/saves/Castle/level.dat': new Uint8Array([10, 0, 0]),
    'minecraft/saves/Castle/region/r.0.0.mca': new Uint8Array([1, 2, 3]),
  });
  writeTree(join(prismRoot, 'instances', FOREIGN[1]), {
    'instance.cfg': `InstanceType=OneSix\nname=${FOREIGN[1]}\n`,
    'mmc-pack.json': `${JSON.stringify(
      { components: [{ uid: 'net.minecraft', version: '1.21' }], formatVersion: 1 },
      null,
      2,
    )}\n`,
    '.minecraft/options.txt': 'fov:0.5\n',
    '.minecraft/saves/Old World/level.dat': new Uint8Array([10, 0, 1]),
  });
}

/** Every file and folder under `dir` with its size, time and SHA-256, for an exact comparison. */
function treeFingerprint(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      const key = relative(dir, path).split('\\').join('/');
      const stat = statSync(path);
      if (entry.isDirectory()) {
        out[`${key}/`] = `dir ${stat.mtimeMs}`;
        walk(path);
      } else {
        const hash = createHash('sha256').update(readFileSync(path)).digest('hex');
        out[key] = `${stat.size} ${stat.mtimeMs} ${hash}`;
      }
    }
  };
  walk(dir);
  return out;
}

function foreignFingerprint(prismRoot: string): Record<string, Record<string, string>> {
  return Object.fromEntries(
    FOREIGN.map((name) => [name, treeFingerprint(join(prismRoot, 'instances', name))]),
  );
}

/** A stand-in runtime jar for the default target, named as Gradle names it. */
function makeRuntimeDir(base: string): string {
  const dir = join(base, 'runtime');
  mkdirSync(dir, { recursive: true });
  const key = targetFacts().mcVersion.split('-')[0] as string;
  const version = `0.0.0-e2e+mc${key}`;
  const jar = zipSync({
    'fabric.mod.json': strToU8(JSON.stringify({ id: 'msm_runtime', schemaVersion: 1, version })),
  });
  writeFileSync(join(dir, `msm_runtime-${version}.jar`), jar);
  return dir;
}

/** Puts a stand-in Fabric API jar into the app's download cache, so nothing is downloaded. */
async function seedFabricApi(launched: LaunchedApp): Promise<void> {
  const userData = await launched.app.evaluate(({ app }) => app.getPath('userData'));
  const { api } = targetFacts();
  const dir = join(userData, 'downloads', 'fabric-api', api);
  mkdirSync(dir, { recursive: true });
  const jar = zipSync({
    'fabric.mod.json': strToU8(
      JSON.stringify({ id: 'fabric-api', schemaVersion: 1, version: api }),
    ),
  });
  writeFileSync(join(dir, `fabric-api-${api}.jar`), jar);
  writeFileSync(
    join(dir, `fabric-api-${api}.jar.sha512`),
    `${createHash('sha512').update(jar).digest('hex')}\n`,
  );
}

/** Ends the stubs that are still running, as a game being closed (they never see a `stop` file). */
function closeGames(prismRoot: string): void {
  for (const pid of new Set(stubLog(prismRoot).map((entry) => entry.pid))) {
    try {
      process.kill(pid);
    } catch {
      // Already gone.
    }
  }
}

/** The instance folders in the Prism folder, sorted (hidden staging folders left out). */
function instanceFolders(prismRoot: string): string[] {
  return readdirSync(join(prismRoot, 'instances'))
    .filter((name) => !name.startsWith('.'))
    .sort();
}

/** The file names in an instance's `minecraft/mods/`, sorted (none when it has no such folder). */
function modsOf(prismRoot: string, instance: string): string[] {
  const dir = join(prismRoot, 'instances', instance, 'minecraft', 'mods');
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

let base: string | undefined;
let prismRoot: string | undefined;
let launched: LaunchedApp | undefined;
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  if (prismRoot !== undefined) {
    writeFileSync(join(prismRoot, 'stop'), '');
    closeGames(prismRoot);
  }
  prismRoot = undefined;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

test('instances: the test, Plain and modpack instances, and the user’s own left alone', async () => {
  // Three instances are made and four games started, each through a build of the project.
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-instances-'));
  const folders = {
    projectDir: join(base, 'skyblock'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  cpSync(join(appDir, '..', 'examples', 'starters', 'skyblock'), folders.projectDir, {
    recursive: true,
  });
  mkdirSync(outputDir, { recursive: true });
  const root = makePrismRoot(base);
  prismRoot = root;
  makeForeignInstances(root);
  const foreignBefore = foreignFingerprint(root);
  const names = instanceNames();
  const env = { PRISMLAUNCHER_DATA_DIR: root, MSM_E2E_RUNTIME_DIR: makeRuntimeDir(base) };
  for (const [key, value] of Object.entries(env)) {
    savedEnv[key] = process.env[key];
    process.env[key] = value;
  }

  launched = await launchApp({ reuse: folders });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await seedFabricApi(launched);
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${SETUP_ID}`)).toBeVisible({ timeout: 30_000 });

  const controls = window.getByTestId('play-controls');
  const chip = window.getByTestId('play-chip');
  const offer = window.getByTestId('instance-offer-dialog');

  // 1. The first Play my game shows the card once and makes the test instance. ---------------
  await expect(controls).toHaveAttribute('data-state', /not-running|no-prism/);
  await window.getByTestId('play-menu').click();
  await window.getByTestId('play-menu-play-game').click();
  await expect(offer).toBeVisible();
  await expect(offer).toContainText(names.test);
  // Nothing is written before the card is answered (the card is its own live view).
  expect(instanceFolders(root)).toEqual([...FOREIGN].sort());
  await offer.getByTestId('instance-offer-make').click();
  await expect(offer).toBeHidden({ timeout: 30_000 });
  await expect(toast(window)).toContainText(`Made the test instance "${names.test}"`, {
    timeout: 30_000,
  });
  await expect(chip).toHaveAttribute('data-state', 'game-world', { timeout: 60_000 });
  expect(eventsOf(root, 'play')).toMatchObject([{ world: GAME_WORLD, kind: 'game' }]);
  expect(instanceFolders(root)).toEqual([...FOREIGN, names.test].sort());
  expect(foreignFingerprint(root)).toEqual(foreignBefore);
  const testMods = modsOf(root, names.test);
  expect(testMods).toEqual(
    expect.arrayContaining([`fabric-api-${targetFacts().api}.jar`, MOD_JAR]),
  );

  // The game closes; the next Play my game starts it again without the card (a card would
  // hold the second start back, so the second `play` proves there was none).
  closeGames(root);
  await expect(controls).toHaveAttribute('data-state', 'not-running', { timeout: 30_000 });
  await window.getByTestId('play-menu').click();
  await window.getByTestId('play-menu-play-game').click();
  await expect.poll(() => eventsOf(root, 'play').length, { timeout: 60_000 }).toBe(2);
  await expect(chip).toHaveAttribute('data-state', 'game-world', { timeout: 30_000 });
  await expect(offer).toHaveCount(0);
  await expect(toast(window)).toContainText('Minecraft is starting. It opens your game by itself.');
  await expect(toast(window)).not.toContainText('Made the test instance');
  expect(startsOn(root, names.test)).toHaveLength(2);

  // 2. Play without mods: the Plain instance, made once through its own card. ----------------
  closeGames(root);
  await expect(controls).toHaveAttribute('data-state', 'not-running', { timeout: 30_000 });
  await window.getByTestId('play-menu').click();
  await window.getByTestId('play-menu-play-plain').click();
  await expect(offer).toBeVisible({ timeout: 30_000 });
  await expect(offer).toContainText(names.plain);
  await offer.getByTestId('instance-offer-make').click();
  await expect(offer).toBeHidden({ timeout: 30_000 });
  await expect(toast(window)).toContainText(
    'Minecraft is starting without mods. It opens a copy of your game by itself.',
    { timeout: 30_000 },
  );
  await expect.poll(() => startsOn(root, names.plain).length, { timeout: 30_000 }).toBe(1);
  const plainStart = startsOn(root, names.plain)[0];
  expect(plainStart?.dev).toBe(false);
  expect(plainStart?.mods).toEqual([]);
  expect(plainStart?.args?.slice(-2)).toEqual(['--world', GAME_WORLD]);
  const plainDir = join(root, 'instances', names.plain);
  // No loader: the Plain instance's components are Minecraft alone.
  const plainPack = JSON.parse(readFileSync(join(plainDir, 'mmc-pack.json'), 'utf8')) as {
    components: { uid: string }[];
  };
  expect(plainPack.components.map((component) => component.uid)).not.toContain(
    'net.fabricmc.fabric-loader',
  );
  // The copied game world with the project's data pack in it.
  const plainWorld = join(plainDir, 'minecraft', 'saves', GAME_WORLD);
  expect(existsSync(join(plainWorld, 'level.dat'))).toBe(true);
  const plainPacks = readdirSync(join(plainWorld, 'datapacks'));
  expect(plainPacks).toHaveLength(1);
  const plainData = unzipSync(
    new Uint8Array(readFileSync(join(plainWorld, 'datapacks', plainPacks[0] as string))),
  );
  expect(Object.keys(plainData)).toContain(
    `data/${NAMESPACE}/worldgen/world_preset/sky_survival.json`,
  );
  expect(foreignFingerprint(root)).toEqual(foreignBefore);

  // 3. A modpack's own instance, through its card; the test instance's mods stay. ------------
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await palette.getByTestId('command-palette-input').fill('modpacks');
  await palette.getByTestId('command-modpacks').click();
  const dialog = window.getByTestId('modpacks-dialog');
  await dialog.getByTestId('modpack-new').click();
  await dialog.getByTestId('modpack-add-open-project').click();
  await expect(dialog.getByTestId('modpack-member')).toHaveCount(1);
  await dialog.getByTestId('modpack-name').fill(MODPACK_NAME);
  await dialog.getByTestId('modpack-name').press('Tab');
  await expect(dialog.getByTestId('modpack-entry')).toHaveText([MODPACK_NAME]);
  await dialog.getByTestId('modpack-test').click();
  await expect(offer).toBeVisible({ timeout: 30_000 });
  await expect(offer).toContainText(names.pack);
  await offer.getByTestId('instance-offer-make').click();
  await expect(offer).toBeHidden({ timeout: 30_000 });
  await expect(dialog.getByTestId('modpack-message')).toContainText(
    `into ${names.pack}, the modpack's own instance.`,
    { timeout: 30_000 },
  );
  await expect.poll(() => startsOn(root, names.pack).length, { timeout: 30_000 }).toBe(1);
  const packMods = modsOf(root, names.pack);
  expect(packMods).toContain(`fabric-api-${targetFacts().api}.jar`);
  expect(packMods).toContain(MOD_JAR);
  expect(startsOn(root, names.pack)[0]?.mods).toEqual(packMods);
  expect(modsOf(root, names.test)).toEqual(testMods);
  expect(instanceFolders(root)).toEqual([...FOREIGN, names.test, names.plain, names.pack].sort());
  expect(foreignFingerprint(root)).toEqual(foreignBefore);
  await window.screenshot({ path: join(outputDir, 'instances-path.png') });
});
