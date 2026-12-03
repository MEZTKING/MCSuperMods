import type { LiveViewNode } from '@msm/plugin-api';
import { finite, type NodeProps, testIdOf, text } from './kit';

/**
 * `LiveView`: the host's own live view of an element the plugin may read (the element being
 * edited, or any with `project:read`); any other is refused with a line.
 */
export function LiveView({ node, kit, path }: NodeProps<LiveViewNode>) {
  const elementId = text(node.elementId);
  const id = testIdOf(node, path);
  if (elementId === '' || !kit.mayShow(elementId)) {
    return (
      <p className="text-muted text-sm" data-testid={id}>
        {kit.pluginName} may not show other things of your mod here.
      </p>
    );
  }
  const height = finite(node.height);
  return (
    <div data-testid={id} className="min-w-0">
      {kit.liveView(
        elementId,
        height === undefined ? undefined : Math.min(2048, Math.max(32, height)),
      )}
    </div>
  );
}
