/**
 * Export for Bedrock's window-facing types (ADR 0155 D8, D9, D12; B1311): what the
 * `bedrockExport:*` channels take and answer. The window gathers each element's Bedrock lowering
 * (the plugins live there), names the project's pictures and sounds by their paths and passes the
 * add-on record kept in the project's settings; main loads the add-on facts and the measured
 * tables through the target's hooks, reads the named files from the open project's folder, runs
 * the assembler (`@msm/exporters/bedrock-addon`), asks where to save and writes the files. No
 * path crosses from the window to main, and no answer holds one: a written add-on is named by
 * the id main gave it.
 *
 * Types only, apart from the limits and two constants: the window's first paint never loads the
 * exporter.
 *
 * @packageDocumentation
 */

import type {
  BedrockAddonElement,
  BedrockAddonOutput,
  BedrockAddonPlan,
  BedrockAddonPlanElement,
  BedrockAddonRecord,
  BedrockElementRef,
  BedrockElementStatus,
} from '@msm/exporters/bedrock-addon';
import type {
  BedrockAddonFacts,
  BedrockLeftOut,
  BedrockPack,
  Json,
  Problem,
} from '@msm/plugin-api';

/**
 * The settings key the add-on record is kept under: the exporter's `BEDROCK_RECORD_SETTING`,
 * here so the window can write the record without loading the exporter (a test keeps them equal).
 */
export const BEDROCK_EXPORT_RECORD_SETTING = 'msm.bedrock';

/**
 * The sentence for an element of a third-party plugin's kind. Third-party plugins run in their
 * sandbox and their `lowerBedrock` is not called yet, so the window sends such an element with
 * this sentence and no lowering, and it is left out by name.
 */
export const BEDROCK_EXPORT_PLUGIN_KIND_LEFT_OUT =
  "Things made by another plugin's kinds do not go to Bedrock yet.";

/** The most elements one request carries. */
export const BEDROCK_EXPORT_ELEMENTS_MAX = 20_000;

/** The most files, shared entries or left-out lines one element's lowering carries. */
export const BEDROCK_EXPORT_LOWERING_ITEMS_MAX = 10_000;

/** The most project files (pictures, their animations, sounds) one request names. */
export const BEDROCK_EXPORT_ASSETS_MAX = 20_000;

/** The largest project file main reads for an add-on. */
export const BEDROCK_EXPORT_ASSET_MAX_BYTES = 32 * 1024 * 1024;

/** The most bytes of project files main reads for one add-on. */
export const BEDROCK_EXPORT_ASSETS_MAX_BYTES = 512 * 1024 * 1024;

/** The most bytes one add-on writes in all. */
export const BEDROCK_EXPORT_OUTPUT_MAX_BYTES = 1024 * 1024 * 1024;

/** The most JSON values (numbers, strings, entries) one request carries outside byte arrays. */
export const BEDROCK_EXPORT_JSON_NODES_MAX = 8_000_000;

/** The most positions of one structure job (Bedrock's largest structure is 64 by 384 by 64). */
export const BEDROCK_EXPORT_STRUCTURE_POSITIONS_MAX = 16 * 1024 * 1024;

/** The most bytes of files one preview answer carries; files past it come with their size only. */
export const BEDROCK_EXPORT_PREVIEW_MAX_BYTES = 16 * 1024 * 1024;

/** How many written add-ons main remembers for **Show in folder** and **Open in Minecraft**. */
export const BEDROCK_EXPORT_KEPT_MAX = 20;

