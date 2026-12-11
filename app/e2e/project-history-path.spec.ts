/**
 * Project history end to end (ADR 0153; brief B1283 after B1274 to B1282), over a copy of the
 * library's Simple block starter (`examples/starters/simple-block`), MSM's own made-up mod. The AI
 * helper is the scripted model (`MSM_E2E_AI_SCRIPT`, a script this spec writes), so no key or
 * network is involved. Software WebGL draws the compare's preview pair.
 *
 * 1. Opening the mod starts its history ("History starts here"); three saves with changes (a
 *    block added by name, the starter's block changed through Edit as raw text, the added block
 *    removed) each add a point with what changed in words, newest first under Today; the third
 *    save's row comes while the timeline (opened from the palette by "undo yesterday") is open.
 * 2. With an unsaved change, the AI helper's scripted **Add to my mod** makes the point "Before
 *    the AI helper's changes" (a point is made only when something differs from the newest).
 * 3. **Save a point…** names a point; **Only named points** shows it alone.
 * 4. **Compare with now** on the first save's point: the starter's block among the changed
 *    things, its pair drawn by the preview panel from each side's mod.
 * 5. Settings > **History**: what the history takes, the limit, **Make it smaller**.
 * 6. Nothing outside `.msm/history/` changed by history (the folder before and after the named
 *    point, the compare and Settings > History).
 * 7. **Go back to this point**: the mod as it was then (the added block back, the AI helper's
 *    sword gone), not saved and its files untouched; Undo brings the present back.
 * 8. **Bring back one thing**: the removed block back from a point.
 * 9. A restart: the timeline still there from the status bar's link, no "Changed outside" point;
 *    the mod's folder made a Git repository by this spec (when the `git` program is on the
 *    machine, with `.msm/` in its `.gitignore`) shows its commit as a **From Git** row with
 *    Compare and without Go back, **Show Git's history** hides it, and Git's files are left as
 *    they were.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  openAddDialog,
  openRawText,
  outputDir,
  saveMod,
  toolbarMenu,
} from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
const NS = 'msm_starter';
const SIMPLE_BLOCK = join(appDir, '..', 'examples', 'starters', 'simple-block');
const TILES = `${NS}:ruby_tiles`;
const LAMP = `${NS}:ruby_lamp`;
const SWORD = 'ruby:ruby_sword';
const NAMED = 'Hard ruby tiles';
const COMMIT = 'Ruby tiles kept in Git';

/** The scripted model: one Ruby Sword from the library's starter, then its closing words. */
const AI_SCRIPT = {
  turns: [
    {
      content: [
        { type: 'text', text: 'A ruby sword it is. Nothing goes into your mod until you say so.' },
        {
          type: 'tool_use',
          name: 'add_starter',
          input: {
            starterId: 'custom-sword',
            namespace: 'ruby',
            values: { sword_name: 'Ruby Sword' },
          },
        },
      ],
    },
    {
      content: [
        { type: 'text', text: 'The Ruby Sword is ready. Add it to your mod when you like it.' },
      ],
    },
  ],
};

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** Whether the `git` program is on this machine. */
function hasGit(): boolean {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Every file of the mod's folder outside `.msm/` and `.git/`, by its path, with its SHA-256: what
 * history must never change.
 */
function modFiles(root: string, dir = root, into: Record<string, string> = {}) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const name = relative(root, path).split('\\').join('/');
    if (name === '.msm' || name === '.git') continue;
    if (entry.isDirectory()) modFiles(root, path, into);
    else into[name] = createHash('sha256').update(readFileSync(path)).digest('hex');
  }
  return into;
}

/** Every file below `.msm/`, by its path. */
function msmFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else out.push(relative(root, path).split('\\').join('/'));
    }
  };
  walk(join(root, '.msm'));
  return out.sort();
}

/** Opens the command palette with `query` typed. */
async function openPalette(window: Page, query: string): Promise<Locator> {
  await window.keyboard.press('ControlOrMeta+Shift+P');
  const palette = window.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  await palette.getByTestId('command-palette-input').fill(query);
  return palette;
}

