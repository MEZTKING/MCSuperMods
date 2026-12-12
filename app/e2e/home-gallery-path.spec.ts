/**
 * Home's gallery of everything that can be made (ADR 0129 D1, D5; the user's layout A, "Store
 * rows"). A brand-new install (`MSM_E2E_NEW_INSTALL`), Very easy's Home with no mod:
 *
 * 1. The hero with the product name and the start actions, then the chips and the rows,
 *    Featured first.
 * 2. Every chip jumps to its group, whose row comes into view and draws its first card's picture
 *    (lazy: a far row's pictures are not drawn before it is near).
 * 3. A group's **Show all N** opens all its cards as a grid; **Back** returns to the rows.
 * 4. A card with a clip plays it on hover (one canvas on Home); a card whose example has no
 *    pictures shows its drawn picture.
 * 5. **More ideas** is the last row (one place only), with Shuffle; **Show all** opens the grid,
 *    **Back** returns.
 * 6. **Make this** on the last card of the Games row asks for the mod's name, makes the mod and
 *    opens that flow in the Creator.
 *
 * Every card in a row has the same height, and a More ideas card the gallery cards' width and
 * height (B713). At 900, 1280, 1920 and 2560 pixels wide (ADR 0143 D1, D2; B1055) Home's content
 * is one page column of whole cards (7 at 1,920, 9 at 2,560), every row shows that many whole
 * cards (or its group's count) and no more, no card is cut and nothing scrolls sideways. With
 * `GALLERY_SHOTS=<folder>` the window is drawn at device scale 2 and screenshots of Home's top,
 * the Vehicles and Mobs rows, the More ideas row under the row before it, a Show all and More
 * ideas' Show all are saved there at widths 1280 and 1920.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import { type LaunchedApp, launchApp } from './fixtures';

const SHOTS = process.env.GALLERY_SHOTS;
/** WebGL under xvfb (the cards' clips), as the Showcase's e2e. */
const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const ARGS = SHOTS === undefined ? WEBGL_ARGS : [...WEBGL_ARGS, '--force-device-scale-factor=2'];

let base: string | undefined;
const launches: LaunchedApp[] = [];
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
    delete savedEnv[key];
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

function setEnv(key: string, value: string): void {
  if (!(key in savedEnv)) savedEnv[key] = process.env[key];
  process.env[key] = value;
}

/**
 * The window at `width` CSS pixels wide (900 high), once the page has taken the new size and its
 * layout has settled: under load the resize, the page column's measure and the rows' render land
 * over several frames, and a fixed pause read the column at one width and the rows at another.
 */
