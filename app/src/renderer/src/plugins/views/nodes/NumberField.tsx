import type { NumberFieldNode } from '@msm/plugin-api';
import { useRef, useState } from 'react';
import { inputClass } from '../../../forms/scalars';
import { Field, finite, focusProps, type NodeProps, testIdOf, text, useHeld } from './kit';

/** Whether `number` may be sent for `node` (whole when asked, within its bounds). */
function fits(node: NumberFieldNode, number: number): boolean {
  const least = finite(node.min);
  const most = finite(node.max);
  return (
    (node.integer !== true || Number.isInteger(number)) &&
    (least === undefined || number >= least) &&
    (most === undefined || number <= most)
  );
}

/**
 * `NumberField`: a number box, held by the host; sends `change` with a number, or `null` when
 * emptied. What the user types stays as typed ("1." on the way to "1.5"); a number outside the
 * field's bounds is marked and not sent.
 */
export function NumberField({ node, kit, path }: NodeProps<NumberFieldNode>) {
  const [value, set] = useHeld(kit, node);
  const held = finite(value);
  const [typed, setTyped] = useState(held === undefined ? '' : String(held));
  const shown = useRef(held);
  // A value the plugin set while the user was elsewhere replaces what was typed.
  if (shown.current !== held) {
    shown.current = held;
    if (held === undefined ? typed.trim() !== '' : Number(typed) !== held) {
      setTyped(held === undefined ? '' : String(held));
    }
  }
  const parsed = typed.trim() === '' ? null : Number(typed);
  const invalid = parsed !== null && (!Number.isFinite(parsed) || !fits(node, parsed));
  const unit = text(node.unit);
  return (
    <Field label={node.label} help={node.help}>
      {({ id, describedBy }) => (
        <span className="flex items-center gap-2">
          <input
            id={id}
            type="number"
            className={`${inputClass} w-28`}
            data-testid={testIdOf(node, path)}
            inputMode={node.integer === true ? 'numeric' : 'decimal'}
            min={finite(node.min)}
            max={finite(node.max)}
            step={finite(node.step) ?? (node.integer === true ? 1 : 'any')}
            disabled={node.disabled === true}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            value={typed}
            onChange={(event) => {
              const next = event.target.value;
              setTyped(next);
              const number = next.trim() === '' ? null : Number(next);
              if (number === null || (Number.isFinite(number) && fits(node, number))) {
                shown.current = number ?? undefined;
                set(number);
              }
            }}
            {...focusProps(kit, node.id)}
          />
          {unit !== '' && <span className="text-muted">{unit}</span>}
        </span>
      )}
    </Field>
  );
}
