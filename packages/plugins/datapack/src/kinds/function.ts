/**
 * `minecraft:function`: an mcfunction source stored as `{ "lines": string[] }`, one entry per
 * line, and lowered to `data/<ns>/<function>/<path>.mcfunction` (ADR 0015).
 */
import type { ElementKind } from '@msm/plugin-api';
import { lowerBedrock } from '../bedrock-hook';
import { lowerFunction } from '../lowering/function';

export const functionKind: ElementKind = {
  id: 'minecraft:function',
  // ADR 0156 D2: ids unique within the kind's registry, not across the project.
  idSpaces: ['function'],
  schema: 'msm:function',
  folder: 'function',
  defaultData: { lines: ['# Written with MCSuperMods'] },
  // Live views 2 (ADR 0120 D2): the registry in the app picks the view by element kind.
  previewKind: 'live_view',
  lowerBedrock,
  bedrockSupport: 'partial',
  lower: (element, target) => lowerFunction(element, target),
};
