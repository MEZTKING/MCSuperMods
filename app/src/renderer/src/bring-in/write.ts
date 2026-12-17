/**
 * Writing the new mod (ADR 0151 D7; B1246): the review's plan (B1242's `mapPack`) turned into
 * B1240's `bringIn:writeProject` plan and opened. The project file carries the pack's name, the
 * version the plan chose, the pack's namespaces and the source record (`settings['msm.source']`,
 * B1243); each element is serialised exactly as core's save writes it (`projectFilesOf`); each
 * picture, sound and other asset, and each file kept as is, is a copy instruction main carries
 * out from the pack straight into the new mod, so their bytes never cross to the window.
 *
 * A structure template the review did not read (the census: thousands of them take most of a
 * minute) comes in as its bytes, kept at its own path, and **Make it editable**
 * (`add-to-mod.ts`) reads it when it is first opened. Files MSM thinks are wrong may be checked
 * here, after the review, when the review did not check them (the census: 2 to 3 ms a file).
 *
 * The new mod is not an undo step: it is written by main, then opened as any mod is, on Home's
 * **My things** until **What this mod does** (B1248) takes its place.
 *
 * @packageDocumentation
 */

import {
  createElement,
  createEmptyProject,
  type Element,
  type ElementKindRegistry,
  type Json,
  LOADERS_SETTING,
  type Project,
  type ProjectLoader,
  projectFilesOf,
} from '@msm/core';
import type { PackKind } from '@msm/interop';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import type {
  BringInOpened,
  BringInPlanCopy,
  BringInPlanFile,
  BringInPlatform,
  BringInWriteAnswer,
} from '../../../shared/bring-in';
import { namespaceFromFolderName } from '../session/element-defaults';
import type { OpenOutcome } from '../session/project-session';
import type {
  AssetOutcome,
  BringInPlan,
  ElementOutcome,
  FileOutcome,
  KeptOutcome,
  OpenedPackForMapping,
  ValidateElement,
} from './map';
import type { KeptLayer } from './places';
import { kindWordsOf, verdictOfProblems } from './reasons';
import { type SourceRecord, writeSourceRecord } from './source-record';

/** The folder below a namespace that holds the files kept as is (`@msm/exporters`' `KEPT_FOLDER`). */
export const KEPT_DIR = 'kept';

/**
 * The asset path of a file kept as is: `kept/<layer>/<path>`, which the exporters write at
 * `<path>` of `<layer>` byte for byte (`@msm/exporters`' `keptAssetPath`, B1243).
 */
export function keptAssetPathOf(layer: KeptLayer, path: string): string {
  return `${KEPT_DIR}/${layer}/${path}`;
}

/** The layer a structure template brought in as bytes is kept in until it is first opened. */
function readLaterLayer(outcome: ElementOutcome): KeptLayer {
  return outcome.packPath.startsWith('assets/') ? 'resourcepack' : 'datapack';
}

