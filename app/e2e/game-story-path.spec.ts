/**
 * The story's path (ADR 0132 D4; plan `docs/PLAN-game-studio.md`, B749 part 2, after B742). A
 * brand-new install (`MSM_E2E_NEW_INSTALL`) makes an empty mod by name. Try it runs under
 * SwiftShader WebGL.
 *
 * 1. The Game and map Studio's **Story** tab: no stories yet; **Make a new story** asks its name
 *    in the new-thing dialog, and the Story Studio opens beside the list.
 * 2. Three steps: the new story's first step, a person (Ada, a miller) and two more steps added,
 *    each coming after the one before: "Talk to Ada" (finished when the player talks to Ada,
 *    then a line in the chat) and "Bring an emerald" (when the player has one). The
 *    chart draws three steps with an arrow into each of the last two, and each step's sentence
 *    says what finishes it in plain words. The story is saved with its three steps in order.
 * 3. The chart lights the step being played: the play-through starts lit on the first step,
 *    **Next step** lights the second with the first done, then the third, and **Step before**
 *    goes back; picking a step in the chart lights it.
 * 4. **Play from here** on "Bring an emerald" opens Try it over the Studio; the steps before it
 *    are granted there, so Ada's line from "Talk to Ada" is in What happened.
 *    Closing Try it shows the Story Studio again.
 *
 * Test ids from B730 (`game-hub-*`) and B742 (`story-*`).
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Locator, test } from 'playwright/test';
import { type LaunchedApp, launchApp, outputDir, saveMod } from './fixtures';

const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;

const MOD_NAME = 'Story Mod';
const STORY_NAME = 'the_miller';
const ADA_LINE = 'Ada thanks you for coming.';

let base: string | undefined;
let launched: LaunchedApp | undefined;
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** The chart's marks, step by step in the chart's order. */
async function marks(chart: Locator): Promise<string[]> {
  return chart
    .getByTestId('story-chart-step')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-mark') ?? ''));
}

