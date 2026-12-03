import type { ColourFieldNode } from '@msm/plugin-api';
import { Field, focusProps, type NodeProps, testIdOf, useHeld } from './kit';

const HEX = /^#[0-9a-f]{6}$/;

/** `ColourField`: the host's colour picker, held by the host; sends `change` with `#rrggbb`. */
export function ColourField({ node, kit, path }: NodeProps<ColourFieldNode>) {
  const [value, set] = useHeld(kit, node);
  const hex =
    typeof value === 'string' && HEX.test(value.toLowerCase()) ? value.toLowerCase() : '#000000';
  return (
    <Field label={node.label} help={node.help}>
      {({ id, describedBy }) => (
        <input
          id={id}
          type="color"
          className="h-7 w-10 cursor-pointer rounded border border-border bg-bg p-0.5"
          data-testid={testIdOf(node, path)}
          disabled={node.disabled === true}
          aria-describedby={describedBy}
          value={hex}
          onChange={(event) => set(event.target.value.toLowerCase())}
          {...focusProps(kit, node.id)}
        />
      )}
    </Field>
  );
}
