/**
 * `minecraft:atlas`: a texture atlas definition (`assets/<ns>/<target.folders.resource.atlases>/
 * <path>.json`), the sources stitched into an atlas such as `minecraft:blocks` (ADR 0064 D2).
 */
import type { ElementKind } from '@msm/plugin-api';
import { BEDROCK_RESOURCES } from '../bedrock-hook';
import { lowerJsonAsset } from '../lowering/json-asset';

const SCHEMA = '::java::assets::atlas::Atlas';

export const atlasKind: ElementKind = {
  id: 'minecraft:atlas',
  // ADR 0156 D2: ids unique within the kind's registry, not across the project.
  idSpaces: ['atlas'],
  schema: SCHEMA,
  folder: 'atlas',
  defaultData: { sources: [] },
  bedrockLeftOut: BEDROCK_RESOURCES,
  bedrockSupport: 'none',
  lower: (element, target) => lowerJsonAsset(element, target, 'atlases', SCHEMA),
};
