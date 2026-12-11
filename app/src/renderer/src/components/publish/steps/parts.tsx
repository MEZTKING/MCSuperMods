/**
 * Small parts the Publish dialog's steps share: a labelled field, a heading and a line of a
 * read's state.
 *
 * @packageDocumentation
 */

import { type ReactNode, useId } from 'react';
import type { Asked } from '../use-publish';

export const inputClass =
  'w-full rounded-control border border-border-strong bg-bg px-2 py-1 text-sm text-text';

/** A labelled text field (a text area with `rows`). */
export function TextField(props: {
  label: string;
  value: string;
  onChange(value: string): void;
  testId: string;
  help?: ReactNode;
  rows?: number;
  placeholder?: string;
}) {
  const id = useId();
  const common = {
    id,
    className: inputClass,
    value: props.value,
    'data-testid': props.testId,
    placeholder: props.placeholder,
    spellCheck: props.rows !== undefined,
  };
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium text-sm">
        {props.label}
      </label>
      {props.rows === undefined ? (
        <input {...common} onChange={(event) => props.onChange(event.target.value)} />
      ) : (
        <textarea
          {...common}
          rows={props.rows}
          onChange={(event) => props.onChange(event.target.value)}
        />
      )}
      {props.help !== undefined && <span className="text-muted text-xs">{props.help}</span>}
    </div>
  );
}

/** A step's heading. */
export function StepHeading(props: { children: ReactNode }) {
  return <h3 className="m-0 font-semibold text-base">{props.children}</h3>;
}

/** The line under a button that asked Modrinth: asking, or what went wrong. */
export function AskedLine(props: { asked: Asked<unknown>; asking: string; testId: string }) {
  const { asked } = props;
  if (asked.kind === 'asking') {
    return (
      <p role="status" className="text-muted text-sm" data-testid={props.testId}>
        {props.asking}
      </p>
    );
  }
  if (asked.kind === 'failed') {
    return (
      <p role="alert" className="text-error text-sm" data-testid={props.testId}>
        {asked.message}
      </p>
    );
  }
  return null;
}
