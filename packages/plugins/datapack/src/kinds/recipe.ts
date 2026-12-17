/**
 * `minecraft:recipe`: a recipe (`data/<ns>/<recipe>/<path>.json`).
 */
import type { ElementKind } from '@msm/plugin-api';
import { lowerBedrock } from '../bedrock-hook';
import { lowerJsonData } from '../lowering/json-data';

const SCHEMA = 'resource:recipe';

export const recipeKind: ElementKind = {
  id: 'minecraft:recipe',
  // ADR 0156 D2: ids unique within the kind's registry, not across the project.
  idSpaces: ['recipe'],
  schema: SCHEMA,
  folder: 'recipe',
  defaultData: {
    type: 'minecraft:crafting_shaped',
    pattern: ['#'],
    key: { '#': 'minecraft:stone' },
    result: { id: 'minecraft:stone', count: 1 },
  },
  lowerBedrock,
  bedrockSupport: 'partial',
  lower: (element, target) => lowerJsonData(element, target, 'recipe', SCHEMA),
};
