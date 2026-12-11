/**
 * The upgrade report's part **Minecraft changed these too** (ADR 0136 D11, brief B823): every
 * thing in the mod whose files replace or add to one of Minecraft's own data or resource pack
 * files that the newer version added, removed, moved or changed, from the target's
 * `changes.vanillaFiles` fact (paths and the kind of change only). Each row says so in plain
 * words with **Show me**; its More options holds the path and, when both versions of Minecraft
 * are set up on this computer, the two versions of Minecraft's own file side by side, read from
 * the user's own game files and never kept.
 *
 * The project's own pictures, their sidecars and other files at Minecraft's paths are listed beside
 * the things ({@link assetFilesOf}; ADR 0150 D10, B1230), and a change of a file Minecraft changed
 * offers **Start again from the new one** ({@link VanillaFilesProps.startAgain}): Minecraft's newer
 * file becomes the change, the old change shown beside it, as one undo step. Structure templates
 * are never compared (`leftOut`): one line says so when the mod changes any.
 *
 * Presentational: the host gives the change sets of the move, each thing's lowered files
 * ({@link elementFilesOf}), and a reader of the user's vanilla files. Shows nothing when no
 * thing is touched. No sentence names a version: versions come from the host. Things are named
 * by id and kind (ADR 0156): two things may share a name.
 *
 * @packageDocumentation
 */

import type {
  Element,
  MaybePromise,
  OutputFile,
  Project,
  TargetChangeSet,
  VanillaFileChanges,
} from '@msm/plugin-api';
import { type ReactNode, useEffect, useState } from 'react';
import { MoreOptions } from '../../ui/MoreOptions';
import { startAgainSubject } from './start-again';

/** What happened to one of Minecraft's files. */
export type VanillaFileChangeKind = 'added' | 'removed' | 'moved' | 'changed';

/** One thing of the mod and the files it lowers to. */
export interface ElementFiles {
  readonly elementId: string;
  /** Its kind: two things of different kinds may share a name (ADR 0156). */
  readonly kind?: string;
  /** Its display name (never an id). */
  readonly name: string;
  readonly files: readonly Pick<OutputFile, 'path' | 'layer' | 'merge'>[];
}

/** What a file of the project's own is: a picture, a picture's sidecar, or another file. */
export type AssetRole = 'picture' | 'sidecar' | 'file';

/** One file of the project's own (a picture, a sidecar, a sound or a text), at its pack path. */
export interface AssetFile {
  readonly namespace: string;
  /** The path below `assets/<namespace>/`. */
  readonly path: string;
  readonly role: AssetRole;
  /** Its name in words (never a path). */
  readonly name: string;
}

/** One of the mod's files at the path of one of Minecraft's files that changed. */
export interface VanillaFileHit {
  /** The thing, for a thing's lowered file; absent for a file of the project's own. */
  readonly elementId?: string;
  /** The thing's kind (ADR 0156), when known. */
  readonly kind?: string;
  /** The project's own file, for a picture, a sidecar or another file. */
  readonly asset?: { readonly namespace: string; readonly path: string; readonly role: AssetRole };
  readonly name: string;
  /** The path, as in the game's jar and in a pack. */
  readonly path: string;
  readonly change: VanillaFileChangeKind;
  /** For `moved`: where Minecraft's file is now. */
  readonly movedTo?: string;
  /** `replaces`: the mod's file takes the place of Minecraft's; `adds-to`: it merges in. */
  readonly how: 'replaces' | 'adds-to';
}

const ORDER: Record<VanillaFileChangeKind, number> = { changed: 0, removed: 1, moved: 2, added: 3 };

/** The change sets' vanilla file lists, in order (sets without one are skipped). */
export function vanillaFileListsOf(
  changeSets: readonly (TargetChangeSet | undefined)[],
): VanillaFileChanges[] {
  return changeSets.flatMap((set) => (set?.vanillaFiles === undefined ? [] : [set.vanillaFiles]));
}

