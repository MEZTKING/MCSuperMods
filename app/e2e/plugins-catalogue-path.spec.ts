/**
 * The plugin catalogue in the app (ADR 0137 D8, D9; B858), against a local stand-in of the
 * community repository (B862). The spec serves `plugins/index.json`, its signature, a picture and
 * the packages over HTTPS on 127.0.0.1 with a test-only certificate for `plugin.test`
 * (`e2e/assets/catalogue/`), signs the index with an Ed25519 key pair made for this run, and
 * points the app at it with the e2e seam `MSM_E2E_CATALOGUE` (read only in e2e mode). Nothing
 * reaches the internet.
 *
 * One plugin, `e2e.glow` (`e2e/assets/plugins/glow`), packed with `msm-plugin pack` in two
 * versions: 1.0.0 asks to remember its own settings, 1.1.0 also to copy things.
 *
 * 1. **Browse**: Settings > Plugins > Get more lists it; its page shows the picture, what it may
 *    do and its versions.
 * 2. **Add**: Add it, the question before install without "Not checked by MCSuperMods", Add it:
 *    loaded at 1.0.0.
 * 3. **Update with a new permission**: the catalogue lists 1.1.0; the card says Update ready; the
 *    question shows what changed and the new line; Not now keeps 1.0.0; Update installs 1.1.0.
 * 4. **Go back** to the version before: 1.0.0 again.
 * 5. **Recall**: the catalogue recalls 1.0.0; at the next start's look for updates the plugin is
 *    turned off with the reason and the catalogue's note, and not removed; Get more marks the
 *    version turned off and offers 1.1.0; updating to it turns the plugin back on.
 */

import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import type { IncomingHttpHeaders } from 'node:http';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Locator } from 'playwright/test';
import { expect, test } from 'playwright/test';
import { appDir, type LaunchedApp, launchApp, outputDir } from './fixtures';
import { agree, closeSettings, openPluginSettings, packPlugin } from './plugins-helpers';
import { checkerPng } from './png';

const assets = join(appDir, 'e2e', 'assets');
const certFile = join(assets, 'catalogue', 'cert.pem');
const ID = 'e2e.glow';
const NAME = 'Glow counter';

// --- The stand-in catalogue -----------------------------------------------------------------

const pair = generateKeyPairSync('ed25519');
/** Base64 of the public key's 32 raw bytes (the last 32 of its SPKI form). */
const publicKey = pair.publicKey
  .export({ format: 'der', type: 'spki' })
  .subarray(12)
  .toString('base64');

let server: Server;
let port = 0;
const files = new Map<string, Uint8Array>();
const asked: { path: string; headers: IncomingHttpHeaders }[] = [];
let base = '';
const launches: LaunchedApp[] = [];

const catalogueUrl = (path: string) => `https://plugin.test:${port}${path}`;

/** A package of `e2e.glow` at `version` asking for `permissions`, served at `/packages/`. */
function publishPackage(version: string, permissions: string[]) {
  const folder = mkdtempSync(join(base, `glow-${version}-`));
  copyFileSync(join(assets, 'plugins', 'glow', 'main.js'), join(folder, 'main.js'));
  writeFileSync(
    join(folder, 'msm-plugin.json'),
    `${JSON.stringify(
      {
        apiVersion: '^1.31.0',
        author: 'Ann',
        capabilities: ['commands'],
        description: 'Counts how many times you made something glow.',
        experimental: ['commands'],
        id: ID,
        licence: 'MIT',
        main: 'main.js',
        manifestVersion: 2,
        name: NAME,
        permissions,
        schemas: [],
        version,
      },
      null,
      2,
    )}\n`,
  );
  const bytes = new Uint8Array(readFileSync(packPlugin(folder)));
  const path = `/packages/${ID}-${version}.msmplugin`;
  files.set(path, bytes);
  return {
    version,
    url: catalogueUrl(path),
    sha256: createHash('sha256').update(bytes).digest('hex'),
    size: bytes.byteLength,
    api: '^1.31.0',
    permissions,
    capabilities: ['commands'],
    experimental: ['commands'],
    livePreview: true,
    changelog: `Version ${version}: ${version === '1.0.0' ? 'the first one.' : 'copies the count for you.'}`,
    date: version === '1.0.0' ? '2026-12-01' : '2026-12-02',
  };
}

