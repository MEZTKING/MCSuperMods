/**
 * The `bedrock-addon` exporter (ADR 0155 D8, D9, D10; B1302's skeleton, the assembler B1303, the
 * parts by their briefs): one pure step from each element's Bedrock lowering, the project's
 * assets and the add-on record to the files of a Bedrock add-on (a behaviour pack and a resource
 * pack) and the report beside them.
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
 * `plan` gives the card **What Bedrock gets** without writing anything; `build` (and `assemble`,
 * the same) gives the files. Both run the same steps, so what the card says is what the files
 * hold. The parts (pictures, words, sounds, structures, the command translator) are their
 * briefs' modules under `parts/`, called through {@link BedrockAddonParts}; a part that answers
 * nothing (`undefined`) leaves what it writes out, named with the reason `not-yet`.
 *
 * Bedrock's own things (ADR 0160 D4, B1433): an `msm:bedrock_extras` element's lowering passes
 * `{ for, file, merge }`, merged into its element's file (`extras.ts`); an `msm:bedrock_file`
 * element's file is checked (`own-files.ts`) and written as written, a shared list merged with the
 * add-on's (`lists.ts`); a structure kept as `kept/bedrock/<pack>/<path>` among the assets is
 * written byte for byte.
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
  BedrockLeftOutReason,
  BedrockLowering,
  BedrockPack,
  BedrockRef,
  BedrockSharedEntry,
  BedrockStructureJob,
  Problem,
  TargetFacts,
} from '@msm/plugin-api';

import type { BedrockReportPart } from './report';
import type { BedrockRefAnswer } from './resolve';

export { assemble, build, plan } from './assemble';
export {
  BEDROCK_EXTRAS_KIND,
  type BedrockExtras,
  type BedrockExtrasFile,
  EXTRAS_FILE_WORDS,
  extrasFolder,
  mergeExtras,
  readExtras,
} from './extras';
export {
  type BedrockIdentifier,
  bedrockIdentifier,
  bedrockPictureName,
  picturePath,
} from './identifiers';
export {
  blocksJson,
  jsonBytes,
  type LangLine,
  langText,
  languagesJson,
  mergeSharedList,
  type SharedListMerge,
  sortKeys,
} from './lists';
export { packManifest } from './manifest';
export {
  BEDROCK_FILE_KIND,
  checkOwnFile,
  isSharedList,
  type KeptBedrockFile,
  keptBedrockFiles,
  OWN_FILE_MAX_BYTES,
  type OwnFileCheck,
  parseBedrockJson,
  plainPackPath,
  sharedListPaths,
} from './own-files';
export { BEDROCK_RECORD_SETTING, nextRecord, readRecord, recordJson } from './record';
export { type BedrockReportPart, partOfKind, REPORT_FILE, reportText } from './report';
export { type BedrockRefAnswer, createResolver } from './resolve';

/** An element by id and kind (ADR 0156: ids are unique within an id space only). @experimental */
export interface BedrockElementRef {
  id: string;
  kind: string;
}

/** One element's Bedrock lowering, as the renderer gathered it. @experimental */
export interface BedrockAddonElement {
  element: BedrockElementRef;
  /** The element's name in words, for the card and the report; its id when absent. */
  name?: string;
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
  /** The project's pack picture (`assets/<ns>/pack.png`), for both packs' icons. */
  packPicture?: Uint8Array;
  /** The pack settings' credit, for the manifests' `metadata.authors`, when it has one. */
  authors?: readonly string[];
  /** **New UUIDs** (More options): the record gets four new ones. */
  newUuids?: boolean;
  /**
   * The UUIDs a new record takes (the first export, or **New UUIDs**), so the card's plan and
   * the export agree; random ones when absent.
   */
  uuids?: BedrockAddonRecord['uuids'];
  /** The version the user set under More options; otherwise the record's patch goes up by one. */
  version?: readonly [number, number, number];
}

/** Resolves a reference as the assembler does. @experimental */
export type BedrockResolve = (ref: BedrockRef) => BedrockRefAnswer;

/** A shared entry with the element it came from. @experimental */
export interface BedrockElementEntry<E extends BedrockSharedEntry = BedrockSharedEntry> {
  element: BedrockElementRef;
  entry: E;
}

/** A structure file an element asks for. @experimental */
export interface BedrockStructureFile {
  element: BedrockElementRef;
  pack: BedrockPack;
  path: string;
  job: BedrockStructureJob;
}

/**
 * What a part module is given (the contract between the assembler and the part briefs B1304 and
 * B1310): only the elements that go, after every reference is resolved. @experimental
 */
export interface BedrockPartContext {
  /** `plan` for the card (no bytes needed), `build` for the files. */
  mode: 'plan' | 'build';
  /** The elements that go, each with its Bedrock identifier. */
  elements: readonly { element: BedrockElementRef; bedrockId: string }[];
  /** The part's shared entries of those elements, in element order. */
  entries: readonly BedrockElementEntry[];
  /** For the structures part: the structure files of those elements. */
  structures: readonly BedrockStructureFile[];
  /**
   * For the words part: the pack's own lines (each pack's name and description in every
   * language the add-on writes), which it writes with the elements' lines.
   */
  packLines: readonly Extract<BedrockSharedEntry, { kind: 'language' }>[];
  /** Resolves a reference as the assembler does. */
  resolve: BedrockResolve;
  /**
   * The identifiers declared by the project's own Bedrock files that go (its blocks, items and
   * mobs written as files of your own, ADR 0160 D4), so the words part writes the lines naming
   * them as it does an element's (FX11).
   */
  declared?: { blocks: readonly string[]; items: readonly string[]; entities: readonly string[] };
}

