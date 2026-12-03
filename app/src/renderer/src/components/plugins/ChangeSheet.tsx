/**
 * The review sheet for a plugin's changes (ADR 0137 D5, D14; B847): "<plugin> wants to change
 * n things", one row per thing in plain words, **See it** on a thing with a live view (the
 * mod drawn as it would be, with the views the AI helper's See it uses), **Do it** and
 * **Not now**. Looking changes nothing; Do it applies everything as one undo step, Not now (or
 * Escape) changes nothing. A lazy chunk: `App.tsx` loads it only when a changeset must be shown
 * first.
 *
 * Test ids: `plugin-change-sheet`, `-heading`, `-thing-<n>` (from 1), `-thing-<n>-see`,
 * `-see-it`, `-more`, `-do`, `-not-now`.
 *
 * @packageDocumentation
 */

import { targetById } from '@msm/targets';
import { Dialog } from 'radix-ui';
import { lazy, Suspense, useMemo, useState } from 'react';
import {
  type PluginChangeReview,
  type PluginChangeThing,
  reviewHeading,
} from '../../changeset/plugin-changeset';
import { hasLiveView } from '../../liveviews/registry';
import type { VanillaAssetReader } from '../../preview/model-chain';
import { useUiStore } from '../../store/ui-store';
import { seeItPreview } from '../ai/AiSeeIt';
import { thingName } from '../thing-picker/thing-sources';
import { Button } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';

const LiveThings = lazy(() => import('../../liveviews/LiveThings'));

/** Rows shown at once; the rest are counted. */
export const SHEET_ROWS = 200;

/** One row's words: "Add Ruby Ore", "Rename Old Stone to Ruby Stone", "Write the picture ruby.png". */
export function thingWords(
  thing: PluginChangeThing,
  before: PluginChangeReview['project'],
  after: PluginChangeReview['project'],
): string {
  const name = (project: PluginChangeReview['project'], id: string | undefined) =>
    id === undefined ? 'something' : thingName(project, id);
  switch (thing.what) {
    case 'add':
      return `Add ${name(after, thing.elementId)}`;
    case 'change':
      return `Change ${name(after, thing.elementId)}`;
    case 'rename': {
      const old = name(before, thing.from);
      const now = name(after, thing.elementId);
      return old === now ? `Rename ${old}` : `Rename ${old} to ${now}`;
    }
    case 'remove':
      return `Remove ${name(before, thing.elementId)}`;
    case 'picture': {
      const file = thing.file ?? '';
      return `Write the file ${file.slice(file.lastIndexOf('/') + 1)}`;
    }
  }
}

/** Reads a file of the open project through the preload bridge, or `null`. */
async function readOpenProject(path: string): Promise<Uint8Array | null> {
  const msm = (window as Partial<Window>).msm;
  if (msm === undefined) return null;
  return await msm.fs.readFile(path).catch(() => null);
}

/** Props of {@link ChangeSheet}. */
export interface ChangeSheetProps {
  readonly review: PluginChangeReview;
  /** `true` on Do it, `false` on Not now or Escape. */
  onDone(agreed: boolean): void;
}

/** The sheet; see the module comment. */
export default function ChangeSheet({ review, onDone }: ChangeSheetProps) {
  const preview = useMemo(
    () => seeItPreview(review.project, review.items),
    [review.project, review.items],
  );
  const [seeing, setSeeing] = useState<string | null>(null);
  const openRoot = useUiStore((state) => state.snapshot?.root ?? null);
  const cacheReady = useUiStore((state) => state.minecraft.status?.cache != null);
  const targetId = review.project.targets[0];
  const mcVersion =
    targetId === undefined ? null : (targetById(targetId)?.target.mcVersion ?? null);
  const vanillaAssets = useMemo<VanillaAssetReader | null>(() => {
    const msm = (window as Partial<Window>).msm;
    return cacheReady && mcVersion !== null && msm !== undefined
      ? { readAsset: (path) => msm.minecraft.readAsset(mcVersion, path) }
      : null;
  }, [cacheReady, mcVersion]);
  const files = preview.files;
  const readProject = useMemo(
    () => async (path: string) => files.get(path) ?? (await readOpenProject(path)),
    [files],
  );
  const kindOf = (id: string | undefined): string | undefined => {
    if (id === undefined) return undefined;
    for (const namespace of preview.project.namespaces) {
      const found = namespace.elements.find((element) => element.id === id);
      if (found !== undefined) return found.kind;
    }
    return undefined;
  };
  const seen = preview.things.find((thing) => thing.element.id === seeing);
  const shown = review.things.slice(0, SHEET_ROWS);
  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) onDone(false);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <DialogContent
          data-testid="plugin-change-sheet"
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[min(94vw,620px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title
            className="text-base font-semibold"
            data-testid="plugin-change-sheet-heading"
          >
            {reviewHeading(review)}
          </Dialog.Title>
          <Dialog.Description className="text-sm">
            {`${review.title}. Look first if you like: nothing changes until you choose Do it, and Undo takes it all back in one step.`}
          </Dialog.Description>
          <ul className="flex flex-col gap-0.5" aria-label="What it changes">
            {shown.map((thing, index) => {
              const id = thing.what === 'remove' ? undefined : thing.elementId;
              const kind = kindOf(id);
              const canSee = kind !== undefined && hasLiveView(kind);
              const testId = `plugin-change-sheet-thing-${index + 1}`;
              return (
                <li
                  key={thing.key}
                  className="flex flex-wrap items-center gap-2 text-sm"
                  data-testid={testId}
                  data-what={thing.what}
                >
                  <span>{thingWords(thing, review.project, preview.project)}</span>
                  {canSee && id !== undefined && (
                    <button
                      type="button"
                      className="cursor-pointer rounded px-1.5 py-0.5 text-xs text-accent underline-offset-2 hover:underline"
                      aria-pressed={seeing === id}
                      data-testid={`${testId}-see`}
                      onClick={() => setSeeing(seeing === id ? null : id)}
                    >
                      See it
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {review.things.length > shown.length && (
            <p className="text-xs text-muted" data-testid="plugin-change-sheet-more">
              {`And ${review.things.length - shown.length} more.`}
            </p>
          )}
          {seen !== undefined && (
            <section aria-label="See it" data-testid="plugin-change-sheet-see-it">
              <Suspense fallback={<p className="text-xs text-muted">Loading the view…</p>}>
                <LiveThings
                  project={preview.project}
                  things={[seen]}
                  testId="plugin-change-sheet-see-it"
                  vanillaAssets={vanillaAssets}
                  mcVersion={mcVersion}
                  projectRoot={openRoot}
                  readProject={readProject}
                  onSetup={() =>
                    useUiStore.getState().setMessage({
                      kind: 'info',
                      text: 'Set up your Minecraft folder in Settings, under Game locations, to see Minecraft’s own parts here.',
                    })
                  }
                />
              </Suspense>
            </section>
          )}
          <div className="flex gap-1.5">
            <Button
              data-testid="plugin-change-sheet-do"
              className="border-accent"
              onClick={() => onDone(true)}
            >
              Do it
            </Button>
            <Button data-testid="plugin-change-sheet-not-now" onClick={() => onDone(false)}>
              Not now
            </Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
