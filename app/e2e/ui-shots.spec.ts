/**
 * The UI polish audit's pictures and checks (ADR 0143 D14, D15; plan B1050): every main screen of
 * the built app at several window sizes in both built-in looks, each picture with the checks of
 * `ui-checks.ts`. Not part of the normal e2e run: `playwright.config.ts` ignores this file unless
 * `UI_SHOTS` names the folder to write to.
 *
 * ```sh
 * pnpm --filter @msm/app build
 * cd app && UI_SHOTS="$PWD/../docs/reference/ui-polish/before" \
 *   xvfb-run -a -s "-screen 0 2600x1500x24" \
 *   pnpm exec playwright test -c e2e/playwright.config.ts ui-shots [-g <screen id>]
 * ```
 *
 * - `UI_SHOTS_SIZES`: window content sizes, default `1366x768,1920x1080,2560x1440` (the screen of
 *   xvfb must be at least as large as the largest).
 * - Size of everything is set to 100 % after each launch (B1052), so the window's CSS width is its
 *   content width.
 * - `UI_SHOTS_LOOKS`: default `dark,light` (Settings > Looks' built-in look, chosen by the
 *   computer's colours, which the run emulates).
 *
 * One test per screen, named by its screen id, so a brief runs `-g <id>` (ids are unique and none
 * is the start of another but the paged ones, `home-rows` and the `settings-*`). Each picture is
 * `<folder>/<id>-<w>x<h>-<look>.png` (paged screens add `-p<n>` after the id), and the checks of
 * each picture are merged into `<folder>/checks.json` under the screen id, then `<w>x<h>-<look>`
 * (with the page). The focus walk (Tab through the page) runs once a screen, at the size closest to
 * 1920 by 1080 in the dark look, after its pictures, under `focus`.
 *
 * Screens share a launch where they can (a `describe` per launch, `beforeAll`): a test that fails
 * restarts the worker, which launches again for the tests left. The runs have no Minecraft folder
 * and no AI key, so every picture is MCSuperMods' own (placeholders and Blockloom drawings); a
 * screen that needs either shows what a new user without them sees.
 */

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  openAddDialog,
  openCreator,
  openDockTab,
  toolbarMenu,
} from './fixtures';
import { runFocusChecks, runUiChecks, type UiFocusChecks, type UiStaticChecks } from './ui-checks';

const SHOTS = process.env.UI_SHOTS;
test.skip(SHOTS === undefined, 'UI_SHOTS names the folder for the pictures');

/** WebGL under xvfb (Try it, the clips, the maps), drawn at device scale 1. */
const ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--force-device-scale-factor=1',
] as const;

interface Size {
  width: number;
  height: number;
}

const SIZES: Size[] = (process.env.UI_SHOTS_SIZES ?? '1366x768,1920x1080,2560x1440')
  .split(',')
  .map((one) => one.trim().split('x').map(Number))
  .map(([width = 0, height = 0]) => ({ width, height }));
const LOOKS = (process.env.UI_SHOTS_LOOKS ?? 'dark,light')
  .split(',')
  .map((one) => one.trim())
  .filter((one): one is 'dark' | 'light' => one === 'dark' || one === 'light');
/** The size the focus walk runs at: the one closest to 1920 wide. */
const FOCUS_SIZE = [...SIZES].sort(
  (a, b) => Math.abs(a.width - 1920) - Math.abs(b.width - 1920),
)[0];

/** A screen's checks as kept in `checks.json`. */
interface ScreenChecks {
  [shot: string]:
    | (UiStaticChecks & {
        picture: string;
        /** The same checks limited to named parts of the screen (B1058: the editor area). */
        parts?: Record<string, UiStaticChecks>;
        /** Widths in CSS pixels of named columns (B1058: the form and the preview). */
        columns?: Record<string, number | null>;
      })
    | UiFocusChecks
    | string;
}

function checksFile(): string {
  return join(SHOTS ?? '', 'checks.json');
}

