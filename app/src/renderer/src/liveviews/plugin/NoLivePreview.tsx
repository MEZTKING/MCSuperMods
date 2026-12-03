/**
 * A plugin kind with nothing to show live (ADR 0137 D12; B853): a kind the plugin marked as
 * having nothing a player sees or hears is exempt and says why in the plugin's words; a kind
 * whose live view cannot be shown says "No live preview" with the reason, and is reported on the
 * plugin's card in Settings > Plugins (`plugin-views.ts`).
 *
 * @packageDocumentation
 */

import { useEffect } from 'react';
import { NO_LIVE_PREVIEW_WORDS, reportNoLivePreview, usePluginLiveViews } from '../plugin-views';
import type { LiveViewProps } from '../registry';

/** The "No live preview" line, reported once for the kind. */
export function NoLivePreviewLine(props: { kind: string; pluginName: string; why: string }) {
  const { kind, why } = props;
  useEffect(() => {
    reportNoLivePreview(kind, why);
  }, [kind, why]);
  return (
    <div role="status" data-testid="live-view-no-preview" className="flex flex-col gap-1 text-sm">
      <p className="font-medium">{NO_LIVE_PREVIEW_WORDS}</p>
      <p className="text-muted">{why}</p>
      <p className="text-xs text-muted">
        {`${props.pluginName} can add one; Settings > Plugins lists it.`}
      </p>
    </div>
  );
}

/** The view of a `none` kind (exempt) or of an entry that cannot be shown. */
export default function NoLivePreview({ element }: LiveViewProps) {
  const entry = usePluginLiveViews().entries.get(element.kind);
  if (entry === undefined) {
    return (
      <p role="status" data-testid="live-view-none" className="text-sm text-muted">
        This kind has no live view yet.
      </p>
    );
  }
  if (entry.problem === undefined && entry.mode === 'none') {
    return (
      <p role="status" data-testid="live-view-exempt" className="text-sm text-muted">
        {`Nothing to see or hear here: ${entry.reason ?? `${entry.pluginName} says a player cannot see or hear it.`}`}
      </p>
    );
  }
  return (
    <NoLivePreviewLine
      kind={entry.kind}
      pluginName={entry.pluginName}
      why={entry.problem ?? 'Its live view cannot be shown.'}
    />
  );
}
