/**
 * A coded Studio (ADR 0137 D2 `views` with place `studio`, D3; B852): the whole Studio of one of
 * a plugin's own kinds, drawn by the view kit from the plugin's view tree. The host keeps
 * **Every setting** below it (`ElementForm`) and **Where it goes** above it (`EditorArea`), as
 * for every Studio. A plugin cannot replace a built-in kind's Studio: only a view for one of its
 * own kinds is kept (`view-data.ts`). An edit of the open element is an ordinary
 * undoable edit (`view-mount.tsx`). Loaded lazily with `LayoutStudio`, which draws it for a kind
 * that has one.
 *
 * Live view: the kind's live view (B853) sits beside this Studio in the preview panel as beside
 * the built-in ones; until then the preview says it has none.
 *
 * @packageDocumentation
 */

import type { StudioProps } from '../types';
import { viewStudioFor } from './plugin-studio-host';
import { usePluginStudioData } from './use-plugin-studio-data';
import { PluginViewMount } from './view-mount';

/** The coded Studio of a plugin kind. */
export default function ViewStudio(props: StudioProps) {
  const { element, onChange } = props;
  const data = usePluginStudioData();
  const view = viewStudioFor(data, element.kind);
  if (view === undefined) return <div data-testid="schema-form">{props.form}</div>;
  const writer = data.setPluginValue;
  return (
    <section
      aria-label={`Studio from ${view.pluginName}`}
      data-testid="plugin-view-studio"
      className="flex flex-col gap-2"
    >
      <p className="text-muted text-xs">From {view.pluginName}</p>
      <PluginViewMount
        view={view}
        element={element}
        edit={{
          data: (pointer, value, options) => onChange(pointer, value, options),
          meta:
            writer === undefined
              ? undefined
              : (pointer, value, options) =>
                  writer(element.id, view.pluginId, pointer, value, {
                    ...options,
                    kind: element.kind,
                  }),
        }}
      />
    </section>
  );
}
