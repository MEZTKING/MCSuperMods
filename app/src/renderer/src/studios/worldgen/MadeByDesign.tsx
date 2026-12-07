/**
 * The worldgen Studios' banner for files a world design makes (ADR 0139 D9; B925): **Made by the
 * world design <name>** with **Open the World designer**, and the read-only view of one such file
 * that **See the files** opens. The file is not an element of the mod: the design writes it each
 * time, so the view refuses edits and says where the change belongs (the design's controls, or
 * **Make them my own files**, which turns the files into elements the detailed Studios edit).
 *
 * Part 2 (B925 part 2) adds {@link FlowWorldBanner}, the banner of a world an old Make a world
 * flow wrote (loose elements, before B924): **Open in the World designer** when the recogniser
 * matches, which puts one design in the elements' place (one undo step) and opens it. The
 * element form loads this module lazily, only for the worldgen kinds such a world has.
 *
 * B1038 (ADR 0139 D22, reserve B935): a World Type the recogniser does not match (hand-made, a
 * flow's files edited since, or brought in from a data pack) gets **Open in the World designer
 * (nearest)** on its banner instead, which opens the card (`NearestWorldCard.tsx`, lazy) with both
 * maps and what changes; flat and debug World Types and those with a Nether, End or dimension of
 * their own get a sentence saying why they stay with their files.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { OutputFile, Target, TargetFacts } from '@msm/plugin-api';
import type { NearestRead, WorldRecognition } from '@msm/plugin-library/world-recognise';
import { type KeyboardEvent, lazy, Suspense, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { useStructureStudioHost } from '../structures/host';
import {
  findFlowWorlds,
  flowTitle,
  flowWorldFor,
  flowWorldName,
  planFlowWorld,
  readNearestWorld,
  worldTypeOfElement,
} from '../world-designer/flow-world';
import { useWorldDesignerHost } from '../world-designer/host';
import { BUTTON_WORDS } from '../world-designer/words';

/** Search words of the banner's button (the findable rule). */
export const OPEN_DESIGNER_WORDS: readonly string[] = BUTTON_WORDS.open_designer?.words ?? [];

/** The sentence a refused edit shows. */
export function refusedEditSentence(designName: string): string {
  return `The world design ${designName} writes this file, so it cannot be changed here. Change the design's controls, or use Make them my own files to edit it in its Studio.`;
}

/** Props of {@link MadeByDesignBanner}. */
export interface MadeByDesignBannerProps {
  /** The design's name (its display name, or its id). */
  readonly designName: string;
  /** Opens the World designer on the design; the button is left out without it. */
  readonly onOpen?: (() => void) | undefined;
}

/** "Made by the world design <name>", with **Open the World designer**. */
export function MadeByDesignBanner({ designName, onOpen }: MadeByDesignBannerProps) {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center gap-2 rounded border border-border bg-panel p-2 text-sm"
      data-testid="made-by-design"
      data-design={designName}
    >
      <p className="min-w-0 flex-1">
        Made by the world design <strong>{designName}</strong>. Read only: the design writes it.
      </p>
      {onOpen === undefined ? null : (
        <Button
          data-testid="made-by-design-open"
          title={OPEN_DESIGNER_WORDS.join(', ')}
          onClick={onOpen}
        >
          {BUTTON_WORDS.open_designer?.label ?? 'Open the World designer'}
        </Button>
      )}
    </div>
  );
}

/** Props of {@link DesignFileView}. */
export interface DesignFileViewProps {
  readonly designName: string;
  /** The lowered file. */
  readonly file: OutputFile;
  /** The element id that would hold it after Make them my own files. */
  readonly id: string;
  /** Its kind in plain words. */
  readonly label: string;
  readonly onOpen?: (() => void) | undefined;
}

/** Keys that only move or copy: they are not edits. */
const NOT_AN_EDIT = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Tab',
  'Escape',
  'Shift',
  'Control',
  'Alt',
  'Meta',
]);

/** One file of a design, read only, under the banner. */
export function DesignFileView({ designName, file, id, label, onOpen }: DesignFileViewProps) {
  const [refused, setRefused] = useState(false);
  const text =
    file.contents instanceof Uint8Array
      ? `(${file.contents.length} bytes)`
      : JSON.stringify(file.contents, null, 2);
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (NOT_AN_EDIT.has(event.key) || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    setRefused(true);
  };
  return (
    <section
      aria-label={`${label} ${id}`}
      className="flex flex-col gap-2"
      data-testid="design-file-view"
      data-file={file.path}
      data-read-only="true"
    >
      <MadeByDesignBanner designName={designName} onOpen={onOpen} />
      <p className="text-sm">
        <span className="font-medium">{label}</span> <code className="text-xs">{id}</code>
      </p>
      <p className="text-muted text-xs">{file.path}</p>
      <textarea
        aria-label={`${label} ${id}, read only`}
        aria-readonly="true"
        readOnly
        className="h-64 w-full rounded border border-border bg-surface p-2 font-mono text-xs"
        data-testid="design-file-text"
        value={text}
        onKeyDown={onKeyDown}
        onPaste={(event) => {
          event.preventDefault();
          setRefused(true);
        }}
        onCut={(event) => {
          event.preventDefault();
          setRefused(true);
        }}
      />
      {refused ? (
        <p role="status" className="text-sm text-warning" data-testid="design-file-refused">
          {refusedEditSentence(designName)}
        </p>
      ) : null}
    </section>
  );
}

/** The button's words on the banner of an old flow world. */
export const OPEN_IN_DESIGNER_LABEL = 'Open in the World designer';

/** The banner's sentence for a world the flow `title` made. */
export function flowWorldSentence(name: string, title: string): string {
  return `${name} was made by Make a world > ${title}. Open it in the World designer to change it with its controls: it becomes one world design that writes the same files.`;
}

