import type { ListNode, ViewListRow } from '@msm/plugin-api';
import { type KeyboardEvent, useId, useRef } from 'react';
import { type NodeProps, testIdOf, text, toneClass, useHeld } from './kit';
import { focusLater, ROW_HEIGHT, steppedRow, useVisibleRows, VISIBLE_ROWS } from './rows';

/**
 * `List`: rows, only the visible ones drawn. With an `id`, a list box whose chosen row is held
 * by the host and sent as `change` with its key (a click, or the arrow keys, Page Up and Down,
 * Home and End on the chosen row).
 */
export function List({ node, kit, path }: NodeProps<ListNode>) {
  const rows: readonly ViewListRow[] = Array.isArray(node.rows) ? node.rows : [];
  const choosing = typeof node.id === 'string';
  const [value, set] = useHeld(kit, {
    id: choosing ? (node.id as string) : '',
    value: node.selected ?? null,
  });
  const box = useRef<HTMLDivElement>(null);
  const base = useId();
  const { start, end, onScroll, reveal } = useVisibleRows(rows.length);
  const id = testIdOf(node, path);
  if (rows.length === 0) {
    return (
      <p className="text-muted text-sm" data-testid={id}>
        {text(node.empty) || 'Nothing here yet.'}
      </p>
    );
  }
  const chosen = choosing ? rows.findIndex((row) => row?.key === value) : -1;
  const choose = (index: number) => {
    const row = rows[index];
    if (row === undefined) return;
    set(text(row.key));
    reveal(box.current, index);
  };
  const onKey = (event: KeyboardEvent, index: number) => {
    const next = steppedRow(event.key, index, rows.length);
    if (next === null) return;
    event.preventDefault();
    choose(next);
    focusLater(`${base}-${next}`);
  };
  const shown = rows.slice(start, end).map((row, offset) => {
    const index = start + offset;
    const detail = text(row?.detail);
    const words = (
      <>
        <span className={toneClass(row?.tone)}>{text(row?.label)}</span>
        {detail !== '' && <span className="truncate text-muted text-xs">{detail}</span>}
      </>
    );
    const rowClass = `flex w-full items-baseline gap-2 truncate px-2 text-left text-sm ${index === chosen ? 'bg-panel font-medium' : ''}`;
    const size = { height: ROW_HEIGHT, lineHeight: `${ROW_HEIGHT}px` };
    return choosing ? (
      <button
        key={`${index}:${text(row?.key)}`}
        id={`${base}-${index}`}
        type="button"
        role="option"
        aria-selected={index === chosen}
        aria-posinset={index + 1}
        aria-setsize={rows.length}
        tabIndex={index === Math.max(chosen, start) ? 0 : -1}
        className={`${rowClass} cursor-pointer hover:bg-panel`}
        style={size}
        onClick={() => choose(index)}
        onKeyDown={(event) => onKey(event, index)}
      >
        {words}
      </button>
    ) : (
      <li key={`${index}:${text(row?.key)}`} className={rowClass} style={size}>
        {words}
      </li>
    );
  });
  const frame = 'overflow-y-auto rounded border border-border bg-bg';
  const before = <div aria-hidden style={{ height: start * ROW_HEIGHT }} />;
  const after = <div aria-hidden style={{ height: (rows.length - end) * ROW_HEIGHT }} />;
  if (!choosing) {
    return (
      <div className={frame} style={{ maxHeight: VISIBLE_ROWS * ROW_HEIGHT }} onScroll={onScroll}>
        {before}
        <ul data-testid={id}>{shown}</ul>
        {after}
      </div>
    );
  }
  return (
    <div
      ref={box}
      role="listbox"
      aria-label={`${kit.pluginName}: choose one`}
      className={frame}
      style={{ maxHeight: VISIBLE_ROWS * ROW_HEIGHT }}
      data-testid={id}
      onScroll={onScroll}
    >
      {before}
      {shown}
      {after}
    </div>
  );
}
