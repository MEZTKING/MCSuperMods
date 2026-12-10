/**
 * The dispense behaviour's live view (ADR 0149 D4, ADR 0119 D1; B1212): a dispenser holding an item
 * that uses the behaviour, and what it does with something different in front each time (nothing,
 * water, lava, a chest, TNT, a mob, a block), worked out by the same decision Try it's dispenser
 * plays (`@msm/sim` `decideDispense`). Each line says whether Try it plays it or says it. The item
 * is one of the project's items that use the behaviour, or a vanilla item that fits its first step.
 * A function of its props only, so it follows an edit in the same render (the registry's rule).
 *
 * @packageDocumentation
 */

import { defaultTargetId, targetById } from '@msm/targets';
import { useMemo, useState } from 'react';
import type { LiveViewProps } from '../../liveviews/registry';
import { dispenseComponentKey, itemsUsing, outcomes, sampleItem, stepsOf } from './dispense-model';

const itemWords = (id: string): string => id.slice(id.indexOf(':') + 1).replace(/_/g, ' ');

/** The live view. */
export default function DispenseLiveView(props: LiveViewProps) {
  const { project, element } = props;
  const target = targetById(project.targets[0] ?? defaultTargetId)?.target;
  const facts = target?.items?.dispenseBehaviours;
  const steps = useMemo(() => stepsOf(element.data), [element.data]);
  const users = itemsUsing(project, element.id, dispenseComponentKey(facts));
  const choices = [...users, sampleItem(steps)];
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const item = picked !== undefined && choices.includes(picked) ? picked : (choices[0] as string);
  const rows = useMemo(() => outcomes(steps, item), [steps, item]);

  return (
    <div className="flex flex-col gap-3 p-3" data-testid="dispense-live-view">
      {facts === undefined && (
        <p
          role="status"
          className="text-warning text-sm"
          data-testid="dispense-live-not-in-version"
        >
          Minecraft {target?.mcVersion} has no dispense behaviours: this one does nothing there.
        </p>
      )}
      <label className="flex flex-col gap-0.5 text-xs">
        <span className="text-muted">In the dispenser</span>
        <select
          className="rounded-control border border-border-strong bg-panel px-2 py-1 text-sm"
          value={item}
          data-testid="dispense-live-item"
          onChange={(event) => setPicked(event.target.value)}
        >
          {choices.map((id) => (
            <option key={id} value={id}>
              {itemWords(id)}
            </option>
          ))}
        </select>
      </label>
      <ul className="flex flex-col gap-2" data-testid="dispense-live-outcomes">
        {rows.map((row) => (
          <li
            key={row.situation.key}
            className="flex items-start gap-3 rounded-card border border-border bg-panel p-2"
            data-testid={`dispense-live-${row.situation.key}`}
          >
            <span
              aria-hidden="true"
              className="mt-0.5 inline-block size-6 shrink-0 rounded-sm border border-border-strong bg-surface"
              title="The dispenser"
            />
            <div className="flex flex-col">
              <span className="text-muted text-xs">{row.situation.words}</span>
              <span className="text-sm">{row.words}</span>
              <span
                className={row.played ? 'text-muted text-xs' : 'text-warning text-xs'}
                data-testid={`dispense-live-${row.situation.key}-fidelity`}
              >
                {row.played
                  ? 'Try it plays this.'
                  : 'Only in Minecraft: Try it says it instead of playing it.'}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-muted text-xs">
        Power a dispenser in Try it to see it happen in the world.
      </p>
    </div>
  );
}