/** Merges one screen's results into `checks.json` (one worker, so no lock is needed). */
function record(id: string, key: string, value: ScreenChecks[string]): void {
  const file = checksFile();
  const all = existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, ScreenChecks>)
    : {};
  const screen = all[id] ?? {};
  screen[key] = value;
  all[id] = screen;
  const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
}

/** The app of a `describe`, launched in its `beforeAll`. */
interface Shared {
  launched: LaunchedApp | undefined;
  base: string | undefined;
}

/**
 * Launches the app on temporary folders. `project` (a folder under the repository) is copied in
 * and opened; `newInstall` starts as a brand-new install (the Welcome closed, Home with no mod).
 */
async function launch(
  shared: Shared,
  options: { project?: string; newInstall?: boolean } = {},
): Promise<Page> {
  shared.base = mkdtempSync(join(tmpdir(), 'msm-ui-shots-'));
  const projectDir = join(shared.base, 'project');
  if (options.project !== undefined) {
    cpSync(join(appDir, '..', options.project), projectDir, { recursive: true });
  }
  const saved = process.env.MSM_E2E_NEW_INSTALL;
  if (options.newInstall === true) process.env.MSM_E2E_NEW_INSTALL = '1';
  try {
    shared.launched = await launchApp({
      reuse: {
        projectDir,
        outDir: join(shared.base, 'out'),
        msmHome: join(shared.base, 'msm-home'),
      },
      args: ARGS,
      moreOptions: 'closed',
    });
  } finally {
    if (saved === undefined) delete process.env.MSM_E2E_NEW_INSTALL;
    else process.env.MSM_E2E_NEW_INSTALL = saved;
  }
  const { window } = shared.launched;
  await window.waitForLoadState('domcontentloaded');
  await pinSize(window);
  await sizeWindow(shared.launched, SIZES[0] ?? { width: 1920, height: 1080 });
  if (options.newInstall === true) {
    const welcome = window.getByTestId('welcome-dialog');
    await expect(welcome).toBeVisible({ timeout: 30_000 });
    await welcome.getByRole('button', { name: 'Got it' }).click();
    await expect(welcome).toBeHidden();
  }
  if (options.project !== undefined) {
    await toolbarMenu(window, 'toolbar-open-project');
    await expect(window.locator('[data-testid^="element-row-"]').first()).toBeVisible({
      timeout: 30_000,
    });
  }
  return window;
}

async function close(shared: Shared): Promise<void> {
  await shared.launched?.close();
  shared.launched = undefined;
  if (shared.base !== undefined)
    rmSync(shared.base, { recursive: true, force: true, maxRetries: 5 });
  shared.base = undefined;
}

/** A `describe` with its own launch; the function returns its app. */
function withLaunch(options: { project?: string; newInstall?: boolean }): () => LaunchedApp {
  const shared: Shared = { launched: undefined, base: undefined };
  test.beforeAll(async () => {
    test.setTimeout(180_000);
    await launch(shared, options);
  });
  test.afterAll(async () => {
    await close(shared);
  });
  return () => {
    if (shared.launched === undefined) throw new Error('The app was not launched');
    return shared.launched;
  };
}

/**
 * Size of everything at 100 % (ADR 0143 D14 as amended, B1052): stored through the settings
 * bridge the Looks section uses (`looks.size`), so main zooms the window to 1 and a 2,560-pixel
 * window is 2,560 CSS pixels wide, as in the audit's `before/` set.
 */
async function pinSize(window: Page): Promise<void> {
  // A write at launch can meet the app's own first settings write (the same temporary file), so
  // it is tried again.
  for (let attempt = 1; ; attempt += 1) {
    try {
      await window.evaluate(
        `window.msm.settings.set({ looks: { size: 100 } }).then(() => undefined)`,
      );
      return;
    } catch (error) {
      if (attempt >= 5) throw error;
      await window.waitForTimeout(500);
    }
  }
}

/** Sets the window's content size and waits until the page has it. */
async function sizeWindow(launched: LaunchedApp, size: Size): Promise<void> {
  await launched.app.evaluate(({ BrowserWindow }, wanted) => {
    const win = BrowserWindow.getAllWindows()[0];
    win?.unmaximize();
    win?.setContentSize(wanted.width, wanted.height);
  }, size);
  await expect
    .poll(async () => launched.window.evaluate('window.innerWidth'), { timeout: 5_000 })
    .toBe(size.width)
    .catch(() => undefined);
  await launched.window.waitForTimeout(600);
}

