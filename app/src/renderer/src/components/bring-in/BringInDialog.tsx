/**
 * **Bring in a pack or mod…** (ADR 0151 D1, D2, D6, D7; B1244): one wide dialog, its own lazy
 * chunk. Four source cards on a `CardGrid`: **From a file or folder** (its pickers), **From my
 * game** and **Find online** (each opens its own panel, B1245's `GameSource` and `OnlineSource`,
 * so nothing is listed or sent before the user asks), and **From another site** (B1245's
 * `AnotherSiteSource`, with B1257's sentence on why CurseForge is not searched, ADR 0151 R1); then the reading step with its progress and **Cancel**, a refusal in
 * main's one sentence, and the review (`ReviewStep.tsx`) before anything is written. Escape closes
 * it from any step and the focus goes back to what opened it.
 *
 * {@link BringInDialog} takes everything it uses (the tests' door); the default export,
 * {@link BringInHost}, builds that from the window's session and bridge.
 *
 * Test ids: `bring-in-dialog`, `bring-in-sources`, `bring-in-source-<file|game|online|site>`,
 * `bring-in-curseforge-why`, `bring-in-show-game`, `bring-in-show-online`, `bring-in-panel-<game|online>`,
 * `bring-in-panel-back`, `bring-in-reading`, `bring-in-progress`, `bring-in-cancel`,
 * `bring-in-refused`, `bring-in-refused-back`, `bring-in-open-modpack`, `bring-in-close`, and
 * `ReviewStep`'s.
 *
 * A modpack is refused here with **Open it in the Modpack Studio** (B1344, ADR 0151 R3), which
 * hands its file to B1343's review (the path main's refusal carries, B1353; the review's own
 * picker only when there is none); a Bedrock pack or add-on comes in through the same review with its
 * own card (ADR 0151 R4).
 *
 * @packageDocumentation
 */

import type { ElementKindRegistry } from '@msm/core';
import type { BedrockAddonFacts, PackHistory, Target } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { Dialog } from 'radix-ui';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { BringInPlatform, OnlinePacksPlatform } from '../../../../shared/bring-in';
import type { PlatformAdapter } from '../../../../shared/platform';
import type { TemplatesPlatform } from '../../../../shared/templates';
import { schemaValidator, type ValidateElement } from '../../bring-in/map';
import type { MinecraftListing } from '../../minecraft-files/catalogue';
import { openModpackBringIn } from '../../modpacks/open-bring-in';
import type { ProjectSession } from '../../session/project-session';
import type { SchemaContext } from '../../session/schema-context';
import { showWhatsInMod } from '../../whats-in-mod/open';
import { OpenTemplateCard } from '../templates/OpenTemplateCard';
import { Button } from '../ui/Button';
import { CardGrid } from '../ui/CardGrid';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { cardsIn } from '../ui/layout';
import { FileSource, FROM_A_FILE } from './FileSource';
import { GameSource } from './GameSource';
import { AnotherSiteSource, OnlineSource } from './OnlineSource';
import type { BringInStart } from './open';
import { ReviewStep } from './ReviewStep';
import {
  type AddToMyMod,
  type BringInContext,
  type BringItIn,
  bytesWords,
  useBringIn,
} from './use-bring-in';
import {
  addToModWith,
  bringItInWith,
  clashesWith,
  neoforgeOffer,
  type WriteStepDeps,
} from './write-step';

/** The dialog's title, the menu's and the palette's words. */
export const BRING_IN_TITLE = 'Bring in a pack or mod';

/**
 * Why there is no CurseForge search, under the card's links (ADR 0151 R1; B1257): CurseForge's
 * rules for apps forbid keeping what is downloaded through its API, so MSM uses it with no key.
 */
export const CURSEFORGE_SENTENCE =
  'CurseForge’s rules for apps don’t allow keeping files downloaded through them, and bringing a mod in keeps it. Download the file on CurseForge’s site, then bring it in From a file.';

/** The refused step's button for a modpack (B1344): B1343's review takes it. */
export const OPEN_IN_MODPACK_STUDIO = 'Open it in the Modpack Studio';

/** Whether this is a test build: an unfinished part says "Coming soon" only there. */
const TEST_BUILD = import.meta.env.MODE !== 'production';

/** The card frame of a source. */
const cardClass =
  'flex min-w-0 flex-col gap-2 rounded-card border border-border bg-panel p-3 focus-within:border-accent';

