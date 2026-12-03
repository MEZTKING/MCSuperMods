import type { HeadingNode } from '@msm/plugin-api';
import { type NodeProps, testIdOf, text } from './kit';

/** `Heading`: levels 1 to 3 under the host's own heading of the screen. */
export function Heading({ node, path }: NodeProps<HeadingNode>) {
  const words = text(node.text);
  const id = testIdOf(node, path);
  if (node.level === 1) {
    return (
      <h3 className="font-semibold text-base" data-testid={id}>
        {words}
      </h3>
    );
  }
  if (node.level === 3) {
    return (
      <h5 className="font-medium text-sm" data-testid={id}>
        {words}
      </h5>
    );
  }
  return (
    <h4 className="font-semibold text-sm" data-testid={id}>
      {words}
    </h4>
  );
}
