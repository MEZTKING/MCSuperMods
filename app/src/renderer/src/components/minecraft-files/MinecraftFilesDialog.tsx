/**
 * **Change something in Minecraft** (ADR 0150 D1, D3, D7, D12): one picker of every file of the
 * user's own Minecraft that a pack can change, in groups of plain words, with a search over the
 * names (and over the ids while More options is open), small pictures, the selected file's live
 * view before anything is written, and the two ways in: **Start from this** (a copy in the user's
 * own namespace under a name) and **Change this in Minecraft** (Minecraft's own path, with the
 * line saying it changes the game; **Open my change** when the project already changes it). Each
 * is one undo step, then the thing opens in its Studio (a picture in the painter). Without the
 * Minecraft folder set up it says so and offers the set-up; it lists again once it is.
 *
 * A text file of `texts/` (the title screen's splashes) changes through its line list (B1227,
 * `texts/TextLinesStep.tsx`), whose Save is the one undo step; a sound event the change opens is
 * handed to the Sounds Studio as a pointer to it (B1227).
 *
 * Loaded lazily (`App.tsx`); opened through `open.ts` from elsewhere.
 *
 * Test ids: `mc-files-dialog`, `mc-files-not-set-up`, `mc-files-set-up`, `mc-files-search`,
 * `mc-files-group-<id>` (`aria-current`), `mc-files-folder-<id>`, `mc-files-count`,
 * `mc-files-none`, `mc-files-pick`, `mc-files-change`, `mc-files-change-line`, `mc-files-start`,
 * `mc-files-start-why`, `mc-files-take-out`, `mc-files-taken-out`, `mc-files-put-back-in`,
 * `mc-files-error`, `mc-files-close`; the list's and the preview's in `EntryList.tsx`,
 * `EntryPreview.tsx`, `NameStep.tsx` and `TakeOutStep.tsx`.
 *
 * A recipe, advancement or loot table of Minecraft's can also be taken out of the game through
 * the pack settings' filter (B1228, `take-out.ts`), and put back in.
 *
 * @packageDocumentation
 */

import type { Project, ResourceLocation } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import { Dialog } from 'radix-ui';
import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { MsmBridge } from '../../../../shared/platform';
import { useSoundSources } from '../../audio/provider';
import type { MinecraftEntry } from '../../minecraft-files/catalogue';
import {
  groupLabel,
  MINECRAFT_GROUPS,
  type MinecraftGroupId,
  pictureFolderLabel,
} from '../../minecraft-files/groups';
import type { VanillaAssetReader } from '../../preview/model-chain';
import type { ProjectSession } from '../../session/project-session';
import { useUiStore } from '../../store/ui-store';
import { useTryItStore } from '../../tryit/tryit-store';
import { texturePlaceOf } from '../mc-textures/catalogue';
import { sortFolders } from '../mc-textures/listing';
import { fieldClass } from '../NewElementDialog';
import { Button, primaryButtonClass, secondaryButtonClass } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { MoreOptions, rememberedMoreOptions } from '../ui/MoreOptions';
import { EntryList, entryKey } from './EntryList';
import { EntryPreview, type PreviewReaders } from './EntryPreview';
import { NameStep } from './NameStep';
import type { MinecraftFilesRequest } from './open';
import { TakeOutStep, takeOut } from './TakeOutStep';
import { isTakenOut, TAKEN_OUT_WORDS, takeOutWhat } from './take-out';
import { isLinesFile } from './texts/lines';
import { useMinecraftCatalogue } from './use-minecraft-catalogue';
import {
  batchedReader,
  CHANGES_MINECRAFT_WORDS,
  canStartFrom,
  changeEntry,
  type MinecraftFilesHost,
  NOT_SET_UP_WORDS,
  ONLY_CHANGE_WORDS,
  projectChanges,
  startEntry,
} from './use-minecraft-files';

/** The line list of a text file (B1227), a chunk of its own. */
const TextLinesStep = lazy(() =>
  import('./texts/TextLinesStep').then((module) => ({ default: module.TextLinesStep })),
);

