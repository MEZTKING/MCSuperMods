/**
 * The Modpack Studio (B750, PLAN-game-studio D14; ADR 0046 D2): the Modpacks dialog grown into a
 * view in the editor area. The remembered modpacks on the left; the chosen one's name and
 * Minecraft version, **Your mods in it** as cards drawn as Home's Your mods draws a mod,
 * **Mods from Modrinth**, **What players get** (the mods list as the launcher will show it, live),
 * **Its own instance** (B751) and, under More options, its version, summary, folder and files;
 * then **Export modpack (.mrpack)…** and **Test modpack in Minecraft**. Modpacks stay files of
 * their own (ADR 0046 D1), never project elements.
 *
 * The app renders it as a lazy view behind `modpack-store.ts`'s `open`, as the Game and map
 * Studio is rendered. Test modpack runs in the modpack's own instance through the offer card
 * (B767, `test-modpack.ts`); the shared MCSuperMods Test instance is never cleared from here.
 *
 * Test ids kept from the dialog: `modpacks-dialog` (the view), `modpacks-dialog-intro`,
 * `modpack-list`, `modpack-entry`, `modpack-new`, `modpack-add-existing`, `modpack-forget`,
 * `modpack-details`, `modpack-name`, `modpack-members`, `modpack-member`,
 * `modpack-add-open-project`, `modpack-add-project`, `modpack-mods`, `modpack-mod-input`,
 * `modpack-add-mod`, `modpack-update-mods`, `modpack-version`, `modpack-summary`,
 * `modpack-folder`, `modpack-member-paths`, `modpack-mod-files`, `modpack-export`,
 * `modpack-test`, `modpack-message`, `modpack-problems`, `modpacks-close`; More options key
 * `dialog-modpacks`. New: `modpack-target`, `modpack-mod`, `modpack-mod-remove`,
 * `modpack-player-files`, and those of `MemberCards.tsx`, `PlayersGet.tsx` and
 * `ModpackInstance.tsx`.
 *
 * @packageDocumentation
 */

import type { Modpack } from '@msm/core';
import type { Problem, TargetFacts } from '@msm/plugin-api';
import { X } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  InstancesPlatform,
  ModpackListEntry,
  ModpackMemberSummary,
  ModpackView,
  PlatformAdapter,
} from '../../../shared/platform';
import { fieldClass } from '../components/NewElementDialog';
import { imageDataUrl } from '../components/texture-editor/png-canvas';
import { Button } from '../components/ui/Button';
import { MoreOptions } from '../components/ui/MoreOptions';
import { PageColumn } from '../components/ui/PageColumn';
import { targetLabel } from '../components/wizard/wizard-model';
import type { ProjectSession } from '../session/project-session';
import {
  type InstanceOfferInput,
  type InstanceOfferOutcome,
  useInstancesStore,
} from '../store/instances-store';
import { buildModpackJars, modpackMrpack } from './build';
import { MemberCards } from './MemberCards';
import { ModpackInstance } from './ModpackInstance';
import { PlayersGet } from './PlayersGet';
import { whatPlayersGet } from './players-get';
import {
  bridgeInstances,
  MODPACK_TEST_WORDS,
  modpackTestMessage,
  offerModpackInstance,
} from './test-modpack';
import { modRows } from './upgrade';

/** The Studio's title. */
export const MODPACK_STUDIO_TITLE = 'Modpack Studio';

/** The Studio's first line: what it does, in the user's words (ADR 0130 D2). */
export const MODPACKS_DIALOG_INTRO =
  'A modpack puts several of your mods together. Each mod stays in its own folder; save the modpack as one Modrinth file (.mrpack) or test all its mods together in Minecraft.';

/** The instances service the Studio uses: `plan` for Test modpack, the rest for Its own instance. */
export type ModpackStudioInstances = Pick<InstancesPlatform, 'plan'> &
  Partial<Pick<InstancesPlatform, 'list' | 'remove' | 'showInFolder'>>;

