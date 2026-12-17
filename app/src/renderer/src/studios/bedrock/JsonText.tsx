/**
 * The existing JSON editor (Monaco, loaded on demand, with its `<textarea>` stand-in while it
 * loads or where it is off) over a draft of its own (ADR 0160 D4, B1438): the draft follows the
 * element when it changes from outside (undo, another editor), and each change is handed on with
 * whether it reads as JSON.
 *
 * @packageDocumentation
 */

import { lazy, Suspense, useId, useState } from 'react';
import { type JsonErrorLocation, locateJsonError } from '../../components/json-editor/json-error';
import { TextareaJsonEditor } from '../../components/json-editor/TextareaJsonEditor';
import type { JsonEditorProps } from '../../components/json-editor/types';
import { monacoDisabled } from '../../components/RawJsonPanel';

const MonacoJsonEditor = lazy(() => import('../../components/json-editor/MonacoJsonEditor'));

function Editor(props: JsonEditorProps) {
  if (monacoDisabled()) return <TextareaJsonEditor {...props} />;
  return (
    <Suspense fallback={<TextareaJsonEditor {...props} />}>
      <MonacoJsonEditor {...props} />
    </Suspense>
  );
}

/** Props of {@link JsonText}. */
export interface JsonTextProps {
  /** Accessible label, also shown above the editor. */
  label: string;
  /** The text as the element holds it now. */
  value: string;
  /**
   * Called on every change: `json` is the parsed value when the text reads as JSON, else
   * `undefined` (the draft is kept and the place of the mistake shown).
   */
  onText(text: string, json: unknown): void;
  /** Whether the text must read as JSON (marks a mistake); off for a file of any kind. */
  json?: boolean;
  testId?: string;
}

/** A labelled JSON editor over a draft. */
export function JsonText(props: JsonTextProps) {
  const id = useId();
  const errorId = useId();
  const [draft, setDraft] = useState(props.value);
  const [shown, setShown] = useState(props.value);
  const [error, setError] = useState<JsonErrorLocation | null>(null);
  if (props.value !== shown) {
    // Changed from outside, or our own change written back: follow it.
    setShown(props.value);
    if (props.value !== draft) {
      setDraft(props.value);
      setError(null);
    }
  }
  const change = (text: string) => {
    setDraft(text);
    let json: unknown;
    try {
      json = JSON.parse(text);
      setError(null);
    } catch (problem) {
      json = undefined;
      if (props.json !== false) {
        setError(
          locateJsonError(text, problem instanceof Error ? problem.message : String(problem)),
        );
      }
    }
    props.onText(text, json);
  };
  return (
    <div className="flex flex-col gap-1 text-xs" data-testid={props.testId}>
      <label htmlFor={id} className="text-muted">
        {props.label}
      </label>
      <div className="h-64 min-h-0">
        <Editor
          id={id}
          value={draft}
          onChange={change}
          error={error}
          errorId={errorId}
          label={props.label}
        />
      </div>
      {error !== null && (
        <p id={errorId} role="status" className="text-warning">
          This is not JSON yet, so it is not used until it is.
        </p>
      )}
    </div>
  );
}
