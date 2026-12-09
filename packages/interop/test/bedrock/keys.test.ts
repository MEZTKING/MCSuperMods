import { describe, expect, it } from 'vitest';
import {
  type BedrockKey,
  bedrockActorKey,
  bedrockChunkKey,
  bedrockDigestKey,
  bedrockDimension,
  bedrockSubChunkShift,
  bedrockTextKey,
  classifyBedrockKey,
} from '../../src/bedrock/keys';
import { TEST_FACTS } from './facts';

const TAGS = TEST_FACTS.chunkTags;

function classify(key: Uint8Array): BedrockKey {
  return classifyBedrockKey(key, TEST_FACTS);
}

describe('bedrock/keys', () => {
  it('builds chunk record keys of 9, 10, 13 and 14 bytes and reads them back', () => {
    const version = bedrockChunkKey(-2, 3, 0, TAGS.version);
    expect([...version]).toEqual([0xfe, 0xff, 0xff, 0xff, 3, 0, 0, 0, 44]);
    expect(classify(version)).toEqual({ kind: 'chunk', x: -2, z: 3, dimension: 0, tag: 44 });

    const low = bedrockChunkKey(-2, 3, 0, TAGS.subChunk, -4);
    expect(low.length).toBe(10);
    expect(low[9]).toBe(0xfc);
    expect(classify(low)).toEqual({
      kind: 'chunk',
      x: -2,
      z: 3,
      dimension: 0,
      tag: 47,
      subChunk: -4,
    });

    const nether = bedrockChunkKey(1000000, -1000000, 1, TAGS.data3d);
    expect(nether.length).toBe(13);
    expect(classify(nether)).toEqual({
      kind: 'chunk',
      x: 1000000,
      z: -1000000,
      dimension: 1,
      tag: 43,
    });

    const end = bedrockChunkKey(0, 0, 2, TAGS.subChunk, 15);
    expect(end.length).toBe(14);
    expect(classify(end)).toEqual({
      kind: 'chunk',
      x: 0,
      z: 0,
      dimension: 2,
      tag: 47,
      subChunk: 15,
    });
  });

  it('knows the actor keys before anything else', () => {
    const id = Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8);
    const actor = bedrockActorKey(TEST_FACTS, id);
    expect(actor.length).toBe('actorprefix'.length + 8);
    expect(classify(actor)).toEqual({ kind: 'actor', id });
    expect(classify(bedrockDigestKey(TEST_FACTS, -7, 9, 0))).toEqual({
      kind: 'digest',
      x: -7,
      z: 9,
      dimension: 0,
    });
    expect(classify(bedrockDigestKey(TEST_FACTS, -7, 9, 2))).toEqual({
      kind: 'digest',
      x: -7,
      z: 9,
      dimension: 2,
    });
  });

  it("takes a known text key for text even when it has a chunk key's length and tag", () => {
    // Nine bytes whose ninth is "5", which is also a record tag.
    const map = bedrockTextKey('map_12345');
    expect(map.length).toBe(9);
    expect(TEST_FACTS.knownChunkTags.includes(map[8] as number)).toBe(true);
    expect(classify(map)).toEqual({ kind: 'text', family: 'map', name: 'map_12345' });
    // Ten bytes: a sub-chunk key's length.
    expect(classify(bedrockTextKey('scoreboard'))).toEqual({
      kind: 'text',
      family: 'world-data',
      name: 'scoreboard',
    });
    // Thirteen bytes: a chunk key with a dimension.
    expect(classify(bedrockTextKey('~local_player'))).toEqual({
      kind: 'text',
      family: 'local-player',
      name: '~local_player',
    });
  });

  it('tells players from account pointers, and names every family', () => {
    const family = (name: string): string => {
      const key = classify(bedrockTextKey(name));
      return key.kind === 'text' ? key.family : key.kind;
    };
    expect(family('player_server_0a1b')).toBe('player');
    expect(family('player_0a1b')).toBe('account');
    expect(family('map_-4294967295')).toBe('map');
    expect(family('portals')).toBe('portals');
    expect(family('VILLAGE_0a1b_DWELLERS')).toBe('village');
    expect(family('structuretemplate_mystructure:house')).toBe('world-data');
    expect(family('something nobody documents')).toBe('other-text');
  });

  it('counts as unknown what is neither: an unknown tag, an unknown dimension, bytes', () => {
    // A tag no record has.
    expect(classify(Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 0, 200))).toEqual({ kind: 'unknown' });
    // A sub-chunk tag without an index, and another tag with one.
    expect(classify(Uint8Array.of(1, 0, 0, 0, 0, 0, 0, 0, 47))).toEqual({ kind: 'unknown' });
    expect(classify(Uint8Array.of(1, 0, 0, 0, 0, 0, 0, 0, 44, 0))).toEqual({ kind: 'unknown' });
    // Dimension 7, and dimension 0 written out (the game never writes it).
    expect(classify(bedrockChunkKey(1, 1, 7, TAGS.version))).toEqual({ kind: 'unknown' });
    expect(classify(Uint8Array.of(1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 44))).toEqual({
      kind: 'unknown',
    });
    expect(classify(Uint8Array.of(0, 1, 2, 3))).toEqual({ kind: 'unknown' });
    expect(classify(new Uint8Array(0))).toEqual({ kind: 'unknown' });
  });

  it('shifts only an older chunk of a tall dimension that holds an index above the old height', () => {
    const overworld = bedrockDimension(TEST_FACTS, 0);
    const nether = bedrockDimension(TEST_FACTS, 1);
    if (overworld === undefined || nether === undefined) throw new Error('facts');
    expect(bedrockDimension(TEST_FACTS, 5)).toBeUndefined();
    expect(bedrockSubChunkShift(TEST_FACTS, overworld, 39, 23)).toBe(4);
    expect(bedrockSubChunkShift(TEST_FACTS, overworld, 39, 16)).toBe(4);
    expect(bedrockSubChunkShift(TEST_FACTS, overworld, 39, 15)).toBe(0);
    expect(bedrockSubChunkShift(TEST_FACTS, overworld, 40, 19)).toBe(0);
    expect(bedrockSubChunkShift(TEST_FACTS, overworld, null, 23)).toBe(0);
    expect(bedrockSubChunkShift(TEST_FACTS, overworld, 39, null)).toBe(0);
    expect(bedrockSubChunkShift(TEST_FACTS, nether, 22, 16)).toBe(0);
  });
});