type Listed = ReturnType<typeof publishPackage>;

/** Publishes a signed index listing `versions` (newest first) and `recalled`. */
function publishIndex(versions: Listed[], updated: string, recalled: unknown[] = []): void {
  const index = {
    indexVersion: 1,
    plugins: [
      {
        id: ID,
        name: NAME,
        sentence: 'Remembers how many times you made something glow.',
        author: 'Ann',
        source: 'https://github.com/ann/e2e.glow',
        licence: 'MIT',
        pictures: [`${ID}/pictures/card.png`],
        versions,
      },
    ],
    recalled,
    updated,
  };
  const bytes = new TextEncoder().encode(`${JSON.stringify(index, null, 2)}\n`);
  files.set('/plugins/index.json', bytes);
  files.set(
    '/plugins/index.json.sig',
    new TextEncoder().encode(
      `${Buffer.from(sign(null, bytes, pair.privateKey)).toString('base64')}\n`,
    ),
  );
}

test.beforeAll(async () => {
  base = mkdtempSync(join(tmpdir(), 'msm-plugins-catalogue-'));
  server = createServer(
    { key: readFileSync(join(assets, 'catalogue', 'key.pem')), cert: readFileSync(certFile) },
    (request, response) => {
      const path = new URL(request.url ?? '/', 'https://plugin.test').pathname;
      asked.push({ path, headers: request.headers });
      const body = files.get(path);
      if (body === undefined) {
        response.writeHead(404);
        response.end();
        return;
      }
      response.writeHead(200, { 'content-type': 'application/octet-stream' });
      response.end(Buffer.from(body));
    },
  );
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as AddressInfo).port;
  files.set(
    `/plugins/${ID}/pictures/card.png`,
    new Uint8Array(checkerPng(16, [255, 200, 40, 255], [40, 40, 40, 255])),
  );
  const seam = join(base, 'catalogue.json');
  writeFileSync(
    seam,
    JSON.stringify({
      baseUrl: catalogueUrl('/plugins/'),
      hosts: ['plugin.test'],
      publicKey,
      caFile: certFile,
    }),
  );
  process.env.MSM_E2E_CATALOGUE = seam;
});

test.afterAll(async () => {
  delete process.env.MSM_E2E_CATALOGUE;
  await new Promise<void>((done) => server.close(() => done()));
  rmSync(base, { recursive: true, force: true });
});

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
});

/** The version a card shows under More options (open in e2e runs). */
const versionOn = (section: Locator) =>
  section.getByTestId(`plugin-${ID}`).locator('dt:text-is("Version") + dd');

/** The catalogue's own marks in the MSM home: as if its last read was long ago. */
function aDayLater(msmHome: string): void {
  const file = join(msmHome, 'plugin-catalogue', 'state.json');
  const state = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as object) : {};
  writeFileSync(file, `${JSON.stringify({ ...state, triedAt: '2026-01-01T00:00:00.000Z' })}\n`);
}

