/**
 * Test only: the layout facts the Bedrock reader's tests pass in. The values are the ones the
 * spike B1139 measured or read from documentation; the real ones live in `packages/targets`.
 */

import type { BedrockLayoutFacts } from '../../src/bedrock/keys';

const KNOWN_TAGS: number[] = [118, 119];
for (let tag = 43; tag <= 65; tag += 1) KNOWN_TAGS.push(tag);

export const TEST_FACTS: BedrockLayoutFacts = {
  storageVersions: [10, 9, 8],
  chunkTags: {
    data3d: 43,
    version: 44,
    data2d: 45,
    subChunk: 47,
    blockEntity: 49,
    entity: 50,
    finalizedState: 54,
    legacyVersion: 118,
  },
  knownChunkTags: KNOWN_TAGS,
  subChunkVersions: { indexed: 9, layered: 8, single: 1 },
  subChunkShift: { belowChunkVersion: 40, aboveIndex: 15, amount: 4 },
  finalizedDone: 2,
  dimensions: [
    { id: 0, minSubChunk: -4, subChunks: 24 },
    { id: 1, minSubChunk: 0, subChunks: 16 },
    { id: 2, minSubChunk: 0, subChunks: 16 },
  ],
  keys: {
    actorPrefix: 'actorprefix',
    actorDigestPrefix: 'digp',
    localPlayer: '~local_player',
    playerPrefixes: ['player_server_'],
    accountPrefixes: ['player_'],
    mapPrefix: 'map_',
    other: [
      { family: 'portals', exact: ['portals'] },
      { family: 'village', prefixes: ['VILLAGE_'] },
      {
        family: 'world-data',
        exact: [
          'AutonomousEntities',
          'BiomeData',
          'mobevents',
          'scoreboard',
          'Overworld',
          'Nether',
          'TheEnd',
        ],
        prefixes: ['structuretemplate_', 'tickingarea_', 'PosTrackDB-', 'PositionTrackDB-'],
      },
    ],
  },
  air: 'minecraft:air',
};
