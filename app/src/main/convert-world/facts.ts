/**
 * The adapters between a target's conversion facts (`ConversionFacts`, plugin API 1.46.0) and
 * the argument shapes of `@msm/interop`'s runner, readers, counters and report (B1141, B1142,
 * B1144), which each take only the members they read. Pure: no files, no processes.
 *
 * Two of the Bedrock reader's layout numbers are not in `BedrockFacts` at 1.46.0: the chunk
 * record tag of the finalized state and its "done" value. They are given here
 * ({@link BEDROCK_FINALIZED_STATE}) as `tools/measure-bedrock-blocks` gives them, until the
 * target's facts carry them (a named follow-up of B1145). Tag 54 is one of the facts' own
 * `tags.other`, so the value is checked against the facts and dropped when they no longer list
 * it: the counter then counts every chunk as finished, which is what Chunker's output holds.
 *
 * @packageDocumentation
 */

import type {
  BedrockCountTables,
  BedrockLayoutFacts,
  BlockNameTable,
  ChunkerHeapFacts,
  ChunkerRelease,
  ChunkerRunFacts,
  JavaCountFacts,
  PruneFacts,
  ReportFacts,
  UpgradeTarget,
} from '@msm/interop';
import type { BuildingSaveFacts, ConversionFacts } from '@msm/plugin-api';

/**
 * The finalized-state record of a Bedrock chunk (a little-endian int: how far the game got)
 * and the value of a chunk the game has finished. Not in `BedrockFacts` yet (see above).
 */
export const BEDROCK_FINALIZED_STATE = { tag: 54, done: 2 } as const;

/** The block name of air in both editions. */
const AIR = 'minecraft:air';

/** The dimensions a Java world is counted in, the Overworld first. */
export const COUNTED_DIMENSIONS = [
  'minecraft:overworld',
  'minecraft:the_nether',
  'minecraft:the_end',
] as const;

/** The release the download cache and the checks read. */
export function chunkerRelease(facts: ConversionFacts): ChunkerRelease {
  const { tag, asset, url, hosts, size, sha256 } = facts.chunker;
  return { tag, asset, url, hosts, size, sha256 };
}

/** The heap rule's numbers. */
export function chunkerHeap(facts: ConversionFacts): ChunkerHeapFacts {
  const { heap } = facts.run;
  return {
    smallMb: heap.megabytes,
    largeMb: heap.largeMegabytes,
    largeWorldBytes: heap.worldBytes,
    largeNeedsMemoryBytes: heap.largeNeedsMemoryBytes,
  };
}

/** The console lines and the exit status the runner reads. */
export function chunkerRunFacts(facts: ConversionFacts): ChunkerRunFacts {
  const lines = facts.run.console;
  return {
    console: {
      start: lines.firstLine,
      progress: lines.progress,
      compacting: lines.compactionStart,
      compacted: lines.compactionEnd,
      missing: lines.missing,
      done: lines.lastLine,
    },
    exit: { done: facts.run.exit.done },
  };
}

/**
 * How a copy's unfinished chunks are found: the target's own status key first, then the one
 * the converter reads (the own format's, `Status`), so a chunk saved either way is judged.
 *
 * @param formatFacts - The facts of the target whose format the converter writes.
 */
export function pruneFacts(facts: ConversionFacts, formatFacts: ConversionFacts): PruneFacts {
  const keys = [facts.save.statusKey];
  if (!keys.includes(formatFacts.save.statusKey)) keys.push(formatFacts.save.statusKey);
  return { statusKeys: keys, skippedStatuses: facts.run.skippedStatuses };
}