async function sizeWindow(launched: LaunchedApp, width: number): Promise<void> {
  const content = await launched.app.evaluate(({ BrowserWindow }, w) => {
    const one = BrowserWindow.getAllWindows()[0];
    one?.setSize(w, 900);
    // CSS pixels: the content's width at the page's zoom (Size of everything).
    return one === undefined ? w : (one.getContentSize()[0] ?? w) / one.webContents.getZoomFactor();
  }, width);
  const window = launched.window;
  await expect
    .poll(async () => Math.abs((await window.evaluate<number>('window.innerWidth')) - content), {
      timeout: 30_000,
    })
    .toBeLessThanOrEqual(1);
  // The layout is settled when Home's column and rows read the same over a quarter second.
  const layout = () =>
    window.evaluate<string>(`(() => {
      const box = document.querySelector('[data-testid="home"] [data-page-cards]');
      const rows = [...document.querySelectorAll('[data-testid^="gallery-row-"]')]
        .filter((list) => list.tagName === 'UL')
        .map((list) => [...list.children].map((card) => Math.round(card.getBoundingClientRect().left)));
      const page = document.documentElement;
      return JSON.stringify([
        box?.getAttribute('data-page-cards'),
        box?.getBoundingClientRect().width,
        box?.firstElementChild?.getBoundingClientRect().left,
        rows,
        page.scrollHeight - page.clientHeight,
      ]);
    })()`);
  let last = await layout();
  await expect
    .poll(
      async () => {
        await window.waitForTimeout(250);
        const now = await layout();
        const same = now === last;
        last = now;
        return same;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
}

/** The group ids in the chips' order. */
async function groupIds(home: Locator): Promise<string[]> {
  return home
    .getByTestId('gallery-chips')
    .locator('button')
    .evaluateAll((buttons) =>
      buttons.map((button) =>
        (button.getAttribute('data-testid') ?? '').replace('gallery-chip-', ''),
      ),
    );
}

/** The page column's cards at a window this wide (ADR 0143 D1; `components/ui/layout.ts`). */
function columnAt(width: number): { cards: number; column: number } {
  const gutter = width < 1000 ? 16 : 24;
  const cards = Math.min(10, Math.max(2, Math.floor((width - 2 * gutter + 12) / 254)));
  return { cards, column: cards * 242 + (cards - 1) * 12 };
}

/**
 * Every row's cards share one height; the page never scrolls sideways; the column holds whole
 * cards and every row shows that many (or its group's count), none cut (ADR 0143 D1, D2).
 */
async function checkLayout(launched: LaunchedApp, home: Locator, width: number): Promise<void> {
  await sizeWindow(launched, width);
  const column = await home.evaluate((element) => {
    const box = element.querySelector('[data-page-cards]');
    const inner = box?.firstElementChild?.getBoundingClientRect();
    return {
      // The box the column counts itself from (Home's width less its scrollbar).
      width: box?.getBoundingClientRect().width ?? 0,
      cards: Number(box?.getAttribute('data-page-cards') ?? 0),
      column: inner?.width ?? 0,
      left: inner?.left ?? 0,
      right: inner?.right ?? 0,
      window: (globalThis as unknown as { innerWidth: number }).innerWidth,
    };
  });
  // Only Home scrolls, never the window: a window scrollbar narrows Home by its width and moves
  // the column (it did, late, while More ideas' status line sat outside Home's scroller).
  const page = await launched.window.evaluate(`(() => {
    const page = document.documentElement;
    return [page.scrollHeight - page.clientHeight, page.scrollWidth - page.clientWidth];
  })()`);
  expect(page, `${width}: the window scrolls`).toEqual([0, 0]);
  const wanted = columnAt(column.width);
  const where = `${width}: ${JSON.stringify(column)}`;
  expect(column.cards, where).toBe(wanted.cards);
  expect(Math.abs(column.column - wanted.column), where).toBeLessThanOrEqual(0.5);
  // The brief's widths, where the screen lets the window be that wide (a small X screen clamps it).
  if (column.window === 1920) expect(column.cards, where).toBe(7);
  if (column.window === 2560) {
    expect([column.cards, Math.round(column.column)], where).toEqual([9, 2274]);
  }
  const rows = await home.locator('[data-testid^="gallery-row-"]').evaluateAll((lists) =>
    lists
      .filter((list) => list.tagName === 'UL')
      .map((list) => {
        const section = list.closest('section');
        const counted = section?.querySelector('h2 span')?.textContent ?? '';
        return {
          id: list.getAttribute('data-testid') ?? '',
          shown: list.children.length,
          group: Number.parseInt(counted, 10),
          lefts: [...list.children].map((card) => card.getBoundingClientRect().left),
          rights: [...list.children].map((card) => card.getBoundingClientRect().right),
          sideways: list.scrollWidth - list.clientWidth,
        };
      }),
  );
  expect(rows.length).toBeGreaterThan(6);
  for (const row of rows) {
    const one = `${width} ${row.id}: ${JSON.stringify(row)}`;
    expect(row.shown, one).toBe(Math.min(row.group, column.cards));
    expect(row.sideways, one).toBeLessThanOrEqual(0);
    for (const left of row.lefts) expect(left, one).toBeGreaterThanOrEqual(column.left - 0.5);
    for (const right of row.rights) expect(right, one).toBeLessThanOrEqual(column.right + 0.5);
  }
  const heights = await home
    .locator('[data-testid^="gallery-row-"]')
    .evaluateAll((rows) =>
      rows
        .filter((row) => row.tagName === 'UL')
        .map((row) => [
          ...new Set(
            [...row.children].map((card) => Math.round(card.getBoundingClientRect().height)),
          ),
        ]),
    );
  for (const one of heights) expect(one.length).toBe(1);
  // A More ideas card is a gallery card: the same width and height (B713, D7).
  // The row's cards load only once the row is in view (`MoreIdeas.tsx`), and since the Learn row
  // (B911) the row sits below the view after Back, so the row comes into view first.
  const ideasRow = home.getByTestId('gallery-group-ideas');
  await ideasRow.scrollIntoViewIfNeeded();
  const ideaCard = ideasRow.getByTestId('idea-card-0');
  await ideaCard.scrollIntoViewIfNeeded();
  await expect(ideaCard).toBeVisible({ timeout: 30_000 });
  const sizes = await home.evaluate((element) => {
    const box = (selector: string) => {
      const one = element.querySelector(selector)?.getBoundingClientRect();
      return one === undefined ? null : [one.width, one.height];
    };
    return {
      gallery: box('[data-testid="gallery-row-blocks"] > li'),
      idea: box('[data-testid="gallery-group-ideas"] [data-testid="idea-card-0"]'),
    };
  });
  expect(sizes.gallery).not.toBeNull();
  expect(sizes.idea).not.toBeNull();
  const [galleryWidth, galleryHeight] = sizes.gallery ?? [0, 0];
  const [ideaWidth, ideaHeight] = sizes.idea ?? [0, 0];
  const said = JSON.stringify(sizes);
  expect(Math.abs(ideaWidth - galleryWidth), said).toBeLessThanOrEqual(0.5);
  expect(Math.abs(ideaHeight - galleryHeight), said).toBeLessThanOrEqual(0.5);
  const sideways = await home.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(sideways).toBeLessThanOrEqual(0);
}

/** Saves Home's top, the Vehicles and Mobs rows, More ideas and two Show alls at `width`. */
async function shots(launched: LaunchedApp, home: Locator, width: number): Promise<void> {
  if (SHOTS === undefined) return;
  const window: Page = launched.window;
  await sizeWindow(launched, width);
  await home.evaluate((element) => {
    element.scrollTop = 0;
  });
  await window.mouse.move(2, 2);
  await window.waitForTimeout(2500);
  await window.screenshot({ path: join(SHOTS, `home-top-${width}.png`) });
  for (const group of ['vehicles', 'mobs']) {
    await home.getByTestId(`gallery-chip-${group}`).click();
    await expect(
      home.getByTestId(`gallery-row-${group}`).locator('[data-testid^="gallery-picture-"]').first(),
    ).toHaveAttribute('data-loaded', 'true', { timeout: 30_000 });
    await window.mouse.move(2, 2);
    await window.waitForTimeout(3000);
    await window.screenshot({ path: join(SHOTS, `home-${group}-${width}.png`) });
  }
  await home.getByTestId('gallery-chip-ideas').click();
  await expect(home.getByTestId('idea-still-0')).toBeVisible({ timeout: 30_000 });
  // The More ideas row at the bottom of the view, under the gallery row before it.
  await home.getByTestId('gallery-group-ideas').evaluate((element) => {
    (element as unknown as { scrollIntoView(options: unknown): void }).scrollIntoView({
      block: 'end',
    });
  });
  await window.waitForTimeout(3000);
  await window.mouse.move(2, 2);
  await window.screenshot({ path: join(SHOTS, `home-more-ideas-${width}.png`), timeout: 90_000 });
  await home.getByTestId('gallery-chip-blocks').click();
  await home.getByTestId('gallery-show-all-blocks').click();
  await window.mouse.move(2, 2);
  await window.waitForTimeout(4000);
  await window.screenshot({ path: join(SHOTS, `home-show-all-${width}.png`), timeout: 90_000 });
  await home.getByTestId('gallery-back').click();
  await home.getByTestId('gallery-chip-ideas').click();
  await home.getByTestId('gallery-show-all-ideas').click();
  await expect(home.getByTestId('gallery-all').getByTestId('idea-still-0')).toBeVisible({
    timeout: 30_000,
  });
  await window.mouse.move(2, 2);
  await window.waitForTimeout(4000);
  await window.screenshot({
    path: join(SHOTS, `home-show-all-ideas-${width}.png`),
    timeout: 90_000,
  });
  await home.getByTestId('gallery-back').click();
}

test('home gallery: every group, Show all, and Make this from a deep card', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-home-gallery-'));
  const msmHome = join(base, 'msm-home');
  if (SHOTS !== undefined) mkdirSync(SHOTS, { recursive: true });
  setEnv('MSM_E2E_NEW_INSTALL', '1');
  const launched = await launchApp({
    reuse: { projectDir: join(base, 'picked'), outDir: join(base, 'out'), msmHome },
    args: ARGS,
  });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  // The hero and the rows, Featured first. ------------------------------------------------------
  const hero = home.getByTestId('home-hero');
  await expect(hero).toContainText('MCSuperMods');
  for (const id of ['home-new', 'home-open', 'home-surprise']) {
    await expect(hero.getByTestId(id)).toBeVisible();
  }
  const gallery = home.getByTestId('home-gallery');
  await expect(gallery).toBeVisible();
  const ids = await groupIds(home);
  expect(ids[0]).toBe('featured');
  expect(ids.at(-1)).toBe('ideas');
  expect(ids.length).toBeGreaterThan(6);
  for (const id of ['blocks', 'mobs', 'worlds', 'games']) expect(ids).toContain(id);
  // More ideas only as the gallery's last row.
  await expect(home.getByTestId('more-ideas')).toHaveCount(1);
  await expect(gallery.getByTestId('gallery-group-ideas').getByTestId('more-ideas')).toHaveCount(1);

  // A far row draws no picture before it is near. --------------------------------------------
  const last = ids.at(-2) ?? '';
  const farFirst = gallery
    .getByTestId(`gallery-row-${last}`)
    .locator('[data-testid^="gallery-picture-"]')
    .first();
  await expect(farFirst).toHaveAttribute('data-loaded', 'false');

  // Every chip jumps to its group; its row's first picture is drawn. -------------------------
  for (const id of ids) {
    await home.getByTestId(`gallery-chip-${id}`).click();
    const group = gallery.getByTestId(`gallery-group-${id}`);
    await expect(group).toBeInViewport({ timeout: 10_000 });
    if (id === 'featured') {
      await expect(group.locator('[data-testid^="showcase-card-"]').first()).toBeVisible();
      continue;
    }
    if (id === 'ideas') {
      await expect(group.getByTestId('idea-card-0')).toBeVisible({ timeout: 30_000 });
      continue;
    }
    const picture = group.locator('[data-testid^="gallery-picture-"]').first();
    await expect(picture).toHaveAttribute('data-loaded', 'true', { timeout: 30_000 });
  }

  // A row shows whole cards only, with no buttons to scroll it (ADR 0143 D2). -----------------
  const blocksRow = gallery.getByTestId('gallery-row-blocks');
  await home.getByTestId('gallery-chip-blocks').click();
  await blocksRow.hover();
  await expect(gallery.getByTestId('gallery-row-blocks-right')).toHaveCount(0);
  expect(await blocksRow.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  // One Tab stop with a roving focus: the arrow keys move the current card (ADR 0143 D24).
  const firstMake = blocksRow.locator('[data-testid^="gallery-make-"]').first();
  await firstMake.focus();
  await window.keyboard.press('ArrowRight');
  await expect(blocksRow.locator(':scope > li').nth(1).locator(':focus')).toHaveCount(1);
  await expect(firstMake).toHaveAttribute('tabindex', '-1');

  // Show all and Back. -----------------------------------------------------------------------
  const count = Number.parseInt(
    (await gallery.getByTestId('gallery-group-blocks').locator('h2 span').textContent()) ?? '',
    10,
  );
  expect(count).toBeGreaterThan(await blocksRow.locator('li').count());
  await gallery.getByTestId('gallery-show-all-blocks').click();
  const all = gallery.getByTestId('gallery-all');
  await expect(all).toBeVisible();
  await expect(all.getByRole('heading', { name: 'Blocks' })).toBeVisible();
  await expect(gallery.getByTestId('gallery-all-grid').locator('li')).toHaveCount(count);
  await expect(gallery.getByTestId('gallery-back')).toBeFocused();
  await gallery.getByTestId('gallery-back').click();
  await expect(all).toBeHidden();
  await expect(blocksRow).toBeVisible();

  // A card with a clip plays it on hover; a card without pictures shows its drawn one. ----------
  await home.getByTestId('gallery-chip-vehicles').click();
  const vehicle = gallery
    .getByTestId('gallery-row-vehicles')
    .locator('[data-testid^="gallery-card-"]')
    .first();
  await expect(vehicle.locator('[data-testid^="gallery-example-"]')).toBeVisible();
  const vehiclePicture = vehicle.locator('[data-testid^="gallery-picture-"]');
  await expect(vehiclePicture).toHaveAttribute('data-loaded', 'true', { timeout: 30_000 });
  await vehiclePicture.hover();
  await expect(vehiclePicture).toHaveAttribute('data-playing', 'true', { timeout: 10_000 });
  await expect(home.locator('canvas')).toHaveCount(1, { timeout: 30_000 });
  await window.mouse.move(2, 2);
  await expect(vehiclePicture).toHaveAttribute('data-playing', 'false', { timeout: 10_000 });
  // Past the row's whole cards: in its Show all, it comes near and is drawn.
  await home.getByTestId('gallery-chip-scripts').click();
  await gallery.getByTestId('gallery-show-all-scripts').click();
  const rule = gallery.getByTestId('gallery-picture-flow-game-rule');
  await rule.scrollIntoViewIfNeeded();
  await expect(rule).toHaveAttribute('data-picture', 'look', { timeout: 30_000 });
  const ruleStill = await gallery.getByTestId('gallery-still-flow-game-rule').evaluate((image) => {
    const page = globalThis as unknown as {
      devicePixelRatio: number;
      getComputedStyle(element: unknown): { imageRendering: string };
    };
    const one = image as unknown as {
      naturalWidth: number;
      getBoundingClientRect(): { width: number };
    };
    return {
      rendering: page.getComputedStyle(one).imageRendering,
      natural: one.naturalWidth,
      shown: Math.round(one.getBoundingClientRect().width * Math.min(2, page.devicePixelRatio)),
    };
  });
  expect(ruleStill.rendering).toBe('pixelated');
  expect(Math.abs(ruleStill.natural - ruleStill.shown)).toBeLessThanOrEqual(1);
  await gallery.getByTestId('gallery-back').click();

  // More ideas: the last row, Shuffle, Show all and Back. -------------------------------------
  await home.getByTestId('gallery-chip-ideas').click();
  const ideasRow = gallery.getByTestId('gallery-group-ideas');
  await expect(ideasRow.getByRole('heading', { name: 'More ideas' })).toBeVisible();
  await expect(ideasRow.getByTestId('idea-name-0')).not.toBeEmpty({ timeout: 30_000 });
  const before = await ideasRow.getByTestId('idea-name-0').textContent();
  await ideasRow.getByTestId('more-ideas-shuffle').click();
  await expect(ideasRow.getByTestId('idea-name-0')).not.toHaveText(before ?? '', {
    timeout: 30_000,
  });
  await gallery.getByTestId('gallery-show-all-ideas').click();
  const ideasAll = gallery.getByTestId('gallery-all');
  await expect(ideasAll.getByTestId('ideas-list')).toBeVisible();
  await expect(ideasAll.getByTestId('idea-card-0')).toBeVisible({ timeout: 30_000 });
  await gallery.getByTestId('gallery-back').click();
  await expect(ideasAll).toBeHidden();
  await expect(ideasRow).toBeVisible();

  for (const width of [900, 1280, 1920, 2560]) await checkLayout(launched, home, width);
  await shots(launched, home, 1280);
  await shots(launched, home, 1920);

  // Make this on the last card of the Games group, through its Show all. -------------------
  await home.getByTestId('gallery-chip-games').click();
  await gallery.getByTestId('gallery-show-all-games').click();
  const make = gallery
    .getByTestId('gallery-all-grid')
    .locator('[data-testid^="gallery-make-"]')
    .last();
  const label = (await make.getAttribute('aria-label')) ?? '';
  const title = label.replace('Make this: ', '');
  expect(title).not.toBe('');
  await make.scrollIntoViewIfNeeded();
  await make.click();
  const newMod = window.getByTestId('new-mod-dialog');
  await expect(newMod).toBeVisible();
  const name = await newMod.getByTestId('new-mod-name').inputValue();
  expect(name).toMatch(/ Mod$/);
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  await expect
    .poll(() => existsSync(join(msmHome, 'Documents', 'MCSuperMods', name, 'msm.project.json')))
    .toBe(true);
  const creator = window.getByTestId('creator-dialog');
  await expect(creator).toBeVisible({ timeout: 30_000 });
  await expect(creator.getByRole('heading', { name: `Create: ${title}` })).toBeVisible();
});