/** Props of {@link ModpackStudio}. */
export interface ModpackStudioProps {
  session: ProjectSession;
  modpacks: NonNullable<PlatformAdapter['modpacks']>;
  testInMinecraft: PlatformAdapter['testInMinecraft'];
  saveFile: PlatformAdapter['dialogs']['saveFile'];
  /** The Minecraft versions offered (the session's available targets). */
  targets: readonly TargetFacts[];
  /** The open project's folder, offered by "Add the open mod". */
  currentProjectRoot: string | null;
  /** The target a new modpack starts with. */
  defaultTargetId: string;
  /** Opens a member project in the window (closing the Studio). */
  onOpenProject(root: string): void;
  onClose(): void;
  /** The instances service for the modpack's own instance; `window.msm.instances` by default. */
  instances?: ModpackStudioInstances | null;
  /** The offer card; defaults to the instances store's `offer` (ADR 0133 D3). */
  offer?(input: InstanceOfferInput): Promise<InstanceOfferOutcome>;
  /** The modpack to show first (Home's Your modpacks, the last one shown). */
  initialRoot?: string | null;
  /** Told the modpack shown now, so the Studio opens on it next time. */
  onChoose?(root: string | null): void;
  /** Told when the remembered list may have changed (Home's Your modpacks reads it again). */
  onListChanged?(): void;
}

