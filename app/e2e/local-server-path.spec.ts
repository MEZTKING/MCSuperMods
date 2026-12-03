/**
 * Play with friends end to end (ADR 0133 D7 to D9; plan B770): the local server against a stub
 * Java (`assets/stub-java.mjs`) in a fake Java home under a fake Prism data folder, whose
 * launcher is the stub of `play-path.spec.ts` (`assets/stub-launcher.mjs`). A stand-in
 * `msm_runtime` jar, a cached Fabric API jar and a cached Fabric server launcher keep the run
 * offline; the stub Java never listens on a port.
 *
 * Steps: a new project with an item; Play makes the test instance (Join starts Minecraft from it)
 * and the game is closed. Play > "Play with friends": the card says what will be made, "Make the
 * server" makes `<msmHome>/servers/<folder>` with the mod and Fabric API and finds the stub Java;
 * the EULA step cannot be skipped (Start is off and `eula.txt` is not accepted until the box is
 * ticked); Start runs the stub, which reads the accepted EULA and logs `Done`, and the panel reads
 * "Running"; Join starts the launcher on the test instance with `--server 127.0.0.1:<port>`; Stop
 * writes `stop` on the server's input and the panel reads "Stopped".
 */

import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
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
import { defaultTargetId, targetById } from '@msm/targets';
import { strToU8, zipSync } from 'fflate';
import { expect, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openAddDialog,
  outputDir,
  toast,
} from './fixtures';

/** The project folder name; a new project's namespace and mod id are derived from it. */
const NAMESPACE = 'msm_friends';
const ITEM_ID = `${NAMESPACE}:friend_berry`;
/** A Fabric installer version for the cached server launcher (any safe version will do). */
const INSTALLER = '1.1.0';

/** The default target's facts, read rather than written here. */
function targetFacts(): { mcVersion: string; api: string; loader: string; java: number } {
  const target = targetById(defaultTargetId)?.target;
  if (target?.fabric === undefined) throw new Error('The default target has no Fabric facts.');
  return {
    mcVersion: target.mcVersion,
    api: target.fabric.api,
    loader: target.fabric.loader,
    java: target.java,
  };
}

/** One JSON object per line of a stub's log, or none before it exists. */
function jsonLines<T>(path: string): T[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as T);
}

/** What the stub launcher logged. */
interface LauncherEvent {
  event: string;
  pid: number;
  args?: string[];
}

/** What the stub Java logged. */
interface JavaEvent {
  event: string;
  pid: number;
  args?: string[];
  cwd?: string;
  eula?: boolean;
  port?: number | null;
  mods?: string[];
  command?: string;
}

/** A fake Prism data folder with the stub launcher as its program (see `play-path.spec.ts`). */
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

/**
 * A fake Java home in Prism's `java/` folder (where main looks first): a `release` file with the
 * target's Java version, so it is chosen without being asked, and `bin/java`, a wrapper that
 * starts the stub with Node. Returns the home; the stub logs there.
 */
