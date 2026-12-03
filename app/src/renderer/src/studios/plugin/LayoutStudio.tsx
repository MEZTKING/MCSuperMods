/**
 * A Studio from a plugin's data (ADR 0137 D2 `studioLayouts`, B850): one of the plugin's own
 * kinds drawn like the built-in Studios, each layout section a `Section` with its parts and, at
 * its bottom, a More options holding the parts marked `moreOptions`. Fields the layout leaves out
 * are under `ElementForm`'s Every setting. A layout that is not well formed, or names a path the
 * kind's schema lacks, is refused with the reason (and the path), and the schema form shows in
 * its place. A kind with a coded Studio (B852) gets that instead ({@link PluginStudio}). Loaded
 * lazily.
 *
 * Live view: the kind's live view (B853) sits beside this Studio in the preview panel as beside
 * the built-in ones; until then the preview says it has none.
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import type { StudioProps } from '../types';
import { Section } from '../worldgen/parts';
import { LayoutParts, type PartsContext } from './LayoutSection';
import { layoutEntryFor, viewStudioFor } from './plugin-studio-host';
import { usePluginStudioData } from './use-plugin-studio-data';
import ViewStudio from './ViewStudio';
import { checkLayout, conditionHolds, fillText } from './widgets';

/** The Studio of a plugin kind: its coded Studio (B852) if it has one, else its layout. */
export default function PluginStudio(props: StudioProps) {
  const coded = viewStudioFor(usePluginStudioData(), props.element.kind) !== undefined;
  return coded ? <ViewStudio {...props} /> : <LayoutStudio {...props} />;
}

/** The Studio of a plugin kind with a layout. */
function LayoutStudio(props: StudioProps) {
  const { element, node, onChange, project, target } = props;
  const data = usePluginStudioData();
  const entry = layoutEntryFor(data, element.kind);
  const checked = useMemo(
    () => (entry === undefined ? null : checkLayout(entry.data, node)),
    [entry, node],
  );
  if (entry === undefined || checked === null) {
    return <div data-testid="schema-form">{props.form}</div>;
  }
  if (!checked.ok) {
    return (
      <div className="flex flex-col gap-2" data-testid="plugin-layout-refused">
        <p role="alert" className="text-error text-sm">
          The Studio from {entry.pluginName} cannot be shown. {checked.message}
        </p>
        <div data-testid="schema-form">{props.form}</div>
      </div>
    );
  }
  const context: PartsContext = {
    project,
    elementId: element.id,
    facts: target,
    root: element.data,
    node,
    change: onChange,
  };
  const fill = (text: string) => fillText(text, { id: element.id, root: element.data });
  return (
    <section
      aria-label={`Studio from ${entry.pluginName}`}
      data-testid="plugin-layout-studio"
      className="flex flex-col gap-4"
    >
      {checked.value.sections
        .filter((section) => conditionHolds(section.shownWhen, element.data))
        .map((section) => (
          <Section
            key={section.id}
            title={section.title}
            testId={`plugin-layout-${section.id.replace(/[^a-zA-Z0-9_-]+/g, '-')}`}
            {...(section.help === undefined ? {} : { why: fill(section.help) })}
          >
            <LayoutParts items={section.items} base="" context={context} />
          </Section>
        ))}
    </section>
  );
}