/** The preload's shell, or `null` (a browser preview, a test double). */
function shellOf(): { showItemInFolder(path: string): Promise<void> } | null {
  return (
    (globalThis as { msm?: { shell?: { showItemInFolder(path: string): Promise<void> } } }).msm
      ?.shell ?? null
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The Modpack Studio (the default export is the lazy chunk's). */
export function ModpackStudio(props: ModpackStudioProps) {
  const { modpacks } = props;
  // The host's callbacks, read when called, so a new function each render changes nothing.
  const callbacks = useRef({ onChoose: props.onChoose, onListChanged: props.onListChanged });
  callbacks.current = { onChoose: props.onChoose, onListChanged: props.onListChanged };
  const [list, setList] = useState<ModpackListEntry[]>([]);
  const [view, setView] = useState<ModpackView | null>(null);
  const [draft, setDraft] = useState<Pick<Modpack, 'name' | 'version' | 'summary'> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    kind: 'info' | 'error';
    text: string;
    /** The written file, reached by **Show in folder** rather than said in the line (B1203). */
    file?: string;
  } | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [modInput, setModInput] = useState('');
  const [summaries, setSummaries] = useState<ReadonlyMap<string, ModpackMemberSummary>>(new Map());
  const [instanceRevision, setInstanceRevision] = useState(0);
  const ids = {
    title: useId(),
    name: useId(),
    version: useId(),
    summary: useId(),
    target: useId(),
    mod: useId(),
    members: useId(),
    mods: useId(),
  };
  const instances = props.instances === undefined ? bridgeInstances() : props.instances;

  const refreshList = useCallback(async (): Promise<ModpackListEntry[]> => {
    const next = await modpacks.list();
    setList(next);
    return next;
  }, [modpacks]);

  const show = useCallback((next: ModpackView | null): void => {
    setView(next);
    setDraft(
      next === null
        ? null
        : {
            name: next.modpack.name,
            version: next.modpack.version,
            ...(next.modpack.summary === undefined ? {} : { summary: next.modpack.summary }),
          },
    );
    setProblems([]);
    callbacks.current.onChoose?.(next?.root ?? null);
  }, []);

  // The list, then the modpack asked for when the Studio opened (Home's card, or the last one).
  const [initialRoot] = useState(props.initialRoot ?? null);
  useEffect(() => {
    let live = true;
    refreshList().then(
      async (entries) => {
        const first = entries.find((entry) => entry.root === initialRoot && entry.found);
        if (first === undefined || !live) return;
        const read = await modpacks.read(first.root);
        if (live) show(read);
      },
      (error: unknown) => {
        if (live) setMessage({ kind: 'error', text: messageOf(error) });
      },
    );
    return () => {
      live = false;
    };
  }, [refreshList, modpacks, initialRoot, show]);

  // The member cards' pictures and counts, read again whenever the modpack is read.
  useEffect(() => {
    if (view === null || modpacks.memberSummary === undefined) {
      setSummaries(new Map());
      return;
    }
    let live = true;
    const read = modpacks.memberSummary.bind(modpacks);
    const found = view.members.filter((member) => member.found);
    void Promise.all(
      found.map(async (member) => {
        try {
          return [member.path, await read(view.root, member.path)] as const;
        } catch {
          return null;
        }
      }),
    ).then((entries) => {
      if (!live) return;
      setSummaries(
        new Map(entries.filter((entry): entry is NonNullable<typeof entry> => entry !== null)),
      );
    });
    return () => {
      live = false;
    };
  }, [view, modpacks]);

  const pictures = useMemo(() => {
    const out = new Map<string, string>();
    for (const [path, summary] of summaries) {
      if (summary.picture !== null) out.set(path, imageDataUrl(summary.picture));
    }
    return out;
  }, [summaries]);

  /** Runs `action` with a busy label and reports its error. */
  const run = async (label: string, action: () => Promise<void>): Promise<void> => {
    setBusy(label);
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage({ kind: 'error', text: messageOf(error) });
    } finally {
      setBusy(null);
    }
  };

  const listChanged = async (): Promise<void> => {
    await refreshList();
    callbacks.current.onListChanged?.();
  };

  const select = (root: string): Promise<void> =>
    run('Opening…', async () => show(await modpacks.read(root)));

  const save = (next: Modpack): Promise<void> =>
    run('Saving…', async () => {
      if (view === null) return;
      show(await modpacks.write(view.root, next));
      await listChanged();
    });

  const saveDetails = (): void => {
    if (view === null || draft === null) return;
    const summary = draft.summary?.trim() ?? '';
    const { summary: _old, ...rest } = view.modpack;
    const next: Modpack = {
      ...rest,
      name: draft.name.trim() === '' ? view.modpack.name : draft.name.trim(),
      version: draft.version.trim() === '' ? view.modpack.version : draft.version.trim(),
      ...(summary === '' ? {} : { summary }),
    };
    if (JSON.stringify(next) !== JSON.stringify(view.modpack)) void save(next);
  };

  const build = async (current: ModpackView) => {
    const result = await buildModpackJars(
      props.session,
      modpacks,
      current,
      (member, index, total) => setBusy(`Building ${member} (${index + 1} of ${total})…`),
    );
    setProblems(result.problems);
    return result;
  };

  const targetOf = (current: ModpackView): TargetFacts | undefined =>
    props.targets.find((target) => target.id === current.modpack.targetId);

  const exportMrpack = (): Promise<void> =>
    run('Building…', async () => {
      if (view === null) return;
      const target = targetOf(view);
      if (target === undefined)
        throw new Error(`Unknown Minecraft version ${view.modpack.targetId}.`);
      const built = await build(view);
      if (!built.ok) {
        setMessage({ kind: 'error', text: 'Nothing was exported: fix the problems below first.' });
        return;
      }
      const { fileName, data } = modpackMrpack(view.modpack, target, built.jars);
      const location = await props.saveFile({
        title: 'Export modpack',
        defaultName: fileName,
        filters: [{ name: 'Modrinth modpack', extensions: ['mrpack'] }],
        data,
      });
      if (location !== null) {
        setMessage({
          kind: 'info',
          text: `Exported ${built.jars.length} mod(s) as one modpack file.`,
          file: location,
        });
      }
    });

  const testModpack = (): Promise<void> =>
    run('Building…', async () => {
      if (view === null) return;
      const built = await build(view);
      if (!built.ok) {
        setMessage({ kind: 'error', text: 'Nothing was installed: fix the problems below first.' });
        return;
      }
      const jars = built.jars.map((jar) => ({ modId: jar.modId, data: jar.data }));
      // B767: the modpack gets its own instance; the card says so the first time.
      try {
        const go = await offerModpackInstance(
          instances,
          props.offer ?? ((input) => useInstancesStore.getState().offer(input)),
          view.modpack.targetId,
          view.modpack.name,
          jars,
        );
        if (!go) return;
        setBusy(MODPACK_TEST_WORDS.installing);
        const result = await props.testInMinecraft.runModpack(
          view.modpack.targetId,
          jars,
          view.modpack.mods,
          view.modpack.name,
        );
        setMessage({ kind: 'info', text: modpackTestMessage(result) });
      } finally {
        // Its own instance may have been made or brought up to date.
        setInstanceRevision((count) => count + 1);
      }
    });

  /**
   * Switches the Minecraft version; pinned mods are files for the old version, so the
   * message points at Update mods (ADR 0046 D6).
   */
  const changeTarget = (targetId: string): Promise<void> =>
    run('Saving…', async () => {
      if (view === null) return;
      show(await modpacks.write(view.root, { ...view.modpack, targetId }));
      await listChanged();
      if (view.modpack.mods.length > 0) {
        setMessage({
          kind: 'info',
          text: 'The Minecraft version changed: choose Update mods to get the matching version of each Modrinth mod.',
        });
      }
    });

  /**
   * Looks every pinned mod up again for the modpack's Minecraft version, in one batched Modrinth
   * call for the whole pack by the pinned files' hashes (ADR 0136 F14, B1213), as the move's
   * **Check my mods** does.
   */
  const updateMods = (): Promise<void> =>
    run('Updating mods…', async () => {
      if (view === null) return;
      const gameVersion = targetOf(view)?.mcVersion ?? view.modpack.targetId;
      const pinned = view.modpack.mods;
      const updates =
        pinned.length === 0
          ? []
          : await modpacks.checkMods(
              pinned.map((mod) => mod.sha1),
              gameVersion,
            );
      const rows = modRows(pinned, updates);
      // A mod without a build is kept as it is: the user decides whether to remove it.
      const mods = rows.map((row) => (row.status === 'build' ? row.next : row.mod));
      const changed = rows.filter((row) => row.status === 'build' && !row.same).length;
      const missing = rows.filter((row) => row.status !== 'build').map((row) => row.mod.title);
      show(await modpacks.write(view.root, { ...view.modpack, mods }));
      setMessage({
        kind: missing.length === 0 ? 'info' : 'error',
        text:
          `${changed} mod(s) updated.` +
          (missing.length === 0
            ? ''
            : ` No version for this Minecraft version was found for: ${missing.join(', ')}. Remove them or try again later.`),
      });
    });

  const addMod = (): Promise<void> =>
    run('Looking up on Modrinth…', async () => {
      if (view === null) return;
      const target = targetOf(view);
      const lookup = await modpacks.lookupMod(modInput, target?.mcVersion ?? view.modpack.targetId);
      if (view.modpack.mods.some((mod) => mod.projectId === lookup.file.projectId)) {
        throw new Error(`${lookup.file.title} is already in the modpack.`);
      }
      show(
        await modpacks.write(view.root, {
          ...view.modpack,
          mods: [...view.modpack.mods, lookup.file],
        }),
      );
      setModInput('');
      // Fabric API is always in the pack; its project id is part of its CDN address.
      const fabricApiProject = target?.fabric?.apiModrinth?.url.split('/')[4];
      const missing = lookup.requiredProjects.filter(
        (id) => id !== fabricApiProject && !view.modpack.mods.some((mod) => mod.projectId === id),
      );
      setMessage({
        kind: 'info',
        text:
          `Added ${lookup.file.title} ${lookup.versionNumber}.` +
          (missing.length === 0
            ? ''
            : ` It also needs these Modrinth projects: ${missing.join(', ')}. Add them too.`),
      });
    });

  const labelOf = (entry: ModpackListEntry): string => entry.name ?? 'A modpack that was moved';
  const target = view === null ? undefined : targetOf(view);
  const players = view === null ? [] : whatPlayersGet(view, summaries, target);
  const instanceService = useMemo(
    () =>
      instances !== null &&
      instances.list !== undefined &&
      instances.remove !== undefined &&
      instances.showInFolder !== undefined
        ? {
            list: instances.list.bind(instances),
            remove: instances.remove.bind(instances),
            showInFolder: instances.showInFolder.bind(instances),
          }
        : null,
    [instances],
  );

  const makeModpack = (): void =>
    void run('Creating…', async () => {
      const created = await modpacks.create('My modpack', props.defaultTargetId);
      if (created === null) return;
      await listChanged();
      show(created);
    });
  const addExisting = (): void =>
    void run('Opening…', async () => {
      const added = await modpacks.addExisting();
      if (added === null) return;
      await listChanged();
      show(added);
    });
  // Nothing made yet (ADR 0143 D22): one sentence and the action that fills the page, centred.
  const empty = list.length === 0 && view === null;

  return (
    <section
      aria-labelledby={ids.title}
      data-testid="modpacks-dialog"
      className="flex size-full min-h-0 flex-col overflow-auto py-4 text-text"
    >
      <PageColumn className="@container flex flex-col gap-3 [&>*]:shrink-0">
        <header className="flex flex-wrap items-center gap-2">
          <h2 id={ids.title} className="min-w-0 flex-1 font-semibold text-lg">
            {MODPACK_STUDIO_TITLE}
          </h2>
          <Button data-testid="modpacks-close" onClick={props.onClose}>
            <X size={14} aria-hidden />
            Close
          </Button>
        </header>
        <p className="max-w-prose text-sm" data-testid="modpacks-dialog-intro">
          {MODPACKS_DIALOG_INTRO}
        </p>
        {empty ? (
          <div
            className="mx-auto flex w-full max-w-[320px] flex-col items-center gap-3 py-10 text-center"
            data-testid="modpacks-empty"
          >
            <p className="text-base">No modpacks yet.</p>
            <button
              type="button"
              data-testid="modpack-new"
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-control border border-accent bg-accent px-4 font-semibold text-base text-on-accent hover:border-text disabled:cursor-default disabled:opacity-50"
              disabled={busy !== null}
              onClick={makeModpack}
            >
              Make a modpack
            </button>
            <Button
              data-testid="modpack-add-existing"
              disabled={busy !== null}
              onClick={addExisting}
            >
              Add existing modpack…
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 @3xl:flex-row">
            <nav
              aria-label="Your modpacks"
              className="flex flex-wrap gap-2 @3xl:w-56 @3xl:shrink-0 @3xl:flex-col"
            >
              <ul className="flex w-full flex-col gap-1" data-testid="modpack-list">
                {list.map((entry) => (
                  <li key={entry.root}>
                    <button
                      type="button"
                      data-testid="modpack-entry"
                      aria-current={view?.root === entry.root ? 'true' : undefined}
                      disabled={!entry.found || busy !== null}
                      className="w-full cursor-pointer rounded px-2 py-1 text-left text-sm hover:bg-bg aria-[current=true]:bg-bg aria-[current=true]:text-accent disabled:cursor-default disabled:text-muted"
                      onClick={() => void select(entry.root)}
                    >
                      {labelOf(entry)}
                    </button>
                  </li>
                ))}
              </ul>
              <Button data-testid="modpack-new" disabled={busy !== null} onClick={makeModpack}>
                New modpack…
              </Button>
              <Button
                data-testid="modpack-add-existing"
                disabled={busy !== null}
                onClick={addExisting}
              >
                Add existing modpack…
              </Button>
              {view !== null && (
                <Button
                  data-testid="modpack-forget"
                  disabled={busy !== null}
                  onClick={() =>
                    void run('Forgetting…', async () => {
                      await modpacks.forget(view.root);
                      show(null);
                      await listChanged();
                    })
                  }
                >
                  Forget this modpack
                </Button>
              )}
            </nav>

            {view === null && list.length > 0 && (
              <p className="text-muted text-sm">Choose a modpack on the left, or make a new one.</p>
            )}

            {view !== null && draft !== null && (
              <div className="flex min-w-0 flex-1 flex-col gap-4" data-testid="modpack-details">
                <div className="grid max-w-xl grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1 text-sm">
                  <label htmlFor={ids.name}>Name</label>
                  <input
                    id={ids.name}
                    className={fieldClass}
                    data-testid="modpack-name"
                    value={draft.name}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    onBlur={saveDetails}
                  />
                  <label htmlFor={ids.target}>Minecraft version</label>
                  <select
                    id={ids.target}
                    className={fieldClass}
                    data-testid="modpack-target"
                    value={view.modpack.targetId}
                    disabled={busy !== null}
                    onChange={(event) => void changeTarget(event.target.value)}
                  >
                    {props.targets.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {targetLabel(entry)}
                      </option>
                    ))}
                  </select>
                </div>

                <section className="flex flex-col gap-1" aria-labelledby={ids.members}>
                  <h3 id={ids.members} className="font-semibold text-sm">
                    Your mods in it
                  </h3>
                  <MemberCards
                    members={view.members}
                    summaries={summaries}
                    pictures={pictures}
                    targetId={view.modpack.targetId}
                    targets={props.targets}
                    busy={busy !== null}
                    onOpen={(member) => props.onOpenProject(member.root)}
                    onRemove={(member) =>
                      void save({
                        ...view.modpack,
                        projects: view.modpack.projects.filter(
                          (entry) => entry.path !== member.path,
                        ),
                      })
                    }
                  />
                  <div className="flex flex-wrap gap-2">
                    {props.currentProjectRoot !== null && (
                      <Button
                        data-testid="modpack-add-open-project"
                        disabled={busy !== null}
                        onClick={() =>
                          void run('Adding…', async () => {
                            const next = await modpacks.addProject(
                              view.root,
                              props.currentProjectRoot,
                            );
                            if (next !== null) show(next);
                          })
                        }
                      >
                        Add the open mod
                      </Button>
                    )}
                    <Button
                      data-testid="modpack-add-project"
                      disabled={busy !== null}
                      onClick={() =>
                        void run('Adding…', async () => {
                          const next = await modpacks.addProject(view.root, null);
                          if (next !== null) show(next);
                        })
                      }
                    >
                      Add a mod's folder…
                    </Button>
                  </div>
                </section>

                <section className="flex flex-col gap-1" aria-labelledby={ids.mods}>
                  <h3 id={ids.mods} className="font-semibold text-sm">
                    Mods from Modrinth
                  </h3>
                  <ul className="flex flex-col gap-1" data-testid="modpack-mods">
                    {view.modpack.mods.length === 0 && (
                      <li className="text-muted text-sm">
                        None yet. The Fabric mods every pack needs are always in it.
                      </li>
                    )}
                    {view.modpack.mods.map((mod) => (
                      <li
                        key={mod.projectId}
                        className="flex items-center gap-2 text-sm"
                        data-testid="modpack-mod"
                      >
                        <span className="font-medium">{mod.title}</span>
                        <span className="flex-1" />
                        <Button
                          aria-label={`Remove ${mod.title}`}
                          data-testid="modpack-mod-remove"
                          disabled={busy !== null}
                          onClick={() =>
                            void save({
                              ...view.modpack,
                              mods: view.modpack.mods.filter(
                                (entry) => entry.projectId !== mod.projectId,
                              ),
                            })
                          }
                        >
                          Remove
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor={ids.mod} className="text-sm">
                      Modrinth mod name or link
                    </label>
                    <input
                      id={ids.mod}
                      className={`${fieldClass} min-w-0 flex-1`}
                      data-testid="modpack-mod-input"
                      placeholder="sodium"
                      value={modInput}
                      onChange={(event) => setModInput(event.target.value)}
                    />
                    <Button
                      data-testid="modpack-add-mod"
                      disabled={busy !== null || modInput.trim() === ''}
                      onClick={() => void addMod()}
                    >
                      Add mod
                    </Button>
                    {view.modpack.mods.length > 0 && (
                      <Button
                        data-testid="modpack-update-mods"
                        disabled={busy !== null}
                        onClick={() => void updateMods()}
                      >
                        Update mods
                      </Button>
                    )}
                  </div>
                </section>

                <PlayersGet rows={players} />

                <ModpackInstance
                  instances={instanceService}
                  modpackName={view.modpack.name}
                  mcVersion={target?.mcVersion ?? null}
                  revision={instanceRevision}
                />

                <MoreOptions storageKey="dialog-modpacks">
                  <div className="grid max-w-xl grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1 text-sm">
                    <label htmlFor={ids.version}>Version</label>
                    <input
                      id={ids.version}
                      className={fieldClass}
                      data-testid="modpack-version"
                      value={draft.version}
                      onChange={(event) => setDraft({ ...draft, version: event.target.value })}
                      onBlur={saveDetails}
                    />
                    <label htmlFor={ids.summary}>Summary</label>
                    <input
                      id={ids.summary}
                      className={fieldClass}
                      data-testid="modpack-summary"
                      value={draft.summary ?? ''}
                      onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
                      onBlur={saveDetails}
                    />
                  </div>
                  <p className="text-muted text-xs" data-testid="modpack-folder">
                    Folder: {view.root}
                  </p>
                  {view.members.length > 0 && (
                    <ul className="text-muted text-xs" data-testid="modpack-member-paths">
                      {view.members.map((member) => (
                        <li key={member.path}>
                          {member.name ?? member.path}: {member.path}
                          {member.targetId === null ? '' : ` (${member.targetId})`}
                        </li>
                      ))}
                    </ul>
                  )}
                  {view.modpack.mods.length > 0 && (
                    <ul className="text-muted text-xs" data-testid="modpack-mod-files">
                      {view.modpack.mods.map((mod) => (
                        <li key={mod.projectId}>
                          {mod.title}: {mod.fileName}
                        </li>
                      ))}
                    </ul>
                  )}
                  {players.length > 0 && (
                    <ul className="text-muted text-xs" data-testid="modpack-player-files">
                      {players.map((row) => (
                        <li key={`${row.from}:${row.fileName ?? row.name}`}>
                          {row.name}: mods/{row.fileName ?? '(named when it is built)'}
                        </li>
                      ))}
                    </ul>
                  )}
                </MoreOptions>

                <div className="flex flex-wrap gap-2">
                  <Button
                    data-testid="modpack-export"
                    disabled={busy !== null}
                    onClick={() => void exportMrpack()}
                  >
                    Export modpack (.mrpack)…
                  </Button>
                  <Button
                    data-testid="modpack-test"
                    disabled={busy !== null}
                    onClick={() => void testModpack()}
                  >
                    Test modpack in Minecraft
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {busy !== null && (
          <p className="text-muted text-sm" role="status">
            {busy}
          </p>
        )}
        {message !== null && (
          <p
            className={message.kind === 'error' ? 'text-sm text-error' : 'text-sm'}
            role={message.kind === 'error' ? 'alert' : 'status'}
            data-testid="modpack-message"
          >
            {message.text}
            {message.file !== undefined && shellOf() !== null && (
              <>
                {' '}
                <Button
                  type="button"
                  data-testid="modpack-message-show"
                  onClick={() => {
                    const file = message.file;
                    if (file === undefined) return;
                    shellOf()
                      ?.showItemInFolder(file)
                      .catch((error: unknown) =>
                        setMessage({ kind: 'error', text: `Show in folder: ${messageOf(error)}` }),
                      );
                  }}
                >
                  Show in folder
                </Button>
              </>
            )}
          </p>
        )}
        {problems.length > 0 && (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm" data-testid="modpack-problems">
            {problems.map((problem, index) => (
              <li key={index}>{problem.message}</li>
            ))}
          </ul>
        )}
      </PageColumn>
    </section>
  );
}

export default ModpackStudio;