/** Names Windows cannot hold, whatever the ending (main's `names.ts` refuses them too). */
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are refused.
const WINDOWS_BAD = /[<>:"|?*\\\u0000-\u001f]/;

/** Whether `path` is a project path of names every system can hold (main refuses the rest). */
export function isWritablePath(path: string): boolean {
  if (path.length === 0 || path.length > 1024 || path.startsWith('/')) return false;
  return path
    .split('/')
    .every(
      (name) =>
        name.length > 0 &&
        name.length <= 255 &&
        name !== '.' &&
        name !== '..' &&
        !WINDOWS_BAD.test(name) &&
        !WINDOWS_RESERVED.test(name) &&
        !name.endsWith('.') &&
        !name.endsWith(' '),
    );
}

/** The new mod's folder name from the pack's file name: its extension off, names every system holds. */
export function newModFolderName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const stem = (dot > 0 ? fileName.slice(0, dot) : fileName)
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are replaced.
    .replace(/[<>:"/|?*\\\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  const name = stem.slice(0, 120).trim();
  return name === '' || WINDOWS_RESERVED.test(name) ? 'Brought-in pack' : name;
}

/**
 * The pack as the reader opened it (B1240's answer), in the shape `mapPack` reads. A mod's own
 * namespaces are its mod ids.
 */
export function openedForMapping(opened: BringInOpened): OpenedPackForMapping {
  const own = (opened.mod?.meta ?? []).map((meta) => meta.id).filter((id) => id !== '');
  return {
    kind: opened.identity.kind,
    hasData: opened.identity.hasData,
    hasAssets: opened.identity.hasAssets,
    meta: opened.packMeta?.ok === true ? opened.packMeta.meta : null,
    entries: opened.entries,
    junk: opened.junk,
    outside: opened.outside,
    ...(own.length === 0 ? {} : { ownNamespaces: own }),
  };
}

function idNamespace(id: string): string {
  return id.slice(0, id.indexOf(':'));
}

/** An element of an outcome (`now` stamps it), or `null` when core refuses its id. */
function elementOf(outcome: ElementOutcome, now: () => string): Element | null {
  try {
    return createElement({
      id: outcome.id,
      kind: outcome.kindId,
      data: structuredClone(outcome.data ?? {}),
      now,
    });
  } catch {
    return null;
  }
}

/** Options of {@link checkPlanElements}. */
export interface CheckPlanOptions {
  readonly kinds: readonly ElementKind[];
  readonly validate: ValidateElement;
}

/**
 * ADR 0151 D6 after the review (the census: check after, not in the review): every element of
 * a plan that was not checked is validated, and one that fails for a reason other than unknown
 * fields is kept as is, with its reason and what **Make it editable** turns it back into. A plan
 * already checked is returned as it is.
 */
export function checkPlanElements(plan: BringInPlan, options: CheckPlanOptions): BringInPlan {
  if (plan.validated) return plan;
  const kindsById = new Map(options.kinds.map((kind) => [kind.id, kind]));
  const now = (): string => '1970-01-01T00:00:00.000Z';
  const scratch = createEmptyProject('bring-in');
  const byNamespace = new Map<string, Element[]>();
  for (const outcome of plan.files) {
    if (outcome.outcome !== 'element' || outcome.data === undefined) continue;
    const element = elementOf(outcome, now);
    if (element === null) continue;
    const list = byNamespace.get(idNamespace(outcome.id)) ?? [];
    list.push(element);
    byNamespace.set(idNamespace(outcome.id), list);
  }
  scratch.namespaces = [...byNamespace]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, elements]) => ({ name, elements, assets: [] }));
  const olderPack = plan.target.why === 'older';
  const files: FileOutcome[] = plan.files.map((outcome) => {
    if (outcome.outcome !== 'element' || outcome.data === undefined) return outcome;
    const kind = kindsById.get(outcome.kindId);
    const element = kind === undefined ? null : elementOf(outcome, now);
    if (kind === undefined || element === null) return outcome;
    const verdict = verdictOfProblems(
      options.validate(element, kind, scratch),
      outcome.data,
      idNamespace(outcome.id),
      kindWordsOf(outcome.kindId),
      olderPack,
    );
    if (verdict.verdict === 'clean') return outcome;
    if (verdict.verdict === 'unknown-fields') {
      return {
        ...outcome,
        notes: {
          ...outcome.notes,
          unknownFields: { fields: verdict.fields, words: verdict.words },
        },
      };
    }
    const kept: KeptOutcome = {
      path: outcome.path,
      size: outcome.size,
      outcome: 'kept',
      layer: outcome.packPath.startsWith('assets/') ? 'resourcepack' : 'datapack',
      keptPath: outcome.packPath,
      reason: verdict.reason,
      wouldBe: { kindId: outcome.kindId, id: outcome.id, data: outcome.data },
      ...(outcome.overlay === undefined ? {} : { overlay: outcome.overlay }),
    };
    return kept;
  });
  return { ...plan, files, validated: true };
}

/** What {@link newModFiles} is given. */
export interface NewModInput {
  readonly plan: BringInPlan;
  /** The new mod's name (the pack's name). */
  readonly name: string;
  /** The new mod's folder name ({@link newModFolderName}); names its own namespace when the pack has none. */
  readonly folderName: string;
  /** The session's kinds, for each kind's folder (`session.registry`). */
  readonly registry: ElementKindRegistry;
  /** The plugins a new mod lists (as `session.newProject` lists them). */
  readonly plugins: readonly string[];
  /** The source record (D13), or `null` when nothing is known of where it came from. */
  readonly source: SourceRecord | null;
  /**
   * The new mod's loaders (`settings['msm.loaders']`): NeoForge for a NeoForge mod (ADR 0159
   * D7, `broughtInLoaders`); absent: Fabric's, with nothing written.
   */
  readonly loaders?: readonly ProjectLoader[];
  /**
   * More project settings for the new mod: a Bedrock pack's edition and add-on record (ADR 0160
   * D4, `bedrockProjectSettings`).
   */
  readonly settings?: Readonly<Record<string, Json>>;
  /** Clock for the elements' timestamps. */
  readonly now?: () => string;
}