/** What the window sends for a plan, a build or a preview. */
export interface BedrockExportRequest {
  /** The project's target, by its id. */
  targetId: string;
  /** The project's name, which names the packs and the files. */
  projectName: string;
  /** The pack settings' description. */
  description: string;
  /** The pack settings' credit, when it has one. */
  authors?: string[];
  /** Every element as the window gathered it: its lowering, or the sentence why it has none. */
  elements: BedrockAddonElement[];
  /**
   * The project's pictures and sounds the add-on may carry, by their paths in the project folder
   * (`assets/<ns>/textures/block/ruby_block.png`); main reads them from the open project, with
   * the `.mcmeta` beside each picture when there is one. A path that is not there is left out.
   */
  assets: string[];
  /** The project's pack picture (`assets/<ns>/pack.png`), when it has one. */
  packPicture?: string;
  /** `settings['msm.bedrock']` as the project keeps it; absent before the first export. */
  record?: Json;
  /** One `.mcaddon` (the default), two `.mcpack` files or two folders. */
  output: BedrockAddonOutput;
  /** **New UUIDs** (More options). */
  newUuids?: boolean;
  /**
   * The UUIDs a new record takes (the first export, or **New UUIDs**): the plan's
   * `record.uuids`, so what the card showed is what the export writes.
   */
  uuids?: BedrockAddonRecord['uuids'];
  /** The version the user set under More options; otherwise the record's patch goes up by one. */
  version?: [number, number, number];
}

/** A preview of one element (the On Bedrock tab): the whole project, to resolve its references. */
export interface BedrockExportPreviewRequest extends BedrockExportRequest {
  /** The element shown. */
  element: BedrockElementRef;
}

/** Why a channel could not do what was asked. */
export type BedrockExportFailureCode =
  /** The window closed the save dialog: nothing was written. */
  | 'cancelled'
  /** The project's target has no Bedrock facts. */
  | 'no-facts'
  /** No project is open in this window's main side. */
  | 'no-project'
  /** The add-on would be larger than MCSuperMods writes, or a project file is too large. */
  | 'too-large'
  /** A folder of that name is already there and is not an earlier export of this add-on. */
  | 'exists'
  /** A file could not be written. */
  | 'write-failed'
  /** The written add-on is not known any more (another export, or MCSuperMods restarted). */
  | 'unknown-export'
  /** **Open in Minecraft** needs Windows. */
  | 'not-windows'
  /** **Open in Minecraft** opens a `.mcaddon` only. */
  | 'not-an-addon'
  /** The system could not open the file. */
  | 'open-failed'
  /** Anything else, said in words. */
  | 'failed';

/** A refusal, in words, with no path. */
export interface BedrockExportFailure {
  ok: false;
  code: BedrockExportFailureCode;
  message: string;
}

/** The add-on facts of a target, for the window's lowerings. */
export type BedrockExportFactsAnswer =
  | { ok: true; facts: BedrockAddonFacts }
  | BedrockExportFailure;

/** What the card **What Bedrock gets** shows. */
export type BedrockExportPlanAnswer =
  | {
      ok: true;
      /** What goes, what goes with changes, what is left out, the version and the notes. */
      plan: BedrockAddonPlan;
    }
  | BedrockExportFailure;

/** One file or folder written next to the others, by its own name. */
export interface BedrockExportWrittenFile {
  name: string;
  /** Its size in bytes (a folder's: every file in it). */
  bytes: number;
}

/** A written add-on. */
export interface BedrockExportBuildSuccess {
  ok: true;
  /** Names the add-on for **Show in folder** and **Open in Minecraft**. */
  exportId: string;
  output: BedrockAddonOutput;
  /** What was written, `MSM Bedrock report.txt` among them, sorted. */
  written: BedrockExportWrittenFile[];
  /** The report's text. */
  report: string;
  plan: BedrockAddonPlan;
  /** The record this export wrote. */
  record: BedrockAddonRecord;
  /**
   * The record as the project keeps it: the window writes it to
   * `settings[BEDROCK_EXPORT_RECORD_SETTING]` (an export is not an undo step) and saves.
   */
  recordJson: Json;
  /** Whether **Open in Minecraft** can open it: a `.mcaddon`, on Windows. */
  canOpenInMinecraft: boolean;
  problems: Problem[];
}

/** The answer of a build. */
export type BedrockExportBuildAnswer = BedrockExportBuildSuccess | BedrockExportFailure;

/** One file of an element in the preview: its text, or its bytes, or only its size. */
export type BedrockExportPreviewFile =
  | { pack: BedrockPack; path: string; text: string }
  | { pack: BedrockPack; path: string; bytes: Uint8Array }
  | { pack: BedrockPack; path: string; size: number };