/** The built-in look: the computer's colours emulated, and the root's scheme set to match. */
async function setLook(window: Page, look: 'dark' | 'light'): Promise<void> {
  await window.emulateMedia({ colorScheme: look });
  await window.evaluate(`document.documentElement.setAttribute('data-scheme', '${look}')`);
  await window.waitForTimeout(300);
}

/** Pointer to the bottom-right corner, focus dropped, tooltips gone. */
async function calm(window: Page, size: Size): Promise<void> {
  await window.mouse.move(size.width - 2, size.height - 2);
  await window.evaluate(
    `(() => { const a = document.activeElement; if (a && a.blur) a.blur(); })()`,
  );
  await window
    .getByRole('tooltip')
    .first()
    .waitFor({ state: 'detached', timeout: 3_000 })
    .catch(() => undefined);
}

/** Saves a picture of what is on screen and records its checks. */
type Shoot = (page?: string) => Promise<void>;

/**
 * Shoots a screen at every size and look. `frame` puts the screen in place after each resize and
 * look change (scrolls, reopens) and calls `shoot` once a picture (with a page name for paged
 * screens). `focus: false` skips the Tab walk.
 */
async function capture(
  launched: LaunchedApp,
  id: string,
  frame: (shoot: Shoot, size: Size) => Promise<void> = async (shoot) => shoot(),
  options: {
    settleMs?: number;
    focus?: boolean;
    /** Parts checked on their own as well, by name: a CSS selector each. */
    parts?: Record<string, string>;
    /** Columns measured, by name: a CSS selector each (its width, or null when not shown). */
    columns?: Record<string, string>;
  } = {},
): Promise<void> {
  const { window } = launched;
  const folder = SHOTS ?? '';
  mkdirSync(folder, { recursive: true });
  for (const size of SIZES) {
    await sizeWindow(launched, size);
    for (const look of LOOKS) {
      await setLook(window, look);
      await frame(async (page) => {
        await calm(window, size);
        await window.waitForTimeout(options.settleMs ?? 1_500);
        const suffix = page === undefined ? '' : `-${page}`;
        const name = `${id}${suffix}-${size.width}x${size.height}-${look}`;
        await window.screenshot({ path: join(folder, `${name}.png`), timeout: 60_000 });
        const checks = await runUiChecks(window);
        const key = `${page === undefined ? '' : `${page} `}${size.width}x${size.height}-${look}`;
        const parts: Record<string, UiStaticChecks> = {};
        for (const [part, selector] of Object.entries(options.parts ?? {})) {
          parts[part] = await runUiChecks(window, selector, 60);
        }
        const columns: Record<string, number | null> = {};
        for (const [column, selector] of Object.entries(options.columns ?? {})) {
          columns[column] = (await window.evaluate(
            `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return el === null ? null : Math.round(el.getBoundingClientRect().width); })()`,
          )) as number | null;
        }
        record(id, key, {
          picture: `${name}.png`,
          ...checks,
          ...(options.parts === undefined ? {} : { parts }),
          ...(options.columns === undefined ? {} : { columns }),
        });
      }, size);
    }
  }
  if (options.focus !== false && FOCUS_SIZE !== undefined && LOOKS.includes('dark')) {
    await sizeWindow(launched, FOCUS_SIZE);
    await setLook(window, 'dark');
    let walked = false;
    await frame(async () => {
      if (walked) return;
      walked = true;
      await calm(window, FOCUS_SIZE);
      record(id, 'focus', await runFocusChecks(window));
    }, FOCUS_SIZE);
  }
}

/**
 * Runs `reach` (the way to the screen) and, when it fails, records the screen as not reached
 * with the reason instead of failing the run, so one screen out of reach does not stop the rest.
 */
