/**
 * The sign boards' atlas of the Fabric content jar (B1382): on a version whose game draws signs
 * with its block entity renderer (no sign templates in `blocks.modelTemplates`), each sign's
 * board picture is added to the game's sign atlas under the sprite its renderer reads; nothing on
 * a version that draws signs as block models. Made-up ids and pictures only.
 */
import type { OutputFile } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  SIGN_ATLAS_FILE,
  signBoardSources,
  withSignBoardAtlas,
} from '../src/fabric-content-jar/sign-boards';

const ENTITY_DRAWN = { blocks: { modelTemplates: ['minecraft:block/cube_all'] } } as never;
const MODEL_DRAWN = {
  blocks: {
    modelTemplates: [
      'minecraft:block/template_sign_rot_0',
      'minecraft:block/template_hanging_sign_rot_0',
    ],
  },
} as never;

const definition = (path: string, type: string): OutputFile => ({
  path: `msm/demo/block/${path}.json`,
  contents: { format: 1, type },
  layer: 'msm',
});
const model = (path: string, particle: string): OutputFile => ({
  path: `assets/demo/models/block/${path}_rot_0.json`,
  contents: { textures: { particle } },
  layer: 'resourcepack',
});

const FILES: OutputFile[] = [
  definition('maple_sign', 'sign'),
  model('maple_sign', 'demo:block/maple_planks'),
  definition('maple_hanging_sign', 'hanging_sign'),
  model('maple_hanging_sign', 'minecraft:block/stripped_oak_log'),
  definition('ruby', 'block'),
];

describe('the sign boards in the sign atlas (B1382)', () => {
  it('adds one single source per sign, to the sprite the renderer reads', () => {
    expect(signBoardSources(FILES, ENTITY_DRAWN)).toEqual([
      {
        type: 'minecraft:single',
        resource: 'minecraft:block/stripped_oak_log',
        sprite: 'demo:entity/signs/hanging/maple_hanging_sign',
      },
      {
        type: 'minecraft:single',
        resource: 'demo:block/maple_planks',
        sprite: 'demo:entity/signs/maple_sign',
      },
    ]);
    const files = withSignBoardAtlas(FILES, ENTITY_DRAWN);
    expect(files.at(-1)).toEqual({
      path: SIGN_ATLAS_FILE,
      contents: { sources: signBoardSources(FILES, ENTITY_DRAWN) },
      layer: 'resourcepack',
    });
  });

  it("keeps the project's own sign atlas sources first", () => {
    const own: OutputFile = {
      path: SIGN_ATLAS_FILE,
      contents: { sources: [{ type: 'minecraft:directory', source: 'mine', prefix: 'mine/' }] },
      layer: 'resourcepack',
    };
    const files = withSignBoardAtlas([own, ...FILES], ENTITY_DRAWN);
    expect(files).toHaveLength(FILES.length + 1);
    const sources = (files[0]?.contents as { sources: unknown[] } | undefined)?.sources ?? [];
    expect(sources).toHaveLength(3);
    expect(sources[0]).toEqual({ type: 'minecraft:directory', source: 'mine', prefix: 'mine/' });
  });

  it('writes nothing where the game draws signs as block models, or without a sign', () => {
    expect(withSignBoardAtlas(FILES, MODEL_DRAWN)).toEqual(FILES);
    const noSigns = FILES.filter((file) => !file.path.includes('sign'));
    expect(withSignBoardAtlas(noSigns, ENTITY_DRAWN)).toEqual(noSigns);
  });
});
