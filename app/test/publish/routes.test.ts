import type { Project } from '@msm/core';
import type { Element, OutputLayer } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  publishFileName,
  publishRoutes,
  type RouteContent,
  routeContentOf,
} from '../../src/renderer/src/publish/routes';
import { targetsWith, targetsWithout } from '../helpers/target-with';
import { openMod, projectOf, withoutPaper, withPaper } from './publish-fixture';

const BLOCKS: RouteContent = { dataPack: true, resourcePack: true, modOnly: true };
const DATA_ONLY: RouteContent = { dataPack: true, resourcePack: true, modOnly: false };
const LOOKS_ONLY: RouteContent = { dataPack: false, resourcePack: true, modOnly: false };

function byRoute(content: RouteContent, target = withPaper()) {
  return Object.fromEntries(publishRoutes(content, target).map((option) => [option.route, option]));
}

describe('routeContentOf', () => {
  const project = (kinds: string[], assets = 0): Project => ({
    formatVersion: 1,
    name: 'Made up',
    plugins: [],
    settings: {},
    targets: [],
    namespaces: [
      {
        name: 'demo',
        assets: Array.from({ length: assets }, (_, index) => ({
          path: `textures/${index}.png`,
          mediaType: 'image/png',
        })),
        elements: kinds.map((kind, index) => ({
          id: `demo:thing_${index}`,
          kind,
          data: {},
          formatVersion: 1,
          meta: { createdAt: '2026-12-11T00:00:00.000Z' },
        })),
      },
    ],
  });
  const lower = (layers: Record<string, OutputLayer[] | 'throws'>) => (element: Element) => {
    const out = layers[element.kind] ?? [];
    if (out === 'throws') throw new Error('made-up lowering failure');
    return out.map((layer) => ({ layer, path: `${layer}/${element.id}` }));
  };

  it('reads the layers the things lower to, leaving out the pack and mod settings', () => {
    const read = routeContentOf(
      project(['minecraft:pack_mcmeta', 'msm:mod', 'made:recipe']),
      lower({
        'minecraft:pack_mcmeta': ['datapack', 'resourcepack'],
        'msm:mod': ['msm'],
        'made:recipe': ['datapack'],
      }),
    );
    expect(read).toEqual({
      dataPack: true,
      resourcePack: false,
      modOnly: false,
      loaders: ['fabric'],
    });
  });

  it('counts pictures as looks, msm files as mod-only, and a failing thing as every pack', () => {
    expect(routeContentOf(project([], 1), lower({}))).toMatchObject({
      dataPack: false,
      resourcePack: true,
      modOnly: false,
    });
    expect(routeContentOf(project(['made:block']), lower({ 'made:block': ['msm'] }))).toMatchObject(
      {
        dataPack: false,
        resourcePack: false,
        modOnly: true,
      },
    );
    expect(
      routeContentOf(project(['made:broken']), lower({ 'made:broken': 'throws' })),
    ).toMatchObject({
      dataPack: true,
      resourcePack: true,
      modOnly: false,
    });
  });

  it('reads the mod loaders the mod is made for, Fabric’s when it names none', () => {
    const both = { ...project([]), settings: { 'msm.loaders': ['neoforge', 'fabric'] } };
    expect(routeContentOf(both, lower({})).loaders).toEqual(['neoforge', 'fabric']);
    expect(routeContentOf(project([]), lower({})).loaders).toEqual(['fabric']);
  });

  it('does not count a game’s Paper settings as mod-only', () => {
    const paperOnly = (element: Element) => [
      { layer: 'msm' as const, path: `msm/demo/paper/${element.id}.json` },
    ];
    expect(routeContentOf(project(['made:game']), paperOnly).modOnly).toBe(false);
  });

  it('reads a made-up blocks mod through the kinds’ own lowering', async () => {
    const { session } = await openMod({ blocks: true, data: true });
    const target = session.target;
    const read = routeContentOf(projectOf(session), (element) => {
      const kind = session.registry.get(element.kind);
      return kind === undefined ? [] : (kind.lower(element, target) as { layer: OutputLayer }[]);
    });
    expect(read.modOnly).toBe(true);
    expect(read.dataPack).toBe(true);
  });
});

