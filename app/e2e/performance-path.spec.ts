/**
 * Will it slow the game? end to end (ADR 0154; brief B1295 after B1288 to B1294), over a mod this
 * spec writes: MSM's own made-up functions, no brought-in pack. Its tick function checks every mob
 * against every mob (`execute as @e at @s if entity @e[distance=..3]`), narrows nothing on another
 * line while naming one kind elsewhere, and fills more blocks than the game allows; a second tick
 * function calls itself with nothing to stop it. Play runs against the stub launcher
 * (`assets/stub-launcher.mjs`, as `play-path`), which answers the runtime's `measure` request with
 * a made-up `measure.json`.
 *
 * 1. Things to fix: the warnings of the heavy findings and the loop, each on its function.
 * 2. The Function editor's **How heavy it is**: Heavy on the looping function, with its line;
 *    after an edit that adds a check before the call, it follows (no longer Heavy) and the loop's
 *    warning goes.
 * 3. The page from the palette by "lag": the mod's level, What runs every tick, the findings with
 *    their words and suggestions, no "ms" outside Measure in Minecraft.
 * 4. **Run it for ten seconds** on a busy world: the counts, the chart and the lists.
 * 5. **Fix it** (**Add type=minecraft:zombie**) shows its change first, applies it as one step and
 *    the finding goes; Undo brings the line and the finding back.
 * 6. **Measure in Minecraft**: without Play, the commands to type; with Play in the test world, the
 *    request reaches the game and the numbers come back in words.
 */

import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultTargetId, targetById } from '@msm/targets';
import { strToU8, zipSync } from 'fflate';
import { expect, type Locator, type Page, test } from 'playwright/test';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  openDockTab,
  outputDir,
  toolbarMenu,
} from './fixtures';

const NS = 'perf_demo';
const TICK = `${NS}:tick`;
const COUNTDOWN = `${NS}:countdown`;
/** The tick function's lines (line 2 every mob against every mob, line 3 `@e` alone, line 4 a fill over the limit). */
const TICK_LINES = [
  'kill @e[type=minecraft:zombie,tag=perf_demo.gone]',
  'execute as @e at @s if entity @e[distance=..3] run effect give @s minecraft:glowing 1',
  'effect give @e minecraft:speed 1',
  'fill 0 0 0 40 40 40 minecraft:stone',
];
/** Line 3 after **Add type=minecraft:zombie**. */
const NARROWED = 'effect give @e[type=minecraft:zombie] minecraft:speed 1';
/** The looping function, and the same with a check before the call. */
const COUNTDOWN_LINES = ['scoreboard players remove #n perf_demo.n 1', `function ${COUNTDOWN}`];
const COUNTDOWN_CHECKED = [
  'scoreboard players remove #n perf_demo.n 1',
  `execute if score #n perf_demo.n matches 1.. run function ${COUNTDOWN}`,
];

/** The default target's facts, read rather than written here. */
function targetFacts(): { id: string; mcVersion: string; api: string } {
  const target = targetById(defaultTargetId)?.target;
  if (target?.fabric === undefined) throw new Error('The default target has no Fabric facts.');
  return { id: defaultTargetId, mcVersion: target.mcVersion, api: target.fabric.api };
}

/** One element file of the mod. */
function writeElement(projectDir: string, id: string, kind: string, data: object): void {
  const [ns, path] = id.split(':') as [string, string];
  const folder = kind === 'minecraft:function' ? 'function' : 'tags/function';
  const file = join(projectDir, 'content', ns, folder, `${path}.json`);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(
    file,
    `${JSON.stringify({ data, formatVersion: 1, id, kind, meta: { createdAt: '2026-12-11T00:00:00.000Z' } }, null, 2)}\n`,
  );
}

/** The made-up mod: two tick functions, a load function and the two tags. */
function writeMod(projectDir: string): void {
  mkdirSync(projectDir, { recursive: true });
  writeFileSync(
    join(projectDir, 'msm.project.json'),
    `${JSON.stringify(
      {
        formatVersion: 1,
        name: 'Perf demo',
        namespaces: ['minecraft', NS],
        plugins: ['msm.datapack'],
        settings: {},
        targets: [targetFacts().id],
      },
      null,
      2,
    )}\n`,
  );
  writeElement(projectDir, TICK, 'minecraft:function', { lines: TICK_LINES });
  writeElement(projectDir, COUNTDOWN, 'minecraft:function', { lines: COUNTDOWN_LINES });
  writeElement(projectDir, `${NS}:setup`, 'minecraft:function', {
    lines: ['scoreboard objectives add perf_demo.n dummy'],
  });
  writeElement(projectDir, 'minecraft:tick', 'minecraft:tag/function', {
    values: [TICK, COUNTDOWN],
  });
  writeElement(projectDir, 'minecraft:load', 'minecraft:tag/function', {
    values: [`${NS}:setup`],
  });
}

