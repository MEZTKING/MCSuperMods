/**
 * The AI helper's `minecraft_file` (ADR 0150 D11, B1232): **Start from** or **Change** one of
 * Minecraft's own files, named by its path, its id (with its kind where several files share it,
 * ADR 0156) or its name in words, run by the host as the picker runs it (`use-minecraft-files.ts`
 * and `copy-model.ts`): the catalogue of the user's own Minecraft, the file read from the user's
 * game when asked, the same items **Start from this** and **Change this in Minecraft** apply. The
 * executor adds them to the conversation's proposed changes, so they wait in the tray with
 * **See it** and **Undo** like any proposal.
 *
 * Nothing of Minecraft's reaches the model here: not the listing, not the cache, not a file's
 * text. The answer names the one file found (its name, path, id and kind), or the few files a
 * name could mean. Once the copy is in the proposed changes, the helper reads it like any element.
 *
 * @packageDocumentation
 */

import type { MinecraftFileInput } from '@msm/ai';
import type { IdSpacesLookup, Project, Reference, ResourceLocation } from '@msm/core';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import type {
  MinecraftFilesListing,
  MinecraftPathAnswer,
  VanillaNames,
} from '../../../shared/platform';
import type { ChangeItem, PendingChangeset } from '../changeset/changeset';
import {
  canStartFrom,
  loadCatalogue,
  type MinecraftFilesHost,
  NOT_SET_UP_WORDS,
  ONLY_CHANGE_WORDS,
  readOne,
  structureImporter,
  suggestedName,
} from '../components/minecraft-files/use-minecraft-files';
import { MINECRAFT_NAMESPACE, type MinecraftEntry } from '../minecraft-files/catalogue';
import {
  changeOf,
  type MinecraftChange,
  MinecraftCopyError,
  selfRewriter,
  startFrom,
} from '../minecraft-files/copy-model';

/** The reader of the user's own Minecraft (`window.msm.minecraft`, ADR 0150 D2). */
export interface MinecraftFileReader {
  listFiles?(mcVersion: string): Promise<MinecraftFilesListing | null>;
  readFiles?(mcVersion: string, paths: readonly string[]): Promise<MinecraftPathAnswer[]>;
  readNames?(targetId: string): Promise<VanillaNames | null>;
}

/** What the tool reads of the session. */
export interface MinecraftFileToolHost {
  readonly target: TargetFacts;
  /** Every registered kind (their places are learned from them, B1222). */
  readonly kinds: readonly ElementKind[];
  /** The project with the proposed changes laid over it. */
  readonly project: Project;
  /** The reader, or `null` where there is none (no preload). */
  readonly reader: MinecraftFileReader | null;
  readonly referencesForRename?: (project: Project, id: ResourceLocation) => readonly Reference[];
  readonly spaces?: IdSpacesLookup;
}

/** What the model asks for. */
export interface MinecraftFileRequest {
  readonly way: 'start_from' | 'change';
  readonly file: string;
  readonly kind?: string | undefined;
  readonly name?: string | undefined;
  readonly namespace?: string | undefined;
}

/** Why the tool cannot answer, for the executor's error codes. */
export type MinecraftFileFailure = 'not_set_up' | 'not_found' | 'ambiguous' | 'invalid';

/** A failure the model reads, with the files a name could mean. */
export class MinecraftFileUnavailable extends Error {
  override readonly name = 'MinecraftFileUnavailable';
  readonly reason: MinecraftFileFailure;
  readonly choices: readonly MinecraftFileChoice[];
  constructor(reason: MinecraftFileFailure, message: string, choices: MinecraftFileChoice[] = []) {
    super(message);
    this.reason = reason;
    this.choices = choices;
  }

  /** The executor's error code (`ToolErrorCodes`). */
  get code(): string {
    return CODES[this.reason];
  }
}

/** One file as the model sees it. */
export interface MinecraftFileChoice {
  readonly name: string;
  readonly file: string;
  readonly id: string;
  readonly kind?: string;
}