/** Where a file of the add-on comes from (for B1314's check: nothing not the project's or MSM's). @experimental */
export type BedrockFileFrom =
  | { element: BedrockElementRef }
  | { asset: string }
  | { msm: 'manifest' | 'icon' | 'list' | 'texts' };

/** A file a part writes; `bytes` may be absent in `plan` mode. @experimental */
export interface BedrockPartFile {
  pack: BedrockPack;
  path: string;
  bytes?: Uint8Array;
  from: BedrockFileFrom;
}

/**
 * What a part module answers. For the structures part, each structure file it writes keeps the
 * element's path; a structure file it does not return is left out of the element. A left-out
 * line without `part` leaves the element out whole. @experimental
 */
export interface BedrockPartResult {
  files: readonly BedrockPartFile[];
  leftOut: readonly BedrockLeftOut[];
}

/** A part module: `undefined` while its brief has not written it. @experimental */
export type BedrockPart = (
  input: BedrockAddonInput,
  context: BedrockPartContext,
) => BedrockPartResult | undefined;

/**
 * What the command translator answers for a function's lines (ADR 0155 D13): the Bedrock lines,
 * or the lines that do not carry (the function is left out whole; the first three are named).
 * @experimental
 */
export type BedrockFunctionTranslation =
  | { lines: readonly string[] }
  | { leftOut: readonly { line: number; reason: BedrockLeftOutReason; words: string }[] };

/** What the command translator is given beside the lines. @experimental */
export interface BedrockTranslateContext {
  /** The function's Java path, as the reference names it. */
  path: string;
  resolve: BedrockResolve;
}

/** The command translator (B1309): `undefined` while it is not written. @experimental */
export type BedrockTranslate = (
  lines: readonly string[],
  input: BedrockAddonInput,
  context: BedrockTranslateContext,
) => BedrockFunctionTranslation | undefined;

/** The part modules the assembler calls; tests and the part briefs may pass their own. @experimental */
export interface BedrockAddonParts {
  pictures: BedrockPart;
  words: BedrockPart;
  sounds: BedrockPart;
  structures: BedrockPart;
  translate: BedrockTranslate;
}

/** Options of {@link plan} and {@link build}. @experimental */
export interface BedrockAssembleOptions {
  /** Part modules in place of the built-in ones. */
  parts?: Partial<BedrockAddonParts>;
}

/** How an element fares. @experimental */
export type BedrockElementStatus = 'goes' | 'changes' | 'left-out' | 'carried';

/** One element in the plan. @experimental */
export interface BedrockAddonPlanElement extends BedrockElementRef {
  /** Its name in words. */
  name: string;
  /** Its Bedrock identifier. */
  bedrockId: string;
  /** The part of the report it is listed under. */
  part: BedrockReportPart;
  /**
   * `goes` whole, goes with `changes`, `left-out`, or `carried` (it has nothing of its own on
   * Bedrock and goes with the elements that use it, such as a block model).
   */
  status: BedrockElementStatus;
}

/** What goes, for the card **What Bedrock gets** (ADR 0155 D12). @experimental */
export interface BedrockAddonPlan {
  /** The elements that go whole. */
  goes: readonly BedrockElementRef[];
  /** The elements that go with parts left out. */
  goesWithChanges: readonly BedrockElementRef[];
  /** Every line left out or changed, sorted. */
  leftOut: readonly BedrockLeftOut[];
  /** The record this export would write. */
  record?: BedrockAddonRecord;
  /** Every element, sorted by kind and id. */
  elements: readonly BedrockAddonPlanElement[];
  /** How many elements go (whole or with changes), by the report's part. */
  counts: Readonly<Record<BedrockReportPart, number>>;
  /** How many pictures, sound events and languages the add-on holds. */
  shared: { pictures: number; sounds: number; languages: number };
  /** The paired Bedrock version as players know it: its second and third numbers. */
  bedrockVersion: string;
  /** Notes about the packs themselves (the icon), in words. */
  notes: readonly string[];
}

/** The written add-on: its files by path and the report's text. @experimental */
export interface BedrockAddonResult {
  plan: BedrockAddonPlan;
  /**
   * The files to write, by path relative to the chosen place, sorted; `MSM Bedrock report.txt`
   * among them.
   */
  files: readonly { path: string; bytes: Uint8Array }[];
  /** `MSM Bedrock report.txt`. */
  report: string;
  record?: BedrockAddonRecord;
  /** Every file inside the packs with where it came from, sorted by pack and path. */
  origins: readonly { pack: BedrockPack; path: string; from: BedrockFileFrom }[];
  /** Problems of the export itself (`bedrock.*`), in words. */
  problems: readonly Problem[];
}