test('catalogue: browse, add, update with a new permission, go back, recall', async () => {
  test.setTimeout(150_000);
  const first = publishPackage('1.0.0', ['storage']);
  publishIndex([first], '2026-12-01');
  const folders = {
    projectDir: join(base, 'glow_e2e'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(folders.msmHome, { recursive: true });

  let launched = await launchApp({ reuse: folders });
  launches.push(launched);
  let { window } = launched;
  await window.waitForLoadState('domcontentloaded');

  // 1. Browse: Get more reads the signed index and lists the plugin.
  let section = await openPluginSettings(window);
  await expect(section.getByTestId('settings-plugins-empty')).toBeVisible();
  await section.getByTestId('plugins-get-more').click();
  const getMore = section.getByTestId('get-more');
  await expect(getMore).toHaveAttribute('data-state', 'ok', { timeout: 20_000 });
  const card = getMore.getByTestId(`get-more-${ID}`);
  await expect(card).toContainText(NAME);
  await expect(card).toContainText('Remembers how many times you made something glow.');
  await getMore.getByTestId('get-more-filter').fill('glow');
  await expect(card).toBeVisible();
  await card.getByTestId(`get-more-${ID}-open`).click();
  const page = getMore.getByTestId(`get-more-page-${ID}`);
  await expect(page).toBeVisible();
  await expect(page.getByTestId('get-more-pictures').locator('img')).toHaveCount(1, {
    timeout: 20_000,
  });
  await expect(page.getByTestId('get-more-may')).toContainText('Remember its own settings');
  await expect(page.getByTestId('get-more-versions')).toContainText('1.0.0');

  // 2. Add: checked by the catalogue, so no "Not checked" line; nothing has run yet.
  await page.getByTestId('get-more-add').click();
  const question = window.getByTestId('plugin-install-question');
  await expect(question).toBeVisible({ timeout: 20_000 });
  await expect(question.getByTestId('plugin-install-unchecked')).toHaveCount(0);
  await expect(question).toContainText(`Add ${NAME}?`);
  await expect(question.getByTestId('plugin-install-may')).toContainText(
    'Remember its own settings',
  );
  await agree(window, ID);
  await expect(versionOn(section)).toHaveText('1.0.0');
  await closeSettings(window);
  // The catalogue's requests carry nothing about the user: no cookies, MSM's own user agent.
  expect(asked.map((entry) => entry.path)).toEqual(
    expect.arrayContaining([
      '/plugins/index.json',
      '/plugins/index.json.sig',
      `/plugins/${ID}/pictures/card.png`,
      `/packages/${ID}-1.0.0.msmplugin`,
    ]),
  );
  for (const { headers } of asked) {
    expect(headers.cookie).toBeUndefined();
    expect(headers['user-agent']).toBe('MCSuperMods');
  }

  // 3. The catalogue lists 1.1.0, which also asks to copy things. Get more reads it again.
  const second = publishPackage('1.1.0', ['storage', 'clipboard:write']);
  publishIndex([second, first], '2026-12-02');
  aDayLater(folders.msmHome);
  section = await openPluginSettings(window);
  await section.getByTestId('plugins-get-more').click();
  await expect(section.getByTestId(`get-more-${ID}`)).toContainText('Update ready', {
    timeout: 20_000,
  });
  await closeSettings(window);
  section = await openPluginSettings(window);
  await expect(section.getByTestId('plugins-updates-count')).toHaveText(
    '1 update is ready. Nothing is updated until you say so.',
  );
  await expect(section.getByTestId(`plugin-${ID}-update-ready`)).toBeVisible();
  await section.getByTestId(`plugin-${ID}-update`).click();
  let update = window.getByTestId('plugin-update-question');
  await expect(update).toBeVisible();
  await expect(update).toContainText('From version 1.0.0 to 1.1.0.');
  await expect(update.getByTestId('plugin-update-changes')).toContainText(
    'Version 1.1.0: copies the count for you.',
  );
  await expect(update.getByTestId('plugin-update-may')).toContainText(
    'Copy things for you to paste',
  );
  await expect(update.getByTestId('plugin-update-may')).not.toContainText('Remember its own');
  // Not now: nothing is installed.
  await update.getByTestId('plugin-update-not-now').click();
  await expect(update).toBeHidden();
  await expect(versionOn(section)).toHaveText('1.0.0');
  await expect(section.getByTestId(`plugin-${ID}-may`)).not.toContainText('Copy things');
  // Agreed: 1.1.0, with the new permission.
  await section.getByTestId(`plugin-${ID}-update`).click();
  update = window.getByTestId('plugin-update-question');
  await update.getByTestId('plugin-update-yes').click();
  await expect(update).toBeHidden({ timeout: 20_000 });
  await expect(section.getByTestId('plugins-notice')).toHaveText(`${NAME} is updated to 1.1.0.`, {
    timeout: 20_000,
  });
  await expect(versionOn(section)).toHaveText('1.1.0');
  await expect(section.getByTestId(`plugin-${ID}-state`)).toHaveText('Loaded', {
    timeout: 20_000,
  });
  await expect(section.getByTestId(`plugin-${ID}-may`)).toContainText(
    'Copy things for you to paste',
  );
  await expect(section.getByTestId(`plugin-${ID}-update-ready`)).toHaveCount(0);

  // 4. Go back to the version before.
  await section.getByTestId(`plugin-${ID}-go-back`).click();
  await expect(section.getByTestId('plugins-notice')).toHaveText(
    `${NAME} is back to version 1.0.0.`,
    { timeout: 20_000 },
  );
  await expect(versionOn(section)).toHaveText('1.0.0');
  await expect(section.getByTestId(`plugin-${ID}-state`)).toHaveText('Loaded', {
    timeout: 20_000,
  });
  await window.screenshot({ path: join(outputDir, 'plugins-catalogue-path.png') });
  await closeSettings(window);
  await launched.close();
  launches.splice(0);

  // 5. Recall: the catalogue turns 1.0.0 off. At the next start the look for updates reads it,
  // and the plugin is off with the reason; nothing is removed.
  publishIndex([second, first], '2026-12-03', [
    {
      id: ID,
      version: '1.0.0',
      reason: 'it counted glows it should not have.',
      date: '2026-12-03',
      note: 'https://github.com/ann/e2e.glow/issues/1',
    },
  ]);
  aDayLater(folders.msmHome);
  launched = await launchApp({ reuse: folders });
  launches.push(launched);
  window = launched.window;
  await window.waitForLoadState('domcontentloaded');
  section = await openPluginSettings(window);
  await expect(section.getByTestId(`plugin-${ID}-line`)).toContainText(
    'it counted glows it should not have.',
    { timeout: 20_000 },
  );
  await expect(section.getByTestId(`plugin-${ID}-state`)).not.toHaveText('Loaded');
  await expect(section.getByTestId(`plugin-${ID}-recall-note`)).toBeVisible();
  await expect(versionOn(section)).toHaveText('1.0.0');
  expect(existsSync(join(folders.msmHome, 'plugins', ID))).toBe(true);
  // Get more marks the version turned off and offers the one that is not.
  await section.getByTestId('plugins-get-more').click();
  await expect(section.getByTestId(`get-more-${ID}`)).toHaveAttribute('data-state', 'update', {
    timeout: 20_000,
  });
  await section.getByTestId(`get-more-${ID}-open`).click();
  const versions = section.getByTestId('get-more-versions');
  await expect(versions.locator('[data-version="1.0.0"]')).toContainText(
    'Turned off: it counted glows it should not have.',
  );
  await expect(versions.locator('[data-version="1.1.0"]')).not.toContainText('Turned off');
  // Updating past the recalled version turns it back on.
  await section.getByTestId(`plugin-${ID}-update`).click();
  update = window.getByTestId('plugin-update-question');
  await update.getByTestId('plugin-update-yes').click();
  await expect(update).toBeHidden({ timeout: 20_000 });
  await expect(versionOn(section)).toHaveText('1.1.0', { timeout: 20_000 });
  await expect(section.getByTestId(`plugin-${ID}-state`)).toHaveText('Loaded', {
    timeout: 20_000,
  });
  await closeSettings(window);
});
