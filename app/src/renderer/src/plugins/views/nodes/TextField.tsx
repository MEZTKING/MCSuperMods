import { APP_PLUGIN_LIMITS, type TextFieldNode } from '@msm/plugin-api';
import { inputClass } from '../../../forms/scalars';
import { Field, finite, focusProps, type NodeProps, testIdOf, text, useHeld } from './kit';

/** `TextField`: a text box, held by the host; sends `change` with the text. */
export function TextField({ node, kit, path }: NodeProps<TextFieldNode>) {
  const [value, set] = useHeld(kit, node);
  const most = Math.min(
    finite(node.maxLength) ?? Number.POSITIVE_INFINITY,
    APP_PLUGIN_LIMITS.viewStringLength,
  );
  const placeholder = text(node.placeholder);
  return (
    <Field label={node.label} help={node.help}>
      {({ id, describedBy }) => {
        const shared = {
          id,
          className: inputClass,
          'data-testid': testIdOf(node, path),
          value: text(value),
          maxLength: most,
          disabled: node.disabled === true,
          'aria-describedby': describedBy,
          ...(placeholder === '' ? {} : { placeholder }),
          ...focusProps(kit, node.id),
        };
        return node.multiline === true ? (
          <textarea
            rows={4}
            {...shared}
            onChange={(event) => set(event.target.value.slice(0, most))}
          />
        ) : (
          <input
            type="text"
            {...shared}
            onChange={(event) => set(event.target.value.slice(0, most))}
          />
        );
      }}
    </Field>
  );
}