/** The key More options is remembered by. */
const MORE_KEY = 'mc-files-more-options';

/** Whether `entry` matches every word of `query` (in its name, or its id when ids show). */
export function matches(entry: MinecraftEntry, words: readonly string[], ids: boolean): boolean {
  if (words.length === 0) return true;
  const name = entry.name.toLowerCase();
  const id = ids ? entry.id.toLowerCase() : '';
  return words.every((word) => name.includes(word) || (ids && id.includes(word)));
}

/**
 * A picture's folder as the texture picker names it (`equipment` for the armour layers, `title`
 * for the store's title screen pictures; `texturePlaceOf`).
 */
export function pictureFolderOf(entry: MinecraftEntry): string {
  const rest = entry.id.slice(entry.id.indexOf(':') + 1);
  return texturePlaceOf(rest, entry.source)?.folder ?? entry.folder ?? '';
}

/** The words of a search. */
export function searchWords(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '');
}

/** Props of {@link MinecraftFilesDialog}. */
export interface MinecraftFilesDialogProps {
  readonly host: MinecraftFilesHost;
  readonly readers: PreviewReaders;
  readonly request?: MinecraftFilesRequest;
  /** Changes when the Minecraft folder may have been set up: the picker lists again. */
  readonly retry?: unknown;
  onClose(): void;
}

/** Whether More options starts open (remembered, or an end-to-end run that opens them all). */
function moreStartsOpen(): boolean {
  return (
    rememberedMoreOptions(MORE_KEY) ??
    (typeof window !== 'undefined' && window.msmMoreOptionsOpen === true)
  );
}

