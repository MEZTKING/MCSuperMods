/**
 * An older Minecraft version (ADR 0158 D3, D9, A2; brief B1379), end to end.
 *
 * 1. New project from a starter: the version picker lists the older version last, as
 *    "Minecraft <version> (older version)", and is not on it by default. Choosing it loads its
 *    facts first, then says in one line each what it leaves out ("not on this older version").
 * 2. The mod is made on the older version: the status bar names it the same way.
 * 3. Its data pack is exported, with the older version's data pack format in `pack.mcmeta`.
 * 4. The export menu's Fabric routes say they are not on the older version, naming the newest
 *    version that has them.
 * 5. Closed and opened again, the mod opens on the older version, loaded before it opens.
 *
 * Versions and formats come from `@msm/targets`, never from literals here.
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { builtInTargets, defaultTargetId } from '@msm/targets';
import { strFromU8, unzipSync } from 'fflate';
import { expect, test } from 'playwright/test';
import {
  type LaunchedApp,
  launchApp,
  openExport,
  openToolbarMenu,
  outputDir,
  saveMod,
  toolbarMenu,
} from './fixtures';

let base: string | undefined;
const launches: LaunchedApp[] = [];

test.afterEach(async () => {
  for (const launched of launches.splice(0)) await launched.close();
  if (base !== undefined) rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  base = undefined;
});

/** The older built-in version and the newest current one with Fabric mods. */
function versions() {
  const older = builtInTargets.find((entry) => entry.target.support === 'older')?.target;
  if (older === undefined) throw new Error('No older built-in version.');
  const withFabric = builtInTargets.find(
    (entry) => entry.target.support !== 'older' && entry.target.fabric !== undefined,
  )?.target;
  if (withFabric === undefined) throw new Error('No current version with Fabric mods.');
  return { older, withFabric };
}

/** What the picker says the older version leaves out, from its facts (ADR 0158 D9). */
function olderLines(older: ReturnType<typeof versions>['older']): string[] {
  return [
    older.fabric === undefined && 'Fabric mods',
    older.paper === undefined && 'Paper server plugins',
    older.loadJavaProject === undefined && 'Export as a Java project',
    older.geckolib === undefined && 'GeckoLib models',
    older.placeTemplate === undefined && 'Export for Bedrock',
    (older.redstone === undefined || older.loadPreviewFacts === undefined) &&
      "Try it's measured blocks and redstone",
    older.placeTemplate === undefined && 'Put a building in my world',
    older.worldgen.designer === undefined && 'The World designer',
  ]
    .filter((thing): thing is string => thing !== false)
    .map((thing) => `${thing}: not on this older version`);
}

test('an older version: the picker, a data pack made and exported, the Fabric line, reopened', async () => {
  test.setTimeout(180_000);
  const { older, withFabric } = versions();
  const label = `Minecraft ${older.mcVersion} (older version)`;
  base = mkdtempSync(join(tmpdir(), 'msm-older-'));
  const folders = {
    projectDir: join(base, 'ruby_functions'),
    outDir: join(base, 'out'),
    msmHome: join(base, 'msm-home'),
  };
  const first = await launchApp({ reuse: folders });
  launches.push(first);
  const { window } = first;
  await window.waitForLoadState('domcontentloaded');

  // 1. The picker: listed last by its identity, loaded when chosen, then its lines. ----------
  await toolbarMenu(window, 'toolbar-new-from-starter');
  const dialog = window.getByTestId('new-project-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('starter-picker').getByTestId('starter-function_starter').check();
  const select = dialog.getByTestId('new-project-target');
  await expect(select).toHaveValue(defaultTargetId);
  await expect(select.locator('option').last()).toHaveText(label);
  await select.selectOption(older.id);
  const lines = olderLines(older);
  expect(lines.length).toBeGreaterThan(0);
  await expect(dialog.getByTestId('new-project-target-not-yet').locator('li')).toHaveText(lines);
  await expect(dialog.getByTestId('new-project-target-note')).toHaveCount(0);
  await dialog.screenshot({ path: join(outputDir, 'older-version-path-picker.png') });
  await dialog.getByTestId('new-project-dialog-submit').click();
  await expect(dialog).toBeHidden();

  // 2. The mod on the older version; the status bar names it the same way. -----------------
  const status = window.getByTestId('project-target');
  await expect(status).toHaveText(`For ${label}`, { timeout: 30_000 });
  await saveMod(window);
  const project = JSON.parse(
    readFileSync(join(folders.projectDir, 'msm.project.json'), 'utf8'),
  ) as {
    targets: string[];
  };
  expect(project.targets).toEqual([older.id]);

  // 3. The data pack, with the older version's format. -------------------------------------
  await openExport(window, 'export-data-zip');
  const zips = (): string[] => readdirSync(folders.outDir).filter((name) => name.endsWith('.zip'));
  await expect.poll(zips, { timeout: 30_000 }).toHaveLength(1);
  const zip = join(folders.outDir, zips()[0] ?? '');
  await expect
    .poll(() => {
      try {
        return Object.keys(unzipSync(new Uint8Array(readFileSync(zip)))).length;
      } catch {
        return 0;
      }
    })
    .toBeGreaterThan(1);
  const entries = unzipSync(new Uint8Array(readFileSync(zip)));
  const mcmeta = JSON.parse(strFromU8(entries['pack.mcmeta'] ?? new Uint8Array())) as {
    pack: { min_format: unknown };
  };
  const data = older.packFormats.data;
  expect(mcmeta.pack.min_format).toEqual(data.minor === 0 ? data.major : [data.major, data.minor]);
  expect(Object.keys(entries).some((path) => path.includes('/function/'))).toBe(true);

  // 4. The Fabric routes say they are not on the older version. ----------------------------
  await openToolbarMenu(window, 'toolbar-export-menu');
  const fabricLine = `${label} cannot have Fabric mods in MCSuperMods yet: move your mod to Minecraft ${withFabric.mcVersion} with File, Move to another Minecraft version… to make one.`;
  await expect(window.getByTestId('export-fabric-jar-reason')).toHaveText(fabricLine);
  await expect(window.getByTestId('export-java-project-reason')).toHaveText(fabricLine);
  await window.screenshot({ path: join(outputDir, 'older-version-path-export.png') });
  await window.keyboard.press('Escape');
  await window.keyboard.press('Escape');
  await first.close();
  launches.splice(launches.indexOf(first), 1);

  // 5. Opened again: the older version loads before the mod opens. -------------------------
  const second = await launchApp({ reuse: folders });
  launches.push(second);
  await second.window.waitForLoadState('domcontentloaded');
  await toolbarMenu(second.window, 'toolbar-open-project');
  await expect(second.window.getByTestId('project-target')).toHaveText(`For ${label}`, {
    timeout: 30_000,
  });
  await expect(second.window.getByTestId('things-to-fix')).not.toContainText(
    'is not supported by this version of MSM',
  );
});
