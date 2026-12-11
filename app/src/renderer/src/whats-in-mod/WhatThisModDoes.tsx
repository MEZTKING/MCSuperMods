/**
 * **What this mod does** (ADR 0151 D8, default 9; B1248): one page, for any mod, that says what
 * it adds and what it changes in plain words, every line opening its element in its Studio
 * (where its live view follows every edit) or its file in its view. A lazy chunk over the editor
 * area, opened from the sidebar's link, My things' link, the palette and after **Bring it in**
 * (`open.ts`).
 *
 * The page follows edits: its model (`model.ts`) is built again from the expanded project 300 ms
 * after the mod last changed, as Try it's files are (`tryit/session-source.ts`). Its parts come
 * from `parts/` (`parts/index.ts`), so later briefs add theirs without a shared file.
 *
 * Test ids: `whats-in-mod` (with `data-revision`, counting builds, and `data-built-ms`, the last
 * build's time), `whats-in-mod-summary`, `whats-in-mod-part-<id>`, `whats-in-mod-close`.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type BringInPlaces, bringInPlaces, placePackFile } from '../bring-in/places';
import { Button, iconButtonClass } from '../components/ui/Button';
import type { VanillaAssetReader } from '../preview/model-chain';
import type { ProjectSession, SessionSnapshot } from '../session/project-session';
import type { SelectedElement } from '../store/ui-store';
import { useTryItStore } from '../tryit/tryit-store';
import { type WhatsInModModel, whatsInModModel } from './model';
import { WHATS_IN_MOD_PARTS, type WhatsInModHost, type WhatsInModPart } from './parts';

/**
 * The page's name (`open.ts`'s `WHATS_IN_MOD`, written again so the page's chunk shares no module
 * with the first paint's: a shared module is split out of it, which costs first-paint bytes).
 */
const WHATS_IN_MOD = 'What this mod does';

/** How long after the mod last changed the page is built again (Try it's files' 300 ms). */
export const WHATS_IN_MOD_DEBOUNCE_MS = 300;

/** Whether a project holds files kept as is (so the places are worth loading). */
function holdsKept(project: Project | null): boolean {
  return (
    project?.namespaces.some((namespace) =>
      namespace.assets.some((asset) => asset.path.startsWith('kept/')),
    ) === true
  );
}

/**
 * The page's model for a snapshot: the expanded project's (the saved one when the expansion
 * cannot be made), with the session's changes to Minecraft and, when `places` are given, which
 * kept files can be made editable.
 */
export async function buildWhatsInMod(
  session: Pick<ProjectSession, 'expandedProject'>,
  snapshot: Pick<SessionSnapshot, 'project' | 'minecraftChanges'>,
  places: BringInPlaces | null,
): Promise<WhatsInModModel | null> {
  const saved = snapshot.project;
  if (saved === null) return null;
  let project = saved;
  let origins: Awaited<ReturnType<ProjectSession['expandedProject']>>['origins'] | undefined;
  try {
    const expansion = await session.expandedProject();
    project = expansion.project;
    origins = expansion.origins;
  } catch {
    // No schemas yet (no Minecraft target loaded): the saved project as it is.
  }
  const changes = snapshot.minecraftChanges;
  return whatsInModModel({
    project,
    saved,
    ...(origins === undefined ? {} : { origins }),
    ...(changes === undefined
      ? {}
      : { minecraftChanges: changes.records, minecraftListed: changes.listed }),
    ...(places === null
      ? {}
      : {
          editable: (packPath: string, layer: 'datapack' | 'resourcepack') =>
            placePackFile(packPath, places, { isMod: false, rootLayer: layer }).place === 'element',
        }),
  });
}

/** Props of {@link WhatThisModDoes}. */
export interface WhatThisModDoesProps {
  readonly session: ProjectSession;
  /** Minecraft's pictures and models from the user's own game, or `null` when not set up. */
  readonly vanillaAssets: VanillaAssetReader | null;
  /** Reads a file of the mod by its project path (`assets/<ns>/…`). */
  readonly readProject?: (path: string) => Promise<Uint8Array | null>;
  /** Opens an element in its Studio (the window's `navigateTo`); the page then closes itself. */
  onOpen(ref: SelectedElement, pointer: null): void;
  /** Opens the Minecraft folder settings. */
  onSetUp(): void;
  onClose(): void;
  /** The parts to show (tests); every part of `parts/` by default. */
  readonly parts?: readonly WhatsInModPart[];
}

