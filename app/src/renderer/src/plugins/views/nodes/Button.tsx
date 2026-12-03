import type { ButtonNode } from '@msm/plugin-api';
import { Button as HostButton } from '../../../components/ui/Button';
import { type NodeProps, testIdOf, text, toneClass } from './kit';

/** `Button`: the host's button; sends `click`. `accent` is the screen's main action. */
export function Button({ node, kit, path }: NodeProps<ButtonNode>) {
  const accent = node.tone === 'accent' ? 'border-accent font-medium' : '';
  return (
    <HostButton
      className={`${accent} ${node.tone === 'accent' ? '' : toneClass(node.tone)}`}
      data-testid={testIdOf(node, path)}
      disabled={node.disabled === true}
      onClick={() => kit.click(node.id)}
    >
      {text(node.label)}
    </HostButton>
  );
}
