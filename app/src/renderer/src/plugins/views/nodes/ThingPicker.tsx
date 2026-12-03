import type { ThingPickerNode } from '@msm/plugin-api';
import { useMemo } from 'react';
import { PlainIdField, PlainThingsContext, plainIdWords } from '../../../studios/plain-things';
import { type NodeProps, testIdOf, text, useHeld } from './kit';

/**
 * `ThingPicker`: the host's picker of things (the Studios' plain id field and its ThingPicker);
 * sends `change` with the id, or `null`. `projectOnly` leaves vanilla's own things out.
 */
export function ThingPicker({ node, kit, path }: NodeProps<ThingPickerNode>) {
  const [value, set] = useHeld(kit, node);
  const base = kit.things();
  const things = useMemo(() => {
    if (base === null || node.projectOnly !== true) return base;
    const own = new Set(base.project.namespaces.map((namespace) => namespace.name));
    return {
      ...base,
      registries: {
        ids: (registry: string) =>
          base.registries.ids(registry).filter((id) => own.has(id.split(':')[0] ?? '')),
      },
    };
  }, [base, node.projectOnly]);
  const id = typeof value === 'string' ? value : '';
  const label = text(node.label);
  const help = text(node.help);
  return (
    <div className="flex flex-col gap-1">
      {node.disabled === true ? (
        <div className="flex flex-col gap-0.5 text-xs" data-testid={testIdOf(node, path)}>
          <span className="text-muted">{label}</span>
          <span className="text-sm">{id === '' ? 'None' : plainIdWords(base?.project, id)}</span>
        </div>
      ) : (
        <PlainThingsContext.Provider value={things}>
          <PlainIdField
            label={label}
            value={id}
            registry={text(node.registry)}
            testId={testIdOf(node, path)}
            onCommit={(next) => set(next === '' ? null : next)}
          />
        </PlainThingsContext.Provider>
      )}
      {help !== '' && <p className="text-muted text-xs">{help}</p>}
    </div>
  );
}