/** The page. */
export default function WhatThisModDoes(props: WhatThisModDoesProps) {
  const { session } = props;
  const parts = props.parts ?? WHATS_IN_MOD_PARTS;
  const [snapshot, setSnapshot] = useState<SessionSnapshot>(session.snapshot);
  const [model, setModel] = useState<WhatsInModModel | null>(null);
  const [revision, setRevision] = useState(0);
  const [builtMs, setBuiltMs] = useState(0);
  const [places, setPlaces] = useState<BringInPlaces | null>(null);

  useEffect(() => session.subscribe((next) => setSnapshot(next)), [session]);

  // The places, for Make it editable, only for a mod with kept files (once a version).
  const needsPlaces = holdsKept(snapshot.project);
  const targetId = snapshot.project?.targets[0] ?? null;
  useEffect(() => {
    if (!needsPlaces || targetId === null) return;
    let live = true;
    bringInPlaces(session.registry.all(), session.target).then(
      (found) => {
        if (live) setPlaces(found);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [session, needsPlaces, targetId]);

  // Built at once, then again 300 ms after the mod last changed.
  const first = useRef(true);
  const token = useRef(0);
  useEffect(() => {
    const run = (): void => {
      const mine = ++token.current;
      const started = performance.now();
      void buildWhatsInMod(session, snapshot, places).then((built) => {
        if (mine !== token.current) return;
        setModel(built);
        setBuiltMs(Math.round(performance.now() - started));
        setRevision((before) => before + 1);
      });
    };
    if (first.current) {
      first.current = false;
      run();
      return;
    }
    const timer = setTimeout(run, WHATS_IN_MOD_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [session, snapshot.project, snapshot.minecraftChanges, places]);

  // The window passes new callbacks each render; the host keeps the latest without changing.
  const latest = useRef(props);
  latest.current = props;
  const { vanillaAssets, readProject } = props;
  const project = snapshot.project;
  const host = useMemo<WhatsInModHost | null>(() => {
    if (project === null) return null;
    let target: WhatsInModHost['target'];
    try {
      target = session.target;
    } catch {
      return null;
    }
    return {
      session,
      project,
      root: snapshot.root,
      target,
      open: (ref) => {
        latest.current.onOpen(ref as SelectedElement, null);
        latest.current.onClose();
      },
      readAsset: (namespace, path) => session.readAsset(namespace, path),
      minecraftChanges: snapshot.minecraftChanges,
      vanillaAssets,
      ...(readProject === undefined ? {} : { readProject }),
      ...(places === null ? {} : { bringInPlaces: places }),
      onSetUp: () => latest.current.onSetUp(),
    };
  }, [
    session,
    project,
    snapshot.root,
    snapshot.minecraftChanges,
    places,
    vanillaAssets,
    readProject,
  ]);

  return (
    <section
      aria-label={WHATS_IN_MOD}
      data-testid="whats-in-mod"
      data-revision={revision}
      data-built-ms={builtMs}
      className="flex min-h-0 flex-col overflow-auto pb-10"
    >
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4 px-4 pt-4">
        <header className="flex flex-wrap items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="font-semibold text-xl">{WHATS_IN_MOD}</h2>
            {project !== null && <p className="text-muted text-sm">{project.name}</p>}
            {model !== null && (
              <p className="text-base" data-testid="whats-in-mod-summary">
                {model.summary}
              </p>
            )}
          </div>
          {project !== null && (
            <Button
              data-testid="whats-in-mod-try-it"
              onClick={() => useTryItStore.getState().openView()}
            >
              Try it
            </Button>
          )}
          <button
            type="button"
            className={iconButtonClass}
            aria-label="Close"
            data-testid="whats-in-mod-close"
            onClick={props.onClose}
          >
            <X size={16} aria-hidden />
          </button>
        </header>
        {project === null ? (
          <p className="text-muted text-sm">Open a mod to see what it does.</p>
        ) : model === null || host === null ? (
          <p className="text-muted text-sm" data-testid="whats-in-mod-loading">
            Reading the mod…
          </p>
        ) : (
          parts
            .filter((part) => part.shows(model, host))
            .map((part) => (
              <section
                key={part.id}
                aria-labelledby={`whats-in-mod-${part.id}-heading`}
                data-testid={`whats-in-mod-part-${part.id}`}
                className="flex flex-col gap-2"
              >
                <h3 id={`whats-in-mod-${part.id}-heading`} className="font-semibold text-lg">
                  {part.title}
                </h3>
                <part.Part model={model} host={host} />
              </section>
            ))
        )}
      </div>
    </section>
  );
}
