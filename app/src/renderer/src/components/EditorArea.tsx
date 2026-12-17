import {
  EDITION_SETTING,
  type Element,
  type Json,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import { Eye, EyeOff, Pencil, Sparkles, WandSparkles, X } from 'lucide-react';
import { ScrollArea } from 'radix-ui';
import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react';
import type { BedrockNotesSession } from '../bedrock-project/notes';
import { displayNameOf } from '../session/plain-problems';
import { usePresence } from '../session/together/active';
import { useUiStore } from '../store/ui-store';
import { plainNotes } from '../studios/plain-things';
import { Section } from '../studios/worldgen/parts';
import { useTextureDrop } from '../textures/texture-drop';
import { newHereTip } from './new-here';
import { RawJsonPanel } from './RawJsonPanel';
import { Button } from './ui/Button';
import { MoreOptions } from './ui/MoreOptions';

/**
 * What the store's editor tab says (`ui-store.ts`): `'json'` opens "Edit as raw text" under
 * Where it goes (ADR 0130 D4), `'form'` is the Studio alone.
 */
export type EditorTab = 'form' | 'json';

/** A thing that uses the open one (Where it goes, ADR 0130 D4). */
export interface UsedByEntry {
  readonly id: string;
  /** Its kind, when another thing shares its id (ADR 0156 D7): Open opens that one. */
  readonly kind?: string;
  readonly name: string;
}

/** Props of {@link EditorArea}. */
export interface EditorAreaProps {
  element: Element | null;
  /** Replaces the element's data; `kind` is the element's (two things may share an id). */
  onApply(id: ResourceLocation, data: Json, kind: string): void;
  /** The Studio (or form) for the selected element. */
  form?: ReactNode;
  /** `'json'` opens "Edit as raw text" (the palette's Edit as raw text). */
  tab?: EditorTab;
  onTabChange?(tab: EditorTab): void;
  /**
   * Asks the AI helper about the element (ADR 0041 D8); the header then has an "Ask about this" button
   * (`editor-ask-ai`). Hidden when absent.
   */
  onAskAi?(id: ResourceLocation): void;
  /**
   * Reopens the element's Creator set (ADR 0043 D4); the header then has an "Edit in Creator"
   * button (`editor-edit-in-creator`) for elements with `meta.creator`. Hidden when absent.
   */
  onEditInCreator?(element: Element): void;
  /** **Save as a template…** in the header (ADR 0161 D4 as found; B1459); hidden when absent. */
  onSaveAsTemplate?(element: Element): void;
  /** The live preview of the selected element, shown beside the form (ADR 0047 D4). */
  preview?: ReactNode;
  /** Whether the preview pane is shown (default true when a preview is given). */
  previewShown?: boolean;
  /** Shows or hides the preview pane. */
  onTogglePreview?(): void;
  /** Home (ADR 0083 D2, ADR 0129), shown when no element is selected. */
  home?: ReactNode;
  /**
   * Try it's view (ADR 0085 D13): when given, it fills the editor area instead of the element
   * or Home, as Home does.
   */
  tryIt?: ReactNode;
  /** The Name section's **Rename…** (the shown name); hidden when absent. */
  onRename?(element: Element): void;
  /** The Name section's More options **Change id…** (rewrites what uses it); hidden when absent. */
  onChangeId?(id: ResourceLocation): void;
  /** What uses the element (of `kind`), for Where it goes; absent shows nothing. */
  usedBy?(id: ResourceLocation, kind: string): readonly UsedByEntry[];
  /** The files the element (of `kind`) becomes, for Where it goes' More options; absent hides it. */
  filesOf?(id: ResourceLocation, kind: string): Promise<readonly string[]>;
  /** Opens another element (a Used by row); `kind` when another thing shares its id. */
  onOpenElement?(id: ResourceLocation, kind?: string): void;
  /**
   * The project session, for Bedrock's notes in a mod made for Bedrock or for both (ADR 0160 D3):
   * at each field, at the Studio's head and at the Name section. Absent, or in a Java mod,
   * nothing is said and nothing is loaded.
   */
  bedrock?: BedrockNotesSession | undefined;
}

/**
 * The header's and New here?'s quiet buttons (ADR 0143 D7): compact, 28 px high, no edge until
 * hovered.
 */
const quietButtonClass =
  'inline-flex min-h-[28px] shrink-0 cursor-pointer items-center gap-1.5 rounded-control px-2 text-sm text-muted hover:bg-bg hover:text-text';

/**
 * Whether a kind's Studio draws its own live view, so neither the editor nor the dock offers a
 * second one (ADR 0143 D21): the World designer's map.
 */
export function drawsOwnPreview(kind: string | undefined): boolean {
  return kind === 'msm:world_design';
}

/**
 * The form beside the preview (ADR 0143 D19): the form up to 880 px, the preview the rest (at
 * least 240 px); a preview with nothing to show (`data-preview-empty`, D22) keeps 320 px and the
 * pair is centred.
 */
const FORM_AND_PREVIEW =
  'grid min-h-0 flex-1 grid-cols-[minmax(0,880px)_minmax(240px,1fr)] justify-center has-[[data-preview-empty]]:grid-cols-[minmax(0,880px)_minmax(0,320px)]';

/**
 * Bedrock's notes (ADR 0160 D3, B1436): one chunk for the editor and Things to fix, loaded only in
 * a mod made for Bedrock.
 */
export const BedrockNotes = lazy(() => import('../bedrock-project/FieldNote'));

/** `session` when `project` is a mod made for Bedrock or for both (ADR 0160 D3); else nothing. */
export function bedrockOf<T>(session: T | undefined, project: Project | null | undefined) {
  const edition = session && project?.settings?.[EDITION_SETTING];
  return edition === 'bedrock' || edition === 'both' ? session : undefined;
}

/** Presence at the Studio's head while the mod is shared (ADR 0162 D4, B1480): lazy. */
const StudioPresence = lazy(() =>
  import('./together/PresenceBadge').then((m) => ({ default: m.StudioPresence })),
);

/** The banner of a change to Minecraft (ADR 0150 D8, B1225): a chunk of its own. */
const ChangeBanner = lazy(() => import('./minecraft-files/banner/ChangeBanner'));

/** The Studio header's name (ADR 0130 D2: a name, never an id). */
function nameOf(element: Element): string {
  return displayNameOf(element);
}

/**
 * The centre editor area (ADR 0130 D2–D4): the open thing's name and buttons, a first-time
 * **New here?** tip for its kind, its Notes (a copied example's explanation, in plain words), the
 * **Name** section (id and Change id in its More options), the Studio, and **Where it goes**
 * (what uses it, and in its More options the files it becomes and "Edit as raw text"), with the
 * live preview beside them. With nothing open it shows Home.
 */
export function EditorArea({
  element,
  onApply,
  form,
  tab,
  onTabChange,
  onAskAi,
  onEditInCreator,
  onSaveAsTemplate,
  preview: previewOffered,
  previewShown = true,
  onTogglePreview,
  home,
  tryIt,
  onRename,
  onChangeId,
  usedBy,
  filesOf,
  onOpenElement,
  bedrock,
}: EditorAreaProps) {
  const previewDrop = useTextureDrop(element?.id ?? null, element?.kind);
  const changes = useUiStore((state) => state.snapshot?.minecraftChanges);
  const projectOf = useUiStore((state) => state.snapshot?.project ?? null);
  const presence = usePresence();
  // A record names its element's kind when another thing shares the name (ADR 0156 D7).
  const change = changes?.records.find(
    (record) =>
      record.element === element?.id &&
      (record.kind === undefined || record.kind === element?.kind),
  );

  if (tryIt !== undefined) return tryIt;
  if (element === null) {
    return (
      home ?? (
        <section
          aria-label="Editor"
          className="flex min-h-0 flex-col items-center justify-center gap-1 p-4"
        >
          <p className="text-muted">Pick something on the left to change it.</p>
        </section>
      )
    );
  }

  // A Studio that draws its own live view has no preview pane beside it (ADR 0143 D21).
  const preview = drawsOwnPreview(element.kind) ? undefined : previewOffered;
  // A note says its ids in words, and leaves out sentences of code (ADR 0083 D3, ADR 0130 D2).
  const notes =
    element.meta.notes === undefined ? undefined : (plainNotes(element.meta.notes) ?? undefined);
  // The note as written, when the plain one left something out: under its More options.
  const spaced = (text: string | undefined) => text?.replace(/\s+/g, ' ').trim() ?? '';
  const fullNotes =
    element.meta.notes !== undefined &&
    spaced(element.meta.notes) !== '' &&
    spaced(element.meta.notes) !== spaced(notes)
      ? element.meta.notes
      : undefined;
  const name = nameOf(element);
  const shownNotes = notes !== undefined && notes.trim() !== '';
  const studio = form ?? <p className="text-muted">There is nothing to change here.</p>;
  // A mod made for Bedrock or for both (ADR 0160 D3): the Studio with Bedrock's notes, lazily.
  const notesOf = bedrockOf(bedrock, projectOf);

  return (
    <section aria-label="Editor" className="flex min-h-0 min-w-0 flex-col">
      <div className="flex items-center gap-1 border-b border-border px-3 py-1">
        <h2 className="truncate font-semibold text-xl" title={name} data-testid="editor-name">
          {name}
        </h2>
        {presence && (
          <Suspense fallback={null}>
            <StudioPresence store={presence} element={element} />
          </Suspense>
        )}
        <span className="ml-auto" />
        {onEditInCreator !== undefined && element.meta.creator !== undefined && (
          <button
            type="button"
            className={quietButtonClass}
            data-testid="editor-edit-in-creator"
            title="Reopen the set this belongs to in the Creator"
            onClick={() => onEditInCreator(element)}
          >
            <WandSparkles size={14} aria-hidden />
            Edit in Creator
          </button>
        )}
        {onSaveAsTemplate !== undefined && (
          <button
            type="button"
            className={quietButtonClass}
            data-testid="editor-save-template"
            onClick={() => onSaveAsTemplate(element)}
          >
            Save as a template…
          </button>
        )}
        {preview !== undefined && onTogglePreview !== undefined && (
          <button
            type="button"
            className={quietButtonClass}
            data-testid="editor-toggle-preview"
            aria-pressed={previewShown}
            title={previewShown ? 'Hide the live preview' : 'Show the live preview beside the form'}
            onClick={onTogglePreview}
          >
            {previewShown ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
            {previewShown ? 'Hide preview' : 'Show preview'}
          </button>
        )}
        {onAskAi !== undefined && (
          <button
            type="button"
            className={quietButtonClass}
            data-testid="editor-ask-ai"
            title="Ask the AI helper about this"
            onClick={() => onAskAi(element.id)}
          >
            <Sparkles size={14} aria-hidden />
            Ask about this
          </button>
        )}
      </div>
      <div
        className={
          preview !== undefined && previewShown ? FORM_AND_PREVIEW : 'flex min-h-0 flex-1 flex-col'
        }
      >
        <ScrollArea.Root className="size-full min-h-0 overflow-hidden">
          {/* Radix wraps the content in a `display: table` box, which grows to the content's
              widest line: in a narrow column the form was wider than the view (no sideways
              scroll bar), and anything scrolled into view (the raw text editor) slid the whole
              form sideways out of reach (B714). A block box keeps it the column's width, and
              the form clips a row still too wide rather than letting the view scroll. The box is a
              column at least the view's height, so a Studio that fills the height left to it (the
              Function editor, `data-fills-studio`) gets it by a flex chain (ADR 0143 F12). */}
          <ScrollArea.Viewport className="size-full [&>div]:flex! [&>div]:min-h-full [&>div]:flex-col">
            <div
              className="flex flex-1 flex-col gap-3 overflow-x-clip p-3"
              data-testid="editor-form"
            >
              {change !== undefined && changes !== undefined && projectOf !== null && (
                <Suspense fallback={null}>
                  <ChangeBanner view={changes} record={change} name={name} project={projectOf} />
                </Suspense>
              )}
              <NewHereTip kind={element.kind} />
              {/* A note with nothing left in plain words is not drawn (ADR 0143 D22): the note
                  as written is then under the Name section's More options. */}
              {shownNotes && (
                <details
                  open
                  data-testid="element-notes"
                  className="rounded border border-border bg-bg px-2 py-1 text-sm"
                >
                  <summary
                    className="cursor-pointer py-1 font-medium"
                    data-testid="element-notes-toggle"
                  >
                    Notes
                  </summary>
                  <p
                    className="mt-1 max-h-40 overflow-auto whitespace-pre-line"
                    data-testid="element-notes-text"
                  >
                    {notes ?? ''}
                  </p>
                  {fullNotes !== undefined && (
                    <MoreOptions storageKey="element-notes" autoOpen={false}>
                      <p
                        className="max-h-40 overflow-auto whitespace-pre-line text-muted text-xs"
                        data-testid="element-notes-full"
                      >
                        {fullNotes}
                      </p>
                    </MoreOptions>
                  )}
                </details>
              )}
              <NameSection
                element={element}
                onRename={onRename}
                onChangeId={onChangeId}
                fullNotes={shownNotes ? undefined : fullNotes}
              />
              <div
                data-testid="editor-studio"
                className="has-[[data-fills-studio]]:flex has-[[data-fills-studio]]:flex-1 has-[[data-fills-studio]]:flex-col"
              >
                {notesOf ? (
                  <Suspense fallback={studio}>
                    <BedrockNotes slot="studio" session={notesOf} element={element}>
                      {studio}
                    </BedrockNotes>
                  </Suspense>
                ) : (
                  studio
                )}
              </div>
              <WhereItGoes
                element={element}
                onApply={onApply}
                tab={tab}
                onTabChange={onTabChange}
                usedBy={usedBy}
                filesOf={filesOf}
                onOpenElement={onOpenElement}
              />
            </div>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar
            orientation="vertical"
            className="flex w-2 touch-none p-0.5 select-none"
          >
            <ScrollArea.Thumb className="relative flex-1 rounded-full bg-border" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
        {preview !== undefined && previewShown && (
          <aside
            aria-label="Live preview"
            data-testid="editor-preview"
            className={`min-h-0 overflow-auto border-l border-border p-3 ${previewDrop.over ? 'outline-2 outline-accent' : ''}`}
            {...previewDrop.dropProps}
          >
            {preview}
          </aside>
        )}
      </div>
    </section>
  );
}

const NEW_HERE_KEY = 'msm.new-here.v1';

/** The kinds whose New here? tip was dismissed. */
function dismissedKinds(): Set<string> {
  try {
    const text = globalThis.localStorage?.getItem(NEW_HERE_KEY);
    const parsed = text === null || text === undefined ? [] : (JSON.parse(text) as unknown);
    return new Set(
      Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === 'string') : [],
    );
  } catch {
    return new Set();
  }
}

/**
 * **New here?** (ADR 0130 D2): what a thing of this kind needs and how to try it, once per kind
 * until dismissed with **Got it** (remembered on this computer).
 */
function NewHereTip({ kind }: { kind: string }) {
  const [dismissed, setDismissed] = useState(() => dismissedKinds().has(kind));
  useEffect(() => setDismissed(dismissedKinds().has(kind)), [kind]);
  if (dismissed) return null;
  const dismiss = (): void => {
    setDismissed(true);
    try {
      const kinds = dismissedKinds();
      kinds.add(kind);
      globalThis.localStorage?.setItem(NEW_HERE_KEY, JSON.stringify([...kinds].sort()));
    } catch {
      // Storage is unavailable: the tip comes back next time.
    }
  };
  return (
    <aside
      aria-label="New here?"
      data-testid="new-here"
      className="flex items-start gap-2 rounded border border-accent/40 bg-note px-2 py-1.5 text-sm"
    >
      <b className="shrink-0">New here?</b>
      <span className="flex-1" data-testid="new-here-text">
        {newHereTip(kind)}
      </span>
      <button
        type="button"
        className={quietButtonClass}
        data-testid="new-here-dismiss"
        onClick={dismiss}
      >
        <X size={14} aria-hidden />
        Got it
      </button>
    </aside>
  );
}

/** The **Name** section: the name, Rename, and in More options the id and Change id. */
function NameSection(props: {
  element: Element;
  onRename: ((element: Element) => void) | undefined;
  onChangeId: ((id: ResourceLocation) => void) | undefined;
  /** A note with no plain sentence left, shown as written in More options. */
  fullNotes?: string | undefined;
}) {
  const { element } = props;
  return (
    <Section
      title="Name"
      testId="thing-name"
      why="What this is called in your mod and in the game."
      more={
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Id:</span>
          <code className="font-mono" data-testid="element-id">
            {element.id}
          </code>
          <span className="text-muted" data-testid="element-kind">
            ({element.kind})
          </span>
          {props.onChangeId !== undefined && (
            <Button data-testid="thing-change-id" onClick={() => props.onChangeId?.(element.id)}>
              Change id…
            </Button>
          )}
          <p className="w-full text-muted">
            The name Minecraft uses inside. Change it only if you know you need to: worlds that
            already have this thing lose it.
          </p>
          {props.fullNotes !== undefined && (
            <p className="w-full whitespace-pre-line" data-testid="element-notes-full">
              {props.fullNotes}
            </p>
          )}
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm" data-testid="thing-name-text">
          {displayNameOf(element)}
        </span>
        {props.onRename !== undefined && (
          <Button data-testid="thing-rename" onClick={() => props.onRename?.(element)}>
            <Pencil size={14} aria-hidden />
            Rename…
          </Button>
        )}
      </div>
    </Section>
  );
}

/**
 * **Where it goes** (ADR 0130 D4): what uses the thing, and in its More options the files it
 * becomes and the whole thing as raw text.
 */
function WhereItGoes(props: {
  element: Element;
  onApply(id: ResourceLocation, data: Json, kind: string): void;
  tab: EditorTab | undefined;
  onTabChange: ((tab: EditorTab) => void) | undefined;
  usedBy: ((id: ResourceLocation, kind: string) => readonly UsedByEntry[]) | undefined;
  filesOf: ((id: ResourceLocation, kind: string) => Promise<readonly string[]>) | undefined;
  onOpenElement: ((id: ResourceLocation, kind?: string) => void) | undefined;
}) {
  const { element } = props;
  const users = props.usedBy?.(element.id, element.kind) ?? [];
  const raw = props.tab === 'json';
  return (
    <section
      aria-label="Where it goes"
      data-testid="where-it-goes"
      className="flex flex-col gap-2 border-border border-t pt-2"
    >
      <h3 className="font-medium text-sm">Where it goes</h3>
      <p className="text-muted text-xs">
        Your mod carries it when you play or share it. Here is what uses it.
      </p>
      <p className="pl-2 text-sm" data-testid="where-used-by-words">
        {users.length === 0
          ? 'Nothing else in your mod uses it.'
          : `Used by ${users.map((entry) => entry.name).join(', ')}.`}
      </p>
      <div className="pl-2">
        <MoreOptions storageKey="where-it-goes" autoOpen={false} {...(raw ? { open: true } : {})}>
          {users.length > 0 && (
            <ul className="flex flex-col gap-0.5 text-xs" data-testid="where-used-by">
              {users.map((entry) => (
                <li
                  key={`${entry.kind ?? ''} ${entry.id}`}
                  className="flex flex-wrap items-center gap-x-2"
                >
                  <code className="font-mono [overflow-wrap:anywhere]">{entry.id}</code>
                  <span className="text-muted">{entry.name}</span>
                  {props.onOpenElement !== undefined && (
                    <button
                      type="button"
                      className="min-h-[28px] cursor-pointer px-1 text-accent underline-offset-2 hover:underline"
                      onClick={() =>
                        entry.kind === undefined
                          ? props.onOpenElement?.(entry.id as ResourceLocation)
                          : props.onOpenElement?.(entry.id as ResourceLocation, entry.kind)
                      }
                    >
                      Open
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {props.filesOf !== undefined && (
            <FilesItMakes id={element.id} kind={element.kind} filesOf={props.filesOf} />
          )}
          <MoreOptions
            storageKey="where-raw-text"
            label="Edit as raw text"
            autoOpen={false}
            {...(raw ? { open: true } : {})}
            onOpenChange={(open) => props.onTabChange?.(open ? 'json' : 'form')}
          >
            <div className="h-96 min-h-0" data-testid="where-raw-text">
              <RawJsonPanel
                key={`${element.kind} ${element.id}`}
                element={element}
                onApply={(id, data) => props.onApply(id, data, element.kind)}
              />
            </div>
          </MoreOptions>
        </MoreOptions>
      </div>
    </section>
  );
}

/** The files a thing becomes, worked out when asked (lowering runs off the edit path). */
function FilesItMakes(props: {
  id: ResourceLocation;
  kind: string;
  filesOf(id: ResourceLocation, kind: string): Promise<readonly string[]>;
}) {
  const [files, setFiles] = useState<readonly string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A new thing forgets the last list.
  useEffect(() => {
    setFiles(null);
    setError(null);
  }, [props.id, props.kind]);
  const show = (): void => {
    setBusy(true);
    setError(null);
    props.filesOf(props.id, props.kind).then(
      (next) => {
        setBusy(false);
        setFiles(next);
      },
      (failure: unknown) => {
        setBusy(false);
        setError(failure instanceof Error ? failure.message : String(failure));
      },
    );
  };
  return (
    <div className="flex flex-col gap-1 text-xs" data-testid="where-files">
      <span className="font-medium">Files it makes</span>
      {files === null ? (
        <Button
          className="self-start"
          data-testid="where-files-show"
          disabled={busy}
          onClick={show}
        >
          {busy ? 'Working them out…' : 'Show the files'}
        </Button>
      ) : files.length === 0 ? (
        <p className="text-muted">It makes no files of its own.</p>
      ) : (
        <ul className="flex flex-col gap-0.5" data-testid="where-files-list">
          {files.map((path) => (
            <li key={path}>
              <code className="font-mono [overflow-wrap:anywhere]">{path}</code>
            </li>
          ))}
        </ul>
      )}
      {error !== null && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
    </div>
  );
}