async function reachOr(id: string, reach: () => Promise<void>): Promise<boolean> {
  try {
    await reach();
    return true;
  } catch (error) {
    const reason = (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '';
    record(id, 'unreachable', reason);
    test.info().annotations.push({ type: 'unreachable', description: `${id}: ${reason}` });
    return false;
  }
}

/** Presses Escape until no dialog is open (at most four times). */
async function closeDialogs(window: Page): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    if ((await window.locator('[role="dialog"]:visible').count()) === 0) return;
    await window.keyboard.press('Escape');
    await window.waitForTimeout(250);
  }
}

/** Scrolls `target` to the top of its scroll box. */
async function toTop(target: Locator): Promise<void> {
  await target.evaluate((el) => {
    (el as unknown as { scrollIntoView(options: unknown): void }).scrollIntoView({
      block: 'start',
    });
  });
}

/** Home's scroll box scrolled to `top` pixels. */
async function scrollHome(home: Locator, top: number): Promise<void> {
  await home.evaluate((el, y) => {
    (el as unknown as { scrollTop: number }).scrollTop = y;
  }, top);
}

/** Back to Home (the toolbar's Home), every dialog closed. */
async function goHome(window: Page): Promise<Locator> {
  await closeDialogs(window);
  await window.getByTestId('toolbar-home').click();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible({ timeout: 30_000 });
  return home;
}

/** Opens Try it (F6) and closes its first-run card. */
async function openTryIt(window: Page): Promise<Locator> {
  if (!(await window.getByTestId('tryit-view').isVisible())) await window.keyboard.press('F6');
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('tryit-state')).toHaveAttribute('data-blocks', /\d+/, {
    timeout: 30_000,
  });
  const card = window.getByTestId('tryit-card');
  if (await card.isVisible()) await window.getByTestId('tryit-card-close').click();
  return view;
}

/** Selects an element in the sidebar and waits for its Studio. */
async function selectElement(window: Page, id: string): Promise<void> {
  const row = window.getByTestId(`element-row-${id}`).first();
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(row).toHaveAttribute('aria-current', 'true');
}

/** Makes a new mod from Home (no mod open): **Start a new mod**, its name, **Make**. */
async function newModFromHome(window: Page, name: string): Promise<void> {
  const home = window.getByTestId('home');
  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await newMod.getByTestId('new-mod-name').fill(name);
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden({ timeout: 30_000 });
}

test.describe.configure({ timeout: 900_000 });

// --- A brand-new install: Home with no mod, its dialogs, search, the Modpack Studio, Settings. ----

