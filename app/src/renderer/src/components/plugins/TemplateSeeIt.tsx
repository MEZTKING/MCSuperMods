/**
 * **See it** (ADR 0161 D8 as found; B1461): a template's things drawn live before anything is
 * added, in a read-only project of their own. A small wrapper over the Creator's preview
 * (`CreatorPreview`: blocks, items and mobs drawn, its Live tab showing every other thing with
 * its live view through `LiveThings` and `BundleLiveView`), the chunks shared, not copied. The
 * package's own pictures, models and sounds are read from its bytes; Minecraft's from the user's
 * own game once it is set up. Looking adds and writes nothing.
 *
 * A lazy chunk, loaded when a template's page has its package. Its pure half, the preview, is
 * `templates/see-it/preview.ts`.
 *
 * @packageDocumentation
 */

import type { TemplateEntry } from '@msm/core/template';
import { defaultTargetId, targetById } from '@msm/targets';
import { useEffect, useMemo, useRef, useState } from 'react';
import { creditSession } from '../../bring-in/credit';
import type { VanillaAssetReader } from '../../preview/model-chain';
import { useUiStore } from '../../store/ui-store';
import { type SeeItPreview, seeItPreview } from '../../templates/see-it/preview';
import { CreatorPreview } from '../creator/CreatorPreview';
import { type CreatorTab, firstTab } from '../creator/creator-model';

/** Props of {@link SeeIt}. */
export interface SeeItProps {
  /** The package's files (main's `openedEntries`). */
  readonly entries: readonly TemplateEntry[];
  /** Whether a kind is registered (default: the window's session, else every kind). */
  readonly isKnownKind?: (kind: string) => boolean;
  /** Minecraft's pictures and models (default: the user's game once set up). */
  readonly vanilla?: VanillaAssetReader | null;
  /** Test hook: overrides WebGL detection. */
  readonly webgl?: boolean;
  /** Told once the preview is drawn, with the milliseconds since the entries arrived. */
  readonly onDrawn?: (ms: number) => void;
}

const NO_OVERWRITE: ReadonlySet<string> = new Set();
const noFiles = async (): Promise<Uint8Array | null> => null;

/** The window's registry check, or every kind outside the window. */
function sessionKinds(): (kind: string) => boolean {
  const session = creditSession() as unknown as {
    registry?: { get(kind: string): unknown };
  } | null;
  const registry = session?.registry;
  return registry === undefined ? () => true : (kind) => registry.get(kind) !== undefined;
}

/** See it. */
export default function SeeIt(props: SeeItProps) {
  const { entries } = props;
  const started = useRef(performance.now());
  const known = props.isKnownKind;
  const built = useMemo((): { preview: SeeItPreview } | { problem: string } => {
    started.current = performance.now();
    try {
      return {
        preview: seeItPreview(entries, {
          knownTarget: (id) => targetById(id) !== undefined,
          fallbackTarget: targetById(defaultTargetId) === undefined ? null : defaultTargetId,
          isKnownKind: known ?? sessionKinds(),
        }),
      };
    } catch (error) {
      return { problem: error instanceof Error ? error.message : String(error) };
    }
  }, [entries, known]);
  const preview = 'preview' in built ? built.preview : null;
  const [tab, setTab] = useState<CreatorTab | null>(null);
  const current = tab ?? (preview === null ? 'elements' : firstTab(preview.bundle));
  const target = preview?.targetId == null ? undefined : targetById(preview.targetId)?.target;
  const mcVersion = target?.mcVersion ?? null;
  const cacheReady = useUiStore((state) => state.minecraft.status?.cache != null);
  const vanilla = useMemo<VanillaAssetReader | null>(() => {
    if (props.vanilla !== undefined) return props.vanilla;
    const msm = (window as Partial<Window>).msm;
    return cacheReady && mcVersion !== null && msm !== undefined
      ? { readAsset: (path) => msm.minecraft.readAsset(mcVersion, path) }
      : null;
  }, [props.vanilla, cacheReady, mcVersion]);
  // Told once a preview, whoever passes a new callback meanwhile.
  const drawn = useRef(props.onDrawn);
  drawn.current = props.onDrawn;
  useEffect(() => {
    if (preview !== null) drawn.current?.(Math.max(0, performance.now() - started.current));
  }, [preview]);

  if (preview === null || target === undefined) {
    return (
      <p className="m-0 text-sm text-error" role="alert" data-testid="see-it-refused">
        {'problem' in built ? built.problem : 'This template cannot be shown here.'}
      </p>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-testid="see-it" data-target={target.id}>
      <CreatorPreview
        bundle={preview.bundle}
        revision={1}
        plan={preview.plan}
        project={preview.project}
        folders={target.folders.resource}
        readProjectAsset={noFiles}
        vanilla={vanilla}
        overwrite={NO_OVERWRITE}
        onOverwriteChange={() => {}}
        tab={current}
        onTabChange={setTab}
        {...(props.webgl === undefined ? {} : { webgl: props.webgl })}
      />
    </div>
  );
}
