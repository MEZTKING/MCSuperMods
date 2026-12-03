import type { ToggleNode } from '@msm/plugin-api';
import { useId } from 'react';
import { focusProps, type NodeProps, testIdOf, text, useHeld } from './kit';

/** `Toggle`: an on and off switch, held by the host; sends `change` with a boolean. */
export function Toggle({ node, kit, path }: NodeProps<ToggleNode>) {
  const [value, set] = useHeld(kit, node);
  const id = useId();
  const help = text(node.help);
  return (
    <div className="flex flex-col gap-0.5">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          data-testid={testIdOf(node, path)}
          disabled={node.disabled === true}
          checked={value === true}
          aria-describedby={help === '' ? undefined : `${id}-help`}
          onChange={(event) => set(event.target.checked)}
          {...focusProps(kit, node.id)}
        />
        {text(node.label)}
      </label>
      {help !== '' && (
        <p id={`${id}-help`} className="text-muted text-xs">
          {help}
        </p>
      )}
    </div>
  );
}
