import type { SelectNode } from '@msm/plugin-api';
import { inputClass } from '../../../forms/scalars';
import { Field, focusProps, type NodeProps, testIdOf, text, useHeld } from './kit';

/** `Select`: a choice of several, held by the host; sends `change` with the value or `null`. */
export function Select({ node, kit, path }: NodeProps<SelectNode>) {
  const [value, set] = useHeld(kit, node);
  const choices = Array.isArray(node.choices) ? node.choices : [];
  const chosen = typeof value === 'string' ? value : '';
  const choice = choices.find((item) => item?.value === chosen);
  const known = choice !== undefined;
  return (
    <Field label={node.label} help={node.help}>
      {({ id, describedBy }) => (
        <>
          <select
            id={id}
            className={inputClass}
            data-testid={testIdOf(node, path)}
            disabled={node.disabled === true}
            aria-describedby={describedBy}
            value={known ? chosen : ''}
            onChange={(event) => set(event.target.value === '' ? null : event.target.value)}
            {...focusProps(kit, node.id)}
          >
            {!known && <option value="">Not chosen</option>}
            {choices.map((item, index) => (
              <option key={`${index}:${text(item?.value)}`} value={text(item?.value)}>
                {text(item?.label)}
              </option>
            ))}
          </select>
          {text(choice?.help) !== '' && <span className="text-muted">{text(choice?.help)}</span>}
        </>
      )}
    </Field>
  );
}
