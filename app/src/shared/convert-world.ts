/**
 * Convert a world (ADR 0146 D1, D8 as amended by A2 to A6): what the `convertWorld:*` channels
 * carry between the window and main. Main does every step (the backup, the copy, the converter's
 * process, the game's own upgrade, the counts and the report); the window only asks, shows the
 * plan and the progress, and opens the result. Paths of the user's worlds never come from the
 * window: a world, a destination and a plan are named by the ids main gave them.
 *
 * @packageDocumentation
 */

/** The most sources one listing carries. */
export const CONVERT_WORLD_SOURCES_MAX = 500;
/** The most destinations one listing carries. */
export const CONVERT_WORLD_DESTINATIONS_MAX = 100;
/** The most routes a plan offers. */
export const CONVERT_WORLD_ROUTES_MAX = 200;
/** The most players a plan lists. */
export const CONVERT_WORLD_PLAYERS_MAX = 500;
/** The most mapping rows a plan lists. */
export const CONVERT_WORLD_MAPPING_MAX = 2000;
/** The most of the open project's blocks a plan request may carry. */
export const CONVERT_WORLD_PROJECT_BLOCKS_MAX = 2000;
/** The longest id, name or path a message carries. */
export const CONVERT_WORLD_TEXT_MAX = 4096;
/** The longest report text, in characters. */
export const CONVERT_WORLD_REPORT_MAX = 2 * 1024 * 1024;
/** The most console lines a failed run keeps. */
export const CONVERT_WORLD_LAST_LINES_MAX = 40;
/** The most progress events a second the window is sent (A5: bounded). */
export const CONVERT_WORLD_PROGRESS_PER_SECOND = 10;

/** An edition of the game. */
export type ConvertWorldEdition = 'java' | 'bedrock';

/** Where a source was found. */
export type ConvertWorldSourceKind = 'game' | 'bedrock' | 'folder' | 'mcworld';

/** One world the dialog may offer as **From**. */
export interface ConvertWorldSource {
  /** Main's id for it; nothing else names a source. */
  id: string;
  /** The world's name. */
  name: string;
  edition: ConvertWorldEdition;
  kind: ConvertWorldSourceKind;
  /** Where it is, in words: a game folder's name, a Bedrock install, a chosen folder or file. */
  place: string;
  /** The version that last saved it, as the dialog shows it, or `null` when unknown. */
  version: string | null;
  /** When it was last played (ISO 8601), or `null`. */
  lastPlayed: string | null;
}

/** One place the dialog may offer as **Where**. */
export interface ConvertWorldDestination {
  id: string;
  /**
   * A game folder's `saves/`, a folder Bedrock keeps its worlds in, or a folder or `.mcworld`
   * file the user chose for a plan (kept, so a later plan names it by its id).
   */
  kind: 'saves' | 'bedrock' | 'folder' | 'mcworld';
  /** The edition of the worlds it takes; `null` for a chosen folder, which takes either. */
  edition: ConvertWorldEdition | null;
  /** Its name, in words. */
  name: string;
}

/** The converter the app downloads on first use, for the dialog and About > Licences. */
export interface ConvertWorldConverter {
  name: string;
  /** The pinned release's tag. */
  tag: string;
  licence: string;
  /** The licence's copyright line. */
  copyright: string;
  /** Whether the pinned jar is already in the download cache. */
  downloaded: boolean;
}

/** What `listSources` answers. */
export interface ConvertWorldSources {
  sources: ConvertWorldSource[];
  destinations: ConvertWorldDestination[];
  converter: ConvertWorldConverter | null;
  /** The source the request's `choose` just added, or `null` (nothing chosen, or not a world). */
  chosen: string | null;
  /** Why the chosen folder or file is not a world MSM can convert, when it is not. */
  chosenProblem: string | null;
}

/** What `listSources` may be asked: with `choose`, a folder or file dialog first. */
export interface ConvertWorldListRequest {
  choose?: 'folder' | 'mcworld';
}

/** How a route goes. */
export type ConvertWorldHow = 'converter' | 'game' | 'converter-and-game';

