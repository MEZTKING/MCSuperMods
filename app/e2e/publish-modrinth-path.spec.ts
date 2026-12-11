/**
 * Publish to Modrinth end to end (ADR 0152; brief B1268 after B1261 to B1267 and B1269), over a
 * copy of the library's starter **Simple block** and a local Modrinth stub on `127.0.0.1`
 * (`helpers/modrinth-stub-server.ts`: B1261's stub of the routes a publish uses, served over HTTP
 * through `MSM_E2E_MODRINTH`, every request recorded in a file this spec reads). `watchNetwork`
 * fails the run on any request that is not the stub's. The token is made up (never `mrp_`-like)
 * and held in main's memory in an e2e run; no Mojang file and nothing of anyone else's is used.
 *
 * 1. **Settings > Modrinth** (the palette's **Modrinth token…**): a token saved with **Save and
 *    check**, the stub's user name, only the token's last four characters shown.
 * 2. **Try it**'s **Take a picture** saves the view into `.msm/pictures/`.
 * 3. **File > Export > Publish to Modrinth…**: a new project, a taken address and a free one with
 *    **Check the name**, two routes (the Fabric mod and the data pack), categories, a licence, a
 *    picture from Try it and one of the mod's own things (the icon), the version and **What
 *    changed**; the check step with the AI question; **What will be sent**, whose requests are
 *    the ones the stub then receives (method, address, `data`, each file's SHA-512, the body's
 *    length); nothing reached the stub but the presses' reads before **Publish**; the done step's
 *    links; the record in `msm.project.json`.
 * 4. A second publish (the palette): **A new version of my project**, **Find my project**, the next
 *    number, the record's second version.
 * 5. A token without "create versions": Modrinth's 401 said in words on the done step.
 */

import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { builtInTargets, defaultTargetId, targetById } from '@msm/targets';
import { strToU8, zipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, outputDir, saveMod, toolbarMenu } from './fixtures';
import {
  type ModrinthStubServer,
  type RecordedRequest,
  startModrinthStubServer,
} from './helpers/modrinth-stub-server';
import { WEBGL_ARGS, watchNetwork } from './search-helpers';

const NS = 'msm_starter';
const SIMPLE_BLOCK = join(appDir, '..', 'examples', 'starters', 'simple-block');
/** The token typed into Settings: made up, not `mrp_`-like. */
const TOKEN = 'msm-e2e-typed-token-wxyz';
const TAIL = 'wxyz';
const USER = 'msm_tester';
const TITLE = 'Simple block';
const TAKEN_SLUG = 'simple-block';
const SLUG = 'msm-simple-block-test';
/** `NEW_PROJECT_REF` of `@msm/interop`: the dry run's stand-in for the new project's id. */
const NEW_PROJECT = '{new project}';

let base: string | undefined;
let launched: LaunchedApp | undefined;
let server: ModrinthStubServer | undefined;
let savedRuntimeDir: string | undefined;