/** The proposal: the items to add, and the file they come from. */
export interface MinecraftFileProposal {
  readonly entry: MinecraftEntry;
  readonly change: MinecraftChange;
}

/** Most files an ambiguous name lists. */
export const MINECRAFT_FILE_CHOICES = 12;

/** The reserved namespace of MSM's runtime. */
const RESERVED_NAMESPACE = 'msm';

/** An entry as the model sees it. */
export function choiceOf(entry: MinecraftEntry): MinecraftFileChoice {
  return {
    name: entry.name,
    file: entry.packPath,
    id: entry.id,
    ...(entry.kindId === undefined ? {} : { kind: entry.kindId }),
  };
}

/** `path` without its last extension. */
function stem(path: string): string {
  const slash = path.lastIndexOf('/');
  const dot = path.lastIndexOf('.');
  return dot > slash ? path.slice(0, dot) : path;
}

/** Whether `entry` is at `path` (a pack path, a reader path, or a path below `minecraft/`). */
function atPath(entry: MinecraftEntry, path: string): boolean {
  const tail = `/${MINECRAFT_NAMESPACE}/${path.replace(/^\/+/, '')}`;
  return (
    entry.packPath === path ||
    entry.path === path ||
    entry.packPath.endsWith(tail) ||
    stem(entry.packPath).endsWith(tail)
  );
}

const ID = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

/** The words of a name, lower case. */
function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word !== '');
}

/**
 * The entries `file` names: by path first, then by id (and a sound event's key), then by a name
 * in words (the same name, else every word in it); `kind` narrows each step.
 */
export function entriesNamed(
  entries: readonly MinecraftEntry[],
  file: string,
  kind?: string,
): MinecraftEntry[] {
  const wanted = file.trim();
  const ofKind = (found: MinecraftEntry[]): MinecraftEntry[] =>
    kind === undefined ? found : found.filter((entry) => entry.kindId === kind);
  const steps: (() => MinecraftEntry[])[] = [
    () => (wanted.includes('/') ? entries.filter((entry) => atPath(entry, wanted)) : []),
    () =>
      ID.test(wanted)
        ? entries.filter(
            (entry) =>
              entry.id === wanted ||
              (entry.key !== undefined && `${MINECRAFT_NAMESPACE}:${entry.key}` === wanted),
          )
        : [],
    () => entries.filter((entry) => entry.name.toLowerCase() === wanted.toLowerCase()),
    () => {
      const words = wordsOf(wanted);
      if (words.length === 0) return [];
      return entries.filter((entry) => {
        const own = new Set(wordsOf(entry.name));
        return words.every((word) => own.has(word));
      });
    },
  ];
  for (const step of steps) {
    const found = ofKind(step());
    if (found.length > 0) return found;
  }
  return [];
}

/** The one entry `request` names, or why there is none. */
export function entryFor(
  entries: readonly MinecraftEntry[],
  request: Pick<MinecraftFileRequest, 'file' | 'kind'>,
): MinecraftEntry {
  const found = entriesNamed(entries, request.file, request.kind);
  if (found.length === 1) return found[0] as MinecraftEntry;
  if (found.length === 0) {
    throw new MinecraftFileUnavailable(
      'not_found',
      `No file of the user's Minecraft is ${JSON.stringify(request.file)}${
        request.kind === undefined ? '' : ` of the kind ${request.kind}`
      }. Give its path ("textures/block/stone.png"), its id or its name as the game shows it.`,
    );
  }
  throw new MinecraftFileUnavailable(
    'ambiguous',
    `${found.length} files are ${JSON.stringify(request.file)}: call again with one's file path, or its kind.`,
    found.slice(0, MINECRAFT_FILE_CHOICES).map(choiceOf),
  );
}

