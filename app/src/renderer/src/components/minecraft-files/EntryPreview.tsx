/**
 * The selected file's live view in **Change something in Minecraft**, before anything is written
 * (ADR 0150 D7): Minecraft's file as an in-memory element of the `minecraft` namespace laid over
 * the project and drawn by its kind's own view (`BundleLiveView`); a picture at its own size,
 * pixel-sharp; a sound event on **Play**; the first lines of a language or a text file. Looking
 * writes nothing: the bytes are read when the entry is selected and kept only while it is.
 *
 * Test ids: `mc-files-preview` (with `data-state`: `loading`, `ready`, `missing`), `mc-files-picture`.
 *
 * @packageDocumentation
 */

import { createElement, createEmptyProject, type Json, type Project } from '@msm/core';
import { lazy, Suspense, useEffect, useState } from 'react';
import { SoundPlayButton } from '../../audio/SoundPlayButton';
import { MINECRAFT_NAMESPACE, type MinecraftEntry } from '../../minecraft-files/catalogue';
import type { VanillaAssetReader } from '../../preview/model-chain';
import { pngDataUrl } from '../AssetList';
import { pngSize } from '../mc-textures/picture-change';
import {
  type MinecraftFilesHost,
  parseJson,
  readOne,
  structureImporter,
} from './use-minecraft-files';

const BundleLiveView = lazy(() => import('../../liveviews/BundleLiveView'));

/** What the views read besides the entry (the app's readers; none in tests). */
export interface PreviewReaders {
  /** Minecraft's pictures and models from the cache, or `null` while it is not set up. */
  readonly vanillaAssets: VanillaAssetReader | null;
  /** The project's folder (the views' choices are kept by it). */
  readonly projectRoot: string | null;
  /** Reads a project file by its pack path. */
  readonly readProject?: (path: string) => Promise<Uint8Array | null>;
}

/** How many lines of a text file or language the preview shows. */
const LINES = 12;

/** `project` with `element` in place of the element of the same id. */
export function overProject(project: Project | null, element: ReturnType<typeof createElement>) {
  const base = project ?? createEmptyProject('preview');
  const namespace = element.id.slice(0, element.id.indexOf(':'));
  const namespaces = base.namespaces.map((each) =>
    each.name === namespace
      ? { ...each, elements: [...each.elements.filter((e) => e.id !== element.id), element] }
      : each,
  );
  if (!namespaces.some((each) => each.name === namespace)) {
    namespaces.push({ name: namespace, elements: [element], assets: [] });
  }
  return { ...base, namespaces };
}

/** The first lines of a text: a language's texts (not its keys), or a file's lines. */
export function firstLines(entry: MinecraftEntry, bytes: Uint8Array): string[] {
  if (entry.role === 'language') {
    const data = parseJson(bytes);
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return [];
    return Object.values(data)
      .filter((value): value is string => typeof value === 'string' && value.trim() !== '')
      .slice(0, LINES);
  }
  return new TextDecoder().decode(bytes.subarray(0, 8192)).split(/\r?\n/).slice(0, LINES);
}

type Loaded =
  | { state: 'loading' }
  | { state: 'missing' }
  | { state: 'picture'; url: string; width: number; height: number }
  | { state: 'lines'; lines: string[]; count: number | null }
  | { state: 'element'; project: Project; element: ReturnType<typeof createElement> }
  | { state: 'sound' };

/** Reads and shapes what the preview shows for `entry`. */
async function load(host: MinecraftFilesHost, entry: MinecraftEntry): Promise<Loaded> {
  if (entry.role === 'sound-event') return { state: 'sound' };
  const bytes = await readOne(host, entry.path);
  if (bytes === null) return { state: 'missing' };
  if (entry.role === 'texture') {
    const size = pngSize(bytes);
    if (size === null) return { state: 'missing' };
    return { state: 'picture', url: pngDataUrl(bytes), ...size };
  }
  if (entry.role === 'language') {
    const data = parseJson(bytes);
    const count =
      typeof data === 'object' && data !== null && !Array.isArray(data)
        ? Object.keys(data).length
        : null;
    return { state: 'lines', lines: firstLines(entry, bytes), count };
  }
  if (entry.role === 'texts' || entry.role === 'source' || entry.kindId === undefined) {
    return { state: 'lines', lines: firstLines(entry, bytes), count: null };
  }
  const data: Json | null = entry.packPath.endsWith('.json')
    ? parseJson(bytes)
    : structureImporter(host.target)(bytes);
  if (data === null) return { state: 'missing' };
  const element = createElement({
    id: entry.id as `${string}:${string}`,
    kind: entry.kindId,
    data,
    now: () => '1970-01-01T00:00:00.000Z',
  });
  return { state: 'element', project: overProject(host.project, element), element };
}

