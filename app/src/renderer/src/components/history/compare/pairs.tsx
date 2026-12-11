/**
 * One changed thing of **Compare** drawn twice (ADR 0153 D7; B1280), by ADR 0136's before and
 * after parts given each side's project: the preview panel twice in `PairLayout` (side by side,
 * or one over the other with a slider on a narrow window), world generation through
 * `WorldgenPair` (the live map with the older side in the compare view's place), a picture at
 * one pixel-sharp scale (ADR 0150's picture compare maths), a sound with Play on each side, and
 * anything without a view as `TextDifference` of its file. A thing on one side only is drawn
 * once and said to be missing from the other.
 *
 * Test ids: `history-compare-pair` (with `data-view`), `history-compare-only`,
 * `history-compare-text`, `history-compare-picture-<side>`, `history-compare-play-<side>`,
 * `history-compare-no-target`, `history-compare-pair-failed`.
 *
 * @packageDocumentation
 */

import type { ElementKindRegistry, PointAssetRef, PointElementRef } from '@msm/core';
import type { Element, Project, Target } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { lazy, type ReactNode, Suspense, useEffect, useMemo, useState } from 'react';
import { useSoundPlayer } from '../../../audio/provider';
import type { VanillaAssetReader } from '../../../preview/model-chain';
import { PreviewPanel } from '../../../preview/PreviewPanel';
import type { WorldgenSession } from '../../../terrain/files';
import { commonScale, pictureFrames } from '../../minecraft-files/compare/picture.compare';
import { compactButtonClass } from '../../ui/Button';
import { MoreOptions } from '../../ui/MoreOptions';
import { PairLayout } from '../../upgrade/before-after/PairLayout';
import {
  fileDifferences,
  type PairView,
  pairViewOf,
  panelPreviewKind,
  type SideFile,
} from '../../upgrade/before-after/sides';
import { TextDifference } from '../../upgrade/before-after/TextDifference';
import type { ChangedEntry } from './ChangedList';
import type { LoadedSide } from './point-project';

const WorldgenPair = lazy(() => import('../../upgrade/before-after/WorldgenPair'));

/** What the pairs need of the app beyond the two sides. */
export interface CompareViewsHost {
  /** Whether the user's Minecraft files of a version are set up (`minecraft.status`). */
  minecraftStatus(mcVersion: string): Promise<{ readonly cache?: unknown }>;
  /** One of Minecraft's own files of a version, or `null` (`minecraft.readAsset`). */
  readVanillaAsset(mcVersion: string, path: string): Promise<Uint8Array | null>;
  /** Opens the Minecraft folder settings. */
  onSetup(): void;
  /** The mod's folder (the map's view is kept per mod), or `null`. */
  readonly projectRoot: string | null;
  /** Test hook: whether WebGL is there. */
  readonly webgl?: boolean;
}

/** Props of a pair. */
export interface PairProps {
  readonly entry: ChangedEntry;
  /** The older side and the newer. */
  readonly before: LoadedSide;
  readonly after: LoadedSide;
  readonly registry: ElementKindRegistry;
  readonly host: CompareViewsHost;
}

/** The built-in target a side's mod is on, or `undefined` when MCSuperMods no longer has it. */
function targetOf(project: Project): Target | undefined {
  const id = project.targets[0];
  return id === undefined ? undefined : targetById(id)?.target;
}

function elementIn(project: Project, ref: PointElementRef | undefined): Element | undefined {
  if (ref === undefined) return undefined;
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.id === ref.id && (ref.kind === undefined || element.kind === ref.kind)) {
        return element;
      }
    }
  }
  return undefined;
}