function makeJavaHome(prismRoot: string): string {
  const home = join(prismRoot, 'java', 'stub-jdk');
  mkdirSync(join(home, 'bin'), { recursive: true });
  writeFileSync(join(home, 'release'), `JAVA_VERSION="${targetFacts().java}.0.1"\n`);
  copyFileSync(join(appDir, 'e2e', 'assets', 'stub-java.mjs'), join(home, 'stub-java.mjs'));
  const program = join(home, 'bin', 'java');
  writeFileSync(
    program,
    `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(home, 'stub-java.mjs'))} "$@"\n`,
  );
  chmodSync(program, 0o755);
  return home;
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

/**
 * Puts a stand-in Fabric API jar and a stand-in Fabric server launcher into the app's download
 * cache, with the launcher's SHA-256 recorded as a first download records it, so nothing is
 * downloaded.
 */
async function seedDownloads(launched: LaunchedApp): Promise<void> {
  const userData = await launched.app.evaluate(({ app }) => app.getPath('userData'));
  const { api, mcVersion, loader } = targetFacts();
  const apiDir = join(userData, 'downloads', 'fabric-api', api);
  mkdirSync(apiDir, { recursive: true });
  const apiJar = zipSync({
    'fabric.mod.json': strToU8(
      JSON.stringify({ id: 'fabric-api', schemaVersion: 1, version: api }),
    ),
  });
  writeFileSync(join(apiDir, `fabric-api-${api}.jar`), apiJar);
  writeFileSync(
    join(apiDir, `fabric-api-${api}.jar.sha512`),
    `${createHash('sha512').update(apiJar).digest('hex')}\n`,
  );
  const serverRoot = join(userData, 'downloads', 'fabric-server');
  const launcherDir = join(serverRoot, mcVersion, loader, INSTALLER);
  mkdirSync(launcherDir, { recursive: true });
  const launcher = zipSync({
    'META-INF/MANIFEST.MF': strToU8('Manifest-Version: 1.0\nMain-Class: e2e.Stub\n'),
  });
  writeFileSync(join(launcherDir, 'fabric-server-launch.jar'), launcher);
  writeFileSync(
    join(serverRoot, 'launchers.json'),
    `${JSON.stringify({
      formatVersion: 1,
      launchers: {
        [`${mcVersion}/${loader}/${INSTALLER}`]: {
          sha256: createHash('sha256').update(launcher).digest('hex'),
        },
      },
    })}\n`,
  );
}

/** Adds an element from template `templateId` through the New element dialog. */
async function addFromTemplate(
  window: Page,
  filter: string,
  templateId: string,
  name: string,
): Promise<void> {
  await openAddDialog(window);
  const dialog = window.getByTestId('new-element-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('new-element-filter').fill(filter);
  const template = dialog.getByTestId(`template-${templateId}`);
  await expect(template).toBeVisible();
  await template.check();
  await expect(dialog.getByTestId('new-element-namespace')).toHaveValue(NAMESPACE);
  await dialog.getByTestId('new-element-name').fill(name);
  await dialog.getByTestId('new-element-dialog-submit').click();
  await expect(dialog).toBeHidden();
}

/** Ends every stub process still running (each also ends by itself after five minutes). */
function endStubs(paths: readonly string[]): void {
  for (const path of paths) {
    for (const entry of jsonLines<{ pid: number }>(path)) {
      try {
        process.kill(entry.pid);
      } catch {
        // Already gone.
      }
    }
  }
}

let base: string | undefined;
let prismRoot: string | undefined;
let javaHome: string | undefined;
let launched: LaunchedApp | undefined;
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  // Closing the app stops its server (the quit's time-out), then any stub left is ended.
  await launched?.close();
  launched = undefined;
  const logs: string[] = [];
  if (prismRoot !== undefined) {
    writeFileSync(join(prismRoot, 'stop'), '');
    logs.push(join(prismRoot, 'stub-log.jsonl'));
  }
  if (javaHome !== undefined) {
    writeFileSync(join(javaHome, 'stop'), '');
    logs.push(join(javaHome, 'stub-java-log.jsonl'));
  }
  endStubs(logs);
  prismRoot = undefined;
  javaHome = undefined;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

test('local server: make it, accept the EULA, start, join and stop', async () => {
  // Two builds, the test instance, the server folder and two processes.
  test.setTimeout(180_000);
  base = mkdtempSync(join(tmpdir(), 'msm-server-'));
  const folders = {
    projectDir: join(base, NAMESPACE),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  const root = makePrismRoot(base);
  prismRoot = root;
  const home = makeJavaHome(root);
  javaHome = home;
  const launcherLog = join(root, 'stub-log.jsonl');
  const javaLog = join(home, 'stub-java-log.jsonl');
  const env = { PRISMLAUNCHER_DATA_DIR: root, MSM_E2E_RUNTIME_DIR: makeRuntimeDir(base) };
  for (const [key, value] of Object.entries(env)) {
    savedEnv[key] = process.env[key];
    process.env[key] = value;
  }

  launched = await launchApp({ reuse: folders });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await seedDownloads(launched);

  // A new project with one item. ---------------------------------------------------------------
  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${NAMESPACE}:pack`)).toBeVisible();
  await addFromTemplate(window, 'food', 'msm_item_food', 'friend_berry');
  await expect(window.getByTestId(`element-row-${ITEM_ID}`)).toBeVisible();

  // Play once: Join starts Minecraft from the test instance. Then the game is closed. --------
  const controls = window.getByTestId('play-controls');
  await window.getByTestId('play-button').click();
  await window.getByTestId('instance-offer-make').click();
  await expect(window.getByTestId('play-chip')).toHaveAttribute('data-state', 'test-world', {
    timeout: 60_000,
  });
  endStubs([launcherLog]);
  await expect(controls).toHaveAttribute('data-state', 'not-running', { timeout: 30_000 });
  const launcherStarts = (): LauncherEvent[] =>
    jsonLines<LauncherEvent>(launcherLog).filter((entry) => entry.event === 'start');
  expect(launcherStarts()).toHaveLength(1);

  // Play with friends: the card, then Make the server. ----------------------------------------
  await window.getByTestId('play-menu').click();
  await window.getByTestId('play-menu-friends').click();
  const dialog = window.getByTestId('server-dialog');
  await expect(dialog).toHaveAttribute('data-view', 'offer', { timeout: 30_000 });
  await expect(dialog.getByTestId('server-offer')).toContainText(`MCSuperMods Server ${NAMESPACE}`);
  const serversDir = join(folders.msmHome, 'servers');
  expect(existsSync(serversDir) ? readdirSync(serversDir) : []).toEqual([]);
  await dialog.getByTestId('server-make').click();

  // The EULA step: Java found, Start off until the box is ticked, nothing accepted for the user.
  await expect(dialog).toHaveAttribute('data-view', 'eula', { timeout: 30_000 });
  await expect(dialog.getByTestId('server-java')).toHaveAttribute('data-found', 'true');
  await expect(dialog.getByTestId('server-java')).toContainText(`Java ${targetFacts().java}`);
  const servers = readdirSync(serversDir).filter((name) => !name.startsWith('.'));
  expect(servers).toHaveLength(1);
  const serverDir = join(serversDir, servers[0] as string);
  const serverMods = readdirSync(join(serverDir, 'mods')).sort();
  expect(serverMods).toEqual(
    expect.arrayContaining([`fabric-api-${targetFacts().api}.jar`, `${NAMESPACE}.jar`]),
  );
  expect(existsSync(join(serverDir, 'fabric-server-launch.jar'))).toBe(true);
  const eulaText = (): string =>
    existsSync(join(serverDir, 'eula.txt'))
      ? readFileSync(join(serverDir, 'eula.txt'), 'utf8')
      : '';
  expect(eulaText()).not.toMatch(/^eula=true$/m);
  const tick = dialog.getByTestId('server-eula-tick');
  const start = dialog.getByTestId('server-start');
  await expect(tick).not.toBeChecked();
  await expect(start).toBeDisabled();
  expect(jsonLines<JavaEvent>(javaLog)).toEqual([]);
  await tick.check();
  await expect(start).toBeEnabled();
  await start.click();

  // Running: the stub read the accepted EULA and logged Done. --------------------------------
  await expect(dialog).toHaveAttribute('data-view', 'panel', { timeout: 30_000 });
  const state = dialog.getByTestId('server-state');
  await expect(state).toHaveAttribute('data-state', 'running', { timeout: 30_000 });
  await expect(state).toHaveText('Running');
  expect(eulaText()).toMatch(/^eula=true$/m);
  const javaStarts = jsonLines<JavaEvent>(javaLog).filter((entry) => entry.event === 'start');
  expect(javaStarts).toHaveLength(1);
  const started = javaStarts[0];
  expect(started?.eula).toBe(true);
  expect(started?.cwd).toBe(serverDir);
  expect(started?.args).toEqual([
    expect.stringMatching(/^-Xmx\d+M$/),
    '-jar',
    'fabric-server-launch.jar',
    'nogui',
  ]);
  expect(started?.mods).toEqual(serverMods);
  const port = started?.port;
  expect(typeof port).toBe('number');
  await expect(dialog.getByTestId('server-outside')).toBeVisible();
  // The server's own lines are in its log, under More options.
  await dialog.getByTestId('more-options-server-log').click();
  await expect(dialog.getByTestId('server-log')).toContainText('Done (1.234s)!');

  // Join: the launcher starts on the test instance and joins this computer's server. ---------
  await dialog.getByTestId('server-join').click();
  await expect(dialog.getByTestId('server-note')).toHaveText(
    'Minecraft is starting and joins your server by itself.',
    { timeout: 30_000 },
  );
  await expect.poll(() => launcherStarts().length, { timeout: 30_000 }).toBe(2);
  const joined = launcherStarts()[1]?.args ?? [];
  expect(joined[joined.indexOf('--launch') + 1]).toBe(
    `MCSuperMods Test (${targetFacts().mcVersion})`,
  );
  expect(joined[joined.indexOf('--server') + 1]).toBe(`127.0.0.1:${port}`);
  await expect(toast(window)).toContainText('joins your server');
  await window.screenshot({ path: join(outputDir, 'local-server-path.png') });

  // Stop: `stop` on the server's input, and the panel reads Stopped. -------------------------
  await dialog.getByTestId('server-stop').click();
  await expect(state).toHaveAttribute('data-state', 'stopped', { timeout: 30_000 });
  expect(
    jsonLines<JavaEvent>(javaLog)
      .filter((entry) => entry.event === 'command')
      .map((entry) => entry.command),
  ).toEqual(['stop']);
  expect(jsonLines<JavaEvent>(javaLog).map((entry) => entry.event)).toContain('stopped');
  await expect(dialog.getByTestId('server-start')).toBeEnabled();
  await expect(dialog.getByTestId('server-join')).toHaveCount(0);
  await dialog.getByTestId('server-close').click();
  await expect(dialog).toBeHidden();
});