/** The words of a picture's or file's path (`textures/block/oak_log.png` is "Oak log"). */
export function assetWords(path: string): string {
  const leaf = path
    .replace(/\.png\.mcmeta$/, '')
    .replace(/\.[a-z0-9]+$/, '')
    .split('/')
    .pop();
  const words = (leaf ?? path).replace(/[_-]+/g, ' ').trim();
  return words === '' ? path : `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/** The project's own files, in namespace and path order ({@link vanillaFileHits}' third list). */
export function assetFilesOf(project: Project): AssetFile[] {
  const out: AssetFile[] = [];
  for (const namespace of project.namespaces) {
    for (const asset of namespace.assets) {
      const role: AssetRole = asset.path.endsWith('.png.mcmeta')
        ? 'sidecar'
        : asset.path.endsWith('.png')
          ? 'picture'
          : 'file';
      out.push({ namespace: namespace.name, path: asset.path, role, name: assetWords(asset.path) });
    }
  }
  return out;
}

/** A `leftOut` pattern (`data/<namespace>/structure/<path>.nbt`) as a regular expression. */
function leftOutPattern(pattern: string): RegExp {
  const parts = pattern.split(/<[a-z]+>/);
  const escaped = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${escaped.join('.+')}$`);
}

/**
 * How many of the mod's files at Minecraft's own paths the comparison leaves out (structure
 * templates: Minecraft remakes every one in each version, so `files.json` never compares them).
 * Only files in the `minecraft` namespace count: a building of the mod's own changes nothing of
 * Minecraft's.
 */
export function leftOutCount(
  lists: readonly VanillaFileChanges[],
  elements: readonly ElementFiles[],
  assets: readonly AssetFile[] = [],
): number {
  const patterns = [...new Set(lists.flatMap((list) => list.leftOut))].map(leftOutPattern);
  if (patterns.length === 0) return 0;
  const paths = new Set<string>();
  for (const element of elements) {
    for (const file of element.files) if (file.layer !== 'msm') paths.add(file.path);
  }
  for (const asset of assets) paths.add(`assets/${asset.namespace}/${asset.path}`);
  let count = 0;
  for (const path of paths) {
    if (!path.includes('/minecraft/')) continue;
    if (patterns.some((pattern) => pattern.test(path))) count += 1;
  }
  return count;
}

/**
 * The mod's files at paths of Minecraft's that changed, one per thing and path, and one per file
 * of the project's own (pictures and their sidecars, ADR 0150 D10). Over a chain of moves the
 * first step that names a path decides its kind. Files of the `msm` layer never match.
 */
export function vanillaFileHits(
  lists: readonly VanillaFileChanges[],
  elements: readonly ElementFiles[],
  assets: readonly AssetFile[] = [],
): VanillaFileHit[] {
  const kinds = new Map<string, { change: VanillaFileChangeKind; movedTo?: string }>();
  for (const list of lists) {
    const note = (path: string, change: VanillaFileChangeKind, movedTo?: string): void => {
      if (!kinds.has(path))
        kinds.set(path, movedTo === undefined ? { change } : { change, movedTo });
    };
    for (const path of list.changed) note(path, 'changed');
    for (const path of list.removed) note(path, 'removed');
    for (const [path, to] of Object.entries(list.moved)) note(path, 'moved', to);
    for (const path of list.added) note(path, 'added');
  }
  const hits: VanillaFileHit[] = [];
  const seen = new Set<string>();
  for (const element of elements) {
    for (const file of element.files) {
      if (file.layer === 'msm') continue;
      const kind = kinds.get(file.path);
      const key = `${element.kind ?? ''} ${element.elementId}\u0000${file.path}`;
      if (kind === undefined || seen.has(key)) continue;
      seen.add(key);
      hits.push({
        elementId: element.elementId,
        ...(element.kind === undefined ? {} : { kind: element.kind }),
        name: element.name,
        path: file.path,
        change: kind.change,
        ...(kind.movedTo === undefined ? {} : { movedTo: kind.movedTo }),
        how: file.merge === undefined ? 'replaces' : 'adds-to',
      });
    }
  }
  for (const asset of assets) {
    const path = `assets/${asset.namespace}/${asset.path}`;
    const kind = kinds.get(path);
    if (kind === undefined || seen.has(path)) continue;
    seen.add(path);
    hits.push({
      asset: { namespace: asset.namespace, path: asset.path, role: asset.role },
      name: asset.name,
      path,
      change: kind.change,
      ...(kind.movedTo === undefined ? {} : { movedTo: kind.movedTo }),
      how: 'replaces',
    });
  }
  return hits.sort(
    (a, b) =>
      ORDER[a.change] - ORDER[b.change] ||
      a.name.localeCompare(b.name) ||
      (a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
  );
}

/**
 * Each thing's lowered files, for {@link vanillaFileHits}: `lower` is the kind's own lowering on
 * the target (after the project's expanders, as Where it goes uses it); a thing whose lowering
 * fails is left out.
 */
export async function elementFilesOf(
  project: Project,
  lower: (element: Element) => MaybePromise<readonly OutputFile[] | undefined>,
  nameOf: (element: Element) => string,
): Promise<ElementFiles[]> {
  const out: ElementFiles[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      let files: readonly OutputFile[] | undefined;
      try {
        files = await lower(element);
      } catch {
        files = undefined;
      }
      if (files === undefined || files.length === 0) continue;
      out.push({
        elementId: element.id,
        kind: element.kind,
        name: nameOf(element),
        files: files.map((file) => ({
          path: file.path,
          layer: file.layer,
          ...(file.merge === undefined ? {} : { merge: file.merge }),
        })),
      });
    }
  }
  return out;
}

