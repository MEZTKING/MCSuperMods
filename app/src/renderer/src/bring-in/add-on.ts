/**
 * Changing a mod without changing its jar (ADR 0151 D11; B1252): the add-on. **Change this mod**
 * makes a mod of the user's own whose base is the original mod (its file pinned on Modrinth, or
 * the copy in `original/`), read in place through main's bring-in process as ADR 0150 reads
 * Minecraft's jar. ADR 0150's picker, copy model, banner, Compare and Put back take a base:
 * **Change this in <mod>** writes at the mod's own path in its namespace, the banner says **This
 * changes <mod> itself**, **Compare with <mod>'s** reads the mod's file when asked, and **Put
 * <mod>'s back** takes the change out. The mod's jar is never changed (reserve B1258).
 *
 * How the game takes the add-on's files was measured by the spike B1247 on both targets: a
 * world's data pack and a selected resource pack sit above every mod (G1, G2), a block state is
 * merged variant by variant (so a change writes the whole file, and Put back removes it), tags
 * and language files merge (G3, G4), and world generation changes reach a world made with the
 * pack or the next start of one (G1). Play therefore installs the mod as a modpack's extra mod
 * and puts the add-on's files in the mod's namespaces into the test world's data pack and the dev
 * resource pack (`main/platform/play.ts`), and Export writes the add-on's two packs.
 *
 * Pure but for the injected bring-in service and session; nothing of the mod's code is read
 * (D10): the add-on reads only the mod's `assets/` and `data/` files, one at a time, on the
 * user's pick.
 *
 * @packageDocumentation
 */

import {
  createEmptyProject,
  type ElementKindRegistry,
  LOADERS_SETTING,
  type Project,
  type ProjectLoader,
  projectFilesOf,
} from '@msm/core';
import type { ModDependency, ModMeta } from '@msm/interop';
import type { TargetFacts } from '@msm/plugin-api';
import type {
  BringInOpened,
  BringInPlanFile,
  BringInPlatform,
  BringInReadAnswer,
} from '../../../shared/bring-in';
import type { MinecraftListing } from '../minecraft-files/catalogue';
import { namespaceFromFolderName } from '../session/element-defaults';
import type { OpenOutcome } from '../session/project-session';
import { ADD_ON_SETTING, type AddOn } from './add-on-play';
import {
  originalCopyPath,
  SOURCE_SETTING,
  type SourceBase,
  type SourceRecord,
  sourceRecordJson,
} from './source-record';
import { broughtInLoaders, newModFolderName } from './write';

export {
  ADD_ON_SETTING,
  type AddOn,
  addOnOf,
  playAddOnOf,
  type ReadProjectFile,
} from './add-on-play';

/** The words of an add-on's buttons and lines, with the mod's name in them. */
export interface AddOnWords {
  readonly change: string;
  readonly banner: string;
  readonly compare: string;
  readonly putBack: string;
  readonly group: string;
  readonly changeThisMod: string;
}

/** The button on a brought-in mod's page and on the review of a mod. */
export const CHANGE_THIS_MOD = 'Change this mod';

/** The words of an add-on of `name`. */
export function addOnWords(name: string): AddOnWords {
  return {
    change: `Change this in ${name}`,
    banner: `This changes ${name} itself`,
    compare: `Compare with ${name}'s`,
    putBack: `Put ${name}'s back`,
    group: `Changes to ${name}`,
    changeThisMod: CHANGE_THIS_MOD,
  };
}

/** The line about world generation (B1247 G1), shown on the add-on's page. */
export const ADD_ON_NEW_LAND_LINE =
  'A change to how land is made reaches only a world made with your add-on, or the next start of a world already made.';

/** The line that says what the add-on is (shown with the mod's name and version). */
export function addOnLine(addOn: Pick<AddOn, 'name' | 'record'>): string {
  const version = addOn.record.version === undefined ? '' : ` ${addOn.record.version}`;
  return `Your add-on changes ${addOn.name}${version} from above it: ${addOn.name}'s own file is never changed. Play puts ${addOn.name} in the game with your changes, and Export writes your changes as a data pack and a resource pack for ${addOn.name}${version}.`;
}

/**
 * A mod's own namespaces from its files: every namespace under `assets/` and `data/` but
 * Minecraft's (a mod's files there change Minecraft, which **Change something in Minecraft**
 * covers). Nested archives are never opened, so their files are not counted.
 */
export function modNamespacesOf(entries: readonly { path: string; nested?: boolean }[]): string[] {
  const out = new Set<string>();
  for (const entry of entries) {
    if (entry.nested === true) continue;
    const match = /^(?:assets|data)\/([a-z0-9_.-]{1,64})\/./.exec(entry.path);
    if (match !== null && match[1] !== 'minecraft') out.add(match[1] as string);
  }
  return [...out].sort();
}