/** Opens the timeline from the palette by the words people use. */
async function openHistory(window: Page): Promise<Locator> {
  const palette = await openPalette(window, 'undo yesterday');
  await palette.getByTestId('command-history').click();
  await expect(palette).toBeHidden();
  const view = window.getByTestId('history-view');
  await expect(view).toBeVisible();
  return view;
}

/** The timeline's point rows (the row buttons, not their details). */
function rows(view: Locator): Locator {
  return view.locator('[data-testid^="history-point-"][data-kind]');
}

/** The row whose words hold `text`. */
function row(view: Locator, text: string | RegExp): Locator {
  return rows(view).filter({ hasText: text });
}

/** Opens a row and returns its details. */
async function openRow(view: Locator, text: string | RegExp): Promise<Locator> {
  const button = row(view, text).first();
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  const id = await button.getAttribute('data-testid');
  return view.getByTestId(`${id}-details`);
}

/** Closes the timeline. */
async function closeHistory(window: Page): Promise<void> {
  await window.getByTestId('history-close').click();
  await expect(window.getByTestId('history-view')).toBeHidden();
}

/** Opens an element of the mod by its row and waits for it to be the open one. */
async function openElement(window: Page, id: string): Promise<void> {
  const target = window.getByTestId(`element-row-${id}`);
  await expect(async () => {
    await target.click();
    await expect(target).toHaveAttribute('aria-current', 'true', { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/** Replaces the open thing's Raw JSON with `data` and applies it, in one input event. */
async function applyRawJson(window: Page, data: unknown): Promise<void> {
  await openRawText(window);
  const panel = window.getByRole('region', { name: 'Raw JSON' });
  await expect(panel.locator('.monaco-editor .view-lines')).toBeVisible();
  await panel.locator('.monaco-editor').click({ position: { x: 80, y: 10 } });
  await window.keyboard.press('ControlOrMeta+A');
  await window.keyboard.press('Delete');
  await window.keyboard.insertText(JSON.stringify(data));
  await panel.getByRole('button', { name: 'Apply' }).click();
  await expect(panel.getByRole('button', { name: 'Apply' })).toBeDisabled();
}

/** The footer's saved state. */
function savedState(window: Page): Locator {
  return window.locator('footer').getByText(/^(Saved|Not saved yet)$/);
}

test('project history: points on save, a named point, the AI helper, compare, go back, bring back, Settings, a restart and Git', async () => {
  test.setTimeout(300_000);
  base = mkdtempSync(join(tmpdir(), 'msm-history-'));
  const folders = {
    projectDir: join(base, NS),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  cpSync(SIMPLE_BLOCK, folders.projectDir, { recursive: true });
  const script = join(base, 'history-sword.script.json');
  writeFileSync(script, JSON.stringify(AI_SCRIPT));
  mkdirSync(outputDir, { recursive: true });

  const launched = await launchApp({ reuse: folders, aiScript: script, args: WEBGL_ARGS });
  launches.push(launched);
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  await toolbarMenu(window, 'toolbar-open-project');
  await expect(window.getByTestId(`element-row-${TILES}`)).toBeVisible();

  // 1. Opening starts the history; three saves add three points. -------------------------------
  const view = await openHistory(window);
  await expect(row(view, 'History starts here')).toHaveCount(1, { timeout: 30_000 });
  await closeHistory(window);

  // Save 1: a block added by its name.
  await openAddDialog(window);
  const add = window.getByTestId('new-element-dialog');
  await expect(add).toBeVisible();
  await add.getByTestId('new-element-filter').fill('simple block');
  await add.getByTestId('template-msm_block_simple').check();
  await add.getByTestId('new-element-name').fill('Ruby lamp');
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();
  await expect(window.getByTestId(`element-row-${LAMP}`)).toBeVisible();
  await saveMod(window);

  await openHistory(window);
  await expect(row(view, 'Ruby lamp added')).toHaveCount(1, { timeout: 30_000 });
  const first = await openRow(view, 'Ruby lamp added');
  await expect(first.getByTestId('history-change')).toContainText('Since the point before');
  await expect(first.getByTestId('history-change')).toContainText('Ruby lamp');
  await closeHistory(window);

  // Save 2: the starter's block made harder, through Edit as raw text.
  await openElement(window, TILES);
  const tiles = JSON.parse(
    readFileSync(join(folders.projectDir, 'content', NS, 'block', 'ruby_tiles.json'), 'utf8'),
  ) as { data: { components: { 'msm:breakable': { hardness: number; resistance: number } } } };
  tiles.data.components['msm:breakable'].hardness = 5;
  tiles.data.components['msm:breakable'].resistance = 6;
  await applyRawJson(window, tiles.data);
  await saveMod(window);
  await openHistory(window);
  await expect(row(view, 'Ruby tiles changed')).toHaveCount(1, { timeout: 30_000 });

  // Save 3, with the timeline open: the added block removed. The row comes without reopening.
  await window.getByRole('button', { name: 'Remove Ruby lamp', exact: true }).click();
  await expect(window.getByTestId(`element-row-${LAMP}`)).toHaveCount(0);
  await saveMod(window);
  await expect(row(view, 'Ruby lamp removed')).toHaveCount(1, { timeout: 30_000 });
  // Newest first.
  const words = await rows(view).allTextContents();
  const at = (text: string) => words.findIndex((entry) => entry.includes(text));
  expect(at('Ruby lamp removed')).toBeLessThan(at('Ruby tiles changed'));
  expect(at('Ruby tiles changed')).toBeLessThan(at('Ruby lamp added'));
  expect(at('Ruby lamp added')).toBeLessThan(at('History starts here'));
  await expect(view.getByTestId('history-day').first()).toHaveText('Today');

  // 2. The AI helper's changes: a point before them. A point is made only when something
  // differs from the newest one, so the block is first made harder again, left unsaved.
  await closeHistory(window);
  tiles.data.components['msm:breakable'].hardness = 7;
  await openElement(window, TILES);
  await applyRawJson(window, tiles.data);
  await expect(savedState(window)).toHaveText('Not saved yet');
  const palette = await openPalette(window, 'AI helper');
  await palette.getByTestId('command-aiHelper').click();
  await expect(palette).toBeHidden();
  const ai = window.getByTestId('ai-panel');
  await expect(ai).toBeVisible();
  await ai.getByTestId('ai-input').fill('make a ruby sword');
  await ai.getByTestId('ai-send').click();
  await expect(ai.getByTestId('ai-stop')).toBeHidden({ timeout: 30_000 });
  await expect(ai.getByTestId('ai-status-look')).toBeVisible({ timeout: 30_000 });
  await ai.getByTestId('ai-status-look').click();
  await ai.getByTestId('ai-apply').click();
  await expect(window.getByTestId(`element-row-${SWORD}`)).toBeVisible({ timeout: 30_000 });
  await expect(savedState(window)).toHaveText('Not saved yet');
  await openHistory(window);
  await expect(row(view, "Before the AI helper's changes")).toHaveCount(1, { timeout: 30_000 });
  await expect(row(view, "Before the AI helper's changes").getByTestId('history-mark')).toHaveText(
    'Before a change',
  );

  const before = modFiles(folders.projectDir);

  // 3. A named point. ------------------------------------------------------------------------
  await view.getByTestId('history-save-point').click();
  const name = window.getByTestId('history-name-dialog');
  await expect(name).toBeVisible();
  await name.getByTestId('history-name-input').fill(NAMED);
  await name.getByTestId('history-name-save').click();
  await expect(name).toBeHidden();
  await expect(row(view, NAMED)).toHaveCount(1, { timeout: 30_000 });
  await expect(row(view, NAMED).getByTestId('history-mark')).toHaveText('Named');
  await view.getByTestId('history-only-named').check();
  await expect(rows(view)).toHaveCount(1);
  await view.getByTestId('history-only-named').uncheck();
  await window.screenshot({ path: join(outputDir, 'project-history-timeline.png') });

  // 4. Compare with now: the starter's block before it was made harder, drawn twice. -----------
  const lampAdded = await openRow(view, 'Ruby lamp added');
  await lampAdded.getByTestId('history-action-compare-now').click();
  const compare = lampAdded.getByTestId('history-compare');
  await expect(compare).toBeVisible();
  await expect(compare.getByTestId('history-compare-counts')).toBeVisible({ timeout: 30_000 });
  const changed = compare
    .getByTestId('history-compare-thing')
    .filter({ hasText: 'Ruby tiles' })
    .first();
  await expect(changed).toHaveAttribute('data-change', 'changed');
  await changed.locator('button').first().click();
  const pair = compare.getByTestId('history-compare-pair');
  await expect(pair).toHaveCount(1);
  await expect(pair).toHaveAttribute('data-view', 'panel');
  await expect(pair.getByTestId('upgrade-pair-before')).toBeVisible({ timeout: 30_000 });
  await expect(pair.getByTestId('upgrade-pair-after')).toBeVisible();
  await pair.scrollIntoViewIfNeeded();
  // Each side's own block drawn by the preview panel from that side's mod.
  await expect(pair.getByText('Loading view…')).toHaveCount(0, { timeout: 60_000 });
  await expect(pair.getByText('Loading preview…')).toHaveCount(0, { timeout: 60_000 });
  for (const side of ['upgrade-pair-before', 'upgrade-pair-after']) {
    const drawn = pair.getByTestId(side);
    await expect(drawn.getByTestId('live-view')).toContainText('Ruby tiles: a block.');
    await expect(drawn.locator('canvas')).toHaveCount(1);
  }
  await window.screenshot({ path: join(outputDir, 'project-history-compare.png') });
  await lampAdded.getByTestId('history-compare-close').click();
  await expect(compare).toBeHidden();

  // 5. Settings > History: the size and Make it smaller. ----------------------------------------
  await toolbarMenu(window, 'toolbar-settings');
  const settings = window.getByTestId('settings-dialog');
  await expect(settings).toBeVisible();
  await settings.getByTestId('settings-page-history').click();
  const page = settings.getByTestId('settings-history');
  await expect(page.getByTestId('history-size')).toHaveText(/^History takes .+ for \d+ points\.$/, {
    timeout: 30_000,
  });
  await expect(page.getByTestId('settings-history-cap')).toHaveValue('1gb');
  await page.getByTestId('settings-history-smaller').click();
  await expect(
    page.getByTestId('settings-history-result').or(page.getByTestId('settings-history-proposal')),
  ).toBeVisible({ timeout: 30_000 });
  if (await page.getByTestId('settings-history-proposal').isVisible()) {
    await page.getByTestId('settings-history-keep').click();
  }
  await window.keyboard.press('Escape');
  await expect(settings).toBeHidden();

  // 6. The named point, the compare and Settings changed nothing outside `.msm/history/`. -------
  expect(modFiles(folders.projectDir)).toEqual(before);
  const kept = msmFiles(folders.projectDir);
  expect(kept.some((path) => path.startsWith('.msm/history/points/'))).toBe(true);
  expect(kept.some((path) => path.startsWith('.msm/history/blobs/'))).toBe(true);

  // 7. Go back to the first save's point; Undo brings the present back. ------------------------
  const goBack = await openRow(view, 'Ruby lamp added');
  await goBack.getByTestId('history-action-go-back').click();
  await expect(goBack.getByTestId('history-panel-go-back')).toContainText(
    'What you have now is kept as a point first, and Undo brings it back.',
  );
  await goBack.getByTestId('history-go-back-confirm').click();
  await expect(view).toBeHidden({ timeout: 30_000 });
  await expect(window.getByTestId(`element-row-${LAMP}`)).toBeVisible();
  await expect(window.getByTestId(`element-row-${SWORD}`)).toHaveCount(0);
  await expect(savedState(window)).toHaveText('Not saved yet');
  await expect(window.getByTestId('status-toast-text')).toContainText(
    'Your mod is not saved yet; Undo brings back what you had.',
  );
  // Going back wrote nothing to the mod's own files: it waits for a save.
  expect(modFiles(folders.projectDir)['content/msm_starter/block/ruby_lamp.json']).toBeUndefined();
  await window.getByTestId('toolbar-undo').click();
  await expect(window.getByTestId(`element-row-${SWORD}`)).toBeVisible();
  await expect(window.getByTestId(`element-row-${LAMP}`)).toHaveCount(0);

  // 8. Bring back one thing: the removed block, from the point where it was changed last. -----
  await openHistory(window);
  const tilesChanged = await openRow(view, 'Ruby tiles changed');
  await tilesChanged.getByTestId('history-action-bring-back').click();
  const list = tilesChanged.getByTestId('history-bring-back-list');
  await expect(list).toBeVisible({ timeout: 30_000 });
  const lampChoice = list.locator('li').filter({ hasText: 'Ruby lamp' }).first();
  await expect(lampChoice).toContainText('Gone now');
  await lampChoice.getByRole('button', { name: 'Bring back' }).click();
  await tilesChanged.getByTestId('history-bring-back-confirm').click();
  await expect(tilesChanged.getByTestId('history-bring-back-done')).toHaveText(
    'Ruby lamp is back as it was at this point. Undo puts it as it was.',
  );
  await expect(window.getByTestId(`element-row-${LAMP}`)).toBeVisible();
  await closeHistory(window);
  await saveMod(window);

  // 9. A restart, with the mod's folder in a Git repository of its own. ------------------------
  const git = hasGit();
  if (git) {
    writeFileSync(join(folders.projectDir, '.gitignore'), '.msm/\n');
    const run = (...args: string[]) =>
      execFileSync(
        'git',
        ['-c', 'user.name=MSM Tester', '-c', 'user.email=tester@example.invalid', ...args],
        { cwd: folders.projectDir, stdio: 'ignore' },
      );
    run('init', '--quiet');
    run('add', '--all');
    run('commit', '--quiet', '--no-gpg-sign', '-m', `${COMMIT}\n\nMade by the e2e spec.`);
  } else {
    console.log('project-history: no git program here, so the From Git rows are not checked.');
  }
  const pointsBefore = msmFiles(folders.projectDir).filter((path) =>
    path.startsWith('.msm/history/points/'),
  ).length;
  await launched.close();
  launches.splice(launches.indexOf(launched), 1);

  const again = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  launches.push(again);
  const reopened = again.window;
  await reopened.waitForLoadState('domcontentloaded');
  await toolbarMenu(reopened, 'toolbar-open-project');
  await expect(reopened.getByTestId(`element-row-${LAMP}`)).toBeVisible();
  await reopened.getByTestId('status-history').click();
  const timeline = reopened.getByTestId('history-view');
  await expect(timeline).toBeVisible();
  for (const text of [NAMED, "Before the AI helper's changes", 'Ruby tiles changed']) {
    await expect(row(timeline, text)).toHaveCount(1, { timeout: 30_000 });
  }
  // Nothing changed outside MCSuperMods: no new point on opening.
  await expect(row(timeline, 'Changed outside MCSuperMods')).toHaveCount(0);
  expect(
    msmFiles(folders.projectDir).filter((path) => path.startsWith('.msm/history/points/')).length,
  ).toBe(pointsBefore);
  if (git) {
    await expect(timeline.getByTestId('history-show-git')).toBeChecked({ timeout: 30_000 });
    const commit = timeline.locator('[data-kind="git"]').filter({ hasText: COMMIT });
    await expect(commit).toHaveCount(1);
    await expect(commit.getByTestId('history-mark')).toHaveText('From Git');
    await expect(commit.getByTestId('history-git-author')).toContainText('MSM Tester');
    await commit.click();
    const details = timeline.getByTestId(`${await commit.getAttribute('data-testid')}-details`);
    await expect(details.getByTestId('history-action-compare-now')).toBeVisible();
    await expect(details.getByTestId('history-action-go-back')).toHaveCount(0);
    // Git's own files are as the spec left them: MCSuperMods only read them.
    expect(
      execFileSync('git', ['status', '--porcelain'], { cwd: folders.projectDir, encoding: 'utf8' }),
    ).toBe('');
    await timeline.getByTestId('history-show-git').uncheck();
    await expect(timeline.locator('[data-kind="git"]')).toHaveCount(0);
    await timeline.getByTestId('history-show-git').check();
  }
  await reopened.screenshot({ path: join(outputDir, 'project-history-restart.png') });
});
