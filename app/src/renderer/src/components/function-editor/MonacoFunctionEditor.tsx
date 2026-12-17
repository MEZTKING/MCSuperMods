import { useEffect, useRef } from 'react';
import { isDarkLook, subscribeLooks } from '../../themes/apply';
import { bindControlledModel, type ControlledModelBinding } from '../json-editor/controlled-model';
import { monaco } from '../json-editor/monaco-setup';
import { registerCaretReader, requestGoToDefinition } from './caret';
import {
  MCFUNCTION_LANGUAGE_ID,
  registerMcfunction,
  setModelCompleter,
  toMarkers,
} from './monaco-mcfunction';
import type { CompleteFunction, FunctionSourceEditorProps, LineMark } from './types';

const MARKER_OWNER = 'msm-mcfunction';

/** The glyph margin's classes of the Try it marks (B613), drawn by {@link ensureMarkStyles}. */
const RUNS_CLASS = 'msm-fn-runs';
const ONLY_CLASS = 'msm-fn-only';

/** Adds the marks' glyph styles once (a filled dot runs in Try it, a ring is only in the game). */
function ensureMarkStyles(): void {
  if (document.getElementById('msm-fn-marks') !== null) return;
  const style = document.createElement('style');
  style.id = 'msm-fn-marks';
  style.textContent =
    `.${RUNS_CLASS}::before{content:'\\25CF';color:var(--color-accent);}` +
    `.${ONLY_CLASS}::before{content:'\\25CB';color:var(--color-warning);font-weight:bold;}` +
    `.${RUNS_CLASS},.${ONLY_CLASS}{display:flex;align-items:center;justify-content:center;font-size:11px;}`;
  document.head.appendChild(style);
}

/** The Try it marks as glyph margin decorations, the words on hover. */
function markDecorations(marks: readonly LineMark[]): monaco.editor.IModelDeltaDecoration[] {
  return marks.map((mark) => ({
    range: new monaco.Range(mark.line + 1, 1, mark.line + 1, 1),
    options: {
      isWholeLine: true,
      glyphMarginClassName: mark.runs ? RUNS_CLASS : ONLY_CLASS,
      glyphMarginHoverMessage: { value: mark.words },
    },
  }));
}
function themeFor(dark: boolean): string {
  return dark ? 'vs-dark' : 'vs';
}

registerMcfunction(monaco);

/**
 * Monaco mcfunction editor (lazy-loaded; see `FunctionEditor`). Controlled: every edit calls
 * `onChange`; a `value` the editor did not emit is applied as an edit that keeps the selection
 * (see `controlled-model`). Problems become markers;
 * completions come from `complete`, inserted as snippets.
 */
export default function MonacoFunctionEditor({
  id,
  value,
  onChange,
  problems,
  complete,
  label,
  focus,
  onFocused,
  marks = null,
  readOnly,
}: FunctionSourceEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const onChangeRef = useRef(onChange);
  const completeRef = useRef<CompleteFunction | undefined>(complete);
  const bindingRef = useRef<ControlledModelBinding | null>(null);
  const decorationsRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  /** The latest `value`, for a model created after `id` or `label` changes. */
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    onChangeRef.current = onChange;
    completeRef.current = complete;
  }, [onChange, complete]);

  useEffect(() => {
    const host = hostRef.current;
    if (host === null) return;
    const model = monaco.editor.createModel(valueRef.current, MCFUNCTION_LANGUAGE_ID);
    setModelCompleter(model, (source, offset) =>
      completeRef.current === undefined ? Promise.resolve([]) : completeRef.current(source, offset),
    );
    const editor = monaco.editor.create(host, {
      model,
      ariaLabel: label,
      automaticLayout: true,
      minimap: { enabled: false },
      glyphMargin: true,
      scrollBeyondLastLine: false,
      tabSize: 4,
      fontSize: 13,
      wordWrap: 'off',
      theme: themeFor(isDarkLook()),
    });
    editorRef.current = editor;
    ensureMarkStyles();
    decorationsRef.current = editor.createDecorationsCollection();
    host.querySelector('.native-edit-context, textarea')?.setAttribute('id', id);
    const binding = bindControlledModel(model, (text) => onChangeRef.current(text));
    bindingRef.current = binding;
    // "Go to definition" reads the caret from here (the palette command) or is raised by F12
    // and Ctrl/Cmd+Click (the host resolves it like the form fields' references).
    const caret = () => {
      const position = editor.getPosition();
      return position === null
        ? null
        : { line: position.lineNumber - 1, column: position.column - 1 };
    };
    const unregisterCaret = registerCaretReader(host, caret);
    const goToDefinition = () => {
      const at = caret();
      if (at !== null) requestGoToDefinition(host, at);
    };
    const action = editor.addAction({
      id: 'msm.goToDefinition',
      label: 'Go to Definition',
      keybindings: [monaco.KeyCode.F12],
      run: goToDefinition,
    });
    const mouse = editor.onMouseDown((event) => {
      const position = event.target.position;
      if (position === null || !(event.event.ctrlKey || event.event.metaKey)) return;
      event.event.preventDefault();
      editor.setPosition(position);
      goToDefinition();
    });
    // Settings > Looks (B848): the editor follows the look chosen, not only the computer's.
    const stopLooks = subscribeLooks(() => monaco.editor.setTheme(themeFor(isDarkLook())));
    return () => {
      stopLooks();
      mouse.dispose();
      action.dispose();
      unregisterCaret();
      binding.dispose();
      bindingRef.current = null;
      setModelCompleter(model, undefined);
      decorationsRef.current?.clear();
      decorationsRef.current = null;
      editor.dispose();
      model.dispose();
      editorRef.current = null;
    };
  }, [id, label]);

  // Working together: read-only while someone else holds the text (ADR 0162 D5).
  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly: readOnly === true });
  }, [readOnly, id, label]);

  // Echoes of the editor's own edits are ignored; external changes keep the selection.
  useEffect(() => {
    bindingRef.current?.setValue(value);
  }, [value]);

  useEffect(() => {
    const editor = editorRef.current;
    if (focus === null || focus === undefined || editor === null) return;
    const lineNumber = focus.line + 1;
    editor.setPosition({ lineNumber, column: (focus.column ?? 0) + 1 });
    editor.revealLineInCenter(lineNumber);
    editor.focus();
    onFocused?.();
  }, [focus, onFocused]);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (model === null || model === undefined) return;
    monaco.editor.setModelMarkers(
      model,
      MARKER_OWNER,
      toMarkers(monaco, problems, model.getLinesContent()),
    );
  }, [problems, value]);

  // The Try it marks in the glyph margin (B613); a new editor (id or label) takes them again.
  useEffect(() => {
    decorationsRef.current?.set(marks === null ? [] : markDecorations(marks));
  }, [marks, id, label]);

  return (
    <div
      ref={hostRef}
      data-testid="monaco-host"
      className="size-full min-h-[200px] flex-1 overflow-hidden rounded border border-border"
    />
  );
}