/** One **To** a plan offers. */
export interface ConvertWorldRoute {
  /** Main's id for it. */
  id: string;
  edition: ConvertWorldEdition;
  /** As the dialog shows it: the edition, then the version name. */
  name: string;
  how: ConvertWorldHow;
  /** An older version: the dialog puts it under **More options**. */
  older: boolean;
  /** The route chosen when the request names none. */
  default: boolean;
  /** A sentence the dialog shows beside it, or `null`. */
  note: string | null;
}

/** Where the new world goes, as the request names it. */
export type ConvertWorldWhereRequest =
  | { kind: 'destination'; destination: string }
  /** A folder dialog opens at the plan step. */
  | { kind: 'folder' }
  /** A save dialog for a `.mcworld` file opens at the plan step. */
  | { kind: 'mcworld' };

/** One of the open project's blocks, for the mapping (A4: its look, else a stand-in). */
export interface ConvertWorldProjectBlock {
  /** The block's id, `namespace:name`. */
  id: string;
  /** The vanilla block it looks like, `minecraft:name`, or `null`. */
  look: string | null;
}

/** What `plan` is asked. Nothing is written. */
export interface ConvertWorldPlanRequest {
  source: string;
  /** A route id of an earlier plan; the default route when left out. */
  route?: string;
  where?: ConvertWorldWhereRequest;
  /** The UUID of the player who is "you", for a world that names none. */
  player?: string;
  projectBlocks?: ConvertWorldProjectBlock[];
}

/** A player file of a Java world. */
export interface ConvertWorldPlayer {
  uuid: string;
  name: string | null;
  lastPlayed: string | null;
}

/** A block a run replaces, in words and ids. */
export interface ConvertWorldMappingRow {
  from: string;
  to: string;
  /** How many of it the source holds (over the counted chunks). */
  count: number;
  /** Why: the open project's block, a block the format lacks, or a mod MSM does not know. */
  reason: 'project' | 'stand-in' | 'unknown-mod' | 'property';
}

/** A line of the panel **What will not come along**. */
export interface ConvertWorldLine {
  key: string;
  text: string;
  count?: number;
}

/** Why a plan or a start was refused. */
export type ConvertWorldRefusalCode =
  | 'unknown-source'
  | 'not-a-world'
  | 'world-open'
  | 'unsupported-version'
  | 'no-java'
  | 'no-space'
  | 'no-where'
  | 'no-route'
  | 'needs-player'
  | 'eula-needed'
  | 'busy'
  | 'cancelled'
  | 'unknown-plan'
  | 'failed';

/** A refusal in plain words. */
export interface ConvertWorldRefusal {
  ok: false;
  code: ConvertWorldRefusalCode;
  message: string;
}

/** What `plan` answers: what a run would do. */
export interface ConvertWorldPlan {
  /** The id `start` takes. */
  id: string;
  source: { id: string; name: string; edition: ConvertWorldEdition; version: string | null };
  routes: ConvertWorldRoute[];
  /** The route planned. */
  route: string;
  /** The converter's runs (two to Bedrock with a mapping, none for the game's own upgrade). */
  runs: number;
  /** Whether the game's own server opens the result once. */
  upgrade: boolean;
  /**
   * Where the new world goes; `null` until one is chosen. `destination` is its id, for the
   * next plan's `where`.
   */
  where: {
    destination: string;
    kind: 'saves' | 'bedrock' | 'folder' | 'mcworld';
    name: string;
    path: string;
  } | null;
  resultName: string;
  /** The world's player files (A3), newest first. */
  players: ConvertWorldPlayer[];
  /** Whether the dialog must ask **Which player is you?** before a run. */
  needsPlayer: boolean;
  /** The player that is carried: the local player, the one chosen, or `null`. */
  player: string | null;
  space: { worldBytes: number; neededBytes: number; freeBytes: number | null };
  /** The converter's heap, and whether the world may be too large for this computer. */
  heap: { megabytes: number; mayBeTooLarge: boolean } | null;
  mapping: ConvertWorldMappingRow[];
  /** **What will not come along** (A3), mobs first. */
  willNotComeAlong: ConvertWorldLine[];
  /** The sentences the dialog says before the run (the target's, the heap's). */
  notes: string[];
  /** The game's own server needs the Minecraft EULA accepted before the run. */
  eulaNeeded: boolean;
  /** Whether the converter is downloaded at the start of the run. */
  downloadsConverter: boolean;
  /** What stops **Convert** for now (no Java, no space, no player chosen, no **Where**). */
  problems: { code: ConvertWorldRefusalCode; message: string }[];
  canStart: boolean;
}