/** The plain sentence for a hit (no version, id or path in it). */
export function vanillaFileSentence(hit: Pick<VanillaFileHit, 'change' | 'how'>): string {
  switch (hit.change) {
    case 'changed':
      return hit.how === 'replaces'
        ? 'Minecraft changed this one too. Yours still takes the place of the game’s own, so check that yours has what the new one added.'
        : 'Minecraft changed this one too. Yours adds to the game’s own, so check that the two still fit together.';
    case 'removed':
      return 'Minecraft no longer has this one. Yours is now a file of its own rather than a replacement.';
    case 'moved':
      return 'Minecraft moved this one to another place. Yours no longer takes the place of the game’s own.';
    case 'added':
      return hit.how === 'replaces'
        ? 'Minecraft now has its own file here. Yours takes its place.'
        : 'Minecraft now has its own file here. Yours adds to it.';
  }
}

/** Reads one of Minecraft's own files of a version from this computer, or `null` without it. */
export type ReadVanillaFile = (mcVersion: string, path: string) => Promise<Uint8Array | null>;

/** What **Start again from the new one** did: the old change and Minecraft's new file, to show. */
export interface StartedAgain {
  /** The user's old change (`null` when it could not be read). */
  readonly old: Uint8Array | null;
  /** Minecraft's new file, now the change. */
  readonly now: Uint8Array;
}

/** The line under the part when the mod changes files the comparison leaves out. */
export const LEFT_OUT_WORDS =
  'Minecraft remakes its buildings’ files in every version, so your changes to its buildings are not compared here: check them in the game.';

/** The words of a started-again row. */
export const STARTED_AGAIN_WORDS =
  'Minecraft’s new one is now your change, with your old change beside it. Undo brings your old change back.';

/** The words of a row whose start again failed (Minecraft's newer file could not be read). */
export const START_AGAIN_FAILED_WORDS =
  'Minecraft’s new one could not be read from the game on this computer: set up the version you are moving to first.';

/** The name of a row in words: a thing's name, or a file's with what it is. */
export function hitName(hit: Pick<VanillaFileHit, 'name' | 'asset'>): string {
  switch (hit.asset?.role) {
    case 'picture':
      return `${hit.name} (picture)`;
    case 'sidecar':
      return `${hit.name} (how its picture moves or stretches)`;
    case 'file':
      return `${hit.name} (file)`;
    default:
      return hit.name;
  }
}

/** Props of {@link VanillaFiles}. */
export interface VanillaFilesProps {
  /** From {@link vanillaFileHits}. */
  hits: readonly VanillaFileHit[];
  /** Opens the thing by id and kind (as Things to fix's Show me does). */
  onShow(elementId: string, kind?: string): void;
  /** The Minecraft versions moved from and to, for the side-by-side (never in a sentence). */
  fromVersion: string;
  toVersion: string;
  /** Reads Minecraft's own file of each version; without it there is no side-by-side. */
  readVanillaFile?: ReadVanillaFile;
  /** How many of the mod's changed files are left out of the comparison ({@link leftOutCount}). */
  leftOut?: number;
  /**
   * **Start again from the new one** for a row {@link startAgainSubject} allows, as one undo
   * step; rejects with a sentence. Without it the button is not offered.
   */
  startAgain?(hit: VanillaFileHit): Promise<StartedAgain>;
}

const TEXT_FILE = /\.(json|mcmeta|mcfunction|txt|fsh|vsh|glsl|properties)$/;
const PICTURE_FILE = /\.png$/;