/** What the stub logged, one object per line. */
interface StubEvent {
  event: string;
  pid: number;
  seq?: number;
  seconds?: number;
  compareWithout?: boolean;
  trace?: string | null;
}

function stubLog(prismRoot: string): StubEvent[] {
  const path = join(prismRoot, 'stub-log.jsonl');
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as StubEvent);
}

/**
 * A fake Prism data folder with the stub as its program and the made-up answer to a measure:
 * 4.3 ms a tick with the mod's tick functions, 2.5 ms without them (the version the target's).
 */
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
  writeFileSync(
    join(root, 'measure.json'),
    JSON.stringify({
      formatVersion: 1,
      mcVersion: targetFacts().mcVersion,
      notes: [
        {
          id: 'per-function',
          text: "Minecraft's /perf, which names each function's share of a tick, is not on a single-player world's server, so this measure gives the whole tick's time only.",
        },
      ],
      seconds: 10,
      seq: 0,
      targetMs: 50,
      tickFunctions: [TICK, COUNTDOWN],
      tickRate: 20,
      withFunctions: { meanMs: 4.3, p95Ms: 6.1, slowestMs: 9.4, ticks: 200 },
      withoutFunctions: { meanMs: 2.5, p95Ms: 3.2, slowestMs: 5, ticks: 200 },
    }),
  );
  return root;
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

/** Puts a stand-in Fabric API jar into the app's download cache, so Play never downloads. */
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

/** The Monaco function editor's text, read from its rendered lines in document order. */
async function monacoText(window: Page): Promise<string> {
  return window
    .getByTestId('function-editor')
    .locator('.monaco-editor .view-lines')
    .evaluate((host) => {
      // The e2e build has no DOM types: just the fields read here.
      type Line = { style: { top: string }; textContent: string | null };
      const lines = [...host.querySelectorAll('.view-line')] as unknown as Line[];
      return lines
        .sort((a, b) => Number.parseFloat(a.style.top) - Number.parseFloat(b.style.top))
        .map((line) => (line.textContent ?? '').replace(/ /g, ' '))
        .join('\n');
    });
}

/**
 * Replaces the Monaco function editor's whole source with `lines`, typed key by key (as
 * `datapack-path`); Escape closes any completion list first, so Enter starts a new line.
 */
async function typeSource(window: Page, lines: readonly string[]): Promise<void> {
  const view = window.getByTestId('function-editor').locator('.monaco-editor .view-lines');
  await expect(view).toBeVisible();
  // At the start of the first line: with the Problems tab open the editor is narrow, and its
  // overview ruler covers the middle of the lines.
  await view.click({ position: { x: 4, y: 4 } });
  await window.keyboard.press('ControlOrMeta+A');
  await window.keyboard.press('Delete');
  await expect.poll(() => monacoText(window)).toBe('');
  for (const [index, line] of lines.entries()) {
    if (index > 0) {
      await window.keyboard.press('Escape');
      await window.keyboard.press('Enter');
    }
    await window.keyboard.type(line);
  }
  await window.keyboard.press('Escape');
  await expect.poll(() => monacoText(window)).toBe(lines.join('\n'));
}

