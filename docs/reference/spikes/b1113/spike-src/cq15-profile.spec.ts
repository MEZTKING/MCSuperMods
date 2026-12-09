/**
 * B1113 spike (throwaway): where the renderer's time goes when the 221-piece project opens and
 * when the dense 48-cube's preview is built (CQ15). A CPU profile over the Chrome DevTools
 * Protocol, summed by function self time. Copied to `app/e2e/` for one run only.
 */

import { cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from 'playwright/test';
import { launchApp, toolbarMenu } from './fixtures';

const DATA = process.env.B1113_DATA as string;
const OUT = process.env.B1113_OUT as string;
const results: Record<string, unknown> = {};

interface ProfileNode {
  id: number;
  callFrame: { functionName: string; url: string; lineNumber: number };
  children?: number[];
}

function summarise(profile: { nodes: ProfileNode[]; samples: number[]; timeDeltas: number[] }) {
  const byId = new Map(profile.nodes.map((node) => [node.id, node]));
  const self = new Map<string, number>();
  for (let i = 0; i < profile.samples.length; i += 1) {
    const node = byId.get(profile.samples[i] as number);
    if (node === undefined) continue;
    const url = node.callFrame.url.replace(/^.*\/assets\//, '');
    const key = `${node.callFrame.functionName || '(anonymous)'} ${url}:${node.callFrame.lineNumber}`;
    self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
  }
  const total = [...self.values()].reduce((a, b) => a + b, 0);
  return {
    totalMs: Math.round(total),
    top: [...self.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([name, ms]) => ({ name, ms: Math.round(ms) })),
  };
}

async function profiled(window: Page, work: () => Promise<void>) {
  const cdp = await window.context().newCDPSession(window);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await cdp.send('Profiler.start');
  await work();
  const { profile } = await cdp.send('Profiler.stop');
  return summarise(profile as never);
}

test.afterAll(() => {
  writeFileSync(OUT, `${JSON.stringify(results, null, 2)}\n`);
});

for (const [name, project, element] of [
  ['pieces221', 'project-500k', 'b1113:castle/piece_3_0_4'],
  ['dense48', 'project-dense', 'b1113:dense_48'],
] as const) {
  test(`profile ${name}`, async () => {
    test.setTimeout(600_000);
    const base = join(DATA, `${project}-profile`);
    const folders = { projectDir: join(base, 'b1113'), outDir: join(base, 'out'), msmHome: join(base, 'home') };
    cpSync(join(DATA, project), folders.projectDir, { recursive: true });
    const launched = await launchApp({
      reuse: folders,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    try {
      const { window } = launched;
      await window.waitForLoadState('domcontentloaded');
      results[`${name}.open`] = await profiled(window, async () => {
        await toolbarMenu(window, 'toolbar-open-project');
        await expect(window.getByTestId(`element-row-${element}`)).toBeVisible({ timeout: 120_000 });
        await window.waitForTimeout(5_000);
      });
      results[`${name}.select`] = await profiled(window, async () => {
        const row = window.getByTestId(`element-row-${element}`);
        await row.scrollIntoViewIfNeeded();
        await row.click();
        await expect(window.getByTestId('editor-preview').locator('canvas').first()).toBeVisible({
          timeout: 180_000,
        });
        await window.waitForTimeout(1_000);
      });
    } finally {
      await launched.close();
    }
  });
}
