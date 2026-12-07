/**
 * B1000 spike (CS21), throwaway: ejects fixtures/sample-script as a 26.3 Java project (the scripts are left out, as
 * the exporter does today) into $B1000_EJECT_OUT, with the real engine-mod Gradle wrapper. Copied into
 * packages/exporters/test/ only while it runs (see the spike README), never committed there.
 */
import { join } from 'node:path';
import { ElementKindRegistry, registerPlugin } from '@msm/core';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import dataPackPlugin from '@msm/plugin-datapack';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import scriptingPlugin from '@msm/plugin-scripting';
import { builtInTargets } from '@msm/targets';
import { expect, it, vi } from 'vitest';
import { engineModWrapper, exportJavaProject, repoRoot, writeTree } from './sample-java';

vi.setConfig({ testTimeout: 120_000 });

it('ejects sample-script for 26.3', async () => {
  const out = process.env.B1000_EJECT_OUT;
  expect(out).toBeTruthy();
  const registry = new ElementKindRegistry();
  for (const plugin of [resourcePackPlugin, dataPackPlugin, blocksItemsPlugin, scriptingPlugin]) registerPlugin(registry, plugin);
  const bundle = builtInTargets.find((b) => b.target.id === 'mc-26.3');
  expect(bundle).toBeTruthy();
  const { files, problems, ok } = await exportJavaProject({
    root: join(repoRoot, 'fixtures', 'sample-script'),
    registry,
    bundle: bundle!,
    meta: { msmVersion: '1.5.22', plugins: ['msm.resourcepack', 'msm.datapack', 'msm.blocks-items', 'msm.scripting'] },
    wrapper: await engineModWrapper(),
  });
  console.log(JSON.stringify({ ok, problems: problems.map((p) => `${p.severity} ${p.code} ${p.file ?? ''}`) }, null, 1));
  await writeTree(files, out as string);
});
