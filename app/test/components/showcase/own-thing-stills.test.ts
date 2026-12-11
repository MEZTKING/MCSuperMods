/**
 * **Pictures of my things** (ADR 0152 D7; B1262): the drawn stills of a made-up mod's own
 * things, through `ownStill`, as `pictureCandidates` lists them.
 */

import { createMemoryFileSystem, type Project } from '@msm/core';
import { afterEach, describe, expect, it } from 'vitest';
import { pictureCandidates } from '../../../src/renderer/src/publish/pictures';
import { clearDrawnStills } from '../../../src/renderer/src/showcase/drawn-still';
import {
  ownThingStills,
  THING_STILL_SIZE,
} from '../../../src/renderer/src/showcase/own-thing-stills';
import { imageDataUrlBytes, nodeCodec, nodeDecodeUrl } from '../ui/card-pictures-model';
import { TARGETS } from './showcase-fixture';

afterEach(() => clearDrawnStills());

const at = '2026-12-11T00:00:00.000Z';

/** A ruby block with its picture, a mob whose only picture is its skin, an item with none. */
const project: Project = {
  formatVersion: 1,
  name: 'Made up',
  plugins: [],
  settings: {},
  targets: [],
  namespaces: [
    {
      name: 'demo',
      assets: [{ path: 'textures/block/ruby_block.png', mediaType: 'image/png' }],
      elements: [
        {
          id: 'demo:ruby_block',
          kind: 'msm:block',
          data: { display_name: 'Ruby Block' },
          formatVersion: 1,
          meta: { createdAt: at },
        },
        {
          id: 'demo:plain_item',
          kind: 'msm:item',
          data: { display_name: 'Plain Item' },
          formatVersion: 1,
          meta: { createdAt: at },
        },
      ],
    },
  ],
};

/** A 16 by 16 red picture. */
function ruby(): Uint8Array {
  const data = new Uint8ClampedArray(16 * 16 * 4);
  for (let index = 0; index < data.length; index += 4) data.set([200, 30, 40, 255], index);
  return nodeCodec.encode({ width: 16, height: 16, data });
}

describe('ownThingStills', () => {
  it('draws a still for each own thing with a picture, at the gallery size', async () => {
    const target = TARGETS[0];
    if (target === undefined) throw new Error('no target');
    const asked: string[] = [];
    const readAsset = async (namespace: string, path: string) => {
      asked.push(`${namespace}/${path}`);
      return ruby();
    };
    const stills = await ownThingStills(project, target, readAsset, nodeCodec);
    expect(stills.map((one) => [one.key, one.name])).toEqual([
      ['msm:block demo:ruby_block', 'Ruby Block'],
    ]);
    expect(asked).toEqual(['demo/textures/block/ruby_block.png']);
    const image = nodeDecodeUrl(stills[0]?.url ?? '');
    expect([image.width, image.height]).toEqual([THING_STILL_SIZE.width, THING_STILL_SIZE.height]);

    // As Publish to Modrinth's candidates list them.
    const found = await pictureCandidates({
      project,
      readAsset,
      files: createMemoryFileSystem(),
      screenshots: null,
      thingStills: () => ownThingStills(project, target, readAsset, nodeCodec),
    });
    expect(found.map((one) => [one.from, one.title])).toEqual([['thing', 'Ruby Block']]);
    expect(await found[0]?.read()).toEqual(imageDataUrlBytes(stills[0]?.url ?? ''));
  });

  it('leaves out a picture that cannot be read', async () => {
    const target = TARGETS[0];
    if (target === undefined) throw new Error('no target');
    const stills = await ownThingStills(
      project,
      target,
      async () => {
        throw new Error('gone');
      },
      nodeCodec,
    );
    expect(stills).toEqual([]);
  });
});
