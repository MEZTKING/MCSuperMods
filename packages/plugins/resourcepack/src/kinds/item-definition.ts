/**
 * `minecraft:item_definition`: an item model definition (`assets/<ns>/<items>/<path>.json`).
 */
import type { ElementKind } from '@msm/plugin-api';
import { lowerBedrock } from '../bedrock-hook';
import { lowerJsonAsset } from '../lowering/json-asset';

const SCHEMA = '::java::assets::item_definition::ItemDefinition';

export const itemDefinitionKind: ElementKind = {
  id: 'minecraft:item_definition',
  // ADR 0156 D2: ids unique within the kind's registry, not across the project.
  idSpaces: ['item_definition'],
  schema: SCHEMA,
  folder: 'item_definition',
  defaultData: { model: { type: 'model', model: '' } },
  previewKind: 'item_definition',
  lowerBedrock,
  bedrockSupport: 'partial',
  lower: (element, target) => lowerJsonAsset(element, target, 'item_definition', SCHEMA),
};
