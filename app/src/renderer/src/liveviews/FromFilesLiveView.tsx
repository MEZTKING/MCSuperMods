/**
 * A plugin kind seen live from the files it lowers to (ADR 0137 D12, `fromFiles`, the default;
 * B853): the host lowers the element in the plugin's worker, reads each lowered file it knows
 * back into a stand-in element (`plugin/from-files-index.ts`, spike B840 S13's keying) and shows
 * the stand-ins side by side, each with the host's own view of its kind (a function's lines, a
 * tag's members, a loot table's Roll it, a model in 3D, a picture), over the project with the
 * stand-ins laid on it and a reader over the lowered files (pictures included). No plugin code
 * draws anything.
 *
 * It follows edits by itself: lowered again 150 ms after an edit, one lowering at a time, with a
 * deadline; the last good picture stays with "Catching up" until the newest one is in. A kind
 * none of whose files has a view says "No live preview" and is reported.
 *
 * @packageDocumentation
 */

import type { OutputFile } from '@msm/plugin-api';
import { lazy, Suspense, useMemo } from 'react';
import { pngDataUrl } from '../preview/bundle-source';
import { LiveViewFrame } from './frame/LiveViewFrame';
import { useFollowEdits } from './plugin/follow-edits';
import {
  createFromFilesIndex,
  loweredFileReader,
  MODEL_FILE_KINDS,
  PICTURE_KIND,
  projectWithStandIns,
  type StandIn,
  standInsOf,
} from './plugin/from-files-index';
import { NoLivePreviewLine } from './plugin/NoLivePreview';
import { type PluginLiveViewEntry, usePluginLiveViews } from './plugin-views';
import { type LiveViewProps, liveViewComponent } from './registry';

const ModelFileView = lazy(() => import('./plugin/ModelFileView'));

/** The wait after an edit before lowering again. */
export const FROM_FILES_DEBOUNCE_MS = 150;

/**
 * The most one lowering may take here: past the sandbox's own `lower` deadline (2 s, which
 * stops the plugin as ADR 0137 D7 says), so the plugin's own error is the one shown.
 */
export const FROM_FILES_DEADLINE_MS = 2500;

/** At most this many files are shown; the rest are counted. */
export const FROM_FILES_SHOWN = 12;

/** One lowered picture, as it is. */
function PictureFile({ part }: { part: StandIn }) {
  const url = useMemo(
    () => (part.bytes === undefined ? null : pngDataUrl(part.bytes)),
    [part.bytes],
  );
  return (
    <LiveViewFrame title="Picture" fidelity="checked">
      {url === null ? null : (
        <img
          alt={part.element.id}
          src={url}
          data-testid="live-from-files-picture"
          className="max-h-32 max-w-32 [image-rendering:pixelated]"
        />
      )}
    </LiveViewFrame>
  );
}

/** The host's own view of one stand-in. */
function StandInView(props: LiveViewProps & { part: StandIn }) {
  const { part, ...rest } = props;
  const kind = part.element.kind;
  if (kind === PICTURE_KIND) return <PictureFile part={part} />;
  if (MODEL_FILE_KINDS.has(kind)) return <ModelFileView {...rest} element={part.element} />;
  const View = liveViewComponent(kind);
  if (View === null) return null;
  return <View {...rest} element={part.element} />;
}

/** The status line above the parts: catching up, slow, or why the newest edit is not shown. */
function StatusLine(props: {
  entry: PluginLiveViewEntry;
  catchingUp: boolean;
  slow: boolean;
  error: string | null;
}) {
  const { entry, catchingUp, slow, error } = props;
  if (error !== null) {
    return (
      <p role="status" data-testid="live-catching-up" className="text-xs text-warning">
        {`Catching up: showing the last picture. ${entry.pluginName} could not make the newest one. ${error}`}
      </p>
    );
  }
  if (!catchingUp && !slow) return null;
  return (
    <p role="status" data-testid="live-catching-up" className="text-xs text-muted">
      {catchingUp ? 'Catching up…' : ''}
      {slow
        ? `${catchingUp ? ' ' : ''}This is slow: ${entry.pluginName} takes a while to answer.`
        : ''}
    </p>
  );
}

