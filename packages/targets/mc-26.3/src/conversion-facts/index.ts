/**
 * The facts for converting a world (ADR 0146 D4 as amended by A9, plugin API
 * `ConversionFacts`), loaded on first use through `Target.loadConversionFacts` so they stay
 * out of every start-up bundle.
 *
 * `shared.ts` holds what both built-in targets share and is the same file in each; this
 * module adds this target's own: Chunker's newest Java format is this target's, so its worlds
 * are read and written as they are.
 */
import type { ConversionFacts } from '@msm/plugin-api';
import {
  BIOMES_WITHOUT_ID,
  bedrockFacts,
  CHUNKER,
  CHUNKER_DATA_VERSION,
  FORMATS,
  LEFT_OUT,
  RUN,
  UNKNOWN_BLOCK,
  UNKNOWN_ITEM,
} from './shared';

const FACTS: ConversionFacts = {
  chunker: CHUNKER,
  formats: { ...FORMATS, javaIsOwn: true, copyFixes: [], upgradeAfterWrite: false },
  run: RUN,
  // The game raises a chunk Chunker wrote to its own data version when it opens the world and
  // keeps the biomes it finds (B1138 WQ2).
  save: {
    statusKey: 'Status',
    biomeStorage: 'cells',
    remakesOlderBiomes: false,
    chunkerDataVersion: CHUNKER_DATA_VERSION,
    dataVersion: 5023,
  },
  standIns: { blocks: {}, unknownBlock: UNKNOWN_BLOCK, unknownItem: UNKNOWN_ITEM },
  bedrock: bedrockFacts(BIOMES_WITHOUT_ID, () =>
    import('./tables/index').then((module) => module.loadBlockTables()),
  ),
  leftOut: LEFT_OUT,
};

// The facts; every call resolves to the same object.
export async function loadConversionFacts(): Promise<ConversionFacts> {
  return FACTS;
}
