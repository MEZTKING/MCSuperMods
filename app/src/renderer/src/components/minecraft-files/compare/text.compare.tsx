/**
 * Compare as text (ADR 0150 D7, B1225): Minecraft's file and the user's side by side, for every
 * file that is text; shown under More options. JSON is laid out the same way on both sides so
 * only what changed differs.
 *
 * @packageDocumentation
 */

import { utf8 } from '@msm/core';
import type { CompareEntry, CompareSubject } from './index';

/** The text of a file: JSON laid out with two spaces, else as it is. */
export function compareText(bytes: Uint8Array | null): string | null {
  if (bytes === null) return null;
  const text = utf8.decode(bytes);
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function Side(props: { label: string; text: string | null; testId: string }) {
  return (
    <figure className="flex min-w-0 flex-1 flex-col gap-1">
      <figcaption className="font-medium text-sm">{props.label}</figcaption>
      {props.text === null ? (
        <p className="text-muted text-sm">This file could not be read.</p>
      ) : (
        <pre
          className="max-h-80 overflow-auto rounded border border-border bg-bg p-2 font-mono text-xs"
          data-testid={props.testId}
        >
          {props.text}
        </pre>
      )}
    </figure>
  );
}

/** The two files' text side by side. */
export function TextCompare({ subject }: { subject: CompareSubject }) {
  return (
    <div className="flex flex-wrap gap-3" data-testid="compare-text">
      <Side
        label="Minecraft's"
        text={compareText(subject.minecraft)}
        testId="compare-text-minecraft"
      />
      <Side label="Yours" text={compareText(subject.yours)} testId="compare-text-yours" />
    </div>
  );
}

/** Files that are pictures, sounds or other bytes have no text to compare. */
const BINARY = /\.(png|ogg|nbt|zip|bin)$/;

export const compare: CompareEntry = {
  id: 'text',
  place: 'text',
  accepts: (subject) => !BINARY.test(subject.packPath),
  component: TextCompare,
};