/** The view; see the module comment. */
export default function FromFilesLiveView(props: LiveViewProps) {
  const { element, project } = props;
  const { entries, host } = usePluginLiveViews();
  const entry = entries.get(element.kind);
  const pluginName = entry?.pluginName ?? 'The plugin';
  const followed = useFollowEdits<typeof element, readonly OutputFile[]>(element, {
    work: (current) =>
      host === null
        ? Promise.reject(new Error('Plugins are still starting.'))
        : host.lower(current),
    debounceMs: FROM_FILES_DEBOUNCE_MS,
    deadlineMs: FROM_FILES_DEADLINE_MS,
    lateWords: `${pluginName} did not answer in time.`,
  });
  const folders = host?.folders() ?? null;
  const index = useMemo(
    () =>
      createFromFilesIndex({
        folderFor: (kind) => host?.folderFor(kind),
        folders,
      }),
    [host, folders],
  );
  const files = followed.value;
  const parts = useMemo(() => (files === null ? null : standInsOf(files, index)), [files, index]);
  const laid = useMemo(
    () => (parts === null ? project : projectWithStandIns(project, parts.shown)),
    [project, parts],
  );
  const readProject = useMemo(
    () => (files === null ? props.readProject : loweredFileReader(files, props.readProject)),
    [files, props.readProject],
  );
  if (entry === undefined) {
    return (
      <p role="status" data-testid="live-view-none" className="text-sm text-muted">
        This kind has no live view yet.
      </p>
    );
  }
  const status = (
    <StatusLine
      entry={entry}
      catchingUp={followed.catchingUp}
      slow={followed.slow}
      error={files === null ? null : followed.error}
    />
  );
  if (parts === null) {
    return (
      <div data-testid="live-from-files" data-state="waiting" className="flex flex-col gap-2">
        {followed.error === null ? (
          <p role="status" className="text-sm text-muted" data-testid="live-from-files-waiting">
            {`Making what ${entry.pluginName} lowers this to…`}
          </p>
        ) : (
          <p role="status" className="text-sm text-warning" data-testid="live-from-files-failed">
            {`${entry.pluginName} could not make its files. ${followed.error}`}
          </p>
        )}
      </div>
    );
  }
  if (parts.shown.length === 0) {
    const count = parts.unknown.length;
    return (
      <div data-testid="live-from-files" data-state="none" className="flex flex-col gap-2">
        {status}
        <NoLivePreviewLine
          kind={entry.kind}
          pluginName={entry.pluginName}
          why={
            count === 0
              ? 'It makes no data or resource pack files to show.'
              : `MSM has no view of the ${count === 1 ? 'file' : `${count} files`} it makes.`
          }
        />
      </div>
    );
  }
  const shown = parts.shown.slice(0, FROM_FILES_SHOWN);
  const more = parts.shown.length - shown.length + parts.unknown.length;
  const viewProps: LiveViewProps = {
    ...props,
    project: laid,
    ...(readProject === undefined ? {} : { readProject }),
  };
  return (
    <div
      data-testid="live-from-files"
      data-state={followed.catchingUp ? 'catching-up' : 'ready'}
      data-kind={entry.kind}
      className="flex flex-col gap-3"
    >
      <p className="text-xs text-muted" data-testid="live-from-files-intro">
        {`What ${entry.pluginName} makes of it, in MSM’s own views:`}
      </p>
      {status}
      {shown.map((part) => (
        <div
          key={`${part.element.kind} ${part.element.id}`}
          data-testid="live-from-files-part"
          data-kind={part.element.kind}
          data-path={part.path}
          className="border-border border-t pt-3 first-of-type:border-t-0 first-of-type:pt-0"
        >
          <Suspense fallback={<p className="text-sm text-muted">Loading view…</p>}>
            <StandInView {...viewProps} part={part} />
          </Suspense>
        </div>
      ))}
      {more > 0 && (
        <p className="text-xs text-muted" data-testid="live-from-files-more">
          {`And ${more} more ${more === 1 ? 'file' : 'files'} without a view here.`}
        </p>
      )}
    </div>
  );
}
