import type { TexturePickerNode } from '@msm/plugin-api';
import { useMemo } from 'react';
import { inputClass } from '../../../forms/scalars';
import { plainIdWords } from '../../../studios/plain-things';
import { Field, focusProps, type NodeProps, testIdOf, text, useHeld } from './kit';

/**
 * `TexturePicker`: the project's pictures (`<namespace>:<path>` under the textures folder,
 * optionally in one folder), held by the host; sends `change` with the texture, or `null`.
 */
export function TexturePicker({ node, kit, path }: NodeProps<TexturePickerNode>) {
  const [value, set] = useHeld(kit, node);
  const things = kit.things();
  const folder = text(node.folder).replace(/^\/+|\/+$/g, '');
  const textures = useMemo(() => {
    if (things === null) return [];
    const root = `${things.texturesFolder}/`;
    const prefix = folder === '' ? root : `${root}${folder}/`;
    const out: string[] = [];
    for (const namespace of things.project.namespaces) {
      for (const asset of namespace.assets) {
        if (asset.path.startsWith(prefix) && asset.path.endsWith('.png')) {
          out.push(`${namespace.name}:${asset.path.slice(root.length, -4)}`);
        }
      }
    }
    return out.sort();
  }, [things, folder]);
  const chosen = typeof value === 'string' ? value : '';
  const options = chosen === '' || textures.includes(chosen) ? textures : [chosen, ...textures];
  return (
    <Field label={node.label} help={node.help}>
      {({ id, describedBy }) => (
        <select
          id={id}
          className={inputClass}
          data-testid={testIdOf(node, path)}
          disabled={node.disabled === true}
          aria-describedby={describedBy}
          value={chosen}
          onChange={(event) => set(event.target.value === '' ? null : event.target.value)}
          {...focusProps(kit, node.id)}
        >
          <option value="">No picture</option>
          {options.map((texture) => (
            <option key={texture} value={texture}>
              {plainIdWords(things?.project, texture)}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
