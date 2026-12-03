import type { SliderNode } from '@msm/plugin-api';
import { Field, finite, focusProps, type NodeProps, testIdOf, text, useHeld } from './kit';

/** `Slider`: a range, held by the host; sends `change` with the number. */
export function Slider({ node, kit, path }: NodeProps<SliderNode>) {
  const [value, set] = useHeld(kit, node);
  const least = finite(node.min) ?? 0;
  const most = Math.max(least, finite(node.max) ?? 100);
  const number = Math.min(most, Math.max(least, finite(value) ?? least));
  const unit = text(node.unit);
  return (
    <Field label={node.label} help={node.help}>
      {({ id, describedBy }) => (
        <span className="flex items-center gap-2">
          <input
            id={id}
            type="range"
            className="min-w-0 flex-1 accent-accent"
            data-testid={testIdOf(node, path)}
            min={least}
            max={most}
            step={finite(node.step) ?? 1}
            disabled={node.disabled === true}
            aria-describedby={describedBy}
            aria-valuetext={unit === '' ? undefined : `${number} ${unit}`}
            value={number}
            onChange={(event) => {
              const next = event.target.valueAsNumber;
              if (Number.isFinite(next)) set(next);
            }}
            {...focusProps(kit, node.id)}
          />
          <output htmlFor={id} className="text-sm">
            {number}
            {unit === '' ? '' : ` ${unit}`}
          </output>
        </span>
      )}
    </Field>
  );
}