/**
 * The listing of the mod's files in `namespaces`, in the shape of Minecraft's (B1221), so ADR
 * 0150's catalogue places them (`minecraftCatalogue` with `namespaces`). Files larger than the
 * reader reads and nested archives are left out.
 */
export function baseListingOf(
  opened: Pick<BringInOpened, 'entries'>,
  namespaces: readonly string[],
  version: string,
): MinecraftListing {
  const prefixes = namespaces.flatMap((name) => [`assets/${name}/`, `data/${name}/`]);
  return {
    version,
    jar: opened.entries
      .filter(
        (entry) =>
          !entry.nested &&
          !entry.tooLarge &&
          entry.kind !== 'class' &&
          prefixes.some((prefix) => entry.path.startsWith(prefix)),
      )
      .map((entry) => ({ path: entry.path, size: entry.size }))
      .sort((a, b) => a.path.localeCompare(b.path)),
    store: [],
  };
}

/**
 * The mods the mod needs that Play does not put in (the game, its loader, Java and Fabric API
 * are; NeoForge for a NeoForge mod, ADR 0159 D7).
 */
export function requiredModsOf(meta: Pick<ModMeta, 'depends'> | undefined): ModDependency[] {
  const given = new Set([
    'minecraft',
    'java',
    'fabricloader',
    'fabric-loader',
    'fabric-api',
    'fabric',
    'quilt_loader',
    'neoforge',
  ]);
  return (meta?.depends ?? []).filter((dependency) => !given.has(dependency.id));
}

/** What {@link addOnProject} makes. */
export interface AddOnProjectInput {
  /** The record of the mod brought in (its credit and licence go with the add-on). */
  readonly mod: SourceRecord;
  /** Where Play gets the mod. */
  readonly base: SourceBase;
  readonly namespaces: readonly string[];
  /** The add-on's folder name; its own namespace is made from it. */
  readonly folderName: string;
  readonly targetId: string;
  readonly plugins: readonly string[];
  readonly registry: ElementKindRegistry;
  /**
   * The add-on's loaders (`settings['msm.loaders']`, ADR 0159 D7): NeoForge for a NeoForge mod,
   * so Play puts the mod and its changed copy in a NeoForge instance; absent: Fabric's.
   */
  readonly loaders?: readonly ProjectLoader[];
  readonly now?: () => string;
}

/** The add-on's name: "<mod> changes". */
export function addOnName(modName: string): string {
  return `${modName} changes`;
}

/**
 * The new add-on as core's save writes it: no elements yet, its own namespace and the mod's
 * namespaces, the source record of the mod with `base` (credit, licence and where Play gets the
 * mod), and `settings['msm.addOn']`.
 */
export function addOnProject(input: AddOnProjectInput): {
  project: Project;
  files: BringInPlanFile[];
} {
  const now = input.now ?? (() => new Date().toISOString());
  const project = createEmptyProject(addOnName(input.mod.name), {
    targets: [input.targetId],
    plugins: [...input.plugins],
  });
  const record: SourceRecord = { ...input.mod, base: input.base, broughtIn: now() };
  project.settings = {
    [SOURCE_SETTING]: [sourceRecordJson(record)],
    [ADD_ON_SETTING]: { namespaces: [...input.namespaces].sort() },
    ...(input.loaders === undefined ? {} : { [LOADERS_SETTING]: [...input.loaders] }),
  };
  const own = namespaceFromFolderName(input.folderName);
  project.namespaces = [...new Set([own, ...input.namespaces])]
    .sort()
    .map((name) => ({ name, elements: [], assets: [] }));
  const decoder = new TextDecoder();
  const files = [...projectFilesOf(project, input.registry)].map(([path, bytes]) => ({
    path,
    text: decoder.decode(bytes),
  }));
  return { project, files };
}

/** What {@link makeAddOn} needs of the app. */
export interface MakeAddOnDeps {
  readonly bringIn: Pick<BringInPlatform, 'open' | 'close' | 'writeProject'>;
  /** Opens the written add-on (`session.openPath`). */
  open(root: string): Promise<OpenOutcome>;
  /** Shows the add-on's page (**What this mod does**). */
  show?(): void;
}

/** What {@link makeAddOn} is given. */
export interface MakeAddOnRequest {
  /** The brought-in mod's folder (the add-on is made beside it). */
  readonly root: string;
  readonly mod: SourceRecord;
  readonly targetId: string;
  /** The add-on's version's facts: a NeoForge mod's add-on is NeoForge's where it has a build. */
  readonly target?: Pick<TargetFacts, 'neoforge'>;
  readonly plugins: readonly string[];
  readonly registry: ElementKindRegistry;
  readonly now?: () => string;
}

/** The parent folder of a path. */
function parentOf(path: string): string {
  const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return slash <= 0 ? path : path.slice(0, slash);
}

