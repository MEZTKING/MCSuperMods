/**
 * A lowered model, item look or block state file as a live view (ADR 0137 D12; B853): the
 * preview panel's own 3D preview (`preview/PreviewCanvas`, outside the live view registry) over
 * the lowered files, and the model's first picture beside it (or alone without WebGL). Used by
 * `FromFilesLiveView.tsx` only; the built-in model kinds keep the panel's preview.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';
import { lazy, Suspense, useEffect, useState } from 'react';
import { pngDataUrl } from '../../preview/bundle-source';
import { normaliseId } from '../../preview/model-chain';
import { hasWebGL } from '../../preview/webgl';
import { assetReader } from '../existing/bundle-host';
import { resourceFoldersOf } from '../frame/item-picture';
import { LiveViewFrame } from '../frame/LiveViewFrame';
import type { LiveViewProps } from '../registry';

// B1159: Use software drawing, a chunk of its own (ADR 0147 D15).
const SoftwareDrawingOffer = lazy(() => import('../../preview/SoftwareDrawingOffer'));

const PreviewCanvas = lazy(() => import('../../preview/PreviewCanvas'));

const TITLES: Readonly<Record<string, string>> = {
  'minecraft:model': 'Model',
  'minecraft:item_definition': 'Item look',
  'minecraft:block_definition': 'Block states',
};

const SUBJECTS: Readonly<Record<string, 'model' | 'item_definition' | 'block_definition'>> = {
  'minecraft:model': 'model',
  'minecraft:item_definition': 'item_definition',
  'minecraft:block_definition': 'block_definition',
};

const isRecord = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The first picture a model names (not a `#` reference), as a texture id. */
export function firstTexture(data: Json): string | undefined {
  if (!isRecord(data) || !isRecord(data.textures)) return undefined;
  const textures = data.textures;
  for (const key of [
    'layer0',
    'all',
    'side',
    'top',
    'texture',
    'particle',
    ...Object.keys(textures),
  ]) {
    const value = textures[key];
    if (typeof value === 'string' && !value.startsWith('#')) return normaliseId(value);
  }
  return undefined;
}

/** The view of one model file; `webgl` overrides the check (tests). */
export default function ModelFileView(props: LiveViewProps & { webgl?: boolean }) {
  const { project, element, readProject, vanillaAssets } = props;
  const folders = resourceFoldersOf(project);
  const texture = element.kind === 'minecraft:model' ? firstTexture(element.data) : undefined;
  const file =
    texture === undefined || folders === null
      ? undefined
      : `assets/${texture.slice(0, texture.indexOf(':'))}/${folders.textures}/${texture.slice(texture.indexOf(':') + 1)}.png`;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (file === undefined) return;
    let live = true;
    const read = file.startsWith('assets/minecraft/')
      ? vanillaAssets?.readAsset(file)
      : readProject?.(file);
    void (read ?? Promise.resolve(null)).then(
      (bytes) => {
        if (live && bytes !== null) setUrl(pngDataUrl(bytes));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [file, readProject, vanillaAssets]);
  const webgl = props.webgl ?? hasWebGL();
  const subject = SUBJECTS[element.kind] ?? 'model';
  return (
    <LiveViewFrame
      title={TITLES[element.kind] ?? 'Model'}
      fidelity="about_right"
      notes={['Drawn by MSM from the model and its pictures; the game’s light differs.']}
    >
      <div className="flex flex-wrap items-start gap-3" data-testid="live-model-file">
        {url !== null && (
          <img
            alt=""
            src={url}
            data-testid="live-model-file-picture"
            className="size-12 [image-rendering:pixelated]"
          />
        )}
        {webgl && folders !== null ? (
          <div className="w-56 max-w-full">
            <Suspense fallback={<p className="text-sm text-muted">Loading preview…</p>}>
              <PreviewCanvas
                project={project}
                folders={folders}
                subject={{ previewKind: subject, id: element.id, data: element.data }}
                readProjectAsset={assetReader(readProject)}
                vanilla={vanillaAssets}
              />
            </Suspense>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-1">
            <p className="text-sm text-muted" data-testid="live-model-file-no-webgl">
              The 3D preview needs WebGL, which is off here.
            </p>
            <Suspense fallback={null}>
              <SoftwareDrawingOffer />
            </Suspense>
          </div>
        )}
      </div>
    </LiveViewFrame>
  );
}
