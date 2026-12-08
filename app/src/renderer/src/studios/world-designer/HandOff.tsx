/**
 * **Hand off** (ADR 0139 D9; B925): from the World designer to the detailed Studios.
 *
 * - **See the files** lists what the design writes, by kind in plain words; each opens read only
 *   under the banner **Made by the world design <name>** (`../worldgen/MadeByDesign.tsx`), whose
 *   **Open the World designer** brings the controls back.
 * - **Make them my own files** turns the design into ordinary elements of the existing kinds, as
 *   one undo step, and removes the design (`hand-off-files.ts` plans it and checks the elements
 *   write the same files; the host runs core's `expandWorldDesign`). It is one way, and the
 *   button says so before it acts: edits to the files cannot be read back as slider positions.
 *
 * The screen places it under the controls (B926).
 */

import type { Element, Json, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import type { ChangeOptions } from '../../forms';
import { DesignFileView } from '../worldgen/MadeByDesign';
import { designFiles, designName, type HandOffEntry, planMakeOwn } from './hand-off-files';
import { useWorldDesignerHost } from './host';
import { BUTTON_WORDS } from './words';

/** What Hand off receives from the screen. */
export interface HandOffProps {
  readonly project: Project;
  readonly element: Element;
  readonly target: Target;
  onChange(pointer: string, value: Json | undefined, options?: ChangeOptions): void;
}

/** The one-way sentence **Make them my own files** shows before it acts. */
export const ONE_WAY_SENTENCE =
  'This is one way. The design becomes ordinary files that the detailed Studios edit, and the design itself is removed: changes to those files cannot be read back as slider positions, so the World designer cannot open them again. Undo puts the design back.';

const wordsOf = (id: string): string | undefined => BUTTON_WORDS[id]?.words.join(', ');
const labelOf = (id: string, fallback: string): string => BUTTON_WORDS[id]?.label ?? fallback;

/** The files grouped by kind, in the order the design writes them. */
function groups(entries: readonly HandOffEntry[]): [string, HandOffEntry[]][] {
  const out = new Map<string, HandOffEntry[]>();
  for (const entry of entries) {
    const list = out.get(entry.label);
    if (list === undefined) out.set(entry.label, [entry]);
    else list.push(entry);
  }
  return [...out];
}

/** Hand off; see the module comment. */
export function HandOff({ project, element, target }: HandOffProps) {
  const host = useWorldDesignerHost();
  const name = designName(element);
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<HandOffEntry[] | null>(null);
  const [shown, setShown] = useState<HandOffEntry | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // The files follow the saved design while the list is open.
  useEffect(() => {
    if (!open) return;
    let live = true;
    setProblem(null);
    designFiles(element, target).then(
      (found) => {
        if (!live) return;
        setEntries(found);
        setShown((current) =>
          current === null
            ? null
            : (found.find((entry) => entry.file.path === current.file.path) ?? null),
        );
      },
      (error: unknown) => {
        if (!live) return;
        setEntries(null);
        setProblem(error instanceof Error ? error.message : String(error));
      },
    );
    return () => {
      live = false;
    };
  }, [open, element, target]);

  const grouped = useMemo(() => (entries === null ? [] : groups(entries)), [entries]);

  const makeOwn = async () => {
    setProblem(null);
    if (host === null) {
      setProblem('Make them my own files works only in an open mod.');
      return;
    }
    setBusy(true);
    try {
      const plan = await planMakeOwn(project, element, target);
      if (!plan.ok) {
        setProblem(plan.reason);
        return;
      }
      host.makeOwnFiles(element.id, plan.elements);
      setConfirming(false);
    } catch (error) {
      setProblem(`Nothing changed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Hand off to the detailed Studios"
      className="flex flex-col gap-2 rounded border border-border p-2"
      data-testid="designer-hand-off"
    >
      <h3 className="font-medium text-sm">Hand off to the detailed Studios</h3>
      <p className="text-muted text-xs">
        The design writes ordinary world generation files. See them read only, or make them files of
        your own to edit each one in its Studio.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          aria-expanded={open}
          data-testid="hand-off-see-files"
          title={wordsOf('see_files')}
          onClick={() => {
            setOpen((value) => !value);
            setShown(null);
          }}
        >
          {labelOf('see_files', 'See the files')}
        </Button>
        <Button
          data-testid="hand-off-make-own"
          title={wordsOf('make_own_files')}
          disabled={busy}
          onClick={() => {
            setProblem(null);
            setConfirming(true);
          }}
        >
          {labelOf('make_own_files', 'Make them my own files')}
        </Button>
      </div>

      {confirming ? (
        <div
          role="alertdialog"
          aria-label="Make them my own files"
          className="flex flex-col gap-2 rounded border border-border bg-panel p-2"
          data-testid="hand-off-confirm"
        >
          <p className="text-sm" data-testid="hand-off-one-way">
            {ONE_WAY_SENTENCE}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              data-testid="hand-off-confirm-yes"
              title={wordsOf('make_own_files')}
              disabled={busy}
              onClick={() => void makeOwn()}
            >
              Make them my own files
            </Button>
            <Button data-testid="hand-off-confirm-no" onClick={() => setConfirming(false)}>
              Keep the design
            </Button>
          </div>
        </div>
      ) : null}

      {problem === null ? null : (
        <p role="alert" className="text-error text-sm" data-testid="hand-off-problem">
          {problem}
        </p>
      )}

      {open && shown !== null ? (
        <div className="flex flex-col gap-2">
          <Button className="self-start" data-testid="hand-off-back" onClick={() => setShown(null)}>
            Back to the files
          </Button>
          <DesignFileView
            designName={name}
            file={shown.file}
            id={shown.id}
            label={shown.label}
            onOpen={() => {
              setShown(null);
              setOpen(false);
            }}
          />
        </div>
      ) : null}

      {open && shown === null ? (
        entries === null ? (
          problem === null ? (
            <p className="text-muted text-xs">Lowering the design…</p>
          ) : null
        ) : (
          // The files the user asked to see: their ids are what is shown (ADR 0143 D16).
          <div className="flex flex-col gap-2" data-testid="hand-off-files" data-ids-ok>
            <p className="text-muted text-xs">
              {entries.length} files, read only. Open one to see it as the game reads it.
            </p>
            {grouped.map(([label, list]) => (
              <section key={label} aria-label={label} className="flex flex-col gap-1">
                <h4 className="font-medium text-xs">
                  {label} ({list.length})
                </h4>
                <ul className="flex flex-col gap-0.5">
                  {list.map((entry) => (
                    <li key={entry.file.path}>
                      <button
                        type="button"
                        className="min-h-[24px] cursor-pointer text-left text-sm underline-offset-2 hover:underline"
                        data-testid="hand-off-file"
                        data-file={entry.file.path}
                        onClick={() => setShown(entry)}
                      >
                        {entry.id}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )
      ) : null}
    </section>
  );
}