export function MinecraftFilesDialog(props: MinecraftFilesDialogProps) {
  const { host } = props;
  const request = props.request ?? {};
  const way = request.way ?? 'change';
  const loaded = useMinecraftCatalogue(host, props.retry);
  const [query, setQuery] = useState(request.query ?? '');
  const [group, setGroup] = useState<string | null>(request.group ?? null);
  const [folder, setFolder] = useState<string>('all');
  const [showIds, setShowIds] = useState(moreStartsOpen);
  const [selected, setSelected] = useState<MinecraftEntry | null>(null);
  const [naming, setNaming] = useState(false);
  const [lining, setLining] = useState(false);
  const [takingOut, setTakingOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const soundSources = useSoundSources();
  const [error, setError] = useState<string | null>(null);
  const searchId = useId();
  const search = useRef<HTMLInputElement | null>(null);
  // What had the focus when the dialog opened (a tile, a Studio's button): it gets it back on
  // closing. Radix gives it to a `Dialog.Trigger`, which this dialog has none of.
  const [opener] = useState(() =>
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null),
  );
  const readFiles = host.readFiles;
  const read = useMemo(() => batchedReader({ readFiles }), [readFiles]);
  const ready = loaded.state === 'ready';
  // The search takes the focus once the list is there (not through `autoFocus`, which would
  // make Radix give the focus back to the search rather than to the opener on closing).
  useEffect(() => {
    if (ready) search.current?.focus();
  }, [ready]);

  const entries = loaded.state === 'ready' ? loaded.catalogue.entries : null;
  const words = useMemo(() => searchWords(query), [query]);
  const found = useMemo(
    () => (entries === null ? [] : entries.filter((entry) => matches(entry, words, showIds))),
    [entries, words, showIds],
  );
  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of found) counts.set(entry.group, (counts.get(entry.group) ?? 0) + 1);
    const present = new Set(entries?.map((entry) => entry.group) ?? []);
    return MINECRAFT_GROUPS.filter((each) => present.has(each.id)).map((each) => ({
      id: each.id as MinecraftGroupId,
      label: each.label,
      count: counts.get(each.id) ?? 0,
    }));
  }, [entries, found]);
  const shownGroup = groups.some((each) => each.id === group) ? group : (groups[0]?.id ?? null);
  const inGroup = useMemo(() => {
    const here = found.filter((entry) => entry.group === shownGroup);
    if (shownGroup !== 'pictures') return here;
    // Pictures in the texture picker's folders and order (one list of words, ADR 0150 D4).
    const order = sortFolders(here.map(pictureFolderOf));
    return here
      .map((entry, index) => ({ entry, index, at: order.indexOf(pictureFolderOf(entry)) }))
      .sort((a, b) => a.at - b.at || a.index - b.index)
      .map((each) => each.entry);
  }, [found, shownGroup]);
  const folders = useMemo(
    () =>
      shownGroup !== 'pictures'
        ? []
        : sortFolders(
            (entries ?? []).filter((entry) => entry.group === 'pictures').map(pictureFolderOf),
          ),
    [entries, shownGroup],
  );
  const listed = useMemo(
    () =>
      folder === 'all' || shownGroup !== 'pictures'
        ? inGroup
        : inGroup.filter((entry) => pictureFolderOf(entry) === folder),
    [inGroup, folder, shownGroup],
  );

  // A selection the project changes under (an undo) keeps its entry; another catalogue drops it.
  useEffect(() => {
    if (selected === null || entries === null) return;
    if (!entries.some((entry) => entryKey(entry) === entryKey(selected))) setSelected(null);
  }, [entries, selected]);

  const choose = (entry: MinecraftEntry): void => {
    setSelected(entry);
    setNaming(false);
    setLining(false);
    setTakingOut(false);
    setError(null);
  };

  // The request names a file (a change's banner asks for its line list): pick it once listed.
  const asked = useRef(request.select);
  useEffect(() => {
    const wanted = asked.current;
    if (wanted === undefined || entries === null) return;
    asked.current = undefined;
    const entry = entries.find((each) => each.packPath === wanted || each.path === wanted);
    if (entry === undefined) return;
    setGroup(entry.group);
    setSelected(entry);
    setLining(isLinesFile(entry));
  }, [entries]);

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await action();
      props.onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };
  const change = (entry: MinecraftEntry): Promise<void> => {
    // A text file is changed through its line list, whose Save is the step.
    if (isLinesFile(entry)) {
      setSelected(entry);
      setNaming(false);
      setLining(true);
      return Promise.resolve();
    }
    return run(() => changeEntry(host, entry));
  };
  const start = (entry: MinecraftEntry, name: string): Promise<void> =>
    run(() => startEntry(host, entry, name));
  const startable = selected !== null && canStartFrom(selected) && host.namespace !== null;
  const changed = selected !== null && projectChanges(selected, host.project);
  const outable = selected !== null && host.project !== null && takeOutWhat(selected) !== null;
  const takenOut = outable && isTakenOut(host.project, selected.packPath);
  const nameOf = (id: string): string =>
    entries?.find((entry) => entry.id === id && entry.group === selected?.group)?.name ??
    id.slice(id.lastIndexOf('/') + 1).replace(/_/g, ' ');

  const changeButton = selected !== null && (
    <button
      type="button"
      key="change"
      data-testid="mc-files-change"
      className={way === 'change' ? primaryButtonClass : secondaryButtonClass}
      disabled={busy}
      onClick={() => void change(selected)}
    >
      {changed ? 'Open my change' : 'Change this in Minecraft'}
    </button>
  );
  const startButton = selected !== null && (
    <button
      type="button"
      key="start"
      data-testid="mc-files-start"
      className={way === 'start' ? primaryButtonClass : secondaryButtonClass}
      disabled={busy || !startable}
      onClick={() => {
        setNaming(true);
        setError(null);
      }}
    >
      Start from this…
    </button>
  );

  const title =
    way === 'start' ? 'Start from something in Minecraft' : 'Change something in Minecraft';
  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <DialogContent
          size="large"
          aria-describedby={undefined}
          data-testid="mc-files-dialog"
          onOpenAutoFocus={(event) => {
            // The search takes it once the files are listed; until then the dialog itself.
            event.preventDefault();
            (event.currentTarget as HTMLElement | null)?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener?.isConnected === true) opener.focus();
          }}
          className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-2 rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="font-semibold text-base">{title}</Dialog.Title>
          {loaded.state === 'not-set-up' && (
            <div
              role="status"
              data-testid="mc-files-not-set-up"
              className="flex flex-wrap items-center gap-2 rounded border border-warning px-3 py-2 text-sm"
            >
              <span>{NOT_SET_UP_WORDS}</span>
              <Button data-testid="mc-files-set-up" onClick={() => host.openSetUp()}>
                Set up Minecraft folder
              </Button>
            </div>
          )}
          {loaded.state === 'loading' && (
            <p className="text-muted text-sm">Reading your Minecraft's files…</p>
          )}
          {loaded.state === 'failed' && (
            <p role="alert" className="text-error text-sm">
              Your Minecraft's files could not be read: {loaded.message}
            </p>
          )}
          {loaded.state === 'ready' && (
            <>
              <p className="text-muted text-xs">
                Pick one of Minecraft's own files from your game. Start your own thing from it, or
                change it so the game uses yours.
              </p>
              <div className="flex flex-wrap items-start gap-2">
                <label htmlFor={searchId} className="sr-only">
                  Search Minecraft's files
                </label>
                <input
                  id={searchId}
                  data-testid="mc-files-search"
                  className={`${fieldClass} flex-1`}
                  placeholder="Search: stone, cow, diamond sword, plains…"
                  ref={search}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <MoreOptions storageKey={MORE_KEY} onOpenChange={setShowIds}>
                  <p className="text-muted text-xs">
                    Ids show in the list, and the search finds them too.
                  </p>
                </MoreOptions>
              </div>
              <div className="flex min-h-0 flex-1 gap-3">
                <nav aria-label="Groups" className="flex w-48 shrink-0 flex-col overflow-auto">
                  <ul className="flex flex-col gap-0.5">
                    {groups.map((each) => (
                      <li key={each.id}>
                        <button
                          type="button"
                          data-testid={`mc-files-group-${each.id}`}
                          aria-current={each.id === shownGroup ? 'true' : undefined}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-left text-sm ${
                            each.id === shownGroup
                              ? 'bg-accent/15 font-medium text-text'
                              : 'text-text hover:bg-bg'
                          }`}
                          onClick={() => {
                            setGroup(each.id);
                            setFolder('all');
                          }}
                        >
                          <span>{each.label}</span>
                          <span className="text-muted text-xs">{each.count}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </nav>
                <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1">
                  {folders.length > 1 && (
                    <div className="flex flex-wrap gap-1" role="toolbar" aria-label="Folders">
                      {['all', ...folders].map((each) => (
                        <Button
                          key={each}
                          data-testid={`mc-files-folder-${each}`}
                          aria-pressed={folder === each}
                          className={folder === each ? 'border-accent text-accent' : undefined}
                          onClick={() => setFolder(each)}
                        >
                          {each === 'all' ? 'All' : pictureFolderLabel(each)}
                        </Button>
                      ))}
                    </div>
                  )}
                  <p className="text-muted text-xs" data-testid="mc-files-count">
                    {listed.length === 1 ? '1 file' : `${listed.length} files`}
                  </p>
                  {listed.length === 0 ? (
                    <p className="text-muted text-sm" data-testid="mc-files-none">
                      Nothing in{' '}
                      {shownGroup === null
                        ? 'this group'
                        : groupLabel(shownGroup as MinecraftGroupId)}{' '}
                      matches. Try another word or another group.
                    </p>
                  ) : (
                    <EntryList
                      entries={listed}
                      selected={selected}
                      onSelect={choose}
                      onActivate={(entry) => {
                        if (way === 'start' && canStartFrom(entry) && host.namespace !== null) {
                          setNaming(true);
                          return;
                        }
                        void change(entry);
                      }}
                      showIds={showIds}
                      read={read}
                      label={`${shownGroup === null ? '' : groupLabel(shownGroup as MinecraftGroupId)}: Minecraft's files`}
                    />
                  )}
                </div>
                <div
                  className="flex min-h-0 w-80 shrink-0 flex-col gap-2"
                  data-testid="mc-files-pick"
                >
                  {selected === null ? (
                    <p className="text-muted text-sm">Pick something to see it here.</p>
                  ) : (
                    <>
                      <h3 className="font-medium text-sm">{selected.name}</h3>
                      {showIds && <p className="font-mono text-muted text-xs">{selected.id}</p>}
                      {lining ? (
                        <Suspense fallback={<p className="text-muted text-sm">Loading…</p>}>
                          <TextLinesStep
                            host={host}
                            entry={selected}
                            readProject={props.readers.readProject}
                            sources={{
                              project: host.project,
                              readProject: props.readers.readProject,
                              vanillaAssets: props.readers.vanillaAssets,
                              sounds: soundSources.sounds,
                            }}
                            busy={busy}
                            onSave={(save) => void run(save)}
                            onBack={() => setLining(false)}
                          />
                        </Suspense>
                      ) : (
                        <EntryPreview host={host} entry={selected} readers={props.readers} />
                      )}
                      {lining ? null : naming && host.namespace !== null ? (
                        <NameStep
                          entry={selected}
                          project={host.project}
                          namespace={host.namespace}
                          busy={busy}
                          onStart={(name) => void start(selected, name)}
                          onBack={() => setNaming(false)}
                        />
                      ) : takingOut ? (
                        <TakeOutStep
                          host={host}
                          entry={selected}
                          nameOf={nameOf}
                          busy={busy}
                          onTakeOut={(action) => void run(action)}
                          onBack={() => setTakingOut(false)}
                        />
                      ) : (
                        <div className="flex flex-col gap-2">
                          <div className="flex flex-wrap gap-2">
                            {way === 'start'
                              ? [startButton, changeButton]
                              : [changeButton, startButton]}
                          </div>
                          <p className="text-muted text-xs" data-testid="mc-files-change-line">
                            {CHANGES_MINECRAFT_WORDS}
                          </p>
                          {!startable && (
                            <p className="text-muted text-xs" data-testid="mc-files-start-why">
                              {host.namespace === null
                                ? 'Starting your own needs a mod open.'
                                : ONLY_CHANGE_WORDS}
                            </p>
                          )}
                          {outable &&
                            (takenOut ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm" data-testid="mc-files-taken-out">
                                  {TAKEN_OUT_WORDS}
                                </p>
                                <Button
                                  data-testid="mc-files-put-back-in"
                                  disabled={busy}
                                  onClick={() => void run(() => takeOut(host, selected, false))}
                                >
                                  Put it back in the game
                                </Button>
                              </div>
                            ) : (
                              <div>
                                <Button
                                  data-testid="mc-files-take-out"
                                  disabled={busy}
                                  onClick={() => {
                                    setTakingOut(true);
                                    setError(null);
                                  }}
                                >
                                  Take it out of the game…
                                </Button>
                              </div>
                            ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </>
          )}
          {error !== null && (
            <p role="alert" data-testid="mc-files-error" className="text-error text-sm">
              {error}
            </p>
          )}
          <div className="flex justify-end">
            <Dialog.Close asChild>
              <Button data-testid="mc-files-close">Close</Button>
            </Dialog.Close>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

/** The painter request the window opens (its `paint` dialog's fields). */
export interface PainterRequest {
  readonly namespace: string;
  readonly path: string;
  readonly bytes: Uint8Array | null;
  readonly isNew: boolean;
  readonly mcmeta: Uint8Array | null;
  readonly title: string;
}

/** What the window hands the picker (kept small: it is in the window's first paint). */
export interface AppMinecraftFilesProps {
  readonly minecraft: Pick<MsmBridge['minecraft'], 'listFiles' | 'readFiles' | 'readNames'>;
  readonly session: Pick<
    ProjectSession,
    'registry' | 'referencesForRename' | 'applyChangeset' | 'readAsset'
  >;
  readonly target: TargetFacts | null;
  readonly project: Project | null;
  /** The user's own namespace, `undefined` without one. */
  readonly namespace: string | undefined;
  readonly vanilla: VanillaAssetReader | null;
  readonly projectRoot: string | null;
  readonly request: MinecraftFilesRequest;
  readonly retry: unknown;
  /** The project's pictures changed. */
  assetsChanged(): void;
  /** Opens the painter. */
  paint(request: PainterRequest): void;
  openSetUp(): void;
  onClose(): void;
}

/** Selects an element and opens its Studio (Try it steps aside). */
function openElement(id: ResourceLocation, key?: string): void {
  useTryItStore.getState().close();
  // A sound event's key goes as a pointer to it: the Sounds Studio shows that event (B1227).
  const pointer = key === undefined ? null : `/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
  useUiStore.getState().navigateTo(id, pointer);
}

/** Says a sentence in the status line. */
function say(text: string, error = false): void {
  useUiStore.getState().setMessage({ kind: error ? 'error' : 'info', text });
}

/** The picker over the window's session and bridge (`App.tsx` loads this lazily). */
export default function AppMinecraftFiles(props: AppMinecraftFilesProps) {
  const { minecraft, session, target, project } = props;
  const mcVersion = target?.mcVersion ?? null;
  const kinds = useMemo(() => session.registry.all(), [session]);
  const readFiles = useCallback(
    async (paths: readonly string[]) =>
      mcVersion === null || minecraft.readFiles === undefined
        ? []
        : await minecraft.readFiles(mcVersion, paths),
    [minecraft, mcVersion],
  );
  const { assetsChanged, paint, openSetUp } = props;
  const host = useMemo<MinecraftFilesHost>(
    () => ({
      mcVersion,
      target,
      kinds,
      project,
      namespace: props.namespace ?? null,
      listFiles: async () =>
        mcVersion === null || minecraft.listFiles === undefined
          ? null
          : await minecraft.listFiles(mcVersion),
      readFiles,
      names: async () =>
        target === null ? null : ((await minecraft.readNames?.(target.id)) ?? null),
      referencesForRename: (state, id) => session.referencesForRename(state, id),
      apply: async (change, done) => {
        if (change.items.length > 0 || change.writes.length > 0) {
          await session.applyChangeset(change.items, change.label, { writes: change.writes });
          if (change.writes.length > 0 || change.items.some((item) => item.op === 'asset')) {
            assetsChanged();
          }
        }
        if ('element' in change.opens) openElement(change.opens.element, change.opens.key);
        if (done !== '') say(done);
      },
      paint: (request) => {
        (request.existing
          ? session.readAsset(request.namespace, request.path)
          : Promise.resolve(request.bytes)
        ).then(
          (bytes) =>
            paint({
              namespace: request.namespace,
              path: request.path,
              bytes,
              isNew: !request.existing,
              mcmeta: request.sidecar,
              title: request.title,
            }),
          (error: unknown) =>
            say(
              `Cannot open the picture: ${error instanceof Error ? error.message : String(error)}`,
              true,
            ),
        );
      },
      openSetUp,
    }),
    [
      mcVersion,
      target,
      kinds,
      project,
      props.namespace,
      minecraft,
      readFiles,
      session,
      assetsChanged,
      paint,
      openSetUp,
    ],
  );
  const readers = useMemo<PreviewReaders>(
    () => ({
      vanillaAssets: props.vanilla,
      projectRoot: props.projectRoot,
      readProject: async (path) => {
        const match = /^assets\/([^/]+)\/(.+)$/.exec(path);
        if (match === null) return null;
        return await session.readAsset(match[1] as string, match[2] as string).catch(() => null);
      },
    }),
    [props.vanilla, props.projectRoot, session],
  );
  return (
    <MinecraftFilesDialog
      host={host}
      readers={readers}
      request={props.request}
      retry={props.retry}
      onClose={props.onClose}
    />
  );
}