type Side = { status: 'loading' } | { status: 'missing' } | { status: 'ready'; bytes: Uint8Array };

function SideView(props: { side: Side; path: string; label: string; testId: string }) {
  const { side, path } = props;
  const [url, setUrl] = useState<string | null>(null);
  const bytes = side.status === 'ready' ? side.bytes : undefined;
  useEffect(() => {
    if (
      bytes === undefined ||
      !PICTURE_FILE.test(path) ||
      typeof URL.createObjectURL !== 'function'
    )
      return;
    const made = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [bytes, path]);
  let body: ReactNode;
  if (side.status === 'loading') body = <p className="text-muted text-xs">Reading…</p>;
  else if (side.status === 'missing') body = <p className="text-muted text-xs">Not here.</p>;
  else if (TEXT_FILE.test(path)) {
    body = (
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">
        {new TextDecoder().decode(side.bytes)}
      </pre>
    );
  } else if (PICTURE_FILE.test(path) && url !== null) {
    body = <img src={url} alt={props.label} className="max-h-32 [image-rendering:pixelated]" />;
  } else body = <p className="text-muted text-xs">This kind of file is not shown.</p>;
  return (
    <figure className="flex min-w-0 flex-1 flex-col gap-1" data-testid={props.testId}>
      <figcaption className="font-medium text-xs">{props.label}</figcaption>
      {body}
    </figure>
  );
}

/** Minecraft's own file of both versions side by side, read on demand and never kept. */
function SideBySide(props: {
  hit: VanillaFileHit;
  fromVersion: string;
  toVersion: string;
  read: ReadVanillaFile;
  testId: string;
}) {
  const { hit, fromVersion, toVersion, read } = props;
  const newPath = hit.movedTo ?? hit.path;
  const [sides, setSides] = useState<[Side, Side] | null>(null);
  const shown = sides !== null;
  useEffect(() => {
    if (!shown) return;
    let live = true;
    const get = async (version: string, path: string): Promise<Side> => {
      try {
        const bytes = await read(version, path);
        return bytes === null ? { status: 'missing' } : { status: 'ready', bytes };
      } catch {
        return { status: 'missing' };
      }
    };
    void Promise.all([
      hit.change === 'added'
        ? Promise.resolve<Side>({ status: 'missing' })
        : get(fromVersion, hit.path),
      hit.change === 'removed'
        ? Promise.resolve<Side>({ status: 'missing' })
        : get(toVersion, newPath),
    ]).then((both) => {
      if (live) setSides(both);
    });
    return () => {
      live = false;
    };
  }, [shown, hit, fromVersion, toVersion, newPath, read]);
  if (sides === null) {
    return (
      <button
        type="button"
        className="self-start rounded px-1.5 py-0.5 text-accent text-xs underline-offset-2 hover:underline"
        data-testid={`${props.testId}-compare`}
        onClick={() => setSides([{ status: 'loading' }, { status: 'loading' }])}
      >
        Compare Minecraft’s two versions of it
      </button>
    );
  }
  const neither = sides[0].status === 'missing' && sides[1].status === 'missing';
  return (
    <div className="flex flex-col gap-1" data-testid={`${props.testId}-sides`}>
      {neither ? (
        <p className="text-muted text-xs" data-testid={`${props.testId}-not-set-up`}>
          Minecraft’s own copies are read from the game on this computer: set up both versions to
          compare them.
        </p>
      ) : (
        <div className="flex gap-2">
          <SideView
            side={sides[0]}
            path={hit.path}
            label={fromVersion}
            testId={`${props.testId}-before`}
          />
          <SideView
            side={sides[1]}
            path={newPath}
            label={toVersion}
            testId={`${props.testId}-after`}
          />
        </div>
      )}
    </div>
  );
}

/** **Start again from the new one**, then the old change beside the new one. */
function StartAgain(props: {
  hit: VanillaFileHit;
  run: (hit: VanillaFileHit) => Promise<StartedAgain>;
  testId: string;
}) {
  const { hit, run, testId } = props;
  const [state, setState] = useState<
    | { status: 'idle' }
    | { status: 'busy' }
    | { status: 'done'; started: StartedAgain }
    | { status: 'failed'; message: string }
  >({ status: 'idle' });
  if (state.status === 'done') {
    const old: Side =
      state.started.old === null
        ? { status: 'missing' }
        : { status: 'ready', bytes: state.started.old };
    return (
      <div className="flex flex-col gap-1" data-testid={`${testId}-started-again`}>
        <p className="text-xs">{STARTED_AGAIN_WORDS}</p>
        <div className="flex gap-2">
          <SideView side={old} path={hit.path} label="Your old change" testId={`${testId}-old`} />
          <SideView
            side={{ status: 'ready', bytes: state.started.now }}
            path={hit.path}
            label="Minecraft’s new one"
            testId={`${testId}-new`}
          />
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        className="self-start rounded px-1.5 py-0.5 text-accent text-xs underline-offset-2 hover:underline disabled:opacity-60"
        data-testid={`${testId}-start-again`}
        disabled={state.status === 'busy'}
        title="Make Minecraft’s new one your change, with your old change shown beside it. Undo brings yours back."
        onClick={() => {
          setState({ status: 'busy' });
          run(hit).then(
            (started) => setState({ status: 'done', started }),
            (error: unknown) =>
              setState({
                status: 'failed',
                message: error instanceof Error ? error.message : START_AGAIN_FAILED_WORDS,
              }),
          );
        }}
      >
        Start again from the new one
      </button>
      {state.status === 'failed' && (
        <p className="text-xs" role="alert" data-testid={`${testId}-start-again-failed`}>
          {state.message}
        </p>
      )}
    </div>
  );
}

/** The part: one row per touched thing and file; nothing when no thing is touched. */
export function VanillaFiles(props: VanillaFilesProps) {
  const leftOut = props.leftOut ?? 0;
  if (props.hits.length === 0 && leftOut === 0) return null;
  return (
    <section
      aria-labelledby="upgrade-vanilla-files-title"
      data-testid="upgrade-vanilla-files"
      className="flex flex-col gap-2"
    >
      <h3 id="upgrade-vanilla-files-title" className="font-medium text-sm">
        Minecraft changed these too ({props.hits.length})
      </h3>
      <p className="text-muted text-xs">
        These things and pictures in your mod take the place of, or add to, files of Minecraft’s own
        that the new version changed.
      </p>
      {leftOut > 0 && (
        <p className="text-muted text-xs" data-testid="upgrade-vanilla-files-left-out">
          {LEFT_OUT_WORDS}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {props.hits.map((hit, index) => {
          const testId = `upgrade-vanilla-file-${index}`;
          const elementId = hit.elementId;
          return (
            <li
              key={`${hit.kind ?? ''} ${hit.elementId ?? ''} ${hit.path}`}
              className="flex flex-col gap-1"
              data-testid={testId}
              data-change={hit.change}
            >
              <div className="flex flex-wrap items-center gap-1">
                <span className="font-medium text-sm" data-testid={`${testId}-name`}>
                  {hitName(hit)}
                </span>
                {elementId !== undefined && (
                  <button
                    type="button"
                    className="cursor-pointer rounded px-1.5 py-0.5 text-accent text-xs underline-offset-2 hover:underline"
                    data-testid={`${testId}-show`}
                    onClick={() => props.onShow(elementId, hit.kind)}
                  >
                    Show me
                  </button>
                )}
              </div>
              <p className="text-sm" data-testid={`${testId}-text`}>
                {vanillaFileSentence(hit)}
              </p>
              {props.startAgain !== undefined && startAgainSubject(hit) !== null && (
                <StartAgain hit={hit} run={props.startAgain} testId={testId} />
              )}
              <MoreOptions storageKey={`upgrade-vanilla-file-${index}`}>
                <p className="text-xs" data-testid={`${testId}-path`}>
                  <code>{hit.path}</code>
                  {hit.movedTo !== undefined && (
                    <>
                      {' '}
                      is now <code>{hit.movedTo}</code>
                    </>
                  )}{' '}
                  ({hit.change}, {hit.how === 'replaces' ? 'replaced' : 'added to'} by{' '}
                  <code>
                    {elementId ??
                      (hit.asset === undefined ? '' : `${hit.asset.namespace}:${hit.asset.path}`)}
                  </code>
                  )
                </p>
                {props.readVanillaFile !== undefined && (
                  <SideBySide
                    hit={hit}
                    fromVersion={props.fromVersion}
                    toVersion={props.toVersion}
                    read={props.readVanillaFile}
                    testId={testId}
                  />
                )}
              </MoreOptions>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
