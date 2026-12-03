import type { TextNode } from '@msm/plugin-api';
import { type NodeProps, testIdOf, text, toneClass } from './kit';

/** `Text`: plain text, its line breaks kept; `code` in the code font. */
export function Text({ node, path }: NodeProps<TextNode>) {
  const words = text(node.text);
  return (
    <p
      className={`whitespace-pre-wrap break-words text-sm ${toneClass(node.tone)}`}
      data-testid={testIdOf(node, path)}
    >
      {node.code === true ? <code className="font-mono text-xs">{words}</code> : words}
    </p>
  );
}
