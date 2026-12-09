/**
 * B1113 spike (throwaway) for CQ15: the app at ADR 0145 D9's limits. Copied to
 * `app/e2e/spike-b1113-cq15.spec.ts` for one run only, never committed there.
 *
 * Opens each project `gen.ts` wrote (`B1113_DATA`): the 221-piece building, the same blocks as
 * one template (the stand-in for the assembled view of D2) and one dense 48-cube, and records:
 * the time from Open to every row in the element list, the renderer's memory, the time from
 * selecting the largest template to its 3D preview, the frame times while the view is dragged,
 * long tasks, and the time a save takes (every element file rewritten, read from the files'
 * modification times).
 */

import { cpSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from 'playwright/test';
import { type LaunchedApp, launchApp, toolbarMenu } from './fixtures';

const DATA = process.env.B1113_DATA as string;
const OUT = process.env.B1113_OUT as string;
const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
const results: Record<string, unknown> = {};

async function rendererMemory(launched: LaunchedApp, window: Page) {
  const metrics = await launched.app.evaluate(({ app }) =>
    app.getAppMetrics().map((m) => ({ type: m.type, workingSetMb: Math.round(m.memory.workingSetSize / 1024) })),
  );
  const heap = await window.evaluate(() => {
    const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return memory === undefined ? null : Math.round(memory.usedJSHeapSize / 1048576);
  });
  return { processes: metrics, rendererJsHeapMb: heap };
}

async function watchLongTasks(window: Page): Promise<void> {
  await window.evaluate(() => {
    const g = globalThis as unknown as { __long: number[] };
    g.__long = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) g.__long.push(Math.round(entry.duration));
    }).observe({ type: 'longtask', buffered: false });
  });
}

async function takeLongTasks(window: Page): Promise<{ count: number; totalMs: number; maxMs: number }> {
  return window.evaluate(() => {
    const g = globalThis as unknown as { __long: number[] };
    const list = g.__long.splice(0);
    return {
      count: list.length,
      totalMs: list.reduce((a, b) => a + b, 0),
      maxMs: list.reduce((a, b) => Math.max(a, b), 0),
    };
  });
}

function files(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...files(path));
    else if (entry.name.endsWith('.json')) out.push(path);
  }
  return out;
}

async function measure(project: string, element: string): Promise<Record<string, unknown>> {
  const base = join(DATA, `${project}-run`);
  const folders = { projectDir: join(base, 'b1113'), outDir: join(base, 'out'), msmHome: join(base, 'home') };
  cpSync(join(DATA, project), folders.projectDir, { recursive: true });
  const launched = await launchApp({ reuse: folders, args: WEBGL_ARGS });
  const { window } = launched;
  const out: Record<string, unknown> = {};
  try {
    await window.waitForLoadState('domcontentloaded');
    out.memoryBeforeOpen = await rendererMemory(launched, window);
    await watchLongTasks(window);
    const rows = window.locator('[data-testid^="element-row-b1113:"]');
    const t0 = Date.now();
    await toolbarMenu(window, 'toolbar-open-project');
    await expect(rows.first()).toBeVisible({ timeout: 120_000 });
    out.openToFirstRowMs = Date.now() - t0;
    const expected = files(join(folders.projectDir, 'content')).length;
    await expect
      .poll(async () => rows.count(), { timeout: 120_000, intervals: [50] })
      .toBeGreaterThanOrEqual(Math.min(expected, 1));
    out.rowsInDom = await rows.count();
    out.elementFiles = expected;
    out.openToRowsMs = Date.now() - t0;
    // Let validators and the first-paint work settle, then read the busy time.
    await window.waitForTimeout(5_000);
    out.longTasksAfterOpen = await takeLongTasks(window);
    out.memoryAfterOpen = await rendererMemory(launched, window);

    // The largest template: its preview.
    const row = window.getByTestId(`element-row-${element}`);
    await row.scrollIntoViewIfNeeded();
    const t1 = Date.now();
    await row.click();
    const canvas = window.getByTestId('editor-preview').locator('canvas').first();
    await expect(canvas).toBeVisible({ timeout: 180_000 });
    out.selectToCanvasMs = Date.now() - t1;
    await window.waitForTimeout(2_000);
    out.longTasksAfterSelect = await takeLongTasks(window);
    out.memoryAfterPreview = await rendererMemory(launched, window);

    // Frame times while the view is dragged for two seconds.
    const box = await canvas.boundingBox();
    if (box !== null) {
      await window.evaluate(() => {
        const g = globalThis as unknown as { __frames: number[]; __stop: boolean };
        g.__frames = [];
        g.__stop = false;
        let last = performance.now();
        const loop = (now: number) => {
          g.__frames.push(now - last);
          last = now;
          if (!g.__stop) requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await window.mouse.move(cx, cy);
      await window.mouse.down();
      const start = Date.now();
      let step = 0;
      while (Date.now() - start < 2_000) {
        step += 1;
        await window.mouse.move(cx + Math.sin(step / 5) * 80, cy + Math.cos(step / 7) * 40);
      }
      await window.mouse.up();
      const frames = await window.evaluate(() => {
        const g = globalThis as unknown as { __frames: number[]; __stop: boolean };
        g.__stop = true;
        return g.__frames.slice(1);
      });
      const sorted = [...frames].sort((a, b) => a - b);
      const pick = (q: number) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0);
      out.dragFrames = { count: frames.length, p50Ms: pick(0.5), p95Ms: pick(0.95), maxMs: pick(1) };
      out.longTasksWhileDragging = await takeLongTasks(window);
    }

    // Save: every element file is written again; wait until each one's time is newer.
    const all = [join(folders.projectDir, 'msm.project.json'), ...files(join(folders.projectDir, 'content'))];
    const before = Date.now();
    await window.waitForTimeout(50);
    await window.getByTestId('toolbar-save').click();
    let last = 0;
    await expect
      .poll(
        () => {
          last = 0;
          let fresh = 0;
          for (const path of all) {
            const time = statSync(path).mtimeMs;
            if (time > before) fresh += 1;
            last = Math.max(last, time);
          }
          return fresh;
        },
        { timeout: 120_000, intervals: [100] },
      )
      .toBe(all.length);
    out.saveMs = Math.round(last - before);
    out.longTasksDuringSave = await takeLongTasks(window);
    out.memoryAfterSave = await rendererMemory(launched, window);
  } finally {
    await launched.close();
  }
  return out;
}

test.afterAll(() => {
  writeFileSync(OUT, `${JSON.stringify(results, null, 2)}\n`);
});

test('CQ15: baseline, one block', async () => {
  test.setTimeout(600_000);
  results.baseline = await measure('project-tiny', 'b1113:tiny');
});

test('CQ15: 221 pieces', async () => {
  test.setTimeout(600_000);
  results.pieces221 = await measure('project-500k', process.env.B1113_LARGEST as string);
});

test('CQ15: one template of 500,000 blocks (the assembled view stand-in)', async () => {
  test.setTimeout(600_000);
  results.whole = await measure('project-whole', 'b1113:castle_whole');
});

test('CQ15: one dense 48-cube', async () => {
  test.setTimeout(600_000);
  results.dense48 = await measure('project-dense', 'b1113:dense_48');
});
