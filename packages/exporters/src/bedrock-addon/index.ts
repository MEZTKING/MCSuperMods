/**
 * The `bedrock-addon` exporter (ADR 0155 D8, B1302's skeleton; filled by B1303 and the part
 * briefs): one pure step from each element's Bedrock lowering, the project's assets and the
 * add-on record to the files of a Bedrock add-on (a behaviour pack and a resource pack) and the
 * report beside them.
 *
 * This is the package entry `@msm/exporters/bedrock-addon`, loaded by `import()` only and run in
 * main: it is never re-exported from `src/index.ts`, which the app's first paint reaches
 * (ADR 0155 D8, ADR 0126 D4).
 *
 * The exporter never reads files and never depends on `@msm/interop`: the host passes the
 * add-on facts and the block and item tables it loaded through the target's hooks, and a
 * `writeMcstructure` that turns a structure job into a `.mcstructure`'s bytes (main's adapter over
 * `@msm/interop`'s writer).
 *
 * Every member is `@experimental` until the plan closes.
 *
 * @packageDocumentation
 */

import type {
  BedrockAddonFacts,
  BedrockBlockTables,
  BedrockItemTables,
  BedrockLeftOut,
  BedrockLowering,
  BedrockStructureJob,
  TargetFacts,
} from '@msm/plugin-api';

export { assemble } from './assemble';

/** One element's Bedrock lowering, as the renderer gathered it. @experimental */
export interface BedrockAddonElement {
  element: { id: string; kind: string };
  /** The kind's lowering, or absent when the kind has no `lowerBedrock`. */
  lowering?: BedrockLowering;
  /** The kind's `bedrockLeftOut` sentence when it has no `lowerBedrock`. */
  leftOut?: string;
}

/** One project asset the add-on may carry (a picture or a sound), by its Java path. @experimental */
export interface BedrockAddonAsset {
  path: string;
  bytes: Uint8Array;
}

/**
 * The add-on record kept in `settings['msm.bedrock']` (ADR 0155 D9): the four UUIDs and the
 * version. @experimental
 */
export interface BedrockAddonRecord {
  uuids: { behaviour: string; behaviourData: string; resources: string; resourcesModule: string };
  version: readonly [number, number, number];
}

/** How the add-on is written (ADR 0155 D9, A7). @experimental */
export type BedrockAddonOutput = 'mcaddon' | 'mcpacks' | 'folders';

/** What the host gives the exporter. @experimental */
export interface BedrockAddonInput {
  facts: BedrockAddonFacts;
  target: TargetFacts;
  blockTables: BedrockBlockTables;
  itemTables: BedrockItemTables;
  /** The project's name, which names the packs. */
  projectName: string;
  /** The pack settings' description. */
  description: string;
  /** MSM's own version, for the manifests' `generated_with`. */
  msmVersion: string;
  elements: readonly BedrockAddonElement[];
  assets: readonly BedrockAddonAsset[];
  /** The record of an earlier export; absent on the first. */
  record?: BedrockAddonRecord;
  output: BedrockAddonOutput;
  /**
   * Writes a structure job as a `.mcstructure`'s bytes (main's adapter over `@msm/interop`'s
   * `writeMcstructure`, with the paired Bedrock version's palette version).
   */
  writeMcstructure: (job: BedrockStructureJob) => Uint8Array;
}

/** What goes, for the card **What Bedrock gets** (ADR 0155 D12). @experimental */
export interface BedrockAddonPlan {
  /** The elements that go whole. */
  goes: readonly { id: string; kind: string }[];
  /** The elements that go with parts left out. */
  goesWithChanges: readonly { id: string; kind: string }[];
  leftOut: readonly BedrockLeftOut[];
  /** The record this export would write. */
  record?: BedrockAddonRecord;
}

/** The written add-on: its files by path and the report's text. @experimental */
export interface BedrockAddonResult {
  plan: BedrockAddonPlan;
  /** The files to write, by path relative to the chosen place, sorted. */
  files: readonly { path: string; bytes: Uint8Array }[];
  /** `MSM Bedrock report.txt`. */
  report: string;
  record?: BedrockAddonRecord;
}