/** The largest whole scale at which a `width` by `height` picture fits a 256-pixel box. */
export function pictureScale(width: number, height: number): number {
  const longest = Math.max(width, height, 1);
  return longest >= 256 ? 256 / longest : Math.max(1, Math.floor(256 / longest));
}

/** Props of {@link EntryPreview}. */
export interface EntryPreviewProps {
  readonly host: MinecraftFilesHost;
  readonly entry: MinecraftEntry;
  readonly readers: PreviewReaders;
}

/** The selected entry's live view. */
export function EntryPreview({ host, entry, readers }: EntryPreviewProps) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  useEffect(() => {
    let live = true;
    setLoaded({ state: 'loading' });
    load(host, entry).then(
      (found) => {
        if (live) setLoaded(found);
      },
      () => {
        if (live) setLoaded({ state: 'missing' });
      },
    );
    return () => {
      live = false;
    };
  }, [entry, host.project]);

  const state =
    loaded.state === 'loading' ? 'loading' : loaded.state === 'missing' ? 'missing' : 'ready';
  return (
    <section
      aria-label={`${entry.name}: Minecraft's own`}
      data-testid="mc-files-preview"
      data-state={state}
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto"
    >
      {loaded.state === 'loading' && <p className="text-muted text-sm">Reading it…</p>}
      {loaded.state === 'missing' && (
        <p role="status" className="text-muted text-sm">
          This file could not be read from your Minecraft.
        </p>
      )}
      {loaded.state === 'picture' && (
        <div className="flex flex-col items-start gap-1">
          <img
            data-testid="mc-files-picture"
            src={loaded.url}
            alt={entry.name}
            width={Math.round(loaded.width * pictureScale(loaded.width, loaded.height))}
            height={Math.round(loaded.height * pictureScale(loaded.width, loaded.height))}
            className="rounded border border-border bg-bg [image-rendering:pixelated]"
            draggable={false}
          />
          <p className="text-muted text-xs">
            {loaded.width} by {loaded.height} pixels
            {entry.sidecar === undefined ? '' : ', a moving picture'}
          </p>
        </div>
      )}
      {loaded.state === 'sound' && (
        <div className="flex flex-col items-start gap-1">
          <SoundPlayButton
            event={`${MINECRAFT_NAMESPACE}:${entry.key ?? ''}`}
            project={null}
            label="Play Minecraft's"
          />
          <p className="text-muted text-xs">
            One of the sounds of this event, picked as the game picks it.
          </p>
        </div>
      )}
      {loaded.state === 'lines' && (
        <div className="flex flex-col gap-1">
          {loaded.count !== null && (
            <p className="text-muted text-xs">
              {loaded.count === 1 ? '1 line' : `${loaded.count} lines`}, the first ones:
            </p>
          )}
          <pre className="overflow-auto whitespace-pre-wrap rounded border border-border bg-bg p-2 text-xs">
            {loaded.lines.join('\n')}
          </pre>
        </div>
      )}
      {loaded.state === 'element' && (
        <Suspense fallback={<p className="text-muted text-sm">Loading view…</p>}>
          <BundleLiveView
            project={loaded.project}
            element={loaded.element}
            vanillaAssets={readers.vanillaAssets}
            mcVersion={host.mcVersion}
            projectRoot={readers.projectRoot}
            {...(readers.readProject === undefined ? {} : { readProject: readers.readProject })}
            onSetup={host.openSetUp}
          />
        </Suspense>
      )}
    </section>
  );
}
