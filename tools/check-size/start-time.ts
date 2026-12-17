/**
 * Times the window's start in the built app (B1491, ADR 0163 D3): launches `app/out` with
 * Playwright's Electron driver as the e2e fixtures do (a fresh `MSM_HOME` and user-data folder
 * each start), reads the window's first contentful paint, the end of `DOMContentLoaded` (every
 * statically imported module evaluated) and the sum of the `msm:unpack` performance measures (only
 * a `MSM_PACK=timing` build records them), and prints each start and the medians.
 *
 * Run after `pnpm --filter @msm/app build` (or `MSM_PACK=off` / `MSM_PACK=timing` builds, for
 * measuring only), under a display (`xvfb-run -a` on Linux):
 *
 * ```sh
 * xvfb-run -a node tools/check-size/start-time.ts [--runs 10] [--label packed]
 * ```
 *
 * Only erasable TypeScript syntax and `node:` imports here, as in `index.ts`; Playwright is
 * loaded from the app's dependencies.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What one start measured, in milliseconds from the window's navigation start. */
export interface StartTiming {
  firstContentfulPaint: number;
  domContentLoaded: number;
  /** The sum of the `msm:unpack` measures, 0 in a build that records none. */
  unpack: number;
  /** How many `msm:unpack` measures there were. */
  unpacked: number;
  /** Each `msm:unpack` measure: its milliseconds and the unpacked text's length. */
  modules: { ms: number; text: number }[];
}

/** The median of `values` (the mean of the middle two for an even count). */
export function median(values: readonly number[]): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] as number)
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

interface ElectronDriver {
  launch(options: {
    args: string[];
    cwd: string;
    env: Record<string, string>;
    timeout: number;
  }): Promise<{
    firstWindow(options: { timeout: number }): Promise<{
      waitForFunction(
        fn: () => boolean,
        arg: unknown,
        options: { timeout: number },
      ): Promise<unknown>;
      evaluate<T>(fn: () => T): Promise<T>;
    }>;
    close(): Promise<void>;
  }>;
}

/** The window's `performance` and `document`, as far as these functions read them (no DOM lib here). */
interface WindowGlobals {
  performance: {
    getEntriesByName(name: string): { startTime: number; duration: number; detail?: unknown }[];
    getEntriesByType(type: string): { domContentLoadedEventEnd?: number }[];
  };
  document: { readyState: string };
}

/** Read in the window (serialised by Playwright, so it uses nothing from this module). */
function readTiming(): StartTiming {
  const page = globalThis as unknown as WindowGlobals;
  const paint = page.performance.getEntriesByName('first-contentful-paint')[0];
  const navigation = page.performance.getEntriesByType('navigation')[0];
  const unpack = page.performance.getEntriesByName('msm:unpack');
  return {
    firstContentfulPaint: paint === undefined ? -1 : paint.startTime,
    domContentLoaded: navigation?.domContentLoadedEventEnd ?? -1,
    unpack: unpack.reduce((sum, entry) => sum + entry.duration, 0),
    unpacked: unpack.length,
    modules: unpack.map((entry) => ({
      ms: entry.duration,
      text: (entry.detail as { text?: number } | null | undefined)?.text ?? -1,
    })),
  };
}

/** Whether the window has painted and finished loading. */
function painted(): boolean {
  const page = globalThis as unknown as WindowGlobals;
  return (
    page.performance.getEntriesByName('first-contentful-paint').length > 0 &&
    page.document.readyState === 'complete'
  );
}

/** Starts the built app once and reads its timing. */
async function startOnce(electron: ElectronDriver, appDir: string): Promise<StartTiming> {
  const temp = mkdtempSync(join(tmpdir(), 'msm-start-'));
  const msmHome = join(temp, 'msm-home');
  const userData = join(temp, 'user-data');
  for (const dir of [msmHome, userData]) mkdirSync(dir, { recursive: true });
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'ELECTRON_RENDERER_URL' && key !== 'MSM_SMOKE') {
      env[key] = value;
    }
  }
  env.MSM_HOME = msmHome;
  env.MSM_E2E_PROJECT_DIR = join(temp, 'project');
  env.MSM_E2E_OUT_DIR = join(temp, 'out');
  const app = await electron.launch({
    args: [appDir, '--no-sandbox', `--user-data-dir=${userData}`],
    cwd: appDir,
    env,
    timeout: 60_000,
  });
  try {
    const window = await app.firstWindow({ timeout: 60_000 });
    await window.waitForFunction(painted, undefined, { timeout: 60_000 });
    return await window.evaluate(readTiming);
  } finally {
    await app.close().catch(() => undefined);
    rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const option = (name: string): string | undefined => {
    const at = args.indexOf(name);
    return at === -1 ? undefined : args[at + 1];
  };
  const runs = Number(option('--runs') ?? '10');
  const label = option('--label') ?? 'build';
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const appDir = join(root, 'app');
  const require = createRequire(join(appDir, 'package.json'));
  const { _electron: electron } = require('playwright') as { _electron: ElectronDriver };
  // One start first, not counted, so every counted start meets the same warm file cache.
  await startOnce(electron, appDir);
  const timings: StartTiming[] = [];
  for (let run = 1; run <= runs; run += 1) {
    const timing = await startOnce(electron, appDir);
    timings.push(timing);
    console.log(
      `${label} start ${run}: first paint ${timing.firstContentfulPaint.toFixed(1)} ms, ` +
        `DOMContentLoaded ${timing.domContentLoaded.toFixed(1)} ms, unpacking ` +
        `${timing.unpack.toFixed(2)} ms in ${timing.unpacked}`,
    );
  }
  const pick = (key: Exclude<keyof StartTiming, 'modules'>): number =>
    median(timings.map((timing) => timing[key]));
  const byText = new Map<number, number[]>();
  for (const timing of timings) {
    for (const module of timing.modules) {
      byText.set(module.text, [...(byText.get(module.text) ?? []), module.ms]);
    }
  }
  for (const [text, times] of [...byText].sort((a, b) => b[0] - a[0])) {
    console.log(`${label} unpacking ${text} characters: median ${median(times).toFixed(2)} ms`);
  }
  console.log(
    `${label} medians of ${runs}: first paint ${pick('firstContentfulPaint').toFixed(1)} ms, ` +
      `DOMContentLoaded ${pick('domContentLoaded').toFixed(1)} ms, unpacking ` +
      `${pick('unpack').toFixed(2)} ms in ${pick('unpacked')}`,
  );
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
