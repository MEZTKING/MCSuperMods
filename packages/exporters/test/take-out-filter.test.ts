/**
 * **Take it out of the game** in the exports (ADR 0150 D3, D9; B1228 over the spike B1223's S6
 * and S14): the pack settings' `filter` reaches the data pack's `pack.mcmeta` as written, on every
 * target, with each recipe taken out beside the advancement that names it (a recipe filtered alone
 * fails the whole pack, S6). The exporter writes the project's `pack.mcmeta` in place of the one it
 * makes up, so nothing else is needed: a Map and a Paper plugin's data half take the same file.
 */
import { createElement, utf8 } from '@msm/core';
import type { Problem } from '@msm/plugin-api';
import { packMcmetaKind } from '@msm/plugin-resourcepack';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { createMemorySink, dataPackExporter, resourcePackExporter } from '../src/index';

const FILTER = {
  block: [
    { namespace: 'minecraft', path: 'recipe/stone_bricks(\\.json)?' },
    { namespace: 'minecraft', path: 'advancement/recipes/building_blocks/stone_bricks(\\.json)?' },
    { namespace: 'minecraft', path: 'loot_table/blocks/dirt(\\.json)?' },
  ],
};

const settings = createElement({
  id: 'demo:pack',
  kind: packMcmetaKind.id,
  data: { pack: { description: 'Demo' }, filter: FILTER },
  now: () => '2026-12-10T00:00:00.000Z',
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'a filter in the exports (%s)',
  (_id, target) => {
    it('writes the pack settings’ filter into the data pack’s pack.mcmeta', async () => {
      const files = packMcmetaKind.lower(settings, target);
      const sink = createMemorySink();
      const problems: Problem[] = [];
      await dataPackExporter.run({
        projectName: 'Demo',
        target,
        files: await files,
        sink,
        problems: { report: (problem) => problems.push(problem) },
        meta: { msmVersion: '1.5.31', plugins: [] },
        options: {},
      });
      expect(problems).toEqual([]);
      const pack = JSON.parse(utf8.decode(sink.files().get('pack.mcmeta') as Uint8Array));
      expect(pack.filter).toEqual(FILTER);
      expect(pack.pack.pack_format).toBe(target.packFormats.data.major);
    });

    it('leaves the resource pack’s own files alone (no data path matches an asset)', async () => {
      const sink = createMemorySink();
      await resourcePackExporter.run({
        projectName: 'Demo',
        target,
        files: await packMcmetaKind.lower(settings, target),
        sink,
        problems: { report: () => {} },
        meta: { msmVersion: '1.5.31', plugins: [] },
        options: {},
      });
      const pack = JSON.parse(utf8.decode(sink.files().get('pack.mcmeta') as Uint8Array));
      expect(pack.pack.pack_format).toBe(target.packFormats.resource.major);
      for (const rule of pack.filter.block as { path: string }[]) {
        expect(new RegExp(`^(?:${rule.path})$`).test('textures/block/stone.png')).toBe(false);
      }
    });
  },
);
