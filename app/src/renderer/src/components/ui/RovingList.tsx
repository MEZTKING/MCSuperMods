/**
 * A long list of like rows as one Tab stop (ADR 0143 D24, F6; B1501). The list's current row is
 * the stop; its fields and buttons are out of the Tab order until the row is opened (Enter or
 * F2; Escape goes back), the arrow keys, Home and End move between rows, and Tab leaves the list.
 * A list inside a row is one stop of that row while it is open.
 *
 * This file is only the markup, as the Mob Studio is drawn in the first paint; the keys live in
 * `roving-keys.ts`, loaded when a list is first shown (until then every field is in the Tab
 * order, as before).
 *
 * @packageDocumentation
 */

import { type ReactNode, useEffect, useRef } from 'react';

/** Props of {@link RovingList}. */
export interface RovingListProps {
  /** The list's accessible name ("Shops"). */
  readonly label: string;
  /**
   * The rows, each an `li` (named by its `aria-label`; without one, by the name of the first
   * section in it, else its first label's or heading's words).
   */
  readonly children: ReactNode;
  readonly className?: string;
  readonly testId?: string;
}

/** A list of like rows, one Tab stop. */
export function RovingList(props: RovingListProps) {
  const list = useRef<HTMLOListElement | null>(null);
  useEffect(() => {
    let detach: (() => void) | undefined;
    // Unmounted before the keys arrive: React has emptied the ref, so nothing is attached.
    void import('./roving-keys').then((keys) => {
      if (list.current !== null) detach = keys.attachRovingList(list.current);
    });
    return () => detach?.();
  }, []);
  return (
    <ol
      ref={list}
      aria-label={props.label}
      className={props.className}
      data-roving-list=""
      data-testid={props.testId}
    >
      {props.children}
    </ol>
  );
}