test.afterEach(async () => {
  if (savedRuntimeDir === undefined) delete process.env.MSM_E2E_RUNTIME_DIR;
  else process.env.MSM_E2E_RUNTIME_DIR = savedRuntimeDir;
  await launched?.close();
  launched = undefined;
  await server?.close();
  server = undefined;
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/**
 * A stand-in runtime jar for the default target, named as Gradle names it, so the Fabric mod is
 * built with the runtime nested as a publish needs (`MSM_E2E_RUNTIME_DIR`).
 */
function makeRuntimeDir(into: string): string {
  const dir = join(into, 'runtime');
  mkdirSync(dir, { recursive: true });
  const mcVersion = targetById(defaultTargetId)?.target.mcVersion ?? '';
  const version = `0.0.0-e2e+mc${mcVersion.split('-')[0]}`;
  const jar = zipSync({
    'fabric.mod.json': strToU8(JSON.stringify({ id: 'msm_runtime', schemaVersion: 1, version })),
  });
  writeFileSync(join(dir, `msm_runtime-${version}.jar`), jar);
  return dir;
}

/** Clicks an entry of the application menu by its labels, such as File > Export > …. */
async function menu(app: LaunchedApp, ...labels: string[]): Promise<void> {
  await app.app.evaluate(({ Menu, BrowserWindow }, path) => {
    let items = Menu.getApplicationMenu()?.items ?? [];
    let entry: Electron.MenuItem | undefined;
    for (const label of path) {
      entry = items.find((item) => item.label === label);
      if (entry === undefined) throw new Error(`The menu has no entry ${label}.`);
      items = entry.submenu?.items ?? [];
    }
    entry?.click(undefined, BrowserWindow.getAllWindows()[0], undefined);
  }, labels);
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

/** Opens a step of the dialog by its tab. */
async function step(dialog: Locator, name: string): Promise<Locator> {
  await dialog.getByTestId(`publish-tab-${name}`).click();
  const shown = dialog.getByTestId(`publish-step-${name}`);
  await expect(shown).toBeVisible();
  return shown;
}

/** The check step answered "No" to the AI question, and nothing left to fix. */
async function checked(dialog: Locator): Promise<Locator> {
  const check = await step(dialog, 'check');
  await expect(check.getByTestId('publish-ai-question')).toBeVisible({ timeout: 120_000 });
  await check.getByTestId('publish-ai-no').check();
  await expect(check.getByTestId('publish-checks-clear')).toBeVisible();
  await expect(check.getByTestId('publish-checks-block')).toHaveCount(0);
  return check;
}

/** **What will be sent**, made, with Publish on. */
async function dryRun(dialog: Locator): Promise<{ send: Locator; lines: string[] }> {
  const send = await step(dialog, 'send');
  const pre = send.getByTestId('publish-dry-run');
  await expect(pre).toBeVisible({ timeout: 120_000 });
  await expect(send.getByTestId('publish-publish')).toBeEnabled();
  return { send, lines: ((await pre.textContent()) ?? '').split('\n') };
}

/** One request as the dry run lists it. */
interface DryRequest {
  method: string;
  address: string;
  data: unknown;
  sha512: string[];
  bodyLength: number;
}

/** Reads the dry run's lines back into its requests (D8's form, `describeRequests`). */
function dryRequests(lines: readonly string[]): DryRequest[] {
  const out: DryRequest[] = [];
  let current: (DryRequest & { json: string[] | null }) | null = null;
  for (const line of lines) {
    if (/^\d+\. /.test(line)) {
      current = { method: '', address: '', data: null, sha512: [], bodyLength: -1, json: null };
      out.push(current);
      continue;
    }
    if (current === null) continue;
    if (current.json !== null && line.startsWith('     ')) {
      current.json.push(line);
      continue;
    }
    if (current.json !== null) {
      current.data = JSON.parse(current.json.join('\n'));
      current.json = null;
    }
    const request = /^ {3}(GET|POST|PATCH|PUT|DELETE) (.+)$/.exec(line);
    if (request !== null) {
      current.method = request[1] as string;
      current.address = request[2] as string;
    } else if (line === '   data:') {
      current.json = [];
    } else if (/SHA-512 [0-9a-f]{128}$/.test(line)) {
      current.sha512.push(line.slice(-128));
    } else if (/^ {3}Body: \d+ bytes$/.test(line)) {
      current.bodyLength = Number(/\d+/.exec(line)?.[0]);
    }
  }
  return out.map(({ method, address, data, sha512, bodyLength }) => ({
    method,
    address,
    data,
    sha512,
    bodyLength,
  }));
}

/** `value` with every `{new project}` replaced by `id`. */
function withId(value: unknown, id: string): unknown {
  return JSON.parse(JSON.stringify(value).split(NEW_PROJECT).join(id));
}

/** The stub's requests for a dry run's, read the same way. */
function asDry(request: RecordedRequest, stubBase: string): DryRequest {
  const query = request.query
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
  return {
    method: request.method,
    address: `${stubBase}${request.path}${query === '' ? '' : `?${query}`}`,
    data: request.data,
    sha512: [
      ...request.files.map((file) => file.sha512),
      ...(request.bodySha512 === null ? [] : [request.bodySha512]),
    ],
    bodyLength: request.bodyLength,
  };
}

/** The mod's record of where it went (`settings['msm.publish']`). */
function record(projectDir: string): {
  modrinth?: { projectId: string; slug: string; versions: { number: string; route: string }[] };
} {
  const project = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    settings?: Record<string, unknown>;
  };
  return (project.settings?.['msm.publish'] ?? {}) as ReturnType<typeof record>;
}

/** Opens the dialog from the palette by the words people use. */
async function openFromPalette(window: Page): Promise<Locator> {
  await palette(window, 'publish my mod', 'publishToModrinth');
  const dialog = window.getByTestId('publish-dialog');
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  return dialog;
}

/** **A new version of my project**: the recorded project, found with **Find my project**. */
async function recordedProject(dialog: Locator, versions: number): Promise<void> {
  const where = dialog.getByTestId('publish-step-where');
  await expect(where.getByTestId('publish-where-recorded')).toBeChecked();
  await where.getByTestId('publish-find-project').click();
  await expect(where.getByTestId('publish-found')).toContainText(
    `Found ${TITLE} on Modrinth. It has ${versions} versions.`,
    { timeout: 30_000 },
  );
}

test('Publish to Modrinth: the token, a new project with two routes and pictures, a new version, a missing scope', async () => {
  test.setTimeout(480_000);
  const target = targetById(defaultTargetId)?.target;
  if (target === undefined) throw new Error('No default target.');
  base = mkdtempSync(join(tmpdir(), 'msm-publish-'));
  const folders = {
    projectDir: join(base, NS),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  cpSync(SIMPLE_BLOCK, folders.projectDir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });
  server = await startModrinthStubServer({
    recordFile: join(base, 'modrinth-requests.json'),
    gameVersions: builtInTargets.map((entry) => entry.target.mcVersion),
    token: TOKEN,
    takenSlugs: [TAKEN_SLUG],
    user: { id: 'USER0001', username: USER },
  });
  const stub = server;
  const posts = (): RecordedRequest[] => stub.recorded().filter((entry) => entry.method !== 'GET');

  savedRuntimeDir = process.env.MSM_E2E_RUNTIME_DIR;
  process.env.MSM_E2E_RUNTIME_DIR = makeRuntimeDir(base);
  launched = await launchApp({ reuse: folders, args: WEBGL_ARGS, modrinth: stub.base });
  const { window } = launched;
  const network = await watchNetwork(launched.app);
  const pageErrors: string[] = [];
  window.on('pageerror', (error) => pageErrors.push(error.message));
  await window.waitForLoadState('domcontentloaded');
  await window.emulateMedia({ reducedMotion: 'reduce' });
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${NS}:ruby_tiles`)).toBeVisible({
    timeout: 30_000,
  });
  expect(stub.recorded()).toEqual([]);

  // 1. Settings > Modrinth: the token saved and checked; only its end is shown. ----------------
  await palette(window, 'modrinth token', 'modrinthToken');
  const card = window.getByTestId('settings-modrinth');
  await expect(card).toBeVisible();
  await expect(card.getByTestId('settings-modrinth-scopes').locator('li')).toHaveCount(6);
  await card.getByTestId('settings-modrinth-token').fill(TOKEN);
  await card.getByTestId('settings-modrinth-save').click();
  await expect(card.getByTestId('settings-modrinth-result')).toHaveText(
    `The token works: it is ${USER}’s.`,
    { timeout: 30_000 },
  );
  await expect(card.getByTestId('settings-modrinth-status')).toHaveText(
    `Token saved (…${TAIL}), ${USER}’s`,
  );
  await expect(card.getByTestId('settings-modrinth-token')).toHaveValue('');
  expect((await window.locator('body').textContent()) ?? '').not.toContain(TOKEN);
  await card.screenshot({ path: join(outputDir, 'publish-modrinth-path-token.png') });
  expect(stub.recorded().map((entry) => `${entry.method} ${entry.path}`)).toEqual(['GET /user']);
  await window.keyboard.press('Escape');
  await expect(card).toBeHidden();

  // 2. Try it's Take a picture, into the mod's own .msm/pictures. -------------------------------
  await window.keyboard.press('F6');
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible();
  await window.getByTestId('tryit-card-close').click();
  const take = window.getByTestId('tryit-take-picture');
  await expect(take).toBeEnabled({ timeout: 60_000 });
  await take.click();
  const pictures = join(folders.projectDir, '.msm', 'pictures');
  const taken = (): string[] => {
    try {
      return readdirSync(pictures).filter((name) => name.endsWith('.png'));
    } catch {
      return [];
    }
  };
  await expect.poll(taken, { timeout: 30_000 }).toHaveLength(1);
  const tryItPicture = taken()[0] as string;
  await window.keyboard.press('F6');
  await expect(view).toBeHidden();

  // 3. File > Export > Publish to Modrinth…: a new project. -------------------------------------
  const before = stub.recorded().length;
  await menu(launched, 'File', 'Export', 'Publish to Modrinth…');
  let dialog = window.getByTestId('publish-dialog');
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByTestId('publish-token')).toHaveText(
    `Publishing with your token (ending …${TAIL}).`,
  );
  const where = dialog.getByTestId('publish-step-where');
  await expect(where.getByTestId('publish-where-new')).toBeChecked();

  const what = await step(dialog, 'what');
  await expect(what.getByTestId('publish-route-fabric-mod')).toBeChecked();
  await what.getByTestId('publish-route-data-pack').check();
  await expect(what.getByTestId('publish-route-paper-plugin')).toBeDisabled();

  const page = await step(dialog, 'page');
  await expect(page.getByTestId('publish-title')).toHaveValue(TITLE);
  await expect(page.getByTestId('publish-slug')).toHaveValue(TAKEN_SLUG);
  await expect(page.getByTestId('publish-summary')).toHaveValue('Adds ruby tiles, a new block.');
  await page.getByTestId('publish-check-name').click();
  await expect(page.getByTestId('publish-name-answer')).toHaveText(
    'Another project already has this address. Choose another.',
    { timeout: 30_000 },
  );
  await page.getByTestId('publish-slug').fill(SLUG);
  await page.getByTestId('publish-check-name').click();
  await expect(page.getByTestId('publish-name-answer')).toHaveText('This address is free.', {
    timeout: 30_000,
  });
  await page
    .getByTestId('publish-description')
    .fill('# Simple block\n\nAdds **ruby tiles**, a new block.\n\nMade with MCSuperMods.');
  await expect(
    page.getByTestId('publish-description-view').getByText('ruby tiles', { exact: true }),
  ).toBeVisible();
  await page.getByTestId('publish-choose-categories').click();
  await page.getByTestId('publish-category-decoration').check({ timeout: 30_000 });
  await page.getByTestId('publish-licence-choice').selectOption('MIT');

  const picturesStep = await step(dialog, 'pictures');
  const tryItBox = picturesStep.getByTestId(`publish-candidate-tryit:${tryItPicture}`);
  await expect(tryItBox).toBeVisible({ timeout: 60_000 });
  const thingBox = picturesStep.locator('[data-testid^="publish-candidate-thing:"]').first();
  await expect(thingBox).toBeVisible({ timeout: 60_000 });
  const thingKey = ((await thingBox.getAttribute('data-testid')) ?? '').slice(
    'publish-candidate-'.length,
  );
  await picturesStep.getByTestId('publish-icon').selectOption(thingKey);
  await expect(picturesStep.getByTestId('publish-icon-thumb')).toBeVisible();
  await tryItBox.check();
  await thingBox.check();
  await picturesStep.getByTestId('publish-gallery-title-0').fill('Ruby tiles in Try it');
  await expect(picturesStep.getByTestId('publish-gallery-thumb-0')).toContainText('pixels');
  await picturesStep.screenshot({ path: join(outputDir, 'publish-modrinth-path-pictures.png') });

  const version = await step(dialog, 'version');
  await expect(version.getByTestId('publish-last-number')).toHaveText(
    'This is the first version MCSuperMods publishes for this mod.',
  );
  await expect(version.getByTestId('publish-number')).toHaveValue('1.0.0');
  await version.getByTestId('publish-changelog').fill('Added: ruby tiles.');
  await expect(version.getByTestId('publish-version-card')).toContainText(
    `${TITLE} 1.0.0 Fabric mod · Release · Minecraft ${target.mcVersion}`,
  );
  await expect(version.getByTestId('publish-version-card')).toContainText('Data pack');

  // Opening and filling the dialog sent nothing but the presses' reads.
  expect(
    stub
      .recorded()
      .slice(before)
      .map((entry) => `${entry.method} ${entry.path}`),
  ).toEqual([
    `GET /project/${TAKEN_SLUG}/check`,
    'GET /tag/game_version',
    `GET /project/${SLUG}/check`,
    'GET /tag/game_version',
    'GET /tag/category',
  ]);

  const check = await checked(dialog);
  await expect(check.getByTestId('publish-checks-say')).toContainText(
    'Your new project starts as a draft: only you see it until you submit it for review on Modrinth.',
  );
  await check.screenshot({ path: join(outputDir, 'publish-modrinth-path-check.png') });

  const { send, lines } = await dryRun(dialog);
  const text = lines.join('\n');
  expect(text).toContain(`Your token (ending …${TAIL})`);
  expect(text).not.toContain(TOKEN);
  expect(text).toContain(`POST ${stub.base}/project`);
  await expect(send.getByTestId('publish-totals')).toContainText('5 requests');
  await send.screenshot({ path: join(outputDir, 'publish-modrinth-path-dry-run.png') });
  expect(posts()).toEqual([]);
  const planned = dryRequests(lines);
  expect(planned.map((entry) => entry.method)).toEqual(['POST', 'POST', 'POST', 'POST', 'POST']);

  await send.getByTestId('publish-publish').click();
  const done = dialog.getByTestId('publish-step-done');
  await expect(done).toBeVisible({ timeout: 120_000 });
  await expect(done.getByTestId('publish-done-failed')).toHaveCount(0);
  const project = stub.stub.projects.find((entry) => entry.slug === SLUG);
  expect(project).toBeDefined();
  const projectId = project?.id ?? '';
  await expect(done.getByTestId('publish-done-list').locator('li')).toHaveText([
    `The project ${TITLE}`,
    'Version 1.0.0, Fabric mod',
    'Version 1.0.0, Data pack',
    '2 pictures in the gallery',
  ]);
  await expect(done.getByTestId('publish-open-on-modrinth')).toHaveAttribute(
    'href',
    `https://modrinth.com/project/${SLUG}`,
  );
  await expect(done.getByTestId('publish-review')).toHaveText(
    'Look at your project’s page, then press Submit for review on Modrinth.',
  );
  await done.screenshot({ path: join(outputDir, 'publish-modrinth-path-done.png') });

  // The stub received exactly the dry run's requests, in order.
  const received = posts();
  expect(received.every((entry) => entry.authorised && entry.status < 300)).toBe(true);
  expect(received.map((entry) => asDry(entry, stub.base))).toEqual(
    planned.map((entry) => ({
      ...entry,
      address: entry.address
        .split(encodeURIComponent(NEW_PROJECT))
        .join(projectId)
        .split(NEW_PROJECT)
        .join(projectId),
      data: withId(entry.data, projectId),
    })),
  );
  expect(project?.gallery).toBe(2);
  expect(project?.versions.map((entry) => entry.version_number)).toEqual(['1.0.0', '1.0.0']);

  // The record, saved with the mod.
  await dialog.getByTestId('publish-close').click();
  await expect(dialog).toBeHidden();
  await saveMod(window);
  let saved = record(folders.projectDir);
  expect(saved.modrinth?.projectId).toBe(projectId);
  expect(saved.modrinth?.slug).toBe(SLUG);
  expect(saved.modrinth?.versions.map((entry) => [entry.number, entry.route])).toEqual([
    ['1.0.0', 'fabric-mod'],
    ['1.0.0', 'data-pack'],
  ]);

  // 4. A second publish: a new version of the recorded project, the next number. ---------------
  dialog = await openFromPalette(window);
  await recordedProject(dialog, 2);
  const versionAgain = await step(dialog, 'version');
  await expect(versionAgain.getByTestId('publish-last-number')).toHaveText(
    'Last published: 1.0.0.',
  );
  await expect(versionAgain.getByTestId('publish-number')).toHaveValue('1.0.1');
  await versionAgain.getByTestId('publish-changelog').fill('Fixed: the ruby tiles’ name.');
  const pageAgain = await step(dialog, 'page');
  await expect(pageAgain).toContainText('Your project’s page stays as it is on Modrinth.');
  await checked(dialog);
  const second = await dryRun(dialog);
  const sentBefore = posts().length;
  await second.send.getByTestId('publish-publish').click();
  const doneAgain = dialog.getByTestId('publish-step-done');
  await expect(doneAgain).toBeVisible({ timeout: 120_000 });
  await expect(doneAgain.getByTestId('publish-done-list').locator('li')).toHaveText([
    `The project ${TITLE}`,
    'Version 1.0.1, Fabric mod',
  ]);
  await expect(doneAgain.getByTestId('publish-review')).toHaveCount(0);
  expect(
    posts()
      .slice(sentBefore)
      .map((entry) => `${entry.method} ${entry.path}`),
  ).toEqual(['POST /version']);
  expect(
    dryRequests(second.lines).map((entry) => (entry.data as { project_id?: string }).project_id),
  ).toEqual([projectId]);
  await dialog.getByTestId('publish-close').click();
  await saveMod(window);
  saved = record(folders.projectDir);
  expect(saved.modrinth?.versions.map((entry) => entry.number)).toEqual([
    '1.0.0',
    '1.0.0',
    '1.0.1',
  ]);

  // 5. A token without "create versions": Modrinth's 401 in words; nothing more reached it. ----
  stub.stub.options.missingScope = 'VERSION_CREATE';
  dialog = await openFromPalette(window);
  await recordedProject(dialog, 3);
  const versionThird = await step(dialog, 'version');
  await expect(versionThird.getByTestId('publish-number')).toHaveValue('1.0.2');
  await versionThird.getByTestId('publish-changelog').fill('Changed: nothing yet.');
  await checked(dialog);
  const third = await dryRun(dialog);
  await third.send.getByTestId('publish-publish').click();
  const refused = dialog.getByTestId('publish-step-done');
  await expect(refused).toBeVisible({ timeout: 120_000 });
  await expect(refused.getByTestId('publish-done-failed')).toHaveText(
    'Modrinth did not take everything: Modrinth did not accept your token for this. Make a token on Modrinth that can create versions, then save it in Settings > Modrinth.',
  );
  await expect(refused.getByTestId('publish-done-nothing')).toHaveText('Nothing reached Modrinth.');
  await refused.screenshot({ path: join(outputDir, 'publish-modrinth-path-scope.png') });
  expect(project?.versions).toHaveLength(3);
  await dialog.getByTestId('publish-close').click();
  await expect(dialog).toBeHidden();

  // Every request went to the stub, and nothing threw.
  const sent = await network();
  expect(sent.filter((url) => !url.startsWith(stub.base))).toEqual([]);
  expect(pageErrors).toEqual([]);
});