/** The user's own namespace a Start from goes to: the one asked for, else the project's own. */
function ownNamespace(project: Project, asked: string | undefined): string {
  if (asked !== undefined) {
    if (asked === RESERVED_NAMESPACE || asked === MINECRAFT_NAMESPACE) {
      throw new MinecraftFileUnavailable(
        'invalid',
        `A copy cannot go in the "${asked}" namespace; use the project's own.`,
      );
    }
    return asked;
  }
  const own = project.namespaces.find(
    (entry) => entry.name !== RESERVED_NAMESPACE && entry.name !== MINECRAFT_NAMESPACE,
  );
  if (own === undefined) {
    throw new MinecraftFileUnavailable(
      'invalid',
      'The project has no namespace of its own yet: give one in namespace.',
    );
  }
  return own.name;
}

/** The picker's host over the tool's (only the reading half is used). */
function filesHostOf(host: MinecraftFileToolHost, reader: MinecraftFileReader): MinecraftFilesHost {
  const mcVersion = host.target.mcVersion;
  const nothing = async (): Promise<void> => {};
  return {
    mcVersion,
    target: host.target,
    kinds: host.kinds,
    project: host.project,
    namespace: null,
    listFiles: async () => (await reader.listFiles?.(mcVersion)) ?? null,
    readFiles: async (paths) => (await reader.readFiles?.(mcVersion, paths)) ?? [],
    names: async () => (await reader.readNames?.(host.target.id)) ?? null,
    apply: nothing,
    paint: () => {},
    openSetUp: () => {},
  };
}

/**
 * The proposal of `request`: the catalogue of the user's own Minecraft, the file it names, read
 * from the user's game, and the items **Start from this** or **Change this in Minecraft** apply.
 *
 * @throws MinecraftFileUnavailable When the Minecraft folder is not set up, the file is not
 *   found or several match, or it can only be changed.
 * @throws MinecraftCopyError When the file cannot be read or copied.
 */
export async function minecraftFileProposal(
  host: MinecraftFileToolHost,
  request: MinecraftFileRequest,
): Promise<MinecraftFileProposal> {
  const reader = host.reader;
  if (reader === null || reader.listFiles === undefined || reader.readFiles === undefined) {
    throw new MinecraftFileUnavailable('not_set_up', NOT_SET_UP_WORDS);
  }
  const files = filesHostOf(host, reader);
  const loaded = await loadCatalogue(files);
  if (loaded.state !== 'ready') throw new MinecraftFileUnavailable('not_set_up', NOT_SET_UP_WORDS);
  const entry = entryFor(loaded.catalogue.entries, request);
  const read = async (path: string): Promise<Uint8Array> => {
    const bytes = await readOne(files, path);
    if (bytes === null) {
      throw new MinecraftCopyError(`${entry.name} is not in your Minecraft's files any more.`);
    }
    return bytes;
  };
  const sidecar = async (): Promise<Uint8Array | null> =>
    entry.role === 'texture' && entry.sidecar !== undefined
      ? await readOne(files, entry.sidecar)
      : null;
  const importStructure = structureImporter(host.target);
  if (request.way === 'change') {
    const needsBytes =
      entry.role !== 'language' && entry.role !== 'sound-event' && entry.how !== 'by-key';
    const [bytes, meta] = await Promise.all([
      needsBytes ? read(entry.path) : Promise.resolve(null),
      sidecar(),
    ]);
    const change = changeOf(entry, bytes, host.project, { sidecar: meta, importStructure });
    return { entry, change };
  }
  if (!canStartFrom(entry)) throw new MinecraftFileUnavailable('invalid', ONLY_CHANGE_WORDS);
  const namespace = ownNamespace(host.project, request.namespace);
  const [bytes, meta] = await Promise.all([read(entry.path), sidecar()]);
  const change = startFrom(entry, bytes, {
    namespace,
    name: request.name ?? suggestedName(entry),
    project: host.project,
    sidecar: meta,
    importStructure,
    ...(host.referencesForRename === undefined
      ? {}
      : { rewriteSelf: selfRewriter(host.referencesForRename) }),
    ...(host.spaces === undefined ? {} : { spaces: host.spaces }),
  });
  if (change === null) throw new MinecraftFileUnavailable('invalid', ONLY_CHANGE_WORDS);
  return { entry, change };
}

