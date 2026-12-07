/**
 * The page column (ADR 0143 D1): one centred column as wide as a whole number of cards, with a
 * gutter each side. It counts itself from the width of the box it sits in (the window on Home, the
 * editor panel in a Studio), follows that box with a `ResizeObserver`, and hands the numbers to
 * its children as the CSS variables `--page-column` (pixels) and `--page-cards` (a number) and
 * through {@link usePageColumn} ({@link CardGrid} reads it). Before the observer first reports it
 * uses the window's width, so the first render does not shift.
 *
 * @packageDocumentation
 */

import {
  type CSSProperties,
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { columnFor, type PageColumnLayout } from './layout';

const PageColumnContext = createContext<PageColumnLayout | null>(null);

/** The nearest page column's numbers, or `null` outside one. */
export function usePageColumn(): PageColumnLayout | null {
  return useContext(PageColumnContext);
}

/** Props of {@link PageColumn}. */
export interface PageColumnProps {
  readonly children: ReactNode;
  /** Classes for the column itself (the centred, whole-card-wide box). */
  readonly className?: string;
  readonly testId?: string;
}

function windowWidth(): number {
  return typeof window === 'undefined' ? 0 : window.innerWidth;
}

function same(a: PageColumnLayout, b: PageColumnLayout): boolean {
  return a.gutter === b.gutter && a.cards === b.cards && a.column === b.column;
}

/** A page's one column of content, snapped to whole cards and centred. */
export function PageColumn(props: PageColumnProps) {
  const box = useRef<HTMLDivElement | null>(null);
  const [layout, setLayout] = useState<PageColumnLayout>(() => columnFor(windowWidth()));
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    const follow = (width: number): void => {
      if (!(width > 0)) return;
      const next = columnFor(width);
      setLayout((before) => (same(before, next) ? before : next));
    };
    follow(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry === undefined) return;
      follow(entry.borderBoxSize?.[0]?.inlineSize ?? element.getBoundingClientRect().width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const style = {
    '--page-column': `${layout.column}px`,
    '--page-cards': String(layout.cards),
    paddingInline: layout.gutter,
  } as CSSProperties;
  return (
    <PageColumnContext.Provider value={layout}>
      <div
        ref={box}
        className="w-full min-w-0"
        style={style}
        data-page-cards={layout.cards}
        data-testid={props.testId}
      >
        <div
          className={props.className}
          style={{ width: layout.column, maxWidth: '100%', marginInline: 'auto' }}
        >
          {props.children}
        </div>
      </div>
    </PageColumnContext.Provider>
  );
}

/** Props of {@link Prose}. */
export interface ProseProps {
  readonly children: ReactNode;
  readonly className?: string;
}

/** A block of paragraphs inside the column, capped at 72 characters a line (ADR 0143 D1). */
export function Prose(props: ProseProps) {
  return (
    <div className={props.className} style={{ maxWidth: '72ch' }}>
      {props.children}
    </div>
  );
}