test.describe('new install', () => {
  const app = withLaunch({ newInstall: true });

  test('home-top', async () => {
    const launched = app();
    const home = await goHome(launched.window);
    await capture(
      launched,
      'home-top',
      async (shoot) => {
        await scrollHome(home, 0);
        await shoot();
      },
      { settleMs: 3_000 },
    );
  });

  test('home-rows', async () => {
    const launched = app();
    const home = await goHome(launched.window);
    await capture(
      launched,
      'home-rows',
      async (shoot) => {
        const box = (await home.evaluate((el) => {
          const e = el as unknown as {
            scrollHeight: number;
            clientHeight: number;
            querySelector(s: string): { getBoundingClientRect(): { top: number } } | null;
            getBoundingClientRect(): { top: number };
            scrollTop: number;
          };
          const gallery = e.querySelector('[data-testid="home-gallery"]');
          const start =
            gallery === null
              ? 0
              : gallery.getBoundingClientRect().top - e.getBoundingClientRect().top + e.scrollTop;
          return { start, height: e.clientHeight, total: e.scrollHeight };
        })) as { start: number; height: number; total: number };
        const step = Math.max(200, box.height - 60);
        let page = 1;
        for (let top = box.start; ; top += step) {
          await scrollHome(home, top);
          await shoot(`p${page}`);
          page += 1;
          if (top + box.height >= box.total - 2) break;
        }
      },
      { settleMs: 3_000, focus: false },
    );
    // The Tab walk once, from Home's top.
    await scrollHome(home, 0);
  });

  test('home-show-all', async () => {
    const launched = app();
    const home = await goHome(launched.window);
    await home.getByTestId('gallery-chip-blocks').click();
    await home.getByTestId('gallery-show-all-blocks').click();
    await expect(home.getByTestId('gallery-back')).toBeVisible();
    await capture(
      launched,
      'home-show-all',
      async (shoot) => {
        await scrollHome(home, 0);
        await shoot();
      },
      { settleMs: 3_000 },
    );
    await home.getByTestId('gallery-back').click();
  });

  test('search', async () => {
    const launched = app();
    const { window } = launched;
    await goHome(window);
    const open = async (): Promise<void> => {
      const dialog = window.getByTestId('search-dialog');
      if (!(await dialog.isVisible())) {
        await window.getByTestId('home-search-field').click();
        await expect(dialog).toBeVisible();
      }
      await dialog.getByTestId('search-field').fill('sword');
      await expect(dialog.locator('[data-testid^="search-row-"]').first()).toBeVisible({
        timeout: 30_000,
      });
    };
    if (!(await reachOr('search', open))) return;
    await capture(
      launched,
      'search',
      async (shoot) => {
        await open();
        await shoot();
      },
      { focus: false },
    );
    await closeDialogs(window);
  });

  test('new-project', async () => {
    const launched = app();
    const { window } = launched;
    await goHome(window);
    await toolbarMenu(window, 'toolbar-new-from-starter');
    await expect(window.getByTestId('new-project-dialog')).toBeVisible();
    await capture(launched, 'new-project', async (shoot) => shoot(), { settleMs: 3_000 });
    await closeDialogs(window);
  });

  test('examples', async () => {
    const launched = app();
    const { window } = launched;
    await goHome(window);
    await toolbarMenu(window, 'toolbar-examples');
    await expect(window.getByTestId('examples-dialog')).toBeVisible();
    await capture(launched, 'examples', async (shoot) => shoot(), { settleMs: 3_000 });
    await closeDialogs(window);
  });

  test('modpacks', async () => {
    const launched = app();
    const { window } = launched;
    await goHome(window);
    if (
      !(await reachOr('modpacks', async () => {
        await toolbarMenu(window, 'toolbar-modpacks');
        await expect(window.getByTestId('modpacks-dialog')).toBeVisible({ timeout: 15_000 });
      }))
    ) {
      return;
    }
    await capture(launched, 'modpacks', async (shoot) => shoot());
    await closeDialogs(window);
  });

  /** Settings is one scrolling dialog; each "page" is one heading scrolled to the top. */
  const SETTINGS: [string, string][] = [
    ['game-locations', 'Game locations'],
    ['vanilla-assets', 'Vanilla assets'],
    ['updates', 'Updates'],
    ['looks', 'Looks'],
    ['showcase', 'Showcase'],
    ['pictures', 'Pictures'],
    ['search', 'Search'],
    ['world-backups', 'World backups'],
    ['ai-helper', 'AI helper'],
    ['ai-pictures', 'AI pictures'],
    ['plugins', 'Plugins'],
  ];
  for (const [slug, heading] of SETTINGS) {
    test(`settings-${slug}`, async () => {
      const launched = app();
      const { window } = launched;
      await goHome(window);
      const dialog = window.getByTestId('settings-dialog');
      const open = async (): Promise<void> => {
        if (!(await dialog.isVisible())) {
          await toolbarMenu(window, 'toolbar-settings');
          await expect(dialog).toBeVisible();
        }
        await dialog.getByTestId(`settings-page-${slug}`).click();
        await window.mouse.move(2, 2);
        const title = dialog.getByRole('heading', { name: heading, exact: true }).first();
        await expect(title).toBeVisible({ timeout: 15_000 });
        await toTop(title);
      };
      if (!(await reachOr(`settings-${slug}`, open))) return;
      await capture(
        launched,
        `settings-${slug}`,
        async (shoot) => {
          await open();
          await shoot();
        },
        { focus: slug === 'game-locations' },
      );
      await closeDialogs(window);
    });
  }
});

// --- A mod open (the sample mod): Home with a mod and Things to fix. ----------------------------