/**
 * **Change this mod** (D11) on a brought-in mod's page: makes the add-on beside the mod, with
 * its own copy of the mod in `original/` (main copies it as Bring it in does; never exported),
 * and opens it. The mod's own project is not changed. `null` when done, else the sentence.
 */
export async function makeAddOn(
  deps: MakeAddOnDeps,
  request: MakeAddOnRequest,
): Promise<string | null> {
  const copy = originalCopyPath(request.mod.fileName);
  if (copy === undefined) return 'This mod has no copy of its file, so an add-on cannot read it.';
  const answer = await deps.bringIn.open({
    source: { type: 'path', path: `${request.root}/${copy}` },
  });
  if (!answer.ok) return answer.reason;
  const { opened } = answer;
  try {
    if (opened.sha512 !== request.mod.sha512) {
      return 'The copy of this mod has changed since it was brought in, so no add-on was made.';
    }
    const namespaces = modNamespacesOf(opened.entries);
    if (namespaces.length === 0) {
      return 'This mod has no pictures, models, words or data of its own to change.';
    }
    // The extension it strips is ours, so a dot in the mod's name stays.
    const stem = newModFolderName(`${addOnName(request.mod.name)}.zip`);
    const loaders = broughtInLoaders(opened.identity.kind, request.target);
    for (let attempt = 1; attempt <= 9; attempt += 1) {
      const folderName = attempt === 1 ? stem : `${stem} ${attempt}`;
      const laid = addOnProject({
        mod: request.mod,
        base: { original: copy },
        namespaces,
        folderName,
        targetId: request.targetId,
        plugins: request.plugins,
        registry: request.registry,
        ...(loaders === undefined ? {} : { loaders }),
        ...(request.now === undefined ? {} : { now: request.now }),
      });
      const written = await deps.bringIn.writeProject({
        handle: opened.handle,
        parent: parentOf(request.root),
        folderName,
        files: laid.files,
        copies: [],
        keepOriginal: true,
      });
      if (!written.ok) {
        // A folder of that name is there already: the next number.
        if (/not empty|already|exists/i.test(written.reason)) continue;
        return written.reason;
      }
      if (written.original !== 'kept') {
        return 'The add-on was made, but its copy of the mod could not be kept, so Play cannot put the mod in.';
      }
      const shown = await deps.open(written.root);
      if (!shown.ok) {
        return 'cancelled' in shown
          ? 'The add-on is made but was not opened.'
          : `The add-on is made but could not be opened: ${shown.reason}`;
      }
      deps.show?.();
      return null;
    }
    return 'Folders for the add-on are there already beside this mod: rename one, then try again.';
  } finally {
    await deps.bringIn.close({ handle: opened.handle });
  }
}

/**
 * The whole of one file of the mod through `bringIn.read` (in parts for a file larger than one
 * answer), or `null` when it cannot be read.
 */
export async function readBaseFile(
  bringIn: Pick<BringInPlatform, 'read'>,
  handle: string,
  path: string,
): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = [];
  let from = 0;
  let size = Number.POSITIVE_INFINITY;
  while (from < size) {
    const [answer] = (await bringIn.read({ handle, files: [{ path, from }] })) as [
      BringInReadAnswer | undefined,
    ];
    if (answer === undefined || !answer.ok) {
      if (answer !== undefined && !answer.ok && answer.reason === 'later') continue;
      return null;
    }
    if (answer.bytes.length === 0 && answer.size > from) return null;
    parts.push(answer.bytes);
    from += answer.bytes.length;
    size = answer.size;
  }
  if (parts.length === 1) return parts[0] as Uint8Array;
  const out = new Uint8Array(from);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The two packs Export writes for an add-on, by their file names. */
export function addOnPackNames(addOn: Pick<AddOn, 'name' | 'record'>): {
  readonly dataPack: string;
  readonly resourcePack: string;
} {
  const version = addOn.record.version === undefined ? '' : ` ${addOn.record.version}`;
  const stem = newModFolderName(`${addOnName(addOn.name)} for ${addOn.name}${version}.zip`);
  return { dataPack: `${stem} data pack.zip`, resourcePack: `${stem} resource pack.zip` };
}

/**
 * Where a lowered file of the add-on goes: the data pack (`data/...`), the resource pack
 * (`assets/...`), or neither; with whether it changes the mod (a file in its namespaces).
 */
export function addOnPackOf(
  path: string,
  namespaces: readonly string[],
): { pack: 'data' | 'resource' | null; changesMod: boolean } {
  const match = /^(assets|data)\/([a-z0-9_.-]+)\//.exec(path);
  if (match === null) return { pack: null, changesMod: false };
  return {
    pack: match[1] === 'data' ? 'data' : 'resource',
    changesMod: namespaces.includes(match[2] as string),
  };
}
