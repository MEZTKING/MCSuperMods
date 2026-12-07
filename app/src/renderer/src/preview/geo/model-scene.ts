/**
 * The scene of a model given by its geometry, texture and animations (ADR 0142 D4; B1011): a
 * block's `msm:display` model in **What it shows**, one animation playing. Out of `subject.ts`
 * so it loads with the lazy section, not the first paint.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/plugin-api';
import { normaliseId, projectElementsOfKind } from '../model-chain';
import { ANIMATION_KIND, animationNames, GEO_MODEL_KIND, type GeoScene } from './subject';

/** A model given by its parts: a block's `msm:display` model (ADR 0142 D4, B1011). */
export interface ModelSceneRefs {
  geometry: string;
  texture: string;
  /** The animation set's id, or `''` for none. */
  animations: string;
  /** The animation to play, or `null` to stand still. */
  animation: string | null;
}

/** The scene of a model given by its geometry, texture and animations. */
export function resolveModelScene(project: Project, refs: ModelSceneRefs): GeoScene {
  const geometry = refs.geometry.trim();
  if (geometry === '') return { ok: false, message: 'Choose a model to show.' };
  const modelId = normaliseId(geometry);
  const model = projectElementsOfKind(project, GEO_MODEL_KIND).get(modelId);
  if (model === undefined) return { ok: false, message: 'That model is not in this project.' };
  const notices: string[] = [];
  const texture = refs.texture.trim();
  if (texture === '') notices.push('No texture chosen; drawn with the missing texture.');
  let animations: unknown = null;
  let initialAnimation: string | null = null;
  if (refs.animations.trim() !== '') {
    const animationsId = normaliseId(refs.animations.trim());
    const set = projectElementsOfKind(project, ANIMATION_KIND).get(animationsId);
    if (set === undefined) {
      notices.push('Those animations are not in this project; it stands still.');
    } else {
      animations = set.data;
      if (refs.animation !== null) {
        if (animationNames(set.data).includes(refs.animation)) initialAnimation = refs.animation;
        else notices.push(`It has no animation called "${refs.animation}".`);
      }
    }
  }
  return {
    ok: true,
    modelId,
    model: model.data,
    textureId: texture === '' ? '' : normaliseId(texture),
    animations,
    initialAnimation,
    scale: 1,
    notices,
  };
}