test.describe('sample mod', () => {
  const app = withLaunch({ project: 'fixtures/sample-mod' });

  test('home-with-mod', async () => {
    const launched = app();
    const home = await goHome(launched.window);
    await capture(
      launched,
      'home-with-mod',
      async (shoot) => {
        await scrollHome(home, 0);
        await shoot();
      },
      { settleMs: 2_500 },
    );
  });

  test('things-to-fix', async () => {
    const launched = app();
    const { window } = launched;
    await goHome(window);
    const fix = window.getByTestId('things-to-fix');
    if (!(await reachOr('things-to-fix', () => expect(fix).toBeVisible({ timeout: 30_000 })))) {
      return;
    }
    await capture(
      launched,
      'things-to-fix',
      async (shoot) => {
        await toTop(fix);
        await shoot();
      },
      { focus: false },
    );
  });
});

// --- Every kind (examples/all-kinds): the Studios, the dialogs, the dock, Try it. ----------------

test.describe('all kinds', () => {
  const app = withLaunch({ project: 'examples/all-kinds' });

  const STUDIOS: [string, string][] = [
    ['studio-block', 'msm_examples:curio_block'],
    ['studio-item', 'msm_examples:ruby_gem'],
    ['studio-mob', 'msm_examples:wanderer'],
    ['studio-recipe', 'msm_examples:lucky_lantern'],
    ['studio-rules', 'msm_examples:lucky_block_rules'],
    ['studio-function', 'msm_examples:check_sky'],
    ['studio-structure', 'msm_examples:stone_well'],
  ];
  /** The Studio shell's part and columns (B1058, ADR 0143 D19). */
  const SHELL = {
    parts: { editor: 'section[aria-label="Editor"]' },
    columns: {
      editor: 'section[aria-label="Editor"]',
      form: '[data-testid="editor-form"]',
      preview: '[data-testid="editor-preview"]',
      dock: '[data-testid="main-area"] > :last-child',
    },
  };
  for (const [id, element] of STUDIOS) {
    test(id, async () => {
      const launched = app();
      const { window } = launched;
      await closeDialogs(window);
      if (!(await reachOr(id, () => selectElement(window, element)))) return;
      await capture(launched, id, async (shoot) => shoot(), { settleMs: 3_000, ...SHELL });
    });
  }

  // A Studio whose preview has nothing to show (the Rules Studio): the form keeps 880 px and the
  // empty preview 320 px, the pair centred (ADR 0143 D19, D22). Then the same Studio with the
  // preview hidden, so the dock's Preview tab holds it (D21).
  test('studio-empty-preview', async () => {
    const launched = app();
    const { window } = launched;
    await closeDialogs(window);
    const element = 'msm_examples:lucky_block_rules';
    if (!(await reachOr('studio-empty-preview', () => selectElement(window, element)))) return;
    await expect(window.getByTestId('preview-empty')).toBeVisible();
    await capture(launched, 'studio-empty-preview', async (shoot) => shoot(), {
      settleMs: 2_000,
      focus: false,
      ...SHELL,
    });
    const toggle = window.getByTestId('editor-toggle-preview');
    await toggle.click();
    await expect(toggle).toHaveText('Show preview');
    await openDockTab(window, 'preview');
    await capture(launched, 'studio-preview-in-dock', async (shoot) => shoot(), {
      settleMs: 2_000,
      focus: false,
      ...SHELL,
    });
    await toggle.click();
    await expect(toggle).toHaveText('Hide preview');
  });

  test('add-element', async () => {
    const launched = app();
    const { window } = launched;
    await closeDialogs(window);
    await openAddDialog(window);
    await expect(window.getByTestId('new-element-dialog')).toBeVisible();
    await capture(launched, 'add-element', async (shoot) => shoot());
    await closeDialogs(window);
  });

  test('creator', async () => {
    const launched = app();
    const { window } = launched;
    await closeDialogs(window);
    await openCreator(window);
    const creator = window.getByTestId('creator-dialog');
    await expect(creator).toBeVisible();
    await capture(launched, 'creator', async (shoot) => shoot(), { settleMs: 2_500 });
    await creator.getByTestId('creator-flow-gear-set').first().click();
    await creator.getByTestId('param-material_name').fill('Sapphire');
    await creator.getByTestId('param-material_name').blur();
    await capture(launched, 'creator-questions', async (shoot) => shoot(), { settleMs: 3_000 });
    if (
      await reachOr('creator-live', async () => {
        await creator.getByTestId('creator-tab-live').click({ timeout: 5_000 });
      })
    ) {
      await capture(launched, 'creator-live', async (shoot) => shoot(), {
        settleMs: 3_000,
        focus: false,
      });
    }
    await closeDialogs(window);
  });

  test('problems', async () => {
    const launched = app();
    const { window } = launched;
    await closeDialogs(window);
    await selectElement(window, 'msm_examples:curio_block');
    await openDockTab(window, 'problems');
    await expect(window.getByTestId('problems-panel')).toBeVisible();
    await capture(launched, 'problems', async (shoot) => shoot(), { focus: false });
  });

  test('ai-panel', async () => {
    const launched = app();
    const { window } = launched;
    await closeDialogs(window);
    const panel = window.getByTestId('ai-panel');
    if (!(await panel.isVisible())) await window.getByTestId('toolbar-ai-helper').click();
    if (!(await reachOr('ai-panel', () => expect(panel).toBeVisible({ timeout: 15_000 })))) return;
    await capture(launched, 'ai-panel', async (shoot) => shoot(), { focus: false });
    await window.getByTestId('toolbar-ai-helper').click();
  });

  test('play-friends', async () => {
    const launched = app();
    const { window } = launched;
    await closeDialogs(window);
    const dialog = window.getByTestId('server-dialog');
    const open = async (): Promise<void> => {
      if (await dialog.isVisible()) return;
      await window.getByTestId('play-menu').click({ timeout: 10_000 });
      await window.getByTestId('play-menu-friends').click({ timeout: 10_000 });
      await expect(dialog).toBeVisible({ timeout: 15_000 });
    };
    if (!(await reachOr('play-friends', open))) {
      await closeDialogs(window);
      return;
    }
    await capture(
      launched,
      'play-friends',
      async (shoot) => {
        await open();
        await shoot();
      },
      { settleMs: 2_500 },
    );
    await closeDialogs(window);
  });

  test('tryit', async () => {
    const launched = app();
    const { window } = launched;
    await closeDialogs(window);
    if (!(await reachOr('tryit', async () => void (await openTryIt(window))))) return;
    const picker = window.getByTestId('tryit-picker');
    await capture(
      launched,
      'tryit',
      async (shoot) => {
        if (!(await picker.isVisible())) {
          await window
            .getByTestId('tryit-picker-open')
            .click({ timeout: 5_000 })
            .catch(() => undefined);
        }
        await shoot();
      },
      { settleMs: 4_000, focus: false },
    );
  });
});

