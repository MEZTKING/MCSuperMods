/**
 * The banner of a change to Minecraft (ADR 0150 D8, B1225): **This changes Minecraft itself** (or
 * **This adds to Minecraft's list** for a tag that only adds) above the Studio, or under a changed
 * picture in the asset list, with **Compare with Minecraft's** and **Put Minecraft's back** (one
 * undo step). A lazy chunk: `EditorArea` and `AssetList` mount it only for a change.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { lazy, Suspense, useState } from 'react';
import type {
  MinecraftChangeRecord,
  MinecraftChangesView,
} from '../../../session/minecraft-changes';
import { Button } from '../../ui/Button';

/** Compare, read when asked: a chunk of its own, so the banner stays small. */
const CompareView = lazy(() => import('./CompareView'));

/** Props of {@link ChangeBanner}. */
export interface ChangeBannerProps {
  readonly view: MinecraftChangesView;
  readonly record: MinecraftChangeRecord;
  /** The thing's name in words, for the undo label. */
  readonly name: string;
  readonly project: Project;
}

/** The banner's heading for a change. */
export function bannerWords(record: Pick<MinecraftChangeRecord, 'how'>): {
  title: string;
  line: string;
} {
  return record.how === 'adds-to'
    ? {
        title: "This adds to Minecraft's list",
        line: "Minecraft's own entries stay, and yours are added to them.",
      }
    : {
        title: 'This changes Minecraft itself',
        line: 'Every world that uses your pack or mod gets yours in place of Minecraft’s.',
      };
}

/** The banner, with Compare and Put back. */
export default function ChangeBanner({ view, record, name, project }: ChangeBannerProps) {
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const words = bannerWords(record);
  const target =
    record.element !== undefined ? { element: record.element } : { asset: record.asset ?? '' };
  return (
    <aside
      aria-label={words.title}
      data-testid="minecraft-change-banner"
      data-how={record.how}
      className="flex flex-col gap-2 rounded border border-accent/40 bg-note px-2 py-1.5 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex min-w-0 flex-1 flex-col">
          <b data-testid="minecraft-change-title">{words.title}</b>
          <span className="text-muted text-xs">{words.line}</span>
        </span>
        <Button
          data-testid="minecraft-change-compare"
          aria-expanded={comparing}
          onClick={() => setComparing((open) => !open)}
        >
          Compare with Minecraft&apos;s
        </Button>
        <Button
          data-testid="minecraft-change-put-back"
          disabled={busy}
          title="Take your change out, so Minecraft uses its own again. Undo brings it back."
          onClick={() => {
            setBusy(true);
            void view.putBack(target, name).finally(() => setBusy(false));
          }}
        >
          Put Minecraft&apos;s back
        </Button>
      </div>
      {comparing && (
        <Suspense fallback={null}>
          <CompareView view={view} record={record} project={project} />
        </Suspense>
      )}
    </aside>
  );
}
