import type { RowNode } from '@msm/plugin-api';
import { COLUMN_GAP } from './Column';
import type { NodeProps } from './kit';

const ALIGN: Readonly<Record<string, string>> = Object.freeze({
  centre: 'justify-center',
  end: 'justify-end',
  spread: 'justify-between',
});

/** `Row`: children side by side, wrapping when the space runs out. */
export function Row({ node, kit, path }: NodeProps<RowNode>) {
  const gap = COLUMN_GAP[String(node.gap)] ?? 'gap-1';
  const align = ALIGN[String(node.align)] ?? 'justify-start';
  return (
    <div className={`flex min-w-0 flex-wrap items-center ${gap} ${align}`}>
      {kit.nodes(node.children, path)}
    </div>
  );
}
