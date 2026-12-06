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
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { OutputFile, TargetFacts } from '@msm/plugin-api';
import type { WorldRecognition } from '@msm/plugin-library/world-recognise';
import { type KeyboardEvent, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { useStructureStudioHost } from '../structures/host';
import {
  findFlowWorlds,
  flowTitle,
  flowWorldFor,
  flowWorldName,
  planFlowWorld,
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

  if (world === null) return null;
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
