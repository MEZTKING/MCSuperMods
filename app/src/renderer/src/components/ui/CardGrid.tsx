/**
 * The whole-card grid (ADR 0143 D2, D24): cards of 242 pixels with a 12-pixel gap, as many to a
 * row as the page column holds (`--page-cards`). With `rows={1}` it shows only the first row's
 * cards: never a cut card, never a sideways scrollbar. The grid is one Tab stop with a roving
 * focus: only the current card's controls are in the Tab order, the arrow keys move the current
 * card (Up and Down by a row when it shows every row), Home and End jump to the first and last
 * card, and Tab leaves the grid after the current card's last control. A current card with no
 * control of its own (a Coming soon card) is the Tab stop itself, so the grid never loses its
 * stop (ADR 0143 F12).
 *
 * @packageDocumentation
 */

import {
  Children,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { STORE_CARD_GAP, STORE_CARD_WIDTH } from '../home/gallery/card-style';
import { columnFor } from './layout';
import { usePageColumn } from './PageColumn';

/** Props of {@link CardGrid}. */
export interface CardGridProps {
  /** One row of whole cards, or every card. */
  readonly rows: 1 | 'all';
  /** The list's accessible name ("Featured"). */
  readonly label: string;
  /** The cards (`li` elements). */
  readonly children: ReactNode;
  /**
   * Cards to a row, where no page column decides it (a grid in a dialog: `cardsIn(width)`).
   * Without it the nearest {@link PageColumn}'s count is used, else the window's.
   */
  readonly cards?: number;
  readonly className?: string;
  readonly testId?: string;
}

/** The controls a card may put in the Tab order (and ones this grid took out of it). */
const CONTROLS =
  'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"]),[data-roving]';

/** The grid's items (its `li` children). */
const itemsOf = (list: HTMLElement): Element[] => Array.from(list.querySelectorAll(':scope > li'));

/** Marks a card that is the Tab stop itself, having no control of its own. */
const CARD_STOP = 'data-card-stop';

/**
 * Puts the current card's controls in the Tab order and takes every other card's out; a current
 * card with none is the Tab stop itself.
 */
function rove(list: HTMLElement, current: number): void {
  itemsOf(list).forEach((item, index) => {
    const stop = index === current && item.querySelector(CONTROLS) === null;
    if (stop) {
      item.setAttribute('tabindex', '0');
      item.setAttribute(CARD_STOP, '');
    } else if (item.hasAttribute(CARD_STOP)) {
      item.removeAttribute('tabindex');
      item.removeAttribute(CARD_STOP);
    }
    for (const control of item.querySelectorAll(CONTROLS)) {
      const taken = control.getAttribute('data-roving');
      if (index !== current) {
        if (taken === null) {
          control.setAttribute('data-roving', control.getAttribute('tabindex') ?? '');
          control.setAttribute('tabindex', '-1');
        }
      } else if (taken !== null) {
        if (taken === '') control.removeAttribute('tabindex');
        else control.setAttribute('tabindex', taken);
        control.removeAttribute('data-roving');
      }
    }
  });
}

/** The keys that move the current card, as a step (Up and Down only when every row shows). */
const STEPS: Readonly<Record<string, 1 | -1 | 'row' | '-row'>> = {
  ArrowRight: 1,
  ArrowLeft: -1,
  ArrowDown: 'row',
  ArrowUp: '-row',
};

/** A grid of whole cards, one Tab stop with a roving focus. */
export function CardGrid(props: CardGridProps) {
  const page = usePageColumn();
  const perRow = Math.max(
    1,
    Math.floor(
      props.cards ??
        page?.cards ??
        columnFor(typeof window === 'undefined' ? 0 : window.innerWidth).cards,
    ),
  );
  const all = Children.toArray(props.children);
  const shown = props.rows === 1 ? all.slice(0, perRow) : all;
  const last = shown.length - 1;
  const list = useRef<HTMLUListElement | null>(null);
  const [current, setCurrent] = useState(0);
  const at = Math.max(0, Math.min(current, last));
  // After every render: new cards arrive with their controls in the Tab order.
  useLayoutEffect(() => {
    if (list.current !== null) rove(list.current, at);
  });
  /** The index of the card holding `target` (-1 outside every card). */
  const indexOf = (target: EventTarget): number => {
    const item = target instanceof Element ? target.closest('li') : null;
    return list.current === null || item === null ? -1 : itemsOf(list.current).indexOf(item);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    // Arrows, Home and End move a text field's caret.
    if ((event.target as Element).matches('input,textarea,select,[contenteditable]')) return;
    const from = indexOf(event.target);
    const step = STEPS[event.key];
    const to =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : typeof step === 'number'
            ? from + step
            : step !== undefined && props.rows === 'all'
              ? from + (step === 'row' ? perRow : -perRow)
              : -1;
    const element = list.current;
    const item = element === null || from < 0 ? undefined : itemsOf(element)[to];
    if (element === null || item === undefined) return;
    event.preventDefault();
    rove(element, to);
    setCurrent(to);
    (item.querySelector<HTMLElement>(CONTROLS) ?? (item as HTMLElement)).focus();
    item.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  const onFocus = (event: { target: EventTarget }): void => {
    const index = indexOf(event.target);
    if (index >= 0 && index !== at) setCurrent(index);
  };
  const style = {
    '--page-cards': String(perRow),
    gridTemplateColumns: `repeat(var(--page-cards), ${STORE_CARD_WIDTH}px)`,
    gap: STORE_CARD_GAP,
  } as CSSProperties;
  return (
    <ul
      ref={list}
      // biome-ignore lint/a11y/noRedundantRoles: a list styled without markers loses its role in WebKit; the brief asks for it
      role="list"
      aria-label={props.label}
      className={`grid min-w-0 ${props.className ?? ''}`.trim()}
      style={style}
      data-testid={props.testId}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
    >
      {shown}
    </ul>
  );
}
