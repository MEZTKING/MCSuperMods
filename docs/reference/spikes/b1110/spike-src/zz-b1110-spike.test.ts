/**
 * B1110 throwaway: the vanilla data pack of a small rules project (namespace `b1110`) whose four
 * player triggers each call a probe function of the measurement's hand-written probe pack, as a
 * zip per target for the three servers of `docs/reference/spikes/b1110/`. Run with
 * `B1110_OUT=<folder>`; kept under `spike-src/` and not in the test suite.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ElementKindRegistry, expandProject, registerPlugin } from '@msm/core';
import type { Json, Plugin, Project, ResourceLocation } from '@msm/plugin-api';
import dataPackPlugin from '@msm/plugin-datapack';
import rulesPlugin from '@msm/plugin-rules';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { createZipSink, dataPackExporter, runExport } from '../src/index';
import { element, indexesFor } from './helpers';

const OUT = process.env.B1110_OUT;
const PLUGINS: readonly Plugin[] = [dataPackPlugin, rulesPlugin];
const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);

const probe = (what: string): Json => ({
  command: [`function b1110p:log {what:"${what}"}`],
  step: 'run_command',
});
const on = (key: string, trigger: string, steps: Json[], options?: Json): Json => ({
  do: steps,
  key,
  when: { ...(options === undefined ? {} : { options }), trigger },
});

const project: Project = {
  formatVersion: 1,
  name: 'B1110 spike',
  namespaces: [
    {
      name: 'b1110',
      elements: [
        element('msm:rules', 'b1110:rules' as ResourceLocation, {
          counters: [],
          format: 1,
          rules: [
            on('hello', 'player_joined', [probe('rule_joined')]),
            on('ouch', 'player_died', [probe('rule_died')]),
            on('back', 'player_respawned', [probe('rule_respawned')]),
            on('pulse', 'player_every', [probe('rule_every_3s')], { interval_seconds: 3 }),
          ],
        }),
        element('msm:rules', 'b1110:more/second' as ResourceLocation, {
          counters: [],
          format: 1,
          rules: [
            on('hello', 'player_joined', [probe('rule_joined_book_two')]),
            on('pulse', 'player_every', [probe('rule_every_5s')], { interval_seconds: 5 }),
          ],
        }),
      ],
      assets: [],
    },
  ],
  targets: [],
  plugins: ['msm.datapack', 'msm.rules'],
  settings: {},
};

describe.skipIf(OUT === undefined).each(builtInTargets.map((b) => [b.target.id, b] as const))(
  'B1110 spike pack (%s)',
  (id, bundle) => {
    it('exports the vanilla data pack as a zip', async () => {
      const { schemaIndex, registries } = await indexesFor(bundle);
      const expanded = await expandProject(project, PLUGINS, bundle.target);
      expect(expanded.problems).toEqual([]);
      const sink = createZipSink();
      const report = await runExport({
        project: expanded.project,
        registry,
        target: bundle.target,
        schemaIndex,
        registries,
        exporter: dataPackExporter,
        sink,
        readAsset: async () => new Uint8Array(),
        meta: { msmVersion: '0.0.0', plugins: ['msm.datapack', 'msm.rules'] },
      });
      const out = OUT as string;
      await mkdir(out, { recursive: true });
      await writeFile(join(out, `b1110-${id}.zip`), sink.finish());
      await writeFile(
        join(out, `b1110-${id}-report.json`),
        `${JSON.stringify({ ok: report.ok, problems: report.problems, files: report.files }, null, 2)}\n`,
      );
      expect(report.ok).toBe(true);
    }, 120_000);
  },
);
