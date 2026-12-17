/**
 * Shared, render-stable state of one `SchemaForm`: the change callback, problems by
 * pointer, hidden pointers, completions and the depth limit.
 */
import type { Json } from '@msm/core';
import { createContext, useContext } from 'react';

/** Suggestions for id-like strings. Implemented by the host (registries, project ids). */
export interface CompletionSource {
  /**
   * Registry ids (e.g. `item`, `model`, `translation_key`) starting with `prefix`. `idPath`
   * is the field's `#[id(path=...)]`: only ids under it are offered, written without it.
   */
  suggest(registry: string, prefix: string, idPath?: string): string[];
  /** Ids defined in the project (textures, models, elements) starting with `prefix`. */
  projectIds(kind: 'texture' | 'model' | 'element', prefix: string, idPath?: string): string[];
}

/** One problem shown by the form, addressed by an RFC 6901 pointer into the value. */
export interface FormProblem {
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

/** Options passed with every edit; `coalesce` merges typing into one undo step. */
export interface ChangeOptions {
  coalesce?: string;
}

/** The edit callback: `undefined` deletes the value at `pointer`. */
export type FormChange = (
  pointer: string,
  value: Json | undefined,
  options?: ChangeOptions,
) => void;

export interface FormContextValue {
  onChange: FormChange;
  problems: ReadonlyMap<string, readonly FormProblem[]>;
  hidden: ReadonlySet<string>;
  completions: CompletionSource | undefined;
  maxDepth: number;
  /** Bedrock's notes by pointer into this form's value (ADR 0160 D3), shown with the problems. */
  notes?: ReadonlyMap<string, readonly FormProblem[]> | undefined;
}

/** The notes a form says: where its value sits in the element's data, and each by pointer from it. */
export interface FormNotesHere {
  readonly base: string;
  readonly fields: ReadonlyMap<string, readonly FormProblem[]>;
}

/**
 * Bedrock's notes on the open element (ADR 0160 D3; B1436), given by the editor in a mod made for
 * Bedrock (worked out in the field notes' lazy chunk): a form whose value is the element's data,
 * or a part of it, says each at its field.
 */
export interface FormNotes {
  /** Each note by its RFC 6901 pointer into the element's data. */
  readonly fields: ReadonlyMap<string, readonly FormProblem[]>;
  /** The notes of a form whose value is `value`, found by identity; `undefined` for none. */
  under(value: Json | undefined): FormNotesHere | undefined;
}

/** The open element's Bedrock notes; `null` (nothing said) everywhere but in a Bedrock mod. */
export const FormNotesContext = createContext<FormNotes | null>(null);

export const FormContext = createContext<FormContextValue | null>(null);

/** The enclosing form's context; throws outside a `SchemaForm`. */
export function useForm(): FormContextValue {
  const value = useContext(FormContext);
  if (value === null) throw new Error('Form controls must be rendered inside a SchemaForm.');
  return value;
}

/** The coalescing key for typing into the control at `pointer`. */
export function typingKey(pointer: string): string {
  return `typing:${pointer}`;
}

const NO_PROBLEMS: readonly FormProblem[] = [];

/** Problems addressed exactly at `pointer`, then Bedrock's notes there (ADR 0160 D3). */
export function useProblems(pointer: string): readonly FormProblem[] {
  const form = useForm();
  const own = form.problems.get(pointer) ?? NO_PROBLEMS;
  const notes = form.notes?.get(pointer);
  return notes ? [...own, ...notes] : own;
}