// --- A game (examples/games/bed-wars): every tab of the Game and map Studio, the Paper card. -----

test.describe('game', () => {
  const app = withLaunch({ project: 'examples/games/bed-wars' });
  const TABS = [
    'game',
    'teams',
    'timers',
    'areas',
    'command-blocks',
    'map',
    'story',
    'lobby',
    'test-share',
  ];

  async function openHub(window: Page): Promise<Locator> {
    const hub = window.getByTestId('game-hub');
    if (!(await hub.isVisible())) {
      await closeDialogs(window);
      await toolbarMenu(window, 'toolbar-game-hub');
    }
    await expect(hub).toBeVisible({ timeout: 30_000 });
    return hub;
  }

  for (const tab of TABS) {
    test(`game-${tab}`, async () => {
      const launched = app();
      const { window } = launched;
      const hub = await openHub(window);
      const trigger = hub.getByTestId(`game-hub-tab-${tab}`);
      if (!(await reachOr(`game-${tab}`, () => trigger.click({ timeout: 10_000 })))) return;
      await capture(
        launched,
        `game-${tab}`,
        async (shoot) => {
          await scrollHub(hub);
          await shoot();
        },
        { settleMs: 2_500 },
      );
    });
  }

  test('paper-dialog', async () => {
    const launched = app();
    const { window } = launched;
    const hub = await openHub(window);
    const dialog = window.getByTestId('paper-dialog');
    const open = async (): Promise<void> => {
      if (await dialog.isVisible()) return;
      await hub.getByTestId('game-hub-tab-test-share').click();
      const row = hub.getByTestId('game-hub-share-export-paper-plugin');
      await row.getByTestId('game-hub-share-export-paper-plugin-button').click({ timeout: 10_000 });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByTestId('paper-card')).toHaveAttribute(
        'data-state',
        /ready|refused/,
        { timeout: 60_000 },
      );
    };
    if (!(await reachOr('paper-dialog', open))) return;
    await capture(launched, 'paper-dialog', async (shoot) => {
      await open();
      await shoot();
    });
    await closeDialogs(window);
  });

  // Try it's scene with the games overlay on and the block picker closed (B1060's steps).
  test('tryit-scene', async () => {
    const launched = app();
    const { window } = launched;
    await closeDialogs(window);
    if (!(await reachOr('tryit-scene', async () => void (await openTryIt(window))))) return;
    const picker = window.getByTestId('tryit-picker');
    await capture(
      launched,
      'tryit-scene',
      async (shoot) => {
        if (await picker.isVisible()) {
          await window
            .getByTestId('tryit-picker-close')
            .click()
            .catch(() => undefined);
        }
        await expect(window.getByTestId('tryit-games')).toBeVisible({ timeout: 15_000 });
        await shoot();
      },
      { settleMs: 4_000, focus: false },
    );
    await window.keyboard.press('F6');
  });
});

