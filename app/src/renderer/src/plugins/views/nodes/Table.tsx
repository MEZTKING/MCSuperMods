import type { TableNode, ViewTableColumn, ViewTableRow } from '@msm/plugin-api';
import { useId, useRef } from 'react';
import { type NodeProps, testIdOf, text, useHeld } from './kit';
import { focusLater, ROW_HEIGHT, steppedRow, useVisibleRows, VISIBLE_ROWS } from './rows';

/** A cell as text: yes or no for a boolean, empty for nothing. */
function cellText(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  return text(value);
}

/**
 * `Table`: columns and rows, only the visible rows drawn. With an `id`, each row's first cell is
 * a button that chooses the row (held by the host, sent as `change` with its key); the arrow
 * keys move the choice.
 */
export function Table({ node, kit, path }: NodeProps<TableNode>) {
  const columns: readonly ViewTableColumn[] = Array.isArray(node.columns) ? node.columns : [];
  const rows: readonly ViewTableRow[] = Array.isArray(node.rows) ? node.rows : [];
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
  const spacer = (height: number) =>
    height > 0 ? (
      <tr aria-hidden>
        <td colSpan={Math.max(1, columns.length)} style={{ height, padding: 0 }} />
      </tr>
    ) : null;
  const align = (column: ViewTableColumn | undefined) =>
    column?.align === 'end' ? 'text-right' : 'text-left';
  return (
    <div
      ref={box}
      className="overflow-auto rounded border border-border"
      style={{ maxHeight: (VISIBLE_ROWS + 1) * ROW_HEIGHT }}
      onScroll={onScroll}
    >
      <table
        aria-rowcount={rows.length + 1}
        className="w-full border-collapse text-sm"
        data-testid={id}
      >
        <thead className="sticky top-0 bg-panel">
          <tr aria-rowindex={1}>
            {columns.map((column, index) => (
              <th
                key={`${index}:${text(column?.key)}`}
                scope="col"
                className={`px-2 font-medium text-muted text-xs ${align(column)}`}
                style={{ height: ROW_HEIGHT }}
              >
                {text(column?.label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {spacer(start * ROW_HEIGHT)}
          {rows.slice(start, end).map((row, offset) => {
            const index = start + offset;
            const cells = (row?.cells ?? {}) as Record<string, unknown>;
            return (
              <tr
                key={`${index}:${text(row?.key)}`}
                aria-rowindex={index + 2}
                aria-selected={choosing ? index === chosen : undefined}
                className={index === chosen ? 'bg-panel font-medium' : ''}
                style={{ height: ROW_HEIGHT }}
              >
                {columns.map((column, at) => {
                  const key = text(column?.key);
                  const words = Object.hasOwn(cells, key) ? cellText(cells[key]) : '';
                  return (
                    <td key={`${at}:${key}`} className={`truncate px-2 ${align(column)}`}>
                      {choosing && at === 0 ? (
                        <button
                          id={`${base}-${index}`}
                          type="button"
                          aria-pressed={index === chosen}
                          tabIndex={index === Math.max(chosen, start) ? 0 : -1}
                          className="w-full cursor-pointer text-left hover:underline"
                          onClick={() => choose(index)}
                          onKeyDown={(event) => {
                            const next = steppedRow(event.key, index, rows.length);
                            if (next === null) return;
                            event.preventDefault();
                            choose(next);
                            focusLater(`${base}-${next}`);
                          }}
                        >
                          {words === '' ? `Row ${index + 1}` : words}
                        </button>
                      ) : (
                        words
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {spacer((rows.length - end) * ROW_HEIGHT)}
        </tbody>
      </table>
    </div>
  );
}
