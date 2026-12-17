/**
 * `minecraft:advancement`: an advancement (`data/<ns>/<advancement>/<path>.json`).
 */
import type { ElementKind } from '@msm/plugin-api';
import { BEDROCK_DATA } from '../bedrock-hook';
import { lowerJsonData } from '../lowering/json-data';

const SCHEMA = 'resource:advancement';

export const advancementKind: ElementKind = {
  id: 'minecraft:advancement',
  // ADR 0156 D2: ids unique within the kind's registry, not across the project.
  idSpaces: ['advancement'],
  schema: SCHEMA,
  folder: 'advancement',
  defaultData: { criteria: { requirement: { trigger: 'minecraft:tick' } } },
  // Live views 2 (ADR 0120 D2): the registry in the app picks the view by element kind.
  previewKind: 'live_view',
  bedrockLeftOut: BEDROCK_DATA,
  bedrockSupport: 'none',
  lower: (element, target) => lowerJsonData(element, target, 'advancement', SCHEMA),
};