/** Opens an element from the sidebar until its row is the selected one. */
async function openElement(window: Page, id: string): Promise<void> {
  const row = window.getByTestId(`element-row-${id}`);
  await expect(async () => {
    await row.click();
    await expect(row).toHaveAttribute('aria-current', 'true', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

/** The Problems panel's rows of performance warnings, by code and element. */
async function perfWarnings(window: Page): Promise<string[]> {
  const rows = window.getByTestId('problems-panel').locator('[data-testid="problem-row"]');
  const out: string[] = [];
  for (let index = 0; index < (await rows.count()); index += 1) {
    const row = rows.nth(index);
    const code = (await row.getAttribute('data-code')) ?? '';
    if (!code.startsWith('perf.')) continue;
    out.push(`${(await row.getAttribute('data-severity')) ?? ''} ${code}`);
  }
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

/** A finding row of the page. */
const findingRow = (page: Locator, id: string, line: number): Locator =>
  page.locator(`[data-testid="perf-finding"][data-id="${id}"][data-line="${line}"]`);

let base: string | undefined;
let prismRoot: string | undefined;
let launched: LaunchedApp | undefined;
const savedEnv: Record<string, string | undefined> = {};

test.afterEach(async () => {
  await launched?.close();
  launched = undefined;
  if (prismRoot !== undefined) {
    // Stop every stub still running (it also stops by itself after five minutes).
    writeFileSync(join(prismRoot, 'stop'), '');
    for (const pid of new Set(stubLog(prismRoot).map((entry) => entry.pid))) {
      try {
        process.kill(pid);
      } catch {
        // Already gone.
      }
    }
  }
  prismRoot = undefined;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

test('performance: warnings, the Function editor’s line, the page, a busy run, Fix it and Undo, Measure in Minecraft', async () => {
  test.setTimeout(240_000);
  base = mkdtempSync(join(tmpdir(), 'msm-perf-'));
  const folders = {
    projectDir: join(base, NS),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  writeMod(folders.projectDir);
  mkdirSync(outputDir, { recursive: true });
  const root = makePrismRoot(base);
  prismRoot = root;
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
  await expect(window.getByTestId(`element-row-${TICK}`)).toBeVisible();

  // 1. Things to fix: warnings, never errors, on each heavy finding and the loop. --------------
  await openDockTab(window, 'problems');
  await expect(window.getByTestId('problems-panel')).toBeVisible();
  // The live views worker starts and reads the lowered functions after the first check pass.
  await expect
    .poll(() => perfWarnings(window), { timeout: 60_000 })
    .toEqual(['warning perf.big-fill', 'warning perf.entities-squared', 'warning perf.recursion']);

  // 2. How heavy it is under the looping function, following an edit. -------------------------
  await openElement(window, COUNTDOWN);
  await expect(window.getByTestId('function-editor')).toBeVisible();
  const line = window.getByTestId('perf-line');
  await expect(line).toHaveAttribute('data-level', 'heavy', { timeout: 30_000 });
  await expect(line).toContainText('How heavy it is: Heavy');
  await expect(line).toContainText('Every tick (20 times a second).');
  await expect(line.getByTestId('perf-line-finding')).toHaveAttribute('data-line', '2');
  await expect(line.getByTestId('perf-line-finding')).toContainText(
    'Runs itself again round a loop of 1 function with nothing to stop it. Add a check that stops it, or use schedule.',
  );
  const seen = Number(await line.getAttribute('data-count'));
  const edited = Date.now();
  await typeSource(window, COUNTDOWN_CHECKED);
  await expect(line).not.toHaveAttribute('data-level', 'heavy', { timeout: 15_000 });
  expect(Number(await line.getAttribute('data-count'))).toBeGreaterThan(seen);
  console.log(`How heavy it is followed the edit in ${Date.now() - edited} ms (typing included).`);
  await expect(line.getByTestId('perf-line-finding')).toHaveCount(0);
  await expect
    .poll(() => perfWarnings(window), { timeout: 30_000 })
    .toEqual(['warning perf.big-fill', 'warning perf.entities-squared']);

  // 3. The page from the palette, by the word players use. ------------------------------------
  const palette = await openPalette(window, 'lag');
  await palette.getByTestId('command-performanceCheck').click();
  await expect(palette).toBeHidden();
  const page = window.getByTestId('perf-page');
  await expect(page).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Will it slow the game?' })).toBeVisible();
  await expect(page.getByTestId('perf-mod-level')).toHaveAttribute('data-level', 'heavy');
  await expect(page).toContainText(
    'MSM’s estimate from running your functions in the preview. Measure in Minecraft for real times.',
  );
  const everyTick = page.getByTestId('perf-every-tick');
  await expect(everyTick.locator(`[data-function="${TICK}"]`)).toContainText('Heavy');
  await expect(everyTick.locator(`[data-function="${COUNTDOWN}"]`)).toContainText('Light');
  const squared = findingRow(page, 'perf.entities-squared', 2);
  await expect(squared).toContainText(TICK_LINES[1] as string);
  await expect(squared).toContainText(
    'is checked for each of @e: every one against every one, which gets slow fast when there are many.',
  );
  await expect(squared).toContainText('Check from one side only, or tag the few that matter.');
  const fill = findingRow(page, 'perf.big-fill', 4);
  await expect(fill).toContainText(
    'Changes 68,921 blocks in one command, over Minecraft’s limit of 32,768: the game refuses it.',
  );
  await expect(fill).toContainText('Split it over several ticks, or make it smaller.');
  await expect(page).toContainText(
    'Command blocks, redstone clocks and Paper servers are not part',
  );
  // Never milliseconds from the preview (D5): only Measure in Minecraft speaks in ms.
  const words = await page.evaluate((section) => {
    type Node = { textContent: string | null; querySelector(s: string): Node | null };
    const clone = (section as unknown as { cloneNode(deep: boolean): Node }).cloneNode(true);
    const measure = clone.querySelector('[data-testid="perf-measure"]') as unknown as {
      remove(): void;
    } | null;
    measure?.remove();
    return clone.textContent ?? '';
  });
  expect(words).not.toMatch(/\d\s*ms\b|millisecond/);

  // 4. Run it for ten seconds on a busy world. --------------------------------------------------
  await page.getByTestId('perf-keep').uncheck();
  await page.getByTestId('perf-scenario-busy').check();
  await page.getByTestId('perf-run-button').click();
  const result = page.getByTestId('perf-run-result');
  await expect(result).toBeVisible({ timeout: 90_000 });
  // The run's level is its own counts' (40 mobs looked at by a few lines: Light by MSM's rule of
  // thumb), beside the reading's Heavy for the line that would grow with the mobs.
  await expect(result).toHaveAttribute('data-level', /^(light|busy|heavy)$/);
  await expect(result).toContainText(
    /After ten seconds: (Light|Busy|Heavy)\. The mod ran [\d,]+ commands in 200 ticks, with 40 mobs around\./,
  );
  await expect(
    result.getByRole('img', { name: /Commands in each tick: at most \d+/ }),
  ).toBeVisible();
  await expect(result.getByRole('list', { name: 'Most commands' })).toContainText('Tick');
  await expect(result.getByRole('list', { name: 'Most mobs and things looked at' })).toContainText(
    'looked at',
  );
  await expect(result).toContainText('Minecraft’s own limit');

  // 5. Fix it: Add type=minecraft:zombie, shown first, one step, and Undo. ---------------------
  const wide = findingRow(page, 'perf.all-entities', 3);
  await expect(wide).toBeVisible();
  await wide.getByTestId('perf-fix').click();
  await expect(wide.getByTestId('perf-fix')).toHaveText('Add type=minecraft:zombie…');
  const changes = wide.getByTestId('perf-fix-changes');
  await expect(changes).toContainText(
    'This line then looks only at minecraft:zombie, the kind the function already names, instead of every entity.',
  );
  await expect(changes).toContainText(NARROWED);
  await wide.getByTestId('perf-fix-apply').click();
  await expect(findingRow(page, 'perf.all-entities', 3)).toHaveCount(0, { timeout: 30_000 });
  await window.getByTestId('toolbar-undo').click();
  await expect(findingRow(page, 'perf.all-entities', 3)).toBeVisible({ timeout: 30_000 });
  await expect(findingRow(page, 'perf.all-entities', 3)).toContainText(TICK_LINES[2] as string);
  // Nothing was saved: the file on disk still has the line as written.
  const tickFile = join(folders.projectDir, 'content', NS, 'function', 'tick.json');
  expect(JSON.parse(readFileSync(tickFile, 'utf8')).data.lines).toEqual(TICK_LINES);

  // 6. Measure in Minecraft: the commands to type, then the game's own numbers through Play. ---
  const measure = page.getByTestId('perf-measure');
  await expect(measure.getByTestId('perf-measure-commands')).toContainText('/tick query');
  await expect(measure.getByTestId('perf-measure-commands')).toContainText(
    '/debug function <your function>',
  );
  await window.getByTestId('play-button').click();
  await window.getByTestId('instance-offer-make').click();
  const chip = window.getByTestId('play-chip');
  await expect(chip).toHaveAttribute('data-state', 'test-world', { timeout: 60_000 });
  // Play may bring the editor forward; the page comes back from the palette.
  if (!(await page.isVisible())) {
    const again = await openPalette(window, 'will it slow the game');
    await again.getByTestId('command-performanceCheck').click();
  }
  await expect(page).toBeVisible();
  await measure.getByTestId('perf-measure-start').click();
  const measured = measure.getByTestId('perf-measure-result');
  await expect(measured).toBeVisible({ timeout: 60_000 });
  await expect(measured).toContainText(
    'Your tick functions take about 1.8 ms of each tick (50 ms is the limit before the game slows).',
  );
  await expect(measured).toContainText(
    'With your mod: 4.3 ms a tick on average, 6.1 ms for the slowest in twenty, 9.4 ms at the slowest.',
  );
  await expect(measured).toContainText('Without your tick functions: 2.5 ms a tick on average.');
  await expect(measured).toContainText('MCSuperMods’ estimate from the preview: Heavy.');
  await expect(measured).toContainText('/perf, which names each function');
  const asked = stubLog(root).filter((entry) => entry.event === 'measure');
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ seconds: 10, compareWithout: true, trace: null });
  await window.screenshot({ path: join(outputDir, 'performance-path.png') });
});