test('a story: three steps made in the Story tab, the chart lights the played step, Play from here', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-game-story-'));
  const folders = {
    projectDir: join(base, 'picked'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  mkdirSync(outputDir, { recursive: true });
  savedEnv.MSM_E2E_NEW_INSTALL = process.env.MSM_E2E_NEW_INSTALL;
  process.env.MSM_E2E_NEW_INSTALL = '1';

  launched = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  const { window } = launched;
  await window.waitForLoadState('domcontentloaded');
  const welcome = window.getByTestId('welcome-dialog');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).click();
  await expect(welcome).toBeHidden();
  const home = window.getByTestId('home');
  await expect(home).toBeVisible();

  await home.getByTestId('home-new').click();
  const newMod = window.getByTestId('new-mod-dialog');
  await newMod.getByTestId('new-mod-name').fill(MOD_NAME);
  await newMod.getByTestId('new-mod-dialog-submit').click();
  await expect(newMod).toBeHidden();
  const projectDir = join(folders.msmHome, 'Documents', 'MCSuperMods', MOD_NAME);
  await expect.poll(() => existsSync(join(projectDir, 'msm.project.json'))).toBe(true);
  const manifest = JSON.parse(readFileSync(join(projectDir, 'msm.project.json'), 'utf8')) as {
    namespaces: string[];
  };
  const ns = manifest.namespaces[0] ?? '';
  expect(ns).not.toBe('');

  // 1. The Story tab: Make a new story. ----------------------------------------------------------
  await window.getByTestId('toolbar-home').click();
  const lead = home.getByTestId('gallery-card-lead-game-hub');
  await expect(lead).toBeVisible({ timeout: 30_000 });
  await lead.getByTestId('gallery-make-lead-game-hub').click();
  const hub = window.getByTestId('game-hub');
  await expect(hub).toBeVisible({ timeout: 30_000 });
  await hub.getByTestId('game-hub-tab-story').click();
  const tab = hub.getByTestId('game-hub-tab-story-view');
  await expect(tab).toBeVisible();
  const stories = tab.getByTestId('game-hub-group-stories');
  await expect(stories.getByTestId('game-hub-group-stories-empty')).toHaveText('No stories yet.');
  await expect(tab.getByTestId('game-hub-studio-empty')).toHaveText(
    'Pick a story, goal or dialog on the left to change it here.',
  );
  await stories.getByTestId('game-hub-make-stories').click();
  const add = window.getByTestId('new-element-dialog');
  await expect(add).toBeVisible();
  await expect(add.getByTestId('new-element-namespace')).toHaveValue(ns);
  await add.getByTestId('new-element-name').fill(STORY_NAME);
  await add.getByTestId('new-element-dialog-submit').click();
  await expect(add).toBeHidden();
  await saveMod(window);
  const storyFile = join(projectDir, 'content', ns, 'story', `${STORY_NAME}.json`);
  await expect.poll(() => existsSync(storyFile), { timeout: 30_000 }).toBe(true);

  await expect(hub.getByTestId('game-hub-tab-story')).toHaveAttribute('aria-selected', 'true');
  await expect(stories.getByTestId('game-hub-item')).toHaveCount(1);
  const studio = tab.getByTestId('game-hub-studio');
  const steps = studio.getByTestId('story-steps');
  await expect(steps).toBeVisible({ timeout: 30_000 });
  await expect(studio.getByTestId('story-step-0')).toBeVisible();
  await expect(studio.getByTestId('story-step-1')).toHaveCount(0);

  // 2. A person and two more steps. --------------------------------------------------------------
  await studio.getByTestId('story-person-add').click();
  const person = studio.getByTestId('story-person-0');
  await expect(person).toBeVisible();
  await person.getByLabel('Name').fill('Ada');

  await studio.getByTestId('story-step-add').click();
  const talk = studio.getByTestId('story-step-1');
  await expect(talk).toBeVisible();
  await talk.getByTestId('story-step-1-title').fill('Talk to Ada');
  await talk.getByTestId('story-step-1-when').selectOption('talks_to');
  await expect(talk.getByTestId('story-step-1-person')).toBeVisible();
  await talk.getByTestId('story-step-1-does-add').click();
  const say = talk.getByTestId('story-step-1-does-0');
  await expect(say).toBeVisible();
  await say.getByRole('textbox').first().fill(ADA_LINE);

  await studio.getByTestId('story-step-add').click();
  const bring = studio.getByTestId('story-step-2');
  await expect(bring).toBeVisible();
  await bring.getByTestId('story-step-2-title').fill('Bring an emerald');
  await bring.getByTestId('story-step-2-when').selectOption('has_item');

  // Each step's sentence in plain words, and the chart's three steps with their arrows.
  await expect(studio.getByTestId('story-step-0-sentence')).toHaveText(
    'Given by a function, a Rules step or a button',
  );
  await expect(talk.getByTestId('story-step-1-sentence')).toHaveText('Talk to Ada');
  await expect(bring.getByTestId('story-step-2-sentence')).toHaveText('Have an emerald');
  const chart = studio.getByTestId('story-chart-view');
  await expect(chart.getByTestId('story-chart-step')).toHaveCount(3);
  await expect(chart.getByTestId('story-chart-arrow')).toHaveCount(2);
  await expect(chart.getByTestId('story-chart-step').nth(1)).toContainText('Talk to Ada');
  await expect(chart.getByTestId('story-chart-step').nth(2)).toContainText('Bring an emerald');

  // Saved with its three steps, each after the one before.
  await saveMod(window);
  await expect
    .poll(
      () => {
        const saved = JSON.parse(readFileSync(storyFile, 'utf8')) as {
          data: { steps: { id: string; title: string; after?: string; when: { type: string } }[] };
        };
        return saved.data.steps.map((step) => `${step.title}|${step.when.type}`);
      },
      { timeout: 30_000 },
    )
    .toEqual(['The story begins|given', 'Talk to Ada|talks_to', 'Bring an emerald|has_item']);
  const saved = JSON.parse(readFileSync(storyFile, 'utf8')) as {
    data: { steps: { id: string; after?: string }[] };
  };
  const [first, second, third] = saved.data.steps;
  expect(second?.after).toBe(first?.id);
  expect(third?.after).toBe(second?.id);

  // 3. The chart lights the step being played. --------------------------------------------------
  const status = studio.getByTestId('story-play-status');
  await expect(status).toHaveText('Playing “The story begins”: done.', { timeout: 30_000 });
  await expect.poll(() => marks(chart)).toEqual(['lit', 'waiting', 'waiting']);
  await studio.getByTestId('story-play-next').click();
  await expect(status).toHaveText('Playing “Talk to Ada”: done.');
  await expect.poll(() => marks(chart)).toEqual(['done', 'lit', 'waiting']);
  await expect(chart.getByTestId('story-chart-step').nth(1)).toHaveAttribute(
    'aria-current',
    'step',
  );
  await studio.getByTestId('story-play-next').click();
  await expect(status).toHaveText('Playing “Bring an emerald”: done.');
  await expect.poll(() => marks(chart)).toEqual(['done', 'done', 'lit']);
  await expect(studio.getByTestId('story-play-next')).toBeDisabled();
  await studio.getByTestId('story-play-back').click();
  await expect.poll(() => marks(chart)).toEqual(['done', 'lit', 'waiting']);
  await chart.getByTestId('story-chart-step').nth(0).click();
  await expect.poll(() => marks(chart)).toEqual(['lit', 'waiting', 'waiting']);
  await expect(studio.getByTestId('story-play-back')).toBeDisabled();
  await hub.screenshot({ path: join(outputDir, 'game-story-path-chart.png') });

  // 4. Play from here. ---------------------------------------------------------------------------
  await bring.getByTestId('story-step-2-play').click();
  const view = window.getByTestId('tryit-view');
  await expect(view).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('game-hub')).toHaveCount(0);
  const state = window.getByTestId('tryit-state');
  await expect(state).toHaveAttribute('data-blocks', /\d+/, { timeout: 30_000 });
  const card = window.getByTestId('tryit-card');
  if (await card.isVisible()) await window.getByTestId('tryit-card-close').click();
  const log = window.getByTestId('tryit-log');
  await expect(log).toContainText(ADA_LINE, { timeout: 30_000 });
  await view.screenshot({ path: join(outputDir, 'game-story-path-play-from-here.png') });

  await window.keyboard.press('F6');
  await expect(view).toBeHidden();
  await expect(window.getByTestId('game-hub')).toBeVisible({ timeout: 30_000 });
  await expect(window.getByTestId('story-steps')).toBeVisible({ timeout: 30_000 });
  expect(readdirSync(join(projectDir, 'content', ns, 'story'))).toEqual([`${STORY_NAME}.json`]);
});