describe('publishRoutes (ADR 0152 D3)', () => {
  it('offers a blocks mod as a Fabric mod, its data pack unticked', () => {
    const routes = byRoute(BLOCKS);
    expect(routes['fabric-mod']).toMatchObject({
      offered: true,
      ticked: true,
      loaders: ['fabric'],
    });
    expect(routes['data-pack']).toMatchObject({ offered: true, ticked: false });
    expect(routes['data-pack']?.note).toContain('leaves them out');
    expect(routes['resource-pack']).toMatchObject({ offered: false, ticked: false });
    expect(routes['resource-pack']?.note).toContain('more than pictures');
  });

  it('offers a pack-only mod as a Fabric mod and a data pack, both ticked', () => {
    const routes = byRoute(DATA_ONLY);
    expect(routes['fabric-mod']?.ticked).toBe(true);
    expect(routes['data-pack']).toMatchObject({
      offered: true,
      ticked: true,
      loaders: ['datapack'],
      note: null,
    });
  });

  it('offers a mod of looks only as a resource pack, ticked, and the Fabric mod unticked', () => {
    const routes = byRoute(LOOKS_ONLY);
    expect(routes['resource-pack']).toMatchObject({
      offered: true,
      ticked: true,
      loaders: ['minecraft'],
    });
    expect(routes['fabric-mod']).toMatchObject({ offered: true, ticked: false });
    expect(routes['data-pack']).toMatchObject({ offered: false });
    expect(routes['data-pack']?.note).toContain('no recipes');
  });

  it('offers the Paper plugin, unticked, only where the target has Paper', () => {
    const paper = withPaper();
    expect(byRoute(DATA_ONLY, paper)['paper-plugin']).toMatchObject({
      offered: true,
      ticked: false,
      loaders: ['paper'],
      note: null,
    });
    const none = withoutPaper();
    const without = byRoute(DATA_ONLY, none)['paper-plugin'];
    expect(without).toMatchObject({ offered: false, ticked: false });
    expect(without?.note).toBe(`Paper has no server for Minecraft ${none.mcVersion} yet.`);
  });

  it('names the target’s game version on every route', () => {
    for (const target of [withPaper(), withoutPaper()]) {
      for (const option of publishRoutes(BLOCKS, target)) {
        expect(option.gameVersions).toEqual([target.mcVersion]);
      }
    }
  });

  it('offers the NeoForge mod where the target has NeoForge, ticked for a mod made for NeoForge (ADR 0159 D6)', () => {
    for (const { target } of targetsWith((entry) => entry.neoforge)) {
      const fabricOnly = byRoute(BLOCKS, target);
      expect(fabricOnly['neoforge-mod']).toMatchObject({
        offered: true,
        ticked: false,
        loaders: ['neoforge'],
        gameVersions: [target.mcVersion],
      });
      expect(fabricOnly['fabric-mod']?.ticked).toBe(true);
      const both = byRoute({ ...BLOCKS, loaders: ['fabric', 'neoforge'] }, target);
      expect(both['neoforge-mod']?.ticked).toBe(true);
      expect(both['fabric-mod']?.ticked).toBe(true);
      const neoforge = byRoute({ ...BLOCKS, loaders: ['neoforge'] }, target);
      expect(neoforge['neoforge-mod']?.ticked).toBe(true);
      expect(neoforge['fabric-mod']).toMatchObject({ offered: true, ticked: false });
      expect(neoforge['neoforge-mod']?.note).toBe(
        target.neoforge === 'beta' ? "Made with NeoForge's test build." : null,
      );
      // A mod of looks only is a resource pack, whichever loader it is made for.
      expect(
        byRoute({ ...LOOKS_ONLY, loaders: ['neoforge'] }, target)['neoforge-mod']?.ticked,
      ).toBe(false);
    }
  });

  it('says NeoForge has no build where the target has none', () => {
    for (const { target } of targetsWithout((entry) => entry.neoforge)) {
      const option = byRoute({ ...BLOCKS, loaders: ['neoforge'] }, target)['neoforge-mod'];
      expect(option).toMatchObject({ offered: false, ticked: false });
      expect(option?.note).toBe(`NeoForge has no build for Minecraft ${target.mcVersion} yet.`);
    }
  });

  it('lists the five routes in the dialog’s order', () => {
    expect(publishRoutes(BLOCKS, withPaper()).map((option) => option.name)).toEqual([
      'Fabric mod',
      'NeoForge mod',
      'Data pack',
      'Resource pack',
      'Paper plugin',
    ]);
  });
});

describe('publishFileName', () => {
  it('names each route’s file after the mod id and the version', () => {
    expect(publishFileName('fabric-mod', 'ruby', '1.2.0')).toBe('ruby-1.2.0.jar');
    expect(publishFileName('neoforge-mod', 'ruby', '1.2.0')).toBe('ruby-1.2.0+neoforge.jar');
    expect(publishFileName('data-pack', 'ruby', '1.2.0')).toBe('ruby-1.2.0-data-pack.zip');
    expect(publishFileName('resource-pack', 'ruby', '1.2.0')).toBe('ruby-1.2.0-resource-pack.zip');
    expect(publishFileName('data-pack-resources', 'ruby', '1.2.0')).toBe(
      'ruby-1.2.0-resource-pack.zip',
    );
    expect(publishFileName('paper-plugin', 'ruby', '1.2.0')).toBe('ruby-1.2.0-paper.jar');
  });

  it('keeps a file name free of quotes and other characters a file name on Modrinth cannot hold', () => {
    expect(publishFileName('fabric-mod', 'ruby', '1.0"(beta)')).toBe('ruby-1.0_beta_.jar');
  });
});