/** A reader of a version's Minecraft files when they are set up, else `null`. */
function useVanilla(
  host: CompareViewsHost,
  mcVersion: string | undefined,
): VanillaAssetReader | null {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    setReady(false);
    if (mcVersion === undefined) return;
    host.minecraftStatus(mcVersion).then(
      (status) => {
        if (live) setReady(status.cache !== undefined && status.cache !== null);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [host, mcVersion]);
  return useMemo(
    () =>
      ready && mcVersion !== undefined
        ? { readAsset: (path: string) => host.readVanillaAsset(mcVersion, path) }
        : null,
    [ready, host, mcVersion],
  );
}

/** The bytes of a side's files, read when the pair opens. */
function useBytes(sides: readonly [LoadedSide, string | undefined][]) {
  const [state, setState] = useState<(Uint8Array | null)[] | 'failed' | null>(null);
  const key = sides.map(([side, path]) => `${side.label}:${path ?? ''}`).join('|');
  useEffect(() => {
    let live = true;
    Promise.all(
      sides.map(([side, path]) => (path === undefined ? null : side.readBytes(path))),
    ).then(
      (bytes) => live && setState(bytes),
      () => live && setState('failed'),
    );
    return () => {
      live = false;
    };
  }, [key]);
  return state;
}

function Failed() {
  return (
    <p className="text-sm text-warning" data-testid="history-compare-pair-failed">
      History could not read this from the point.
    </p>
  );
}

/** One side drawn by the preview panel, with that side's project, target and files. */
function PanelSide(props: {
  side: LoadedSide;
  element: Element;
  target: Target;
  registry: ElementKindRegistry;
  host: CompareViewsHost;
}) {
  const { side, element, target, registry, host } = props;
  const vanilla = useVanilla(host, target.mcVersion);
  const session = useMemo<WorldgenSession>(
    () => ({
      snapshot: { project: side.project },
      subscribe: () => () => undefined,
      registry,
      target,
    }),
    [side.project, registry, target],
  );
  const readProjectAsset = useMemo(
    () => (namespace: string, path: string) =>
      side.readBytes(`assets/${namespace}/${path}`).catch(() => null),
    [side],
  );
  return (
    <PreviewPanel
      key={`${target.id} ${element.kind} ${element.id}`}
      project={side.project}
      element={element}
      previewKind={panelPreviewKind(element.kind, registry.get(element.kind)?.previewKind)}
      folders={target.folders.resource}
      readProjectAsset={readProjectAsset}
      vanilla={vanilla}
      onSetup={host.onSetup}
      terrainSession={session}
      projectRoot={host.projectRoot}
      {...(host.webgl === undefined ? {} : { webgl: host.webgl })}
    />
  );
}

/** A file's text, or `null` for bytes that are not text. */
function textOf(bytes: Uint8Array | null): string | null {
  if (bytes === null) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** The text difference of a file on the two sides (either may be missing). */
function FileText(props: { path: string; before: Uint8Array | null; after: Uint8Array | null }) {
  const side = (bytes: Uint8Array | null): SideFile[] =>
    bytes === null ? [] : [{ path: props.path, layer: 'msm', contents: bytes }];
  return (
    <TextDifference
      differences={fileDifferences(side(props.before), side(props.after))}
      testId="history-compare-text"
    />
  );
}

/** A thing's pair; see the module comment. */
export function ThingPair(props: PairProps) {
  const { entry, before, after, registry, host } = props;
  const refs =
    entry.type === 'thing'
      ? ([entry.before, entry.after] as const)
      : ([undefined, undefined] as const);
  const bytes = useBytes([
    [before, refs[0]?.path],
    [after, refs[1]?.path],
  ]);
  const afterVanilla = useVanilla(host, targetOf(after.project)?.mcVersion);
  if (entry.type !== 'thing') return null;
  if (bytes === 'failed') return <Failed />;
  const old = elementIn(before.project, refs[0]);
  const now = elementIn(after.project, refs[1]);
  const shown = now ?? old;
  const shownSide = now === undefined ? before : after;
  const target = targetOf(shownSide.project);
  const oldTarget = targetOf(before.project);
  const view: PairView =
    shown === undefined || target === undefined
      ? 'none'
      : pairViewOf(shown, shownSide.project, registry.get(shown.kind)?.previewKind);
  const text =
    bytes === null ? null : (
      <FileText
        path={(refs[1] ?? refs[0])?.path ?? ''}
        before={bytes[0] ?? null}
        after={bytes[1] ?? null}
      />
    );

  let body: ReactNode;
  if (old === undefined || now === undefined) {
    const missing = old === undefined ? before : after;
    const only = old === undefined ? 'after' : 'before';
    const single =
      view === 'panel' && shown !== undefined && target !== undefined ? (
        <PanelSide
          side={shownSide}
          element={shown}
          target={target}
          registry={registry}
          host={host}
        />
      ) : (
        <pre className="max-h-64 overflow-auto rounded border border-border p-1 font-mono text-xs">
          {textOf(bytes === null ? null : (bytes[only === 'after' ? 1 : 0] ?? null)) ?? ''}
        </pre>
      );
    body = (
      <>
        <p className="text-sm" data-testid="history-compare-only" data-side={only}>
          {`It is not in ${missing.label}, so it is shown once.`}
        </p>
        {single}
      </>
    );
  } else if (view === 'worldgen' && target !== undefined && oldTarget !== undefined) {
    body = (
      <Suspense fallback={<p className="text-muted text-xs">Loading the map…</p>}>
        <WorldgenPair
          registry={registry}
          project={before.project}
          from={oldTarget}
          moved={after.project}
          to={target}
          before={old}
          after={now}
          beforeLabel={before.label}
          afterLabel={after.label}
          compareLabel={before.label}
          beforeNote={`Your mod at ${before.label}, at the same seed and place.`}
          vanillaReady={afterVanilla !== null}
          root={host.projectRoot}
          onSetup={host.onSetup}
        />
      </Suspense>
    );
  } else if (view === 'panel' && target !== undefined && oldTarget !== undefined) {
    body = (
      <PairLayout
        beforeLabel={before.label}
        afterLabel={after.label}
        before={
          <PanelSide
            side={before}
            element={old}
            target={oldTarget}
            registry={registry}
            host={host}
          />
        }
        after={
          <PanelSide side={after} element={now} target={target} registry={registry} host={host} />
        }
      />
    );
  } else {
    body = (
      <>
        <p className="text-sm">
          {target === undefined
            ? 'This point is on a Minecraft version MCSuperMods no longer has, so here is what changed in its file.'
            : 'There is no picture of this kind of thing to show twice, so here is what changed in its file.'}
        </p>
        {text}
      </>
    );
  }
  const drawn = old !== undefined && now !== undefined && (view === 'panel' || view === 'worldgen');
  return (
    <div
      className="flex flex-col gap-2 rounded border border-border p-2"
      data-testid="history-compare-pair"
      data-view={target === undefined ? 'none' : view}
    >
      {body}
      {drawn && text !== null && (
        <MoreOptions storageKey="history-compare-text">
          <p className="text-muted text-xs">What changed in its file:</p>
          {text}
        </MoreOptions>
      )}
    </div>
  );
}

/** A PNG as a `data:` URL (the renderer's CSP allows `data:` images). */
function pngDataUrl(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

/** A picture as the picture compare view draws it, at the pair's one scale. */
function Picture(props: {
  bytes: Uint8Array | null;
  meta: Uint8Array | null;
  scale: number;
  label: string;
}) {
  const frames = pictureFrames(props.bytes, props.meta);
  const url = useMemo(() => (props.bytes === null ? null : pngDataUrl(props.bytes)), [props.bytes]);
  if (frames === null) return <p className="text-muted text-sm">This picture could not be read.</p>;
  return (
    <div
      role="img"
      aria-label={props.label}
      className="border border-border"
      style={{
        width: frames.width * props.scale,
        height: (frames.height / frames.frames) * props.scale,
        backgroundImage: url === null ? undefined : `url(${url})`,
        backgroundSize: `${frames.width * props.scale}px ${frames.height * props.scale}px`,
        imageRendering: 'pixelated',
      }}
    />
  );
}

function PlayButton(props: { bytes: Uint8Array; label: string; testId: string }) {
  const player = useSoundPlayer();
  if (player === null) return <p className="text-muted text-sm">Sounds cannot play here.</p>;
  return (
    <button
      type="button"
      className={compactButtonClass}
      data-testid={props.testId}
      aria-label={`Play ${props.label}`}
      onClick={() =>
        player.play({ key: props.testId, bytes: props.bytes, volume: 1, pitch: 1, stream: false })
      }
    >
      Play
    </button>
  );
}

/** A picture's, sound's or other file's pair; see the module comment. */
export function FilePair(props: PairProps) {
  const { entry, before, after } = props;
  const asset: PointAssetRef | undefined = entry.type === 'file' ? entry.asset : undefined;
  const path = asset?.path;
  const picture = path?.endsWith('.png') === true;
  const bytes = useBytes([
    [before, path],
    [after, path],
    [before, picture ? `${path}.mcmeta` : undefined],
    [after, picture ? `${path}.mcmeta` : undefined],
  ]);
  if (asset === undefined || path === undefined) return null;
  if (bytes === 'failed') return <Failed />;
  if (bytes === null) return <p className="text-muted text-xs">Reading it…</p>;
  const at = (index: number): Uint8Array | null => bytes[index] ?? null;
  const [old, now, oldMeta, nowMeta] = [at(0), at(1), at(2), at(3)];
  const side = (which: 'before' | 'after'): ReactNode => {
    const value = which === 'before' ? old : now;
    const label = which === 'before' ? before.label : after.label;
    if (value === null) return <p className="text-muted text-sm">{`Not in ${label}.`}</p>;
    if (picture) {
      const scale = commonScale([
        pictureFrames(old, oldMeta)?.width ?? 0,
        pictureFrames(now, nowMeta)?.width ?? 0,
      ]);
      return (
        <div data-testid={`history-compare-picture-${which}`}>
          <Picture
            bytes={value}
            meta={which === 'before' ? oldMeta : nowMeta}
            scale={scale}
            label={label}
          />
        </div>
      );
    }
    return <PlayButton bytes={value} label={label} testId={`history-compare-play-${which}`} />;
  };
  const view = picture ? 'picture' : path.endsWith('.ogg') ? 'sound' : 'none';
  return (
    <div
      className="flex flex-col gap-2 rounded border border-border p-2"
      data-testid="history-compare-pair"
      data-view={view}
    >
      {view === 'none' ? (
        textOf(old) !== null || textOf(now) !== null ? (
          <FileText path={path} before={old} after={now} />
        ) : (
          <p className="text-sm">A file that is not a picture, a sound or text changed.</p>
        )
      ) : (
        <PairLayout
          beforeLabel={before.label}
          afterLabel={after.label}
          before={side('before')}
          after={side('after')}
        />
      )}
    </div>
  );
}
