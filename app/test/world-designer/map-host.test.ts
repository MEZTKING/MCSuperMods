import type { Element, OutputFile, Project, Target } from '@msm/plugin-api';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  forgetVanillaWorldgen,
  TerrainFiles,
  type WorldgenKindLike,
  type WorldgenSession,
} from '../../src/renderer/src/terrain/files';
import { designHostKey, hostsFor } from '../../src/renderer/src/terrain/hosts';

const FOLDERS = ['dimension_type', 'worldgen/noise_settings', 'worldgen/world_preset'];

const TARGET = {
  id: 'mc-26.3',
  mcVersion: '26.3',
  worldgen: { terrainPreview: { dataFolders: FOLDERS, approximate: [] } },
} as unknown as Target;

const PRESET = {
  dimensions: {
    'minecraft:overworld': {
      type: 'minecraft:overworld',
      generator: { type: 'minecraft:noise', settings: 'demo:sky' },
    },
    'minecraft:the_nether': {
      type: 'minecraft:the_nether',
      generator: { type: 'minecraft:noise' },
    },
  },
};

/** The world design kind as the worldgen plugin registers it: folder `world_design`. */
const DESIGN_KIND: WorldgenKindLike = {
  folder: 'world_design',
  lower(element: Element): OutputFile[] {
    const [ns, path] = element.id.split(':') as [string, string];
    return [
      {
        path: `data/${ns}/worldgen/world_preset/${path}.json`,
        contents: PRESET,
        layer: 'datapack',
      },
      {
        path: `data/${ns}/worldgen/noise_settings/${path}.json`,
        contents: { sea_level: 20 },
        layer: 'datapack',
      },
      { path: `assets/${ns}/lang/en_us.json`, contents: {}, layer: 'resourcepack' },
    ];
  },
};

const DESIGN = {
  id: 'demo:sky',
  kind: 'msm:world_design',
  data: { land: 'msm' },
  formatVersion: 1,
  meta: { createdAt: '' },
} as Element;

beforeEach(() => forgetVanillaWorldgen());

describe("The preview panel's map of a world design (B926)", () => {
  it('lowers the design with the project, so its world type is there to draw', async () => {
    const project = {
      formatVersion: 1,
      name: 'Demo',
      namespaces: [{ namespace: 'demo', elements: [DESIGN] }],
      plugins: [],
      settings: {},
      targets: ['mc-26.3'],
    } as unknown as Project;
    const session = {
      snapshot: { project: project as Project | null },
      subscribe: () => () => undefined,
      registry: { get: (id: string) => (id === 'msm:world_design' ? DESIGN_KIND : undefined) },
      target: TARGET,
    } satisfies WorldgenSession;
    const files = new TerrainFiles(session, {
      onFiles: () => undefined,
      readVanilla: async () => null,
    });
    const state = await files.refresh();
    expect(state?.project['worldgen/world_preset']?.['demo:sky']).toEqual(PRESET);
    expect(state?.project['worldgen/noise_settings']?.['demo:sky']).toEqual({ sea_level: 20 });
    files.dispose();
  });

  it("a design's hosts are its world type's overworld first, then its Nether (B1035), keyed for Walk in it", () => {
    const hosts = hostsFor(
      { kind: 'msm:world_design', id: 'demo:sky', data: {} },
      { 'worldgen/world_preset': { 'demo:sky': PRESET } },
      null,
    );
    expect(hosts).toHaveLength(2);
    expect(hosts[0]?.source).toEqual({ preset: 'demo:sky', dimension: 'minecraft:overworld' });
    expect(hosts[0]?.key).toBe(designHostKey('demo:sky'));
    expect(hosts[1]?.key).toBe(designHostKey('demo:sky', 'minecraft:the_nether'));
    expect(hostsFor({ kind: 'msm:world_design', id: 'demo:none', data: {} }, {}, null)).toEqual([]);
  });
});
