import { describe, expect, it } from 'vitest';
import {
  bedrockShortNames,
  readBedrockFlipbooks,
  readBedrockSoundDefinitions,
  readBedrockTextureList,
} from '../../../src/index';
import { madeUpBedrockResourcePack } from '../../helpers/made-up-packs';
import { addonFacts } from './facts';

const json = (text: string | Uint8Array | undefined): never =>
  JSON.parse(typeof text === 'string' ? text : new TextDecoder().decode(text)) as never;

describe("a resource pack's lists (ADR 0151 R4)", () => {
  it('reads the terrain and item lists by the facts’ field names', async () => {
    const facts = await addonFacts();
    const pack = madeUpBedrockResourcePack(facts);
    const r = facts.paths.resources;
    const terrain = readBedrockTextureList(json(pack[r.terrainTextureList]), facts);
    expect(terrain.atlas).toBe(facts.textures.atlases.terrain);
    expect(terrain.entries).toEqual([
      { name: 'msm_tile', paths: [`${r.blockTextures}/msm_tile`] },
      { name: 'soft_stone', paths: [`${r.blockTextures}/soft_stone`] },
    ]);
    const items = readBedrockTextureList(json(pack[r.itemTextureList]), facts);
    expect(bedrockShortNames(items).get(`${r.itemTextures}/soft_lump`)).toEqual(['soft_lump']);
  });

  it('reads every path a list entry names: lists, objects and variations', async () => {
    const facts = await addonFacts();
    const fields = facts.textures.listFields;
    const list = readBedrockTextureList(
      {
        [fields.data]: {
          b: { textures: ['p/one', { path: 'p/two', overlay_color: '#ffffff' }] },
          a: { textures: { variations: [{ path: 'p/three' }, { path: 'p/one' }] } },
          c: { textures: 4 },
          d: 'p/four',
        },
      },
      facts,
    );
    expect(list.entries).toEqual([
      { name: 'a', paths: ['p/three', 'p/one'] },
      { name: 'b', paths: ['p/one', 'p/two'] },
      { name: 'd', paths: ['p/four'] },
    ]);
    expect(bedrockShortNames(list).get('p/one')).toEqual(['a', 'b']);
    expect(readBedrockTextureList([1, 2], facts)).toEqual({ atlas: null, entries: [] });
  });

  it('reads flipbooks and names the fields Java has none for', async () => {
    const facts = await addonFacts();
    const pack = madeUpBedrockResourcePack(facts);
    const flip = facts.textures.flipbook;
    const books = readBedrockFlipbooks(json(pack[facts.paths.resources.flipbookList]), facts);
    expect(books).toEqual([
      {
        texture: `${facts.paths.resources.blockTextures}/glow_stone_msm`,
        tile: 'glow_stone_msm',
        ticksPerFrame: 4,
        otherFields: ['blend_frames'],
      },
    ]);
    expect(
      readBedrockFlipbooks(
        [{ [flip.texture]: 'x', [flip.ticksPerFrame]: -2 }, { [flip.tile]: 'no texture' }, 5],
        facts,
      ),
    ).toEqual([{ texture: 'x', tile: null, ticksPerFrame: null, otherFields: [] }]);
  });

  it('reads sound definitions with the wrapper and without it', async () => {
    const facts = await addonFacts();
    const pack = madeUpBedrockResourcePack(facts);
    const sounds = facts.paths.resources.sounds;
    const read = readBedrockSoundDefinitions(json(pack[facts.paths.resources.soundDefinitions]));
    expect(read.formatVersion).toBe(facts.formatVersions.sound_definitions);
    expect(read.events).toEqual([
      {
        name: 'msm_made_up.tone',
        category: 'block',
        minDistance: null,
        maxDistance: null,
        sounds: [
          { name: `${sounds}/msm/tone`, volume: null, pitch: null, stream: false },
          { name: `${sounds}/msm/beep`, volume: 0.5, pitch: null, stream: false },
        ],
      },
    ]);
    const older = readBedrockSoundDefinitions({
      format_version: '1.0.0',
      'b.event': { sounds: [{ name: 'x', pitch: 2, stream: true }, { volume: 1 }, ''] },
      'a.event': { max_distance: 16, min_distance: 'far' },
      'c.not': 'text',
    });
    expect(older.events).toEqual([
      { name: 'a.event', category: null, minDistance: null, maxDistance: 16, sounds: [] },
      {
        name: 'b.event',
        category: null,
        minDistance: null,
        maxDistance: null,
        sounds: [{ name: 'x', volume: null, pitch: 2, stream: true }],
      },
    ]);
    expect(readBedrockSoundDefinitions(null)).toEqual({ events: [], formatVersion: null });
  });
});