/** The Game and map Studio scrolled to its top. */
async function scrollHub(hub: Locator): Promise<void> {
  await hub.evaluate((el) => {
    const e = el as unknown as {
      scrollTop: number;
      querySelectorAll(s: string): Iterable<{ scrollTop: number }>;
    };
    e.scrollTop = 0;
    for (const inner of e.querySelectorAll('*')) if (inner.scrollTop > 0) inner.scrollTop = 0;
  });
}

// --- Pick a game type, from a new mod (the user's screenshot 6). --------------------------------

test.describe('game picker', () => {
  const app = withLaunch({ newInstall: true });

  test('game-picker', async () => {
    const launched = app();
    const { window } = launched;
    await newModFromHome(window, 'Arena Nights');
    const home = await goHome(window);
    const lead = home.getByTestId('gallery-card-lead-game-hub');
    await lead.scrollIntoViewIfNeeded();
    await lead.getByTestId('gallery-make-lead-game-hub').click();
    const hub = window.getByTestId('game-hub');
    await expect(hub.getByTestId('game-hub-catalogue')).toBeVisible({ timeout: 30_000 });
    await capture(
      launched,
      'game-picker',
      async (shoot) => {
        await scrollHub(hub);
        await shoot();
      },
      { settleMs: 3_000 },
    );
  });
});

// --- The World designer, on the Islands preset. -------------------------------------------------

test.describe('world designer', () => {
  const app = withLaunch({ newInstall: true });

  test('world-designer', async () => {
    const launched = app();
    const { window } = launched;
    await newModFromHome(window, 'Coral Worlds');
    const home = await goHome(window);
    await home.getByTestId('home-tile-world').click();
    await window.getByTestId('make-chooser').getByTestId('make-choice-blank').click();
    const designer = window.getByTestId('world-designer');
    await expect(designer).toBeVisible({ timeout: 30_000 });
    await designer.getByTestId('designer-preset-islands').click();
    const state = window.getByTestId('designer-map-state');
    await expect(state).toHaveAttribute('data-world', /.+/, { timeout: 60_000 });
    await capture(
      launched,
      'world-designer',
      async (shoot) => {
        await expect(state)
          .toHaveAttribute('data-drawing', 'no', { timeout: 60_000 })
          .catch(() => undefined);
        await shoot();
      },
      {
        settleMs: 3_000,
        // One map (its own) and the controls column at least 360 px (ADR 0143 D19, D21).
        columns: {
          controls: '[data-testid="designer-controls"]',
          map: '[data-testid="designer-map"]',
          preview: '[data-testid="editor-preview"]',
        },
      },
    );
  });
});