/** A file of the plan that is not written, and why, in one sentence. */
export interface NotWritten {
  /** Its path in the pack. */
  readonly path: string;
  readonly reason: string;
}

/**
 * The loaders a mod made from a brought-in one is for (ADR 0159 D7, B1416; here, not in
 * `loaders.ts`, so the dialog's and the page's chunks share no new one): NeoForge for a
 * NeoForge mod on a version with NeoForge (`target` absent: not known, taken as with), so Play
 * runs it, its add-on and its changed copy in a NeoForge instance; `undefined` for every other,
 * which stays Fabric's with nothing written (ADR 0159 D12).
 */
export function broughtInLoaders(
  kind: PackKind,
  target?: Pick<TargetFacts, 'neoforge'>,
): ProjectLoader[] | undefined {
  if (kind !== 'neoforge-mod') return undefined;
  return target === undefined || target.neoforge !== undefined ? ['neoforge'] : undefined;
}

/** The plan for `bringIn:writeProject`, and the project it writes. */
export interface NewModFiles {
  readonly files: BringInPlanFile[];
  readonly copies: BringInPlanCopy[];
  /** The project as it is written (the elements' data included). */
  readonly project: Project;
  /** The namespace kept files and templates read later go below. */
  readonly keptNamespace: string;
  /** Files of the pack left out because their names cannot be written on every system. */
  readonly notWritten: readonly NotWritten[];
  /** Structure templates brought in as bytes, read when first opened. */
  readonly readLater: number;
}

/** The words for a file whose name cannot be written. */
const BAD_NAME =
  'Its name cannot be used for a file on every computer, so it is left out of the new mod.';

/**
 * The plan for B1240's `writeProject` from the review's plan (D7): the project file and every
 * element as core's save writes them, and copy instructions for the assets and kept files. Pure.
 */
