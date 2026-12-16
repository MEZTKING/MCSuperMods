// Scratch skeleton of @msm/plugin-bedrock's first-paint index (not MSM code; sizes only).
import { definePlugin, type ElementKind, type ElementTemplate } from '@msm/plugin-api';
import { MSM_SCHEMA_REFS } from '@msm/schemas';
export const BEDROCK_EXTRAS_KIND = 'msm:bedrock_extras';
export const BEDROCK_FILE_KIND = 'msm:bedrock_file';
const lowerBedrock: ElementKind['lowerBedrock'] = (element, context) =>
  import('./bedrock').then((m) => m.lowerBedrock(element, context));
/** Bedrock components added to one element's Bedrock file; nothing on Java. */
export const bedrockExtrasKind: ElementKind = {
  id: BEDROCK_EXTRAS_KIND,
  schema: (MSM_SCHEMA_REFS as Record<string, string>).bedrockExtras ?? '',
  folder: 'bedrock_extras',
  idSpaces: ['msm:bedrock_extras'],
  defaultData: { for: '', file: 'behaviour', merge: {} },
  lower: () => [],
  lowerBedrock,
  bedrockSupport: 'full',
} as ElementKind;
/** A behaviour or resource pack file of the user's own, exported as written. */
export const bedrockFileKind: ElementKind = {
  id: BEDROCK_FILE_KIND,
  schema: (MSM_SCHEMA_REFS as Record<string, string>).bedrockFile ?? '',
  folder: 'bedrock_file',
  idSpaces: ['msm:bedrock_file'],
  defaultData: { pack: 'behaviour', path: '', text: '' },
  hiddenPaths: ['/text'],
  lower: () => [],
  lowerBedrock,
  bedrockSupport: 'full',
} as ElementKind;
const templates: ElementTemplate[] = [
  { id: 'msm.bedrock.extras', kind: BEDROCK_EXTRAS_KIND, title: 'Bedrock only settings', description: 'Bedrock components added to a block, item or mob of this mod.', category: 'Bedrock', data: { for: '', file: 'behaviour', merge: {} } },
  { id: 'msm.bedrock.file', kind: BEDROCK_FILE_KIND, title: 'A Bedrock file of your own', description: 'Any behaviour or resource pack file, exported as you write it.', category: 'Bedrock', data: { pack: 'behaviour', path: 'trading/my_trades.json', text: '{}\n' } },
] as unknown as ElementTemplate[];
export default definePlugin({
  id: 'msm.bedrock',
  apiVersion: '^1.56.0',
  contributes: {
    elementKinds: [bedrockExtrasKind, bedrockFileKind],
    elementTemplates: templates,
    validators: [{ id: 'msm.bedrock.files', kinds: [BEDROCK_FILE_KIND, BEDROCK_EXTRAS_KIND], validate: (input: unknown) => import('./validate').then((m) => m.validate(input)) }] as never,
    searchData: () => import('./search').then((m) => m.SEARCH),
  },
});
