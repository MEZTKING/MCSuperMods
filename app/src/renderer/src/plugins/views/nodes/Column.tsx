import type { ColumnNode } from '@msm/plugin-api';
import type { NodeProps } from './kit';

/** Space between a column's children, by `gap`. */
export const COLUMN_GAP: Readonly<Record<string, string>> = Object.freeze({
  none: 'gap-0',
  small: 'gap-1',
  medium: 'gap-2',
  large: 'gap-4',
});

/** `Column`: children one under another. */
export function Column({ node, kit, path }: NodeProps<ColumnNode>) {
  const gap = COLUMN_GAP[String(node.gap)] ?? 'gap-2';
  return <div className={`flex min-w-0 flex-col ${gap}`}>{kit.nodes(node.children, path)}</div>;
}
