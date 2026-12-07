/**
 * The pictures a screen draws (ADR 0142 D2): its background and its bars, read the project's
 * first and then, for `minecraft:` pictures, from the user's own game (never bundled), with
 * each picture's size (a bar is as large as its picture). Pictures become `data:` URLs only.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';
import { useMemo } from 'react';
import { useLookBytes } from '../../liveviews/looks/banner/look-parts';
import { readPixels } from '../../liveviews/looks/banner/pixels';
import type { LookPictureSource } from '../../liveviews/looks/particle/look-pictures';
import { pngDataUrl } from '../../preview/bundle-source';
import { screenPictureIds, texturePath } from './screen-model';

/** One picture: its `data:` URL and size, or `null` when it is not there. */
export interface ScreenPicture {
  url: string;
  width: number;
  height: number;
}

/** The pictures by texture id; `null` while loading. */
export type ScreenPictures = ReadonlyMap<string, ScreenPicture | null> | null;

/** The background and bar pictures of screen `data`, loaded again when their ids change. */
export function useScreenPictures(
  data: Json | undefined,
  source: LookPictureSource,
  textures = 'textures',
): ScreenPictures {
  const ids = screenPictureIds(data);
  const paths = ids.map((id) => texturePath(id, textures));
  const bytes = useLookBytes(paths, source);
  const key = ids.join('|');
  return useMemo(() => {
    if (bytes === null) return null;
    const out = new Map<string, ScreenPicture | null>();
    for (const id of key === '' ? [] : key.split('|')) {
      const found = bytes[texturePath(id, textures)] ?? null;
      const pixels = readPixels(found);
      out.set(
        id,
        found === null || pixels === null
          ? null
          : { url: pngDataUrl(found), width: pixels.width, height: pixels.height },
      );
    }
    return out;
  }, [bytes, key, textures]);
}
