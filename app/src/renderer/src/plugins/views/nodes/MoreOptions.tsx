import type { MoreOptionsNode } from '@msm/plugin-api';
import { MoreOptions as HostMoreOptions } from '../../../components/ui/MoreOptions';
import { type NodeProps, testIdOf } from './kit';

/** `MoreOptions`: the host's More options (ADR 0130), remembered per plugin and node. */
export function MoreOptions({ node, kit, path }: NodeProps<MoreOptionsNode>) {
  return (
    <HostMoreOptions storageKey={`plugin-${kit.pluginId}-${testIdOf(node, path)}`}>
      {kit.nodes(node.children, path)}
    </HostMoreOptions>
  );
}
