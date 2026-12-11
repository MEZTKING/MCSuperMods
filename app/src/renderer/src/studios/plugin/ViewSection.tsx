/**
 * Coded sections (ADR 0137 D2 `studioSections` with `view`, Tier 3; B852): a plugin's section on
 * one of its own kinds or on a named built-in kind, drawn by the view kit at the end of the
 * Studio and above Every setting, headed "From <plugin>" like the data sections of B850
 * (`ElementForm`'s section slot). It never replaces the kind's Studio or its live view. An edit
 * of the open element is an ordinary undoable edit (`view-mount.tsx`). Loaded lazily.
 *
 * @packageDocumentation
 */

import { CommonSectionsContext } from '../plain';
import type { StudioSectionSlotProps } from '../types';
import { Section } from '../worldgen/parts';
import type { PluginViewSectionEntry } from './plugin-studio-host';
import { PluginViewMount } from './view-mount';

/** A test id from a section's id. */
function testIdOf(entry: PluginViewSectionEntry): string {
  return `plugin-view-section-${String(entry.data.id ?? entry.pluginId).replace(/[^a-zA-Z0-9_-]+/g, '-')}`;
}

/** One plugin's coded section, headed "From <plugin>". */
function ViewSection(props: StudioSectionSlotProps & { entry: PluginViewSectionEntry }) {
  const { entry, element, onChange, setPluginValue } = props;
  const testId = testIdOf(entry);
  const title = typeof entry.data.title === 'string' ? entry.data.title : entry.pluginName;
  const help = typeof entry.data.help === 'string' ? entry.data.help : undefined;
  const view = entry.view;
  return (
    <section
      aria-label={`From ${entry.pluginName}`}
      data-testid={testId}
      className="flex flex-col gap-1"
    >
      <p className="text-muted text-xs">From {entry.pluginName}</p>
      <Section
        title={title}
        testId={`${testId}-body`}
        {...(help === undefined ? {} : { why: help })}
      >
        {view === undefined ? (
          <p role="alert" className="text-error text-xs">
            A section from {entry.pluginName} cannot be shown. It names a screen it does not have.
          </p>
        ) : (
          <PluginViewMount
            view={view}
            element={element}
            edit={{
              data: (pointer, value, options) => onChange(pointer, value, options),
              meta:
                setPluginValue === undefined
                  ? undefined
                  : (pointer, value, options) =>
                      setPluginValue(element.id, entry.pluginId, pointer, value, {
                        ...options,
                        kind: element.kind,
                      }),
            }}
          />
        )}
      </Section>
    </section>
  );
}

/** The plugins' coded sections on the element's kind: `ElementForm`'s section slot, Tier 3. */
export default function ViewSections(
  props: StudioSectionSlotProps & { entries: readonly PluginViewSectionEntry[] },
) {
  return (
    <CommonSectionsContext.Provider value={null}>
      <div className="flex flex-col gap-3" data-testid="plugin-view-sections">
        {props.entries.map((entry) => (
          <ViewSection
            key={`${entry.pluginId}:${String(entry.data.id)}`}
            {...props}
            entry={entry}
          />
        ))}
      </div>
    </CommonSectionsContext.Provider>
  );
}
