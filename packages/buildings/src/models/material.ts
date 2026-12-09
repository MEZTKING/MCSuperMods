/** Materials every reader starts from. */
import { srgbToLinear } from '../colours';
import type { ModelMaterial } from './types';

/** The grey a model without colours is given (sRGB 128), in linear light. */
export const PLAIN_GREY = srgbToLinear(128);

/** The material of triangles that have none: plain grey, not the file's own colour. */
export function plainMaterial(name?: string): ModelMaterial {
  const material: ModelMaterial = {
    colour: [PLAIN_GREY, PLAIN_GREY, PLAIN_GREY],
    hasColour: false,
    image: -1,
    wrapS: 'repeat',
    wrapT: 'repeat',
  };
  if (name !== undefined) material.name = name;
  return material;
}