/** Props of {@link FlowWorldBanner}. */
export interface FlowWorldBannerProps {
  readonly project: Project;
  /** The open element (a World Type, its land settings, shapes, noises or dimension type). */
  readonly element: Pick<Element, 'id' | 'kind'>;
  readonly target: TargetFacts;
}

/** The nearest banner's button (B1038). */
export const OPEN_NEAREST_LABEL = 'Open in the World designer (nearest)';

/** Search words of the nearest banner's button (the findable rule; copies go in `words.ts`). */
export const OPEN_NEAREST_WORDS: readonly string[] = [
  'open in the world designer',
  'nearest preset',
  'my own world type',
  'hand-made world',
  'world type as a design',
];

/** The nearest banner's sentence for a World Type the flows did not write. */
export function nearestSentence(name: string): string {
  return `${name} was not made by Make a world, so it cannot open in the World designer exactly. It can open at the nearest preset: a card shows your map beside the design's and what changes before anything does.`;
}

const NearestWorldCard = lazy(() => import('../world-designer/NearestWorldCard'));

/**
 * The banner of a world an old Make a world flow wrote: shown when the recogniser finds the
 * world the open element belongs to; nothing otherwise. **Open in the World designer** checks
 * the change (`planFlowWorld`), makes it through the host (one undo step) and opens the design.
 */
export function FlowWorldBanner({ project, element, target }: FlowWorldBannerProps) {
  const host = useWorldDesignerHost();
  const studioHost = useStructureStudioHost();
  const [world, setWorld] = useState<WorldRecognition | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { id, kind } = element;

  useEffect(() => {
    let live = true;
    findFlowWorlds(project, target, { element: { id, kind } }).then(
      (worlds) => {
        if (live) setWorld(flowWorldFor(worlds, { id, kind }));
      },
      () => {
        if (live) setWorld(null);
      },
    );
    return () => {
      live = false;
    };
  }, [project, target, id, kind]);

  useEffect(() => setProblem(null), [id]);

  if (world === null)
    return <NearestWorldBanner project={project} element={element} target={target} />;
  const name = flowWorldName(world);
  const title = flowTitle(world.flowId);

  const open = async () => {
    setBusy(true);
    setProblem(null);
    try {
      if (host?.openFlowWorld === undefined) {
        setProblem('The World designer cannot be opened from here.');
        return;
      }
      const plan = await planFlowWorld(project, world, target);
      if (!plan.ok) {
        setProblem(plan.reason);
        return;
      }
      host.openFlowWorld(plan.change);
      studioHost?.openElement(plan.change.design.id);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="note"
      className="flex flex-wrap items-center gap-2 rounded border border-border bg-panel p-2 text-sm"
      data-testid="flow-world"
      data-flow={world.flowId}
      data-world={world.presetId}
      data-via={world.via}
    >
      <p className="min-w-0 flex-1">{flowWorldSentence(name, title)}</p>
      <Button
        data-testid="flow-world-open"
        title={OPEN_DESIGNER_WORDS.join(', ')}
        disabled={busy}
        onClick={() => void open()}
      >
        {OPEN_IN_DESIGNER_LABEL}
      </Button>
      {problem === null ? null : (
        <p role="alert" className="w-full text-error text-sm" data-testid="flow-world-problem">
          {problem}
        </p>
      )}
    </div>
  );
}

/**
 * The banner of a World Type the recogniser does not match (B1038): **Open in the World designer
 * (nearest)** and its card, or the sentence why it is not offered. Step 1 is read in the
 * recogniser's worker; nothing is shown until it answers, or when the open element belongs to
 * no World Type.
 */
function NearestWorldBanner({ project, element, target }: FlowWorldBannerProps) {
  const host = useWorldDesignerHost();
  const studioHost = useStructureStudioHost();
  const presetId = worldTypeOfElement(project, element);
  const [read, setRead] = useState<NearestRead | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setRead(null);
    setOpen(false);
    if (presetId === null) return;
    let live = true;
    readNearestWorld(project, presetId, target).then(
      (answer) => {
        if (live) setRead(answer);
      },
      () => {
        if (live) setRead(null);
      },
    );
    return () => {
      live = false;
    };
  }, [project, presetId, target]);

  if (presetId === null || read === null) return null;
  if (!read.ok) {
    return (
      <div
        role="note"
        className="rounded border border-border bg-panel p-2 text-sm"
        data-testid="flow-world-nearest"
        data-world={presetId}
        data-offered="no"
        data-code={read.refusal.code}
      >
        <p>{read.refusal.reason}</p>
      </div>
    );
  }
  return (
    <div
      role="note"
      className="flex flex-col gap-2 rounded border border-border bg-panel p-2 text-sm"
      data-testid="flow-world-nearest"
      data-world={presetId}
      data-offered="yes"
    >
      <p>{nearestSentence(read.reading.worldName)}</p>
      <div className="flex">
        <Button
          data-testid="flow-world-nearest-open"
          title={OPEN_NEAREST_WORDS.join(', ')}
          aria-expanded={open}
          disabled={open}
          onClick={() => setOpen(true)}
        >
          {OPEN_NEAREST_LABEL}
        </Button>
      </div>
      {open ? (
        <Suspense
          fallback={
            <p role="status" className="text-muted">
              Opening the card…
            </p>
          }
        >
          <NearestWorldCard
            project={project}
            presetId={presetId}
            target={target as Target}
            onKeep={() => setOpen(false)}
            onOpen={(change) => {
              if (host?.openFlowWorld === undefined) {
                throw new Error('The World designer cannot be opened from here.');
              }
              host.openFlowWorld(change);
              studioHost?.openElement(change.design.id);
            }}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