/** Props of {@link BringInDialog}. */
export interface BringInDialogProps {
  readonly platform: BringInPlatform;
  readonly context: BringInContext;
  /** What to start on: a picker of its own, or a file dropped on the window. */
  readonly start?: BringInStart | undefined;
  /** The open mod, for **Add to my open mod**; `null` with none open. */
  readonly openMod: { readonly name: string } | null;
  /** Where new mods go (`<Documents>/MCSuperMods`, or the last folder used). */
  defaultParent?(): Promise<string>;
  /** Asks for another folder for the new mod. */
  pickFolder?(): Promise<string | null>;
  /** Whether a mod may have a name: `null`, or the sentence that says why not. */
  nameError(name: string): string | null;
  /** B1246's writer; absent: **Bring it in** is off. */
  readonly bringItIn?: BringItIn | undefined;
  /** B1246's **Add to my open mod**; absent: it is off. */
  readonly addToMod?: AddToMyMod | undefined;
  /** Main's templates, for a template `.zip` (B1460); default the window's. */
  readonly templates?: Pick<TemplatesPlatform, 'openFile' | 'keep'> | undefined;
  /** Modrinth's search and look-ups (Find online, Where did this come from?); absent: neither. */
  readonly onlinePacks?: OnlinePacksPlatform | undefined;
  /** The Minecraft version Find online looks for: the open mod's, else the default's. */
  readonly mcVersion: string;
  /** In place of {@link TEST_BUILD} (tests). */
  readonly testBuild?: boolean;
  onClose(): void;
}

/** One source card. */
interface SourceCard {
  readonly id: 'file' | 'game' | 'online' | 'site';
  readonly title: string;
  readonly sentence: string;
  readonly body: ReactNode | null;
}

/** The reading step's words. */
function readingWords(state: { phase: 'opening' | 'looking'; done: number; total: number }) {
  if (state.phase === 'opening') {
    return state.total > 0
      ? `Reading the file: ${bytesWords(state.done)} of ${bytesWords(state.total)}`
      : 'Opening it';
  }
  return state.total > 0
    ? `Looking at its files: ${state.done.toLocaleString('en-GB')} of ${state.total.toLocaleString('en-GB')}`
    : 'Looking at its files';
}

