/**
 * Dispense behaviours end to end (ADR 0149 D4; B1212): a project with its own behaviour and an
 * item that names it. On a target with the folder (`folders.dataSince`) the data pack holds the
 * behaviour and the item's file carries the component; on one without, no behaviour file is
 * written and the plugins' validators refuse both in words.
 */
import { readFile } from 'node:fs/promises';
import {
  createElement,
  createEmptyProject,
  ElementKindRegistry,
  type Project,
  registerPlugin,
  utf8,
} from '@msm/core';
import type { Element, Json, Problem, ResourceLocation } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import dataPackPlugin from '@msm/plugin-datapack';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import { createRegistryIndex } from '@msm/schemas';
import { builtInTargets, readVendoredJson } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createFabricContentJarExporter, createZipSink, runExport } from '../src/index';
import { indexesFor } from './helpers';

const NOW = '2026-12-10T00:00:00.000Z';
const meta = { msmVersion: '1.5.31', plugins: ['msm.datapack', 'msm.blocks-items'] };

const registry = new ElementKindRegistry();
for (const plugin of [resourcePackPlugin, dataPackPlugin, blocksItemsPlugin]) {
  registerPlugin(registry, plugin);
}

const element = (id: string, kind: string, data: Json): Element =>
  createElement({ id: id as ResourceLocation, kind, data, now: () => NOW });

const BEHAVIOUR = element('demo:sprinkler', 'minecraft:dispense_behavior', [
  { type: 'minecraft:empty_bucket' },
  { type: 'minecraft:drop_item' },
]);
const ITEM = element('demo:watering_can', 'msm:item', {
  format: 1,
  display_name: 'Watering can',
  model: 'minecraft:item/bucket',
  components: { 'msm:components': { 'minecraft:dispense_behavior': 'demo:sprinkler' } },
});

const project = (): Project => ({
  ...createEmptyProject('Sprinkler'),
  namespaces: [{ name: 'demo', elements: [BEHAVIOUR, ITEM], assets: [] }],
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'a dispense behaviour and an item using it on %s',
  (_id, bundle) => {
    const folder = bundle.target.folders.dataSince?.dispense_behavior;

    it(folder !== undefined ? 'lowers both' : 'writes no behaviour file', async () => {
      const { schemaIndex } = await indexesFor(bundle);
      const sink = createZipSink();
      const report = await runExport({
        project: project(),
        registry,
        target: bundle.target,
        schemaIndex,
        exporter: createFabricContentJarExporter({
          loadRuntimeJar: async () => utf8.encode('PK fake msm_runtime jar bytes'),
        }),
        sink,
        readAsset: async () => {
          throw new Error('no assets');
        },
        meta,
      });
      const files = new Map(Object.entries(unzipSync(sink.finish())));
      const paths = [...files.keys()];
      const behaviourFiles = paths.filter((path) => path.includes('dispense_behavior'));
      if (folder === undefined) {
        expect(behaviourFiles).toEqual([]);
        return;
      }
      expect(report.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
      const path = `data/demo/${folder}/sprinkler.json`;
      expect(JSON.parse(utf8.decode(files.get(path) as Uint8Array))).toEqual([
        { type: 'minecraft:empty_bucket' },
        { type: 'minecraft:drop_item' },
      ]);
      const itemFile = files.get('msm/demo/item/watering_can.json');
      expect(itemFile, paths.join(' ')).toBeDefined();
      expect(utf8.decode(itemFile as Uint8Array)).toContain(
        '"minecraft:dispense_behavior": "demo:sprinkler"',
      );
    });

    it(folder !== undefined ? 'has nothing to refuse' : 'refuses both in words', async () => {
      const vanilla = (await readVendoredJson(bundle, 'mcmetaRegistries', async (url: URL) =>
        readFile(url),
      )) as Record<string, string[]>;
      const registries = createRegistryIndex({
        vanilla,
        project: { item: ['demo:watering_can'], dispense_behavior: ['demo:sprinkler'] },
      });
      const elements = [BEHAVIOUR, ITEM];
      const problems: Problem[] = (
        await Promise.all(
          [dataPackPlugin, blocksItemsPlugin].flatMap((plugin) =>
            (plugin.contributes.validators ?? []).map((validator) =>
              validator.validate({ elements, target: bundle.target, registry: registries }),
            ),
          ),
        )
      )
        .flat()
        .filter(
          (problem) =>
            problem.severity === 'error' && /dispense|not-in-this-version/.test(problem.code),
        );
      if (folder !== undefined) {
        expect(problems).toEqual([]);
        return;
      }
      expect(problems.map((problem) => [problem.elementId, problem.code])).toEqual(
        expect.arrayContaining([
          ['demo:sprinkler', 'datapack.not-in-this-version'],
          ['demo:watering_can', 'blocks-items.dispense-not-in-version'],
        ]),
      );
      for (const problem of problems) {
        expect(problem.message).toContain(`Minecraft ${bundle.target.mcVersion}`);
        expect(problem.message).not.toMatch(/data\/|\.json|msm:components/);
      }
    });
  },
);
