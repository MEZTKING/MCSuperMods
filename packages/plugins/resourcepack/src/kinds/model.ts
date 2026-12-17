/**
 * `minecraft:model`: a block or item model (`assets/<ns>/<models>/<path>.json`).
 */
import type { ElementKind } from '@msm/plugin-api';
import { lowerBedrock } from '../bedrock-hook';
import { lowerJsonAsset } from '../lowering/json-asset';

const SCHEMA = '::java::assets::model::Model';

export const modelKind: ElementKind = {
  id: 'minecraft:model',
  // ADR 0156 D2: ids unique within the kind's registry, not across the project.
  idSpaces: ['model'],
  schema: SCHEMA,
  folder: 'model',
  // The app substitutes the texture reference with one in the user's namespace.
  defaultData: { parent: 'minecraft:block/cube_all', textures: { all: '<set by the app>' } },
  previewKind: 'model',
  lowerBedrock,
  bedrockSupport: 'partial',
  lower: (element, target) => lowerJsonAsset(element, target, 'model', SCHEMA),
};