/** The dialog over everything it is given. */
export function BringInDialog(props: BringInDialogProps) {
  const { platform } = props;
  const testBuild = props.testBuild ?? TEST_BUILD;
  const bring = useBringIn(platform, props.context);
  const { state, open } = bring;
  const [parent, setParent] = useState<string | null>(null);
  // The cards, or one source's own panel (the game's list, Modrinth's search).
  const [panel, setPanel] = useState<'cards' | 'game' | 'online'>('cards');
  // What had the focus when the dialog opened: it gets it back when the dialog closes (a dialog
  // with no trigger of Radix's own would leave it on the page).
  const [opener] = useState(() =>
    typeof document === 'undefined' ? null : document.activeElement,
  );

  // A start (a picker of its own, or a dropped file) opens once; a new drop opens again.
  const start = props.start;
  const started = useRef<BringInStart | undefined>(undefined);
  useEffect(() => {
    if (start === undefined || started.current === start) return;
    started.current = start;
    open(start.type === 'pick' ? start : { type: 'path', path: start.path });
  }, [start, open]);

  const defaultParent = props.defaultParent;
  useEffect(() => {
    if (defaultParent === undefined) return;
    let live = true;
    defaultParent().then(
      (folder) => {
        if (live && folder !== '') setParent(folder);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [defaultParent]);

  // A template saved as `.zip` (from an issue, ADR 0161 D4 as found; B1460): main's reader names
  // it, and the dialog gives way to Open a template…'s card instead of refusing it.
  const templatePath =
    state.step === 'refused' && state.kind === 'msm-template' ? state.path : null;
  const templateStart = useMemo(
    () => (templatePath === null ? null : { type: 'path' as const, path: templatePath }),
    [templatePath],
  );
  const templates =
    props.templates ?? (globalThis as { msm?: { templates?: TemplatesPlatform } }).msm?.templates;

  const onlinePacks = props.onlinePacks;
  const cards: SourceCard[] = [
    {
      id: 'file',
      ...FROM_A_FILE,
      body: <FileSource onOpen={open} />,
    },
    {
      id: 'game',
      title: 'From my game',
      sentence: 'The resource packs, worlds’ data packs and mods of the games on this computer.',
      body: (
        <Button data-testid="bring-in-show-game" onClick={() => setPanel('game')}>
          Look in my game…
        </Button>
      ),
    },
    {
      id: 'online',
      title: 'Find online',
      sentence: 'Search Modrinth for data packs, resource packs and mods.',
      body:
        onlinePacks === undefined ? null : (
          <Button data-testid="bring-in-show-online" onClick={() => setPanel('online')}>
            Search online…
          </Button>
        ),
    },
    {
      id: 'site',
      title: 'From another site',
      sentence: '',
      body: (
        <>
          <AnotherSiteSource />
          <p className="m-0 mt-2 text-muted text-sm" data-testid="bring-in-curseforge-why">
            {CURSEFORGE_SENTENCE}
          </p>
        </>
      ),
    },
  ];
  const shown = cards.filter((card) => card.body !== null);
  // The large dialog's inner width (its 16-pixel padding taken off each side).
  const across = cardsIn(
    Math.min(typeof window === 'undefined' ? 1200 : window.innerWidth * 0.94, 1200) - 32,
  );

  if (templateStart !== null && templates !== undefined) {
    return <OpenTemplateCard platform={templates} start={templateStart} onClose={props.onClose} />;
  }

  return (
    <DialogRoot
      open
      onOpenChange={(next) => {
        if (!next) props.onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <DialogContent
          aria-describedby={undefined}
          data-testid="bring-in-dialog"
          onCloseAutoFocus={(event) => {
            if (opener instanceof HTMLElement && opener.isConnected) {
              event.preventDefault();
              opener.focus();
            }
          }}
          size="large"
          className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="m-0 font-semibold text-base">{BRING_IN_TITLE}</Dialog.Title>

          {state.step === 'sources' && panel !== 'cards' && (
            <div className="flex flex-col gap-3" data-testid={`bring-in-panel-${panel}`}>
              <div>
                <Button data-testid="bring-in-panel-back" onClick={() => setPanel('cards')}>
                  All the ways to bring one in
                </Button>
              </div>
              {panel === 'game' && (
                <GameSource platform={platform} onChosen={(source) => open(source)} />
              )}
              {panel === 'online' && onlinePacks !== undefined && (
                <OnlineSource
                  platform={onlinePacks}
                  mcVersion={props.mcVersion}
                  onChosen={(chosen) => open(chosen.source, chosen)}
                />
              )}
            </div>
          )}

          {state.step === 'sources' && panel === 'cards' && (
            <div className="flex flex-col gap-3" data-testid="bring-in-sources">
              <p className="m-0 text-sm">
                Open a data pack, resource pack or mod, see what it is made of, and make it a mod of
                your own to change. The original is never changed.
              </p>
              <CardGrid
                rows="all"
                cards={Math.min(across, shown.length)}
                label="Where it comes from"
              >
                {shown.map((card) => (
                  <li
                    key={card.id}
                    className={cardClass}
                    data-testid={`bring-in-source-${card.id}`}
                  >
                    <h3 className="m-0 font-semibold text-base">{card.title}</h3>
                    {card.sentence !== '' && (
                      <p className="m-0 text-muted text-sm">{card.sentence}</p>
                    )}
                    <div className="mt-auto">{card.body}</div>
                  </li>
                ))}
              </CardGrid>
            </div>
          )}

          {state.step === 'reading' && (
            <div className="flex flex-col gap-2" data-testid="bring-in-reading">
              <p className="m-0 text-sm" role="status">
                {state.name === null ? '' : `${state.name}: `}
                {readingWords(state)}…
              </p>
              <progress
                className="h-2 w-full"
                data-testid="bring-in-progress"
                aria-label={readingWords(state)}
                {...(state.total > 0 ? { max: state.total, value: state.done } : {})}
              />
              <p className="m-0 text-muted text-xs">
                Nothing in it is run, and nothing is written yet.
              </p>
              <div>
                <Button data-testid="bring-in-cancel" onClick={bring.cancel}>
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {state.step === 'refused' && (
            <div className="flex flex-col gap-2">
              <p className="m-0 text-sm" role="alert" data-testid="bring-in-refused">
                {state.reason}
              </p>
              <div className="flex flex-wrap gap-2">
                {state.kind === 'modpack' && (
                  <Button
                    data-testid="bring-in-open-modpack"
                    onClick={() => {
                      const path = state.path;
                      openModpackBringIn(path === null ? { type: 'pick' } : { type: 'path', path });
                      props.onClose();
                    }}
                  >
                    {OPEN_IN_MODPACK_STUDIO}
                  </Button>
                )}
                <Button data-testid="bring-in-refused-back" onClick={bring.back}>
                  Choose something else
                </Button>
              </div>
            </div>
          )}

          {state.step === 'review' && (
            <ReviewStep
              review={state.review}
              onlinePacks={onlinePacks}
              parent={parent}
              {...(props.pickFolder === undefined ? {} : { onChangeFolder: props.pickFolder })}
              nameError={props.nameError}
              bringItIn={props.bringItIn}
              openMod={props.openMod}
              addToMod={props.addToMod}
              testBuild={testBuild}
              onBack={bring.back}
            />
          )}

          <div className="flex justify-end">
            <Button data-testid="bring-in-close" onClick={props.onClose}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

/** What the host reads of the window's bridge. */
export type BringInBridge = Pick<PlatformAdapter, 'project' | 'exports' | 'onlinePacks'> & {
  readonly bringIn: BringInPlatform;
  /** The user's own Minecraft (ADR 0150), for matching a Bedrock pack's pictures to Java's. */
  readonly minecraft?: Pick<PlatformAdapter['minecraft'], 'listFiles'> | undefined;
  /** Main's Bedrock add-on facts (ADR 0155 D16): the names a Bedrock pack is read with. */
  readonly bedrockExport?: Pick<NonNullable<PlatformAdapter['bedrockExport']>, 'facts'> | undefined;
};

/** Where a Bedrock pack's facts and the user's Minecraft come from (main, in the window). */
export interface SessionContextSources {
  /** The listing of the user's own Minecraft of a version. */
  listFiles?(mcVersion: string): Promise<MinecraftListing | null>;
  /**
   * A version's Bedrock add-on facts; without it, the target's own hook (outside the window:
   * the window's bundle leaves it out, so main answers there).
   */
  bedrockFacts?(targetId: string): Promise<BedrockAddonFacts | null>;
}

/**
 * Loads a version's schemas (the window's `loadSchemaContext` over its bridge and kinds, passed in
 * so this chunk shares no module of the first paint's with it), with the project's ids read
 * through `idsFor` when given (an older target's lowered side, `older-schemas.ts`).
 */
export type LoadSchemas = (
  target: Target,
  idsFor?: (ids: Record<string, string[]>) => Record<string, string[]>,
) => Promise<SchemaContext>;

/**
 * The schemas D6 checks a version's elements with: a current version's own; an older version's
 * elements with the version they are converted from (ADR 0158 A5, B1377b's `olderContext`, loaded
 * only then), as the session checks them, since element data is in the current formats.
 */
function elementSchemas(
  loadSchemas: LoadSchemas,
  target: Target,
  targets: () => readonly Target[],
): Promise<Pick<SchemaContext, 'schemaIndex' | 'registries'>> {
  if (target.support !== 'older') return loadSchemas(target);
  return import('../../session/older-schemas').then((older) =>
    older.olderContext(loadSchemas, target, targets()),
  );
}

/** The mapping's context from the window's session: its kinds and versions, D6 over its schemas. */
export function sessionContext(
  session: Pick<ProjectSession, 'availableTargets' | 'defaultTargetId'> & {
    readonly registry: ElementKindRegistry;
  },
  loadSchemas: LoadSchemas,
  find: (id: string) => Target | undefined = (id) => targetById(id)?.target,
  sources: SessionContextSources = {},
): BringInContext {
  const { listFiles, bedrockFacts } = sources;
  const targets = session.availableTargets;
  const validators = new Map<string, Promise<ValidateElement | null>>();
  let history: Promise<PackHistory | null> | null = null;
  return {
    kinds: session.registry.all(),
    targets,
    defaultTargetId: session.defaultTargetId ?? targets[0]?.id ?? '',
    loadHistory() {
      const newest = targets[0] === undefined ? undefined : find(targets[0].id);
      history ??= (newest?.loadPackHistory?.() ?? Promise.resolve(null)).catch(() => null);
      return history;
    },
    validatorFor(targetId) {
      let held = validators.get(targetId);
      if (held === undefined) {
        const target = find(targetId);
        held =
          target === undefined
            ? Promise.resolve(null)
            : elementSchemas(loadSchemas, target, () =>
                targets.flatMap((one) => find(one.id) ?? []),
              ).then(
                (context) => schemaValidator(context),
                () => null,
              );
        validators.set(targetId, held);
      }
      return held;
    },
    async loadBedrockFacts(targetId) {
      if (bedrockFacts !== undefined) return bedrockFacts(targetId);
      return (await find(targetId)?.loadBedrockAddonFacts?.()) ?? null;
    },
    ...(listFiles === undefined ? {} : { loadListing: listFiles }),
  };
}

/** The dialog over the window's session and bridge, as `App.tsx` mounts it. */
export default function BringInHost(props: {
  session: ProjectSession;
  bridge: BringInBridge;
  start?: BringInStart | undefined;
  /** D6's check: the window's schemas of a version. */
  loadSchemas: LoadSchemas;
  /** Whether a mod may have a name (the New mod dialog's check). */
  nameError(name: string): string | null;
  /** In place of B1246's writer and its Add to my open mod over the session (tests). */
  bringItIn?: BringItIn | undefined;
  addToMod?: AddToMyMod | undefined;
  onClose(): void;
}) {
  const { session, bridge } = props;
  // The dialog closes once the new mod is open, or once the pack is in the open mod.
  const close = useRef(props.onClose);
  close.current = props.onClose;
  const writer = useMemo(() => {
    const deps: WriteStepDeps = {
      bringIn: bridge.bringIn,
      registry: session.registry,
      plugins: [...new Set(session.kindPlugins.values())],
      open: (root) => session.openPath(root),
      // The new mod opens on What this mod does (B1248).
      show: showWhatsInMod,
      host: session,
      targets: session.availableTargets,
    };
    const closing = async (work: Promise<string | null>): Promise<string | null> => {
      const said = await work;
      if (said === null) close.current();
      return said;
    };
    const bringItIn: BringItIn = (review, choice) => closing(bringItInWith(deps, review, choice));
    const addToMod: AddToMyMod = {
      clashes: (review) => clashesWith(deps, review),
      offersNeoForge: (review) => neoforgeOffer(deps, review) !== null,
      add: (review, choices, credit, addNeoForge) =>
        closing(addToModWith(deps, review, choices, credit, addNeoForge)),
    };
    return { bringItIn, addToMod };
  }, [session, bridge.bringIn]);
  // The window passes a new loader each render; the context (and its loaded schemas) is kept.
  const loadSchemas = useRef(props.loadSchemas);
  loadSchemas.current = props.loadSchemas;
  const { minecraft, bedrockExport } = bridge;
  const context = useMemo(
    () =>
      sessionContext(session, (target) => loadSchemas.current(target), undefined, {
        ...(minecraft?.listFiles === undefined
          ? {}
          : { listFiles: async (mcVersion) => (await minecraft.listFiles?.(mcVersion)) ?? null }),
        ...(bedrockExport === undefined
          ? {}
          : {
              bedrockFacts: async (targetId) => {
                const answer = await bedrockExport.facts({ targetId });
                return answer.ok ? answer.facts : null;
              },
            }),
      }),
    [session, minecraft, bedrockExport],
  );
  const project = session.snapshot.project;
  const pickFolder = bridge.exports.pickFolder;
  // Find online looks for the open mod's Minecraft, else the default version's.
  const mcVersion =
    (project === null
      ? context.targets.find((target) => target.id === context.defaultTargetId)
      : session.target
    )?.mcVersion ?? '';
  return (
    <BringInDialog
      platform={bridge.bringIn}
      context={context}
      start={props.start}
      openMod={project === null ? null : { name: project.name }}
      {...(bridge.project.defaultParent === undefined
        ? {}
        : { defaultParent: bridge.project.defaultParent })}
      pickFolder={() => pickFolder('Choose where your new mod goes')}
      nameError={props.nameError}
      onlinePacks={bridge.onlinePacks}
      mcVersion={mcVersion}
      bringItIn={props.bringItIn ?? writer.bringItIn}
      addToMod={props.addToMod ?? writer.addToMod}
      onClose={props.onClose}
    />
  );
}
