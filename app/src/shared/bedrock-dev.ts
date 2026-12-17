/**
 * **Test in Bedrock**'s window-facing types (ADR 0160 D5 and its amendment; B1434): what the
 * `bedrockDev:*` channels take and answer. The window gathers the add-on's request exactly as
 * Export for Bedrock does (`./bedrock-export.ts`); main builds the add-on, writes its two packs as
 * folders into Bedrock's development pack folders (`@msm/interop` `bedrock/dev-packs.ts`), opens
 * Bedrock by its registered link and, on **Put it in a Bedrock world…**, writes a closed world's
 * pack lists after a backup (`bedrock/world-packs.ts`). No path crosses from the window: a world
 * is named by the id main gave it, and the development folder is chosen in main's own dialog.
 *
 * Types only, apart from the words both sides say: the window's first paint never loads them.
 *
 * @packageDocumentation
 */

import type { Json, Problem } from '@msm/plugin-api';
import type { BedrockExportRequest } from './bedrock-export';

/** Which Bedrock the development folders belong to; `chosen` for a folder chosen in Settings. */
export type BedrockDevGame = 'release' | 'preview' | 'store-app' | 'chosen';

/** Where Test in Bedrock writes, as Settings > **Bedrock** shows it. */
export interface BedrockDevFolderView {
  /**
   * `found`: a Bedrock on this computer; `chosen`: the folder chosen in Settings; `update-bedrock`:
   * only the Store app's old game, which cannot load the add-on; `none`: nothing found or chosen;
   * `not-windows`: Bedrock's own folders are on Windows only (the door is Export for Bedrock…).
   */
  kind: 'found' | 'chosen' | 'update-bedrock' | 'none' | 'not-windows';
  game: BedrockDevGame | null;
  /** The `com.mojang` folder (or the chosen one) to show; `null` when there is none. */
  folder: string | null;
  /** One plain sentence on what this means. */
  message: string;
}

/** What `bedrockDev:status` answers. */
export interface BedrockDevStatus {
  /** Whether this computer runs Windows, where Test in Bedrock works. */
  windows: boolean;
  folder: BedrockDevFolderView;
}

/** Why a `bedrockDev:*` call wrote nothing. */
export type BedrockDevFailureCode =
  /** Test in Bedrock works on Windows only. */
  | 'not-windows'
  /** Only the Store app's old Bedrock is on this computer. */
  | 'update-bedrock'
  /** No Bedrock found and no folder chosen. */
  | 'no-folder'
  /** The project's target has no Bedrock facts. */
  | 'no-facts'
  /** No project is open in this window's main side. */
  | 'no-project'
  /** The add-on would be larger than MCSuperMods writes. */
  | 'too-large'
  /** The add-on could not be made. */
  | 'failed'
  /** The packs or the lists could not be written. */
  | 'write-failed'
  /** Bedrock has the world open. */
  | 'open'
  /** A world's pack list is not a list MCSuperMods can read. */
  | 'bad-list'
  /** The world is not known any more (list the worlds again). */
  | 'unknown-world'
  /** The window closed the folder dialog. */
  | 'cancelled';

/** A refusal in one plain sentence. */
export interface BedrockDevFailure {
  ok: false;
  code: BedrockDevFailureCode;
  message: string;
}

/** A pack written into a development folder, by its folder's name (no path). */
export interface BedrockDevPackView {
  role: 'behaviour' | 'resources';
  name: string;
}

/** What `bedrockDev:test`, `reload` and `putInWorld` answer after writing the packs. */
export interface BedrockDevWritten {
  ok: true;
  packs: BedrockDevPackView[];
  /** The add-on record to keep in the project's settings (`msm.bedrock`), as the export's. */
  recordJson: Json;
  /** The first Test in Bedrock on this computer: the window says how to switch the packs on. */
  firstTime: boolean;
  /** Whether Bedrock was asked to open (Test in Bedrock only). */
  opened: boolean;
  problems: Problem[];
}

/** One Bedrock world, named as the game names it. */
export interface BedrockDevWorld {
  /** The id main gave it for this listing. */
  id: string;
  name: string;
  game: 'release' | 'preview';
}

/** What `bedrockDev:worlds` answers. */
export type BedrockDevWorldsAnswer = { ok: true; worlds: BedrockDevWorld[] } | BedrockDevFailure;

/** What `bedrockDev:putInWorld` answers. */
export type BedrockDevPutAnswer =
  | (BedrockDevWritten & {
      /** The world's name. */
      world: string;
      /** The lists written (none when the world already had the packs). */
      lists: string[];
      /** A sentence when the lock could not tell whether the world is open. */
      notice?: string;
    })
  | BedrockDevFailure;

/** What `bedrockDev:test` and `reload` answer. */
export type BedrockDevWriteAnswer = BedrockDevWritten | BedrockDevFailure;

/** What `bedrockDev:chooseFolder` and `useFoundFolder` answer. */
export type BedrockDevFolderAnswer = ({ ok: true } & BedrockDevStatus) | BedrockDevFailure;

/** The `bedrockDev:*` channels, as the preload gives them to the window. */
export interface BedrockDevPlatform {
  /** Whether this is Windows and where Test in Bedrock writes. */
  status(): Promise<BedrockDevStatus>;
  /** Builds the add-on, writes both packs into the development folders and opens Bedrock. */
  test(request: BedrockExportRequest): Promise<BedrockDevWriteAnswer>;
  /** Writes both packs again; Bedrock is not opened. */
  reload(request: BedrockExportRequest): Promise<BedrockDevWriteAnswer>;
  /** The computer's Bedrock worlds by name. */
  worlds(): Promise<BedrockDevWorldsAnswer>;
  /** Writes both packs, then switches them on in a closed world (a backup of its lists first). */
  putInWorld(request: BedrockExportRequest & { worldId: string }): Promise<BedrockDevPutAnswer>;
  /** Main's folder dialog: the folder Test in Bedrock writes to from now on. */
  chooseFolder(): Promise<BedrockDevFolderAnswer>;
  /** Forgets the chosen folder: the one found is used again. */
  useFoundFolder(): Promise<BedrockDevFolderAnswer>;
}

/** The registered link that opens Bedrock, and Preview's (B1426 BPQ7; verify at implementation). */
export const BEDROCK_LINKS = { release: 'minecraft://', preview: 'minecraft-preview://' } as const;

/** Reload's words (ADR 0160 D5 and its amendment). */
export const BEDROCK_RELOAD_WORDS = [
  'Leave the world and open it again in Bedrock.',
  'If it does not change, close Bedrock and open it again.',
] as const;

/** The most worlds one listing names. */
export const BEDROCK_DEV_WORLDS_MAX = 1000;
