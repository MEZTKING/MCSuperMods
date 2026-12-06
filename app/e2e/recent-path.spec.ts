/**
 * The recent projects path: create project A, then project B in a second launch, then a
 * third launch with the same `MSM_HOME` lists B then A on Home's Your mods (which has the whole
 * window with no mod open, B970: no sidebar, no dock) and on the toolbar's Open split arrow, and
 * opens A from Home.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'playwright/test';
import {
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openToolbarMenu,
  outputDir,
} from './fixtures';

/** Folder names double as project names and namespaces. */
const PROJECT_A = 'recent_a';
const PROJECT_B = 'recent_b';

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true });
  base = undefined;
});

/** Launches with `projectDir` as the folder every "pick directory" dialog returns. */
async function launchWith(
  projectDir: string,
  shared: { outDir: string; msmHome: string },
): Promise<LaunchedApp> {
  const launched = await launchApp({ reuse: { projectDir, ...shared } });
  launches.push(launched);
  await launched.window.waitForLoadState('domcontentloaded');
  return launched;
}

/** Closes the most recent launch. */
async function closeLast(): Promise<void> {
  const launched = launches.pop();
  if (launched !== undefined) await launched.close();
}

test('recent projects: create A and B, relaunch, list B then A, open A', async () => {
  base = mkdtempSync(join(tmpdir(), 'msm-recent-'));
  const dirA = join(base, PROJECT_A);
  const dirB = join(base, PROJECT_B);
  const shared = { outDir: join(base, 'out'), msmHome: join(base, 'msm-home') };
  mkdirSync(outputDir, { recursive: true });

  // First launch: nothing recent yet; create A. -------------------------------------------
  let { window } = await launchWith(dirA, shared);
  await expect(window.getByTestId('home-hero')).toBeVisible();
  // Home has the whole window: no sidebar and no dock until something opens it (B970).
  await expect(window.getByTestId('main-area')).toHaveAttribute('data-layout', 'home');
  await expect(window.getByRole('navigation', { name: 'Things in this mod' })).toHaveCount(0);
  await expect(window.getByTestId('dock-tab-problems')).toHaveCount(0);
  await expect(window.getByTestId('home-your-mods')).toHaveCount(0);
  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${PROJECT_A}:pack`)).toBeVisible();
  await closeLast();

  // Second launch: A is listed; create B. ---------------------------------------------------
  ({ window } = await launchWith(dirB, shared));
  await expect(window.getByTestId('home-recent-card-0')).toContainText(PROJECT_A);
  await newProjectInFolder(window);
  await expect(window.getByTestId(`element-row-${PROJECT_B}:pack`)).toBeVisible();
  await closeLast();

  const settings = JSON.parse(readFileSync(join(shared.msmHome, 'settings.json'), 'utf8')) as {
    recentProjects?: { root: string }[];
  };
  expect(settings.recentProjects?.map((entry) => entry.root)).toEqual([dirB, dirA]);

  // Third launch: B then A on Home's Your mods and the Open split arrow; open A. -------------
  ({ window } = await launchWith(dirB, shared));
  const list = window.getByTestId('home-your-mods');
  await expect(list).toBeVisible();
  await expect(window.getByTestId('main-area')).toHaveAttribute('data-layout', 'home');
  await expect(window.getByTestId('home-recent-card-0')).toContainText(PROJECT_B);
  await expect(window.getByTestId('home-recent-card-1')).toContainText(PROJECT_A);
  await expect(window.getByTestId('home-recent-card-2')).toHaveCount(0);

  await openToolbarMenu(window, 'toolbar-open-menu');
  await expect(window.getByTestId('recent-project-0')).toContainText(PROJECT_B);
  await expect(window.getByTestId('recent-project-1')).toContainText(PROJECT_A);
  await window.keyboard.press('Escape');
  await expect(window.getByTestId('recent-project-0')).toBeHidden();

  await window.screenshot({ path: join(outputDir, 'recent-path-empty-state.png') });
  await window.getByTestId('home-recent-1').click();
  await expect(window.getByTestId(`element-row-${PROJECT_A}:pack`)).toBeVisible();
  await expect(window.getByTestId('status-mod-name')).toHaveText(PROJECT_A);
  // With a mod open, the sidebar and the dock are back.
  await expect(window.getByTestId('main-area')).toHaveAttribute('data-layout', 'mod');
  await expect(window.getByTestId('dock-tab-problems')).toBeVisible();

  // Opening A moved it to the top of the list.
  await openToolbarMenu(window, 'toolbar-open-menu');
  await expect(window.getByTestId('recent-project-0')).toContainText(PROJECT_A);
  await expect(window.getByTestId('recent-project-1')).toContainText(PROJECT_B);
});