/** What the model reads about how the game takes the change, and what to do next. */
export function minecraftFileNote(proposal: MinecraftFileProposal, already: boolean): string {
  const { entry, change } = proposal;
  const opens = change.opens;
  const where =
    'asset' in opens
      ? `the file ${opens.asset.namespace}:${opens.asset.path}`
      : `${opens.element} (${opens.kind})`;
  if (already) {
    return `The mod already has ${where}, in the project or in your proposed changes; nothing was copied. Read it and change it with update_element.`;
  }
  if (entry.role === 'texture') {
    return `Minecraft's picture, copied as it is to ${where}: the user paints it (open it, or "Paint a picture"). You cannot draw over it.`;
  }
  if ('asset' in opens) {
    return `Minecraft's file, copied as it is to ${where}. You cannot edit it: the user does, in the app.`;
  }
  if (entry.role === 'sound-event' && change.label.startsWith('Start from')) {
    return `A new sound event "${opens.key}" in ${where} that plays Minecraft's sounds; change it with update_element.`;
  }
  if (entry.how === 'by-key' || entry.role === 'language') {
    return `${where} starts empty and the game keeps Minecraft's others: write only the ${
      entry.role === 'language' ? 'lines' : 'events'
    } you change with update_element${entry.key === undefined ? '' : ` (this one is "${entry.key}")`}.`;
  }
  if (entry.how === 'adds-to') {
    return `${where} starts empty and adds to Minecraft's: write only what you add with update_element. Taking out one of Minecraft's tag entries needs "replace": true with the whole list, which also takes out what other mods add.`;
  }
  return `${where} is a copy of Minecraft's whole file: read_element it, then change it with update_element.`;
}

/**
 * The executor's error code of each failure (`ToolErrorCodes`; kept as words here, so this lazy
 * module does not import the executor back).
 */
const CODES: Readonly<Record<MinecraftFileFailure, string>> = {
  not_set_up: 'minecraft_not_set_up',
  not_found: 'not_found',
  ambiguous: 'ambiguous',
  invalid: 'invalid_input',
};

/**
 * `minecraft_file` as the executor runs it: the proposal's items added to the conversation's
 * `changeset` (an update merged into a proposed element, as `update_element` does), and the
 * answer the model reads: the file, how the game takes it, what was proposed and what to do next.
 *
 * @throws MinecraftFileUnavailable With the failure's {@link MinecraftFileUnavailable.code} (and
 *   the choices of a shared name); a file that cannot be read or copied is `invalid`.
 */
export async function proposeMinecraftFile(
  host: MinecraftFileToolHost,
  input: MinecraftFileInput,
  changeset: PendingChangeset,
): Promise<Record<string, unknown>> {
  let proposal: MinecraftFileProposal;
  try {
    proposal = await minecraftFileProposal(host, input);
  } catch (error) {
    if (error instanceof MinecraftCopyError) {
      throw new MinecraftFileUnavailable('invalid', error.message);
    }
    throw error;
  }
  const { entry, change } = proposal;
  const added: ChangeItem[] = [];
  for (const item of change.items) {
    if (item.op === 'update' && item.elementId !== undefined && item.kind !== undefined) {
      added.push(
        changeset.proposeUpdate(item.elementId, item.kind, item.before ?? null, item.after ?? null),
      );
      continue;
    }
    const { itemId: _id, accepted: _accepted, problems: _problems, ...rest } = item;
    added.push(...changeset.add(rest));
  }
  for (const asset of change.writes) added.push(...changeset.add({ op: 'asset', asset }));
  const already = added.length === 0;
  const opens = change.opens;
  return {
    way: input.way,
    itemIds: added.map((item) => item.itemId),
    ...choiceOf(entry),
    how: entry.how,
    ...('asset' in opens
      ? { asset: `assets/${opens.asset.namespace}/${opens.asset.path}` }
      : {
          elementId: opens.element,
          kind: opens.kind,
          ...(opens.key === undefined ? {} : { key: opens.key }),
        }),
    ...(already ? { already: true } : {}),
    note: minecraftFileNote(proposal, already),
  };
}