export function newModFiles(input: NewModInput): NewModFiles {
  const { plan } = input;
  const now = input.now ?? (() => new Date().toISOString());
  const ownNamespace = namespaceFromFolderName(input.folderName);
  const namespaces = new Set(plan.namespaces);
  // A mod of the user's own has a namespace of its own, as a new mod has.
  if (plan.mainNamespace === null) namespaces.add(ownNamespace);
  const keptNamespace = plan.mainNamespace ?? ownNamespace;
  namespaces.add(keptNamespace);

  const project = createEmptyProject(input.name, {
    targets: [plan.target.targetId],
    plugins: [...input.plugins],
  });
  if (input.source !== null) project.settings = writeSourceRecord({}, input.source);
  if (input.loaders !== undefined) {
    project.settings = { ...project.settings, [LOADERS_SETTING]: [...input.loaders] };
  }
  if (input.settings !== undefined) project.settings = { ...project.settings, ...input.settings };

  const notWritten: NotWritten[] = [];
  const copies: BringInPlanCopy[] = [];
  const claimed = new Set<string>();
  const claim = (outcome: FileOutcome, to: string): boolean => {
    const key = to.toLowerCase();
    if (!isWritablePath(to) || claimed.has(key)) {
      notWritten.push({ path: outcome.path, reason: BAD_NAME });
      return false;
    }
    claimed.add(key);
    return true;
  };
  const made: BringInPlanFile[] = [];
  const copy = (outcome: AssetOutcome | KeptOutcome | ElementOutcome, to: string): void => {
    if (!claim(outcome, to)) return;
    if (outcome.outcome === 'asset' && outcome.text !== undefined) {
      // A file MSM made (a Bedrock flipbook's sidecar): written as text, not copied.
      made.push({ path: to, text: outcome.text });
      return;
    }
    copies.push({
      from: outcome.path,
      to,
      ...(outcome.outcome === 'asset' && outcome.convert !== undefined
        ? { convert: outcome.convert }
        : {}),
    });
  };

  const elements = new Map<string, Element[]>();
  let readLater = 0;
  for (const outcome of plan.files) {
    switch (outcome.outcome) {
      case 'element': {
        if (outcome.data === undefined) {
          // A structure template not read in the review: its bytes, read when first opened.
          readLater += 1;
          const at = keptAssetPathOf(readLaterLayer(outcome), outcome.packPath);
          copy(outcome, `assets/${keptNamespace}/${at}`);
          break;
        }
        const element = elementOf(outcome, now);
        if (element === null) {
          notWritten.push({ path: outcome.path, reason: BAD_NAME });
          break;
        }
        const namespace = idNamespace(outcome.id);
        namespaces.add(namespace);
        const list = elements.get(namespace) ?? [];
        list.push(element);
        elements.set(namespace, list);
        break;
      }
      case 'asset':
        namespaces.add(outcome.namespace);
        copy(outcome, `assets/${outcome.namespace}/${outcome.assetPath}`);
        break;
      case 'kept':
        copy(
          outcome,
          `assets/${keptNamespace}/${keptAssetPathOf(outcome.layer, outcome.keptPath)}`,
        );
        break;
      default:
        break;
    }
  }
  project.namespaces = [...namespaces].sort().map((name) => ({
    name,
    elements: (elements.get(name) ?? []).sort(
      (a, b) => a.id.localeCompare(b.id) || a.kind.localeCompare(b.kind),
    ),
    assets: [],
  }));

  // Every element as core's save writes it; an element whose file cannot be written is left out.
  let written: Map<string, Uint8Array>;
  try {
    written = projectFilesOf(project, input.registry);
  } catch (error) {
    throw new Error(
      `The new mod could not be laid out: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const decoder = new TextDecoder();
  const files: BringInPlanFile[] = [];
  for (const [path, bytes] of written) {
    if (!isWritablePath(path) || claimed.has(path.toLowerCase())) {
      notWritten.push({ path, reason: BAD_NAME });
      continue;
    }
    claimed.add(path.toLowerCase());
    files.push({ path, text: decoder.decode(bytes) });
  }
  files.push(...made);
  return { files, copies, project, keptNamespace, notWritten, readLater };
}

/** What {@link writeNewMod} needs of the app. */
export interface WriteNewModDeps {
  readonly bringIn: Pick<BringInPlatform, 'writeProject'>;
  /** Opens the written mod (`session.openPath`). */
  open(root: string): Promise<OpenOutcome>;
  /** Shows the opened mod's page (B1248's **What this mod does**); without it, Home's My things. */
  show?(root: string): void;
}

/** What {@link writeNewMod} is given beyond {@link NewModInput}. */
export interface WriteNewModRequest extends NewModInput {
  /** The opened pack's handle. */
  readonly handle: string;
  /** The folder the user picked; the new mod's folder is made in it. */
  readonly parent: string;
  /** Keep a copy of the original in `original/` (D7, vetoable default 6). */
  readonly keepOriginal: boolean;
  readonly progressId?: string;
}

/** What {@link writeNewMod} did. */
export type WriteNewModOutcome =
  | {
      readonly ok: true;
      readonly root: string;
      readonly written: Extract<BringInWriteAnswer, { ok: true }>;
      readonly notWritten: readonly NotWritten[];
      readonly readLater: number;
    }
  /** Written but not opened: `root` holds the new mod. */
  | { readonly ok: false; readonly reason: string; readonly root?: string };

/**
 * **Bring it in** (D7, vetoable default 1): writes the new mod through main and opens it. Main
 * refuses a folder that is not empty and writes nothing on any failure.
 */
export async function writeNewMod(
  deps: WriteNewModDeps,
  request: WriteNewModRequest,
): Promise<WriteNewModOutcome> {
  let laid: NewModFiles;
  try {
    laid = newModFiles(request);
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
  const written = await deps.bringIn.writeProject({
    handle: request.handle,
    parent: request.parent,
    folderName: request.folderName,
    files: laid.files,
    copies: laid.copies,
    keepOriginal: request.keepOriginal,
    ...(request.progressId === undefined ? {} : { progressId: request.progressId }),
  });
  if (!written.ok) return { ok: false, reason: written.reason };
  const opened = await deps.open(written.root);
  if (!opened.ok) {
    return {
      ok: false,
      root: written.root,
      reason:
        'cancelled' in opened
          ? 'The new mod is written but was not opened.'
          : `The new mod is written but could not be opened: ${opened.reason}`,
    };
  }
  deps.show?.(written.root);
  return {
    ok: true,
    root: written.root,
    written,
    notWritten: laid.notWritten,
    readLater: laid.readLater,
  };
}