/** `plan`'s answer. */
export type ConvertWorldPlanAnswer = { ok: true; plan: ConvertWorldPlan } | ConvertWorldRefusal;

/** What `start` is asked. */
export interface ConvertWorldStartRequest {
  plan: string;
  /** The user's acceptance of the Minecraft EULA, for a route through the game's own server. */
  eula?: { accepted: true; at: string };
}

/** `start`'s answer: the run goes on in main; its progress comes as events. */
export type ConvertWorldStartAnswer = { ok: true; run: string } | ConvertWorldRefusal;

/** The steps of a run, in order. */
export const CONVERT_WORLD_STEPS = [
  'surveying',
  'checking',
  'downloading',
  'backing-up',
  'copying',
  'converting',
  'packing',
  'upgrading',
  'counting',
  'reporting',
  'placing',
  'done',
  'failed',
  'cancelled',
] as const;

/** A step of a run (or of a plan's survey). */
export type ConvertWorldStep = (typeof CONVERT_WORLD_STEPS)[number];

/** One progress event: at most ten a second, and one at least every two seconds while it goes. */
export interface ConvertWorldProgress {
  /** The run's id, or the source's id while a plan counts the world (its survey). */
  id: string;
  step: ConvertWorldStep;
  /** The step's name in words. */
  message: string;
  /** The figure as given (the converter's is not time), or `null`. */
  percent: number | null;
  /** The converter run of the plan's runs (1 based), or `null` outside them. */
  run: number | null;
  /** Milliseconds since the run started. */
  elapsedMs: number;
  /** Milliseconds since the converter or the server last printed anything. */
  quietMs: number;
  /** Goes up with every heartbeat: the **still working** sign. */
  beat: number;
}

/** What `report` answers about a run. */
export type ConvertWorldReport =
  | { state: 'running'; progress: ConvertWorldProgress | null }
  | {
      state: 'done';
      /** The new world: its folder, or the `.mcworld` file. */
      result: { name: string; path: string; kind: 'folder' | 'mcworld' };
      /** The report's text, as written into the result. */
      text: string;
      /** The report as data, `@msm/interop`'s `ReportSummary`. */
      summary: unknown;
      /** The backup's file, or `null` when the source is a `.mcworld` file (only read). */
      backup: string | null;
    }
  | {
      state: 'failed' | 'cancelled';
      code: ConvertWorldRefusalCode;
      message: string;
      /** The last lines the converter or the server printed. */
      lastLines: string[];
    };

/** The channels' surface, as the preload gives it to the window. */
export interface ConvertWorldPlatform {
  listSources(request?: ConvertWorldListRequest): Promise<ConvertWorldSources>;
  plan(request: ConvertWorldPlanRequest): Promise<ConvertWorldPlanAnswer>;
  start(request: ConvertWorldStartRequest): Promise<ConvertWorldStartAnswer>;
  /** The latest progress of a run or a plan's survey, or `null`. */
  progress(request: { id: string }): Promise<ConvertWorldProgress | null>;
  /** Stops a run or a plan's survey; the half-made output and the scratch folder are removed. */
  cancel(request: { id: string }): Promise<{ ok: boolean }>;
  report(request: { run: string }): Promise<ConvertWorldReport>;
  /** Opens the new world's folder (or shows the `.mcworld` file), or the report. */
  openResult(request: { run: string; what: 'folder' | 'report' }): Promise<{ ok: boolean }>;
  /** Progress events; returns the function that stops listening. */
  onProgress(listener: (progress: ConvertWorldProgress) => void): () => void;
}