/** The Bedrock reader's layout, from the facts' `bedrock`. */
export function bedrockLayout(facts: ConversionFacts): BedrockLayoutFacts {
  const { bedrock } = facts;
  const [indexed] = bedrock.subChunk.withIndex;
  const [single] = bedrock.subChunk.withoutLayerCount;
  const layered = bedrock.subChunk.versions.find(
    (version) => version !== indexed && version !== single,
  );
  if (indexed === undefined || single === undefined || layered === undefined) {
    throw new Error("The target's Bedrock facts name no sub-chunk layout.");
  }
  const [shifted] = bedrock.subChunk.shiftedChunkVersions;
  const finalized = bedrock.tags.other.includes(BEDROCK_FINALIZED_STATE.tag)
    ? BEDROCK_FINALIZED_STATE.tag
    : -1;
  return {
    storageVersions: bedrock.storageVersions,
    chunkTags: {
      data3d: bedrock.tags.data3d,
      version: bedrock.tags.version,
      data2d: bedrock.tags.data2d,
      subChunk: bedrock.tags.subChunk,
      blockEntity: bedrock.tags.blockEntity,
      entity: bedrock.tags.entity,
      finalizedState: finalized,
      legacyVersion: bedrock.tags.legacyVersion,
    },
    knownChunkTags: [
      bedrock.tags.data3d,
      bedrock.tags.version,
      bedrock.tags.data2d,
      bedrock.tags.subChunk,
      bedrock.tags.blockEntity,
      bedrock.tags.entity,
      bedrock.tags.legacyVersion,
      ...bedrock.tags.other,
    ],
    subChunkVersions: { indexed, layered, single },
    subChunkShift: {
      belowChunkVersion: shifted === undefined ? 0 : shifted + 1,
      aboveIndex: 15,
      amount: bedrock.subChunk.shift,
    },
    finalizedDone: BEDROCK_FINALIZED_STATE.done,
    dimensions: Object.entries(bedrock.sections).map(([name, { minIndex, count }]) => ({
      id: bedrock.dimensions[name] ?? 0,
      minSubChunk: minIndex,
      subChunks: count,
    })),
    keys: {
      actorPrefix: bedrock.keys.actor,
      actorDigestPrefix: bedrock.keys.actorDigest,
      localPlayer: bedrock.keys.localPlayer,
      // The longer prefix first: an account pointer's key starts with the shorter one.
      playerPrefixes: bedrock.keys.players.filter((prefix) =>
        bedrock.keys.players.some((other) => other !== prefix && prefix.startsWith(other)),
      ),
      accountPrefixes: bedrock.keys.players.filter(
        (prefix) =>
          !bedrock.keys.players.some((other) => other !== prefix && prefix.startsWith(other)),
      ),
      mapPrefix: bedrock.keys.map,
      other: [
        {
          family: 'other',
          exact: [bedrock.keys.portals, ...bedrock.keys.other],
          prefixes: bedrock.keys.otherPrefixes,
        },
      ],
    },
    air: AIR,
  };
}

/**
 * The Java counter's facts. The dimension folders come from the target's building facts' save
 * layout (both folder layouts the game has had); a folder beside the world (a server's
 * `world_nether`) is listed but the counter steps over it, as the converter does.
 */
export function javaCountFacts(
  facts: ConversionFacts,
  dimensions: (dimension: string) => JavaCountFacts['dimensions'][string],
): JavaCountFacts {
  return {
    statusKeys: [facts.save.statusKey],
    skippedStatuses: facts.run.skippedStatuses,
    biomeStorage: facts.save.biomeStorage,
    countedAsAir: facts.leftOut.countedAsAir,
    dimensions: Object.fromEntries(COUNTED_DIMENSIONS.map((id) => [id, dimensions(id)])),
  };
}

/** The dimension folders of {@link javaCountFacts} from a target's save facts. */
export function saveDimensionFolders(
  save: BuildingSaveFacts,
  dimension: string,
): JavaCountFacts['dimensions'][string] {
  const out: { region: string; entities: string; worldSuffix?: string }[] = [];
  for (const layout of [save.folders.current, save.folders.older, save.folders.bukkit]) {
    const folders = layout[dimension];
    if (folders === undefined) continue;
    if (out.some((other) => other.region === folders.region)) continue;
    out.push({
      region: folders.region,
      entities: folders.entities,
      ...(folders.worldSuffix === undefined ? {} : { worldSuffix: folders.worldSuffix }),
    });
  }
  return out;
}

/** The Bedrock counter's tables. */
export function bedrockCountTables(
  facts: ConversionFacts,
  names: BlockNameTable,
): BedrockCountTables {
  return {
    overworld: COUNTED_DIMENSIONS[0],
    dimensions: facts.bedrock.dimensions,
    sections: facts.bedrock.sections,
    biomeIds: facts.bedrock.biomeIds,
    names,
    countedAsAir: facts.leftOut.countedAsAir,
  };
}

/** The report's facts. */
export function reportFacts(facts: ConversionFacts, names: BlockNameTable): ReportFacts {
  return {
    leftOut: facts.leftOut,
    standIns: facts.standIns,
    biomesWithoutId: facts.bedrock.biomesWithoutId,
    fallbackBiome: facts.bedrock.fallbackBiome.java,
    names,
  };
}

/** What the game's own upgrade needs of the target whose server runs. */
export function upgradeTarget(mcVersion: string, facts: ConversionFacts): UpgradeTarget {
  return { mcVersion, remakesBiomes: facts.save.remakesOlderBiomes };
}