/** One element's Bedrock answer (the On Bedrock tab, B1313). */
export type BedrockExportPreviewAnswer =
  | {
      ok: true;
      /** The element as the plan lists it; `null` when the request does not hold it. */
      element: BedrockAddonPlanElement | null;
      /** The files it writes, sorted by pack and path. */
      files: BedrockExportPreviewFile[];
      /** Its lines of what is left out or changed. */
      leftOut: BedrockLeftOut[];
    }
  | BedrockExportFailure;

/**
 * One line of what Bedrock leaves out or changes of an element, as the project's plan lists it
 * under the element (ADR 0160 D3): the line without its element, with `at` (where in the
 * element's data) or `section` when the lowering gives them.
 */
export type BedrockProjectLine = Omit<BedrockLeftOut, 'element'>;

/** One element in the project's plan (ADR 0160 D3, B1432). */
export interface BedrockProjectPlanElement extends BedrockElementRef {
  /** Its Bedrock identifier. */
  bedrockId: string;
  /** `goes` whole, goes with `changes`, `left-out`, or `carried` with the things that use it. */
  status: BedrockElementStatus;
  /** Its lines of what is left out or changed, in the plan's order. */
  lines: BedrockProjectLine[];
}

/** How many elements go, go with changes, are left out and go with others. */
export interface BedrockProjectPlanCounts {
  goes: number;
  changes: number;
  leftOut: number;
  carried: number;
}

/**
 * The whole project's Bedrock plan for the editor (ADR 0160 D3, D7; B1432): the export's own
 * `plan`, run in main over the project as the window gathered it, said by element. The status
 * bar's count, the field notes, Things to fix and the element list's badge read it.
 */
export interface BedrockProjectPlan {
  counts: BedrockProjectPlanCounts;
  /** Every element the plan lists, sorted by kind and id. */
  elements: BedrockProjectPlanElement[];
  /** The lines about Bedrock identifiers (`identifier-changed`, `identifier-clash`). */
  identifiers: BedrockLeftOut[];
  /** Lines of no element the plan lists (the add-on's own). */
  others: BedrockLeftOut[];
  /** The paired Bedrock version as players know it. */
  bedrockVersion: string;
  /** Notes about the packs themselves, in words. */
  notes: string[];
  /** How long main took: the project's files read (cached) and the plan, in milliseconds. */
  ms: number;
}

/** The answer of `bedrockExport:projectPlan`. */
export type BedrockProjectPlanAnswer =
  | { ok: true; plan: BedrockProjectPlan }
  | BedrockExportFailure;

/** The answer of **Show in folder** and **Open in Minecraft**. */
export type BedrockExportOpenAnswer = { ok: true } | BedrockExportFailure;

/** The `bedrockExport:*` channels as the window sees them. */
export interface BedrockExportPlatform {
  /** The add-on facts of a target, for the window's Bedrock lowerings. */
  facts(request: { targetId: string }): Promise<BedrockExportFactsAnswer>;
  /** What the add-on would hold, without writing anything. */
  plan(request: BedrockExportRequest): Promise<BedrockExportPlanAnswer>;
  /** Builds the add-on, asks where to save it, and writes it with the report beside it. */
  build(request: BedrockExportRequest): Promise<BedrockExportBuildAnswer>;
  /** One element's Bedrock files and lines, nothing written. */
  previewElement(request: BedrockExportPreviewRequest): Promise<BedrockExportPreviewAnswer>;
  /** Opens a written `.mcaddon` with the system (Windows: Minecraft imports it). */
  openInMinecraft(request: { exportId: string }): Promise<BedrockExportOpenAnswer>;
  /** Shows a written add-on in the system's file manager. */
  showInFolder(request: { exportId: string }): Promise<BedrockExportOpenAnswer>;
  /**
   * The whole project's plan for the editor of a Bedrock or Both project (ADR 0160 D3; B1432):
   * the export's `plan` said by element, the project's pictures and sounds read through main's
   * cache. Absent in a window without it. Nothing is written.
   */
  projectPlan?(request: BedrockExportRequest): Promise<BedrockProjectPlanAnswer>;
}
