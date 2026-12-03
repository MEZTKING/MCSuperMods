import type { NoticeNode } from '@msm/plugin-api';
import { type NodeProps, testIdOf, text, toneClass } from './kit';

const BORDER: Readonly<Record<string, string>> = Object.freeze({
  accent: 'border-accent',
  error: 'border-error',
  warning: 'border-warning',
});

/** `Notice`: a boxed message with a bold first line. */
export function Notice({ node, path }: NodeProps<NoticeNode>) {
  const title = text(node.title);
  const border = BORDER[String(node.tone)] ?? 'border-border';
  return (
    <div
      role="note"
      className={`flex flex-col gap-0.5 rounded border bg-panel p-2 text-sm ${border}`}
      data-testid={testIdOf(node, path)}
    >
      {title !== '' && <p className={`font-semibold ${toneClass(node.tone)}`}>{title}</p>}
      <p className="whitespace-pre-wrap break-words">{text(node.text)}</p>
    </div>
  );
}
