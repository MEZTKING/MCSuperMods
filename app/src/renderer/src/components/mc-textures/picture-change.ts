/**
 * Writing a picture started from a Minecraft texture (ADR 0129 D4, ADR 0150 D4) as one undoable
 * step: the PNG over or beside the project's assets (`textureChange`, ADR 0045), and with it the
 * `.png.mcmeta`: Minecraft's own (an animation's frame order, timing and blending; a screen
 * sprite's scaling and border) when the picture keeps the size of Minecraft's, MSM's own
 * animation sidecar when a strip's size or number of frames changed. A **Change a Minecraft
 * texture** picture goes to the same path in the `minecraft` namespace, where the resource
 * pack's copy overrides the game's. Pure.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { ChangeAsset, ChangeItem } from '../../changeset/changeset';
import { textureChange } from '../ai-pictures/texture-write';
import { isStrip, type McTexture, minecraftSidecarOf, pngSize } from './catalogue';

export { pngSize };

/** The namespace overrides of Minecraft's own textures live in. */
export const MINECRAFT_NAMESPACE = 'minecraft';

/**
 * The items and writes of the sidecar alone, at `<path>.mcmeta`. For `mcmeta` handed over with a
 * pick of Minecraft's picture ({@link minecraftSidecarOf}): Minecraft's own sidecar when `bytes`
 * keeps that picture's size, MSM's own animation sidecar when an animated picture is still a strip
 * of another size or number of frames, else nothing. For MSM's own sidecar: it when `bytes` is
 * an animation strip, else nothing.
 */
export function metaChange(
  project: Project | null,
  namespace: string,
  path: string,
  bytes: Uint8Array,
  mcmeta: Uint8Array | null,
): { items: ChangeItem[]; writes: ChangeAsset[] } {
  const none = { items: [], writes: [] };
  const size = pngSize(bytes);
  if (mcmeta === null || size === null) return none;
  const strip = isStrip(size.width, size.height);
  const minecraft = minecraftSidecarOf(mcmeta);
  if (minecraft === undefined) {
    return strip ? textureChange(project, namespace, `${path}.mcmeta`, mcmeta) : none;
  }
  if (size.width === minecraft.width && size.height === minecraft.height) {
    return textureChange(project, namespace, `${path}.mcmeta`, minecraft.bytes);
  }
  if (strip && minecraft.animation !== null) {
    return textureChange(project, namespace, `${path}.mcmeta`, minecraft.animation);
  }
  return none;
}

/**
 * The items and writes that put `bytes` at `assets/<namespace>/<path>` and, given `mcmeta`, the
 * sidecar at `<path>.mcmeta` as {@link metaChange} decides.
 */
export function pictureChange(
  project: Project | null,
  namespace: string,
  path: string,
  bytes: Uint8Array,
  mcmeta: Uint8Array | null = null,
): { items: ChangeItem[]; writes: ChangeAsset[] } {
  const picture = textureChange(project, namespace, path, bytes);
  const meta = metaChange(project, namespace, path, bytes, mcmeta);
  return {
    items: [...picture.items, ...meta.items],
    writes: [...picture.writes, ...meta.writes],
  };
}

/** Where a changed Minecraft texture is saved: the same path in the `minecraft` namespace. */
export function overrideOf(texture: Pick<McTexture, 'assetPath'>): {
  namespace: string;
  path: string;
} {
  return { namespace: MINECRAFT_NAMESPACE, path: texture.assetPath };
}

/** Whether the project already overrides `texture` (the painter then opens the user's copy). */
export function hasOverride(project: Project | null, texture: Pick<McTexture, 'assetPath'>) {
  return (
    project?.namespaces
      .find((entry) => entry.name === MINECRAFT_NAMESPACE)
      ?.assets.some((asset) => asset.path === texture.assetPath) ?? false
  );
}
